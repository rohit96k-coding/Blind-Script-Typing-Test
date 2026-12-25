import type {
  AttemptMetrics,
  Competition,
  IntegrityEvent,
  LeaderboardEntry,
  Participant,
  Round,
  RoundAttempt,
  SavedPassage,
  TypingHighlight,
  TypingReplayEvent,
  User,
} from '../types/index.js';

const STORAGE_KEY = 'blind_typing_standalone_v1';
const CHANNEL_NAME = 'blind_typing_live_channel';

interface StoredUser extends User {
  password: string;
}

interface StandaloneDB {
  users: StoredUser[];
  competitions: Competition[];
  passages: SavedPassage[];
  tokens: Record<string, string>;
}

const uid = () =>
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `id_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

const nowIso = () => new Date().toISOString();

const SAMPLE_ROUND_PRESETS = [
  {
    roundNumber: 1,
    title: 'Round 1: Rapid Word Sprint',
    description: 'A quick warm-up round testing rapid word recall and typing accuracy.',
    contentType: 'WORDS' as const,
    referenceText:
      'velocity algorithm protocol terminal interface quantum bandwidth encryption keyboard precision network synchronized memory frequency benchmark architecture',
    instructions:
      'Memorize the word list during preview. When typing starts, reproduce all words with correct spelling and single spaces.',
    previewDurationSec: 20,
    typingDurationSec: 120,
    targetWpm: 45,
    accuracyWeight: 70,
    speedWeight: 30,
    difficultyLevel: 'EASY' as const,
    displayMode: 'MEMORIZATION' as const,
  },
  {
    roundNumber: 2,
    title: 'Round 2: Paragraph Memorization',
    description: 'A moderate difficulty round testing paragraph memorization and typing fluency.',
    contentType: 'PARAGRAPH' as const,
    referenceText:
      'Blind typing demands extraordinary synergy between mental recollection and muscle memory. In high stakes competitive typing, accuracy always outweighs reckless speed, because every backspace or mistake consumes critical cognitive focus.',
    instructions:
      'Read and absorb the complete paragraph. Pay careful attention to capitalization, commas, and periods.',
    previewDurationSec: 30,
    typingDurationSec: 180,
    targetWpm: 50,
    accuracyWeight: 70,
    speedWeight: 30,
    difficultyLevel: 'MEDIUM' as const,
    displayMode: 'MEMORIZATION' as const,
  },
  {
    roundNumber: 3,
    title: 'Round 3: Formal Script Challenge',
    description: 'The ultimate challenge testing formal writing memorization with complex structure.',
    contentType: 'LETTER' as const,
    referenceText:
      'Dear Members of the Academic Council,\nWe hereby submit the official petition for the annual Technological Innovation Symposium. The department has successfully curated twenty distinct research prototypes, demonstrating exceptional perseverance, technical depth, and collaborative excellence.\nSincerely,\nThe Organizing Committee',
    instructions:
      'Memorize the formal letter structure including the greeting, paragraphs, punctuation marks, and closing signature.',
    previewDurationSec: 45,
    typingDurationSec: 300,
    targetWpm: 55,
    accuracyWeight: 70,
    speedWeight: 30,
    difficultyLevel: 'HARD' as const,
    displayMode: 'MEMORIZATION' as const,
  },
];

function createSeedDB(): StandaloneDB {
  const hostId = 'host-default-1';
  const compId = 'comp-blind26';
  const rounds: Round[] = SAMPLE_ROUND_PRESETS.map((r) => ({
    id: `round-blind26-${r.roundNumber}`,
    competitionId: compId,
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
    scoringMethod: 'WEIGHTED',
    status: 'PENDING',
    attempts: [],
  }));

  const participants: Participant[] = [
    { displayName: 'Rohit Sharma', participantNumber: 'TYP-01' },
    { displayName: 'Sarah Jenkins', participantNumber: 'TYP-02' },
    { displayName: 'Dev Patel', participantNumber: 'TYP-03' },
    { displayName: 'Aisha Khan', participantNumber: 'TYP-04' },
    { displayName: 'Marcus Vance', participantNumber: 'TYP-05' },
  ].map((p, idx) => ({
    id: `part-seed-${idx + 1}`,
    competitionId: compId,
    displayName: p.displayName,
    participantNumber: p.participantNumber,
    isDisqualified: false,
    approvalStatus: 'APPROVED',
    isOnline: true,
    joinedAt: nowIso(),
    lastSeenAt: nowIso(),
    integrityEvents: [],
    attempts: [],
  }));

  const competition: Competition = {
    id: compId,
    name: 'Inter-College Blind Script Championship 2026',
    description:
      'Annual college-wide blind typing tournament testing precision, mental memory, and peak speed.',
    roomCode: 'BLIND26',
    maxParticipants: 25,
    scoringMethod: 'WEIGHTED',
    evaluationMethod: 'STANDARD',
    accuracyWeight: 70,
    speedWeight: 30,
    targetWpm: 50,
    resultVisibility: 'AFTER_ROUND',
    mode: 'LIVE',
    status: 'WAITING',
    currentRoundNumber: 1,
    numberOfRounds: rounds.length,
    registrationStatus: 'OPEN',
    requireApproval: false,
    breakTimeSec: 30,
    countdownSec: 5,
    autoStartRounds: false,
    hostId,
    rounds,
    participants,
    integrityEvents: [],
    auditLogs: [
      {
        id: uid(),
        actor: 'SYSTEM',
        action: 'CREATE_COMPETITION',
        details: 'Initialized sample competition BLIND26 with 3 rounds.',
        timestamp: nowIso(),
      },
    ],
  };

  const passages: SavedPassage[] = SAMPLE_ROUND_PRESETS.map((r, idx) => ({
    id: `passage-seed-${idx + 1}`,
    competitionId: compId,
    title: r.title,
    content: r.referenceText,
    contentType: r.contentType,
    difficulty: r.difficultyLevel,
    charCount: r.referenceText.length,
    wordCount: r.referenceText.trim().split(/\s+/).filter(Boolean).length,
    createdAt: nowIso(),
  }));

  return {
    users: [
      {
        id: hostId,
        email: 'admin@blindtyping.com',
        name: 'SAMi Universe',
        role: 'HOST',
        password: 'HostAdmin@2026',
      },
    ],
    competitions: [competition],
    passages,
    tokens: {},
  };
}

export function loadStandaloneDB(): StandaloneDB {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StandaloneDB;
      if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.competitions)) {
        return parsed;
      }
    }
  } catch {
    // Fallback to fresh seed
  }
  const seed = createSeedDB();
  saveStandaloneDB(seed);
  return seed;
}

export function saveStandaloneDB(db: StandaloneDB): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    // Storage quota full — ignore silently
  }
}

export function broadcastStandaloneUpdate(type: string, payload?: any): void {
  try {
    const ch = new BroadcastChannel(CHANNEL_NAME);
    ch.postMessage({ type, payload, ts: Date.now() });
    ch.close();
  } catch {
    // BroadcastChannel unavailable
  }
}

function generateRoomCode(existing: Set<string>): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 20; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
    if (!existing.has(code)) return code;
  }
  return `RM${Date.now().toString().slice(-4)}`;
}

function computeScoreByMethod(
  accuracy: number,
  netWpm: number,
  targetWpm: number,
  accuracyWeight: number,
  speedWeight: number,
  method: string,
  manualScore?: number | null,
  aiScore?: number | null
): number {
  const speedPct = Math.min(100, (netWpm / Math.max(1, targetWpm)) * 100);
  switch (method) {
    case 'ACCURACY_FOCUSED':
      return round2(accuracy * 0.85 + speedPct * 0.15);
    case 'SPEED_FOCUSED':
      return round2(accuracy * 0.35 + speedPct * 0.65);
    case 'MANUAL':
      return round2(typeof manualScore === 'number' ? manualScore : accuracy * 0.7 + speedPct * 0.3);
    case 'AI_ASSISTED':
      return round2(typeof aiScore === 'number' ? aiScore : accuracy * 0.6 + speedPct * 0.4);
    default: {
      const total = Math.max(1, accuracyWeight + speedWeight);
      return round2((accuracy * accuracyWeight + speedPct * speedWeight) / total);
    }
  }
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function levenshteinCounts(a: string, b: string): {
  distance: number;
  insertions: number;
  deletions: number;
  substitutions: number;
} {
  const m = a.length;
  const n = b.length;
  if (m === 0) return { distance: n, insertions: n, deletions: 0, substitutions: 0 };
  if (n === 0) return { distance: m, insertions: 0, deletions: m, substitutions: 0 };

  // Cap matrix size for very long passages
  if (m * n > 250000) {
    let matches = 0;
    const minLen = Math.min(m, n);
    for (let i = 0; i < minLen; i++) if (a[i] === b[i]) matches++;
    const subs = minLen - matches;
    const ins = Math.max(0, n - m);
    const del = Math.max(0, m - n);
    return { distance: subs + ins + del, insertions: ins, deletions: del, substitutions: subs };
  }

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }

  let i = m;
  let j = n;
  let insertions = 0;
  let deletions = 0;
  let substitutions = 0;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && a[i - 1] === b[j - 1]) {
      i--;
      j--;
    } else if (i > 0 && j > 0 && dp[i][j] === dp[i - 1][j - 1] + 1) {
      substitutions++;
      i--;
      j--;
    } else if (j > 0 && dp[i][j] === dp[i][j - 1] + 1) {
      insertions++;
      j--;
    } else {
      deletions++;
      i--;
    }
  }

  return { distance: dp[m][n], insertions, deletions, substitutions };
}

export function evaluateSubmissionClient(
  referenceText: string,
  typedText: string,
  timeTakenSeconds: number,
  options: {
    targetWpm: number;
    accuracyWeight: number;
    speedWeight: number;
    evaluationMethod: string;
    backspaceCount?: number;
    deletedWords?: number;
  }
): AttemptMetrics {
  const refClean = referenceText.trim().replace(/\r\n/g, '\n');
  const typedClean = typedText.trim().replace(/\r\n/g, '\n');
  const safeTime = Math.max(1, timeTakenSeconds);
  const minutes = safeTime / 60;

  const { insertions, deletions, substitutions } = levenshteinCounts(refClean, typedClean);
  const refLen = refClean.length;
  const typedLen = typedClean.length;
  const correctCharacters = Math.max(0, refLen - deletions - substitutions);
  const incorrectCharacters = insertions + deletions + substitutions;

  const refWords = refClean.split(/\s+/).filter(Boolean);
  const typedWords = typedClean.split(/\s+/).filter(Boolean);

  let matchedWords = 0;
  let misspelledWords = 0;
  const pairLen = Math.min(refWords.length, typedWords.length);
  for (let i = 0; i < pairLen; i++) {
    if (refWords[i] === typedWords[i]) matchedWords++;
    else misspelledWords++;
  }
  const missingWords = Math.max(0, refWords.length - typedWords.length);
  const extraWords = Math.max(0, typedWords.length - refWords.length);

  const accuracy =
    refLen === 0 ? 100 : round2(Math.max(0, Math.min(100, (correctCharacters / refLen) * 100)));
  const grossWpm = round2(typedLen / 5 / minutes);
  const netWpm = round2(Math.max(0, correctCharacters / 5 / minutes));
  const completionPercentage =
    refLen === 0 ? 100 : round2(Math.min(100, (typedLen / refLen) * 100));

  const aiScore = round2(accuracy * 0.65 + Math.min(100, (netWpm / Math.max(1, options.targetWpm)) * 100) * 0.35);
  const finalScore = computeScoreByMethod(
    accuracy,
    netWpm,
    options.targetWpm,
    options.accuracyWeight,
    options.speedWeight,
    options.evaluationMethod,
    null,
    aiScore
  );

  return {
    id: uid(),
    grossWpm,
    netWpm,
    accuracy,
    referenceCharacters: refLen,
    typedCharacters: typedLen,
    correctCharacters,
    incorrectCharacters,
    insertions,
    deletions,
    substitutions,
    totalWords: refWords.length,
    matchedWords,
    misspelledWords,
    missingWords,
    extraWords,
    spellingMistakes: misspelledWords,
    backspaceCount: options.backspaceCount || 0,
    deletedWords: options.deletedWords || 0,
    evaluationMethod: options.evaluationMethod,
    aiScore,
    aiAnalysis: `Accuracy ${accuracy}% with ${netWpm} Net WPM across ${matchedWords}/${refWords.length} matched words.`,
    completionPercentage,
    timeTakenSeconds: round2(safeTime),
    finalScore,
  };
}

function enrichCompetition(comp: Competition): Competition {
  const attemptsByRound = (round: Round): RoundAttempt[] =>
    (round.attempts || []).map((a) => ({
      ...a,
      participant: comp.participants.find((p) => p.id === a.participantId),
    }));

  const rounds = [...comp.rounds]
    .sort((a, b) => a.roundNumber - b.roundNumber)
    .map((r) => ({ ...r, attempts: attemptsByRound(r) }));

  const participants = comp.participants.map((p) => ({
    ...p,
    attempts: rounds
      .flatMap((r) => r.attempts || [])
      .filter((a) => a.participantId === p.id),
    integrityEvents: (comp.integrityEvents || []).filter((e) => e.participantId === p.id),
  }));

  const integrityEvents = (comp.integrityEvents || []).map((e) => {
    const p = comp.participants.find((x) => x.id === e.participantId);
    return { ...e, participant: p ? { id: p.id, displayName: p.displayName } : undefined };
  });

  return {
    ...comp,
    rounds,
    participants,
    integrityEvents,
    _count: { participants: comp.participants.length },
  };
}

export function buildLeaderboard(comp: Competition): LeaderboardEntry[] {
  const totalRounds = comp.rounds.length || 1;
  const entries: LeaderboardEntry[] = comp.participants.map((p) => {
    const roundScores: Record<number, number> = {};
    const roundDetails: LeaderboardEntry['roundDetails'] = {};
    let completedRounds = 0;
    let totalScore = 0;
    let sumAcc = 0;
    let sumNet = 0;
    let sumGross = 0;
    let totalTimeTaken = 0;

    for (const r of comp.rounds) {
      const attempt = (r.attempts || []).find((a) => a.participantId === p.id && a.isSubmitted);
      if (attempt?.metrics) {
        completedRounds++;
        const m = attempt.metrics;
        roundScores[r.roundNumber] = m.finalScore;
        roundDetails[r.roundNumber] = {
          netWpm: m.netWpm,
          accuracy: m.accuracy,
          score: m.finalScore,
          rank: m.roundRank,
          correctWords: m.matchedWords,
          spellingMistakes: m.misspelledWords,
        };
        totalScore += m.finalScore;
        sumAcc += m.accuracy;
        sumNet += m.netWpm;
        sumGross += m.grossWpm;
        totalTimeTaken += m.timeTakenSeconds;
      }
    }

    return {
      participantId: p.id,
      displayName: p.displayName,
      participantNumber: p.participantNumber,
      isDisqualified: p.isDisqualified,
      disqualifyReason: p.disqualifyReason,
      isOnline: p.isOnline,
      completedRounds,
      totalRounds,
      totalScore: round2(totalScore),
      avgAccuracy: completedRounds ? round2(sumAcc / completedRounds) : 0,
      avgNetWpm: completedRounds ? round2(sumNet / completedRounds) : 0,
      avgGrossWpm: completedRounds ? round2(sumGross / completedRounds) : 0,
      totalTimeTaken: round2(totalTimeTaken),
      roundScores,
      roundDetails,
      integrityAlertsCount: (comp.integrityEvents || []).filter((e) => e.participantId === p.id).length,
      rank: 0,
    };
  });

  entries.sort((a, b) => {
    if (a.isDisqualified !== b.isDisqualified) return a.isDisqualified ? 1 : -1;
    if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
    if (b.avgAccuracy !== a.avgAccuracy) return b.avgAccuracy - a.avgAccuracy;
    if (b.avgNetWpm !== a.avgNetWpm) return b.avgNetWpm - a.avgNetWpm;
    return a.totalTimeTaken - b.totalTimeTaken;
  });

  entries.forEach((e, idx) => {
    e.rank = idx + 1;
  });
  return entries;
}

function buildHighlights(events: TypingReplayEvent[]): TypingHighlight[] {
  const highlights: TypingHighlight[] = [];
  if (!events.length) return highlights;
  let fastest = events[0];
  let maxBs = events[0];
  let prev = events[0];
  for (const ev of events) {
    if ((ev.wpm || 0) > (fastest.wpm || 0)) fastest = ev;
    if ((ev.backspaces || 0) > (maxBs.backspaces || 0)) maxBs = ev;
    if (ev.t - prev.t > 4000) {
      highlights.push({
        id: uid(),
        title: 'Long Pause',
        timestampMs: ev.t,
        type: 'LONG_PAUSE',
        description: `Paused for ${Math.round((ev.t - prev.t) / 1000)}s`,
      });
    }
    prev = ev;
  }
  if ((fastest.wpm || 0) > 0) {
    highlights.push({
      id: uid(),
      title: 'Fastest Moment',
      timestampMs: fastest.t,
      type: 'FASTEST_WPM',
      description: `Peaked at ${fastest.wpm} WPM`,
      wpm: fastest.wpm,
    });
  }
  if ((maxBs.backspaces || 0) > 0) {
    highlights.push({
      id: uid(),
      title: 'Correction Activity',
      timestampMs: maxBs.t,
      type: 'HIGH_BACKSPACE',
      description: `${maxBs.backspaces} total backspaces`,
    });
  }
  return highlights;
}

function addAudit(comp: Competition, action: string, details: string) {
  if (!comp.auditLogs) comp.auditLogs = [];
  comp.auditLogs.unshift({
    id: uid(),
    actor: 'HOST',
    action,
    details,
    timestamp: nowIso(),
  });
}

function getAuthUser(db: StandaloneDB, token: string | null): StoredUser | null {
  if (!token) return null;
  const userId = db.tokens[token];
  if (!userId) return null;
  return db.users.find((u) => u.id === userId) || null;
}

function publicUser(u: StoredUser): User {
  return { id: u.id, email: u.email, name: u.name, role: u.role };
}

export function buildStandaloneCsvDataUrl(compId: string): string {
  const db = loadStandaloneDB();
  const comp = db.competitions.find((c) => c.id === compId);
  if (!comp) return 'data:text/csv;charset=utf-8,';
  const lb = buildLeaderboard(comp);
  const header = ['Rank', 'Name', 'ID/Roll No', 'Completed Rounds', 'Total Score', 'Avg Accuracy %', 'Avg Net WPM', 'Time (s)', 'Disqualified'];
  const rows = lb.map((e) => [
    e.rank,
    `"${(e.displayName || '').replace(/"/g, '""')}"`,
    `"${(e.participantNumber || '').replace(/"/g, '""')}"`,
    `${e.completedRounds}/${e.totalRounds}`,
    e.totalScore,
    e.avgAccuracy,
    e.avgNetWpm,
    e.totalTimeTaken,
    e.isDisqualified ? 'YES' : 'NO',
  ]);
  const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
  return `data:text/csv;charset=utf-8,${encodeURIComponent(csv)}`;
}

