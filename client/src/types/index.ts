export interface User {
  id: string;
  email: string;
  name: string;
  role: string;
}

export interface Round {
  id: string;
  competitionId: string;
  roundNumber: number;
  title: string;
  description?: string;
  contentType: 'WORDS' | 'PARAGRAPH' | 'LETTER' | 'SENTENCES' | 'MIXED';
  referenceText?: string;
  instructions?: string;
  previewDurationSec: number;
  typingDurationSec: number;
  targetWpm: number;
  accuracyWeight: number;
  speedWeight: number;
  accuracyRequirement?: number;
  difficultyLevel: 'EASY' | 'MEDIUM' | 'HARD' | 'CUSTOM';
  displayMode: 'VISIBLE' | 'MEMORIZATION' | 'CUSTOM';
  scoringMethod?: string;
  status: 'PENDING' | 'PREVIEW' | 'RUNNING' | 'PAUSED' | 'COMPLETED';
  startedAt?: string;
  endsAt?: string;
  pausedRemainingSec?: number;
  attempts?: RoundAttempt[];
}

export interface AttemptMetrics {
  id: string;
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
  spellingMistakes?: number;
  backspaceCount?: number;
  deletedWords?: number;
  evaluationMethod?: string;
  manualScore?: number | null;
  manualScoreReason?: string | null;
  aiScore?: number | null;
  aiAnalysis?: string | null;
  completionPercentage: number;
  timeTakenSeconds: number;
  finalScore: number;
  roundRank?: number;
}

export interface TypingReplayEvent {
  t: number; // millisecond timestamp from round start
  type: 'type' | 'backspace' | 'delete' | 'paste' | 'pause';
  char?: string;
  textSnapshot: string;
  cursorPos?: number;
  wpm?: number;
  accuracy?: number;
  backspaces?: number;
}

export interface TypingHighlight {
  id: string;
  title: string;
  timestampMs: number;
  type: 'FASTEST_WPM' | 'FIRST_MISTAKE' | 'HIGH_BACKSPACE' | 'LONG_PAUSE' | 'SUBMISSION';
  description: string;
  wpm?: number;
}

export interface RoundAttempt {
  id: string;
  participantId: string;
  roundId: string;
  draftText?: string;
  submittedText?: string;
  replayData?: string;
  isSubmitted: boolean;
  submittedAt?: string;
  timeTakenSeconds?: number;
  metrics?: AttemptMetrics;
  participant?: Participant;
}

export interface IntegrityEvent {
  id: string;
  participantId: string;
  roundId?: string;
  eventType: 'TAB_SWITCH' | 'FOCUS_LOST' | 'PASTE_ATTEMPT' | 'COPY_ATTEMPT' | 'RECONNECT' | 'MULTI_SESSION' | 'RAPID_TYPING' | 'SUSPICIOUS_PATTERN';
  severity: 'INFO' | 'WARNING' | 'SUSPICIOUS' | 'CRITICAL';
  details?: string;
  duration?: number;
  hostReviewed: boolean;
  hostNote?: string;
  timestamp: string;
  participant?: { id: string; displayName: string };
}

export interface Participant {
  id: string;
  competitionId: string;
  displayName: string;
  participantNumber?: string;
  isDisqualified: boolean;
  disqualifyReason?: string;
  approvalStatus: 'PENDING' | 'APPROVED' | 'REJECTED' | 'BLOCKED';
  isOnline: boolean;
  lastSeenAt?: string;
  joinedAt?: string;
  integrityEvents?: IntegrityEvent[];
  attempts?: RoundAttempt[];
}

export interface Competition {
  id: string;
  name: string;
  description?: string;
  roomCode: string;
  roomPassword?: string;
  maxParticipants: number;
  scoringMethod: string;
  evaluationMethod?: string;
  accuracyWeight: number;
  speedWeight: number;
  targetWpm: number;
  resultVisibility: string;
  mode: string;
  status: 'DRAFT' | 'WAITING' | 'PREVIEW' | 'RUNNING' | 'PAUSED' | 'COMPLETED' | 'CANCELLED';
  currentRoundNumber: number;
  numberOfRounds: number;
  competitionDate?: string;
  startTime?: string;
  registrationStatus: 'OPEN' | 'CLOSED' | 'PAUSED';
  requireApproval: boolean;
  breakTimeSec: number;
  countdownSec: number;
  autoStartRounds: boolean;
  hostId: string;
  rounds: Round[];
  participants: Participant[];
  integrityEvents?: IntegrityEvent[];
  auditLogs?: Array<{
    id: string;
    actor: string;
    action: string;
    details?: string;
    timestamp: string;
  }>;
  _count?: {
    participants: number;
  };
}

export interface LeaderboardEntry {
  participantId: string;
  displayName: string;
  participantNumber?: string;
  isDisqualified: boolean;
  disqualifyReason?: string;
  isOnline: boolean;
  completedRounds: number;
  totalRounds: number;
  totalScore: number;
  avgAccuracy: number;
  avgNetWpm: number;
  avgGrossWpm: number;
  totalTimeTaken: number;
  roundScores: Record<number, number>;
  roundDetails?: Record<number, { netWpm: number; accuracy: number; score: number; rank?: number; correctWords?: number; spellingMistakes?: number }>;
  integrityAlertsCount: number;
  rank: number;
}

export interface SavedPassage {
  id: string;
  competitionId?: string;
  title: string;
  content: string;
  contentType: string;
  difficulty: string;
  charCount: number;
  wordCount: number;
  createdAt: string;
}

export interface RoomCheckResult {
  roomCode: string;
  name: string;
  description?: string;
  status: string;
  registrationStatus: string;
  requiresPassword: boolean;
  requiresApproval: boolean;
  maxParticipants: number;
  currentParticipants: number;
  numberOfRounds: number;
  competitionDate?: string;
  startTime?: string;
  isFull: boolean;
}
