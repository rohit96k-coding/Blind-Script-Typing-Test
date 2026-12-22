import { Server, Socket } from 'socket.io';
import { prisma } from '../lib/prisma.js';
import { getLeaderboardData, submitParticipantAttempt } from '../services/competitionService.js';

interface ActiveRoomTimer {
  intervalId?: NodeJS.Timeout;
  remainingSeconds: number;
  totalSeconds: number;
  phase: 'PREVIEW' | 'TYPING' | 'IDLE';
  roundId?: string;
}

const roomTimers: Map<string, ActiveRoomTimer> = new Map();

export function setupCompetitionSockets(io: Server) {
  io.on('connection', (socket: Socket) => {
    let currentRoomCode: string | null = null;
    let userRole: 'host' | 'participant' | 'projector' | null = null;
    let currentParticipantId: string | null = null;

    socket.on('join_room', async (data: {
      roomCode: string;
      role: 'host' | 'participant' | 'projector';
      participantId?: string;
      displayName?: string;
    }) => {
      const roomCode = data.roomCode.toUpperCase().trim();
      currentRoomCode = roomCode;
      userRole = data.role;
      currentParticipantId = data.participantId || null;

      socket.join(`competition:${roomCode}`);
      if (data.role === 'host') {
        socket.join(`host:${roomCode}`);
      }

      console.log(`[Socket] ${data.role} joined competition:${roomCode}`);

      if (data.role === 'participant' && data.participantId) {
        await prisma.participant.update({
          where: { id: data.participantId },
          data: { isOnline: true, socketId: socket.id, lastSeenAt: new Date() },
        }).catch(() => {});

        // Broadcast to host and projector that participant joined/reconnected
        io.to(`competition:${roomCode}`).emit('participant:status_update', {
          participantId: data.participantId,
          displayName: data.displayName,
          isOnline: true,
        });
      }

      // Send current timer status if any
      const timer = roomTimers.get(roomCode);
      if (timer && timer.phase !== 'IDLE') {
        socket.emit('round:timer_sync', {
          phase: timer.phase,
          remainingSeconds: timer.remainingSeconds,
          totalSeconds: timer.totalSeconds,
          roundId: timer.roundId,
        });
      }
    });

    // Host starts preview phase
    socket.on('host:start_preview', async ({ roomCode, roundId }: { roomCode: string; roundId: string }) => {
      try {
        const round = await prisma.round.findUnique({
          where: { id: roundId },
          include: { competition: true },
        });

        if (!round) return;

        // Clear any previous timer
        const existingTimer = roomTimers.get(roomCode);
        if (existingTimer?.intervalId) clearInterval(existingTimer.intervalId);

        await prisma.round.update({
          where: { id: roundId },
          data: { status: 'PREVIEW' },
        });
        await prisma.competition.update({
          where: { id: round.competitionId },
          data: { status: 'PREVIEW', currentRoundNumber: round.roundNumber },
        });

        await prisma.auditLog.create({
          data: {
            competitionId: round.competitionId,
            actor: 'HOST',
            action: 'START_PREVIEW',
            details: `Started preview phase for Round #${round.roundNumber} (${round.previewDurationSec}s)`,
          },
        });

        let remaining = round.previewDurationSec;
        const total = round.previewDurationSec;

        const timerState: ActiveRoomTimer = {
          remainingSeconds: remaining,
          totalSeconds: total,
          phase: 'PREVIEW',
          roundId,
        };

        // Broadcast preview start with reference passage
        // For VISIBLE display mode, passage will stay visible during typing
        io.to(`competition:${roomCode}`).emit('round:preview_started', {
          id: round.id,
          roundId: round.id,
          roundNumber: round.roundNumber,
          title: round.title,
          referenceText: round.referenceText,
          instructions: round.instructions,
          previewDurationSec: round.previewDurationSec,
          typingDurationSec: round.typingDurationSec,
          displayMode: round.displayMode,
          difficultyLevel: round.difficultyLevel,
        });

        // Set projector to preview
        io.to(`competition:${roomCode}`).emit('projector:mode_changed', { mode: 'preview' });

        timerState.intervalId = setInterval(async () => {
          remaining--;
          timerState.remainingSeconds = remaining;

          io.to(`competition:${roomCode}`).emit('round:timer_tick', {
            phase: 'PREVIEW',
            remainingSeconds: remaining,
            totalSeconds: total,
          });

          if (remaining <= 0) {
            clearInterval(timerState.intervalId);
            timerState.phase = 'IDLE';

            // Broadcast reference text removal immediately
            io.to(`competition:${roomCode}`).emit('round:preview_ended', { roundId });

            // Seamless auto-transition into Blind Typing after a 2-second buffer!
            setTimeout(() => {
              startTypingPhase(roomCode, roundId);
            }, 2000);
          }
        }, 1000);

        roomTimers.set(roomCode, timerState);
      } catch (err) {
        console.error('Error starting preview:', err);
      }
    });

    // Reusable function to start the blind typing phase
    const startTypingPhase = async (roomCode: string, roundId: string) => {
      try {
        const round = await prisma.round.findUnique({
          where: { id: roundId },
          include: { competition: true },
        });

        if (!round) return;

        const existingTimer = roomTimers.get(roomCode);
        if (existingTimer?.intervalId) clearInterval(existingTimer.intervalId);

        const now = new Date();
        const endsAt = new Date(now.getTime() + round.typingDurationSec * 1000);

        await prisma.round.update({
          where: { id: roundId },
          data: {
            status: 'RUNNING',
            startedAt: now,
            endsAt,
          },
        });
        await prisma.competition.update({
          where: { id: round.competitionId },
          data: { status: 'RUNNING' },
        });

        await prisma.auditLog.create({
          data: {
            competitionId: round.competitionId,
            actor: 'HOST',
            action: 'START_TYPING',
            details: `Started official typing phase for Round #${round.roundNumber} (${round.typingDurationSec}s)`,
          },
        });

        let remaining = round.typingDurationSec;
        const total = round.typingDurationSec;

        const timerState: ActiveRoomTimer = {
          remainingSeconds: remaining,
          totalSeconds: total,
          phase: 'TYPING',
          roundId,
        };

        // Build typing started payload
        // For VISIBLE display mode, include the reference text in the typing phase
        const typingPayload: any = {
          id: round.id,
          roundId: round.id,
          roundNumber: round.roundNumber,
          title: round.title,
          typingDurationSec: round.typingDurationSec,
          startedAt: now.toISOString(),
          endsAt: endsAt.toISOString(),
          displayMode: round.displayMode,
        };

        // In VISIBLE mode, include reference text during typing
        if (round.displayMode === 'VISIBLE') {
          typingPayload.referenceText = round.referenceText;
        }

        io.to(`competition:${roomCode}`).emit('round:typing_started', typingPayload);

        io.to(`competition:${roomCode}`).emit('projector:mode_changed', { mode: 'typing' });

        timerState.intervalId = setInterval(async () => {
          remaining--;
          timerState.remainingSeconds = remaining;

          io.to(`competition:${roomCode}`).emit('round:timer_tick', {
            phase: 'TYPING',
            remainingSeconds: remaining,
            totalSeconds: total,
          });

          if (remaining <= 0) {
            clearInterval(timerState.intervalId);
            timerState.phase = 'IDLE';

            // Server-authoritative time expiry: Stop round and force submit
            await prisma.round.update({
              where: { id: roundId },
              data: { status: 'COMPLETED' },
            });
            await prisma.competition.update({
              where: { id: round.competitionId },
              data: { status: 'WAITING' },
            });

            io.to(`competition:${roomCode}`).emit('round:time_expired', { roundId });
            io.to(`competition:${roomCode}`).emit('projector:mode_changed', { mode: 'results' });
          }
        }, 1000);

        roomTimers.set(roomCode, timerState);
      } catch (err) {
        console.error('Error starting typing:', err);
      }
    };

    // Host manually triggers typing phase
    socket.on('host:start_typing', ({ roomCode, roundId }: { roomCode: string; roundId: string }) => {
      startTypingPhase(roomCode, roundId);
    });

    // Host pauses round
    socket.on('host:pause_round', async ({ roomCode, roundId }: { roomCode: string; roundId: string }) => {
      try {
        const timer = roomTimers.get(roomCode);
        if (timer?.intervalId) {
          clearInterval(timer.intervalId);
        }

        const round = await prisma.round.update({
          where: { id: roundId },
          data: {
            status: 'PAUSED',
            pausedRemainingSec: timer?.remainingSeconds || 0,
          },
        });

        await prisma.auditLog.create({
          data: {
            competitionId: round.competitionId,
            actor: 'HOST',
            action: 'PAUSE_ROUND',
            details: `Paused Round #${round.roundNumber} with ${timer?.remainingSeconds || 0}s remaining`,
          },
        });

        io.to(`competition:${roomCode}`).emit('round:paused', {
          roundId,
          remainingSeconds: timer?.remainingSeconds || 0,
        });
      } catch (err) {
        console.error('Error pausing round:', err);
      }
    });

    // Host resumes round
    socket.on('host:resume_round', async ({ roomCode, roundId }: { roomCode: string; roundId: string }) => {
      try {
        const round = await prisma.round.findUnique({ where: { id: roundId } });
        if (!round) return;

        let remaining = round.pausedRemainingSec || round.typingDurationSec;
        const total = round.typingDurationSec;
        const now = new Date();
        const endsAt = new Date(now.getTime() + remaining * 1000);

        await prisma.round.update({
          where: { id: roundId },
          data: {
            status: 'RUNNING',
            endsAt,
            pausedRemainingSec: null,
          },
        });

        await prisma.auditLog.create({
          data: {
            competitionId: round.competitionId,
            actor: 'HOST',
            action: 'RESUME_ROUND',
            details: `Resumed Round #${round.roundNumber} with ${remaining}s remaining`,
          },
        });

        const timerState: ActiveRoomTimer = {
          remainingSeconds: remaining,
          totalSeconds: total,
          phase: 'TYPING',
          roundId,
        };

        io.to(`competition:${roomCode}`).emit('round:resumed', {
          roundId,
          remainingSeconds: remaining,
          totalSeconds: total,
        });

        timerState.intervalId = setInterval(async () => {
          remaining--;
          timerState.remainingSeconds = remaining;

          io.to(`competition:${roomCode}`).emit('round:timer_tick', {
            phase: 'TYPING',
            remainingSeconds: remaining,
            totalSeconds: total,
          });

          if (remaining <= 0) {
            clearInterval(timerState.intervalId);
            timerState.phase = 'IDLE';

            await prisma.round.update({
              where: { id: roundId },
              data: { status: 'COMPLETED' },
            });

            io.to(`competition:${roomCode}`).emit('round:time_expired', { roundId });
            io.to(`competition:${roomCode}`).emit('projector:mode_changed', { mode: 'results' });
          }
        }, 1000);

        roomTimers.set(roomCode, timerState);
      } catch (err) {
        console.error('Error resuming round:', err);
      }
    });

    // Host stops round early
    socket.on('host:stop_round', async ({ roomCode, roundId }: { roomCode: string; roundId: string }) => {
      try {
        const timer = roomTimers.get(roomCode);
        if (timer?.intervalId) clearInterval(timer.intervalId);
        if (timer) timer.phase = 'IDLE';

        const round = await prisma.round.update({
          where: { id: roundId },
          data: { status: 'COMPLETED' },
        });

        await prisma.auditLog.create({
          data: {
            competitionId: round.competitionId,
            actor: 'HOST',
            action: 'STOP_ROUND',
            details: `Manually stopped Round #${round.roundNumber}`,
          },
        });

        io.to(`competition:${roomCode}`).emit('round:stopped', { roundId });
        io.to(`competition:${roomCode}`).emit('projector:mode_changed', { mode: 'results' });
      } catch (err) {
        console.error('Error stopping round:', err);
      }
    });

    // Host extends time on active round
    socket.on('host:extend_time', async ({ roomCode, roundId, additionalSeconds }: { roomCode: string; roundId: string; additionalSeconds: number }) => {
      try {
        const timer = roomTimers.get(roomCode);
        if (!timer || timer.phase !== 'TYPING') return;

        timer.remainingSeconds += additionalSeconds;
        timer.totalSeconds += additionalSeconds;

        const round = await prisma.round.findUnique({ where: { id: roundId } });
        if (round) {
          const newEndsAt = new Date(Date.now() + timer.remainingSeconds * 1000);
          await prisma.round.update({
            where: { id: roundId },
            data: { endsAt: newEndsAt },
          });

          await prisma.auditLog.create({
            data: {
              competitionId: round.competitionId,
              actor: 'HOST',
              action: 'EXTEND_TIME',
              details: `Extended Round #${round.roundNumber} by ${additionalSeconds}s (${timer.remainingSeconds}s remaining)`,
            },
          });
        }

        io.to(`competition:${roomCode}`).emit('round:time_extended', {
          roundId,
          additionalSeconds,
          newRemainingSeconds: timer.remainingSeconds,
          newTotalSeconds: timer.totalSeconds,
        });
      } catch (err) {
        console.error('Error extending time:', err);
      }
    });

    // Host advances round
    socket.on('host:advance_round', async ({ roomCode, nextRoundNumber }: { roomCode: string; nextRoundNumber: number }) => {
      try {
        const comp = await prisma.competition.update({
          where: { roomCode },
          data: { currentRoundNumber: nextRoundNumber, status: 'WAITING' },
        });

        await prisma.auditLog.create({
          data: {
            competitionId: comp.id,
            actor: 'HOST',
            action: 'ADVANCE_ROUND',
            details: `Advanced competition to Round #${nextRoundNumber}`,
          },
        });

        io.to(`competition:${roomCode}`).emit('competition:round_advanced', {
          currentRoundNumber: nextRoundNumber,
        });
        io.to(`competition:${roomCode}`).emit('projector:mode_changed', { mode: 'lobby' });
      } catch (err) {
        console.error('Error advancing round:', err);
      }
    });

    // Host completes competition
    socket.on('host:complete_competition', async ({ roomCode }: { roomCode: string }) => {
      try {
        const timer = roomTimers.get(roomCode);
        if (timer?.intervalId) clearInterval(timer.intervalId);
        if (timer) timer.phase = 'IDLE';

        const comp = await prisma.competition.update({
          where: { roomCode },
          data: { status: 'COMPLETED' },
        });

        await prisma.auditLog.create({
          data: {
            competitionId: comp.id,
            actor: 'HOST',
            action: 'COMPLETE_COMPETITION',
            details: `Competition "${comp.name}" marked as completed`,
          },
        });

        io.to(`competition:${roomCode}`).emit('competition:completed', {
          competitionId: comp.id,
        });
        io.to(`competition:${roomCode}`).emit('projector:mode_changed', { mode: 'results' });
      } catch (err) {
        console.error('Error completing competition:', err);
      }
    });

    // Host warns participant
    socket.on('host:warn_participant', async ({ roomCode, participantId, message }: { roomCode: string; participantId: string; message: string }) => {
      try {
        // Find participant socket
        const participant = await prisma.participant.findUnique({
          where: { id: participantId },
        });

        if (participant?.socketId) {
          io.to(participant.socketId).emit('participant:warning', {
            message: message || 'You have received an official warning from the host.',
            timestamp: new Date().toISOString(),
          });
        }

        // Also emit to host dashboard for confirmation
        io.to(`host:${roomCode}`).emit('host:warning_sent', {
          participantId,
          message,
        });
      } catch (err) {
        console.error('Error warning participant:', err);
      }
    });

    // Host sets projector display mode
    socket.on('host:set_display_mode', ({ roomCode, mode }: { roomCode: string; mode: string }) => {
      io.to(`competition:${roomCode}`).emit('projector:mode_changed', { mode });
    });

    // Participant sends real-time progress update (word count, chars, estimated %)
    socket.on('participant:typing_progress', (data: {
      roomCode: string;
      participantId: string;
      displayName: string;
      typedLength: number;
      wordsCount: number;
      progressPct: number;
    }) => {
      // Forward to host and projector
      io.to(`host:${data.roomCode}`).emit('participant:progress_update', data);
      io.to(`competition:${data.roomCode}`).emit('projector:participant_progress', {
        participantId: data.participantId,
        displayName: data.displayName,
        progressPct: data.progressPct,
        wordsCount: data.wordsCount,
      });
    });

    // Participant sends comprehensive live spectator typing stream (Feature 1 & 2)
    socket.on('participant:live_typing', (data: {
      roomCode: string;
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
      status: 'Typing' | 'Paused' | 'Completed';
    }) => {
      // Stream directly to host rooms for live monitoring & BGMI-style spectator view
      io.to(`host:${data.roomCode}`).emit('participant:live_typing_update', data);
      io.to(`competition:${data.roomCode}`).emit('projector:participant_progress', {
        participantId: data.participantId,
        displayName: data.displayName,
        progressPct: data.progressPct,
        wordsCount: data.wordsCount,
      });
    });

    // Participant submitted
    socket.on('participant:submitted', async (data: {
      roomCode: string;
      participantId: string;
      displayName: string;
      roundId: string;
      metrics?: any;
    }) => {
      io.to(`host:${data.roomCode}`).emit('participant:submission_received', data);
      io.to(`competition:${data.roomCode}`).emit('projector:participant_submitted', {
        participantId: data.participantId,
        displayName: data.displayName,
      });

      // Push updated leaderboard
      const comp = await prisma.competition.findUnique({ where: { roomCode: data.roomCode } });
      if (comp) {
        const lb = await getLeaderboardData(comp.id);
        io.to(`competition:${data.roomCode}`).emit('competition:leaderboard_update', lb);
      }
    });

    // Participant acknowledges warning
    socket.on('participant:acknowledge_warning', ({ roomCode, participantId }: { roomCode: string; participantId: string }) => {
      io.to(`host:${roomCode}`).emit('participant:warning_acknowledged', {
        participantId,
        timestamp: new Date().toISOString(),
      });
    });

    // Disconnect
    socket.on('disconnect', async () => {
      if (userRole === 'participant' && currentParticipantId && currentRoomCode) {
        await prisma.participant.update({
          where: { id: currentParticipantId },
          data: { isOnline: false, lastSeenAt: new Date() },
        }).catch(() => {});

        io.to(`competition:${currentRoomCode}`).emit('participant:status_update', {
          participantId: currentParticipantId,
          isOnline: false,
        });
      }
    });
  });
}
