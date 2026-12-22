export interface ScoringConfig {
  targetWpm: number;
  accuracyWeight: number; // e.g. 70
  speedWeight: number;    // e.g. 30
}

export interface ScoringResult {
  grossWpm: number;
  netWpm: number;
  accuracy: number;
  referenceCharacters: number;
  typedCharacters: number;
  correctCharacters: number;
  incorrectCharacters: number;
  insertions: number;
  deletions: number;
  substitutions: number;
  totalWords: number;
  matchedWords: number;
  misspelledWords: number;
  missingWords: number;
  extraWords: number;
  spellingMistakes: number;
  completionPercentage: number;
  timeTakenSeconds: number;
  finalScore: number;
}

/**
 * Normalizes a word for spelling comparison:
 * - Converts to lowercase so capital and small letters are treated as identical
 * - Strips leading/trailing punctuation so punctuation rules are preserved separately
 */
export function cleanWordForSpelling(word: string): string {
  if (!word) return '';
  const cleaned = word.toLowerCase().replace(/^[^a-z0-9]+|[^a-z0-9]+$/gi, '');
  return cleaned || word.toLowerCase().trim();
}

/**
 * Levenshtein distance between two short strings
 */
export function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));

  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (a[i - 1] === b[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1];
      } else {
        dp[i][j] = 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
      }
    }
  }
  return dp[m][n];
}

/**
 * Character-level alignment using dynamic programming
 * Treats uppercase and lowercase letters as identical (converted to lowercase)
 */
export function alignCharacters(ref: string, typed: string): {
  correct: number;
  substitutions: number;
  insertions: number;
  deletions: number;
} {
  const rLower = (ref || '').toLowerCase();
  const tLower = (typed || '').toLowerCase();

  const m = rLower.length;
  const n = tLower.length;

  if (m === 0 && n === 0) {
    return { correct: 0, substitutions: 0, insertions: 0, deletions: 0 };
  }
  if (m === 0) {
    return { correct: 0, substitutions: 0, insertions: n, deletions: 0 };
  }
  if (n === 0) {
    return { correct: 0, substitutions: 0, insertions: 0, deletions: m };
  }

  // Cost matrix
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));

  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const matchCost = rLower[i - 1] === tLower[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j - 1] + matchCost, // match or substitution
        dp[i - 1][j] + 1,             // deletion (omission from ref)
        dp[i][j - 1] + 1              // insertion (extra typed char)
      );
    }
  }

  // Backtracking
  let i = m;
  let j = n;
  let correct = 0;
  let substitutions = 0;
  let insertions = 0;
  let deletions = 0;

  while (i > 0 || j > 0) {
    if (i > 0 && j > 0) {
      const matchCost = rLower[i - 1] === tLower[j - 1] ? 0 : 1;
      if (dp[i][j] === dp[i - 1][j - 1] + matchCost) {
        if (matchCost === 0) {
          correct++;
        } else {
          substitutions++;
        }
        i--;
        j--;
        continue;
      }
    }
    if (j > 0 && dp[i][j] === dp[i][j - 1] + 1) {
      insertions++;
      j--;
      continue;
    }
    if (i > 0 && dp[i][j] === dp[i - 1][j] + 1) {
      deletions++;
      i--;
      continue;
    }
    if (i > 0) i--;
    else if (j > 0) j--;
  }

  return { correct, substitutions, insertions, deletions };
}

/**
 * Word-level alignment and spelling evaluation
 * - Treats uppercase and lowercase letters as identical
 * - Identifies correct words, misspelled words, missing words, and extra words
 */
