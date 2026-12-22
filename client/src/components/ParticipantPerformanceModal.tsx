import React, { useState } from 'react';
import {
  X,
  CheckCircle2,
  AlertTriangle,
  Zap,
  Clock,
  RotateCcw,
  Sparkles,
  Play,
  Award,
  Edit3,
  FileText,
  Save,
  ShieldCheck,
  Brain
} from 'lucide-react';
import { AttemptMetrics } from '../types/index.js';
import { ReplayPlayerModal } from './ReplayPlayerModal.js';

export interface WordDetail {
  ref: string | null;
  typed: string | null;
  status: 'CORRECT' | 'MISSPELLED' | 'MISSING' | 'EXTRA';
}

interface ParticipantPerformanceModalProps {
  isOpen: boolean;
  onClose: () => void;
  participantName: string;
  participantNumber?: string;
  referenceText: string;
  submittedText: string;
  metrics: AttemptMetrics;
  wordDetails?: WordDetail[];
  replayEvents?: any[];
  highlights?: any[];
  onSaveManualScore?: (newScore: number, reason: string) => Promise<void>;
}

export const ParticipantPerformanceModal: React.FC<ParticipantPerformanceModalProps> = ({
  isOpen,
  onClose,
  participantName,
  participantNumber,
  referenceText,
  submittedText,
  metrics,
  wordDetails = [],
  replayEvents = [],
  highlights = [],
  onSaveManualScore,
}) => {
  const [showReplay, setShowReplay] = useState(false);
  const [isEditingScore, setIsEditingScore] = useState(false);
  const [manualScoreVal, setManualScoreVal] = useState<string>(
    metrics.manualScore !== undefined && metrics.manualScore !== null
      ? String(metrics.manualScore)
      : String(metrics.finalScore)
  );
  const [manualReason, setManualReason] = useState<string>(metrics.manualScoreReason || '');
  const [isSaving, setIsSaving] = useState(false);

  if (!isOpen) return null;

  const handleManualSave = async () => {
    const num = parseFloat(manualScoreVal);
    if (isNaN(num) || num < 0 || num > 100) {
      alert('Please enter a valid score between 0 and 100');
      return;
    }
    try {
      setIsSaving(true);
      await onSaveManualScore?.(num, manualReason);
      setIsEditingScore(false);
    } catch (err: any) {
      alert(err.message || 'Failed to save score');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-dark-950/90 backdrop-blur-md animate-fade-in">
        <div className="glass-panel w-full max-w-4xl max-h-[92vh] rounded-3xl flex flex-col border border-brand-cyan/30 shadow-2xl overflow-hidden bg-dark-900/95">
          {/* Header */}
          <div className="px-5 py-4 bg-dark-950/80 border-b border-slate-800 flex items-center justify-between gap-4">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-2xl bg-brand-cyan/15 text-brand-cyan flex items-center justify-center font-bold">
                <FileText className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-white font-bold text-base flex items-center space-x-2">
                  <span>{participantName}</span>
                  {participantNumber && (
                    <span className="text-xs px-2 py-0.5 rounded-full bg-slate-800 text-brand-cyan font-mono font-bold">
                      {participantNumber}
                    </span>
                  )}
                </h3>
                <p className="text-xs text-slate-400">Post-Competition Detailed Result & Accuracy Analysis</p>
              </div>
            </div>

            <div className="flex items-center space-x-2">
              <button
                onClick={() => setShowReplay(true)}
                className="px-3 py-1.5 rounded-xl bg-brand-cyan hover:bg-cyan-400 text-dark-950 text-xs font-bold flex items-center space-x-1.5 transition shadow-lg shadow-brand-cyan/20"
              >
                <Play className="w-3.5 h-3.5 fill-dark-950" />
                <span>Watch Typing Replay</span>
              </button>

              <button
                onClick={onClose}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
            {/* Primary KPI Score Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-2xl bg-dark-950/70 border border-slate-800">
                <div className="text-[10px] uppercase font-bold text-slate-400 flex items-center justify-between">
                  <span>Final Score</span>
                  <Award className="w-4 h-4 text-brand-cyan" />
                </div>
                <div className="font-mono text-3xl font-black text-brand-cyan mt-1">
                  {metrics.finalScore}
                </div>
                <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                  Method: {metrics.evaluationMethod || 'STANDARD'}
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-dark-950/70 border border-slate-800">
                <div className="text-[10px] uppercase font-bold text-slate-400 flex items-center justify-between">
                  <span>Net Typing Speed</span>
                  <Zap className="w-4 h-4 text-emerald-400" />
                </div>
                <div className="font-mono text-3xl font-black text-emerald-400 mt-1">
                  {metrics.netWpm} <span className="text-xs text-slate-500">WPM</span>
                </div>
                <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                  Gross: {metrics.grossWpm} WPM
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-dark-950/70 border border-slate-800">
                <div className="text-[10px] uppercase font-bold text-slate-400 flex items-center justify-between">
                  <span>Spelling Accuracy</span>
                  <CheckCircle2 className="w-4 h-4 text-teal-400" />
                </div>
                <div className="font-mono text-3xl font-black text-teal-400 mt-1">
                  {metrics.accuracy}%
                </div>
                <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                  {metrics.matchedWords} of {metrics.totalWords} words
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-dark-950/70 border border-slate-800">
                <div className="text-[10px] uppercase font-bold text-slate-400 flex items-center justify-between">
                  <span>Spelling Mistakes</span>
                  <AlertTriangle className="w-4 h-4 text-rose-400" />
                </div>
                <div className="font-mono text-3xl font-black text-rose-400 mt-1">
                  {metrics.spellingMistakes ?? 0}
                </div>
                <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                  {metrics.misspelledWords} misspelled • {metrics.missingWords} missing
                </div>
              </div>
            </div>

            {/* AI Cadence & Rhythm Analysis Banner */}
            {metrics.aiAnalysis && (
              <div className="p-4 rounded-2xl bg-gradient-to-r from-purple-500/10 via-indigo-500/10 to-brand-cyan/10 border border-purple-500/30">
                <div className="flex items-center space-x-2 text-xs font-bold text-purple-300 uppercase tracking-wider mb-1.5">
                  <Brain className="w-4 h-4 text-purple-400" />
                  <span>AI Rhythm & Typing Cadence Evaluation</span>
                  {metrics.aiScore !== undefined && metrics.aiScore !== null && (
                    <span className="px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-200 font-mono text-[11px] ml-auto">
                      AI Score: {metrics.aiScore} / 100
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-300 leading-relaxed font-mono">
                  {metrics.aiAnalysis}
                </p>
              </div>
            )}

            {/* Word-by-Word Visual Analysis (Green for Correct, Red for Incorrect) */}
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-slate-300 uppercase tracking-wider flex items-center space-x-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>Word Comparison (Case-Insensitive Spelling Evaluation)</span>
                </span>
                <div className="flex items-center space-x-3 text-[11px] font-mono">
                  <span className="flex items-center space-x-1">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-400"></span>
                    <span className="text-slate-400">Correct</span>
                  </span>
                  <span className="flex items-center space-x-1">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-400"></span>
                    <span className="text-slate-400">Misspelled</span>
                  </span>
                  <span className="flex items-center space-x-1">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-400"></span>
                    <span className="text-slate-400">Missing / Extra</span>
                  </span>
                </div>
              </div>

              {/* Word Pills View */}
              {wordDetails && wordDetails.length > 0 ? (
                <div className="p-4 rounded-2xl bg-dark-950/80 border border-slate-800 max-h-56 overflow-y-auto flex flex-wrap gap-2 leading-relaxed">
                  {wordDetails.map((w, idx) => {
                    if (w.status === 'CORRECT') {
                      return (
                        <span
                          key={idx}
                          className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-mono font-bold"
                          title={`Matched reference: "${w.ref}"`}
                        >
                          {w.typed}
                        </span>
                      );
                    }
                    if (w.status === 'MISSPELLED') {
                      return (
                        <span
                          key={idx}
                          className="px-2.5 py-1 rounded-lg bg-rose-500/20 border border-rose-500/40 text-rose-300 text-xs font-mono font-bold relative group"
                          title={`Typed: "${w.typed}" (Expected: "${w.ref}")`}
                        >
                          <span className="line-through opacity-70 mr-1">{w.typed}</span>
                          <span className="text-rose-400 font-bold underline">[{w.ref}]</span>
                        </span>
                      );
                    }
                    if (w.status === 'MISSING') {
                      return (
                        <span
                          key={idx}
                          className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-mono line-through"
                          title={`Missing reference word: "${w.ref}"`}
                        >
                          [missing: {w.ref}]
                        </span>
                      );
                    }
                    if (w.status === 'EXTRA') {
                      return (
                        <span
                          key={idx}
                          className="px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-slate-400 text-xs font-mono italic"
                          title={`Extra word typed: "${w.typed}"`}
                        >
                          +{w.typed}
                        </span>
                      );
                    }
                    return null;
                  })}
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-dark-950/80 border border-slate-800 text-xs font-mono text-slate-300 whitespace-pre-wrap leading-relaxed">
                  {submittedText || 'No text submitted.'}
                </div>
              )}
            </div>

            {/* Official Reference Text vs Participant Submitted Text Box */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-2xl bg-dark-950/60 border border-slate-800">
                <span className="text-slate-400 font-bold uppercase text-[10px] tracking-wider block mb-2">
                  Official Reference Passage
                </span>
                <p className="font-mono text-xs text-slate-300 whitespace-pre-wrap leading-relaxed max-h-40 overflow-y-auto">
                  {referenceText}
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-dark-950/60 border border-slate-800">
                <span className="text-slate-400 font-bold uppercase text-[10px] tracking-wider block mb-2">
                  Participant's Full Typed Text
                </span>
                <p className="font-mono text-xs text-slate-300 whitespace-pre-wrap leading-relaxed max-h-40 overflow-y-auto">
                  {submittedText}
                </p>
              </div>
            </div>

            {/* Detailed Metrics Table */}
            <div className="overflow-x-auto rounded-2xl border border-slate-800">
              <table className="w-full text-left text-xs text-slate-300">
                <thead className="bg-dark-950/90 text-slate-400 uppercase text-[10px] font-mono border-b border-slate-800">
                  <tr>
                    <th className="px-4 py-2.5 font-bold">Metric Parameter</th>
                    <th className="px-4 py-2.5 font-bold">Recorded Value</th>
                    <th className="px-4 py-2.5 font-bold">Formula & Description</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 font-mono">
                  <tr>
                    <td className="px-4 py-2 text-slate-400">Net Typing Speed (WPM)</td>
                    <td className="px-4 py-2 font-bold text-brand-cyan">{metrics.netWpm} WPM</td>
                    <td className="px-4 py-2 text-slate-500">(Correct Chars / 5) / Time (min)</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2 text-slate-400">Gross Typing Speed (WPM)</td>
                    <td className="px-4 py-2 font-bold text-white">{metrics.grossWpm} WPM</td>
                    <td className="px-4 py-2 text-slate-500">(Total Chars / 5) / Time (min)</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2 text-slate-400">Spelling Accuracy</td>
                    <td className="px-4 py-2 font-bold text-emerald-400">{metrics.accuracy}%</td>
                    <td className="px-4 py-2 text-slate-500">(Correct Words / Total Evaluated Words) * 100</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2 text-slate-400">Total Spelling Mistakes</td>
                    <td className="px-4 py-2 font-bold text-rose-400">{metrics.spellingMistakes ?? 0}</td>
                    <td className="px-4 py-2 text-slate-500">Misspelled ({metrics.misspelledWords}) + Missing ({metrics.missingWords}) + Extra ({metrics.extraWords})</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2 text-slate-400">Backspace Corrections</td>
                    <td className="px-4 py-2 font-bold text-amber-400">{metrics.backspaceCount ?? 0}</td>
                    <td className="px-4 py-2 text-slate-500">Times participant pressed Backspace to delete chars</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2 text-slate-400">Time Taken</td>
                    <td className="px-4 py-2 font-bold text-white">{metrics.timeTakenSeconds}s</td>
                    <td className="px-4 py-2 text-slate-500">Total seconds elapsed before submission</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Manual Score Adjustment Section (Host Authority) */}
            <div className="p-4 rounded-2xl bg-dark-950/70 border border-slate-800">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-white font-bold text-xs uppercase tracking-wider flex items-center space-x-2">
                    <ShieldCheck className="w-4 h-4 text-brand-cyan" />
                    <span>Host Manual Score Override (Final Authority)</span>
                  </h4>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Host can override final marks with an official audit-logged reason.
                  </p>
                </div>

                {!isEditingScore ? (
                  <button
                    onClick={() => setIsEditingScore(true)}
                    className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center space-x-1.5 transition"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Override Score</span>
                  </button>
                ) : null}
              </div>

              {isEditingScore && (
                <div className="mt-3 pt-3 border-t border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                      New Final Score (0 - 100)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step={0.1}
                      value={manualScoreVal}
                      onChange={(e) => setManualScoreVal(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-xl bg-dark-900 border border-brand-cyan/40 text-white font-mono font-bold text-xs focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                      Reason for Override (Logged to Audit Log)
                    </label>
                    <div className="flex items-center space-x-2">
                      <input
                        type="text"
                        value={manualReason}
                        onChange={(e) => setManualReason(e.target.value)}
                        placeholder="e.g. Special jury grace marks or technical allowance"
                        className="flex-1 px-3 py-1.5 rounded-xl bg-dark-900 border border-slate-700 text-white text-xs focus:outline-none focus:border-brand-cyan"
                      />
                      <button
                        onClick={handleManualSave}
                        disabled={isSaving}
                        className="px-4 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-dark-950 font-bold text-xs flex items-center space-x-1.5 transition disabled:opacity-50"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>{isSaving ? 'Saving...' : 'Save'}</span>
                      </button>
                      <button
                        onClick={() => setIsEditingScore(false)}
                        className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-400 hover:text-white text-xs"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Embedded Full Replay Modal */}
      {showReplay && (
        <ReplayPlayerModal
          isOpen={showReplay}
          onClose={() => setShowReplay(false)}
          participantName={participantName}
          participantNumber={participantNumber}
          referenceText={referenceText}
          replayEvents={replayEvents}
          highlights={highlights}
          durationSec={metrics.timeTakenSeconds}
        />
      )}
    </>
  );
};
