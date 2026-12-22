import { prisma } from '../lib/prisma.js';
import { evaluateSubmission, computeScoreByEvaluationMethod } from './scoringEngine.js';
import { generateAiEvaluation, generateReplayHighlights, TypingReplayEvent } from './replayService.js';

export function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let result = '';
  for (let i = 0; i < 6; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

export const SAMPLE_ROUND_PRESETS = [
  {
    roundNumber: 1,
    title: 'Round 1: Rapid Word Sprint',
    description: 'A quick warm-up round testing rapid word recall and typing accuracy.',
    contentType: 'WORDS',
    referenceText: 'velocity algorithm protocol terminal interface quantum bandwidth encryption keyboard precision network synchronized memory frequency benchmark architecture',
    instructions: 'Memorize the word list during preview. When typing starts, reproduce all words with correct spelling and single spaces.',
    previewDurationSec: 20,
    typingDurationSec: 120, // 2 minutes
    targetWpm: 45,
    accuracyWeight: 70,
    speedWeight: 30,
    difficultyLevel: 'EASY',
    displayMode: 'MEMORIZATION',
  },
  {
    roundNumber: 2,
    title: 'Round 2: Paragraph Memorization',
    description: 'A moderate difficulty round testing paragraph memorization and typing fluency.',
    contentType: 'PARAGRAPH',
    referenceText: 'Blind typing demands extraordinary synergy between mental recollection and muscle memory. In high stakes competitive typing, accuracy always outweighs reckless speed, because every backspace or mistake consumes critical cognitive focus.',
    instructions: 'Read and absorb the complete paragraph. Pay careful attention to capitalization, commas, and periods.',
    previewDurationSec: 30,
    typingDurationSec: 180, // 3 minutes
    targetWpm: 50,
    accuracyWeight: 70,
    speedWeight: 30,
    difficultyLevel: 'MEDIUM',
    displayMode: 'MEMORIZATION',
  },
  {
    roundNumber: 3,
    title: 'Round 3: Formal Script Challenge',
    description: 'The ultimate challenge testing formal writing memorization with complex structure.',
    contentType: 'LETTER',
    referenceText: 'Dear Members of the Academic Council,\nWe hereby submit the official petition for the annual Technological Innovation Symposium. The department has successfully curated twenty distinct research prototypes, demonstrating exceptional perseverance, technical depth, and collaborative excellence.\nSincerely,\nThe Organizing Committee',
    instructions: 'Memorize the formal letter structure including the greeting, paragraphs, punctuation marks, and closing signature.',
    previewDurationSec: 45,
    typingDurationSec: 300, // 5 minutes
    targetWpm: 55,
    accuracyWeight: 70,
    speedWeight: 30,
    difficultyLevel: 'HARD',
    displayMode: 'MEMORIZATION',
  },
];

export async function createCompetitionWithRounds(hostId: string, data: {
  name: string;
  description?: string;
  roomCode?: string;
  roomPassword?: string;
  maxParticipants?: number;
  scoringMethod?: string;
  accuracyWeight?: number;
  speedWeight?: number;
  targetWpm?: number;
  resultVisibility?: string;
  mode?: string;
  numberOfRounds?: number;
  competitionDate?: string;
  startTime?: string;
  registrationStatus?: string;
  requireApproval?: boolean;
  breakTimeSec?: number;
  countdownSec?: number;
  autoStartRounds?: boolean;
  rounds?: Array<{
    roundNumber: number;
    title: string;
    description?: string;
    contentType: string;
    referenceText: string;
    instructions?: string;
    previewDurationSec: number;
    typingDurationSec: number;
    targetWpm?: number;
    accuracyWeight?: number;
    speedWeight?: number;
    difficultyLevel?: string;
    displayMode?: string;
    accuracyRequirement?: number;
  }>;
}) {
  let roomCode = (data.roomCode || generateRoomCode()).toUpperCase().trim();
  // Ensure unique room code
  const existing = await prisma.competition.findUnique({ where: { roomCode } });
  if (existing) {
    roomCode = generateRoomCode();
  }

  const numberOfRounds = data.numberOfRounds || 3;

  // Use provided rounds, or generate presets based on numberOfRounds
  let roundsToCreate: typeof SAMPLE_ROUND_PRESETS;
  if (data.rounds && data.rounds.length > 0) {
    roundsToCreate = data.rounds as any;
  } else {
    roundsToCreate = SAMPLE_ROUND_PRESETS.slice(0, numberOfRounds);
  }

  const competition = await prisma.competition.create({
    data: {
      name: data.name,
      description: data.description || '',
      roomCode,
      roomPassword: data.roomPassword || null,
      maxParticipants: data.maxParticipants || 20,
      scoringMethod: data.scoringMethod || 'WEIGHTED',
      accuracyWeight: data.accuracyWeight || 70,
      speedWeight: data.speedWeight || 30,
      targetWpm: data.targetWpm || 50,
      resultVisibility: data.resultVisibility || 'AFTER_ROUND',
      mode: data.mode || 'LIVE',
      status: 'WAITING',
      currentRoundNumber: 1,
      numberOfRounds,
      competitionDate: data.competitionDate || null,
      startTime: data.startTime || null,
      registrationStatus: data.registrationStatus || 'OPEN',
      requireApproval: data.requireApproval || false,
      breakTimeSec: data.breakTimeSec || 30,
      countdownSec: data.countdownSec || 5,
      autoStartRounds: data.autoStartRounds || false,
      hostId,
      rounds: {
        create: roundsToCreate.map((r, idx) => ({
          roundNumber: r.roundNumber || idx + 1,
          title: r.title || `Round ${idx + 1}`,
          description: r.description || '',
          contentType: r.contentType || 'PARAGRAPH',
          referenceText: r.referenceText,
          instructions: r.instructions || '',
          previewDurationSec: r.previewDurationSec || 30,
          typingDurationSec: r.typingDurationSec || 300,
          targetWpm: r.targetWpm || data.targetWpm || 50,
          accuracyWeight: r.accuracyWeight || data.accuracyWeight || 70,
          speedWeight: r.speedWeight || data.speedWeight || 30,
          difficultyLevel: r.difficultyLevel || 'MEDIUM',
          displayMode: r.displayMode || 'MEMORIZATION',
          status: 'PENDING',
        })),
      },
    },
    include: {
      rounds: {
        orderBy: { roundNumber: 'asc' },
      },
    },
  });

  await prisma.auditLog.create({
    data: {
      competitionId: competition.id,
      actor: 'HOST',
      action: 'CREATE_COMPETITION',
      details: `Created competition "${competition.name}" with room code ${competition.roomCode} and ${roundsToCreate.length} rounds`,
    },
  });

  return competition;
}

export async function duplicateCompetition(hostId: string, competitionId: string) {
  const original = await prisma.competition.findUnique({
    where: { id: competitionId },
    include: { rounds: { orderBy: { roundNumber: 'asc' } } },
  });

  if (!original) throw new Error('Competition not found');

  const newRoomCode = generateRoomCode();

  const duplicated = await prisma.competition.create({
    data: {
      name: `${original.name} (Copy)`,
      description: original.description,
      roomCode: newRoomCode,
      roomPassword: original.roomPassword,
      maxParticipants: original.maxParticipants,
      scoringMethod: original.scoringMethod,
      accuracyWeight: original.accuracyWeight,
      speedWeight: original.speedWeight,
      targetWpm: original.targetWpm,
      resultVisibility: original.resultVisibility,
      mode: original.mode,
      status: 'WAITING',
      currentRoundNumber: 1,
      numberOfRounds: original.numberOfRounds,
      competitionDate: original.competitionDate,
      startTime: original.startTime,
      registrationStatus: 'OPEN',
      requireApproval: original.requireApproval,
      breakTimeSec: original.breakTimeSec,
      countdownSec: original.countdownSec,
      autoStartRounds: original.autoStartRounds,
      hostId,
      rounds: {
        create: original.rounds.map((r) => ({
          roundNumber: r.roundNumber,
          title: r.title,
          description: r.description,
          contentType: r.contentType,
          referenceText: r.referenceText,
          instructions: r.instructions,
          previewDurationSec: r.previewDurationSec,
          typingDurationSec: r.typingDurationSec,
          targetWpm: r.targetWpm,
          accuracyWeight: r.accuracyWeight,
          speedWeight: r.speedWeight,
          difficultyLevel: r.difficultyLevel,
          displayMode: r.displayMode,
          status: 'PENDING',
        })),
      },
    },
    include: {
      rounds: { orderBy: { roundNumber: 'asc' } },
    },
  });

  await prisma.auditLog.create({
    data: {
      competitionId: duplicated.id,
      actor: 'HOST',
      action: 'CREATE_COMPETITION',
      details: `Duplicated from "${original.name}" (${original.roomCode}) → new room ${duplicated.roomCode}`,
    },
  });

  return duplicated;
}

export async function addRoundToCompetition(competitionId: string, roundData: {
  title: string;
  description?: string;
  contentType?: string;
  referenceText: string;
  instructions?: string;
  previewDurationSec?: number;
  typingDurationSec?: number;
  targetWpm?: number;
  accuracyWeight?: number;
  speedWeight?: number;
  difficultyLevel?: string;
  displayMode?: string;
}) {
  // Determine next round number
  const maxRound = await prisma.round.findFirst({
    where: { competitionId },
    orderBy: { roundNumber: 'desc' },
  });

  const nextNumber = (maxRound?.roundNumber || 0) + 1;

  if (nextNumber > 3) {
    throw new Error('Maximum 3 rounds allowed per competition');
  }

  const round = await prisma.round.create({
    data: {
      competitionId,
      roundNumber: nextNumber,
      title: roundData.title || `Round ${nextNumber}`,
      description: roundData.description || '',
      contentType: roundData.contentType || 'PARAGRAPH',
      referenceText: roundData.referenceText,
      instructions: roundData.instructions || '',
      previewDurationSec: roundData.previewDurationSec || 30,
      typingDurationSec: roundData.typingDurationSec || 300,
      targetWpm: roundData.targetWpm || 50,
      accuracyWeight: roundData.accuracyWeight || 70,
      speedWeight: roundData.speedWeight || 30,
      difficultyLevel: roundData.difficultyLevel || 'MEDIUM',
      displayMode: roundData.displayMode || 'MEMORIZATION',
      status: 'PENDING',
    },
  });

  await prisma.competition.update({
    where: { id: competitionId },
    data: { numberOfRounds: nextNumber },
  });

  await prisma.auditLog.create({
    data: {
      competitionId,
      actor: 'HOST',
      action: 'ADD_ROUND',
      details: `Added Round #${nextNumber}: "${round.title}"`,
    },
  });

  return round;
}

export async function removeRoundFromCompetition(competitionId: string, roundId: string) {
  const round = await prisma.round.findUnique({ where: { id: roundId } });
  if (!round) throw new Error('Round not found');
  if (round.status === 'RUNNING' || round.status === 'COMPLETED') {
    throw new Error('Cannot remove a running or completed round');
  }

  // Count remaining rounds
  const roundCount = await prisma.round.count({ where: { competitionId } });
  if (roundCount <= 1) {
    throw new Error('Competition must have at least 1 round');
  }

  await prisma.round.delete({ where: { id: roundId } });

  // Renumber remaining rounds
  const remaining = await prisma.round.findMany({
    where: { competitionId },
    orderBy: { roundNumber: 'asc' },
  });

  for (let i = 0; i < remaining.length; i++) {
    await prisma.round.update({
      where: { id: remaining[i].id },
      data: { roundNumber: i + 1 },
    });
  }

  await prisma.competition.update({
    where: { id: competitionId },
    data: { numberOfRounds: remaining.length },
  });

  await prisma.auditLog.create({
    data: {
      competitionId,
      actor: 'HOST',
      action: 'REMOVE_ROUND',
      details: `Removed Round #${round.roundNumber}: "${round.title}"`,
    },
  });

  return { success: true, remainingRounds: remaining.length };
}

export async function submitParticipantAttempt(
  participantId: string,
  roundId: string,
  typedText: string,
  timeTakenSeconds?: number,
  replayDataRaw?: string,
  backspaceCount: number = 0,
  deletedWords: number = 0
) {
  const round = await prisma.round.findUnique({
    where: { id: roundId },
    include: { competition: true },
  });

  if (!round) {
    throw new Error('Round not found');
  }

  // Calculate actual time taken from round.startedAt if not provided
  let duration = timeTakenSeconds;
  if (!duration && round.startedAt) {
    const elapsed = (Date.now() - new Date(round.startedAt).getTime()) / 1000;
    duration = Math.min(elapsed, round.typingDurationSec);
  }
  if (!duration || duration <= 0) {
    duration = round.typingDurationSec;
  }

  // Base scoring evaluation
  const metricsResult = evaluateSubmission(
    round.referenceText,
    typedText,
    duration,
    {
      targetWpm: round.targetWpm,
      accuracyWeight: round.accuracyWeight,
      speedWeight: round.speedWeight,
    }
  );

  // Parse replay events & generate highlights
  let parsedEvents: TypingReplayEvent[] = [];
  let enrichedReplayData = replayDataRaw || null;

  if (replayDataRaw) {
    try {
      const parsed = typeof replayDataRaw === 'string' ? JSON.parse(replayDataRaw) : replayDataRaw;
      if (Array.isArray(parsed)) {
        parsedEvents = parsed;
      } else if (parsed && parsed.events) {
        parsedEvents = parsed.events;
      }
      const highlights = generateReplayHighlights(parsedEvents, round.referenceText);
      enrichedReplayData = JSON.stringify({
        events: parsedEvents,
        highlights,
      });
    } catch (err) {
      console.warn('Could not parse replayData JSON:', err);
    }
  }

  // Intelligent AI Evaluation
  const aiEval = generateAiEvaluation({
    netWpm: metricsResult.netWpm,
    accuracy: metricsResult.accuracy,
    spellingMistakes: metricsResult.spellingMistakes,
    backspaceCount,
    events: parsedEvents,
    timeTakenSeconds: metricsResult.timeTakenSeconds,
  });

  // Calculate score based on competition's Evaluation Method
  const evalMethod = (round.competition.evaluationMethod || 'STANDARD') as any;
  const methodFinalScore = computeScoreByEvaluationMethod(
    metricsResult,
    evalMethod,
    {
      targetWpm: round.targetWpm,
      aiScore: aiEval.aiScore,
      backspaceCount,
    }
  );

  const fullMetrics = {
    ...metricsResult,
    finalScore: methodFinalScore,
    backspaceCount,
    deletedWords,
    evaluationMethod: evalMethod,
    aiScore: aiEval.aiScore,
    aiAnalysis: aiEval.analysis,
  };

  // Upsert RoundAttempt
  const attempt = await prisma.roundAttempt.upsert({
    where: {
      participantId_roundId: {
        participantId,
        roundId,
      },
    },
    update: {
      submittedText: typedText,
      draftText: typedText,
      replayData: enrichedReplayData,
      isSubmitted: true,
      submittedAt: new Date(),
      timeTakenSeconds: metricsResult.timeTakenSeconds,
      metrics: {
        upsert: {
          create: fullMetrics,
          update: fullMetrics,
        },
      },
    },
    create: {
      participantId,
      roundId,
      draftText: typedText,
      submittedText: typedText,
      replayData: enrichedReplayData,
      isSubmitted: true,
      submittedAt: new Date(),
      timeTakenSeconds: metricsResult.timeTakenSeconds,
      metrics: {
        create: fullMetrics,
      },
    },
    include: {
      metrics: true,
      participant: true,
    },
  });

  // Re-rank round attempts
  await updateRoundRankings(roundId);

  return attempt;
}

export async function updateRoundRankings(roundId: string) {
  const attempts = await prisma.roundAttempt.findMany({
    where: { roundId, isSubmitted: true },
    include: { metrics: true },
  });

  // Sort by finalScore desc, accuracy desc, netWpm desc, timeTakenSeconds asc
  const sorted = attempts
    .filter((a) => a.metrics !== null)
    .sort((a, b) => {
      const ma = a.metrics!;
      const mb = b.metrics!;
      if (mb.finalScore !== ma.finalScore) return mb.finalScore - ma.finalScore;
      if (mb.accuracy !== ma.accuracy) return mb.accuracy - ma.accuracy;
      if (mb.netWpm !== ma.netWpm) return mb.netWpm - ma.netWpm;
      return ma.timeTakenSeconds - mb.timeTakenSeconds;
    });

  for (let idx = 0; idx < sorted.length; idx++) {
    const attempt = sorted[idx];
    if (attempt.metrics) {
      await prisma.attemptMetrics.update({
        where: { id: attempt.metrics.id },
        data: { roundRank: idx + 1 },
      });
    }
  }
}

export async function getLeaderboardData(competitionId: string) {
  const competition = await prisma.competition.findUnique({
    where: { id: competitionId },
    include: {
      rounds: {
        orderBy: { roundNumber: 'asc' },
        include: {
          attempts: {
            include: {
              metrics: true,
              participant: true,
            },
          },
        },
      },
      participants: {
        include: {
          attempts: {
            include: {
              metrics: true,
              round: true,
            },
          },
          integrityEvents: true,
        },
      },
    },
  });

  if (!competition) return null;

  const totalRounds = competition.rounds.length;

  // Aggregate participant totals
  const leaderboard = competition.participants.map((p) => {
    const submittedAttempts = p.attempts.filter((a) => a.isSubmitted && a.metrics);
    const completedRounds = submittedAttempts.length;

    let totalPoints = 0;
    let sumAccuracy = 0;
    let sumNetWpm = 0;
    let sumGrossWpm = 0;
    let totalTimeTaken = 0;

    const roundScores: Record<number, number> = {};
    const roundDetails: Record<number, {
      netWpm: number;
      grossWpm: number;
      accuracy: number;
      score: number;
      rank?: number;
      correctWords?: number;
      spellingMistakes?: number;
      backspaceCount?: number;
      evaluationMethod?: string;
      manualScore?: number | null;
      aiScore?: number | null;
      aiAnalysis?: string | null;
      attemptId?: string;
    }> = {};

    for (const att of submittedAttempts) {
      const m = att.metrics!;
      totalPoints += m.finalScore;
      sumAccuracy += m.accuracy;
      sumNetWpm += m.netWpm;
      sumGrossWpm += m.grossWpm;
      totalTimeTaken += m.timeTakenSeconds;
      roundScores[att.round.roundNumber] = m.finalScore;
      roundDetails[att.round.roundNumber] = {
        netWpm: m.netWpm,
        grossWpm: m.grossWpm,
        accuracy: m.accuracy,
        score: m.finalScore,
        rank: m.roundRank || undefined,
        correctWords: m.matchedWords,
        spellingMistakes: m.spellingMistakes ?? (m.misspelledWords + m.missingWords + m.extraWords),
        backspaceCount: m.backspaceCount,
        evaluationMethod: m.evaluationMethod,
        manualScore: m.manualScore,
        aiScore: m.aiScore,
        aiAnalysis: m.aiAnalysis,
        attemptId: att.id,
      };
    }

    const avgAccuracy = completedRounds > 0 ? Number((sumAccuracy / completedRounds).toFixed(1)) : 0;
    const avgNetWpm = completedRounds > 0 ? Number((sumNetWpm / completedRounds).toFixed(1)) : 0;
    const avgGrossWpm = completedRounds > 0 ? Number((sumGrossWpm / completedRounds).toFixed(1)) : 0;
    const totalScore = Number(totalPoints.toFixed(1));

    return {
      participantId: p.id,
      displayName: p.displayName,
      participantNumber: p.participantNumber,
      isDisqualified: p.isDisqualified,
      disqualifyReason: p.disqualifyReason,
      isOnline: p.isOnline,
      completedRounds,
      totalRounds,
      totalScore,
      avgAccuracy,
      avgNetWpm,
      avgGrossWpm,
      totalTimeTaken,
      roundScores,
      roundDetails,
      integrityAlertsCount: p.integrityEvents.length,
      rank: 0,
    };
  });

  // Sort leaderboard with deterministic tie-breaking:
  // 1. Not disqualified
  // 2. totalScore desc
  // 3. avgAccuracy desc
  // 4. avgNetWpm desc
  // 5. totalTimeTaken asc
  leaderboard.sort((a, b) => {
    if (a.isDisqualified && !b.isDisqualified) return 1;
    if (!a.isDisqualified && b.isDisqualified) return -1;
    if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
    if (b.avgAccuracy !== a.avgAccuracy) return b.avgAccuracy - a.avgAccuracy;
    if (b.avgNetWpm !== a.avgNetWpm) return b.avgNetWpm - a.avgNetWpm;
    return a.totalTimeTaken - b.totalTimeTaken;
  });

  leaderboard.forEach((item, index) => {
    item.rank = index + 1;
  });

  return {
    competition: {
      id: competition.id,
      name: competition.name,
      roomCode: competition.roomCode,
      status: competition.status,
      currentRoundNumber: competition.currentRoundNumber,
      totalRounds,
      resultVisibility: competition.resultVisibility,
    },
    leaderboard,
    rounds: competition.rounds.map((r) => ({
      id: r.id,
      roundNumber: r.roundNumber,
      title: r.title,
      status: r.status,
    })),
  };
}

export function generateCsvReport(leaderboardData: any): string {
  if (!leaderboardData || !leaderboardData.leaderboard) return '';

  const { competition, leaderboard, rounds } = leaderboardData;

  const headers = [
    'Rank',
    'Participant Name',
    'Participant ID',
    'Status',
    'Total Score',
    'Avg Accuracy (%)',
    'Avg Net WPM',
    'Completed Rounds',
    ...rounds.map((r: any) => `R${r.roundNumber} Score`),
    'Integrity Flags',
  ];

  const rows = leaderboard.map((p: any) => {
    const roundCols = rounds.map((r: any) => p.roundScores[r.roundNumber] !== undefined ? p.roundScores[r.roundNumber] : 'N/A');
    return [
      p.rank,
      `"${p.displayName.replace(/"/g, '""')}"`,
      p.participantNumber || 'N/A',
      p.isDisqualified ? `Disqualified (${p.disqualifyReason || 'Rule violation'})` : (p.isOnline ? 'Active' : 'Offline'),
      p.totalScore,
      p.avgAccuracy,
      p.avgNetWpm,
      `${p.completedRounds}/${p.totalRounds}`,
      ...roundCols,
      p.integrityAlertsCount,
    ].join(',');
  });

  return [headers.join(','), ...rows].join('\n');
}
