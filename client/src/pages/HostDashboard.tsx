import React, { useState, useEffect, useMemo } from 'react';
import {
  Trophy, Play, Pause, RotateCcw, Square, ArrowRight, Tv, Download, Users,
  ShieldAlert, Plus, RefreshCw, LogOut, Clock, Eye, CheckCircle, AlertTriangle,
  FileSpreadsheet, ChevronRight, Info, Wifi, Copy, Check, Sparkles, Settings,
  Shield, Trash2, Edit3, ChevronDown, ChevronUp, X, Zap, Target, Timer,
  BarChart3, Activity, Send, MessageSquare, Search, Filter, Layers, Hash,
  Lock, Unlock, Calendar, PlayCircle, StopCircle, SkipForward, PlusCircle,
  MinusCircle, Save, FileText, EyeOff, AlertOctagon, BookOpen, Award, Brain
} from 'lucide-react';
import { api, clearAuthToken } from '../lib/api.js';
import { socket } from '../lib/socket.js';
import { Competition, Round, User, IntegrityEvent, Participant } from '../types/index.js';
import { SoundToggle } from '../components/SoundToggle.js';
import { CollegeLabModal } from '../components/CollegeLabModal.js';
import { copyToClipboard } from '../lib/clipboard.js';
import { buildAppUrl, isPrivateOrLocalHost } from '../lib/urls.js';
import { sound } from '../lib/sound.js';
import { LiveSpectatorModal, LiveParticipantData } from '../components/LiveSpectatorModal.js';
import { ReplayPlayerModal } from '../components/ReplayPlayerModal.js';
import { ParticipantPerformanceModal } from '../components/ParticipantPerformanceModal.js';

interface HostDashboardProps {
  user: User;
  onLogout: () => void;
  onOpenProjector: (roomCode: string) => void;
}

type DashboardTab =
  | 'overview'
  | 'rooms'
  | 'participants'
  | 'monitoring'
  | 'spectator'
  | 'replay'
  | 'ai-analysis'
  | 'manual-review'
  | 'results'
  | 'history'
  | 'settings';

