export interface TypingReplayEvent {
  t: number; // ms from round start
  type: 'type' | 'backspace' | 'delete' | 'paste' | 'pause';
  char?: string;
  textSnapshot: string;
  cursorPos?: number;
  wpm?: number;
  accuracy?: number;
  backspaces?: number;
}

export interface ReplayHighlight {
  id: string;
  title: string;
  timestampMs: number;
  type: 'FASTEST_WPM' | 'SLOWEST_MOMENT' | 'FIRST_MISTAKE' | 'HIGH_BACKSPACE' | 'LONG_PAUSE' | 'SUBMISSION';
  description: string;
  wpm?: number;
}

/**
 * Automatically detects highlights from captured typing replay events
 */
export function generateReplayHighlights(
  events: TypingReplayEvent[],
  referenceText: string
): ReplayHighlight[] {
  const highlights: ReplayHighlight[] = [];
  if (!events || events.length === 0) return highlights;

  const refWords = (referenceText || '').trim().split(/\s+/).map(w => w.toLowerCase());

  // 1. Longest typing pause (> 3000ms between keystrokes)
  let maxPauseMs = 0;
  let maxPauseEvent: TypingReplayEvent | null = null;
  for (let i = 1; i < events.length; i++) {
    const diff = events[i].t - events[i - 1].t;
    if (diff > maxPauseMs) {
      maxPauseMs = diff;
      maxPauseEvent = events[i];
    }
  }
  if (maxPauseEvent && maxPauseMs >= 3000) {
    highlights.push({
      id: 'long-pause',
      title: 'Longest Typing Pause',
      timestampMs: maxPauseEvent.t,
      type: 'LONG_PAUSE',
      description: `Participant paused for ${(maxPauseMs / 1000).toFixed(1)}s before continuing`,
    });
  }

  // 2. Highest WPM burst window (sliding window of 10 events)
  let maxBurstWpm = 0;
  let maxBurstEvent: TypingReplayEvent | null = null;
  const windowSize = 10;
  for (let i = windowSize; i < events.length; i++) {
    const timeDeltaMin = (events[i].t - events[i - windowSize].t) / 60000;
    if (timeDeltaMin > 0.01) {
      const chars = Math.abs(events[i].textSnapshot.length - events[i - windowSize].textSnapshot.length);
      const instantWpm = Math.round((chars / 5) / timeDeltaMin);
      if (instantWpm > maxBurstWpm && instantWpm < 220) {
        maxBurstWpm = instantWpm;
        maxBurstEvent = events[i];
      }
    }
  }
  if (maxBurstEvent && maxBurstWpm > 20) {
    highlights.push({
      id: 'fastest-moment',
      title: 'Fastest Typing Moment',
      timestampMs: maxBurstEvent.t,
      type: 'FASTEST_WPM',
      wpm: maxBurstWpm,
      description: `Hit peak burst typing speed of ${maxBurstWpm} WPM`,
    });
  }

  // 3. Most Backspace Usage (burst of consecutive backspaces)
  let maxBackspaces = 0;
  let backspaceStreakEvent: TypingReplayEvent | null = null;
  let currentStreak = 0;
  for (let i = 0; i < events.length; i++) {
    if (events[i].type === 'backspace') {
      currentStreak++;
      if (currentStreak > maxBackspaces) {
        maxBackspaces = currentStreak;
        backspaceStreakEvent = events[i];
      }
    } else {
      currentStreak = 0;
    }
  }
  if (backspaceStreakEvent && maxBackspaces >= 3) {
    highlights.push({
      id: 'high-backspace',
      title: 'Most Backspace Usage',
      timestampMs: backspaceStreakEvent.t,
      type: 'HIGH_BACKSPACE',
      description: `Deleted ${maxBackspaces} characters consecutively using Backspace`,
    });
  }

  // 4. First Spelling Mistake (detected word divergence)
  for (let i = 0; i < events.length; i++) {
    const typedWords = events[i].textSnapshot.trim().split(/\s+/);
    if (typedWords.length > 1) {
      // Check previous completed words against reference
      const lastCompletedIndex = typedWords.length - 2;
      if (lastCompletedIndex < refWords.length) {
        const typedWord = typedWords[lastCompletedIndex].toLowerCase().replace(/[^a-z0-9]/g, '');
        const refWord = refWords[lastCompletedIndex].replace(/[^a-z0-9]/g, '');
        if (typedWord && refWord && typedWord !== refWord) {
          highlights.push({
            id: 'first-mistake',
            title: 'First Spelling Mistake',
            timestampMs: events[i].t,
            type: 'FIRST_MISTAKE',
            description: `Mispelled "${typedWords[lastCompletedIndex]}" (Expected: "${refWords[lastCompletedIndex]}")`,
          });
          break; // only record the first mistake
        }
      }
    }
  }

  // 5. Final Submission Moment
  const lastEvent = events[events.length - 1];
  highlights.push({
    id: 'final-submission',
    title: 'Final Typing Submission',
    timestampMs: lastEvent.t,
    type: 'SUBMISSION',
    description: `Submitted final text (${lastEvent.textSnapshot.length} characters)`,
  });

  // Sort by timestamp
  return highlights.sort((a, b) => a.timestampMs - b.timestampMs);
}

