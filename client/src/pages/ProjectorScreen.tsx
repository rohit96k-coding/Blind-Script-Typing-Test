import React, { useState, useEffect, useRef } from 'react';
import QRCode from 'qrcode';
import confetti from 'canvas-confetti';
import {
  Trophy,
  Tv,
  Clock,
  Users,
  Eye,
  CheckCircle,
  Medal,
  Sparkles,
  Maximize2,
  Minimize2,
  ArrowLeft,
  Wifi,
  Copy,
  Check,
  ExternalLink
} from 'lucide-react';
import { api } from '../lib/api.js';
import { socket } from '../lib/socket.js';
import { LeaderboardEntry } from '../types/index.js';
import { SoundToggle } from '../components/SoundToggle.js';
import { CollegeLabModal } from '../components/CollegeLabModal.js';
import { copyToClipboard } from '../lib/clipboard.js';
import { buildAppUrl, isPrivateOrLocalHost } from '../lib/urls.js';
import { sound } from '../lib/sound.js';

interface ProjectorScreenProps {
  roomCode: string;
  onExit: () => void;
}

export const ProjectorScreen: React.FC<ProjectorScreenProps> = ({
  roomCode,
  onExit,
}) => {
  const [competition, setCompetition] = useState<any | null>(null);
  const [mode, setMode] = useState<'lobby' | 'preview' | 'typing' | 'results' | 'championship'>('lobby');
  const [currentRound, setCurrentRound] = useState<any | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [totalSeconds, setTotalSeconds] = useState(0);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [participantProgress, setParticipantProgress] = useState<Record<string, { words: number; progress: number }>>({});
  const [isFullscreen, setIsFullscreen] = useState(false);

  const qrCanvasRef = useRef<HTMLCanvasElement>(null);

  const isPublicHost = !isPrivateOrLocalHost();
  const [lanIp, setLanIp] = useState<string>(() => (isPrivateOrLocalHost() ? window.location.hostname : ''));
  const [publicUrl, setPublicUrl] = useState<string>('');
  const [qrTargetType, setQrTargetType] = useState<'internet' | 'wifi'>(() => (isPublicHost ? 'internet' : 'wifi'));
  const [copiedLink, setCopiedLink] = useState(false);
  const [showLabModal, setShowLabModal] = useState(false);

  const fetchRoomData = async () => {
    try {
      const net = await api.getNetworkInfo().catch(() => null);
      if (net?.publicUrl && net.publicUrl.trim() !== '') {
        setPublicUrl(net.publicUrl.trim());
        setQrTargetType('internet');
      }
      if (net?.lanIp && net.lanIp !== 'localhost') {
        setLanIp(net.lanIp);
      } else if (window.location.hostname !== 'localhost') {
        setLanIp(window.location.hostname);
      }

      const res = await api.getRoomInfo(roomCode);
      if (res.competition) {
        setCompetition(res.competition);
        const round = res.competition.rounds.find(
          (r: any) => r.roundNumber === res.competition.currentRoundNumber
        );
        setCurrentRound(round);

        // Fetch leaderboard as well
        const lbRes = await api.getLeaderboard(res.competition.id);
        if (lbRes.leaderboard) {
          setLeaderboard(lbRes.leaderboard);
        }
      }
    } catch (err) {
      console.error('Projector failed to fetch room info:', err);
    }
  };

  useEffect(() => {
    fetchRoomData();

    socket.emit('join_room', {
      roomCode,
      role: 'projector',
    });

    const onModeChanged = (data: { mode: string }) => {
      setMode(data.mode as any);
      fetchRoomData();
      if (data.mode === 'championship') {
        triggerConfetti();
      }
    };

    const onTimerTick = (data: { phase: string; remainingSeconds: number; totalSeconds: number }) => {
      setRemainingSeconds(data.remainingSeconds);
      setTotalSeconds(data.totalSeconds);
      if (data.phase === 'PREVIEW' && mode !== 'preview') setMode('preview');
      if (data.phase === 'TYPING' && mode !== 'typing') setMode('typing');
    };

    const onPreviewStarted = (data: any) => {
      setCurrentRound(data);
      setRemainingSeconds(data.previewDurationSec);
      setTotalSeconds(data.previewDurationSec);
      setMode('preview');
      sound.roundStart();
    };

    const onTypingStarted = (data: any) => {
      setCurrentRound(data);
      setRemainingSeconds(data.typingDurationSec);
      setTotalSeconds(data.typingDurationSec);
      setMode('typing');
      sound.roundStart();
    };

    const onProgress = (data: any) => {
      setParticipantProgress((prev) => ({
        ...prev,
        [data.participantId]: {
          words: data.wordsCount,
          progress: data.progressPct,
        },
      }));
    };

    const onSubmitted = () => {
      fetchRoomData();
    };

    const onLeaderboardUpdate = (data: any) => {
      if (data?.leaderboard) {
        setLeaderboard(data.leaderboard);
      }
    };

    const onPublicUrlReady = (data: { publicUrl: string }) => {
      if (data?.publicUrl) {
        setPublicUrl(data.publicUrl.trim());
        setQrTargetType('internet');
      }
    };

    socket.on('projector:mode_changed', onModeChanged);
    socket.on('round:timer_tick', onTimerTick);
    socket.on('round:preview_started', onPreviewStarted);
    socket.on('round:typing_started', onTypingStarted);
    socket.on('projector:participant_progress', onProgress);
    socket.on('projector:participant_submitted', onSubmitted);
    socket.on('competition:leaderboard_update', onLeaderboardUpdate);
    socket.on('network:public_url_ready', onPublicUrlReady);

    return () => {
      socket.off('projector:mode_changed', onModeChanged);
      socket.off('round:timer_tick', onTimerTick);
      socket.off('round:preview_started', onPreviewStarted);
      socket.off('round:typing_started', onTypingStarted);
      socket.off('projector:participant_progress', onProgress);
      socket.off('projector:participant_submitted', onSubmitted);
      socket.off('competition:leaderboard_update', onLeaderboardUpdate);
      socket.off('network:public_url_ready', onPublicUrlReady);
    };
  }, [roomCode, mode]);

  // Generate QR code based on selected network mode: Public URL or Local Wi-Fi
  const getActiveJoinUrl = () => {
    if (qrTargetType === 'internet' && publicUrl) {
      return buildAppUrl(`/join/${roomCode}`, publicUrl);
    }
    if (isPublicHost) {
      return buildAppUrl(`/join/${roomCode}`);
    }
    const activeHost = lanIp || window.location.hostname;
    const activePort = window.location.port || '5173';
    return `http://${activeHost}:${activePort}/join/${roomCode}`;
  };

  useEffect(() => {
    if (qrCanvasRef.current) {
      const joinUrl = getActiveJoinUrl();
      QRCode.toCanvas(qrCanvasRef.current, joinUrl, {
        width: 195,
        margin: 2,
        color: {
          dark: '#06b6d4',
          light: '#07090e',
        },
      }).catch(console.error);
    }
  }, [competition, mode, lanIp, publicUrl, qrTargetType, roomCode]);

  const triggerConfetti = () => {
    sound.victoryFanfare();
    confetti({
      particleCount: 120,
      spread: 80,
      origin: { y: 0.6 },
    });
    setTimeout(() => {
      confetti({
        particleCount: 80,
        angle: 60,
        spread: 60,
        origin: { x: 0 },
      });
      confetti({
        particleCount: 80,
        angle: 120,
        spread: 60,
        origin: { x: 1 },
      });
    }, 400);
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

  const formatSeconds = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  return (
    <div className="min-h-screen bg-dark-950 text-white flex flex-col justify-between p-6 sm:p-10 select-none overflow-hidden">
      {/* Top Projector Header */}
      <header className="flex items-center justify-between border-b border-slate-800 pb-5">
        <div className="flex items-center space-x-4">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-brand-cyan to-brand-emerald flex items-center justify-center font-bold shadow-lg shadow-brand-cyan/25">
            <Trophy className="w-6 h-6 text-dark-950 font-black" />
          </div>
          <div>
            <span className="text-xs uppercase tracking-widest font-mono text-brand-cyan font-bold">
              Audience Projector Screen
            </span>
            <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
              {competition?.name || 'Blind Script Typing Championship'}
            </h1>
          </div>
        </div>

        {/* Mode Selector & Controls */}
        <div className="flex items-center space-x-3">
          {/* College Lab Setup Modal Trigger */}
          <button
            onClick={() => {
              sound.tick();
              setShowLabModal(true);
            }}
            className="px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 font-semibold text-xs flex items-center space-x-1.5 transition shadow-sm"
            title="College Lab Network Guide"
          >
            <Wifi className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Lab Setup</span>
          </button>

          <SoundToggle />

          <div className="bg-dark-900 border border-slate-800 rounded-xl p-1 flex items-center space-x-1 text-xs">
            {(['lobby', 'preview', 'typing', 'results', 'championship'] as const).map((m) => (
              <button
                key={m}
                onClick={() => {
                  sound.tick();
                  setMode(m);
                  if (m === 'championship') triggerConfetti();
                }}
                className={`px-3 py-1.5 rounded-lg capitalize font-semibold transition ${
                  mode === m ? 'bg-brand-cyan text-dark-950 font-bold' : 'text-slate-400 hover:text-white'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <button
            onClick={toggleFullscreen}
            className="p-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-300 hover:text-white transition"
            title="Toggle Fullscreen"
          >
            {isFullscreen ? <Minimize2 className="w-5 h-5" /> : <Maximize2 className="w-5 h-5" />}
          </button>

          <button
            onClick={() => {
              sound.tick();
              onExit();
            }}
            className="p-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 hover:text-white transition"
            title="Exit Projector"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Main View Area */}
      <main className="flex-1 flex flex-col justify-center items-center py-8">
        {/* MODE: LOBBY */}
        {mode === 'lobby' && (
          <div className="max-w-5xl w-full grid grid-cols-1 md:grid-cols-2 gap-10 items-center">
            {/* Left Column: Big Room Code & QR */}
            <div className="glass-panel p-6 sm:p-8 rounded-3xl border border-brand-cyan/30 text-center space-y-4 shadow-2xl">
              <div>
                <span className="text-xs uppercase tracking-widest font-bold text-slate-300 block mb-2">
                  📱 Scan QR with Phone or Laptop
                </span>

                {/* Network Mode Switcher (only show Internet option if publicUrl configured) */}
                {publicUrl ? (
                  <div className="inline-flex p-1 bg-dark-950 rounded-xl border border-slate-800 mb-3 text-xs">
                    <button
                      onClick={() => setQrTargetType('wifi')}
                      className={`px-3 py-1 rounded-lg font-semibold transition ${
                        qrTargetType === 'wifi'
                          ? 'bg-brand-emerald text-dark-950 font-bold shadow-md shadow-brand-emerald/20'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      📶 Same College Wi-Fi / LAN
                    </button>
                    <button
                      onClick={() => setQrTargetType('internet')}
                      className={`px-3 py-1 rounded-lg font-semibold transition ${
                        qrTargetType === 'internet'
                          ? 'bg-brand-cyan text-dark-950 font-bold shadow-md shadow-brand-cyan/20'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      🌐 Internet Tunnel
                    </button>
                  </div>
                ) : (
                  <div className="inline-flex items-center space-x-1.5 px-3 py-1 bg-dark-950 rounded-xl border border-slate-800 mb-3 text-xs text-brand-emerald">
                    <Wifi className="w-3.5 h-3.5" />
                    <span className="font-semibold">College Wi-Fi / LAN Network</span>
                  </div>
                )}

                <div className="my-2 flex justify-center">
                  <div className="p-3 bg-dark-950 rounded-2xl border-2 border-brand-cyan/40 shadow-xl">
                    <canvas ref={qrCanvasRef} />
                  </div>
                </div>
              </div>

              {/* Direct Link Display */}
              <div className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 text-xs text-slate-300 space-y-2">
                <div className="text-[10px] text-slate-400 uppercase font-mono tracking-wider flex items-center justify-between">
                  <span>
                    {(qrTargetType === 'internet' && publicUrl) || isPublicHost ? '🌐 Live Public Join Link:' : '📶 College Lab LAN Link:'}
                  </span>
                  <span className="text-emerald-400 font-bold text-[10px]">Active</span>
                </div>
                <a
                  href={getActiveJoinUrl()}
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono text-brand-cyan hover:text-cyan-300 font-bold break-all select-all text-xs block transition hover:underline"
                >
                  {getActiveJoinUrl()}
                </a>
                <div className="flex items-center space-x-2 pt-1">
                  <button
                    onClick={async () => {
                      const ok = await copyToClipboard(getActiveJoinUrl());
                      if (ok) {
                        sound.tick();
                        setCopiedLink(true);
                        setTimeout(() => setCopiedLink(false), 2000);
                      }
                    }}
                    className="flex-1 py-1.5 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 transition font-sans inline-flex items-center justify-center space-x-1"
                  >
                    {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedLink ? 'Copied' : 'Copy Link'}</span>
                  </button>
                  <a
                    href={getActiveJoinUrl()}
                    target="_blank"
                    rel="noreferrer"
                    className="py-1.5 px-3 rounded-lg bg-brand-cyan hover:bg-cyan-400 text-dark-950 font-bold text-xs inline-flex items-center space-x-1 transition"
                  >
                    <span>Open</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>

              <div>
                <span className="text-xs uppercase font-mono text-slate-500">Official Room Code</span>
                <div className="text-5xl font-black font-mono tracking-widest text-brand-cyan mt-1">
                  {roomCode}
                </div>
              </div>
            </div>

            {/* Right Column: Participant Roster Status */}
            <div className="glass-panel p-8 sm:p-10 rounded-3xl border border-slate-800 space-y-6">
              <div className="flex items-center justify-between pb-4 border-b border-slate-800">
                <div className="flex items-center space-x-3">
                  <div className="w-10 h-10 rounded-xl bg-brand-emerald/20 text-brand-emerald flex items-center justify-center font-bold">
                    <Users className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-white">Registered Typists</h2>
                    <p className="text-xs text-slate-400">Waiting for official start</p>
                  </div>
                </div>

                <div className="text-right">
                  <span className="text-3xl font-black text-brand-emerald font-mono">
                    {competition?.participants?.length || 0}
                  </span>
                  <span className="text-xs text-slate-500 block font-mono">Ready</span>
                </div>
              </div>

              {/* Live Participant Grid Chips */}
              <div className="flex flex-wrap gap-2.5 max-h-[300px] overflow-y-auto pr-1">
                {competition?.participants?.map((p: any) => (
                  <div
                    key={p.id}
                    className="px-3.5 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs font-semibold text-slate-200 flex items-center space-x-2"
                  >
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                    <span>{p.displayName}</span>
                  </div>
                ))}
                {(!competition?.participants || competition.participants.length === 0) && (
                  <p className="text-xs text-slate-500">Awaiting participants to join...</p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* MODE: PREVIEW */}
        {mode === 'preview' && (
          <div className="max-w-4xl w-full text-center space-y-8 glass-panel p-10 sm:p-16 rounded-3xl border-amber-500/40 shadow-2xl animate-fade-in">
            <div className="inline-flex items-center space-x-2 px-4 py-1.5 rounded-full bg-amber-500/20 text-amber-300 font-mono text-sm font-bold border border-amber-500/30">
              <Eye className="w-4 h-4" />
              <span>PASSAGE MEMORIZATION IN PROGRESS</span>
            </div>

            <div>
              <span className="text-xs text-slate-400 uppercase tracking-widest block font-bold">
                Reference Disappears In
              </span>
              <div className="font-mono text-7xl sm:text-9xl font-black tracking-tight text-amber-400 mt-2">
                {formatSeconds(remainingSeconds)}
              </div>
            </div>

            <p className="text-slate-300 text-sm sm:text-base max-w-lg mx-auto">
              Typists are currently memorizing the passage script. Once this clock hits 0:00, all reference text will vanish and blind typing begins.
            </p>
          </div>
        )}

        {/* MODE: LIVE TYPING */}
        {mode === 'typing' && (
          <div className="max-w-6xl w-full space-y-8 animate-fade-in">
            <div className="glass-panel p-8 rounded-3xl border-brand-cyan/30 flex flex-col md:flex-row items-center justify-between gap-6 shadow-2xl">
              <div>
                <span className="px-3 py-1 rounded-full text-xs font-bold font-mono bg-brand-cyan/20 text-brand-cyan border border-brand-cyan/30 uppercase">
                  Round {competition?.currentRoundNumber || 1} • Blind Typing Active
                </span>
                <h2 className="text-3xl font-black text-white mt-2">
                  {currentRound?.title || 'Speed & Accuracy Challenge'}
                </h2>
                <p className="text-xs text-slate-400 mt-1">Reference text is completely hidden from typists.</p>
              </div>

              {/* Huge Timer */}
              <div className="text-right">
                <span className="text-xs font-mono uppercase text-slate-400 block font-bold">Time Remaining</span>
                <span className={`font-mono text-6xl sm:text-7xl font-black tracking-tight ${
                  remainingSeconds <= 15 ? 'text-rose-400 animate-pulse' : 'text-brand-cyan'
                }`}>
                  {formatSeconds(remainingSeconds)}
                </span>
              </div>
            </div>

            {/* Live Typists Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {competition?.participants?.map((p: any) => {
                const prog = participantProgress[p.id] || { words: 0, progress: 0 };
                return (
                  <div key={p.id} className="glass-card p-4 rounded-2xl border border-slate-800 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-white text-xs truncate">{p.displayName}</span>
                      <span className="text-[10px] font-mono text-brand-cyan font-bold">{prog.words} words</span>
                    </div>
                    {/* Progress Bar */}
                    <div className="w-full h-2 rounded-full bg-slate-900 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-brand-cyan to-brand-emerald transition-all duration-300"
                        style={{ width: `${Math.min(100, prog.progress || 10)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* MODE: RESULTS & LEADERBOARD */}
        {(mode === 'results' || mode === 'championship') && (
          <div className="max-w-6xl w-full space-y-8 animate-fade-in">
            {/* Top 3 Championship Podium */}
            {leaderboard.length >= 3 && (
              <div className="grid grid-cols-3 gap-4 sm:gap-6 items-end max-w-3xl mx-auto mb-4">
                {/* 2nd Place Silver */}
                <div className="glass-panel p-5 rounded-2xl border-slate-400/30 text-center space-y-2 order-1 shadow-xl">
                  <div className="w-12 h-12 rounded-full bg-slate-400/20 text-slate-300 flex items-center justify-center mx-auto font-black text-xl">
                    2
                  </div>
                  <h3 className="font-bold text-white text-sm truncate">{leaderboard[1].displayName}</h3>
                  <div className="text-xl font-black font-mono text-slate-300">{leaderboard[1].totalScore} pts</div>
                  <div className="text-[11px] font-mono text-slate-400">{leaderboard[1].avgAccuracy}% Acc • {leaderboard[1].avgNetWpm} WPM</div>
                </div>

                {/* 1st Place Champion Gold */}
                <div className="glass-panel p-6 rounded-3xl border-amber-400/50 text-center space-y-3 order-2 shadow-2xl relative overflow-hidden bg-gradient-to-b from-amber-500/10 to-dark-900 scale-105">
                  <div className="w-14 h-14 rounded-full bg-amber-400/20 text-amber-400 flex items-center justify-center mx-auto font-black text-2xl shadow-lg shadow-amber-400/30">
                    <Trophy className="w-8 h-8" />
                  </div>
                  <span className="px-3 py-0.5 rounded-full bg-amber-400/20 text-amber-300 text-[10px] font-extrabold uppercase tracking-widest border border-amber-400/30">
                    CHAMPION
                  </span>
                  <h3 className="font-black text-white text-base truncate">{leaderboard[0].displayName}</h3>
                  <div className="text-3xl font-black font-mono text-amber-400">{leaderboard[0].totalScore} pts</div>
                  <div className="text-xs font-mono text-slate-300">{leaderboard[0].avgAccuracy}% Acc • {leaderboard[0].avgNetWpm} WPM</div>
                </div>

                {/* 3rd Place Bronze */}
                <div className="glass-panel p-5 rounded-2xl border-amber-700/30 text-center space-y-2 order-3 shadow-xl">
                  <div className="w-12 h-12 rounded-full bg-amber-700/20 text-amber-500 flex items-center justify-center mx-auto font-black text-xl">
                    3
                  </div>
                  <h3 className="font-bold text-white text-sm truncate">{leaderboard[2].displayName}</h3>
                  <div className="text-xl font-black font-mono text-amber-500">{leaderboard[2].totalScore} pts</div>
                  <div className="text-[11px] font-mono text-slate-400">{leaderboard[2].avgAccuracy}% Acc • {leaderboard[2].avgNetWpm} WPM</div>
                </div>
              </div>
            )}

            {/* Leaderboard Table */}
            <div className="glass-panel rounded-2xl overflow-hidden border border-slate-800 shadow-2xl">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-slate-900 text-slate-400 uppercase font-semibold text-xs border-b border-slate-800">
                  <tr>
                    <th className="py-3 px-6">Rank</th>
                    <th className="py-3 px-6">Participant</th>
                    <th className="py-3 px-4">Total Score</th>
                    <th className="py-3 px-4">Avg Accuracy</th>
                    <th className="py-3 px-4">Avg Net WPM</th>
                    <th className="py-3 px-4">Rounds Completed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 font-sans">
                  {leaderboard.map((item) => (
                    <tr
                      key={item.participantId}
                      className={`hover:bg-slate-800/30 transition ${item.rank <= 3 ? 'bg-slate-900/40' : ''}`}
                    >
                      <td className="py-3.5 px-6 font-mono font-bold">
                        {item.rank === 1 ? '🥇 #1' : item.rank === 2 ? '🥈 #2' : item.rank === 3 ? '🥉 #3' : `#${item.rank}`}
                      </td>
                      <td className="py-3.5 px-6 font-bold text-white">
                        {item.displayName}
                      </td>
                      <td className="py-3.5 px-4 font-mono font-black text-brand-cyan text-base">
                        {item.totalScore}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-emerald-400 font-bold">
                        {item.avgAccuracy}%
                      </td>
                      <td className="py-3.5 px-4 font-mono font-bold text-slate-200">
                        {item.avgNetWpm} WPM
                      </td>
                      <td className="py-3.5 px-4 font-mono text-slate-400">
                        {item.completedRounds}/{item.totalRounds}
                      </td>
                    </tr>
                  ))}
                  {leaderboard.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-500">
                        No submissions evaluated yet for this competition.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>

      {/* Footer Branding */}
      <footer className="border-t border-slate-800/80 pt-4 flex items-center justify-between text-xs text-slate-500">
        <span>Room Code: <strong className="text-brand-cyan font-mono">{roomCode}</strong></span>
        <span>Blind Script Typing Championship • Real-Time Auditorium Engine</span>
      </footer>

      {/* College Lab Modal */}
      <CollegeLabModal
        isOpen={showLabModal}
        onClose={() => setShowLabModal(false)}
        roomCode={roomCode}
      />
    </div>
  );
};
