import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Play,
  Pause,
  RotateCcw,
  FastForward,
  SkipBack,
  SkipForward,
  Sparkles,
  Zap,
  AlertTriangle,
  Clock,
  CheckCircle2,
  Maximize2,
  Minimize2,
  Flame,
  PauseCircle
} from 'lucide-react';
import { TypingReplayEvent, TypingHighlight } from '../types/index.js';

interface ReplayPlayerModalProps {
  isOpen: boolean;
  onClose: () => void;
  participantName: string;
  participantNumber?: string;
  referenceText?: string;
  replayEvents: TypingReplayEvent[];
  highlights?: TypingHighlight[];
  durationSec?: number;
}

export const ReplayPlayerModal: React.FC<ReplayPlayerModalProps> = ({
  isOpen,
  onClose,
  participantName,
  participantNumber,
  referenceText = '',
  replayEvents = [],
  highlights = [],
  durationSec = 60,
}) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [currentEventIndex, setCurrentEventIndex] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const animationFrameRef = useRef<number | null>(null);
  const lastTickTimeRef = useRef<number | null>(null);

  // If no events provided, generate dummy fallback so user still gets a demonstration
  const events = replayEvents.length > 0 ? replayEvents : [
    { t: 0, type: 'type', textSnapshot: '', wpm: 0, accuracy: 100, backspaces: 0 } as TypingReplayEvent,
  ];

  const totalTimeMs = events[events.length - 1]?.t || (durationSec * 1000);
  const currentEvent = events[Math.min(currentEventIndex, events.length - 1)] || events[0];
  const currentTimeMs = currentEvent?.t || 0;

  // Auto-play loop using requestAnimationFrame
  useEffect(() => {
    if (!isPlaying) {
      if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
      lastTickTimeRef.current = null;
      return;
    }

    const loop = (timestamp: number) => {
      if (!lastTickTimeRef.current) lastTickTimeRef.current = timestamp;
      const delta = (timestamp - lastTickTimeRef.current) * playbackSpeed;
      lastTickTimeRef.current = timestamp;

      setCurrentEventIndex((prev) => {
        if (prev >= events.length - 1) {
          setIsPlaying(false);
          return prev;
        }

        const nextTargetTime = (events[prev]?.t || 0) + delta;
        // Find closest event matching nextTargetTime
        let nextIndex = prev;
        while (nextIndex < events.length - 1 && events[nextIndex + 1].t <= nextTargetTime) {
          nextIndex++;
        }
        if (nextIndex === prev && prev < events.length - 1) {
          // ensure progress even if delta is smaller than event gap
          nextIndex = prev + 1;
        }
        return nextIndex;
      });

      animationFrameRef.current = requestAnimationFrame(loop);
    };

    animationFrameRef.current = requestAnimationFrame(loop);

    return () => {
      if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
    };
  }, [isPlaying, playbackSpeed, events]);

  if (!isOpen) return null;

  const handlePlayPause = () => {
    if (currentEventIndex >= events.length - 1) {
      setCurrentEventIndex(0);
    }
    setIsPlaying(!isPlaying);
  };

  const handleRestart = () => {
    setIsPlaying(false);
    setCurrentEventIndex(0);
  };

  const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setIsPlaying(false);
    const targetTimeMs = Number(e.target.value);
    // Find closest event
    let closestIndex = 0;
    let minDiff = Infinity;
    for (let i = 0; i < events.length; i++) {
      const diff = Math.abs(events[i].t - targetTimeMs);
      if (diff < minDiff) {
        minDiff = diff;
        closestIndex = i;
      }
    }
    setCurrentEventIndex(closestIndex);
  };

  const handlePrevEvent = () => {
    setIsPlaying(false);
    setCurrentEventIndex((prev) => Math.max(0, prev - 1));
  };

  const handleNextEvent = () => {
    setIsPlaying(false);
    setCurrentEventIndex((prev) => Math.min(events.length - 1, prev + 1));
  };

  const handleJumpToHighlight = (timestampMs: number) => {
    setIsPlaying(false);
    let closestIndex = 0;
    let minDiff = Infinity;
    for (let i = 0; i < events.length; i++) {
      const diff = Math.abs(events[i].t - timestampMs);
      if (diff < minDiff) {
        minDiff = diff;
        closestIndex = i;
      }
    }
    setCurrentEventIndex(closestIndex);
  };

  const handleJumpToFirstMistake = () => {
    const mistakeHl = highlights.find((h) => h.type === 'FIRST_MISTAKE');
    if (mistakeHl) {
      handleJumpToHighlight(mistakeHl.timestampMs);
    } else {
      // Find event where accuracy dropped below 100%
      const mistakeIdx = events.findIndex((e) => (e.accuracy || 100) < 100);
      if (mistakeIdx !== -1) {
        setIsPlaying(false);
        setCurrentEventIndex(mistakeIdx);
      }
    }
  };

  const formatMs = (ms: number) => {
    const totalSec = Math.floor(ms / 1000);
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  return (
    <div className={`fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-dark-950/90 backdrop-blur-md animate-fade-in ${
      isFullscreen ? 'p-0' : ''
    }`}>
      <div className={`glass-panel w-full ${
        isFullscreen ? 'h-screen rounded-none' : 'max-w-5xl max-h-[94vh] rounded-3xl'
      } flex flex-col border border-brand-cyan/40 shadow-2xl overflow-hidden bg-dark-900/95`}>
        {/* Replay Header */}
        <div className="px-4 py-3 sm:px-6 sm:py-4 bg-dark-950/80 border-b border-slate-800 flex items-center justify-between gap-4">
          <div className="flex items-center space-x-3">
            <div className="flex items-center space-x-2 px-3 py-1 rounded-full bg-brand-cyan/15 border border-brand-cyan/30 text-brand-cyan text-xs font-bold uppercase tracking-wider">
              <Sparkles className="w-3.5 h-3.5" />
              <span>TYPING REPLAY & MATCH HIGHLIGHTS</span>
            </div>
            <div className="text-white font-bold text-sm truncate">
              {participantName} {participantNumber ? `(${participantNumber})` : ''}
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={() => setIsFullscreen(!isFullscreen)}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition"
              title="Toggle Fullscreen"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 transition"
              title="Close Replay"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Highlights Bar (Cricket style moment jump pills) */}
        {highlights && highlights.length > 0 && (
          <div className="px-4 py-2.5 bg-dark-950/60 border-b border-slate-800/80 flex items-center space-x-2 overflow-x-auto scrollbar-none">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 shrink-0 mr-1 flex items-center space-x-1">
              <span>Key Moments:</span>
            </span>
            {highlights.map((hl) => (
              <button
                key={hl.id}
                onClick={() => handleJumpToHighlight(hl.timestampMs)}
                className={`px-3 py-1 rounded-xl text-xs font-semibold whitespace-nowrap transition flex items-center space-x-1.5 border shrink-0 ${
                  hl.type === 'FASTEST_WPM'
                    ? 'bg-amber-500/10 border-amber-500/30 text-amber-400 hover:bg-amber-500/20'
                    : hl.type === 'FIRST_MISTAKE'
                    ? 'bg-rose-500/10 border-rose-500/30 text-rose-400 hover:bg-rose-500/20'
                    : hl.type === 'HIGH_BACKSPACE'
                    ? 'bg-purple-500/10 border-purple-500/30 text-purple-400 hover:bg-purple-500/20'
                    : hl.type === 'LONG_PAUSE'
                    ? 'bg-blue-500/10 border-blue-500/30 text-blue-400 hover:bg-blue-500/20'
                    : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/20'
                }`}
                title={hl.description}
              >
                {hl.type === 'FASTEST_WPM' && <Flame className="w-3 h-3 text-amber-400" />}
                {hl.type === 'FIRST_MISTAKE' && <AlertTriangle className="w-3 h-3 text-rose-400" />}
                {hl.type === 'HIGH_BACKSPACE' && <RotateCcw className="w-3 h-3 text-purple-400" />}
                {hl.type === 'LONG_PAUSE' && <PauseCircle className="w-3 h-3 text-blue-400" />}
                <span>{hl.title}</span>
                <span className="text-[10px] opacity-70 font-mono">({formatMs(hl.timestampMs)})</span>
              </button>
            ))}
          </div>
        )}

        {/* Replay Screen: Canvas displaying character by character text playback */}
        <div className="flex-1 p-4 sm:p-6 overflow-y-auto space-y-4 flex flex-col">
          {/* Real-time Telemetry HUD at current replay moment */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-xl bg-dark-950/70 border border-slate-800 flex items-center justify-between">
              <div>
                <div className="text-[10px] uppercase font-bold text-slate-400">Replay Speed</div>
                <div className="font-mono text-2xl font-black text-brand-cyan">
                  {currentEvent?.wpm ?? 0} <span className="text-xs text-slate-500">WPM</span>
                </div>
              </div>
              <Zap className="w-5 h-5 text-brand-cyan/60" />
            </div>

            <div className="p-3 rounded-xl bg-dark-950/70 border border-slate-800 flex items-center justify-between">
              <div>
                <div className="text-[10px] uppercase font-bold text-slate-400">Accuracy at Moment</div>
                <div className="font-mono text-2xl font-black text-emerald-400">
                  {currentEvent?.accuracy ?? 100}%
                </div>
              </div>
              <CheckCircle2 className="w-5 h-5 text-emerald-400/60" />
            </div>

            <div className="p-3 rounded-xl bg-dark-950/70 border border-slate-800 flex items-center justify-between">
              <div>
                <div className="text-[10px] uppercase font-bold text-slate-400">Backspace Hits</div>
                <div className="font-mono text-2xl font-black text-amber-400">
                  {currentEvent?.backspaces ?? 0}
                </div>
              </div>
              <RotateCcw className="w-5 h-5 text-amber-400/60" />
            </div>

            <div className="p-3 rounded-xl bg-dark-950/70 border border-slate-800 flex items-center justify-between">
              <div>
                <div className="text-[10px] uppercase font-bold text-slate-400">Time Stamp</div>
                <div className="font-mono text-2xl font-black text-white">
                  {formatMs(currentTimeMs)} <span className="text-xs text-slate-500 font-normal">/ {formatMs(totalTimeMs)}</span>
                </div>
              </div>
              <Clock className="w-5 h-5 text-slate-400" />
            </div>
          </div>

          {/* Reconstructed Typing Box */}
          <div className="flex-1 glass-panel p-5 rounded-2xl border border-brand-cyan/20 bg-dark-950/90 shadow-inner flex flex-col min-h-[220px]">
            <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-slate-800 text-xs text-slate-400">
              <span className="font-semibold uppercase tracking-wider text-slate-300">
                Visual Typing Replay Reconstruction
              </span>
              <span className="font-mono text-[11px] text-slate-500">
                Event {currentEventIndex + 1} of {events.length}
              </span>
            </div>

            <div className="flex-1 font-mono text-base sm:text-lg text-slate-100 whitespace-pre-wrap leading-relaxed tracking-wide select-none">
              <span>{currentEvent?.textSnapshot || ''}</span>
              <span className="inline-block w-2.5 h-5 bg-brand-cyan ml-0.5 animate-pulse rounded-sm align-middle shadow-lg shadow-brand-cyan"></span>
            </div>
          </div>

          {/* Reference Passage Reference (for comparison) */}
          {referenceText && (
            <div className="p-3 rounded-xl bg-dark-950/50 border border-slate-800 text-xs">
              <span className="text-slate-400 font-bold block mb-1">Target Reference Passage:</span>
              <p className="font-mono text-slate-300 leading-relaxed">{referenceText}</p>
            </div>
          )}
        </div>

        {/* Video Player Controller Footer */}
        <div className="px-4 py-3 sm:px-6 sm:py-4 bg-dark-950 border-t border-slate-800 space-y-3">
          {/* Timeline Slider with Tooltip */}
          <div className="flex items-center space-x-3">
            <span className="text-xs font-mono text-brand-cyan font-bold w-12 text-right">
              {formatMs(currentTimeMs)}
            </span>
            <input
              type="range"
              min={0}
              max={totalTimeMs}
              value={currentTimeMs}
              onChange={handleSliderChange}
              className="flex-1 accent-brand-cyan cursor-pointer h-2 bg-slate-800 rounded-lg appearance-none"
            />
            <span className="text-xs font-mono text-slate-500 w-12">
              {formatMs(totalTimeMs)}
            </span>
          </div>

          {/* Playback Controls & Speed Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center space-x-2">
              <button
                onClick={handleRestart}
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition"
                title="Replay from Beginning"
              >
                <RotateCcw className="w-4 h-4" />
              </button>

              <button
                onClick={handlePrevEvent}
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition"
                title="Previous Event"
              >
                <SkipBack className="w-4 h-4" />
              </button>

              <button
                onClick={handlePlayPause}
                className="px-5 py-2 rounded-xl bg-brand-cyan hover:bg-cyan-400 text-dark-950 font-bold text-xs flex items-center space-x-2 transition shadow-lg shadow-brand-cyan/20"
              >
                {isPlaying ? <Pause className="w-4 h-4 fill-dark-950" /> : <Play className="w-4 h-4 fill-dark-950" />}
                <span>{isPlaying ? 'Pause' : 'Play Replay'}</span>
              </button>

              <button
                onClick={handleNextEvent}
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition"
                title="Next Event"
              >
                <SkipForward className="w-4 h-4" />
              </button>

              {/* Jump to Mistake button */}
              <button
                onClick={handleJumpToFirstMistake}
                className="px-3 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30 text-xs font-semibold flex items-center space-x-1.5 transition ml-2"
                title="Jump directly to first spelling mistake"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Jump to Mistake</span>
              </button>
            </div>

            {/* Playback Speed Select (0.5x, 1x, 2x, 4x) */}
            <div className="flex items-center space-x-1 bg-dark-900 p-1 rounded-xl border border-slate-800">
              {[0.5, 1, 2, 4].map((speed) => (
                <button
                  key={speed}
                  onClick={() => setPlaybackSpeed(speed)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                    playbackSpeed === speed
                      ? 'bg-brand-cyan text-dark-950 shadow-md shadow-brand-cyan/20'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {speed}x
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