export function alignWords(ref: string, typed: string): {
  matchedWords: number;
  misspelledWords: number;
  missingWords: number;
  extraWords: number;
  totalRefWords: number;
  wordDetails: Array<{ ref: string | null; typed: string | null; status: 'CORRECT' | 'MISSPELLED' | 'MISSING' | 'EXTRA' }>;
} {
  const refWords = (ref || '').trim().split(/\s+/).filter(Boolean);
  const typedWords = (typed || '').trim().split(/\s+/).filter(Boolean);

  const m = refWords.length;
  const n = typedWords.length;

  if (m === 0 && n === 0) {
    return { matchedWords: 0, misspelledWords: 0, missingWords: 0, extraWords: 0, totalRefWords: 0, wordDetails: [] };
  }

  // Cost matrix
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const rw = refWords[i - 1];
      const tw = typedWords[j - 1];
      const rwClean = cleanWordForSpelling(rw);
      const twClean = cleanWordForSpelling(tw);

      // Treat uppercase and lowercase as identical
      const isMatch = rwClean === twClean || rw.toLowerCase() === tw.toLowerCase();
      const subCost = isMatch ? 0 : 1;

      dp[i][j] = Math.min(
        dp[i - 1][j - 1] + subCost,
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1
      );
    }
  }

  // Backtracking
  let i = m;
  let j = n;
  let matchedWords = 0;
  let misspelledWords = 0;
  let missingWords = 0;
  let extraWords = 0;
  const wordDetails: Array<{ ref: string | null; typed: string | null; status: 'CORRECT' | 'MISSPELLED' | 'MISSING' | 'EXTRA' }> = [];

  while (i > 0 || j > 0) {
    const rw = i > 0 ? refWords[i - 1] : null;
    const tw = j > 0 ? typedWords[j - 1] : null;

    if (i > 0 && j > 0) {
      const rwClean = cleanWordForSpelling(rw!);
      const twClean = cleanWordForSpelling(tw!);
      const isMatch = rwClean === twClean || rw!.toLowerCase() === tw!.toLowerCase();
      const subCost = isMatch ? 0 : 1;

      if (dp[i][j] === dp[i - 1][j - 1] + subCost) {
        if (isMatch) {
          matchedWords++;
          wordDetails.unshift({ ref: rw, typed: tw, status: 'CORRECT' });
        } else {
          misspelledWords++;
          wordDetails.unshift({ ref: rw, typed: tw, status: 'MISSPELLED' });
        }
        i--;
        j--;
        continue;
      }
    }

    if (j > 0 && dp[i][j] === dp[i][j - 1] + 1) {
      extraWords++;
      wordDetails.unshift({ ref: null, typed: tw, status: 'EXTRA' });
      j--;
      continue;
    }

    if (i > 0 && dp[i][j] === dp[i - 1][j] + 1) {
      missingWords++;
      wordDetails.unshift({ ref: rw, typed: null, status: 'MISSING' });
      i--;
      continue;
    }

    if (i > 0) i--;
    else if (j > 0) j--;
  }

  return {
    matchedWords,
    misspelledWords,
    missingWords,
    extraWords,
    totalRefWords: m,
    wordDetails,
  };
}

/**
 * Main Scoring Engine
 * - Evaluates typing speed (WPM) and spelling accuracy independently
 * - Uses standard formula: WPM = (Total Correct Characters / 5) / Time in Minutes
 * - Treats uppercase and lowercase letters as identical
 */
