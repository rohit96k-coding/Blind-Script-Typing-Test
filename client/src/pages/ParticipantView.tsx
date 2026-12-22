import React, { useState, useEffect, useRef } from 'react';
import {
  Keyboard,
  Clock,
  Send,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle,
  ShieldAlert,
  Save,
  Users,
  Trophy,
  Type,
  ArrowLeft,
  Maximize2,
  Minimize2,
  Shield,
  Zap,
  Sparkles
} from 'lucide-react';
import { api } from '../lib/api.js';
import { socket } from '../lib/socket.js';
import { AttemptMetrics, TypingReplayEvent } from '../types/index.js';
import { SoundToggle } from '../components/SoundToggle.js';
import { sound } from '../lib/sound.js';

interface ParticipantViewProps {
  initialRoomCode?: string;
  initialDisplayName?: string;
  initialParticipantNumber?: string;
  onExit: () => void;
}

export const ParticipantView: React.FC<ParticipantViewProps> = ({
  initialRoomCode = 'BLIND26',
  initialDisplayName = '',
  initialParticipantNumber = '',
  onExit,
}) => {
  // Join State
  const [roomCode, setRoomCode] = useState(initialRoomCode);
  const [displayName, setDisplayName] = useState(initialDisplayName);
  const [participantNumber, setParticipantNumber] = useState(initialParticipantNumber);
  const [roomPassword, setRoomPassword] = useState('');
  const [needsPassword, setNeedsPassword] = useState(false);
  const [participantId, setParticipantId] = useState<string | null>(null);
  const [isJoined, setIsJoined] = useState(false);
  const [joinError, setJoinError] = useState('');
  const [joining, setJoining] = useState(false);

  // Competition & Round State
  const [competition, setCompetition] = useState<any | null>(null);
  const [currentRound, setCurrentRound] = useState<any | null>(null);
  const [phase, setPhase] = useState<'WAITING' | 'PREVIEW' | 'TYPING' | 'SUBMITTED'>('WAITING');
  
  // Preview Phase
  const [previewText, setPreviewText] = useState('');
  
  // Typing Phase
  const [typedText, setTypedText] = useState('');
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [totalSeconds, setTotalSeconds] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [fontSize, setFontSize] = useState<'normal' | 'large' | 'xl'>('normal');
  const [lastSavedTime, setLastSavedTime] = useState<string>('Not saved yet');
  const [integrityWarning, setIntegrityWarning] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [hostWarning, setHostWarning] = useState<string | null>(null);
  const [visibleText, setVisibleText] = useState<string>('');

  // Results
  const [metrics, setMetrics] = useState<AttemptMetrics | null>(null);
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Typing tracking refs for Live Spectator & Replay Generation
  const typingStartTimeRef = useRef<number | null>(null);
  const replayEventsRef = useRef<TypingReplayEvent[]>([]);
  const backspaceCountRef = useRef<number>(0);
  const deletedWordsRef = useRef<number>(0);
  const lastEmitTimeRef = useRef<number>(0);

  // Reference to text area
  const typingInputRef = useRef<HTMLTextAreaElement>(null);
  const autosaveTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Auto-join if props provided
  useEffect(() => {
    if (initialRoomCode && initialDisplayName && initialParticipantNumber && !isJoined) {
      handleJoin(initialRoomCode, initialDisplayName, initialParticipantNumber);
    }
  }, []);

  const handleJoin = async (code: string, name: string, idNum: string) => {
    try {
      setJoining(true);
      setJoinError('');
      const res = await api.joinRoom({
        roomCode: code.toUpperCase().trim(),
        displayName: name.trim(),
        participantNumber: idNum.trim(),
        roomPassword: roomPassword || undefined,
      });

      setParticipantId(res.participant.id);
      setCompetition(res.competition);
      setIsJoined(true);
      sound.tick();

      // Connect to Socket Room
      socket.emit('join_room', {
        roomCode: code.toUpperCase().trim(),
        role: 'participant',
        participantId: res.participant.id,
        displayName: res.participant.displayName,
      });

      // Fetch room details to check active round
      const roomRes = await api.getRoomInfo(code.toUpperCase().trim());
      if (roomRes.competition) {
        setCompetition(roomRes.competition);
        const round = roomRes.competition.rounds.find(
          (r: any) => r.roundNumber === roomRes.competition.currentRoundNumber
        );
        setCurrentRound(round);

        // Check if participant already submitted this round
        if (round && res.participant?.id) {
          const statusRes = await api.getAttemptStatus(res.participant.id, round.id).catch(() => null);
          if (statusRes && statusRes.isSubmitted) {
            setMetrics(statusRes.metrics);
            setTypedText(statusRes.submittedText || '');
            setPhase('SUBMITTED');
          }
        }
      }
    } catch (err: any) {
      const msg = err.message || 'Failed to join competition room';
      setJoinError(msg);
      if (msg.includes('password') || msg.includes('Password')) {
        setNeedsPassword(true);
      }
    } finally {
      setJoining(false);
    }
  };

  // Socket listener setup
  useEffect(() => {
    if (!isJoined || !roomCode) return;

    const onPreviewStarted = (data: any) => {
      setPhase('PREVIEW');
      const normalizedRound = { ...data, id: data.id || data.roundId };
      setCurrentRound((prev: any) => ({ ...prev, ...normalizedRound }));
      setPreviewText(data.referenceText || '');
      setRemainingSeconds(data.previewDurationSec);
      setTotalSeconds(data.previewDurationSec);
      setTypedText('');
      setMetrics(null);
      sound.roundStart();
    };

    const onPreviewEnded = () => {
      // Hide reference text immediately when preview ends!
      setPreviewText('');
      sound.countdownBeep(true);
    };

    const onTypingStarted = (data: any) => {
      setPhase('TYPING');
      setPreviewText(''); // Strictly erased
      const normalizedRound = { ...data, id: data.id || data.roundId };
      setCurrentRound((prev: any) => ({ ...prev, ...normalizedRound }));
      setRemainingSeconds(data.typingDurationSec);
      setTotalSeconds(data.typingDurationSec);
      setTypedText('');
      setMetrics(null);
      typingStartTimeRef.current = Date.now();
      replayEventsRef.current = [
        {
          t: 0,
          type: 'type',
          textSnapshot: '',
          cursorPos: 0,
          wpm: 0,
          accuracy: 100,
          backspaces: 0,
        },
      ];
      backspaceCountRef.current = 0;
      deletedWordsRef.current = 0;
      lastEmitTimeRef.current = 0;

      // In VISIBLE mode, keep reference text visible during typing
      if (data.displayMode === 'VISIBLE' && data.referenceText) {
        setVisibleText(data.referenceText);
      } else {
        setVisibleText('');
      }
      sound.roundStart();
      setTimeout(() => {
        typingInputRef.current?.focus();
      }, 200);
    };

    const onTimerTick = (data: { phase: string; remainingSeconds: number; totalSeconds: number }) => {
      setRemainingSeconds(data.remainingSeconds);
      setTotalSeconds(data.totalSeconds);

      // Play audio cues
      if (data.phase === 'PREVIEW') {
        if (data.remainingSeconds <= 3 && data.remainingSeconds > 0) {
          sound.countdownBeep(false);
        }
      } else if (data.phase === 'TYPING') {
        if (data.remainingSeconds <= 10 && data.remainingSeconds > 0) {
          sound.urgentBeep();
        }
      }

      if (data.phase === 'PREVIEW' && phase !== 'PREVIEW') setPhase('PREVIEW');
      if (data.phase === 'TYPING' && phase !== 'TYPING' && phase !== 'SUBMITTED') {
        setPhase('TYPING');
        if (!typingStartTimeRef.current) typingStartTimeRef.current = Date.now();
      }
    };

    const onRoundPaused = () => {
      setIsPaused(true);
    };

    const onRoundResumed = () => {
      setIsPaused(false);
    };

    const onRoundStopped = () => {
      if (phase === 'TYPING') {
        handleSubmitAttempt(true);
      }
    };

    const onTimeExpired = () => {
      if (phase === 'TYPING') {
        handleSubmitAttempt(true);
      }
    };

    const onRoundAdvanced = async (data: { currentRoundNumber: number }) => {
      setPhase('WAITING');
      setTypedText('');
      setMetrics(null);
      setPreviewText('');
      typingStartTimeRef.current = null;
      const roomRes = await api.getRoomInfo(roomCode);
      if (roomRes.competition) {
        setCompetition(roomRes.competition);
        const round = roomRes.competition.rounds.find(
          (r: any) => r.roundNumber === data.currentRoundNumber
        );
        setCurrentRound(round);
      }
    };

    const onHostWarning = (data: { message: string }) => {
      setHostWarning(data.message);
      sound.warningBuzz();
      // Auto-acknowledge after 10 seconds
      setTimeout(() => {
        socket.emit('participant:acknowledge_warning', { roomCode, participantId });
      }, 10000);
    };

    const onCompletionEvent = () => {
      setPhase('SUBMITTED');
    };

    socket.on('round:preview_started', onPreviewStarted);
    socket.on('round:preview_ended', onPreviewEnded);
    socket.on('round:typing_started', onTypingStarted);
    socket.on('round:timer_tick', onTimerTick);
    socket.on('round:paused', onRoundPaused);
    socket.on('round:resumed', onRoundResumed);
    socket.on('round:stopped', onRoundStopped);
    socket.on('round:time_expired', onTimeExpired);
    socket.on('competition:round_advanced', onRoundAdvanced);
    socket.on('participant:warning', onHostWarning);
    socket.on('competition:completed', onCompletionEvent);

    return () => {
      socket.off('round:preview_started', onPreviewStarted);
      socket.off('round:preview_ended', onPreviewEnded);
      socket.off('round:typing_started', onTypingStarted);
      socket.off('round:timer_tick', onTimerTick);
      socket.off('round:paused', onRoundPaused);
      socket.off('round:resumed', onRoundResumed);
      socket.off('round:stopped', onRoundStopped);
      socket.off('round:time_expired', onTimeExpired);
      socket.off('competition:round_advanced', onRoundAdvanced);
      socket.off('participant:warning', onHostWarning);
      socket.off('competition:completed', onCompletionEvent);
    };
  }, [isJoined, roomCode, phase, typedText, currentRound]);

  // Anti-cheating & College Chrome Protections (Right Click, Devtools, Tab switch, Window blur)
  useEffect(() => {
    if (!isJoined) return;

    // 1. Block right-click context menu during active competition phases
    const handleContextMenu = (e: MouseEvent) => {
      if (phase === 'PREVIEW' || phase === 'TYPING') {
        e.preventDefault();
        setIntegrityWarning('Right-click context menu is restricted during the competition.');
        sound.warningBuzz();
      }
    };

    // 2. Block inspection shortcuts (F12, Ctrl+Shift+I, Ctrl+Shift+C, Ctrl+U)
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === 'F12' ||
        (e.ctrlKey && e.shiftKey && ['i', 'I', 'c', 'C', 'j', 'J'].includes(e.key)) ||
        (e.ctrlKey && ['u', 'U'].includes(e.key))
      ) {
        e.preventDefault();
        setIntegrityWarning('Developer shortcuts (F12/Inspect) are restricted during the competition.');
        sound.warningBuzz();
      }
    };

    // 3. Tab switch / Window minimize detection
    const handleVisibilityChange = () => {
      if (document.hidden && phase === 'TYPING') {
        sound.warningBuzz();
        setIntegrityWarning('Focus lost: Switching tabs or minimizing is recorded for competition integrity.');
        const activeRoundId = currentRound?.id || currentRound?.roundId;
        if (competition && participantId) {
          api.reportIntegrity({
            competitionId: competition.id,
            participantId: participantId,
            roundId: activeRoundId,
            eventType: 'TAB_SWITCH',
            details: 'Participant switched tab or minimized browser window',
          });
        }
      }
    };

    // 4. Window blur
    const handleWindowBlur = () => {
      const activeRoundId = currentRound?.id || currentRound?.roundId;
      if (phase === 'TYPING' && competition && participantId) {
        api.reportIntegrity({
          competitionId: competition.id,
          participantId: participantId,
          roundId: activeRoundId,
          eventType: 'FOCUS_LOST',
          details: 'Window lost focus',
        });
      }
    };

    window.addEventListener('contextmenu', handleContextMenu);
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);

    return () => {
      window.removeEventListener('contextmenu', handleContextMenu);
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [isJoined, phase, competition, participantId, currentRound]);

  // Backspace and character event listener for replay logging
  const handleTextAreaKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Backspace') {
      backspaceCountRef.current++;
      const selStart = e.currentTarget.selectionStart;
      const selEnd = e.currentTarget.selectionEnd;
      if (selEnd - selStart > 1) {
        deletedWordsRef.current++;
      }
      const timeMs = typingStartTimeRef.current ? Math.max(0, Date.now() - typingStartTimeRef.current) : 0;
      replayEventsRef.current.push({
        t: timeMs,
        type: 'backspace',
        textSnapshot: typedText,
        cursorPos: selStart,
        backspaces: backspaceCountRef.current,
      });
    }
  };

  // Handle typing input and trigger autosave + telemetry progress
  const handleTypingChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setTypedText(val);

    const words = val.trim().split(/\s+/).filter(Boolean).length;
    const chars = val.length;

    const timeMs = typingStartTimeRef.current ? Math.max(0, Date.now() - typingStartTimeRef.current) : 1000;
    const elapsedMin = Math.max(0.016, timeMs / 60000);
    const liveWpm = Math.round((chars / 5) / elapsedMin);

    // Calculate approximate live word metrics for monitoring
    const refWords = (visibleText || previewText || currentRound?.referenceText || '').trim().split(/\s+/).map((w: string) => w.toLowerCase());
    const typedWordsList = val.trim().split(/\s+/).filter(Boolean);
    let liveCorrect = 0;
    let liveIncorrect = 0;
    typedWordsList.forEach((tw: string, idx: number) => {
      if (idx < refWords.length) {
        if (tw.toLowerCase().replace(/[^a-z0-9]/g, '') === refWords[idx].replace(/[^a-z0-9]/g, '')) {
          liveCorrect++;
        } else {
          liveIncorrect++;
        }
      } else {
        liveIncorrect++;
      }
    });
    const liveAccuracy = typedWordsList.length > 0 ? Math.round((liveCorrect / typedWordsList.length) * 100) : 100;

    // Record replay event
    replayEventsRef.current.push({
      t: timeMs,
      type: 'type',
      textSnapshot: val,
      cursorPos: e.target.selectionStart || val.length,
      wpm: liveWpm,
      accuracy: liveAccuracy,
      backspaces: backspaceCountRef.current,
    });

    // Throttled live spectator broadcast to host
    const now = Date.now();
    if (now - lastEmitTimeRef.current > 250) {
      lastEmitTimeRef.current = now;
      socket.emit('participant:live_typing', {
        roomCode,
        participantId,
        displayName,
        participantNumber,
        currentRound: currentRound?.roundNumber || 1,
        text: val,
        wpm: liveWpm,
        accuracy: liveAccuracy,
        wordsCount: words,
        correctWords: liveCorrect,
        incorrectWords: liveIncorrect,
        backspaceCount: backspaceCountRef.current,
        deletedWords: deletedWordsRef.current,
        progressPct: Math.min(100, Math.round((chars / Math.max(1, currentRound?.referenceText?.length || 200)) * 100)),
        remainingSeconds,
        status: 'Typing',
      });
    }

    // Debounced autosave
    if (autosaveTimeoutRef.current) clearTimeout(autosaveTimeoutRef.current);
    autosaveTimeoutRef.current = setTimeout(async () => {
      const activeRoundId = currentRound?.id || currentRound?.roundId;
      if (participantId && activeRoundId) {
        try {
          await api.autosaveDraft({
            participantId,
            roundId: activeRoundId,
            draftText: val,
          });
          const d = new Date();
          setLastSavedTime(d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
        } catch {
          // Silent catch in background autosave
        }
      }
    }, 2000);
  };

  // Prevent Paste into typing box
  const handlePaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    sound.warningBuzz();
    setIntegrityWarning('Paste action blocked. Please type the passage strictly from memory.');
    const activeRoundId = currentRound?.id || currentRound?.roundId;
    const timeMs = typingStartTimeRef.current ? Math.max(0, Date.now() - typingStartTimeRef.current) : 0;
    replayEventsRef.current.push({
      t: timeMs,
      type: 'paste',
      textSnapshot: typedText,
      backspaces: backspaceCountRef.current,
    });
    if (competition && participantId) {
      api.reportIntegrity({
        competitionId: competition.id,
        participantId,
        roundId: activeRoundId,
        eventType: 'PASTE_ATTEMPT',
        details: 'User attempted to paste text into the typing box',
      });
    }
  };

  // Fullscreen Toggle
  const toggleFullscreen = () => {
    sound.tick();
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      document.exitFullscreen().then(() => setIsFullscreen(false)).catch(() => {});
    }
  };

  // Final Submission Handler
  const handleSubmitAttempt = async (forcedByTimer: boolean = false) => {
    const activeRoundId = currentRound?.id || currentRound?.roundId;
    if (!participantId || !activeRoundId) {
      console.warn('Submission aborted: Missing participantId or activeRoundId', {
        participantId,
        activeRoundId,
        currentRound,
      });
      if (!forcedByTimer) {
        alert('Unable to submit: Participant or Round information is missing. Please refresh or rejoin.');
      }
      return;
    }
    if (submitting) return;

    try {
      setSubmitting(true);
      setShowSubmitConfirm(false);

      const res = await api.submitAttempt({
        participantId,
        roundId: activeRoundId,
        typedText,
        replayData: JSON.stringify(replayEventsRef.current),
        backspaceCount: backspaceCountRef.current,
        deletedWords: deletedWordsRef.current,
      });

      setMetrics(res.metrics);
      setPhase('SUBMITTED');
      sound.success();

      // Inform socket
      socket.emit('participant:submitted', {
        roomCode,
        participantId,
        displayName,
        roundId: activeRoundId,
        metrics: res.metrics,
      });
    } catch (err: any) {
      alert(err.message || 'Submission error');
    } finally {
      setSubmitting(false);
    }
  };

  const formatSeconds = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  // Step 1: Join Screen
  if (!isJoined) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="glass-panel w-full max-w-md rounded-2xl p-6 sm:p-8 border border-slate-700 shadow-2xl relative animate-fade-in">
          <div className="flex items-center justify-between mb-2">
            <button
              onClick={() => {
                sound.tick();
                onExit();
              }}
              className="text-slate-400 hover:text-white transition flex items-center space-x-1 text-xs"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Home</span>
            </button>
            <SoundToggle />
          </div>

          <div className="text-center mt-2 mb-6">
            <div className="w-12 h-12 rounded-2xl bg-brand-cyan/20 text-brand-cyan flex items-center justify-center mx-auto mb-3 shadow-lg shadow-brand-cyan/20">
              <Keyboard className="w-6 h-6" />
            </div>
            <h2 className="text-2xl font-bold text-white tracking-tight">Participant Portal</h2>
            <p className="text-xs text-slate-400 mt-1">Enter your room code and details to join the live tournament</p>
          </div>

          {joinError && (
            <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{joinError}</span>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleJoin(roomCode, displayName, participantNumber);
            }}
            className="space-y-4"
          >
            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1">
                Room Code
              </label>
              <input
                type="text"
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                placeholder="BLIND26"
                maxLength={10}
                className="w-full px-4 py-2.5 rounded-xl bg-dark-900 border border-slate-700 text-white font-mono font-bold tracking-widest text-sm focus:outline-none focus:border-brand-cyan uppercase"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1">
                Participant Full Name
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Rohit Sharma"
                maxLength={40}
                className="w-full px-4 py-2.5 rounded-xl bg-dark-900 border border-slate-700 text-white text-sm focus:outline-none focus:border-brand-cyan"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1">
                Participant ID / Roll No <span className="text-brand-cyan text-[10px] lowercase">(unique per room)</span>
              </label>
              <input
                type="text"
                value={participantNumber}
                onChange={(e) => setParticipantNumber(e.target.value)}
                placeholder="e.g. CS-2026-42"
                maxLength={30}
                className="w-full px-4 py-2.5 rounded-xl bg-dark-900 border border-slate-700 text-white text-sm focus:outline-none focus:border-brand-cyan font-mono"
                required
              />
            </div>

            {needsPassword && (
              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1">
                  Room Password
                </label>
                <input
                  type="password"
                  value={roomPassword}
                  onChange={(e) => setRoomPassword(e.target.value)}
                  placeholder="Enter room password"
                  className="w-full px-4 py-2.5 rounded-xl bg-dark-900 border border-amber-500/40 text-white text-sm focus:outline-none focus:border-brand-cyan"
                  required
                />
              </div>
            )}

            <button
              type="submit"
              disabled={joining}
              className="w-full py-3 px-4 rounded-xl bg-brand-cyan hover:bg-cyan-400 text-dark-950 font-bold text-sm flex items-center justify-center space-x-2 transition shadow-lg shadow-brand-cyan/20 disabled:opacity-50"
            >
              <span>{joining ? 'Connecting to Room...' : 'Join Competition'}</span>
            </button>
          </form>

          {/* College LAN badge */}
          <div className="mt-5 text-center text-[11px] text-slate-500 flex items-center justify-center space-x-1.5 font-mono">
            <Shield className="w-3.5 h-3.5 text-emerald-400" />
            <span>LAN Network Sync • Anti-Cheat Enabled</span>
          </div>
        </div>
      </div>
    );
  }

  // Step 2: Waiting Lobby
  if (phase === 'WAITING') {
    return (
      <div className="min-h-screen flex flex-col justify-between p-4 sm:p-8">
        <header className="flex items-center justify-between max-w-4xl w-full mx-auto pb-4 border-b border-slate-800">
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 rounded-lg bg-brand-cyan/20 text-brand-cyan flex items-center justify-center font-bold">
              <Keyboard className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-sm font-bold text-white">{competition?.name || 'Blind Typing Competition'}</h1>
              <p className="text-xs text-slate-400 font-mono">Room: {roomCode} • Participant: {displayName}</p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <SoundToggle />
            <button
              onClick={toggleFullscreen}
              className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white transition"
              title="Toggle Fullscreen"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
            <button
              onClick={() => {
                sound.tick();
                onExit();
              }}
              className="text-xs text-slate-400 hover:text-white px-2.5 py-1.5 rounded-lg bg-slate-800 transition"
            >
              Exit
            </button>
          </div>
        </header>

        <main className="max-w-xl w-full mx-auto glass-panel p-8 rounded-2xl text-center space-y-6 my-auto shadow-2xl border-slate-800 animate-fade-in">
          <div className="w-16 h-16 rounded-full bg-brand-cyan/10 border border-brand-cyan/30 text-brand-cyan flex items-center justify-center mx-auto animate-pulse shadow-lg shadow-brand-cyan/20">
            <Clock className="w-8 h-8" />
          </div>

          <div>
            <h2 className="text-2xl font-black text-white">Waiting for Host to Begin</h2>
            <p className="text-xs text-slate-400 mt-2">
              Next Up: <span className="text-brand-cyan font-bold">{currentRound?.title || 'Round 1'}</span>
            </p>
          </div>

          <div className="p-4 rounded-xl bg-dark-900 border border-slate-800 text-left text-xs space-y-2 text-slate-300">
            <div className="font-bold text-white uppercase tracking-wider text-[11px] mb-1 flex items-center space-x-1.5">
              <Shield className="w-3.5 h-3.5 text-brand-cyan" />
              <span>Tournament Rules</span>
            </div>
            <p>1. <strong className="text-amber-400">Preview Phase:</strong> You have {currentRound?.previewDurationSec || 30}s to memorize the passage.</p>
            <p>2. <strong className="text-brand-cyan">Blind Typing:</strong> The passage vanishes completely. Type accurately from memory.</p>
            <p>3. <strong className="text-emerald-400">Scoring:</strong> 70% weighted accuracy, 30% net typing speed.</p>
            <p>4. <strong className="text-rose-400">Integrity:</strong> Pasting is blocked. Do not switch tabs or minimize the window.</p>
          </div>

          <div className="inline-flex items-center space-x-2 text-xs font-mono text-emerald-400 bg-emerald-500/10 px-3.5 py-1.5 rounded-full border border-emerald-500/20">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>
            <span>Synchronized with College Server • Ready</span>
          </div>
        </main>

        <footer className="text-center text-xs text-slate-500">
          Please keep this browser window focused. The round will start automatically!
        </footer>
      </div>
    );
  }

  // Step 3: Memorization / Preview Phase
  if (phase === 'PREVIEW') {
    return (
      <div className="min-h-screen flex flex-col p-4 sm:p-8 max-w-4xl mx-auto space-y-5 animate-fade-in">
        <header className="flex items-center justify-between pb-4 border-b border-slate-800">
          <div>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-400 border border-amber-500/30 font-mono uppercase">
              Phase 1: Memorization
            </span>
            <h1 className="text-xl font-black text-white mt-1">{currentRound?.title}</h1>
          </div>

          <div className="flex items-center space-x-3">
            <SoundToggle />
            <button
              onClick={toggleFullscreen}
              className="p-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white"
              title="Fullscreen"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>

            {/* Countdown Clock */}
            <div className="flex items-center space-x-3 bg-amber-500/10 border border-amber-500/30 px-4 py-2 rounded-xl shadow-lg shadow-amber-500/10">
              <Eye className="w-5 h-5 text-amber-400 animate-pulse" />
              <div>
                <span className="block text-[9px] uppercase font-bold text-amber-400">Memorize Time</span>
                <span className="font-mono text-2xl font-black text-amber-400">{formatSeconds(remainingSeconds)}</span>
              </div>
            </div>
          </div>
        </header>

        {/* Warning Banner */}
        <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs flex items-center space-x-3">
          <EyeOff className="w-5 h-5 shrink-0 text-amber-400 animate-pulse" />
          <span>
            <strong>Attention:</strong> Read and memorize this text thoroughly. When the clock hits 0:00, this reference passage will vanish completely and blind typing will begin!
          </span>
        </div>

        {/* Reference Passage View */}
        <div className="flex-1 glass-panel p-6 sm:p-8 rounded-2xl border-amber-500/30 shadow-2xl overflow-y-auto">
          <div className="font-mono text-base sm:text-lg text-slate-100 whitespace-pre-wrap leading-relaxed select-none">
            {previewText}
          </div>
        </div>
      </div>
    );
  }

  // Step 4: Blind Typing Phase
  if (phase === 'TYPING') {
    const wordCount = typedText.trim().split(/\s+/).filter(Boolean).length;
    const charCount = typedText.length;
    const expectedChars = Math.max(1, currentRound?.referenceText?.length || 250);
    const progressPct = Math.min(100, Math.round((charCount / expectedChars) * 100));

    // Live estimated WPM
    const elapsedMinutes = typingStartTimeRef.current ? Math.max(0.1, (Date.now() - typingStartTimeRef.current) / 60000) : 0.1;
    const liveWpm = Math.round((charCount / 5) / elapsedMinutes);

    return (
      <div className="min-h-screen flex flex-col p-4 sm:p-6 max-w-5xl mx-auto space-y-4 animate-fade-in">
        {/* Header Bar */}
        <header className="glass-panel p-4 rounded-xl flex items-center justify-between gap-4">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-xl bg-brand-cyan/20 text-brand-cyan flex items-center justify-center font-bold">
              <EyeOff className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className="font-bold text-white text-sm">{currentRound?.title}</span>
                <span className="px-2 py-0.5 rounded text-[10px] bg-brand-cyan/20 text-brand-cyan font-mono font-bold">
                  BLIND TYPING
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Participant: <span className="text-white font-semibold">{displayName}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-3">
            <SoundToggle />

            {/* Font Size Selector */}
            <div className="hidden sm:flex items-center space-x-1 bg-dark-900 p-1 rounded-lg border border-slate-800">
              <button
                onClick={() => setFontSize('normal')}
                className={`p-1.5 rounded text-xs ${fontSize === 'normal' ? 'bg-slate-700 text-white' : 'text-slate-400'}`}
                title="Normal Font"
              >
                <Type className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setFontSize('large')}
                className={`p-1.5 rounded text-xs ${fontSize === 'large' ? 'bg-slate-700 text-white' : 'text-slate-400'}`}
                title="Large Font"
              >
                <Type className="w-4 h-4 font-bold" />
              </button>
            </div>

            <button
              onClick={toggleFullscreen}
              className="p-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white"
              title="Fullscreen"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>

            {/* Urgent Server Countdown Clock */}
            <div className={`px-4 py-1.5 rounded-xl border flex items-center space-x-2.5 ${
              remainingSeconds <= 15
                ? 'bg-rose-500/20 border-rose-500/40 text-rose-400 animate-pulse shadow-lg shadow-rose-500/20'
                : 'bg-dark-900 border-slate-700 text-brand-cyan'
            }`}>
              <Clock className="w-4 h-4" />
              <div>
                <span className="block text-[9px] uppercase font-bold text-slate-400">Time Left</span>
                <span className="font-mono text-xl sm:text-2xl font-black">{formatSeconds(remainingSeconds)}</span>
              </div>
            </div>
          </div>
        </header>

        {/* Live Progress Bar */}
        <div className="w-full bg-dark-900 h-1.5 rounded-full overflow-hidden border border-slate-800">
          <div
            className="h-full bg-gradient-to-r from-brand-cyan to-brand-emerald transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Integrity Alert Toast (if triggered) */}
        {integrityWarning && (
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs flex items-center justify-between animate-fade-in">
            <div className="flex items-center space-x-2">
              <ShieldAlert className="w-4 h-4 shrink-0 text-amber-400" />
              <span>{integrityWarning}</span>
            </div>
            <button
              onClick={() => setIntegrityWarning(null)}
              className="text-slate-400 hover:text-white text-xs ml-4 font-semibold"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Host Warning Banner */}
        {hostWarning && (
          <div className="p-4 rounded-xl bg-rose-500/15 border-2 border-rose-500/50 text-rose-300 text-sm flex items-center justify-between animate-fade-in shadow-lg shadow-rose-500/10">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-full bg-rose-500/30 flex items-center justify-center animate-pulse">
                <AlertCircle className="w-5 h-5 text-rose-400" />
              </div>
              <div>
                <div className="text-xs font-bold text-rose-400 uppercase tracking-wider">⚠️ Official Warning from Host</div>
                <div className="text-sm text-white mt-0.5">{hostWarning}</div>
              </div>
            </div>
            <button
              onClick={() => { setHostWarning(null); socket.emit('participant:acknowledge_warning', { roomCode, participantId }); }}
              className="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 text-xs font-bold transition"
            >
              Acknowledge
            </button>
          </div>
        )}

        {/* Visible Mode: Reference Text During Typing */}
        {visibleText && phase === 'TYPING' && (
          <div className="p-4 rounded-xl bg-slate-900/50 border border-brand-cyan/20">
            <div className="text-[10px] text-brand-cyan uppercase font-semibold tracking-wider mb-2 flex items-center space-x-1.5">
              <Eye className="w-3 h-3" />
              <span>Reference Text (Visible Mode)</span>
            </div>
            <div className="font-mono text-xs text-slate-300 whitespace-pre-wrap leading-relaxed">
              {visibleText}
            </div>
          </div>
        )}

        {/* Blind Typing Editor Box */}
        <div className="flex-1 flex flex-col glass-panel p-4 sm:p-6 rounded-2xl border-brand-cyan/20 shadow-2xl relative">
          <div className="flex items-center justify-between pb-3 mb-2 border-b border-slate-800 text-xs text-slate-400">
            <span className="font-semibold uppercase tracking-wider text-slate-300 flex items-center space-x-1.5">
              <span>Your Typing Area (Passage is Hidden)</span>
            </span>
            <div className="flex items-center space-x-4 font-mono text-[11px]">
              <span>Words: <strong className="text-white">{wordCount}</strong></span>
              <span>Chars: <strong className="text-white">{charCount}</strong></span>
              <span className="text-brand-cyan">Est: <strong>{liveWpm} WPM</strong></span>
              <span className="text-slate-500 flex items-center space-x-1">
                <Save className="w-3 h-3 text-emerald-400" />
                <span>Autosaved: {lastSavedTime}</span>
              </span>
            </div>
          </div>

          <textarea
            ref={typingInputRef}
            value={typedText}
            onChange={handleTypingChange}
            onKeyDown={handleTextAreaKeyDown}
            onPaste={handlePaste}
            placeholder="Type the passage here from memory. When finished, click 'Submit Attempt' below..."
            className={`w-full flex-1 min-h-[300px] p-4 rounded-xl bg-dark-950/80 border border-slate-800 text-slate-100 font-mono resize-none focus:outline-none focus:border-brand-cyan focus:ring-1 focus:ring-brand-cyan leading-relaxed transition ${
              fontSize === 'large' ? 'text-lg' : fontSize === 'xl' ? 'text-xl' : 'text-base'
            }`}
            autoFocus
            spellCheck={false}
            autoComplete="off"
            autoCorrect="off"
          />

          {/* Action Bar */}
          <div className="mt-4 pt-3 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3">
            <span className="text-[11px] text-amber-400 flex items-center space-x-1.5">
              <span>⚠️ Notice: Once you click submit, your attempt is permanently locked and cannot be edited.</span>
            </span>

            <button
              onClick={() => handleSubmitAttempt(false)}
              disabled={submitting}
              className="w-full sm:w-auto py-2.5 px-6 rounded-xl bg-gradient-to-r from-brand-cyan to-brand-emerald text-dark-950 font-bold text-xs flex items-center justify-center space-x-2 transition shadow-lg shadow-brand-cyan/20 hover:opacity-95 disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              <span>{submitting ? 'Submitting & Scoring...' : 'Submit Attempt Now'}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Step 5: Submitted & Evaluation Scorecard
  return (
    <div className="min-h-screen flex flex-col justify-between p-4 sm:p-8 max-w-4xl mx-auto space-y-6 animate-fade-in">
      <header className="flex items-center justify-between pb-4 border-b border-slate-800">
        <div className="flex items-center space-x-3">
          <div className="w-9 h-9 rounded-xl bg-brand-emerald/20 text-brand-emerald flex items-center justify-center font-bold">
            <CheckCircle className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-bold text-white">Round Completed</h1>
            <p className="text-xs text-slate-400 font-mono">
              {currentRound?.title} • Participant: {displayName}
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <SoundToggle />
          <button
            onClick={() => {
              sound.tick();
              onExit();
            }}
            className="text-xs text-slate-400 hover:text-white px-3 py-1.5 rounded-lg bg-slate-800 transition"
          >
            Exit to Home
          </button>
        </div>
      </header>

      <main className="glass-panel p-6 sm:p-8 rounded-2xl shadow-2xl border-slate-800 space-y-6">
        <div className="text-center">
          <span className="px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-mono inline-block mb-3">
            Attempt Verified & Scored
          </span>
          <h2 className="text-3xl font-black text-white">Your Round Scorecard</h2>
          <p className="text-xs text-slate-400 mt-1">
            Calculated via server-authoritative character and word alignment
          </p>
        </div>

        {/* Scorecard Hero Metrics */}
        {metrics && (() => {
          const spellingMistakes = metrics.spellingMistakes ?? (metrics.misspelledWords + metrics.missingWords + metrics.extraWords);
          return (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="p-4 rounded-xl bg-dark-900 border border-slate-800 text-center shadow-lg">
                  <span className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">
                    Net Typing Speed
                  </span>
                  <span className="text-3xl sm:text-4xl font-black text-brand-cyan font-mono">
                    {metrics.netWpm}
                    <span className="text-xs text-slate-500 font-normal ml-1">WPM</span>
                  </span>
                </div>

                <div className="p-4 rounded-xl bg-dark-900 border border-slate-800 text-center shadow-lg">
                  <span className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">
                    Gross Typing Speed
                  </span>
                  <span className="text-3xl sm:text-4xl font-black text-slate-300 font-mono">
                    {metrics.grossWpm}
                    <span className="text-xs text-slate-500 font-normal ml-1">WPM</span>
                  </span>
                </div>

                <div className="p-4 rounded-xl bg-dark-900 border border-slate-800 text-center shadow-lg">
                  <span className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">
                    Accuracy Percentage
                  </span>
                  <span className="text-3xl sm:text-4xl font-black text-brand-emerald">
                    {metrics.accuracy}%
                  </span>
                </div>

                <div className="p-4 rounded-xl bg-dark-900 border border-slate-800 text-center shadow-lg">
                  <span className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">
                    Time Taken
                  </span>
                  <span className="text-3xl sm:text-4xl font-black text-slate-300 font-mono">
                    {formatSeconds(metrics.timeTakenSeconds)}
                  </span>
                </div>
              </div>

              {/* Word & Spelling Accuracy Row */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                <div className="p-3.5 rounded-xl bg-dark-950 border border-emerald-500/20">
                  <span className="block text-[11px] font-bold text-emerald-400 uppercase tracking-wider mb-0.5">
                    Correct Words
                  </span>
                  <span className="text-2xl font-black text-white font-mono">{metrics.matchedWords}</span>
                </div>

                <div className="p-3.5 rounded-xl bg-dark-950 border border-rose-500/20">
                  <span className="block text-[11px] font-bold text-rose-400 uppercase tracking-wider mb-0.5">
                    Incorrect Words
                  </span>
                  <span className="text-2xl font-black text-rose-400 font-mono">{metrics.misspelledWords}</span>
                </div>

                <div className="p-3.5 rounded-xl bg-dark-950 border border-amber-500/20">
                  <span className="block text-[11px] font-bold text-amber-400 uppercase tracking-wider mb-0.5">
                    Total Spelling Mistakes
                  </span>
                  <span className="text-2xl font-black text-amber-400 font-mono">{spellingMistakes}</span>
                </div>

                <div className="p-3.5 rounded-xl bg-dark-950 border border-brand-cyan/20">
                  <span className="block text-[11px] font-bold text-brand-cyan uppercase tracking-wider mb-0.5">
                    Final Score
                  </span>
                  <span className="text-2xl font-black text-brand-cyan font-mono">{metrics.finalScore}<span className="text-xs text-slate-500 font-normal">/100</span></span>
                </div>
              </div>

              <div className="text-[11px] text-slate-400 text-center bg-slate-900/50 p-2.5 rounded-lg border border-slate-800">
                Formula: <code className="text-brand-cyan">WPM = (Total Correct Characters / 5) / Time in Minutes</code> • Speed and spelling accuracy are evaluated independently • Capitalization differences are not penalized.
              </div>
            </div>
          );
        })()}

        {/* Detailed Alignment Breakdown */}
        {metrics && (
          <div className="p-5 rounded-xl bg-dark-950 border border-slate-800/80 font-mono text-xs space-y-4">
            <div className="font-bold text-slate-300 uppercase tracking-wider text-[11px] pb-2 border-b border-slate-800">
              Alignment Analysis
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[11px]">
              <div>
                <span className="text-slate-500 block">Correct Characters</span>
                <span className="text-emerald-400 font-bold text-sm">{metrics.correctCharacters}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Substituted Chars</span>
                <span className="text-rose-400 font-bold text-sm">{metrics.substitutions}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Omitted Chars</span>
                <span className="text-amber-400 font-bold text-sm">{metrics.deletions}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Extra Characters</span>
                <span className="text-blue-400 font-bold text-sm">{metrics.insertions}</span>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-800/60 grid grid-cols-3 gap-3 text-[11px]">
              <div>
                <span className="text-slate-500 block">Misspelled Words</span>
                <span className="text-rose-400 font-bold">{metrics.misspelledWords}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Missing Words</span>
                <span className="text-amber-400 font-bold">{metrics.missingWords}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Extra Words</span>
                <span className="text-blue-400 font-bold">{metrics.extraWords}</span>
              </div>
            </div>
          </div>
        )}

        {/* Locked Submission Display */}
        <div className="p-4 rounded-xl bg-slate-900/90 border border-slate-800 text-left space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-300 uppercase flex items-center space-x-1.5">
              <span>🔒 Submitted Response (Permanently Locked)</span>
            </span>
            <span className="text-[11px] text-emerald-400 font-mono font-semibold">Editing Disabled</span>
          </div>
          <div className="p-3 rounded-lg bg-dark-950 font-mono text-xs text-slate-300 whitespace-pre-wrap select-none max-h-36 overflow-y-auto border border-slate-800">
            {typedText || 'Attempt Submitted'}
          </div>
        </div>

        <div className="p-4 rounded-xl bg-brand-cyan/10 border border-brand-cyan/20 text-center text-xs text-brand-cyan font-medium">
          ⏳ Attempt finalized. Please wait for the host to advance to the next round. Your session will transition automatically!
        </div>
      </main>

      <footer className="text-center text-xs text-slate-500">
        Blind Script Typing Competition Platform • Official Attempt Receipt
      </footer>
    </div>
  );
};
