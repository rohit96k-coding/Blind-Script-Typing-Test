import { buildLeaderboard, loadStandaloneDB, saveStandaloneDB } from './standaloneStore.js';

type Listener = (...args: any[]) => void;

const CHANNEL_NAME = 'blind_typing_live_channel';

/**
 * Browser-side Socket.IO compatible event bus backed by BroadcastChannel + localStorage.
 * Lets Host Portal, Participant View, and Projector Screen sync live across tabs
 * when hosted statically on GitHub Pages without a Node/Express backend.
 */
class StandaloneSocket {
  private listeners = new Map<string, Set<Listener>>();
  private channel: BroadcastChannel | null = null;
  private timerHandle: number | null = null;
  private timerState: {
    roomCode: string;
    roundId: string;
    phase: 'PREVIEW' | 'TYPING';
    remainingSeconds: number;
    totalSeconds: number;
    paused: boolean;
  } | null = null;

  constructor() {
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      this.channel = new BroadcastChannel(CHANNEL_NAME);
      this.channel.onmessage = (event) => {
        const msg = event.data;
        if (msg && typeof msg.type === 'string') {
          this.dispatchLocal(msg.type, msg.payload);
        }
      };
    }
  }

  on(event: string, fn: Listener): this {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set());
    this.listeners.get(event)!.add(fn);
    return this;
  }

  off(event: string, fn?: Listener): this {
    if (!fn) {
      this.listeners.delete(event);
    } else {
      this.listeners.get(event)?.delete(fn);
    }
    return this;
  }

  private dispatchLocal(event: string, payload?: any): void {
    const set = this.listeners.get(event);
    if (!set) return;
    set.forEach((fn) => {
      try {
        fn(payload);
      } catch (err) {
        console.error('StandaloneSocket listener error:', err);
      }
    });
  }

  private broadcast(event: string, payload?: any): void {
    this.dispatchLocal(event, payload);
    this.channel?.postMessage({ type: event, payload, ts: Date.now() });
  }

  private stopTimer(): void {
    if (this.timerHandle !== null) {
      window.clearInterval(this.timerHandle);
      this.timerHandle = null;
    }
  }

  private startTimerLoop(): void {
    this.stopTimer();
    this.timerHandle = window.setInterval(() => {
      if (!this.timerState || this.timerState.paused) return;
      this.timerState.remainingSeconds = Math.max(0, this.timerState.remainingSeconds - 1);
      this.broadcast('round:timer_tick', {
        roomCode: this.timerState.roomCode,
        phase: this.timerState.phase,
        remainingSeconds: this.timerState.remainingSeconds,
        totalSeconds: this.timerState.totalSeconds,
      });

      if (this.timerState.remainingSeconds <= 0) {
        const finished = { ...this.timerState };
        this.stopTimer();
        if (finished.phase === 'PREVIEW') {
          this.broadcast('round:preview_ended', { roomCode: finished.roomCode, roundId: finished.roundId });
          this.beginTyping(finished.roomCode, finished.roundId);
        } else {
          this.timerState = null;
          this.broadcast('round:time_expired', { roomCode: finished.roomCode, roundId: finished.roundId });
        }
      }
    }, 1000);
  }

  private beginTyping(roomCode: string, roundId: string): void {
    const db = loadStandaloneDB();
    const comp = db.competitions.find((c) => c.roomCode === roomCode);
    const round = comp?.rounds.find((r) => r.id === roundId);
    if (!comp || !round) return;

    round.status = 'RUNNING';
    round.startedAt = new Date().toISOString();
    round.endsAt = new Date(Date.now() + round.typingDurationSec * 1000).toISOString();
    comp.status = 'RUNNING';
    saveStandaloneDB(db);

    this.timerState = {
      roomCode,
      roundId,
      phase: 'TYPING',
      remainingSeconds: round.typingDurationSec,
      totalSeconds: round.typingDurationSec,
      paused: false,
    };

    this.broadcast('round:typing_started', {
      ...round,
      roundId: round.id,
      roomCode,
    });
    this.broadcast('projector:mode_changed', { mode: 'typing', roomCode });
    this.startTimerLoop();
  }

  emit(event: string, payload: any = {}): this {
    const roomCode = String(payload.roomCode || '').toUpperCase().trim();

    switch (event) {
      case 'join_room': {
        this.broadcast('participant:status_update', { roomCode, role: payload.role });
        break;
      }

      case 'host:start_preview': {
        const db = loadStandaloneDB();
        const comp = db.competitions.find((c) => c.roomCode === roomCode);
        const round = comp?.rounds.find((r) => r.id === payload.roundId);
        if (!comp || !round) break;
        round.status = 'PREVIEW';
        comp.status = 'PREVIEW';
        saveStandaloneDB(db);

        this.timerState = {
          roomCode,
          roundId: round.id,
          phase: 'PREVIEW',
          remainingSeconds: round.previewDurationSec,
          totalSeconds: round.previewDurationSec,
          paused: false,
        };
        this.broadcast('round:preview_started', { ...round, roundId: round.id, roomCode });
        this.broadcast('projector:mode_changed', { mode: 'preview', roomCode });
        this.startTimerLoop();
        break;
      }

      case 'host:start_typing': {
        this.beginTyping(roomCode, payload.roundId);
        break;
      }

      case 'host:pause_round': {
        if (this.timerState) this.timerState.paused = true;
        const db = loadStandaloneDB();
        const comp = db.competitions.find((c) => c.roomCode === roomCode);
        const round = comp?.rounds.find((r) => r.id === payload.roundId);
        if (comp && round) {
          round.status = 'PAUSED';
          comp.status = 'PAUSED';
          saveStandaloneDB(db);
        }
        this.broadcast('round:paused', { roomCode, roundId: payload.roundId });
        break;
      }

      case 'host:resume_round': {
        if (this.timerState) this.timerState.paused = false;
        const db = loadStandaloneDB();
        const comp = db.competitions.find((c) => c.roomCode === roomCode);
        const round = comp?.rounds.find((r) => r.id === payload.roundId);
        if (comp && round) {
          const isPreview = this.timerState?.phase === 'PREVIEW';
          round.status = isPreview ? 'PREVIEW' : 'RUNNING';
          comp.status = isPreview ? 'PREVIEW' : 'RUNNING';
          saveStandaloneDB(db);
        }
        this.broadcast('round:resumed', { roomCode, roundId: payload.roundId });
        break;
      }

      case 'host:stop_round': {
        this.stopTimer();
        this.timerState = null;
        const db = loadStandaloneDB();
        const comp = db.competitions.find((c) => c.roomCode === roomCode);
        const round = comp?.rounds.find((r) => r.id === payload.roundId);
        if (comp && round) {
          round.status = 'COMPLETED';
          comp.status = 'WAITING';
          saveStandaloneDB(db);
          this.broadcast('competition:leaderboard_update', {
            roomCode,
            leaderboard: buildLeaderboard(comp),
          });
        }
        this.broadcast('round:stopped', { roomCode, roundId: payload.roundId });
        this.broadcast('projector:mode_changed', { mode: 'leaderboard', roomCode });
        break;
      }

      case 'host:extend_time': {
        const extra = Number(payload.additionalSeconds) || 30;
        if (this.timerState) {
          this.timerState.remainingSeconds += extra;
          this.timerState.totalSeconds += extra;
          this.broadcast('round:timer_tick', {
            roomCode,
            phase: this.timerState.phase,
            remainingSeconds: this.timerState.remainingSeconds,
            totalSeconds: this.timerState.totalSeconds,
          });
        }
        this.broadcast('round:time_extended', { roomCode, additionalSeconds: extra });
        break;
      }

      case 'host:advance_round': {
        this.stopTimer();
        this.timerState = null;
        const db = loadStandaloneDB();
        const comp = db.competitions.find((c) => c.roomCode === roomCode);
        if (comp) {
          comp.currentRoundNumber = Number(payload.nextRoundNumber) || comp.currentRoundNumber + 1;
          comp.status = 'WAITING';
          saveStandaloneDB(db);
        }
        this.broadcast('competition:round_advanced', {
          roomCode,
          currentRoundNumber: comp?.currentRoundNumber || payload.nextRoundNumber,
        });
        this.broadcast('projector:mode_changed', { mode: 'waiting', roomCode });
        break;
      }

      case 'host:complete_competition': {
        this.stopTimer();
        this.timerState = null;
        const db = loadStandaloneDB();
        const comp = db.competitions.find((c) => c.roomCode === roomCode);
        if (comp) {
          comp.status = 'COMPLETED';
          saveStandaloneDB(db);
          this.broadcast('competition:leaderboard_update', {
            roomCode,
            leaderboard: buildLeaderboard(comp),
          });
        }
        this.broadcast('competition:completed', { roomCode });
        this.broadcast('projector:mode_changed', { mode: 'championship', roomCode });
        break;
      }

      case 'host:warn_participant': {
        this.broadcast('participant:warning', {
          roomCode,
          participantId: payload.participantId,
          message: payload.message || 'Please focus on the competition screen.',
        });
        break;
      }

      case 'participant:live_typing': {
        this.broadcast('participant:live_typing_update', payload);
        this.broadcast('projector:participant_progress', {
          participantId: payload.participantId,
          wordsCount: payload.wordsCount || 0,
          progressPct: payload.progressPct || 0,
        });
        break;
      }

      case 'participant:submitted': {
        const db = loadStandaloneDB();
        const comp = db.competitions.find((c) => c.roomCode === roomCode);
        this.broadcast('participant:submission_received', payload);
        this.broadcast('projector:participant_submitted', payload);
        if (comp) {
          this.broadcast('competition:leaderboard_update', {
            roomCode,
            leaderboard: buildLeaderboard(comp),
          });
        }
        break;
      }

      default:
        this.broadcast(event, payload);
        break;
    }

    return this;
  }
}

export const standaloneSocket = new StandaloneSocket();