/**
 * Intelligent AI typing pattern evaluation & rhythm analysis
 */
export function generateAiEvaluation({
  netWpm,
  accuracy,
  spellingMistakes,
  backspaceCount,
  events,
  timeTakenSeconds,
}: {
  netWpm: number;
  accuracy: number;
  spellingMistakes: number;
  backspaceCount: number;
  events?: TypingReplayEvent[];
  timeTakenSeconds: number;
}): {
  aiScore: number;
  analysis: string;
  rhythmGrade: 'A+' | 'A' | 'B+' | 'B' | 'C' | 'Needs Practice';
  consistencyScore: number;
} {
  // Compute rhythm and consistency variance from events if available
  let consistencyScore = 85;
  if (events && events.length > 20) {
    const intervals: number[] = [];
    for (let i = 1; i < events.length; i++) {
      const diff = events[i].t - events[i - 1].t;
      if (diff < 1500) intervals.push(diff);
    }
    if (intervals.length > 10) {
      const avg = intervals.reduce((a, b) => a + b, 0) / intervals.length;
      const variance = intervals.reduce((a, b) => a + Math.pow(b - avg, 2), 0) / intervals.length;
      const stdDev = Math.sqrt(variance);
      consistencyScore = Math.max(40, Math.min(98, Math.round(100 - (stdDev / avg) * 40)));
    }
  }

  let rhythmGrade: 'A+' | 'A' | 'B+' | 'B' | 'C' | 'Needs Practice' = 'B';
  if (accuracy >= 98 && netWpm >= 50 && consistencyScore >= 80) rhythmGrade = 'A+';
  else if (accuracy >= 92 && consistencyScore >= 75) rhythmGrade = 'A';
  else if (accuracy >= 85) rhythmGrade = 'B+';
  else if (accuracy >= 75) rhythmGrade = 'B';
  else if (accuracy >= 60) rhythmGrade = 'C';
  else rhythmGrade = 'Needs Practice';

  // Compute AI balanced score (45% accuracy, 35% speed, 10% rhythm consistency, 10% minimal backspace penalty)
  const backspacePenaltyRatio = Math.max(0, 1 - (backspaceCount * 0.5) / 100);
  const aiScore = Number(
    Math.min(
      100,
      Math.max(
        0,
        (accuracy * 0.45) +
        (Math.min(100, (netWpm / 60) * 100) * 0.35) +
        (consistencyScore * 0.10) +
        (backspacePenaltyRatio * 10)
      )
    ).toFixed(1)
  );

  const notes: string[] = [];
  if (accuracy >= 95) {
    notes.push('Outstanding precision with nearly zero orthographic divergence.');
  } else if (accuracy >= 85) {
    notes.push('Good overall accuracy with minor isolated spelling slips.');
  } else {
    notes.push(`High error rate with ${spellingMistakes} spelling mistakes detected.`);
  }

  if (backspaceCount > 25) {
    notes.push(`High correction overhead: used Backspace ${backspaceCount} times, which affected typing flow.`);
  } else if (backspaceCount < 5) {
    notes.push('Excellent fluency: typed forward with minimal backtracking.');
  }

  if (consistencyScore > 80) {
    notes.push('Cadence was steady and rhythmic throughout the attempt.');
  } else {
    notes.push('Burst-heavy typing with noticeable pauses before complex words.');
  }

  const analysis = `[Rhythm Grade: ${rhythmGrade} | Consistency: ${consistencyScore}%] ${notes.join(' ')}`;

  return {
    aiScore,
    analysis,
    rhythmGrade,
    consistencyScore,
  };
}