export async function handleStandaloneRequest(
  endpoint: string,
  options: RequestInit = {},
  token: string | null = null
): Promise<any> {
  const db = loadStandaloneDB();
  const method = (options.method || 'GET').toUpperCase();
  const body = options.body ? JSON.parse(String(options.body)) : {};
  const path = endpoint.split('?')[0];

  const fail = (message: string) => {
    throw new Error(message);
  };

  // ── Network Info ──
  if (path === '/network-info') {
    if (method === 'POST') return { success: true, publicUrl: body.publicUrl || '' };
    return {
      lanIp: window.location.hostname,
      allIps: [],
      frontendPort: Number(window.location.port) || 443,
      backendPort: Number(window.location.port) || 443,
      publicUrl: `${window.location.origin}${(import.meta.env.BASE_URL || '/').replace(/\/+$/, '')}`,
    };
  }

  // ── Auth ──
  if (path === '/auth/login' && method === 'POST') {
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const user = db.users.find((u) => u.email.toLowerCase() === email);
    if (!user || user.password !== password) {
      fail('Invalid email or password (demo: admin@blindtyping.com / HostAdmin@2026)');
    }
    const newToken = `local_${uid()}`;
    db.tokens[newToken] = user!.id;
    saveStandaloneDB(db);
    return { token: newToken, user: publicUser(user!) };
  }

  if (path === '/auth/register' && method === 'POST') {
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const name = String(body.name || 'Host Admin').trim();
    if (!email || password.length < 6) fail('Valid email and password (min 6 chars) required.');
    if (db.users.some((u) => u.email.toLowerCase() === email)) {
      fail('An account with this email already exists.');
    }
    const user: StoredUser = { id: uid(), email, password, name, role: 'HOST' };
    const newToken = `local_${uid()}`;
    db.users.push(user);
    db.tokens[newToken] = user.id;
    saveStandaloneDB(db);
    return { token: newToken, user: publicUser(user) };
  }

  if (path === '/auth/me' && method === 'GET') {
    const user = getAuthUser(db, token);
    if (!user) fail('Session expired. Please sign in again.');
    return { user: publicUser(user!) };
  }

  // ── Competitions List / Create ──
  if (path === '/competitions' && method === 'GET') {
    return { competitions: db.competitions.map(enrichCompetition) };
  }

  if (path === '/competitions' && method === 'POST') {
    const user = getAuthUser(db, token) || db.users[0];
    const existingCodes = new Set(db.competitions.map((c) => c.roomCode));
    const roomCode = (body.roomCode ? String(body.roomCode).toUpperCase().trim() : '') || generateRoomCode(existingCodes);
    const compId = uid();
    const inputRounds: any[] =
      Array.isArray(body.rounds) && body.rounds.length > 0 ? body.rounds : SAMPLE_ROUND_PRESETS;
    const rounds: Round[] = inputRounds.map((r, idx) => ({
      id: uid(),
      competitionId: compId,
      roundNumber: r.roundNumber || idx + 1,
      title: r.title || `Round ${idx + 1}`,
      description: r.description || '',
      contentType: r.contentType || 'PARAGRAPH',
      referenceText: r.referenceText || SAMPLE_ROUND_PRESETS[idx % 3].referenceText,
      instructions: r.instructions || '',
      previewDurationSec: Number(r.previewDurationSec) || 30,
      typingDurationSec: Number(r.typingDurationSec) || 180,
      targetWpm: Number(r.targetWpm) || Number(body.targetWpm) || 50,
      accuracyWeight: Number(r.accuracyWeight) || Number(body.accuracyWeight) || 70,
      speedWeight: Number(r.speedWeight) || Number(body.speedWeight) || 30,
      difficultyLevel: r.difficultyLevel || 'MEDIUM',
      displayMode: r.displayMode || 'MEMORIZATION',
      scoringMethod: body.scoringMethod || 'WEIGHTED',
      status: 'PENDING',
      attempts: [],
    }));
    const comp: Competition = {
      id: compId,
      name: body.name || 'New Blind Typing Competition',
      description: body.description || '',
      roomCode,
      roomPassword: body.roomPassword || undefined,
      maxParticipants: Number(body.maxParticipants) || 20,
      scoringMethod: body.scoringMethod || 'WEIGHTED',
      evaluationMethod: body.evaluationMethod || 'STANDARD',
      accuracyWeight: Number(body.accuracyWeight) || 70,
      speedWeight: Number(body.speedWeight) || 30,
      targetWpm: Number(body.targetWpm) || 50,
      resultVisibility: body.resultVisibility || 'AFTER_ROUND',
      mode: body.mode || 'LIVE',
      status: 'WAITING',
      currentRoundNumber: 1,
      numberOfRounds: rounds.length,
      competitionDate: body.competitionDate,
      startTime: body.startTime,
      registrationStatus: body.registrationStatus || 'OPEN',
      requireApproval: Boolean(body.requireApproval),
      breakTimeSec: Number(body.breakTimeSec) || 30,
      countdownSec: Number(body.countdownSec) || 5,
      autoStartRounds: Boolean(body.autoStartRounds),
      hostId: user.id,
      rounds,
      participants: [],
      integrityEvents: [],
      auditLogs: [{ id: uid(), actor: 'HOST', action: 'CREATE_COMPETITION', details: `Created ${roomCode}`, timestamp: nowIso() }],
    };
    db.competitions.unshift(comp);
    saveStandaloneDB(db);
    return { competition: enrichCompetition(comp) };
  }

  // ── Attempt Details & Manual Score ──
  const attemptDetailsMatch = path.match(/^\/competitions\/attempt\/([^/]+)\/details$/);
  if (attemptDetailsMatch && method === 'GET') {
    const attemptId = attemptDetailsMatch[1];
    for (const comp of db.competitions) {
      for (const round of comp.rounds) {
        const attempt = (round.attempts || []).find((a) => a.id === attemptId);
        if (attempt) {
          const participant = comp.participants.find((p) => p.id === attempt.participantId);
          let replayEvents: TypingReplayEvent[] = [];
          try {
            replayEvents = attempt.replayData ? JSON.parse(attempt.replayData) : [];
          } catch {
            replayEvents = [];
          }
          return {
            attempt: {
              ...attempt,
              participant,
              round,
              replayEvents,
              highlights: buildHighlights(replayEvents),
            },
            referenceText: round.referenceText || '',
            replayEvents,
            highlights: buildHighlights(replayEvents),
            metrics: attempt.metrics,
          };
        }
      }
    }
    fail('Attempt not found');
  }

  const manualScoreMatch = path.match(/^\/competitions\/attempt\/([^/]+)\/manual-score$/);
  if (manualScoreMatch && method === 'POST') {
    const attemptId = manualScoreMatch[1];
    for (const comp of db.competitions) {
      for (const round of comp.rounds) {
        const attempt = (round.attempts || []).find((a) => a.id === attemptId);
        if (attempt?.metrics) {
          attempt.metrics.manualScore = Number(body.manualScore);
          attempt.metrics.manualScoreReason = body.reason || 'Host override';
          attempt.metrics.finalScore = Number(body.manualScore);
          attempt.metrics.evaluationMethod = 'MANUAL';
          saveStandaloneDB(db);
          return { success: true, metrics: attempt.metrics };
        }
      }
    }
    fail('Attempt not found');
  }

  // ── Single Competition Operations ──
  const compMatch = path.match(/^\/competitions\/([^/]+)(.*)$/);
  if (compMatch) {
    const compId = compMatch[1];
    const sub = compMatch[2] || '';
    const comp = db.competitions.find((c) => c.id === compId);
    if (!comp) fail('Competition not found');

    if (sub === '' && method === 'GET') {
      return { competition: enrichCompetition(comp!) };
    }
    if (sub === '' && method === 'PUT') {
      Object.assign(comp!, body);
      saveStandaloneDB(db);
      return { competition: enrichCompetition(comp!) };
    }
    if (sub === '' && method === 'DELETE') {
      db.competitions = db.competitions.filter((c) => c.id !== compId);
      saveStandaloneDB(db);
      return { success: true };
    }
    if (sub === '/duplicate' && method === 'POST') {
      const existingCodes = new Set(db.competitions.map((c) => c.roomCode));
      const newId = uid();
      const copy: Competition = {
        ...JSON.parse(JSON.stringify(comp)),
        id: newId,
        name: `${comp!.name} (Copy)`,
        roomCode: generateRoomCode(existingCodes),
        status: 'WAITING',
        currentRoundNumber: 1,
        participants: [],
        integrityEvents: [],
      };
      copy.rounds = copy.rounds.map((r) => ({ ...r, id: uid(), competitionId: newId, status: 'PENDING', attempts: [] }));
      db.competitions.unshift(copy);
      saveStandaloneDB(db);
      return { competition: enrichCompetition(copy) };
    }
    if (sub === '/leaderboard' && method === 'GET') {
      return { leaderboard: buildLeaderboard(comp!) };
    }
    if (sub === '/evaluation-method' && method === 'POST') {
      const evalMethod = String(body.evaluationMethod || 'STANDARD');
      comp!.evaluationMethod = evalMethod;
      for (const r of comp!.rounds) {
        for (const a of r.attempts || []) {
          if (a.metrics) {
            a.metrics.evaluationMethod = evalMethod;
            a.metrics.finalScore = computeScoreByMethod(
              a.metrics.accuracy,
              a.metrics.netWpm,
              r.targetWpm,
              r.accuracyWeight,
              r.speedWeight,
              evalMethod,
              a.metrics.manualScore,
              a.metrics.aiScore
            );
          }
        }
      }
      addAudit(comp!, 'EVALUATION_METHOD', `Changed to ${evalMethod}`);
      saveStandaloneDB(db);
      return { success: true, competition: enrichCompetition(comp!) };
    }
    if (sub === '/rounds' && method === 'POST') {
      const nextNum = comp!.rounds.length + 1;
      const newRound: Round = {
        id: uid(),
        competitionId: comp!.id,
        roundNumber: nextNum,
        title: body.title || `Round ${nextNum}`,
        description: body.description || '',
        contentType: body.contentType || 'PARAGRAPH',
        referenceText: body.referenceText || SAMPLE_ROUND_PRESETS[0].referenceText,
        instructions: body.instructions || '',
        previewDurationSec: Number(body.previewDurationSec) || 30,
        typingDurationSec: Number(body.typingDurationSec) || 180,
        targetWpm: Number(body.targetWpm) || comp!.targetWpm,
        accuracyWeight: Number(body.accuracyWeight) || comp!.accuracyWeight,
        speedWeight: Number(body.speedWeight) || comp!.speedWeight,
        difficultyLevel: body.difficultyLevel || 'MEDIUM',
        displayMode: body.displayMode || 'MEMORIZATION',
        status: 'PENDING',
        attempts: [],
      };
      comp!.rounds.push(newRound);
      comp!.numberOfRounds = comp!.rounds.length;
      addAudit(comp!, 'ADD_ROUND', `Added ${newRound.title}`);
      saveStandaloneDB(db);
      return { round: newRound, competition: enrichCompetition(comp!) };
    }
    const roundMatch = sub.match(/^\/rounds\/([^/]+)$/);
    if (roundMatch) {
      const roundId = roundMatch[1];
      if (method === 'PUT') {
        const round = comp!.rounds.find((r) => r.id === roundId);
        if (!round) fail('Round not found');
        Object.assign(round!, body);
        addAudit(comp!, 'EDIT_ROUND', `Edited ${round!.title}`);
        saveStandaloneDB(db);
        return { round, competition: enrichCompetition(comp!) };
      }
      if (method === 'DELETE') {
        comp!.rounds = comp!.rounds
          .filter((r) => r.id !== roundId)
          .map((r, idx) => ({ ...r, roundNumber: idx + 1 }));
        comp!.numberOfRounds = comp!.rounds.length;
        saveStandaloneDB(db);
        return { success: true, competition: enrichCompetition(comp!) };
      }
    }
    if (sub === '/disqualify' && method === 'POST') {
      const p = comp!.participants.find((x) => x.id === body.participantId);
      if (p) {
        p.isDisqualified = true;
        p.disqualifyReason = body.reason || 'Disqualified by host';
        addAudit(comp!, 'DISQUALIFY_PARTICIPANT', `${p.displayName}: ${p.disqualifyReason}`);
        saveStandaloneDB(db);
      }
      return { success: true };
    }
    if (sub === '/warn' && method === 'POST') {
      addAudit(comp!, 'WARN_PARTICIPANT', body.message || 'Warning issued');
      saveStandaloneDB(db);
      return { success: true };
    }
    const partStatusMatch = sub.match(/^\/participants\/([^/]+)\/status$/);
    if (partStatusMatch && method === 'PUT') {
      const p = comp!.participants.find((x) => x.id === partStatusMatch[1]);
      if (p) {
        p.approvalStatus = body.status;
        saveStandaloneDB(db);
      }
      return { success: true };
    }
    const partDelMatch = sub.match(/^\/participants\/([^/]+)$/);
    if (partDelMatch && method === 'DELETE') {
      comp!.participants = comp!.participants.filter((x) => x.id !== partDelMatch[1]);
      saveStandaloneDB(db);
      return { success: true };
    }
    if (sub === '/reset-attempt' && method === 'POST') {
      const round = comp!.rounds.find((r) => r.id === body.roundId);
      if (round?.attempts) {
        round.attempts = round.attempts.filter((a) => a.participantId !== body.participantId);
        saveStandaloneDB(db);
      }
      return { success: true };
    }
    const reviewMatch = sub.match(/^\/integrity\/([^/]+)\/review$/);
    if (reviewMatch && method === 'PUT') {
      const ev = (comp!.integrityEvents || []).find((e) => e.id === reviewMatch[1]);
      if (ev) {
        ev.hostReviewed = true;
        ev.hostNote = body.note || '';
        if (body.severity) ev.severity = body.severity;
        saveStandaloneDB(db);
      }
      return { success: true };
    }
    if (sub === '/passages' && method === 'GET') {
      return { passages: db.passages.filter((p) => !p.competitionId || p.competitionId === comp!.id) };
    }
    if (sub === '/passages' && method === 'POST') {
      const content = String(body.content || '');
      const passage: SavedPassage = {
        id: uid(),
        competitionId: comp!.id,
        title: body.title || 'Saved Passage',
        content,
        contentType: body.contentType || 'PARAGRAPH',
        difficulty: body.difficulty || 'MEDIUM',
        charCount: content.length,
        wordCount: content.trim().split(/\s+/).filter(Boolean).length,
        createdAt: nowIso(),
      };
      db.passages.unshift(passage);
      saveStandaloneDB(db);
      return { passage };
    }
    const passDelMatch = sub.match(/^\/passages\/([^/]+)$/);
    if (passDelMatch && method === 'DELETE') {
      db.passages = db.passages.filter((p) => p.id !== passDelMatch[1]);
      saveStandaloneDB(db);
      return { success: true };
    }
  }

  // ── Participant Endpoints ──
  const roomCheckMatch = path.match(/^\/participant\/room-check\/([^/]+)$/);
  if (roomCheckMatch && method === 'GET') {
    const code = roomCheckMatch[1].toUpperCase().trim();
    const comp = db.competitions.find((c) => c.roomCode === code);
    if (!comp) fail('Competition room not found. Try room code BLIND26.');
    return {
      room: {
        roomCode: comp!.roomCode,
        name: comp!.name,
        description: comp!.description,
        status: comp!.status,
        registrationStatus: comp!.registrationStatus,
        requiresPassword: Boolean(comp!.roomPassword),
        requiresApproval: comp!.requireApproval,
        maxParticipants: comp!.maxParticipants,
        currentParticipants: comp!.participants.length,
        numberOfRounds: comp!.rounds.length,
        isFull: comp!.participants.length >= comp!.maxParticipants,
      },
    };
  }

  if (path === '/participant/join' && method === 'POST') {
    const code = String(body.roomCode || '').toUpperCase().trim();
    const displayName = String(body.displayName || '').trim();
    const participantNumber = String(body.participantNumber || '').trim();
    if (!displayName || !participantNumber) fail('Name and Participant ID / Roll No are required.');
    const comp = db.competitions.find((c) => c.roomCode === code);
    if (!comp) fail('Competition room not found. Try room code BLIND26.');
    if (comp!.roomPassword && body.roomPassword !== comp!.roomPassword) {
      fail('Incorrect room password. Please ask the host for the correct password.');
    }
    let participant = comp!.participants.find((p) => p.displayName === displayName);
    if (participant) {
      participant.participantNumber = participantNumber;
      participant.isOnline = true;
      participant.lastSeenAt = nowIso();
    } else {
      participant = {
        id: uid(),
        competitionId: comp!.id,
        displayName,
        participantNumber,
        isDisqualified: false,
        approvalStatus: comp!.requireApproval ? 'PENDING' : 'APPROVED',
        isOnline: true,
        joinedAt: nowIso(),
        lastSeenAt: nowIso(),
        integrityEvents: [],
        attempts: [],
      };
      comp!.participants.push(participant);
    }
    saveStandaloneDB(db);
    broadcastStandaloneUpdate('participant:status_update', { roomCode: comp!.roomCode, participantId: participant.id });
    return {
      participant: {
        id: participant.id,
        displayName: participant.displayName,
        participantNumber: participant.participantNumber,
        isDisqualified: participant.isDisqualified,
        approvalStatus: participant.approvalStatus,
      },
      competition: enrichCompetition(comp!),
    };
  }

  const roomInfoMatch = path.match(/^\/participant\/room\/([^/]+)$/);
  if (roomInfoMatch && method === 'GET') {
    const code = roomInfoMatch[1].toUpperCase().trim();
    const comp = db.competitions.find((c) => c.roomCode === code);
    if (!comp) fail('Competition room not found. Try room code BLIND26.');
    return { competition: enrichCompetition(comp!) };
  }

  const attemptStatusMatch = path.match(/^\/participant\/attempt-status\/([^/]+)\/([^/]+)$/);
  if (attemptStatusMatch && method === 'GET') {
    const [, participantId, roundId] = attemptStatusMatch;
    for (const comp of db.competitions) {
      const round = comp.rounds.find((r) => r.id === roundId);
      if (round) {
        const attempt = (round.attempts || []).find((a) => a.participantId === participantId);
        if (attempt) {
          return {
            isSubmitted: attempt.isSubmitted,
            submittedText: attempt.submittedText,
            draftText: attempt.draftText,
            metrics: attempt.metrics,
          };
        }
      }
    }
    return { isSubmitted: false };
  }

  if (path === '/participant/draft' && method === 'POST') {
    const { participantId, roundId, draftText } = body;
    for (const comp of db.competitions) {
      const round = comp.rounds.find((r) => r.id === roundId);
      if (round) {
        if (!round.attempts) round.attempts = [];
        let attempt = round.attempts.find((a) => a.participantId === participantId);
        if (!attempt) {
          attempt = {
            id: uid(),
            participantId,
            roundId,
            draftText: draftText || '',
            isSubmitted: false,
          };
          round.attempts.push(attempt);
        } else {
          attempt.draftText = draftText || '';
        }
        saveStandaloneDB(db);
        return { success: true };
      }
    }
    return { success: true };
  }

  if (path === '/participant/submit' && method === 'POST') {
    const { participantId, roundId, typedText, timeTakenSeconds, replayData, backspaceCount, deletedWords } = body;
    for (const comp of db.competitions) {
      const round = comp.rounds.find((r) => r.id === roundId);
      if (round) {
        if (!round.attempts) round.attempts = [];
        let elapsed = Number(timeTakenSeconds);
        if (!elapsed || elapsed <= 0) {
          elapsed = round.startedAt
            ? Math.max(1, (Date.now() - new Date(round.startedAt).getTime()) / 1000)
            : 30;
        }
        const metrics = evaluateSubmissionClient(round.referenceText || '', typedText || '', elapsed, {
          targetWpm: round.targetWpm || comp.targetWpm,
          accuracyWeight: round.accuracyWeight || comp.accuracyWeight,
          speedWeight: round.speedWeight || comp.speedWeight,
          evaluationMethod: comp.evaluationMethod || 'STANDARD',
          backspaceCount: Number(backspaceCount) || 0,
          deletedWords: Number(deletedWords) || 0,
        });
        let attempt = round.attempts.find((a) => a.participantId === participantId);
        if (!attempt) {
          attempt = {
            id: uid(),
            participantId,
            roundId,
            submittedText: typedText || '',
            replayData,
            isSubmitted: true,
            submittedAt: nowIso(),
            timeTakenSeconds: metrics.timeTakenSeconds,
            metrics,
          };
          round.attempts.push(attempt);
        } else {
          attempt.submittedText = typedText || '';
          attempt.replayData = replayData;
          attempt.isSubmitted = true;
          attempt.submittedAt = nowIso();
          attempt.timeTakenSeconds = metrics.timeTakenSeconds;
          attempt.metrics = metrics;
        }
        saveStandaloneDB(db);
        broadcastStandaloneUpdate('participant:submission_received', {
          roomCode: comp.roomCode,
          participantId,
          roundId,
          metrics,
        });
        return { success: true, attempt, metrics };
      }
    }
    fail('Round not found for submission');
  }

  if (path === '/participant/integrity' && method === 'POST') {
    const comp = db.competitions.find((c) => c.id === body.competitionId);
    if (comp) {
      if (!comp.integrityEvents) comp.integrityEvents = [];
      const ev: IntegrityEvent = {
        id: uid(),
        participantId: body.participantId,
        roundId: body.roundId,
        eventType: body.eventType || 'TAB_SWITCH',
        severity: body.severity || 'WARNING',
        details: body.details,
        duration: body.duration,
        hostReviewed: false,
        timestamp: nowIso(),
      };
      comp.integrityEvents.unshift(ev);
      saveStandaloneDB(db);
      broadcastStandaloneUpdate('participant:status_update', { roomCode: comp.roomCode });
    }
    return { success: true };
  }

  fail(`Unsupported offline request: ${method} ${path}`);
}