export function evaluateSubmission(
  referenceText: string,
  typedText: string,
  timeTakenSeconds: number,
  config: ScoringConfig
): ScoringResult {
  // Normalize newlines
  const refNorm = (referenceText || '').replace(/\r\n/g, '\n').trim();
  const typedNorm = (typedText || '').replace(/\r\n/g, '\n').trim();

  const refChars = refNorm.length;
  const typedChars = typedNorm.length;

  // Character-level alignment (case-insensitive for correct character calculation)
  const charStats = alignCharacters(refNorm, typedNorm);

  // Word-level alignment (case-insensitive for spelling detection)
  const wordStats = alignWords(refNorm, typedNorm);

  // Spelling mistakes: incorrect/misspelled words + missing words + extra words
  const spellingMistakes = wordStats.misspelledWords + wordStats.missingWords + wordStats.extraWords;

  // Total evaluated words: correct words + all spelling mistakes
  const totalEvaluatedWords = wordStats.matchedWords + spellingMistakes;

  // Accuracy: Correct Words / Total Words * 100
  const accuracy = totalEvaluatedWords > 0
    ? Number(((wordStats.matchedWords / totalEvaluatedWords) * 100).toFixed(2))
    : 0;

  // Time in minutes (minimum 1 second to prevent division by zero)
  const safeTimeTaken = Math.max(1, timeTakenSeconds);
  const elapsedMinutes = safeTimeTaken / 60;

  // Standard Typing Speed Formulas (calculated independently from spelling accuracy):
  // Gross WPM = (Total Typed Characters / 5) / Time in Minutes
  const grossWpm = Number(((typedChars / 5) / elapsedMinutes).toFixed(1));

  // Net WPM = (Total Correct Characters / 5) / Time in Minutes
  const netWpm = Number(Math.max(0, ((charStats.correct / 5) / elapsedMinutes)).toFixed(1));

  const incorrectCharacters = charStats.substitutions + charStats.insertions;

  // Completion percentage
  const completionPercentage = Number(
    Math.min(100, Math.max(0, (typedChars / Math.max(1, refChars)) * 100)).toFixed(1)
  );

  // Scoring Weights: default 70% accuracy, 30% speed
  const accWeight = config.accuracyWeight > 0 ? config.accuracyWeight : 70;
  const spdWeight = config.speedWeight > 0 ? config.speedWeight : 30;
  const targetWpm = config.targetWpm > 0 ? config.targetWpm : 50;

  const accuracyPoints = (accuracy / 100) * accWeight;
  const speedRatio = Math.min(1.0, netWpm / targetWpm);
  const speedPoints = speedRatio * spdWeight;

  const finalScore = Number(Math.min(100, Math.max(0, accuracyPoints + speedPoints)).toFixed(1));

  return {
    grossWpm,
    netWpm,
    accuracy,
    referenceCharacters: refChars,
    typedCharacters: typedChars,
    correctCharacters: charStats.correct,
    incorrectCharacters,
    insertions: charStats.insertions,
    deletions: charStats.deletions,
    substitutions: charStats.substitutions,
    totalWords: totalEvaluatedWords,
    matchedWords: wordStats.matchedWords,
    misspelledWords: wordStats.misspelledWords,
    missingWords: wordStats.missingWords,
    extraWords: wordStats.extraWords,
    spellingMistakes,
    completionPercentage,
    timeTakenSeconds: Math.round(safeTimeTaken),
    finalScore,
  };
}

/**
 * Re-computes final score according to the chosen Evaluation Method
 */
export function computeScoreByEvaluationMethod(
  baseResult: ScoringResult,
  method: 'STANDARD' | 'ACCURACY_FOCUSED' | 'SPEED_FOCUSED' | 'MANUAL' | 'AI_ASSISTED',
  options?: {
    targetWpm?: number;
    manualScore?: number | null;
    aiScore?: number | null;
    backspaceCount?: number;
  }
): number {
  const targetWpm = options?.targetWpm || 50;

  switch (method) {
    case 'ACCURACY_FOCUSED': {
      // 85% Accuracy weight, 15% Speed weight, -2 pts per spelling mistake
      const accPts = (baseResult.accuracy / 100) * 85;
      const spdPts = Math.min(1.0, baseResult.netWpm / targetWpm) * 15;
      const penalty = baseResult.spellingMistakes * 2;
      return Number(Math.max(0, Math.min(100, accPts + spdPts - penalty)).toFixed(1));
    }

    case 'SPEED_FOCUSED': {
      // 70% Speed weight, 30% Accuracy weight
      const spdPts = Math.min(1.0, baseResult.netWpm / targetWpm) * 70;
      const accPts = (baseResult.accuracy / 100) * 30;
      return Number(Math.min(100, Math.max(0, spdPts + accPts)).toFixed(1));
    }

    case 'MANUAL': {
      if (options?.manualScore !== undefined && options?.manualScore !== null) {
        return Number(Math.max(0, Math.min(100, options.manualScore)).toFixed(1));
      }
      return baseResult.finalScore;
    }

    case 'AI_ASSISTED': {
      if (options?.aiScore !== undefined && options?.aiScore !== null) {
        return Number(Math.max(0, Math.min(100, options.aiScore)).toFixed(1));
      }
      return baseResult.finalScore;
    }

    case 'STANDARD':
    default:
      return baseResult.finalScore;
  }
}

