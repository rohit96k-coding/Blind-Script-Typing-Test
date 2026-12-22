import React, { useState } from 'react';
import {
  X,
  Eye,
  Activity,
  Zap,
  Clock,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  User,
  Hash,
  Sparkles
} from 'lucide-react';

export interface LiveParticipantData {
  participantId: string;
  displayName: string;
  participantNumber?: string;
  currentRound?: number;
  text: string;
  wpm: number;
  accuracy: number;
  wordsCount: number;
  correctWords: number;
  incorrectWords: number;
  backspaceCount: number;
  deletedWords: number;
  progressPct: number;
  remainingSeconds?: number;
  status: 'Typing' | 'Paused' | 'Completed' | 'Disconnected';
  lastUpdated: number;
}

interface LiveSpectatorModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeParticipants: LiveParticipantData[];
  selectedParticipantId?: string;
  onSelectParticipant?: (id: string) => void;
  referenceText?: string;
}

export const LiveSpectatorModal: React.FC<LiveSpectatorModalProps> = ({
  isOpen,
  onClose,
  activeParticipants,
  selectedParticipantId,
  onSelectParticipant,
  referenceText = '',
}) => {
  const [isFullscreen, setIsFullscreen] = useState(false);

  if (!isOpen) return null;

  // Find selected participant or default to first
  const currentParticipant =
    activeParticipants.find((p) => p.participantId === selectedParticipantId) ||
    activeParticipants[0] ||
    null;

  const currentIndex = activeParticipants.findIndex(
    (p) => p.participantId === currentParticipant?.participantId
  );

  const handlePrev = () => {
    if (activeParticipants.length <= 1) return;
    const prevIndex = (currentIndex - 1 + activeParticipants.length) % activeParticipants.length;
    onSelectParticipant?.(activeParticipants[prevIndex].participantId);
  };

  const handleNext = () => {
    if (activeParticipants.length <= 1) return;
    const nextIndex = (currentIndex + 1) % activeParticipants.length;
    onSelectParticipant?.(activeParticipants[nextIndex].participantId);
  };

  const formatSeconds = (sec?: number) => {
    if (sec === undefined || sec === null) return '--:--';
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  return (
    <div className={`fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-dark-950/90 backdrop-blur-md animate-fade-in ${
      isFullscreen ? 'p-0' : ''
    }`}>
      <div className={`glass-panel w-full ${
        isFullscreen ? 'h-screen rounded-none' : 'max-w-5xl max-h-[92vh] rounded-3xl'
      } flex flex-col border border-brand-cyan/30 shadow-2xl overflow-hidden bg-dark-900/95`}>
        {/* Top Header Bar: BGMI-Style Spectator HUD */}
        <div className="px-4 py-3 sm:px-6 sm:py-4 bg-dark-950/80 border-b border-slate-800 flex items-center justify-between gap-4">
          <div className="flex items-center space-x-3">
            <div className="flex items-center space-x-2 px-3 py-1 rounded-full bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs font-bold uppercase tracking-wider animate-pulse">
              <span className="w-2 h-2 rounded-full bg-rose-500"></span>
              <span>LIVE SPECTATOR</span>
            </div>
            <div className="hidden sm:block text-slate-400 text-xs font-mono">
              Blind Typing Arena • Spectating Feed
            </div>
          </div>

          {/* Participant switcher */}
          <div className="flex items-center space-x-2">
            <button
              onClick={handlePrev}
              disabled={activeParticipants.length <= 1}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 disabled:opacity-30 transition"
              title="Previous Participant"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <select
              value={currentParticipant?.participantId || ''}
              onChange={(e) => onSelectParticipant?.(e.target.value)}
              className="bg-dark-900 border border-slate-700 text-white font-semibold text-xs rounded-xl px-3 py-1.5 focus:outline-none focus:border-brand-cyan max-w-[180px] sm:max-w-[260px] truncate"
            >
              {activeParticipants.map((p) => (
                <option key={p.participantId} value={p.participantId}>
                  {p.displayName} {p.participantNumber ? `(${p.participantNumber})` : ''} - {p.wpm} WPM
                </option>
              ))}
            </select>

            <button
              onClick={handleNext}
              disabled={activeParticipants.length <= 1}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 disabled:opacity-30 transition"
              title="Next Participant"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            <button
              onClick={() => setIsFullscreen(!isFullscreen)}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition ml-2"
              title="Toggle Fullscreen"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>

            <button
              onClick={onClose}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 transition ml-1"
              title="Close Spectator"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Content Body */}
        {currentParticipant ? (
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 sm:space-y-6">
            {/* Participant Info & Live Metrics HUD */}
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
              {/* Participant Pill */}
              <div className="col-span-2 sm:col-span-2 p-3.5 rounded-2xl bg-dark-950/70 border border-slate-800 flex items-center space-x-3.5">
                <div className="w-12 h-12 rounded-2xl bg-brand-cyan/15 text-brand-cyan flex items-center justify-center font-bold text-lg border border-brand-cyan/20">
                  <User className="w-6 h-6" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-white font-bold text-base truncate">
                    {currentParticipant.displayName}
                  </h3>
                  <div className="flex items-center space-x-2 text-xs text-slate-400 font-mono mt-0.5">
                    <span className="text-brand-cyan font-bold">{currentParticipant.participantNumber || 'No ID'}</span>
                    <span>•</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      currentParticipant.status === 'Typing'
                        ? 'bg-emerald-500/20 text-emerald-400'
                        : currentParticipant.status === 'Completed'
                        ? 'bg-brand-cyan/20 text-brand-cyan'
                        : 'bg-amber-500/20 text-amber-400'
                    }`}>
                      {currentParticipant.status}
                    </span>
                  </div>
                </div>
              </div>

              {/* Live WPM Speedometer */}
              <div className="p-3.5 rounded-2xl bg-dark-950/70 border border-slate-800 flex flex-col justify-between">
                <div className="text-[10px] uppercase font-bold text-slate-400 flex items-center justify-between">
                  <span>Current Speed</span>
                  <Zap className="w-3.5 h-3.5 text-brand-cyan" />
                </div>
                <div className="flex items-baseline space-x-1 mt-1">
                  <span className="font-mono text-3xl font-black text-brand-cyan">
                    {currentParticipant.wpm}
                  </span>
                  <span className="text-xs text-slate-500 font-bold">WPM</span>
                </div>
                <div className="text-[10px] text-slate-400 font-mono">
                  {currentParticipant.wordsCount} words typed
                </div>
              </div>

              {/* Live Accuracy */}
              <div className="p-3.5 rounded-2xl bg-dark-950/70 border border-slate-800 flex flex-col justify-between">
                <div className="text-[10px] uppercase font-bold text-slate-400 flex items-center justify-between">
                  <span>Accuracy</span>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                </div>
                <div className="flex items-baseline space-x-1 mt-1">
                  <span className="font-mono text-3xl font-black text-emerald-400">
                    {currentParticipant.accuracy}%
                  </span>
                </div>
                <div className="text-[10px] text-slate-400 font-mono">
                  {currentParticipant.correctWords} correct • {currentParticipant.incorrectWords} mistakes
                </div>
              </div>

              {/* Backspaces & Corrections */}
              <div className="p-3.5 rounded-2xl bg-dark-950/70 border border-slate-800 flex flex-col justify-between">
                <div className="text-[10px] uppercase font-bold text-slate-400 flex items-center justify-between">
                  <span>Backspaces</span>
                  <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
                </div>
                <div className="flex items-baseline space-x-1 mt-1">
                  <span className="font-mono text-3xl font-black text-amber-400">
                    {currentParticipant.backspaceCount}
                  </span>
                  <span className="text-xs text-slate-500 font-bold">hits</span>
                </div>
                <div className="text-[10px] text-slate-400 font-mono">
                  {currentParticipant.deletedWords} words deleted
                </div>
              </div>

              {/* Live Timer */}
              <div className="p-3.5 rounded-2xl bg-dark-950/70 border border-slate-800 flex flex-col justify-between">
                <div className="text-[10px] uppercase font-bold text-slate-400 flex items-center justify-between">
                  <span>Time Left</span>
                  <Clock className="w-3.5 h-3.5 text-rose-400" />
                </div>
                <div className="flex items-baseline space-x-1 mt-1">
                  <span className="font-mono text-3xl font-black text-rose-400">
                    {formatSeconds(currentParticipant.remainingSeconds)}
                  </span>
                </div>
                <div className="text-[10px] text-slate-400 font-mono">
                  Live sync
                </div>
              </div>
            </div>

            {/* Live Typing Progress Bar */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-mono text-slate-400">
                <span className="flex items-center space-x-1">
                  <Activity className="w-3.5 h-3.5 text-brand-cyan" />
                  <span>Passage Completion Progress</span>
                </span>
                <span className="text-brand-cyan font-bold">{currentParticipant.progressPct}%</span>
              </div>
              <div className="w-full bg-dark-950 h-2.5 rounded-full overflow-hidden border border-slate-800">
                <div
                  className="h-full bg-gradient-to-r from-brand-cyan via-teal-400 to-emerald-400 transition-all duration-300"
                  style={{ width: `${Math.min(100, Math.max(0, currentParticipant.progressPct))}%` }}
                />
              </div>
            </div>

            {/* Live Typing Screen (The actual typed text stream) */}
            <div className="glass-panel rounded-2xl p-4 sm:p-6 border border-brand-cyan/20 bg-dark-950/80 shadow-inner relative flex flex-col min-h-[260px]">
              <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-800/80 text-xs">
                <div className="text-slate-300 font-bold uppercase tracking-wider flex items-center space-x-2">
                  <Eye className="w-4 h-4 text-brand-cyan" />
                  <span>Participant's Live Typing Stream</span>
                </div>
                <div className="text-slate-500 text-xs font-mono">
                  {currentParticipant.text.length} characters
                </div>
              </div>

              <div className="flex-1 font-mono text-base sm:text-lg text-slate-100 whitespace-pre-wrap leading-relaxed tracking-wide select-none min-h-[160px]">
                {currentParticipant.text ? (
                  <>
                    <span>{currentParticipant.text}</span>
                    <span className="inline-block w-2 h-5 bg-brand-cyan ml-0.5 animate-pulse rounded-sm align-middle shadow-lg shadow-brand-cyan"></span>
                  </>
                ) : (
                  <span className="text-slate-600 italic">
                    Waiting for participant to begin typing...
                  </span>
                )}
              </div>
            </div>

            {/* Reference Passage Preview (Optional Collapsible for Host) */}
            {referenceText && (
              <details className="p-3.5 rounded-xl bg-dark-950/50 border border-slate-800/80 text-xs">
                <summary className="text-slate-400 font-semibold cursor-pointer hover:text-white transition">
                  Official Reference Passage for this Round
                </summary>
                <div className="mt-2.5 font-mono text-slate-300 text-xs leading-relaxed whitespace-pre-wrap pl-2 border-l-2 border-brand-cyan/40">
                  {referenceText}
                </div>
              </details>
            )}
          </div>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-12 text-center text-slate-400">
            <Eye className="w-12 h-12 text-slate-600 mb-3 animate-pulse" />
            <h4 className="text-white font-bold text-lg">No Live Participants Streaming</h4>
            <p className="text-xs text-slate-500 mt-1 max-w-sm">
              Live spectator feed will appear here as soon as participants start typing in the active round.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