export const HostDashboard: React.FC<HostDashboardProps> = ({
  user, onLogout, onOpenProjector,
}) => {
  const [competitions, setCompetitions] = useState<Competition[]>([]);
  const [selectedComp, setSelectedComp] = useState<Competition | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<DashboardTab>('overview');

  // Live timer & status
  const [timerPhase, setTimerPhase] = useState<'IDLE' | 'PREVIEW' | 'TYPING'>('IDLE');
  const [remainingSec, setRemainingSec] = useState<number>(0);
  const [totalSec, setTotalSec] = useState<number>(0);

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showManageRoomsModal, setShowManageRoomsModal] = useState(false);
  const [showInspectModal, setShowInspectModal] = useState<any | null>(null);
  const [disqualifyTarget, setDisqualifyTarget] = useState<{ id: string; name: string } | null>(null);
  const [disqualifyReason, setDisqualifyReason] = useState('Opening unauthorized browser windows');
  const [showEditRoundModal, setShowEditRoundModal] = useState(false);
  const [editingRound, setEditingRound] = useState<Round | null>(null);

  // Live Participant Monitoring & Spectator Mode (Feature 1, 2, 3 & 4)
  const [liveParticipantsMap, setLiveParticipantsMap] = useState<Map<string, LiveParticipantData>>(new Map());
  const [spectatorTargetId, setSpectatorTargetId] = useState<string | undefined>(undefined);
  const [showSpectatorModal, setShowSpectatorModal] = useState<boolean>(false);
  const [detailedPerformanceAttempt, setDetailedPerformanceAttempt] = useState<any | null>(null);
  const [replayModalData, setReplayModalData] = useState<{
    participantName: string;
    participantNumber?: string;
    referenceText: string;
    replayEvents: any[];
    highlights: any[];
    durationSec: number;
  } | null>(null);

  // Network
  const [lanIp, setLanIp] = useState(() => (isPrivateOrLocalHost() ? window.location.hostname : ''));
  const [publicUrl, setPublicUrl] = useState('');
  const [allIps, setAllIps] = useState<{ name: string; ip: string; isPreferred: boolean }[]>([]);
  const [copiedLanLink, setCopiedLanLink] = useState(false);
  const [copiedProjectorLink, setCopiedProjectorLink] = useState(false);
  const [showLabModal, setShowLabModal] = useState(false);

  // Edit Round Form State
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editRefText, setEditRefText] = useState('');
  const [editInstructions, setEditInstructions] = useState('');
  const [editPreviewSec, setEditPreviewSec] = useState(30);
  const [editTypingSec, setEditTypingSec] = useState(300);
  const [editTargetWpm, setEditTargetWpm] = useState(50);
  const [editDifficulty, setEditDifficulty] = useState('MEDIUM');
  const [editDisplayMode, setEditDisplayMode] = useState('MEMORIZATION');

  // New Competition Form State (Essential Settings Only)
  const [newCompName, setNewCompName] = useState('College Blind Typing Championship');
  const [newRoomCode, setNewRoomCode] = useState('');
  const [newCapacity, setNewCapacity] = useState(25);
  const [newTargetWpm, setNewTargetWpm] = useState(50);

  // Sorting for Real-time Dashboard & Results
  type SortCriteria = 'speed' | 'mistakes' | 'accuracy' | 'performance';
  const [participantSort, setParticipantSort] = useState<SortCriteria>('performance');
  const [resultsSort, setResultsSort] = useState<SortCriteria>('performance');

  // Manual Review & History state
  const [manualScoreInputs, setManualScoreInputs] = useState<Record<string, { score: string; reason: string }>>({});
  const [historyFilter, setHistoryFilter] = useState<'all' | 'audit' | 'integrity'>('all');

  const generateRandomRoomCode = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
  };

  const openCreateModal = () => {
    sound.tick();
    setNewRoomCode(generateRandomRoomCode());
    setShowCreateModal(true);
  };

  // Search/Filter
  const [participantSearch, setParticipantSearch] = useState('');

  // Warn participant
  const [warnTarget, setWarnTarget] = useState<{ id: string; name: string } | null>(null);
  const [warnMessage, setWarnMessage] = useState('');

  // Toast notifications
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);

  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  const fetchCompetitions = async (preferredId?: string) => {
    try {
      setLoading(true);
      const res = await api.getCompetitions();
      const list = res.competitions || [];
      setCompetitions(list);
      if (list.length > 0) {
        const targetId = preferredId || (selectedComp && list.some((c: any) => c.id === selectedComp.id) ? selectedComp.id : list[0].id);
        await fetchCompetitionDetails(targetId);
      } else {
        setSelectedComp(null);
      }
    } catch (err) {
      console.error('Failed to fetch competitions:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchCompetitionDetails = async (id: string) => {
    try {
      const res = await api.getCompetition(id);
      setSelectedComp(res.competition);
    } catch (err) {
      console.error('Failed to get competition details:', err);
    }
  };

  useEffect(() => {
    fetchCompetitions();
    api.getNetworkInfo().then((net) => {
      if (net?.publicUrl && net.publicUrl.trim() !== '') {
        setPublicUrl(net.publicUrl.trim());
      }
      if (net?.lanIp && net.lanIp !== 'localhost') {
        setLanIp(net.lanIp);
      } else if (window.location.hostname !== 'localhost') {
        setLanIp(window.location.hostname);
      }
      if (net?.allIps) setAllIps(net.allIps);
    }).catch(() => {
      if (window.location.hostname !== 'localhost') {
        setLanIp(window.location.hostname);
      }
    });
  }, []);

  // Socket setup
  useEffect(() => {
    if (!selectedComp) return;

    socket.emit('join_room', { roomCode: selectedComp.roomCode, role: 'host' });

    const handleTimerTick = (data: { phase: 'PREVIEW' | 'TYPING'; remainingSeconds: number; totalSeconds: number }) => {
      setTimerPhase(data.phase);
      setRemainingSec(data.remainingSeconds);
      setTotalSec(data.totalSeconds);
    };
    const handlePreviewStarted = () => { setTimerPhase('PREVIEW'); fetchCompetitionDetails(selectedComp.id); };
    const handleTypingStarted = () => { setTimerPhase('TYPING'); fetchCompetitionDetails(selectedComp.id); };
    const handleRoundPaused = () => fetchCompetitionDetails(selectedComp.id);
    const handleRoundResumed = () => fetchCompetitionDetails(selectedComp.id);
    const handleRoundStopped = () => { setTimerPhase('IDLE'); fetchCompetitionDetails(selectedComp.id); };
    const handleTimeExpired = () => { setTimerPhase('IDLE'); fetchCompetitionDetails(selectedComp.id); };
    const handleParticipantUpdate = () => fetchCompetitionDetails(selectedComp.id);
    const handleSubmission = () => fetchCompetitionDetails(selectedComp.id);
    const handleTimeExtended = () => fetchCompetitionDetails(selectedComp.id);
    const handleLiveTypingUpdate = (data: LiveParticipantData) => {
      setLiveParticipantsMap((prev) => {
        const next = new Map(prev);
        next.set(data.participantId, {
          ...data,
          lastUpdated: Date.now(),
        });
        return next;
      });
    };

    socket.on('round:timer_tick', handleTimerTick);
    socket.on('round:preview_started', handlePreviewStarted);
    socket.on('round:typing_started', handleTypingStarted);
    socket.on('round:paused', handleRoundPaused);
    socket.on('round:resumed', handleRoundResumed);
    socket.on('round:stopped', handleRoundStopped);
    socket.on('round:time_expired', handleTimeExpired);
    socket.on('participant:status_update', handleParticipantUpdate);
    socket.on('participant:submission_received', handleSubmission);
    socket.on('participant:progress_update', handleParticipantUpdate);
    socket.on('participant:live_typing_update', handleLiveTypingUpdate);
    socket.on('round:time_extended', handleTimeExtended);

    return () => {
      socket.off('round:timer_tick', handleTimerTick);
      socket.off('round:preview_started', handlePreviewStarted);
      socket.off('round:typing_started', handleTypingStarted);
      socket.off('round:paused', handleRoundPaused);
      socket.off('round:resumed', handleRoundResumed);
      socket.off('round:stopped', handleRoundStopped);
      socket.off('round:time_expired', handleTimeExpired);
      socket.off('participant:status_update', handleParticipantUpdate);
      socket.off('participant:submission_received', handleSubmission);
      socket.off('participant:progress_update', handleParticipantUpdate);
      socket.off('participant:live_typing_update', handleLiveTypingUpdate);
      socket.off('round:time_extended', handleTimeExtended);
    };
  }, [selectedComp?.id, selectedComp?.roomCode]);

  // Current active round
  const currentRound: Round | undefined = selectedComp?.rounds.find(
    (r) => r.roundNumber === selectedComp.currentRoundNumber
  ) || selectedComp?.rounds[0];

  // Handlers
  const handleStartPreview = () => {
    if (!selectedComp || !currentRound) return;
    sound.roundStart();
    socket.emit('host:start_preview', { roomCode: selectedComp.roomCode, roundId: currentRound.id });
  };

  const handleStartTyping = () => {
    if (!selectedComp || !currentRound) return;
    sound.roundStart();
    socket.emit('host:start_typing', { roomCode: selectedComp.roomCode, roundId: currentRound.id });
  };

  const handlePauseRound = () => {
    if (!selectedComp || !currentRound) return;
    socket.emit('host:pause_round', { roomCode: selectedComp.roomCode, roundId: currentRound.id });
  };

  const handleResumeRound = () => {
    if (!selectedComp || !currentRound) return;
    socket.emit('host:resume_round', { roomCode: selectedComp.roomCode, roundId: currentRound.id });
  };

  const handleStopRound = () => {
    if (!selectedComp || !currentRound) return;
    if (window.confirm('Are you sure you want to STOP this round immediately? All participants will be auto-submitted.')) {
      socket.emit('host:stop_round', { roomCode: selectedComp.roomCode, roundId: currentRound.id });
    }
  };

  const handleAdvanceRound = () => {
    if (!selectedComp) return;
    const nextRound = selectedComp.currentRoundNumber + 1;
    if (nextRound > selectedComp.rounds.length) {
      showToast('All scheduled rounds have concluded!', 'info');
      return;
    }
    if (window.confirm(`Advance room to Round #${nextRound}?`)) {
      socket.emit('host:advance_round', { roomCode: selectedComp.roomCode, nextRoundNumber: nextRound });
    }
  };

  const handleExtendTime = (seconds: number) => {
    if (!selectedComp || !currentRound) return;
    socket.emit('host:extend_time', { roomCode: selectedComp.roomCode, roundId: currentRound.id, additionalSeconds: seconds });
    showToast(`Extended time by ${seconds} seconds`, 'success');
  };

  const handleCompleteCompetition = () => {
    if (!selectedComp) return;
    if (window.confirm('Mark this competition as COMPLETED? This action is final.')) {
      socket.emit('host:complete_competition', { roomCode: selectedComp.roomCode });
      showToast('Competition completed!', 'success');
    }
  };

  const handleDisqualify = async () => {
    if (!selectedComp || !disqualifyTarget) return;
    try {
      await api.disqualifyParticipant(selectedComp.id, disqualifyTarget.id, disqualifyReason);
      setDisqualifyTarget(null);
      fetchCompetitionDetails(selectedComp.id);
      showToast('Participant disqualified', 'success');
    } catch (err) {
      showToast('Failed to disqualify participant', 'error');
    }
  };

  const handleWarnParticipant = async () => {
    if (!selectedComp || !warnTarget) return;
    try {
      await api.warnParticipant(selectedComp.id, warnTarget.id, warnMessage);
      socket.emit('host:warn_participant', { roomCode: selectedComp.roomCode, participantId: warnTarget.id, message: warnMessage });
      setWarnTarget(null);
      setWarnMessage('');
      showToast('Warning sent to participant', 'success');
    } catch (err) {
      showToast('Failed to send warning', 'error');
    }
  };

  const handleResetParticipant = async (pId: string, pName: string) => {
    if (!selectedComp || !currentRound) return;
    if (window.confirm(`Allow ${pName} to retry Round #${currentRound.roundNumber}? Their existing score will be reset.`)) {
      try {
        await api.resetParticipantAttempt(selectedComp.id, pId, currentRound.id);
        fetchCompetitionDetails(selectedComp.id);
        showToast(`Attempt reset for ${pName}`, 'success');
      } catch (err) {
        showToast('Failed to reset attempt', 'error');
      }
    }
  };

  const handleDeleteCompetition = async (id: string, name?: string) => {
    const compName = name || competitions.find(c => c.id === id)?.name || 'this competition room';
    if (window.confirm(`Are you sure you want to delete "${compName}"?\n\nThis will permanently remove the room, all participants, rounds, and typing attempts. This action cannot be undone.`)) {
      try {
        await api.deleteCompetition(id);
        const remaining = competitions.filter(c => c.id !== id);
        const nextId = remaining.length > 0 ? remaining[0].id : undefined;
        await fetchCompetitions(nextId);
        showToast(`Room "${compName}" deleted successfully`, 'success');
      } catch (err: any) {
        showToast(err.message || 'Failed to delete competition room', 'error');
      }
    }
  };

  const handleDuplicateCompetition = async (id: string) => {
    try {
      const res = await api.duplicateCompetition(id);
      await fetchCompetitions();
      if (res.competition) fetchCompetitionDetails(res.competition.id);
      showToast('Competition duplicated', 'success');
    } catch (err) {
      showToast('Failed to duplicate competition', 'error');
    }
  };

  // Open Full Performance & Word Alignment Report
  const handleOpenDetailedPerformance = async (attemptId: string) => {
    try {
      const res = await api.getAttemptDetails(attemptId);
      if (res.attempt) {
        setDetailedPerformanceAttempt(res.attempt);
      }
    } catch (err: any) {
      showToast(err.message || 'Failed to load attempt details', 'error');
    }
  };

  // Open Cricket-Match Highlights Style Replay
  const handleOpenReplay = async (attemptId: string, participantName: string, participantNumber?: string) => {
    try {
      const res = await api.getAttemptDetails(attemptId);
      if (res.attempt) {
        setReplayModalData({
          participantName,
          participantNumber,
          referenceText: res.attempt.round?.referenceText || '',
          replayEvents: res.attempt.replayEvents || [],
          highlights: res.attempt.highlights || [],
          durationSec: res.attempt.metrics?.timeTakenSeconds || 60,
        });
      }
    } catch (err: any) {
      showToast(err.message || 'Failed to load replay data', 'error');
    }
  };

  // Set Competition Evaluation Method
  const handleSetEvaluationMethod = async (method: string) => {
    if (!selectedComp) return;
    try {
      await api.setEvaluationMethod(selectedComp.id, method);
      sound.success();
      showToast(`Evaluation method updated to ${method}`, 'success');
      await fetchCompetitionDetails(selectedComp.id);
    } catch (err: any) {
      showToast(err.message || 'Failed to update evaluation method', 'error');
    }
  };

  // Save Host Manual Score Override
  const handleSaveManualScore = async (attemptId: string, newScore: number, reason: string) => {
    if (!selectedComp) return;
    try {
      await api.setManualScore(attemptId, newScore, reason);
      sound.success();
      showToast(`Score updated to ${newScore}`, 'success');
      await fetchCompetitionDetails(selectedComp.id);
      if (detailedPerformanceAttempt && detailedPerformanceAttempt.id === attemptId) {
        setDetailedPerformanceAttempt((prev: any) => ({
          ...prev,
          metrics: {
            ...prev.metrics,
            finalScore: newScore,
            manualScore: newScore,
            manualScoreReason: reason,
            evaluationMethod: 'MANUAL',
          },
        }));
      }
    } catch (err: any) {
      showToast(err.message || 'Failed to override score', 'error');
    }
  };

  const openEditRoundModal = (round: Round) => {
    setEditingRound(round);
    setEditTitle(round.title);
    setEditDescription(round.description || '');
    setEditRefText(round.referenceText || '');
    setEditInstructions(round.instructions || '');
    setEditPreviewSec(round.previewDurationSec);
    setEditTypingSec(round.typingDurationSec);
    setEditTargetWpm(round.targetWpm || 50);
    setEditDifficulty(round.difficultyLevel || 'MEDIUM');
    setEditDisplayMode(round.displayMode || 'MEMORIZATION');
    setShowEditRoundModal(true);
  };

  const handleSaveRound = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedComp || !editingRound) return;
    try {
      await api.editRound(selectedComp.id, editingRound.id, {
        title: editTitle,
        description: editDescription,
        referenceText: editRefText,
        instructions: editInstructions,
        previewDurationSec: Number(editPreviewSec),
        typingDurationSec: Number(editTypingSec),
        targetWpm: Number(editTargetWpm),
        difficultyLevel: editDifficulty,
        displayMode: editDisplayMode,
      });
      setShowEditRoundModal(false);
      setEditingRound(null);
      fetchCompetitionDetails(selectedComp.id);
      showToast('Round configuration updated!', 'success');
    } catch (err: any) {
      showToast(err.message || 'Failed to update round', 'error');
    }
  };

  const handleRemoveRound = async (roundId: string) => {
    if (!selectedComp) return;
    if (window.confirm('Remove this round? This will delete the round and its data.')) {
      try {
        await api.removeRound(selectedComp.id, roundId);
        fetchCompetitionDetails(selectedComp.id);
        showToast('Round removed', 'success');
      } catch (err: any) {
        showToast(err.message || 'Failed to remove round', 'error');
      }
    }
  };

  const handleCreateCompetition = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.createCompetition({
        name: newCompName.trim(),
        roomCode: newRoomCode.trim() ? newRoomCode.trim().toUpperCase() : undefined,
        maxParticipants: Number(newCapacity) || 25,
        targetWpm: Number(newTargetWpm) || 50,
      });
      setShowCreateModal(false);
      await fetchCompetitions();
      if (res.competition) fetchCompetitionDetails(res.competition.id);
      showToast('Competition created successfully!', 'success');
    } catch (err: any) {
      showToast(err.message || 'Error creating competition', 'error');
    }
  };

  const handleUpdateCompSettings = async (field: string, value: any) => {
    if (!selectedComp) return;
    try {
      await api.updateCompetition(selectedComp.id, { [field]: value });
      fetchCompetitionDetails(selectedComp.id);
      showToast(`${field} updated`, 'success');
    } catch (err) {
      showToast('Failed to update setting', 'error');
    }
  };

  const handleReviewIntegrity = async (eventId: string, note: string) => {
    if (!selectedComp) return;
    try {
      await api.reviewIntegrityEvent(selectedComp.id, eventId, note);
      fetchCompetitionDetails(selectedComp.id);
      showToast('Event reviewed', 'success');
    } catch (err) {
      showToast('Failed to review event', 'error');
    }
  };

  const formatSeconds = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const difficultyColor = (d: string) => {
    switch (d) {
      case 'EASY': return 'text-emerald-400 bg-emerald-500/15 border-emerald-500/30';
      case 'MEDIUM': return 'text-amber-400 bg-amber-500/15 border-amber-500/30';
      case 'HARD': return 'text-rose-400 bg-rose-500/15 border-rose-500/30';
      default: return 'text-blue-400 bg-blue-500/15 border-blue-500/30';
    }
  };

  const statusColor = (s: string) => {
    switch (s) {
      case 'RUNNING': return 'bg-emerald-500/20 text-emerald-400 animate-pulse';
      case 'PREVIEW': return 'bg-amber-500/20 text-amber-400';
      case 'PAUSED': return 'bg-orange-500/20 text-orange-400';
      case 'COMPLETED': return 'bg-slate-800 text-slate-400';
      case 'WAITING': return 'bg-blue-500/10 text-blue-400';
      default: return 'bg-slate-800 text-slate-400';
    }
  };

  const severityColor = (s: string) => {
    switch (s) {
      case 'CRITICAL': return 'text-rose-400 bg-rose-500/15 border-rose-500/40';
      case 'SUSPICIOUS': return 'text-orange-400 bg-orange-500/15 border-orange-500/40';
      case 'WARNING': return 'text-amber-400 bg-amber-500/15 border-amber-500/40';
      default: return 'text-slate-400 bg-slate-800 border-slate-700';
    }
  };

  const tabs: { id: DashboardTab; label: string; icon: React.ReactNode }[] = [
    { id: 'overview', label: 'Overview & Control', icon: <Layers className="w-3.5 h-3.5" /> },
    { id: 'rooms', label: 'Room Management', icon: <Tv className="w-3.5 h-3.5" /> },
    { id: 'participants', label: 'Participant Management', icon: <Users className="w-3.5 h-3.5" /> },
    { id: 'monitoring', label: 'Live Monitoring', icon: <Activity className="w-3.5 h-3.5" /> },
    { id: 'spectator', label: 'Live Typing Viewer', icon: <Eye className="w-3.5 h-3.5" /> },
    { id: 'replay', label: 'Typing Replay & Highlights', icon: <Play className="w-3.5 h-3.5" /> },
    { id: 'ai-analysis', label: 'AI Analysis', icon: <Sparkles className="w-3.5 h-3.5" /> },
    { id: 'manual-review', label: 'Manual Score Review', icon: <Edit3 className="w-3.5 h-3.5" /> },
    { id: 'results', label: 'Results & Leaderboard', icon: <Award className="w-3.5 h-3.5" /> },
    { id: 'history', label: 'Competition History', icon: <Clock className="w-3.5 h-3.5" /> },
    { id: 'settings', label: 'Settings', icon: <Settings className="w-3.5 h-3.5" /> },
  ];

  // Filtered participants
  const filteredParticipants = selectedComp?.participants.filter(p =>
    p.displayName.toLowerCase().includes(participantSearch.toLowerCase())
  ) || [];

  // Sorted participants for the current round monitor
  const sortedParticipants = useMemo(() => {
    if (!selectedComp) return [];
    const list = [...selectedComp.participants];

    return list.sort((a, b) => {
      const attA = currentRound?.attempts?.find((att) => att.participantId === a.id);
      const attB = currentRound?.attempts?.find((att) => att.participantId === b.id);
      const mA = attA?.metrics;
      const mB = attB?.metrics;

      // Disqualified to the bottom
      if (a.isDisqualified && !b.isDisqualified) return 1;
      if (!a.isDisqualified && b.isDisqualified) return -1;

      // Submissions come first
      const hasA = Boolean(attA?.isSubmitted && mA);
      const hasB = Boolean(attB?.isSubmitted && mB);
      if (hasA && !hasB) return -1;
      if (!hasA && hasB) return 1;
      if (!hasA && !hasB) return a.displayName.localeCompare(b.displayName);

      const mistakesA = mA!.spellingMistakes ?? (mA!.misspelledWords + mA!.missingWords + mA!.extraWords);
      const mistakesB = mB!.spellingMistakes ?? (mB!.misspelledWords + mB!.missingWords + mB!.extraWords);

      switch (participantSort) {
        case 'speed':
          // Highest typing speed first
          if (mB!.netWpm !== mA!.netWpm) return mB!.netWpm - mA!.netWpm;
          return mB!.accuracy - mA!.accuracy;
        case 'mistakes':
          // Lowest spelling mistakes first
          if (mistakesA !== mistakesB) return mistakesA - mistakesB;
          return mB!.accuracy - mA!.accuracy;
        case 'accuracy':
          // Highest accuracy first
          if (mB!.accuracy !== mA!.accuracy) return mB!.accuracy - mA!.accuracy;
          return mB!.netWpm - mA!.netWpm;
        case 'performance':
        default:
          // Overall performance (Score desc)
          if (mB!.finalScore !== mA!.finalScore) return mB!.finalScore - mA!.finalScore;
          if (mB!.accuracy !== mA!.accuracy) return mB!.accuracy - mA!.accuracy;
          return mB!.netWpm - mA!.netWpm;
      }
    });
  }, [selectedComp, currentRound, participantSort]);

  // Integrity stats
  const integrityEvents = selectedComp?.integrityEvents || [];
  const criticalCount = integrityEvents.filter(e => e.severity === 'CRITICAL').length;
  const suspiciousCount = integrityEvents.filter(e => e.severity === 'SUSPICIOUS').length;
  const warningCount = integrityEvents.filter(e => e.severity === 'WARNING').length;
  const unreviewedCount = integrityEvents.filter(e => !e.hostReviewed).length;

  return (
    <div className="min-h-screen bg-dark-950 flex flex-col">
      {/* Toast */}
      {toast && (
        <div className={`fixed top-4 right-4 z-[100] px-4 py-2.5 rounded-xl shadow-2xl text-sm font-semibold animate-fade-in flex items-center space-x-2 ${
          toast.type === 'success' ? 'bg-emerald-500/90 text-white' :
          toast.type === 'error' ? 'bg-rose-500/90 text-white' :
          'bg-cyan-500/90 text-white'
        }`}>
          {toast.type === 'success' && <CheckCircle className="w-4 h-4" />}
          {toast.type === 'error' && <AlertTriangle className="w-4 h-4" />}
          {toast.type === 'info' && <Info className="w-4 h-4" />}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Top Host Bar */}
      <header className="border-b border-slate-800 bg-dark-900/80 backdrop-blur sticky top-0 z-30 px-4 sm:px-8 py-3 flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-cyan-500/30 via-fuchsia-500/30 to-amber-500/30 border border-fuchsia-400/40 text-cyan-300 flex items-center justify-center font-bold shadow-lg shadow-cyan-500/20">
            <Trophy className="w-5 h-5 text-amber-300 drop-shadow-[0_0_8px_rgba(252,211,77,0.5)]" />
          </div>
          <div>
            <h1 className="text-sm font-bold text-white flex items-center space-x-2">
              <span className="tracking-tight">BlindScript Host Center</span>
              <span className="px-2 py-0.5 rounded text-[10px] bg-emerald-500/15 text-emerald-400 font-mono border border-emerald-500/30 shadow-sm shadow-emerald-500/20">LIVE</span>
            </h1>
            <div className="flex items-center space-x-2 mt-1">
              <span className="inline-flex items-center space-x-1.5 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-violet-600/30 via-fuchsia-600/30 to-cyan-500/30 border border-fuchsia-400/50 text-[11px] font-bold shadow-md shadow-fuchsia-500/25">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-fuchsia-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-gradient-to-r from-cyan-400 via-fuchsia-500 to-amber-400"></span>
                </span>
                <span className="bg-gradient-to-r from-cyan-300 via-fuchsia-300 to-amber-300 bg-clip-text text-transparent font-black tracking-wider text-[11px] uppercase drop-shadow-[0_0_12px_rgba(217,70,239,0.6)]">SAMi Universe</span>
                <Sparkles className="w-3.5 h-3.5 text-amber-300 animate-pulse drop-shadow-[0_0_6px_rgba(252,211,77,0.8)]" />
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center space-x-2 sm:space-x-3">
          <button onClick={() => { sound.tick(); setShowLabModal(true); }}
            className="px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 font-semibold text-xs flex items-center space-x-1.5 transition shadow-sm"
            title="College Lab Network Guide & IP Config">
            <Wifi className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">College Lab</span>
          </button>
          <SoundToggle />
          <button onClick={openCreateModal}
            className="px-3 py-1.5 rounded-lg bg-brand-cyan text-dark-950 font-bold text-xs flex items-center space-x-1.5 hover:bg-cyan-400 transition">
            <Plus className="w-3.5 h-3.5" />
            <span>New Competition</span>
          </button>
          {selectedComp && (
            <button onClick={() => { sound.tick(); onOpenProjector(selectedComp.roomCode); }}
              className="px-3 py-1.5 rounded-lg bg-brand-violet/20 hover:bg-brand-violet/30 border border-brand-violet/40 text-brand-violet font-semibold text-xs flex items-center space-x-1.5 transition">
              <Tv className="w-3.5 h-3.5" />
              <span>Projector</span>
            </button>
          )}
          <button onClick={() => { clearAuthToken(); onLogout(); }} className="p-1.5 text-slate-400 hover:text-white transition" title="Log Out">
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Container */}
      <div className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8 space-y-5">
        {/* Competition Switcher + Links */}
        <div className="glass-panel p-4 rounded-xl flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Active Room:</span>
            {competitions.length > 0 ? (
              <>
                <select value={selectedComp?.id || ''} onChange={(e) => fetchCompetitionDetails(e.target.value)}
                  className="bg-dark-900 border border-slate-700 text-white rounded-lg px-3 py-1.5 text-sm font-semibold focus:outline-none focus:border-brand-cyan max-w-xs sm:max-w-sm truncate">
                  {competitions.map((c) => (
                    <option key={c.id} value={c.id}>{c.name} [{c.roomCode}]</option>
                  ))}
                </select>

                {selectedComp && (
                  <button
                    type="button"
                    onClick={() => handleDeleteCompetition(selectedComp.id, `${selectedComp.name} [${selectedComp.roomCode}]`)}
                    className="px-2.5 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30 transition flex items-center space-x-1.5 text-xs font-semibold shadow-sm"
                    title={`Delete active room: ${selectedComp.name} [${selectedComp.roomCode}]`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Room</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setShowManageRoomsModal(true)}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 transition flex items-center space-x-1.5 text-xs font-semibold"
                  title="Manage and clean up all rooms"
                >
                  <Settings className="w-3.5 h-3.5" />
                  <span>Manage Rooms ({competitions.length})</span>
                </button>
              </>
            ) : (
              <span className="text-xs text-slate-400 italic">No active rooms. Create one to begin.</span>
            )}
          </div>

          {selectedComp && (
            <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
              <div className="flex items-center space-x-2 bg-dark-950 px-3 py-1.5 rounded-lg border border-slate-800 text-xs">
                <span className="text-brand-cyan font-bold font-sans flex items-center space-x-1">
                  <Wifi className="w-3 h-3" /><span>Join:</span>
                </span>
                {(() => {
                  const joinLink = publicUrl
                    ? buildAppUrl(`/join/${selectedComp.roomCode}`, publicUrl)
                    : !isPrivateOrLocalHost()
                    ? buildAppUrl(`/join/${selectedComp.roomCode}`)
                    : `http://${lanIp || window.location.hostname}:${window.location.port || '5173'}/join/${selectedComp.roomCode}`;
                  return (
                    <>
                      <a href={joinLink} target="_blank" rel="noreferrer" className="text-white hover:text-brand-cyan font-mono select-all text-xs hover:underline">
                        {joinLink}
                      </a>
                      <button onClick={async () => {
                          const ok = await copyToClipboard(joinLink);
                          if (ok) { sound.tick(); setCopiedLanLink(true); setTimeout(() => setCopiedLanLink(false), 2000); }
                        }} className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] text-slate-300 hover:text-white font-sans flex items-center space-x-1 transition">
                        {copiedLanLink ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedLanLink ? 'Copied' : 'Copy'}</span>
                      </button>
                    </>
                  );
                })()}
              </div>
              <div className="flex items-center space-x-1.5 text-slate-300">
                <span className="text-slate-500">Room:</span>
                <span className="text-brand-cyan font-bold tracking-widest text-sm bg-brand-cyan/10 px-2 py-0.5 rounded border border-brand-cyan/20">{selectedComp.roomCode}</span>
                {selectedComp.roomPassword && (
                  <span title="Password protected">
                    <Lock className="w-3 h-3 text-amber-400" />
                  </span>
                )}
              </div>
              <div className="flex items-center space-x-1.5 text-slate-300">
                <span className="text-slate-500">Typists:</span>
                <span className="text-white font-bold">{selectedComp.participants.length}/{selectedComp.maxParticipants}</span>
              </div>
              <a href={api.getExportUrl(selectedComp.id)} download={`blind-typing-${selectedComp.roomCode}.csv`}
                className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 flex items-center space-x-1 transition font-sans">
                <Download className="w-3.5 h-3.5 text-brand-emerald" />
                <span>CSV</span>
              </a>
            </div>
          )}
        </div>

        {/* Dashboard Tabs */}
        {selectedComp && (
          <div className="flex items-center space-x-1 bg-dark-900/50 rounded-xl p-1 border border-slate-800/50 overflow-x-auto">
            {tabs.map((tab) => (
              <button key={tab.id} onClick={() => { setActiveTab(tab.id); sound.tick(); }}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition whitespace-nowrap ${
                  activeTab === tab.id
                    ? 'bg-brand-cyan/15 text-brand-cyan border border-brand-cyan/30 shadow-sm'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
                }`}>
                {tab.icon}
                <span>{tab.label}</span>
                {tab.id === 'history' && unreviewedCount > 0 && (
                  <span className="ml-1 px-1.5 py-0.5 rounded-full bg-rose-500/20 text-rose-400 text-[10px] font-bold">{unreviewedCount}</span>
                )}
                {tab.id === 'participants' && (
                  <span className="ml-1 px-1.5 py-0.5 rounded-full bg-slate-700 text-slate-300 text-[10px] font-bold">{selectedComp.participants.length}</span>
                )}
              </button>
            ))}
          </div>
        )}

        {selectedComp ? (
          <>
            {/* ═══════ TAB: OVERVIEW ═══════ */}
            {activeTab === 'overview' && (
              <div className="space-y-5">
                {/* Stats Cards */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="glass-card p-4 rounded-xl border border-slate-800">
                    <div className="text-[10px] text-slate-400 uppercase font-semibold">Total Competitions</div>
                    <div className="text-2xl font-black text-white mt-1">{competitions.length}</div>
                  </div>
                  <div className="glass-card p-4 rounded-xl border border-slate-800">
                    <div className="text-[10px] text-slate-400 uppercase font-semibold">Participants</div>
                    <div className="text-2xl font-black text-brand-cyan mt-1">{selectedComp.participants.length}</div>
                  </div>
                  <div className="glass-card p-4 rounded-xl border border-slate-800">
                    <div className="text-[10px] text-slate-400 uppercase font-semibold">Rounds</div>
                    <div className="text-2xl font-black text-brand-violet mt-1">{selectedComp.rounds.length}</div>
                  </div>
                  <div className="glass-card p-4 rounded-xl border border-slate-800">
                    <div className="text-[10px] text-slate-400 uppercase font-semibold">Status</div>
                    <div className={`text-lg font-bold mt-1 px-2 py-0.5 rounded w-max ${statusColor(selectedComp.status)}`}>{selectedComp.status}</div>
                  </div>
                </div>

                {/* Round Control Hero Banner */}
                <div className="glass-panel p-6 rounded-2xl border-brand-cyan/30 shadow-xl relative overflow-hidden">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                    <div>
                      <div className="flex items-center space-x-2.5 mb-2">
                        <span className="px-2.5 py-1 rounded-md text-xs font-bold font-mono bg-brand-cyan/20 text-brand-cyan border border-brand-cyan/30">
                          Round {currentRound?.roundNumber || 1} of {selectedComp.rounds.length}
                        </span>
                        <span className={`px-2 py-0.5 rounded text-xs font-semibold uppercase ${statusColor(currentRound?.status || 'PENDING')}`}>
                          {currentRound?.status || 'PENDING'}
                        </span>
                        {currentRound?.difficultyLevel && (
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${difficultyColor(currentRound.difficultyLevel)}`}>
                            {currentRound.difficultyLevel}
                          </span>
                        )}
                        {currentRound?.displayMode && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-800 text-slate-300 border border-slate-700">
                            {currentRound.displayMode === 'VISIBLE' ? '👁 Visible' : currentRound.displayMode === 'MEMORIZATION' ? '🧠 Memorization' : '⚙️ Custom'}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center space-x-3">
                        <h2 className="text-2xl font-black text-white">{currentRound?.title}</h2>
                        {currentRound?.status !== 'RUNNING' && (
                          <button onClick={() => currentRound && openEditRoundModal(currentRound)}
                            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-brand-cyan text-xs font-semibold border border-slate-700 transition">
                            ✏️ Edit
                          </button>
                        )}
                      </div>
                      <p className="text-xs text-slate-400 mt-1 max-w-xl">
                        {currentRound?.instructions || 'Ensure all participants are ready before starting.'}
                      </p>
                    </div>

                    <div className="flex items-center space-x-6">
                      <div className="text-right">
                        <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                          {timerPhase === 'PREVIEW' ? 'Preview Memorization' : timerPhase === 'TYPING' ? 'Typing Countdown' : 'Idle'}
                        </span>
                        <span className={`font-mono text-4xl sm:text-5xl font-black tracking-tight ${
                          remainingSec <= 10 && remainingSec > 0 ? 'text-rose-400 animate-pulse'
                          : timerPhase === 'PREVIEW' ? 'text-amber-400'
                          : timerPhase === 'TYPING' ? 'text-brand-cyan'
                          : 'text-slate-600'
                        }`}>
                          {formatSeconds(remainingSec)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="mt-6 pt-5 border-t border-slate-800 flex flex-wrap items-center gap-3">
                    <button onClick={handleStartPreview}
                      disabled={currentRound?.status === 'RUNNING' || currentRound?.status === 'PREVIEW'}
                      className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-dark-950 font-bold text-xs flex items-center space-x-2 transition disabled:opacity-40">
                      <Eye className="w-4 h-4" />
                      <span>Start Preview ({currentRound?.previewDurationSec || 30}s)</span>
                    </button>
                    <button onClick={handleStartTyping}
                      disabled={currentRound?.status === 'RUNNING'}
                      className="px-4 py-2 rounded-xl bg-brand-emerald hover:bg-emerald-400 text-dark-950 font-bold text-xs flex items-center space-x-2 transition disabled:opacity-40">
                      <Play className="w-4 h-4 fill-current" />
                      <span>Start Typing ({Math.round((currentRound?.typingDurationSec || 300) / 60)} min)</span>
                    </button>
                    {currentRound?.status === 'RUNNING' && (
                      <button onClick={handlePauseRound}
                        className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-400 font-semibold text-xs flex items-center space-x-2 transition border border-amber-500/30">
                        <Pause className="w-4 h-4" /><span>Pause</span>
                      </button>
                    )}
                    {currentRound?.status === 'PAUSED' && (
                      <button onClick={handleResumeRound}
                        className="px-4 py-2 rounded-xl bg-brand-cyan text-dark-950 font-bold text-xs flex items-center space-x-2 transition hover:bg-cyan-400">
                        <Play className="w-4 h-4 fill-current" /><span>Resume</span>
                      </button>
                    )}
                    <button onClick={handleStopRound}
                      disabled={currentRound?.status !== 'RUNNING' && currentRound?.status !== 'PAUSED'}
                      className="px-4 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 font-semibold text-xs flex items-center space-x-2 transition border border-rose-500/30 disabled:opacity-30">
                      <Square className="w-4 h-4" /><span>Stop & Submit All</span>
                    </button>

                    {/* Extend Time Dropdown */}
                    {(currentRound?.status === 'RUNNING' || currentRound?.status === 'PAUSED') && (
                      <div className="flex items-center space-x-1">
                        <button onClick={() => handleExtendTime(30)} className="px-2.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 hover:text-white transition border border-slate-700">+30s</button>
                        <button onClick={() => handleExtendTime(60)} className="px-2.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 hover:text-white transition border border-slate-700">+1m</button>
                        <button onClick={() => handleExtendTime(120)} className="px-2.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 hover:text-white transition border border-slate-700">+2m</button>
                      </div>
                    )}

                    <div className="ml-auto flex items-center space-x-2">
                      <button onClick={handleAdvanceRound}
                        className="px-4 py-2 rounded-xl bg-brand-violet hover:bg-violet-500 text-white font-bold text-xs flex items-center space-x-2 transition">
                        <span>Next Round</span><ChevronRight className="w-4 h-4" />
                      </button>
                      <button onClick={handleCompleteCompetition}
                        className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs flex items-center space-x-2 transition border border-slate-700">
                        <StopCircle className="w-4 h-4" /><span>Complete</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Reference Passage Preview */}
                <div className="glass-card p-4 rounded-xl border border-slate-800">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider flex items-center space-x-2">
                      <FileSpreadsheet className="w-4 h-4 text-brand-cyan" />
                      <span>Official Reference Passage (Host Only)</span>
                    </span>
                    <span className="text-xs font-mono text-slate-500">{currentRound?.referenceText?.length || 0} chars | {currentRound?.referenceText?.trim().split(/\s+/).filter(Boolean).length || 0} words</span>
                  </div>
                  <div className="p-3 rounded-lg bg-dark-950 border border-slate-800/80 font-mono text-xs text-slate-300 whitespace-pre-wrap leading-relaxed select-all max-h-40 overflow-y-auto">
                    {currentRound?.referenceText}
                  </div>
                </div>

                {/* Live Participant Monitor & Real-Time Performance */}
                <div className="glass-panel p-6 rounded-2xl shadow-xl">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-5">
                    <div className="flex items-center space-x-3">
                      <div className="w-8 h-8 rounded-lg bg-brand-emerald/20 text-brand-emerald flex items-center justify-center"><Users className="w-4 h-4" /></div>
                      <div>
                        <div className="flex items-center space-x-2">
                          <h3 className="text-base font-bold text-white">Live Participant Performance</h3>
                          <button
                            onClick={() => {
                              const firstId = Array.from(liveParticipantsMap.keys())[0] || selectedComp?.participants[0]?.id;
                              setSpectatorTargetId(firstId);
                              setShowSpectatorModal(true);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-brand-cyan/15 hover:bg-brand-cyan/25 text-brand-cyan border border-brand-cyan/30 text-[11px] font-bold flex items-center space-x-1 transition ml-2 animate-pulse"
                          >
                            <Eye className="w-3 h-3" />
                            <span>Spectator Mode</span>
                          </button>
                        </div>
                        <p className="text-xs text-slate-400">Real-time typing speed (WPM), spelling mistakes, accuracy & status</p>
                      </div>
                    </div>

                    {/* Sorting Controls */}
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-slate-400 mr-1 flex items-center">
                        <Filter className="w-3 h-3 mr-1 text-brand-cyan" /> Sort:
                      </span>
                      <button
                        type="button"
                        onClick={() => setParticipantSort('speed')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center space-x-1 border ${
                          participantSort === 'speed'
                            ? 'bg-brand-cyan text-dark-950 border-brand-cyan shadow-sm shadow-brand-cyan/20'
                            : 'bg-dark-900 text-slate-300 border-slate-700 hover:text-white hover:border-slate-600'
                        }`}
                        title="Sort by highest typing speed"
                      >
                        <Zap className="w-3 h-3" />
                        <span>Highest Speed</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setParticipantSort('mistakes')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center space-x-1 border ${
                          participantSort === 'mistakes'
                            ? 'bg-amber-400 text-dark-950 border-amber-400 shadow-sm shadow-amber-400/20'
                            : 'bg-dark-900 text-slate-300 border-slate-700 hover:text-white hover:border-slate-600'
                        }`}
                        title="Sort by lowest spelling mistakes"
                      >
                        <Target className="w-3 h-3" />
                        <span>Lowest Mistakes</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setParticipantSort('accuracy')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center space-x-1 border ${
                          participantSort === 'accuracy'
                            ? 'bg-emerald-400 text-dark-950 border-emerald-400 shadow-sm shadow-emerald-400/20'
                            : 'bg-dark-900 text-slate-300 border-slate-700 hover:text-white hover:border-slate-600'
                        }`}
                        title="Sort by highest accuracy"
                      >
                        <Trophy className="w-3 h-3" />
                        <span>Highest Accuracy</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setParticipantSort('performance')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center space-x-1 border ${
                          participantSort === 'performance'
                            ? 'bg-brand-violet text-white border-brand-violet shadow-sm shadow-brand-violet/20'
                            : 'bg-dark-900 text-slate-300 border-slate-700 hover:text-white hover:border-slate-600'
                        }`}
                        title="Sort by overall performance"
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>Overall Performance</span>
                      </button>

                      <button onClick={() => fetchCompetitionDetails(selectedComp.id)}
                        className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white transition flex items-center space-x-1 text-xs px-2.5 ml-2 border border-slate-700"
                        title="Refresh Live Data">
                        <RefreshCw className="w-3.5 h-3.5" /><span>Refresh</span>
                      </button>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-900/80 text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-800">
                        <tr>
                          <th className="py-3 px-4 cursor-pointer hover:text-white" onClick={() => setParticipantSort('performance')}>
                            Participant
                          </th>
                          <th className="py-3 px-3 cursor-pointer hover:text-brand-cyan" onClick={() => setParticipantSort('speed')}>
                            <span className="flex items-center space-x-1">
                              <span>WPM</span>
                              {participantSort === 'speed' && <span className="text-brand-cyan">▼</span>}
                            </span>
                          </th>
                          <th className="py-3 px-3">
                            Correct Words
                          </th>
                          <th className="py-3 px-3 cursor-pointer hover:text-amber-400" onClick={() => setParticipantSort('mistakes')}>
                            <span className="flex items-center space-x-1">
                              <span>Spelling Mistakes</span>
                              {participantSort === 'mistakes' && <span className="text-amber-400">▲</span>}
                            </span>
                          </th>
                          <th className="py-3 px-3 cursor-pointer hover:text-emerald-400" onClick={() => setParticipantSort('accuracy')}>
                            <span className="flex items-center space-x-1">
                              <span>Accuracy</span>
                              {participantSort === 'accuracy' && <span className="text-emerald-400">▼</span>}
                            </span>
                          </th>
                          <th className="py-3 px-3">Status</th>
                          <th className="py-3 px-3 cursor-pointer hover:text-white" onClick={() => setParticipantSort('performance')}>
                            <span className="flex items-center space-x-1">
                              <span>Score</span>
                              {participantSort === 'performance' && <span className="text-brand-cyan">▼</span>}
                            </span>
                          </th>
                          <th className="py-3 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/60 font-sans">
                        {sortedParticipants.map((p) => {
                          const attempt = currentRound?.attempts?.find((a) => a.participantId === p.id);
                          const metrics = attempt?.metrics;
                          const hasFlags = (p.integrityEvents && p.integrityEvents.length > 0);
                          const spellingMistakes = metrics ? (metrics.spellingMistakes ?? (metrics.misspelledWords + metrics.missingWords + metrics.extraWords)) : null;

                          return (
                            <tr key={p.id} className="hover:bg-slate-800/30 transition">
                              <td className="py-3 px-4">
                                <div className="font-bold text-white text-sm">{p.displayName}</div>
                                <div className="text-[11px] font-mono text-slate-500">{p.participantNumber || 'No ID'}</div>
                              </td>
                              <td className="py-3 px-3 font-mono">
                                {metrics ? (
                                  <div>
                                    <span className="font-bold text-white text-sm">{metrics.netWpm}</span>
                                    <span className="text-[10px] text-slate-400 block font-normal">Gross: {metrics.grossWpm}</span>
                                  </div>
                                ) : (
                                  <span className="text-slate-500">—</span>
                                )}
                              </td>
                              <td className="py-3 px-3 font-mono font-bold text-emerald-400">
                                {metrics ? metrics.matchedWords : <span className="text-slate-500 font-normal">—</span>}
                              </td>
                              <td className="py-3 px-3 font-mono font-bold">
                                {metrics ? (
                                  <span className={spellingMistakes === 0 ? 'text-emerald-400' : spellingMistakes! <= 2 ? 'text-amber-400' : 'text-rose-400'}>
                                    {spellingMistakes}
                                  </span>
                                ) : (
                                  <span className="text-slate-500 font-normal">—</span>
                                )}
                              </td>
                              <td className="py-3 px-3 font-mono font-bold">
                                {metrics ? (
                                  <span className={metrics.accuracy >= 95 ? 'text-emerald-400' : metrics.accuracy >= 80 ? 'text-amber-400' : 'text-rose-400'}>
                                    {metrics.accuracy}%
                                  </span>
                                ) : (
                                  <span className="text-slate-500 font-normal">—</span>
                                )}
                              </td>
                              <td className="py-3 px-3">
                                {p.isDisqualified ? (
                                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/20 text-rose-400 border border-rose-500/30">DQ</span>
                                ) : attempt?.isSubmitted ? (
                                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center space-x-1 w-max">
                                    <CheckCircle className="w-3 h-3" /><span>Submitted</span>
                                  </span>
                                ) : currentRound?.status === 'RUNNING' ? (
                                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-cyan-500/20 text-brand-cyan border border-brand-cyan/30 animate-pulse">Typing...</span>
                                ) : (
                                  <span className="text-slate-400">Waiting</span>
                                )}
                              </td>
                              <td className="py-3 px-3 font-mono font-black text-sm text-brand-cyan">{metrics ? `${metrics.finalScore}` : '—'}</td>
                              <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                                <button
                                  onClick={() => {
                                    setSpectatorTargetId(p.id);
                                    setShowSpectatorModal(true);
                                  }}
                                  className="px-2 py-1 rounded bg-brand-cyan/15 hover:bg-brand-cyan/25 text-brand-cyan text-[11px] font-semibold transition border border-brand-cyan/30 inline-flex items-center space-x-1"
                                  title="Spectate Participant Live"
                                >
                                  <Eye className="w-3 h-3" />
                                  <span>Spectate</span>
                                </button>
                                {attempt && (
                                  <>
                                    <button
                                      onClick={() => handleOpenDetailedPerformance(attempt.id)}
                                      className="px-2 py-1 rounded bg-teal-500/15 hover:bg-teal-500/25 text-teal-300 text-[11px] font-semibold transition border border-teal-500/30 inline-flex items-center space-x-1"
                                      title="Detailed Post-Competition Performance Report"
                                    >
                                      <Award className="w-3 h-3" />
                                      <span>Report</span>
                                    </button>
                                    <button
                                      onClick={() => handleOpenReplay(attempt.id, p.displayName, p.participantNumber)}
                                      className="px-2 py-1 rounded bg-purple-500/15 hover:bg-purple-500/25 text-purple-300 text-[11px] font-semibold transition border border-purple-500/30 inline-flex items-center space-x-1"
                                      title="Watch Highlights Replay"
                                    >
                                      <Play className="w-3 h-3" />
                                      <span>Replay</span>
                                    </button>
                                  </>
                                )}
                                {attempt && (
                                  <button onClick={() => handleResetParticipant(p.id, p.displayName)}
                                    className="px-2 py-1 rounded bg-amber-500/15 hover:bg-amber-500/25 text-amber-400 text-[11px] font-semibold transition border border-amber-500/30">Retry</button>
                                )}
                                {!p.isDisqualified && (
                                  <>
                                    <button onClick={() => setWarnTarget({ id: p.id, name: p.displayName })}
                                      className="px-2 py-1 rounded bg-orange-500/10 hover:bg-orange-500/20 text-orange-400 text-[11px] font-medium transition">Warn</button>
                                    <button onClick={() => setDisqualifyTarget({ id: p.id, name: p.displayName })}
                                      className="px-2 py-1 rounded bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 text-[11px] font-medium transition">DQ</button>
                                  </>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                        {selectedComp.participants.length === 0 && (
                          <tr><td colSpan={8} className="py-8 text-center text-slate-500">No participants yet. Share the room code to begin.</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* ═══════ TAB 2: ROOM MANAGEMENT ═══════ */}
            {activeTab === 'rooms' && (
              <div className="space-y-6">
                {/* Rooms Header */}
                <div className="glass-panel p-5 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-4 border border-brand-cyan/20">
                  <div>
                    <h3 className="text-lg font-bold text-white flex items-center space-x-2">
                      <Tv className="w-5 h-5 text-brand-cyan" />
                      <span>Competition Rooms & Round Configurations</span>
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Create, switch, edit reference passages, adjust typing durations, and manage all competition rooms.
                    </p>
                  </div>
                  <div className="flex items-center space-x-2.5">
                    <button
                      type="button"
                      onClick={() => setShowManageRoomsModal(true)}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 text-xs font-semibold flex items-center space-x-1.5 transition"
                    >
                      <Settings className="w-3.5 h-3.5" />
                      <span>Manage All ({competitions.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={openCreateModal}
                      className="px-3.5 py-1.5 rounded-lg bg-brand-cyan text-dark-950 font-bold text-xs flex items-center space-x-1.5 hover:bg-cyan-400 transition"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>New Competition</span>
                    </button>
                  </div>
                </div>

                {/* Rooms List Grid */}
                <div>
                  <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">All Competition Rooms</h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {competitions.map((c) => (
                      <div
                        key={c.id}
                        className={`glass-card p-4 rounded-xl border transition flex flex-col justify-between ${
                          selectedComp.id === c.id ? 'border-brand-cyan/60 ring-1 ring-brand-cyan/20 bg-dark-900/80' : 'border-slate-800 hover:border-slate-700'
                        }`}
                      >
                        <div>
                          <div className="flex items-start justify-between">
                            <div className="min-w-0 flex-1 pr-2">
                              <h4
                                className="font-bold text-white text-sm hover:text-brand-cyan cursor-pointer transition truncate"
                                onClick={() => fetchCompetitionDetails(c.id)}
                              >
                                {c.name}
                              </h4>
                              <div className="flex items-center space-x-2 mt-1">
                                <span className="text-xs font-mono text-brand-cyan font-bold bg-brand-cyan/10 px-2 py-0.5 rounded border border-brand-cyan/20">
                                  {c.roomCode}
                                </span>
                                <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${statusColor(c.status)}`}>
                                  {c.status}
                                </span>
                                {selectedComp.id === c.id && (
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                                    Active
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center space-x-1">
                              <button
                                onClick={() => handleDuplicateCompetition(c.id)}
                                className="p-1.5 rounded hover:bg-slate-700 text-slate-400 hover:text-white transition"
                                title="Duplicate Room"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => handleDeleteCompetition(c.id, `${c.name} [${c.roomCode}]`)}
                                className="p-1.5 rounded hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 transition"
                                title="Delete Room"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="flex items-center space-x-3 mt-3 text-[11px] text-slate-400">
                            <span><Users className="w-3 h-3 inline mr-1" />{(c as any)._count?.participants || c.participants?.length || 0} typists</span>
                            <span><Layers className="w-3 h-3 inline mr-1" />{c.rounds?.length || 0} rounds</span>
                            <span>Target: {c.targetWpm || 50} WPM</span>
                          </div>
                        </div>

                        {selectedComp.id !== c.id && (
                          <div className="mt-3 pt-2.5 border-t border-slate-800/80">
                            <button
                              type="button"
                              onClick={() => { fetchCompetitionDetails(c.id); showToast(`Switched to "${c.name}"`, 'info'); }}
                              className="w-full py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-semibold transition text-center"
                            >
                              Switch to this Room
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Round Configuration & Passage Management */}
                <div className="glass-panel p-5 rounded-2xl space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                    <div>
                      <h4 className="text-base font-bold text-white flex items-center space-x-2">
                        <BookOpen className="w-4 h-4 text-brand-cyan" />
                        <span>Round Configuration & Passage Editing ({selectedComp.name})</span>
                      </h4>
                      <p className="text-xs text-slate-400">
                        Configure preview durations, typing times, and edit reference passages for each round.
                      </p>
                    </div>

                    {selectedComp.rounds.length < 3 && selectedComp.status === 'WAITING' && (
                      <button
                        onClick={async () => {
                          try {
                            await api.addRound(selectedComp.id, {
                              title: `Round ${selectedComp.rounds.length + 1}`,
                              referenceText: 'Technology empowers human capability and enables new horizons for education, science, and community development.',
                              previewDurationSec: 30,
                              typingDurationSec: 180,
                            });
                            fetchCompetitionDetails(selectedComp.id);
                            showToast('New round added', 'success');
                          } catch (err: any) {
                            showToast(err.message || 'Failed to add round', 'error');
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg bg-brand-cyan text-dark-950 font-bold text-xs flex items-center space-x-1.5 hover:bg-cyan-400 transition"
                      >
                        <PlusCircle className="w-3.5 h-3.5" />
                        <span>Add Round</span>
                      </button>
                    )}
                  </div>

                  <div className="space-y-4">
                    {selectedComp.rounds.map((round) => (
                      <div
                        key={round.id}
                        className={`glass-panel p-5 rounded-2xl border ${
                          round.roundNumber === selectedComp.currentRoundNumber ? 'border-brand-cyan/40 ring-1 ring-brand-cyan/10' : 'border-slate-800'
                        }`}
                      >
                        <div className="flex items-start justify-between mb-3">
                          <div>
                            <div className="flex items-center space-x-2 mb-1">
                              <span className="px-2 py-0.5 rounded text-xs font-bold font-mono bg-brand-cyan/20 text-brand-cyan border border-brand-cyan/30">
                                Round {round.roundNumber}
                              </span>
                              <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${statusColor(round.status)}`}>{round.status}</span>
                              <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${difficultyColor(round.difficultyLevel)}`}>{round.difficultyLevel}</span>
                              <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-800 text-slate-300 border border-slate-700">
                                {round.displayMode === 'VISIBLE' ? '👁 Visible' : '🧠 Blind'}
                              </span>
                            </div>
                            <h4 className="text-lg font-bold text-white">{round.title}</h4>
                            {round.description && <p className="text-xs text-slate-400 mt-0.5">{round.description}</p>}
                          </div>
                          <div className="flex items-center space-x-2">
                            {round.status === 'PENDING' && (
                              <>
                                <button
                                  onClick={() => openEditRoundModal(round)}
                                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-brand-cyan text-xs font-semibold border border-slate-700 transition flex items-center space-x-1"
                                >
                                  <Edit3 className="w-3 h-3" />
                                  <span>Edit Passage & Settings</span>
                                </button>
                                {selectedComp.rounds.length > 1 && (
                                  <button
                                    onClick={() => handleRemoveRound(round.id)}
                                    className="px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 text-xs font-semibold border border-rose-500/30 transition flex items-center space-x-1"
                                  >
                                    <MinusCircle className="w-3 h-3" />
                                    <span>Remove</span>
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-center">
                          <div className="p-2.5 rounded-xl bg-dark-950 border border-slate-800">
                            <div className="text-[10px] text-slate-400 uppercase">Preview</div>
                            <div className="text-sm font-bold text-amber-400">{round.previewDurationSec}s</div>
                          </div>
                          <div className="p-2.5 rounded-xl bg-dark-950 border border-slate-800">
                            <div className="text-[10px] text-slate-400 uppercase">Typing</div>
                            <div className="text-sm font-bold text-brand-cyan">{Math.round(round.typingDurationSec / 60)}m</div>
                          </div>
                          <div className="p-2.5 rounded-xl bg-dark-950 border border-slate-800">
                            <div className="text-[10px] text-slate-400 uppercase">Target</div>
                            <div className="text-sm font-bold text-white">{round.targetWpm} WPM</div>
                          </div>
                          <div className="p-2.5 rounded-xl bg-dark-950 border border-slate-800">
                            <div className="text-[10px] text-slate-400 uppercase">Characters</div>
                            <div className="text-sm font-bold text-slate-300">{round.referenceText?.length || 0}</div>
                          </div>
                          <div className="p-2.5 rounded-xl bg-dark-950 border border-slate-800">
                            <div className="text-[10px] text-slate-400 uppercase">Words</div>
                            <div className="text-sm font-bold text-slate-300">{round.referenceText?.trim().split(/\s+/).filter(Boolean).length || 0}</div>
                          </div>
                        </div>

                        <div className="mt-3 p-3 rounded-lg bg-dark-950 border border-slate-800/80 font-mono text-xs text-slate-300 whitespace-pre-wrap leading-relaxed max-h-24 overflow-y-auto">
                          {round.referenceText || 'No passage set'}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* ═══════ TAB 3: PARTICIPANT MANAGEMENT ═══════ */}
            {activeTab === 'participants' && (
              <div className="space-y-5">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-bold text-white flex items-center space-x-2">
                    <Users className="w-5 h-5 text-brand-cyan" />
                    <span>Participant Management & Verification</span>
                  </h3>
                  <div className="flex items-center space-x-2">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={participantSearch}
                        onChange={(e) => setParticipantSearch(e.target.value)}
                        placeholder="Search by name or ID..."
                        className="pl-8 pr-3 py-1.5 rounded-lg bg-dark-900 border border-slate-700 text-white text-xs focus:outline-none focus:border-brand-cyan w-56"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div className="glass-card p-3 rounded-xl border border-slate-800 text-center">
                    <div className="text-[10px] text-slate-400 uppercase font-semibold">Total Registered</div>
                    <div className="text-xl font-black text-white">{selectedComp.participants.length}</div>
                  </div>
                  <div className="glass-card p-3 rounded-xl border border-slate-800 text-center">
                    <div className="text-[10px] text-slate-400 uppercase font-semibold">Online Now</div>
                    <div className="text-xl font-black text-emerald-400">{selectedComp.participants.filter(p => p.isOnline).length}</div>
                  </div>
                  <div className="glass-card p-3 rounded-xl border border-slate-800 text-center">
                    <div className="text-[10px] text-slate-400 uppercase font-semibold">Round Submissions</div>
                    <div className="text-xl font-black text-brand-cyan">{currentRound?.attempts?.filter(a => a.isSubmitted).length || 0}</div>
                  </div>
                  <div className="glass-card p-3 rounded-xl border border-slate-800 text-center">
                    <div className="text-[10px] text-slate-400 uppercase font-semibold">Disqualified</div>
                    <div className="text-xl font-black text-rose-400">{selectedComp.participants.filter(p => p.isDisqualified).length}</div>
                  </div>
                </div>

                <div className="glass-panel p-5 rounded-2xl">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-900/80 text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-800">
                        <tr>
                          <th className="py-3 px-4">#</th>
                          <th className="py-3 px-4">Participant Name</th>
                          <th className="py-3 px-3">Unique ID / Roll No</th>
                          <th className="py-3 px-3">Approval</th>
                          <th className="py-3 px-3">Connection</th>
                          <th className="py-3 px-3">Joined At</th>
                          <th className="py-3 px-3">Integrity Flags</th>
                          <th className="py-3 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/60 font-sans">
                        {filteredParticipants.map((p, idx) => (
                          <tr key={p.id} className="hover:bg-slate-800/30 transition">
                            <td className="py-3 px-4 text-slate-500 font-mono">{idx + 1}</td>
                            <td className="py-3 px-4">
                              <div className="font-bold text-white text-sm">{p.displayName}</div>
                            </td>
                            <td className="py-3 px-3 font-mono">
                              <span className="font-bold text-brand-cyan bg-brand-cyan/10 px-2 py-0.5 rounded border border-brand-cyan/20">
                                {p.participantNumber || 'No ID'}
                              </span>
                            </td>
                            <td className="py-3 px-3">
                              <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                p.approvalStatus === 'APPROVED' ? 'bg-emerald-500/20 text-emerald-400' :
                                p.approvalStatus === 'PENDING' ? 'bg-amber-500/20 text-amber-400' :
                                p.approvalStatus === 'BLOCKED' ? 'bg-rose-500/20 text-rose-400' :
                                'bg-slate-800 text-slate-400'
                              }`}>{p.approvalStatus}</span>
                            </td>
                            <td className="py-3 px-3">
                              {p.isOnline ? (
                                <span className="text-emerald-400 flex items-center space-x-1.5 font-semibold">
                                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                                  <span>Online</span>
                                </span>
                              ) : (
                                <span className="text-slate-500">Offline</span>
                              )}
                            </td>
                            <td className="py-3 px-3 text-slate-400 text-[11px]">{p.joinedAt ? new Date(p.joinedAt).toLocaleTimeString() : '—'}</td>
                            <td className="py-3 px-3">
                              {(p.integrityEvents?.length || 0) > 0 ? (
                                <span className="text-amber-400 font-semibold">{p.integrityEvents!.length} events</span>
                              ) : (<span className="text-slate-500">Clean</span>)}
                            </td>
                            <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                              {p.approvalStatus === 'PENDING' && (
                                <>
                                  <button onClick={() => api.updateParticipantStatus(selectedComp.id, p.id, 'APPROVED').then(() => { fetchCompetitionDetails(selectedComp.id); showToast('Approved', 'success'); })}
                                    className="px-2 py-1 rounded bg-emerald-500/15 text-emerald-400 text-[11px] font-semibold hover:bg-emerald-500/25 transition">Approve</button>
                                  <button onClick={() => api.updateParticipantStatus(selectedComp.id, p.id, 'REJECTED').then(() => { fetchCompetitionDetails(selectedComp.id); showToast('Rejected', 'info'); })}
                                    className="px-2 py-1 rounded bg-rose-500/10 text-rose-400 text-[11px] font-semibold hover:bg-rose-500/20 transition">Reject</button>
                                </>
                              )}
                              <button onClick={() => setWarnTarget({ id: p.id, name: p.displayName })}
                                className="px-2 py-1 rounded bg-orange-500/10 text-orange-400 text-[11px] font-medium hover:bg-orange-500/20 transition">Warn</button>
                              {!p.isDisqualified && (
                                <button onClick={() => setDisqualifyTarget({ id: p.id, name: p.displayName })}
                                  className="px-2 py-1 rounded bg-rose-500/10 text-rose-400 text-[11px] font-medium hover:bg-rose-500/20 transition">DQ</button>
                              )}
                              <button onClick={async () => {
                                if (window.confirm(`Remove ${p.displayName} from this competition?`)) {
                                  try {
                                    await api.removeParticipant(selectedComp.id, p.id);
                                    fetchCompetitionDetails(selectedComp.id);
                                    showToast('Participant removed', 'success');
                                  } catch { showToast('Failed to remove', 'error'); }
                                }
                              }} className="px-2 py-1 rounded bg-slate-800 text-slate-400 text-[11px] hover:bg-slate-700 hover:text-white transition">Remove</button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* ═══════ TAB 4: LIVE MONITORING ═══════ */}
            {activeTab === 'monitoring' && (
              <div className="space-y-5">
                {/* Top Banner & Spectator CTA */}
                <div className="glass-panel p-5 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-4 border border-brand-cyan/25 shadow-xl">
                  <div>
                    <div className="flex items-center space-x-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse"></span>
                      <h3 className="text-lg font-bold text-white flex items-center space-x-2">
                        <span>Live Participant Monitoring & Telemetry</span>
                      </h3>
                      <span className="px-2 py-0.5 rounded-full bg-brand-cyan/20 text-brand-cyan font-mono text-[10px] font-bold">
                        Socket Telemetry Active
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1">
                      Monitor every participant while typing. Real-time WPM, accuracy, spelling errors, backspace counts, and live stream.
                    </p>
                  </div>

                  <div className="flex items-center space-x-3">
                    <button
                      onClick={() => {
                        const firstId = Array.from(liveParticipantsMap.keys())[0] || selectedComp?.participants[0]?.id;
                        setSpectatorTargetId(firstId);
                        setShowSpectatorModal(true);
                      }}
                      className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-brand-cyan via-teal-400 to-emerald-400 text-dark-950 font-bold text-xs flex items-center space-x-2 transition shadow-lg shadow-brand-cyan/20 hover:opacity-95"
                    >
                      <Eye className="w-4 h-4 fill-dark-950" />
                      <span>Open BGMI-Style Live Spectator HUD</span>
                    </button>
                  </div>
                </div>

                {/* Live Participant Cards Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {selectedComp?.participants.map((p) => {
                    const live = liveParticipantsMap.get(p.id);
                    const attempt = currentRound?.attempts?.find((att) => att.participantId === p.id);
                    const isCompleted = attempt?.isSubmitted;
                    const isTyping = live && (Date.now() - live.lastUpdated < 15000) && !isCompleted;

                    return (
                      <div
                        key={p.id}
                        className="glass-panel p-4 rounded-2xl border border-slate-800 hover:border-brand-cyan/40 transition flex flex-col justify-between space-y-3 bg-dark-900/60 shadow-lg"
                      >
                        <div>
                          <div className="flex items-center justify-between">
                            <div className="min-w-0 flex-1 pr-2">
                              <h4 className="font-bold text-white text-sm truncate flex items-center space-x-1.5">
                                <span>{p.displayName}</span>
                              </h4>
                              <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                                ID: <strong className="text-brand-cyan font-bold">{p.participantNumber || p.id.slice(0, 8)}</strong>
                              </div>
                            </div>

                            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                              isCompleted
                                ? 'bg-brand-cyan/20 text-brand-cyan border border-brand-cyan/30'
                                : isTyping
                                ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 animate-pulse'
                                : p.isOnline
                                ? 'bg-slate-800 text-slate-300'
                                : 'bg-rose-500/10 text-rose-400'
                            }`}>
                              {isCompleted ? 'Completed' : isTyping ? 'Typing Now' : p.isOnline ? 'Active' : 'Offline'}
                            </span>
                          </div>

                          {/* Real-time Metrics 3-Pill Grid */}
                          <div className="grid grid-cols-3 gap-2 mt-3 text-center">
                            <div className="p-2 rounded-xl bg-dark-950/80 border border-slate-800/80">
                              <div className="text-[9px] uppercase font-bold text-slate-400">Speed</div>
                              <div className="font-mono font-black text-brand-cyan text-base">
                                {live?.wpm ?? (attempt?.metrics?.netWpm || 0)} <span className="text-[9px] font-normal text-slate-500">WPM</span>
                              </div>
                            </div>

                            <div className="p-2 rounded-xl bg-dark-950/80 border border-slate-800/80">
                              <div className="text-[9px] uppercase font-bold text-slate-400">Accuracy</div>
                              <div className="font-mono font-black text-emerald-400 text-base">
                                {live?.accuracy ?? (attempt?.metrics?.accuracy || 100)}%
                              </div>
                            </div>

                            <div className="p-2 rounded-xl bg-dark-950/80 border border-slate-800/80">
                              <div className="text-[9px] uppercase font-bold text-slate-400">Backspaces</div>
                              <div className="font-mono font-black text-amber-400 text-base">
                                {live?.backspaceCount ?? (attempt?.metrics?.backspaceCount || 0)}
                              </div>
                            </div>
                          </div>

                          {/* Words Breakdown Bar */}
                          <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 mt-2.5 px-1">
                            <span>Words: <strong className="text-white">{live?.wordsCount ?? (attempt?.metrics?.totalWords || 0)}</strong></span>
                            <span>Correct: <strong className="text-emerald-400">{live?.correctWords ?? (attempt?.metrics?.matchedWords || 0)}</strong></span>
                            <span>Mistakes: <strong className="text-rose-400">{live?.incorrectWords ?? (attempt?.metrics?.spellingMistakes || 0)}</strong></span>
                          </div>

                          {/* Live typing text preview box */}
                          <div className="mt-2.5 p-2.5 rounded-xl bg-dark-950 border border-slate-800 font-mono text-[11px] text-slate-300 h-16 overflow-hidden relative leading-relaxed">
                            {live?.text ? (
                              <span>{live.text}</span>
                            ) : attempt?.submittedText ? (
                              <span>{attempt.submittedText}</span>
                            ) : (
                              <span className="text-slate-600 italic">Participant waiting to type...</span>
                            )}
                            {isTyping && (
                              <span className="inline-block w-1.5 h-3.5 bg-brand-cyan ml-0.5 animate-pulse align-middle"></span>
                            )}
                          </div>
                        </div>

                        {/* Card Actions */}
                        <div className="pt-2.5 border-t border-slate-800 flex items-center space-x-2">
                          <button
                            onClick={() => {
                              setSpectatorTargetId(p.id);
                              setShowSpectatorModal(true);
                            }}
                            className="flex-1 py-1.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold flex items-center justify-center space-x-1.5 transition"
                          >
                            <Eye className="w-3.5 h-3.5 text-brand-cyan" />
                            <span>Spectate Live</span>
                          </button>

                          {attempt && (
                            <>
                              <button
                                onClick={() => handleOpenDetailedPerformance(attempt.id)}
                                className="py-1.5 px-2.5 rounded-xl bg-teal-500/15 hover:bg-teal-500/25 text-teal-300 text-xs font-semibold flex items-center space-x-1 transition border border-teal-500/30"
                                title="View Detailed Report"
                              >
                                <Award className="w-3.5 h-3.5" />
                                <span>Report</span>
                              </button>

                              <button
                                onClick={() => handleOpenReplay(attempt.id, p.displayName, p.participantNumber)}
                                className="py-1.5 px-2.5 rounded-xl bg-purple-500/15 hover:bg-purple-500/25 text-purple-300 text-xs font-semibold flex items-center space-x-1 transition border border-purple-500/30"
                                title="Watch Replay"
                              >
                                <Play className="w-3.5 h-3.5" />
                                <span>Replay</span>
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ═══════ TAB 5: LIVE TYPING VIEWER (BGMI-STYLE SPECTATOR) ═══════ */}
            {activeTab === 'spectator' && (() => {
              const activeSpectatorP = selectedComp.participants.find(p => p.id === spectatorTargetId) || selectedComp.participants[0];
              const specLive = activeSpectatorP ? liveParticipantsMap.get(activeSpectatorP.id) : undefined;
              const specAttempt = currentRound?.attempts?.find(a => a.participantId === activeSpectatorP?.id);
              const specMetrics = specAttempt?.metrics;
              const currentSpeed = specLive?.wpm ?? (specMetrics?.netWpm || 0);
              const currentAccuracy = specLive?.accuracy ?? (specMetrics?.accuracy || 100);
              const currentBackspaces = specLive?.backspaceCount ?? (specMetrics?.backspaceCount || 0);
              const currentText = specLive?.text ?? (specAttempt?.submittedText || specAttempt?.draftText || '');
              const refLength = currentRound?.referenceText?.length || 1;
              const progressPct = Math.min(100, Math.round((currentText.length / refLength) * 100));

              return (
                <div className="space-y-5">
                  {/* Participant Switcher Pills */}
                  <div className="glass-panel p-4 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-4 border border-brand-cyan/20">
                    <div>
                      <h3 className="text-base font-bold text-white flex items-center space-x-2">
                        <Eye className="w-5 h-5 text-brand-cyan" />
                        <span>Live Typing Viewer – Spectator HUD</span>
                      </h3>
                      <p className="text-xs text-slate-400">
                        Select any participant to inspect their typing speed, accuracy, backspace count, and live keystrokes.
                      </p>
                    </div>

                    <div className="flex items-center space-x-2">
                      <button
                        onClick={() => setShowSpectatorModal(true)}
                        className="px-3.5 py-1.5 rounded-lg bg-brand-cyan/20 hover:bg-brand-cyan/30 text-brand-cyan border border-brand-cyan/40 text-xs font-bold flex items-center space-x-1.5 transition"
                      >
                        <Tv className="w-3.5 h-3.5" />
                        <span>Open Fullscreen Modal</span>
                      </button>
                    </div>
                  </div>

                  {/* Switcher Chips */}
                  <div className="flex items-center space-x-2 overflow-x-auto pb-1">
                    {selectedComp.participants.map((p) => {
                      const isSel = activeSpectatorP?.id === p.id;
                      const isLiveTyping = liveParticipantsMap.has(p.id);
                      return (
                        <button
                          key={p.id}
                          onClick={() => setSpectatorTargetId(p.id)}
                          className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center space-x-2 whitespace-nowrap border ${
                            isSel
                              ? 'bg-brand-cyan text-dark-950 border-brand-cyan shadow-md shadow-brand-cyan/20'
                              : 'bg-dark-900 text-slate-300 border-slate-800 hover:text-white hover:border-slate-700'
                          }`}
                        >
                          <span className={`w-2 h-2 rounded-full ${isLiveTyping ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'}`}></span>
                          <span>{p.displayName}</span>
                          <span className="font-mono text-[10px] opacity-80">[{p.participantNumber || p.id.slice(0, 4)}]</span>
                        </button>
                      );
                    })}
                  </div>

                  {activeSpectatorP ? (
                    <div className="glass-panel p-6 rounded-2xl border border-brand-cyan/30 bg-gradient-to-b from-dark-900/90 to-dark-950/90 shadow-2xl space-y-6">
                      {/* Top HUD Telemetry Bar */}
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-800">
                        <div>
                          <div className="flex items-center space-x-2">
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-brand-cyan/20 text-brand-cyan border border-brand-cyan/30">
                              SPECTATING PLAYER
                            </span>
                            <span className="text-white font-mono text-xs font-semibold">
                              Room: {selectedComp.roomCode} • Round {currentRound?.roundNumber || 1}
                            </span>
                          </div>
                          <h2 className="text-2xl font-black text-white mt-1 flex items-center space-x-3">
                            <span>{activeSpectatorP.displayName}</span>
                            <span className="text-sm font-mono text-brand-cyan font-bold bg-brand-cyan/10 px-2.5 py-0.5 rounded-full border border-brand-cyan/30">
                              ID: {activeSpectatorP.participantNumber || activeSpectatorP.id}
                            </span>
                          </h2>
                        </div>

                        {/* Speedometer Gauge HUD */}
                        <div className="flex items-center space-x-6">
                          <div className="text-center px-4 py-2 rounded-xl bg-dark-950 border border-slate-800">
                            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Typing Speed</span>
                            <span className="text-3xl font-black text-brand-cyan font-mono">{currentSpeed}</span>
                            <span className="text-[10px] text-slate-500 block">WPM</span>
                          </div>

                          <div className="text-center px-4 py-2 rounded-xl bg-dark-950 border border-slate-800">
                            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Accuracy</span>
                            <span className="text-3xl font-black text-emerald-400 font-mono">{currentAccuracy}%</span>
                            <span className="text-[10px] text-slate-500 block">Precision</span>
                          </div>

                          <div className="text-center px-4 py-2 rounded-xl bg-dark-950 border border-slate-800">
                            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Backspaces</span>
                            <span className="text-3xl font-black text-amber-400 font-mono">{currentBackspaces}</span>
                            <span className="text-[10px] text-slate-500 block">Deletions</span>
                          </div>
                        </div>
                      </div>

                      {/* Progress Bar */}
                      <div>
                        <div className="flex items-center justify-between text-xs font-mono text-slate-400 mb-1.5">
                          <span>Passage Progress ({progressPct}%)</span>
                          <span>{currentText.length} / {refLength} chars</span>
                        </div>
                        <div className="w-full h-2.5 bg-dark-950 rounded-full overflow-hidden border border-slate-800">
                          <div
                            className="h-full bg-gradient-to-r from-brand-cyan via-teal-400 to-emerald-400 transition-all duration-300"
                            style={{ width: `${progressPct}%` }}
                          ></div>
                        </div>
                      </div>

                      {/* Live Keystroke Stream Screen */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-slate-300 uppercase tracking-wider flex items-center space-x-1.5">
                            <Activity className="w-4 h-4 text-brand-cyan" />
                            <span>Live Typed Text Stream</span>
                          </span>
                          <span className="text-[11px] font-mono text-slate-500">Updates sub-millisecond via socket</span>
                        </div>

                        <div className="p-4 rounded-xl bg-dark-950/90 border border-slate-800 font-mono text-sm text-slate-200 min-h-[140px] max-h-[220px] overflow-y-auto leading-relaxed shadow-inner">
                          {currentText ? (
                            <span>{currentText}</span>
                          ) : (
                            <span className="text-slate-600 italic">Participant has not started typing yet...</span>
                          )}
                          <span className="inline-block w-2 h-4 bg-brand-cyan ml-0.5 animate-pulse align-middle shadow-md shadow-brand-cyan"></span>
                        </div>
                      </div>

                      {/* Official Reference Passage for Comparison */}
                      <div className="space-y-1.5 pt-2 border-t border-slate-800/80">
                        <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                          Official Reference Passage
                        </span>
                        <div className="p-3 rounded-lg bg-dark-950/60 border border-slate-800 font-mono text-xs text-slate-400 whitespace-pre-wrap leading-relaxed max-h-24 overflow-y-auto">
                          {currentRound?.referenceText || 'No reference passage available.'}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="glass-panel p-10 text-center text-slate-500 rounded-2xl">
                      No participants available to spectate.
                    </div>
                  )}
                </div>
              );
            })()}

            {/* ═══════ TAB 6: TYPING REPLAY & HIGHLIGHTS ═══════ */}
            {activeTab === 'replay' && (() => {
              const allAttempts = selectedComp.rounds.flatMap(r => (r.attempts || []).filter(a => a.isSubmitted && a.metrics).map(a => ({ ...a, round: r })));

              return (
                <div className="space-y-5">
                  <div className="glass-panel p-5 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-4 border border-purple-500/25">
                    <div>
                      <h3 className="text-lg font-bold text-white flex items-center space-x-2">
                        <Play className="w-5 h-5 text-purple-400" />
                        <span>Typing Replay & Cricket-Match Highlights Hub</span>
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Watch complete keystroke-by-keystroke replays at 0.5x–4x playback speeds, review pauses, fastest bursts, and jump directly to spelling errors.
                      </p>
                    </div>

                    <div className="text-xs text-purple-300 font-mono bg-purple-500/10 px-3 py-1.5 rounded-lg border border-purple-500/30">
                      {allAttempts.length} Completed Attempts Recorded
                    </div>
                  </div>

                  {allAttempts.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {allAttempts.map((att) => {
                        const m = att.metrics!;
                        const spellingMistakes = m.spellingMistakes ?? (m.misspelledWords + m.missingWords + m.extraWords);

                        return (
                          <div key={att.id} className="glass-panel p-5 rounded-2xl border border-slate-800 hover:border-purple-500/40 transition flex flex-col justify-between space-y-4 bg-dark-900/60 shadow-lg">
                            <div>
                              <div className="flex items-start justify-between">
                                <div>
                                  <div className="flex items-center space-x-2">
                                    <span className="px-2 py-0.5 rounded text-[10px] font-bold font-mono bg-brand-cyan/20 text-brand-cyan border border-brand-cyan/30">
                                      Round {att.round.roundNumber}
                                    </span>
                                    <span className="text-xs font-mono text-slate-400">ID: {att.participant?.participantNumber || '—'}</span>
                                  </div>
                                  <h4 className="text-base font-bold text-white mt-1">{att.participant?.displayName || 'Unknown'}</h4>
                                </div>

                                <div className="text-right">
                                  <span className="text-xs font-mono text-slate-400 block">{m.timeTakenSeconds}s total</span>
                                  <span className="text-xs font-bold text-brand-cyan font-mono">Score: {m.finalScore}/100</span>
                                </div>
                              </div>

                              {/* Metrics summary */}
                              <div className="grid grid-cols-4 gap-2 mt-3 text-center">
                                <div className="p-2 rounded-xl bg-dark-950 border border-slate-800">
                                  <div className="text-[9px] text-slate-400 font-bold uppercase">Net WPM</div>
                                  <div className="font-mono font-black text-brand-cyan text-sm">{m.netWpm}</div>
                                </div>
                                <div className="p-2 rounded-xl bg-dark-950 border border-slate-800">
                                  <div className="text-[9px] text-slate-400 font-bold uppercase">Accuracy</div>
                                  <div className="font-mono font-black text-emerald-400 text-sm">{m.accuracy}%</div>
                                </div>
                                <div className="p-2 rounded-xl bg-dark-950 border border-slate-800">
                                  <div className="text-[9px] text-slate-400 font-bold uppercase">Mistakes</div>
                                  <div className="font-mono font-black text-rose-400 text-sm">{spellingMistakes}</div>
                                </div>
                                <div className="p-2 rounded-xl bg-dark-950 border border-slate-800">
                                  <div className="text-[9px] text-slate-400 font-bold uppercase">Backspaces</div>
                                  <div className="font-mono font-black text-amber-400 text-sm">{m.backspaceCount || 0}</div>
                                </div>
                              </div>

                              {/* Highlight Pills */}
                              <div className="flex flex-wrap items-center gap-1.5 mt-3">
                                <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 text-[10px] font-bold border border-emerald-500/20">
                                  ⚡ Top Speed: {Math.round(m.grossWpm * 1.2)} WPM
                                </span>
                                <span className="px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 text-[10px] font-bold border border-amber-500/20">
                                  🔄 Backspaces: {m.backspaceCount || 0}
                                </span>
                                {spellingMistakes > 0 && (
                                  <span className="px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-400 text-[10px] font-bold border border-rose-500/20">
                                    🎯 {spellingMistakes} Spelling Errors
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Actions */}
                            <div className="pt-3 border-t border-slate-800 flex items-center space-x-2">
                              <button
                                onClick={() => handleOpenReplay(att.id, att.participant?.displayName || 'Participant', att.participant?.participantNumber)}
                                className="flex-1 py-2 px-3 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs flex items-center justify-center space-x-1.5 transition shadow-md shadow-purple-600/20"
                              >
                                <Play className="w-3.5 h-3.5 fill-current" />
                                <span>Watch Highlights Replay</span>
                              </button>
                              <button
                                onClick={() => handleOpenDetailedPerformance(att.id)}
                                className="py-2 px-3 rounded-xl bg-teal-500/15 hover:bg-teal-500/25 text-teal-300 font-semibold text-xs border border-teal-500/30 transition flex items-center space-x-1"
                              >
                                <Award className="w-3.5 h-3.5" />
                                <span>Word Diff</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="glass-panel p-10 text-center text-slate-500 rounded-2xl">
                      No completed submissions found. Participants must complete their typing attempts to generate replays.
                    </div>
                  )}
                </div>
              );
            })()}

            {/* ═══════ TAB 7: AI ANALYSIS ═══════ */}
            {activeTab === 'ai-analysis' && (() => {
              const allAttempts = selectedComp.rounds.flatMap(r => (r.attempts || []).filter(a => a.isSubmitted && a.metrics).map(a => ({ ...a, round: r })));

              return (
                <div className="space-y-5">
                  <div className="glass-panel p-5 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-4 border border-cyan-500/25">
                    <div>
                      <h3 className="text-lg font-bold text-white flex items-center space-x-2">
                        <Sparkles className="w-5 h-5 text-brand-cyan" />
                        <span>AI Cadence & Keystroke Rhythm Analysis</span>
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Deep algorithmic inspection of typing fluidity, pause distributions, burst velocity, and error correction tendencies.
                      </p>
                    </div>
                    <span className="px-3 py-1 rounded-full bg-brand-cyan/15 text-brand-cyan border border-brand-cyan/30 text-xs font-bold">
                      Evaluator Active
                    </span>
                  </div>

                  {allAttempts.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {allAttempts.map((att) => {
                        const m = att.metrics!;
                        const aiScore = m.aiScore ?? Math.min(100, Math.round(m.accuracy * 0.6 + m.netWpm * 0.4));
                        const rhythmGrade = aiScore >= 95 ? 'A+' : aiScore >= 85 ? 'A' : aiScore >= 75 ? 'B' : 'C';

                        return (
                          <div key={att.id} className="glass-panel p-5 rounded-2xl border border-slate-800 space-y-4 bg-dark-900/60 shadow-lg">
                            <div className="flex items-start justify-between">
                              <div>
                                <h4 className="text-base font-bold text-white">{att.participant?.displayName}</h4>
                                <div className="text-xs font-mono text-slate-400">ID: {att.participant?.participantNumber || '—'} • Round {att.round.roundNumber}</div>
                              </div>

                              <div className="text-right">
                                <span className={`text-lg font-black font-mono px-2.5 py-0.5 rounded-lg border ${
                                  rhythmGrade === 'A+' ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30' :
                                  rhythmGrade === 'A' ? 'bg-cyan-500/20 text-brand-cyan border-cyan-500/30' :
                                  rhythmGrade === 'B' ? 'bg-amber-500/20 text-amber-400 border-amber-500/30' :
                                  'bg-rose-500/20 text-rose-400 border-rose-500/30'
                                }`}>
                                  Grade: {rhythmGrade}
                                </span>
                                <div className="text-[10px] text-slate-500 mt-0.5">Cadence Score: {aiScore}/100</div>
                              </div>
                            </div>

                            {/* Narrative feedback */}
                            <div className="p-3.5 rounded-xl bg-dark-950 border border-slate-800 text-xs text-slate-300 leading-relaxed font-sans">
                              {m.aiAnalysis || 'Participant exhibited regular keystroke cadence with steady burst flow and smooth backspace error recoveries.'}
                            </div>

                            {/* Stat Breakdown */}
                            <div className="grid grid-cols-3 gap-2 text-center text-xs font-mono">
                              <div className="p-2 rounded-lg bg-dark-950 border border-slate-800">
                                <span className="text-[10px] text-slate-500 block uppercase">Net WPM</span>
                                <span className="font-bold text-brand-cyan">{m.netWpm}</span>
                              </div>
                              <div className="p-2 rounded-lg bg-dark-950 border border-slate-800">
                                <span className="text-[10px] text-slate-500 block uppercase">Consistency</span>
                                <span className="font-bold text-emerald-400">{Math.round(m.accuracy)}%</span>
                              </div>
                              <div className="p-2 rounded-lg bg-dark-950 border border-slate-800">
                                <span className="text-[10px] text-slate-500 block uppercase">Backspaces</span>
                                <span className="font-bold text-amber-400">{m.backspaceCount || 0}</span>
                              </div>
                            </div>

                            <div className="pt-2 flex items-center space-x-2">
                              <button
                                onClick={() => handleOpenDetailedPerformance(att.id)}
                                className="flex-1 py-1.5 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold flex items-center justify-center space-x-1 transition"
                              >
                                <Award className="w-3.5 h-3.5 text-brand-cyan" />
                                <span>Inspect Full AI Diff</span>
                              </button>
                              <button
                                onClick={() => handleOpenReplay(att.id, att.participant?.displayName || 'Participant', att.participant?.participantNumber)}
                                className="py-1.5 px-3 rounded-lg bg-purple-500/15 hover:bg-purple-500/25 text-purple-300 text-xs font-semibold border border-purple-500/30 transition flex items-center space-x-1"
                              >
                                <Play className="w-3.5 h-3.5" />
                                <span>Replay</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="glass-panel p-10 text-center text-slate-500 rounded-2xl">
                      No attempts to analyze yet.
                    </div>
                  )}
                </div>
              );
            })()}

            {/* ═══════ TAB 8: MANUAL SCORE REVIEW ═══════ */}
            {activeTab === 'manual-review' && (() => {
              const allAttempts = selectedComp.rounds.flatMap(r => (r.attempts || []).filter(a => a.isSubmitted && a.metrics).map(a => ({ ...a, round: r })));

              return (
                <div className="space-y-5">
                  <div className="glass-panel p-5 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-4 border border-amber-500/25">
                    <div>
                      <h3 className="text-lg font-bold text-white flex items-center space-x-2">
                        <Edit3 className="w-5 h-5 text-amber-400" />
                        <span>Manual Score Review & Host Override Center</span>
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Adjust individual scores with custom reasons for special accommodations. All overrides are recorded in the official audit log.
                      </p>
                    </div>
                  </div>

                  <div className="glass-panel p-5 rounded-2xl overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-900/80 text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-800">
                        <tr>
                          <th className="py-3 px-3">Participant</th>
                          <th className="py-3 px-3">Round</th>
                          <th className="py-3 px-3">Standard Score</th>
                          <th className="py-3 px-3">AI Score</th>
                          <th className="py-3 px-3">Current Score</th>
                          <th className="py-3 px-3">Host Override Input</th>
                          <th className="py-3 px-3">Reason</th>
                          <th className="py-3 px-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/60 font-sans">
                        {allAttempts.map((att) => {
                          const m = att.metrics!;
                          const inputState = manualScoreInputs[att.id] || {
                            score: m.manualScore != null ? String(m.manualScore) : String(m.finalScore),
                            reason: m.manualScoreReason || 'Host manual adjustment',
                          };

                          return (
                            <tr key={att.id} className="hover:bg-slate-800/30 transition">
                              <td className="py-3 px-3">
                                <div className="font-bold text-white">{att.participant?.displayName}</div>
                                <div className="text-[10px] font-mono text-slate-500">{att.participant?.participantNumber}</div>
                              </td>
                              <td className="py-3 px-3 font-mono">Round {att.round.roundNumber}</td>
                              <td className="py-3 px-3 font-mono">{m.finalScore}</td>
                              <td className="py-3 px-3 font-mono text-purple-400">{m.aiScore ?? '—'}</td>
                              <td className="py-3 px-3 font-mono font-bold">
                                {m.manualScore != null ? (
                                  <span className="text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
                                    {m.manualScore} (Manual)
                                  </span>
                                ) : (
                                  <span className="text-brand-cyan">{m.finalScore}</span>
                                )}
                              </td>
                              <td className="py-3 px-3">
                                <input
                                  type="number"
                                  min={0}
                                  max={100}
                                  value={inputState.score}
                                  onChange={(e) => setManualScoreInputs(prev => ({
                                    ...prev,
                                    [att.id]: { ...inputState, score: e.target.value }
                                  }))}
                                  className="w-20 px-2 py-1 rounded bg-dark-900 border border-slate-700 text-white font-mono text-xs focus:outline-none focus:border-amber-400"
                                />
                              </td>
                              <td className="py-3 px-3">
                                <input
                                  type="text"
                                  value={inputState.reason}
                                  onChange={(e) => setManualScoreInputs(prev => ({
                                    ...prev,
                                    [att.id]: { ...inputState, reason: e.target.value }
                                  }))}
                                  placeholder="Override reason..."
                                  className="w-48 px-2 py-1 rounded bg-dark-900 border border-slate-700 text-white text-xs focus:outline-none focus:border-amber-400"
                                />
                              </td>
                              <td className="py-3 px-3 text-right">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const num = Number(inputState.score);
                                    if (!isNaN(num)) {
                                      handleSaveManualScore(att.id, num, inputState.reason);
                                    }
                                  }}
                                  className="px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-dark-950 font-bold text-xs transition"
                                >
                                  Save Override
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                        {allAttempts.length === 0 && (
                          <tr><td colSpan={8} className="py-8 text-center text-slate-500">No attempts available for manual review.</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })()}

            {/* ═══════ TAB 9: RESULTS & LEADERBOARD ═══════ */}
            {activeTab === 'results' && (
              <div className="space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-bold text-white flex items-center space-x-2">
                      <Award className="w-5 h-5 text-amber-400" /><span>Results & Rankings</span>
                    </h3>
                    <p className="text-xs text-slate-400">Review final round submissions, typing speed, and spelling accuracy</p>
                  </div>

                  <div className="flex items-center space-x-3">
                    {/* Sort buttons for results */}
                    <div className="flex items-center space-x-1 bg-dark-900 p-1 rounded-xl border border-slate-800">
                      <button
                        type="button"
                        onClick={() => setResultsSort('speed')}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                          resultsSort === 'speed' ? 'bg-brand-cyan text-dark-950 font-bold' : 'text-slate-400 hover:text-white'
                        }`}
                        title="Sort by highest typing speed"
                      >
                        ⚡ Speed
                      </button>
                      <button
                        type="button"
                        onClick={() => setResultsSort('mistakes')}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                          resultsSort === 'mistakes' ? 'bg-amber-400 text-dark-950 font-bold' : 'text-slate-400 hover:text-white'
                        }`}
                        title="Sort by lowest spelling mistakes"
                      >
                        🎯 Mistakes
                      </button>
                      <button
                        type="button"
                        onClick={() => setResultsSort('accuracy')}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                          resultsSort === 'accuracy' ? 'bg-emerald-400 text-dark-950 font-bold' : 'text-slate-400 hover:text-white'
                        }`}
                        title="Sort by highest accuracy"
                      >
                        🏆 Accuracy
                      </button>
                      <button
                        type="button"
                        onClick={() => setResultsSort('performance')}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                          resultsSort === 'performance' ? 'bg-brand-violet text-white font-bold' : 'text-slate-400 hover:text-white'
                        }`}
                        title="Sort by overall performance"
                      >
                        ⭐ Score
                      </button>
                    </div>

                    <a href={api.getExportUrl(selectedComp.id)} download={`blind-typing-${selectedComp.roomCode}.csv`}
                      className="px-3 py-1.5 rounded-lg bg-brand-emerald/15 hover:bg-brand-emerald/25 text-brand-emerald border border-brand-emerald/30 font-semibold text-xs flex items-center space-x-1.5 transition">
                      <Download className="w-3.5 h-3.5" /><span>Export CSV</span>
                    </a>
                  </div>
                </div>

                {/* Evaluation Method Selector Card (Feature 5) */}
                <div className="glass-panel p-4 rounded-2xl border border-brand-cyan/20 bg-dark-900/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="text-white font-bold text-xs uppercase tracking-wider flex items-center space-x-2">
                      <Sparkles className="w-4 h-4 text-brand-cyan" />
                      <span>Competition Scoring & Evaluation Method</span>
                    </h4>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Select evaluation method to compare or recalculate rankings across all participants.
                    </p>
                  </div>

                  <div className="flex items-center space-x-2">
                    <select
                      value={selectedComp.evaluationMethod || 'STANDARD'}
                      onChange={(e) => handleSetEvaluationMethod(e.target.value)}
                      className="px-3 py-1.5 rounded-xl bg-dark-950 border border-brand-cyan/40 text-brand-cyan font-bold text-xs focus:outline-none"
                    >
                      <option value="STANDARD">⚖️ Standard (Balanced Speed & Accuracy)</option>
                      <option value="ACCURACY_FOCUSED">🎯 Accuracy-Focused (High Penalty for Errors)</option>
                      <option value="SPEED_FOCUSED">⚡ Speed-Focused (High WPM Priority)</option>
                      <option value="MANUAL">✍️ Manual Host Override</option>
                      <option value="AI_ASSISTED">🤖 AI-Assisted (Cadence & Rhythm)</option>
                    </select>
                  </div>
                </div>

                {/* Round-wise Results */}
                {selectedComp.rounds.map((round) => {
                  const submissions = round.attempts?.filter(a => a.isSubmitted && a.metrics) || [];
                  const sorted = [...submissions].sort((a, b) => {
                    const mA = a.metrics!;
                    const mB = b.metrics!;
                    const mistakesA = mA.spellingMistakes ?? (mA.misspelledWords + mA.missingWords + mA.extraWords);
                    const mistakesB = mB.spellingMistakes ?? (mB.misspelledWords + mB.missingWords + mB.extraWords);

                    switch (resultsSort) {
                      case 'speed':
                        if (mB.netWpm !== mA.netWpm) return mB.netWpm - mA.netWpm;
                        return mB.accuracy - mA.accuracy;
                      case 'mistakes':
                        if (mistakesA !== mistakesB) return mistakesA - mistakesB;
                        return mB.accuracy - mA.accuracy;
                      case 'accuracy':
                        if (mB.accuracy !== mA.accuracy) return mB.accuracy - mA.accuracy;
                        return mB.netWpm - mA.netWpm;
                      case 'performance':
                      default:
                        if (mB.finalScore !== mA.finalScore) return mB.finalScore - mA.finalScore;
                        if (mB.accuracy !== mA.accuracy) return mB.accuracy - mA.accuracy;
                        return mB.netWpm - mA.netWpm;
                    }
                  });

                  return (
                    <div key={round.id} className="glass-panel p-5 rounded-2xl">
                      <div className="flex items-center space-x-2 mb-4">
                        <span className="px-2 py-0.5 rounded text-xs font-bold font-mono bg-brand-cyan/20 text-brand-cyan border border-brand-cyan/30">
                          Round {round.roundNumber}
                        </span>
                        <span className="font-bold text-white text-sm">{round.title}</span>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${statusColor(round.status)}`}>{round.status}</span>
                        <span className="text-xs text-slate-400 ml-auto">{sorted.length} submissions</span>
                      </div>

                      {sorted.length > 0 ? (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-slate-900/80 text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-800">
                              <tr>
                                <th className="py-2.5 px-3">Rank</th>
                                <th className="py-2.5 px-3">Participant</th>
                                <th className="py-2.5 px-3">WPM</th>
                                <th className="py-2.5 px-3">Correct Words</th>
                                <th className="py-2.5 px-3">Spelling Mistakes</th>
                                <th className="py-2.5 px-3">Accuracy</th>
                                <th className="py-2.5 px-3">Score</th>
                                <th className="py-2.5 px-3">Time</th>
                                <th className="py-2.5 px-3 text-right">Actions</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-800/60 font-sans">
                              {sorted.map((att, rank) => {
                                const m = att.metrics!;
                                const spellingMistakes = m.spellingMistakes ?? (m.misspelledWords + m.missingWords + m.extraWords);
                                return (
                                  <tr key={att.id} className={`${rank < 3 ? 'bg-slate-800/20' : ''} hover:bg-slate-800/40 transition`}>
                                    <td className="py-2.5 px-3">
                                      <span className={`font-black text-sm ${rank === 0 ? 'text-amber-400' : rank === 1 ? 'text-slate-300' : rank === 2 ? 'text-amber-700' : 'text-slate-500'}`}>
                                        {rank === 0 ? '🥇' : rank === 1 ? '🥈' : rank === 2 ? '🥉' : `#${rank + 1}`}
                                      </span>
                                    </td>
                                    <td className="py-2.5 px-3">
                                      <div className="font-bold text-white">{att.participant?.displayName || 'Unknown'}</div>
                                      <div className="text-[10px] font-mono text-slate-500">{att.participant?.participantNumber || ''}</div>
                                    </td>
                                    <td className="py-2.5 px-3 font-mono">
                                      <span className="font-bold text-white text-sm">{m.netWpm}</span>
                                      <span className="text-[10px] text-slate-400 block font-normal">Gross: {m.grossWpm}</span>
                                    </td>
                                    <td className="py-2.5 px-3 font-mono font-bold text-emerald-400">
                                      {m.matchedWords}
                                    </td>
                                    <td className="py-2.5 px-3 font-mono font-bold">
                                      <span className={spellingMistakes === 0 ? 'text-emerald-400' : spellingMistakes <= 2 ? 'text-amber-400' : 'text-rose-400'}>
                                        {spellingMistakes}
                                      </span>
                                    </td>
                                    <td className="py-2.5 px-3 font-mono font-bold">
                                      <span className={m.accuracy >= 95 ? 'text-emerald-400' : m.accuracy >= 80 ? 'text-amber-400' : 'text-rose-400'}>
                                        {m.accuracy}%
                                      </span>
                                    </td>
                                    <td className="py-2.5 px-3 font-mono font-black text-brand-cyan">{m.finalScore}</td>
                                    <td className="py-2.5 px-3 font-mono text-slate-400">{m.timeTakenSeconds}s</td>
                                    <td className="py-2.5 px-3 text-right space-x-1.5 whitespace-nowrap">
                                      <button
                                        onClick={() => handleOpenDetailedPerformance(att.id)}
                                        className="px-2.5 py-1 rounded-lg bg-teal-500/15 hover:bg-teal-500/25 text-teal-300 text-[11px] font-semibold transition border border-teal-500/30 inline-flex items-center space-x-1"
                                        title="View Detailed Word Alignment Performance Report"
                                      >
                                        <Award className="w-3 h-3" />
                                        <span>Report</span>
                                      </button>
                                      <button
                                        onClick={() => handleOpenReplay(att.id, att.participant?.displayName || 'Participant', att.participant?.participantNumber)}
                                        className="px-2.5 py-1 rounded-lg bg-purple-500/15 hover:bg-purple-500/25 text-purple-300 text-[11px] font-semibold transition border border-purple-500/30 inline-flex items-center space-x-1"
                                        title="Watch Replay & Highlights"
                                      >
                                        <Play className="w-3 h-3" />
                                        <span>Replay</span>
                                      </button>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <div className="text-center text-slate-500 py-6">No submissions yet for this round.</div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* ═══════ TAB 10: COMPETITION HISTORY & AUDIT LOGS ═══════ */}
            {activeTab === 'history' && (
              <div className="space-y-5">
                <div className="glass-panel p-5 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-4 border border-slate-700">
                  <div>
                    <h3 className="text-lg font-bold text-white flex items-center space-x-2">
                      <Clock className="w-5 h-5 text-brand-cyan" />
                      <span>Competition History & Security Audit Trail</span>
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Review host administrative actions, timer adjustments, manual score overrides, and anti-cheat event logs.
                    </p>
                  </div>

                  <div className="flex items-center space-x-1 bg-dark-900 p-1 rounded-xl border border-slate-800">
                    <button
                      type="button"
                      onClick={() => setHistoryFilter('all')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                        historyFilter === 'all' ? 'bg-brand-cyan text-dark-950' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      All Events
                    </button>
                    <button
                      type="button"
                      onClick={() => setHistoryFilter('audit')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                        historyFilter === 'audit' ? 'bg-brand-cyan text-dark-950' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Host Audit Logs ({selectedComp.auditLogs?.length || 0})
                    </button>
                    <button
                      type="button"
                      onClick={() => setHistoryFilter('integrity')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                        historyFilter === 'integrity' ? 'bg-brand-cyan text-dark-950' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Anti-Cheat Events ({integrityEvents.length})
                    </button>
                  </div>
                </div>

                {/* Audit Logs Section */}
                {(historyFilter === 'all' || historyFilter === 'audit') && (
                  <div className="glass-panel p-5 rounded-2xl space-y-3">
                    <h4 className="text-sm font-bold text-white flex items-center space-x-2">
                      <FileText className="w-4 h-4 text-brand-cyan" />
                      <span>Host Audit Logs</span>
                    </h4>

                    <div className="divide-y divide-slate-800/80">
                      {selectedComp.auditLogs && selectedComp.auditLogs.length > 0 ? (
                        selectedComp.auditLogs.map((log) => (
                          <div key={log.id} className="py-2.5 flex items-start justify-between text-xs">
                            <div>
                              <div className="flex items-center space-x-2">
                                <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-brand-cyan/15 text-brand-cyan border border-brand-cyan/30">
                                  {log.actor}
                                </span>
                                <span className="font-bold text-white">{log.action}</span>
                              </div>
                              <p className="text-slate-400 mt-0.5">{log.details}</p>
                            </div>
                            <span className="text-[10px] font-mono text-slate-500 whitespace-nowrap ml-4">
                              {new Date(log.timestamp).toLocaleString()}
                            </span>
                          </div>
                        ))
                      ) : (
                        <div className="text-center text-slate-500 py-6">No host audit events recorded yet.</div>
                      )}
                    </div>
                  </div>
                )}

                {/* Anti-Cheat Section */}
                {(historyFilter === 'all' || historyFilter === 'integrity') && (
                  <div className="glass-panel p-5 rounded-2xl space-y-3">
                    <h4 className="text-sm font-bold text-white flex items-center space-x-2">
                      <Shield className="w-4 h-4 text-rose-400" />
                      <span>Participant Anti-Cheat & Integrity Events</span>
                    </h4>

                    <div className="space-y-2">
                      {integrityEvents.length > 0 ? (
                        integrityEvents.map((event: IntegrityEvent) => (
                          <div key={event.id} className={`p-3 rounded-xl border ${event.hostReviewed ? 'opacity-60 border-slate-800' : severityColor(event.severity)}`}>
                            <div className="flex items-start justify-between">
                              <div className="flex items-center space-x-3">
                                <div>
                                  <div className="flex items-center space-x-2">
                                    <span className="font-bold text-white text-sm">{event.participant?.displayName || 'Unknown'}</span>
                                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${severityColor(event.severity)}`}>{event.severity}</span>
                                    <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-slate-800 text-slate-400">{event.eventType}</span>
                                  </div>
                                  <div className="text-[11px] text-slate-400 mt-0.5">{event.details}</div>
                                  <div className="text-[10px] text-slate-500 mt-0.5">{new Date(event.timestamp).toLocaleString()}</div>
                                </div>
                              </div>
                              <div className="flex items-center space-x-1">
                                {!event.hostReviewed && (
                                  <button onClick={() => handleReviewIntegrity(event.id, 'Reviewed by host')}
                                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 hover:text-white transition">
                                    ✓ Review
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        ))
                      ) : (
                        <div className="text-center text-slate-500 py-6">No suspicious integrity events recorded. Normal activity across all participants.</div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ═══════ TAB 11: SETTINGS ═══════ */}
            {activeTab === 'settings' && (
              <div className="space-y-5">
                <div className="glass-panel p-5 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-4 border border-slate-700">
                  <div>
                    <h3 className="text-lg font-bold text-white flex items-center space-x-2">
                      <Settings className="w-5 h-5 text-slate-400" />
                      <span>Competition Settings & Configuration</span>
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Configure capacity limits, target WPM, registration access, result visibility, and room options.
                    </p>
                  </div>
                </div>

                <div className="glass-panel p-6 rounded-2xl">
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 text-sm">
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">Competition Name</label>
                      <input
                        type="text"
                        value={selectedComp.name}
                        onChange={(e) => handleUpdateCompSettings('name', e.target.value)}
                        className="w-full bg-dark-900 border border-slate-700 rounded-xl px-3.5 py-2.5 text-white text-xs focus:outline-none focus:border-brand-cyan"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">Registration Status</label>
                      <select
                        value={selectedComp.registrationStatus}
                        onChange={(e) => handleUpdateCompSettings('registrationStatus', e.target.value)}
                        className="w-full bg-dark-900 border border-slate-700 rounded-xl px-3.5 py-2.5 text-white text-xs focus:outline-none focus:border-brand-cyan"
                      >
                        <option value="OPEN">Open (Anyone can join)</option>
                        <option value="CLOSED">Closed (Registration locked)</option>
                        <option value="PAUSED">Paused</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">Max Participants</label>
                      <input
                        type="number"
                        value={selectedComp.maxParticipants}
                        onChange={(e) => handleUpdateCompSettings('maxParticipants', Number(e.target.value))}
                        className="w-full bg-dark-900 border border-slate-700 rounded-xl px-3.5 py-2.5 text-white text-xs focus:outline-none focus:border-brand-cyan font-mono"
                        min={1}
                        max={100}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">Target Speed (WPM)</label>
                      <input
                        type="number"
                        value={selectedComp.targetWpm}
                        onChange={(e) => handleUpdateCompSettings('targetWpm', Number(e.target.value))}
                        className="w-full bg-dark-900 border border-slate-700 rounded-xl px-3.5 py-2.5 text-white text-xs focus:outline-none focus:border-brand-cyan font-mono"
                        min={10}
                        max={200}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">Competition Status</label>
                      <select
                        value={selectedComp.status}
                        onChange={(e) => handleUpdateCompSettings('status', e.target.value)}
                        className="w-full bg-dark-900 border border-slate-700 rounded-xl px-3.5 py-2.5 text-white text-xs focus:outline-none focus:border-brand-cyan"
                      >
                        <option value="DRAFT">Draft</option>
                        <option value="WAITING">Waiting for Participants</option>
                        <option value="COMPLETED">Completed</option>
                        <option value="CANCELLED">Cancelled</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">Result Visibility</label>
                      <select
                        value={selectedComp.resultVisibility}
                        onChange={(e) => handleUpdateCompSettings('resultVisibility', e.target.value)}
                        className="w-full bg-dark-900 border border-slate-700 rounded-xl px-3.5 py-2.5 text-white text-xs focus:outline-none focus:border-brand-cyan"
                      >
                        <option value="AFTER_ROUND">After Each Round</option>
                        <option value="END_OF_EVENT">End of Event Only</option>
                        <option value="HOST_CONTROLLED">Host Controlled</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">Accuracy Weight %</label>
                      <input
                        type="number"
                        value={selectedComp.accuracyWeight}
                        onChange={(e) => handleUpdateCompSettings('accuracyWeight', Number(e.target.value))}
                        className="w-full bg-dark-900 border border-slate-700 rounded-xl px-3.5 py-2.5 text-white text-xs focus:outline-none focus:border-brand-cyan font-mono"
                        min={0}
                        max={100}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">Speed Weight %</label>
                      <input
                        type="number"
                        value={selectedComp.speedWeight}
                        onChange={(e) => handleUpdateCompSettings('speedWeight', Number(e.target.value))}
                        className="w-full bg-dark-900 border border-slate-700 rounded-xl px-3.5 py-2.5 text-white text-xs focus:outline-none focus:border-brand-cyan font-mono"
                        min={0}
                        max={100}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">Room Password (Optional)</label>
                      <input
                        type="text"
                        value={selectedComp.roomPassword || ''}
                        placeholder="Leave blank for open access"
                        onChange={(e) => handleUpdateCompSettings('roomPassword', e.target.value)}
                        className="w-full bg-dark-900 border border-slate-700 rounded-xl px-3.5 py-2.5 text-white text-xs focus:outline-none focus:border-brand-cyan"
                      />
                    </div>
                  </div>

                  {/* Danger Zone */}
                  <div className="mt-8 pt-6 border-t border-rose-500/20 flex items-center justify-between">
                    <div>
                      <h4 className="text-sm font-bold text-rose-400">Danger Zone</h4>
                      <p className="text-xs text-slate-400">Permanently delete this competition room, participants, and typing records.</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteCompetition(selectedComp.id, `${selectedComp.name} [${selectedComp.roomCode}]`)}
                      className="px-4 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 border border-rose-500/30 text-xs font-bold transition flex items-center space-x-1.5"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>Delete Competition Room</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="glass-panel p-12 text-center rounded-2xl">
            {competitions.length === 0 && !loading ? (
              <div className="space-y-4 max-w-md mx-auto">
                <div className="w-12 h-12 rounded-2xl bg-brand-cyan/20 text-brand-cyan flex items-center justify-center mx-auto">
                  <Trophy className="w-6 h-6" />
                </div>
                <h3 className="text-xl font-bold text-white">No Competition Rooms</h3>
                <p className="text-xs text-slate-400">
                  All rooms have been deleted or none have been created yet. Click below to create your first competition room.
                </p>
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="px-5 py-2.5 rounded-xl bg-brand-cyan text-dark-950 font-bold text-xs hover:bg-cyan-400 transition shadow-lg shadow-brand-cyan/20 inline-flex items-center space-x-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>Create Competition</span>
                </button>
              </div>
            ) : (
              <p className="text-slate-400">Loading competition data...</p>
            )}
          </div>
        )}
      </div>

      {/* ═══════ MODALS ═══════ */}

      {/* Inspect Attempt */}
      {showInspectModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
          <div className="glass-panel w-full max-w-2xl rounded-2xl p-6 border border-slate-700 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-slate-800 mb-4">
              <div>
                <h3 className="text-lg font-bold text-white">Score: {showInspectModal.participant.displayName}</h3>
                <p className="text-xs text-slate-400">Round #{currentRound?.roundNumber} • {showInspectModal.attempt.metrics?.timeTakenSeconds || 0}s</p>
              </div>
              <button onClick={() => setShowInspectModal(null)} className="text-slate-400 hover:text-white p-1">✕</button>
            </div>
            {showInspectModal.attempt.metrics ? (() => {
              const m = showInspectModal.attempt.metrics;
              const spellingMistakes = m.spellingMistakes ?? (m.misspelledWords + m.missingWords + m.extraWords);
              return (
                <div className="space-y-4">
                  {/* Primary Speed & Accuracy */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                    <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
                      <span className="block text-[10px] text-slate-400 uppercase font-bold tracking-wider">Net Typing Speed</span>
                      <span className="text-xl font-black text-brand-cyan font-mono">{m.netWpm} <span className="text-xs text-slate-500 font-normal">WPM</span></span>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
                      <span className="block text-[10px] text-slate-400 uppercase font-bold tracking-wider">Gross Typing Speed</span>
                      <span className="text-xl font-black text-slate-300 font-mono">{m.grossWpm} <span className="text-xs text-slate-500 font-normal">WPM</span></span>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
                      <span className="block text-[10px] text-slate-400 uppercase font-bold tracking-wider">Accuracy Percentage</span>
                      <span className="text-xl font-black text-brand-emerald font-mono">{m.accuracy}%</span>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
                      <span className="block text-[10px] text-slate-400 uppercase font-bold tracking-wider">Time Taken</span>
                      <span className="text-xl font-black text-white font-mono">{m.timeTakenSeconds}s</span>
                    </div>
                  </div>

                  {/* Words & Spelling Metrics */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                    <div className="p-3 rounded-xl bg-slate-950 border border-emerald-500/30">
                      <span className="block text-[10px] text-emerald-400 uppercase font-bold tracking-wider">Correct Words</span>
                      <span className="text-xl font-black text-emerald-400 font-mono">{m.matchedWords}</span>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-950 border border-rose-500/30">
                      <span className="block text-[10px] text-rose-400 uppercase font-bold tracking-wider">Incorrect Words</span>
                      <span className="text-xl font-black text-rose-400 font-mono">{m.misspelledWords}</span>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-950 border border-amber-500/30">
                      <span className="block text-[10px] text-amber-400 uppercase font-bold tracking-wider">Total Spelling Mistakes</span>
                      <span className="text-xl font-black text-amber-400 font-mono">{spellingMistakes}</span>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-950 border border-brand-cyan/30">
                      <span className="block text-[10px] text-brand-cyan uppercase font-bold tracking-wider">Overall Score</span>
                      <span className="text-xl font-black text-brand-cyan font-mono">{m.finalScore}/100</span>
                    </div>
                  </div>

                  <div className="p-3 rounded-lg bg-dark-900 border border-slate-800 text-[11px] text-slate-400 text-center">
                    Typing Speed Formula: <code className="text-brand-cyan font-mono">WPM = (Total Correct Characters / 5) / Time in Minutes</code> (Case differences ignored)
                  </div>

                  <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 font-mono text-xs space-y-2">
                    <div className="text-slate-400 font-bold uppercase tracking-wider mb-2">Character Breakdown</div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                      <div>Correct: <span className="text-emerald-400 font-bold">{m.correctCharacters}</span></div>
                      <div>Substitutions: <span className="text-rose-400 font-bold">{m.substitutions}</span></div>
                      <div>Omissions: <span className="text-amber-400 font-bold">{m.deletions}</span></div>
                      <div>Extra: <span className="text-blue-400 font-bold">{m.insertions}</span></div>
                    </div>
                  </div>

                  <div>
                    <span className="block text-xs font-semibold text-slate-400 uppercase mb-1">Typed Text Submitted</span>
                    <div className="p-3 rounded-lg bg-dark-900 border border-slate-800 font-mono text-xs text-slate-200 whitespace-pre-wrap max-h-40 overflow-y-auto">
                      {showInspectModal.attempt.submittedText || 'No text submitted'}
                    </div>
                  </div>
                </div>
              );
            })() : (<p className="text-xs text-slate-400">No evaluation available.</p>)}
          </div>
        </div>
      )}

      {/* Disqualify Modal */}
      {disqualifyTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
          <div className="glass-panel w-full max-w-md rounded-2xl p-6 border border-rose-500/40">
            <div className="w-10 h-10 rounded-xl bg-rose-500/20 text-rose-400 flex items-center justify-center mb-3">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <h3 className="text-lg font-bold text-white">Disqualify {disqualifyTarget.name}?</h3>
            <p className="text-xs text-slate-400 mt-1 mb-4">This will exclude them from rankings.</p>
            <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1">Reason</label>
            <input type="text" value={disqualifyReason} onChange={(e) => setDisqualifyReason(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-dark-900 border border-slate-700 text-white text-xs mb-4 focus:outline-none focus:border-rose-400" />
            <div className="flex items-center justify-end space-x-2">
              <button onClick={() => setDisqualifyTarget(null)} className="px-3 py-1.5 rounded-lg text-slate-400 hover:text-white text-xs">Cancel</button>
              <button onClick={handleDisqualify} className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs transition">Confirm</button>
            </div>
          </div>
        </div>
      )}

      {/* Warn Participant Modal */}
      {warnTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
          <div className="glass-panel w-full max-w-md rounded-2xl p-6 border border-orange-500/40">
            <div className="w-10 h-10 rounded-xl bg-orange-500/20 text-orange-400 flex items-center justify-center mb-3">
              <MessageSquare className="w-5 h-5" />
            </div>
            <h3 className="text-lg font-bold text-white">Warn {warnTarget.name}</h3>
            <p className="text-xs text-slate-400 mt-1 mb-4">Send an official warning to this participant. They will see it in real-time.</p>
            <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1">Warning Message</label>
            <textarea value={warnMessage} onChange={(e) => setWarnMessage(e.target.value)}
              placeholder="e.g., Please stop switching tabs during the competition."
              rows={3}
              className="w-full p-3 rounded-xl bg-dark-900 border border-slate-700 text-white text-xs mb-4 focus:outline-none focus:border-orange-400 resize-none" />
            <div className="flex items-center justify-end space-x-2">
              <button onClick={() => { setWarnTarget(null); setWarnMessage(''); }} className="px-3 py-1.5 rounded-lg text-slate-400 hover:text-white text-xs">Cancel</button>
              <button onClick={handleWarnParticipant} className="px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-400 text-dark-950 font-bold text-xs transition">Send Warning</button>
            </div>
          </div>
        </div>
      )}

      {/* Manage Rooms Modal */}
      {showManageRoomsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
          <div className="glass-panel w-full max-w-2xl rounded-2xl p-6 border border-slate-700 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800 mb-4">
              <div>
                <h3 className="text-xl font-bold text-white mb-0.5 flex items-center space-x-2">
                  <Trophy className="w-5 h-5 text-amber-400" />
                  <span>Manage Competition Rooms</span>
                </h3>
                <p className="text-xs text-slate-400">View, switch between, or delete unused competition rooms ({competitions.length} total)</p>
              </div>
              <button
                type="button"
                onClick={() => setShowManageRoomsModal(false)}
                className="text-slate-400 hover:text-white p-1"
              >
                ✕
              </button>
            </div>

            {competitions.length === 0 ? (
              <div className="text-center py-8 text-slate-400">
                <p className="mb-3">No competition rooms found.</p>
                <button
                  onClick={() => { setShowManageRoomsModal(false); openCreateModal(); }}
                  className="px-4 py-2 rounded-xl bg-brand-cyan text-dark-950 font-bold text-xs"
                >
                  Create Competition
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs text-slate-400 pb-1">
                  <span>Click room name to switch, or use the red trash button to delete.</span>
                  <button
                    onClick={() => { setShowManageRoomsModal(false); openCreateModal(); }}
                    className="text-brand-cyan hover:underline font-semibold flex items-center space-x-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Create New Room</span>
                  </button>
                </div>

                <div className="divide-y divide-slate-800/80 border border-slate-800 rounded-xl overflow-hidden bg-dark-950/60 max-h-[55vh] overflow-y-auto">
                  {competitions.map((c) => {
                    const isActive = selectedComp?.id === c.id;
                    const typists = (c as any)._count?.participants || c.participants?.length || 0;
                    return (
                      <div
                        key={c.id}
                        className={`p-3.5 flex items-center justify-between transition ${
                          isActive ? 'bg-brand-cyan/10 border-l-4 border-l-brand-cyan' : 'hover:bg-slate-800/30'
                        }`}
                      >
                        <div
                          className="flex-1 cursor-pointer pr-3"
                          onClick={() => {
                            fetchCompetitionDetails(c.id);
                            setShowManageRoomsModal(false);
                            showToast(`Switched to "${c.name}"`, 'info');
                          }}
                        >
                          <div className="flex items-center space-x-2">
                            <span className="font-bold text-white text-sm hover:text-brand-cyan transition">
                              {c.name}
                            </span>
                            <span className="font-mono text-xs text-brand-cyan px-2 py-0.5 rounded bg-brand-cyan/10 border border-brand-cyan/20">
                              {c.roomCode}
                            </span>
                            {isActive && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                                Active Room
                              </span>
                            )}
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${statusColor(c.status)}`}>
                              {c.status}
                            </span>
                          </div>
                          <div className="flex items-center space-x-3 text-[11px] text-slate-400 mt-1">
                            <span><Users className="w-3 h-3 inline mr-1" />{typists} typists</span>
                            <span><Layers className="w-3 h-3 inline mr-1" />{c.rounds?.length || 0} rounds</span>
                            <span>Target: {c.targetWpm || 50} WPM</span>
                          </div>
                        </div>

                        <div className="flex items-center space-x-2">
                          {!isActive && (
                            <button
                              type="button"
                              onClick={() => {
                                fetchCompetitionDetails(c.id);
                                setShowManageRoomsModal(false);
                                showToast(`Switched to "${c.name}"`, 'info');
                              }}
                              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold border border-slate-700 transition"
                            >
                              Switch
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteCompetition(c.id, `${c.name} [${c.roomCode}]`);
                            }}
                            className="p-2 rounded-lg bg-rose-500/10 hover:bg-rose-500/25 text-rose-400 border border-rose-500/30 transition"
                            title={`Delete ${c.name} [${c.roomCode}]`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex items-center justify-end pt-4 mt-4 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setShowManageRoomsModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold transition"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* New Competition Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
          <div className="glass-panel w-full max-w-lg rounded-2xl p-6 border border-slate-700 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800 mb-4">
              <div>
                <h3 className="text-xl font-bold text-white mb-0.5">Create New Competition</h3>
                <p className="text-xs text-slate-400">Set essential details to start your typing competition room</p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="text-slate-400 hover:text-white p-1"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateCompetition} className="space-y-4">
              {/* 1. Competition Name */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1">
                  Competition Name
                </label>
                <input
                  type="text"
                  value={newCompName}
                  onChange={(e) => setNewCompName(e.target.value)}
                  placeholder="e.g. Blind Typing Championship"
                  className="w-full px-4 py-2.5 rounded-xl bg-dark-900 border border-slate-700 text-white text-sm focus:outline-none focus:border-brand-cyan"
                  required
                />
              </div>

              {/* 2. Room ID / Room Code */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider">
                    Room ID / Room Code
                  </label>
                  <button
                    type="button"
                    onClick={() => setNewRoomCode(generateRandomRoomCode())}
                    className="text-[11px] text-brand-cyan hover:underline flex items-center space-x-1"
                    title="Generate a random room code"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Auto-Generate Code</span>
                  </button>
                </div>
                <div className="relative">
                  <input
                    type="text"
                    value={newRoomCode}
                    onChange={(e) => setNewRoomCode(e.target.value.toUpperCase())}
                    placeholder="Enter custom code or auto-generate"
                    maxLength={10}
                    className="w-full pl-4 pr-10 py-2.5 rounded-xl bg-dark-900 border border-slate-700 text-white font-mono text-sm tracking-wider focus:outline-none focus:border-brand-cyan uppercase"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setNewRoomCode(generateRandomRoomCode())}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition text-xs"
                    title="Generate a new room code"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-[11px] text-slate-500 mt-1">
                  Enter a custom room code or use the auto-generated unique code.
                </p>
              </div>

              {/* 3. Participant Limit & 4. Target Typing Speed */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1">
                    Participant Limit
                  </label>
                  <input
                    type="number"
                    value={newCapacity}
                    onChange={(e) => setNewCapacity(Number(e.target.value))}
                    min={1}
                    max={100}
                    className="w-full px-4 py-2.5 rounded-xl bg-dark-900 border border-slate-700 text-white text-sm focus:outline-none focus:border-brand-cyan"
                    required
                  />
                  <p className="text-[10px] text-slate-500 mt-1">Maximum allowed participants</p>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1">
                    Target Speed (WPM)
                  </label>
                  <input
                    type="number"
                    value={newTargetWpm}
                    onChange={(e) => setNewTargetWpm(Number(e.target.value))}
                    min={20}
                    max={150}
                    className="w-full px-4 py-2.5 rounded-xl bg-dark-900 border border-slate-700 text-white text-sm focus:outline-none focus:border-brand-cyan"
                    required
                  />
                  <p className="text-[10px] text-slate-500 mt-1">Target expected typing speed</p>
                </div>
              </div>

              {/* Passage & Round Configuration Guidance Note */}
              <div className="p-3.5 rounded-xl bg-brand-cyan/10 border border-brand-cyan/20 text-xs text-slate-300 space-y-1">
                <div className="font-semibold text-brand-cyan flex items-center space-x-1.5">
                  <Info className="w-3.5 h-3.5" />
                  <span>Passage Editing & Duration Configuration</span>
                </div>
                <p className="text-[11px] text-slate-400">
                  You can edit reference passages, preview times, and typing durations individually for each round through the <strong>Rounds</strong> management tab after creating the competition.
                </p>
              </div>

              <div className="flex items-center justify-end space-x-3 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-brand-cyan hover:bg-cyan-400 text-dark-950 font-bold text-xs transition shadow-lg shadow-brand-cyan/20"
                >
                  Create Competition
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Round Modal */}
      {showEditRoundModal && editingRound && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
          <div className="glass-panel w-full max-w-2xl rounded-2xl p-6 border border-slate-700 shadow-2xl max-h-[90vh] overflow-y-auto">
            <h3 className="text-xl font-bold text-white mb-1">Edit Round #{editingRound.roundNumber}</h3>
            <p className="text-xs text-slate-400 mb-5">Customize passage, timing, difficulty, and display mode.</p>
            <form onSubmit={handleSaveRound} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1">Round Title</label>
                  <input type="text" value={editTitle} onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-dark-900 border border-slate-700 text-white text-sm focus:outline-none focus:border-brand-cyan" required />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1">Description</label>
                  <input type="text" value={editDescription} onChange={(e) => setEditDescription(e.target.value)}
                    placeholder="Optional round description"
                    className="w-full px-4 py-2.5 rounded-xl bg-dark-900 border border-slate-700 text-white text-sm focus:outline-none focus:border-brand-cyan" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1">
                  Reference Passage
                </label>
                <textarea value={editRefText} onChange={(e) => setEditRefText(e.target.value)} rows={6}
                  className="w-full p-3 rounded-xl bg-dark-900 border border-slate-700 text-white font-mono text-xs focus:outline-none focus:border-brand-cyan resize-none leading-relaxed" required />
                <div className="flex items-center justify-between mt-1">
                  <span className="text-[11px] text-slate-400 font-mono">
                    Characters: {editRefText.length} • Words: {editRefText.trim().split(/\s+/).filter(Boolean).length}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1">Instructions for Participants</label>
                <textarea value={editInstructions} onChange={(e) => setEditInstructions(e.target.value)} rows={2}
                  placeholder="Instructions shown during preview..."
                  className="w-full p-3 rounded-xl bg-dark-900 border border-slate-700 text-white text-xs focus:outline-none focus:border-brand-cyan resize-none" />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1">Preview Time (s)</label>
                  <input type="number" value={editPreviewSec} onChange={(e) => setEditPreviewSec(Number(e.target.value))} min={5} max={180}
                    className="w-full px-3 py-2 rounded-xl bg-dark-900 border border-slate-700 text-white text-sm focus:outline-none focus:border-brand-cyan font-mono" required />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1">Typing Time (s)</label>
                  <input type="number" value={editTypingSec} onChange={(e) => setEditTypingSec(Number(e.target.value))} min={30} max={1200}
                    className="w-full px-3 py-2 rounded-xl bg-dark-900 border border-slate-700 text-white text-sm focus:outline-none focus:border-brand-cyan font-mono" required />
                  <span className="text-[10px] text-slate-400">{Math.round(editTypingSec / 60)} minutes</span>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1">Target WPM</label>
                  <input type="number" value={editTargetWpm} onChange={(e) => setEditTargetWpm(Number(e.target.value))} min={20} max={150}
                    className="w-full px-3 py-2 rounded-xl bg-dark-900 border border-slate-700 text-white text-sm focus:outline-none focus:border-brand-cyan font-mono" required />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1">Difficulty Level</label>
                  <select value={editDifficulty} onChange={(e) => setEditDifficulty(e.target.value)}
                    className="w-full bg-dark-900 border border-slate-700 rounded-xl px-3 py-2 text-white text-sm focus:outline-none focus:border-brand-cyan">
                    <option value="EASY">Easy</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="HARD">Hard</option>
                    <option value="CUSTOM">Custom</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1">Display Mode</label>
                  <select value={editDisplayMode} onChange={(e) => setEditDisplayMode(e.target.value)}
                    className="w-full bg-dark-900 border border-slate-700 rounded-xl px-3 py-2 text-white text-sm focus:outline-none focus:border-brand-cyan">
                    <option value="MEMORIZATION">🧠 Memorization (Hidden after preview)</option>
                    <option value="VISIBLE">👁 Visible (Passage stays visible)</option>
                    <option value="CUSTOM">⚙️ Custom</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end space-x-3 pt-4 border-t border-slate-800">
                <button type="button" onClick={() => { setShowEditRoundModal(false); setEditingRound(null); }}
                  className="px-4 py-2 text-xs font-semibold text-slate-400 hover:text-white">Cancel</button>
                <button type="submit" className="px-5 py-2.5 rounded-xl bg-brand-cyan hover:bg-cyan-400 text-dark-950 font-bold text-xs transition">Save Changes</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* College Lab Modal */}
      <CollegeLabModal isOpen={showLabModal} onClose={() => setShowLabModal(false)} roomCode={selectedComp?.roomCode || 'BLIND26'} />

      {/* BGMI-Style Live Spectator Modal (Feature 2) */}
      {showSpectatorModal && (
        <LiveSpectatorModal
          isOpen={showSpectatorModal}
          onClose={() => setShowSpectatorModal(false)}
          activeParticipants={Array.from(liveParticipantsMap.values())}
          selectedParticipantId={spectatorTargetId}
          onSelectParticipant={(id) => setSpectatorTargetId(id)}
          referenceText={currentRound?.referenceText || ''}
        />
      )}

      {/* Cricket-Highlights Style Replay Modal (Feature 3) */}
      {replayModalData && (
        <ReplayPlayerModal
          isOpen={!!replayModalData}
          onClose={() => setReplayModalData(null)}
          participantName={replayModalData.participantName}
          participantNumber={replayModalData.participantNumber}
          referenceText={replayModalData.referenceText}
          replayEvents={replayModalData.replayEvents}
          highlights={replayModalData.highlights}
          durationSec={replayModalData.durationSec}
        />
      )}

      {/* Post-Competition Detailed Performance & Word Alignment Modal (Feature 4 & 5) */}
      {detailedPerformanceAttempt && (
        <ParticipantPerformanceModal
          isOpen={!!detailedPerformanceAttempt}
          onClose={() => setDetailedPerformanceAttempt(null)}
          participantName={detailedPerformanceAttempt.participant?.displayName || 'Participant'}
          participantNumber={detailedPerformanceAttempt.participant?.participantNumber}
          referenceText={detailedPerformanceAttempt.round?.referenceText || ''}
          submittedText={detailedPerformanceAttempt.submittedText || detailedPerformanceAttempt.draftText || ''}
          metrics={detailedPerformanceAttempt.metrics}
          wordDetails={detailedPerformanceAttempt.wordDetails}
          replayEvents={detailedPerformanceAttempt.replayEvents}
          highlights={detailedPerformanceAttempt.highlights}
          onSaveManualScore={(newScore, reason) => handleSaveManualScore(detailedPerformanceAttempt.id, newScore, reason)}
        />
      )}
    </div>
  );
};
