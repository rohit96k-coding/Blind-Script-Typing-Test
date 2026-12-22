import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { submitParticipantAttempt } from '../services/competitionService.js';

const router = Router();

const joinSchema = z.object({
  roomCode: z.string().min(3).max(10),
  displayName: z.string().min(2, 'Name must be at least 2 characters').max(40),
  participantNumber: z.string().min(1, 'Participant ID / Roll No is required').max(40),
  roomPassword: z.string().optional(),
});

// Participant joins competition
router.post('/join', async (req: Request, res: Response) => {
  try {
    const { roomCode, displayName, participantNumber, roomPassword } = joinSchema.parse(req.body);

    const competition = await prisma.competition.findUnique({
      where: { roomCode: roomCode.toUpperCase().trim() },
      include: {
        _count: { select: { participants: true } },
      },
    });

    if (!competition) {
      return res.status(404).json({ error: 'Competition room not found. Please check your room code.' });
    }

    if (competition.status === 'COMPLETED' || competition.status === 'CANCELLED') {
      return res.status(400).json({ error: 'This competition has already concluded.' });
    }

    // Check registration status
    if (competition.registrationStatus === 'CLOSED') {
      return res.status(400).json({ error: 'Registration for this competition is currently closed.' });
    }

    if (competition.registrationStatus === 'PAUSED') {
      return res.status(400).json({ error: 'Registration for this competition is temporarily paused. Please try again later.' });
    }

    // Check room password if set
    if (competition.roomPassword) {
      if (!roomPassword || roomPassword !== competition.roomPassword) {
        return res.status(401).json({ error: 'Incorrect room password. Please ask the host for the correct password.', requiresPassword: true });
      }
    }

    // Check if Participant ID is already used by another participant in this competition
    const trimmedId = participantNumber.trim();
    const trimmedName = displayName.trim();

    const existingWithId = await prisma.participant.findFirst({
      where: {
        competitionId: competition.id,
        participantNumber: trimmedId,
        displayName: { not: trimmedName },
      },
    });

    if (existingWithId) {
      return res.status(400).json({
        error: `Participant ID "${trimmedId}" is already registered by another participant (${existingWithId.displayName}). Please enter your unique ID.`,
      });
    }

    // Check or upsert participant (atomic operation to prevent race conditions & double-click P2002 errors)
    const initialApproval = competition.requireApproval ? 'PENDING' : 'APPROVED';

    if (competition._count.participants >= competition.maxParticipants) {
      // Check if participant already exists in the room before rejecting for capacity
      const existing = await prisma.participant.findUnique({
        where: {
          competitionId_displayName: {
            competitionId: competition.id,
            displayName: trimmedName,
          },
        },
      });
      if (!existing) {
        return res.status(400).json({ error: `Room is at full capacity (${competition.maxParticipants} participants max).` });
      }
    }

    const participant = await prisma.participant.upsert({
      where: {
        competitionId_displayName: {
          competitionId: competition.id,
          displayName: trimmedName,
        },
      },
      update: {
        participantNumber: trimmedId,
        isOnline: true,
        lastSeenAt: new Date(),
      },
      create: {
        competitionId: competition.id,
        displayName: trimmedName,
        participantNumber: trimmedId,
        isOnline: true,
        approvalStatus: initialApproval,
      },
    });

    // Check approval status
    if (participant.approvalStatus === 'REJECTED') {
      return res.status(403).json({ error: 'Your registration has been rejected by the host.' });
    }

    if (participant.approvalStatus === 'BLOCKED') {
      return res.status(403).json({ error: 'You have been blocked from this competition.' });
    }

    return res.json({
      participant: {
        id: participant.id,
        displayName: participant.displayName,
        participantNumber: participant.participantNumber,
        isDisqualified: participant.isDisqualified,
        approvalStatus: participant.approvalStatus,
      },
      competition: {
        id: competition.id,
        name: competition.name,
        description: competition.description,
        roomCode: competition.roomCode,
        status: competition.status,
        currentRoundNumber: competition.currentRoundNumber,
        numberOfRounds: competition.numberOfRounds,
        resultVisibility: competition.resultVisibility,
        hasPassword: !!competition.roomPassword,
        requireApproval: competition.requireApproval,
      },
    });
  } catch (err: any) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: err.errors[0].message });
    }
    console.error('Join error:', err);
    return res.status(500).json({ error: 'Failed to join competition' });
  }
});

// Check if room requires password (pre-join check)
router.get('/room-check/:roomCode', async (req: Request, res: Response) => {
  try {
    const competition = await prisma.competition.findUnique({
      where: { roomCode: req.params.roomCode.toUpperCase().trim() },
      select: {
        id: true,
        name: true,
        description: true,
        roomCode: true,
        roomPassword: true,
        status: true,
        registrationStatus: true,
        requireApproval: true,
        maxParticipants: true,
        numberOfRounds: true,
        competitionDate: true,
        startTime: true,
        _count: { select: { participants: true } },
      },
    });

    if (!competition) {
      return res.status(404).json({ error: 'Competition room not found' });
    }

    return res.json({
      roomCode: competition.roomCode,
      name: competition.name,
      description: competition.description,
      status: competition.status,
      registrationStatus: competition.registrationStatus,
      requiresPassword: !!competition.roomPassword,
      requiresApproval: competition.requireApproval,
      maxParticipants: competition.maxParticipants,
      currentParticipants: competition._count.participants,
      numberOfRounds: competition.numberOfRounds,
      competitionDate: competition.competitionDate,
      startTime: competition.startTime,
      isFull: competition._count.participants >= competition.maxParticipants,
    });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to check room' });
  }
});

// Public Room Info (used by waiting rooms & projector)
router.get('/room/:roomCode', async (req: Request, res: Response) => {
  try {
    const competition = await prisma.competition.findUnique({
      where: { roomCode: req.params.roomCode.toUpperCase().trim() },
      include: {
        rounds: {
          orderBy: { roundNumber: 'asc' },
          select: {
            id: true,
            roundNumber: true,
            title: true,
            description: true,
            contentType: true,
            previewDurationSec: true,
            typingDurationSec: true,
            instructions: true,
            status: true,
            startedAt: true,
            endsAt: true,
            difficultyLevel: true,
            displayMode: true,
            targetWpm: true,
            // Notice: referenceText is intentionally OMITTED here so it is not exposed in network payloads!
          },
        },
        participants: {
          select: {
            id: true,
            displayName: true,
            participantNumber: true,
            isOnline: true,
            isDisqualified: true,
            approvalStatus: true,
          },
          orderBy: { joinedAt: 'asc' },
        },
      },
    });

    if (!competition) {
      return res.status(404).json({ error: 'Competition room not found' });
    }

    return res.json({ competition });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to retrieve room status' });
  }
});

// Check existing attempt status for this participant & round
router.get('/attempt-status/:participantId/:roundId', async (req: Request, res: Response) => {
  try {
    const { participantId, roundId } = req.params;
    const attempt = await prisma.roundAttempt.findUnique({
      where: {
        participantId_roundId: { participantId, roundId },
      },
      include: { metrics: true },
    });

    if (!attempt) {
      return res.json({ isSubmitted: false, draftText: '' });
    }

    return res.json({
      isSubmitted: attempt.isSubmitted,
      draftText: attempt.draftText,
      submittedText: attempt.submittedText,
      metrics: attempt.metrics,
    });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to retrieve attempt status' });
  }
});

// Submit final attempt (Strictly One-Time Only - Cannot re-edit or re-submit once submitted)
router.post('/submit', async (req: Request, res: Response) => {
  try {
    const { participantId, roundId, typedText, timeTakenSeconds, replayData, backspaceCount, deletedWords } = req.body;

    if (!participantId || !roundId) {
      return res.status(400).json({ error: 'participantId and roundId are required' });
    }

    const participant = await prisma.participant.findUnique({
      where: { id: participantId },
      include: { competition: true },
    });

    if (!participant) {
      return res.status(404).json({ error: 'Participant not found' });
    }

    if (participant.isDisqualified) {
      return res.status(403).json({ error: 'Participant has been disqualified from this competition.' });
    }

    if (participant.approvalStatus === 'REJECTED' || participant.approvalStatus === 'BLOCKED') {
      return res.status(403).json({ error: 'Your participation has been rejected or blocked by the host.' });
    }

    if (participant.competition?.requireApproval && participant.approvalStatus === 'PENDING') {
      return res.status(403).json({ error: 'Your participation is awaiting host approval.' });
    }

    // Check if attempt was already finalized
    const existingAttempt = await prisma.roundAttempt.findUnique({
      where: {
        participantId_roundId: { participantId, roundId },
      },
      include: { metrics: true },
    });

    if (existingAttempt && existingAttempt.isSubmitted) {
      return res.status(403).json({
        error: 'Your attempt has already been submitted and locked. Further editing or re-submission is not allowed.',
        attemptId: existingAttempt.id,
        isSubmitted: true,
        metrics: existingAttempt.metrics,
      });
    }

    const attempt = await submitParticipantAttempt(
      participantId,
      roundId,
      typedText || '',
      timeTakenSeconds,
      replayData,
      Number(backspaceCount) || 0,
      Number(deletedWords) || 0
    );

    return res.json({
      success: true,
      attemptId: attempt.id,
      isSubmitted: true,
      metrics: attempt.metrics,
      message: 'Attempt submitted successfully and permanently locked.',
    });
  } catch (err: any) {
    console.error('Submit error:', err);
    return res.status(500).json({ error: err.message || 'Failed to submit attempt' });
  }
});

// Periodic draft autosave (Blocked once submitted)
router.post('/draft', async (req: Request, res: Response) => {
  try {
    const { participantId, roundId, draftText } = req.body;
    if (!participantId || !roundId) {
      return res.status(400).json({ error: 'participantId and roundId required' });
    }

    const existingAttempt = await prisma.roundAttempt.findUnique({
      where: {
        participantId_roundId: { participantId, roundId },
      },
    });

    if (existingAttempt && existingAttempt.isSubmitted) {
      return res.status(403).json({ error: 'Attempt already finalized. Draft updates locked.' });
    }

    await prisma.roundAttempt.upsert({
      where: {
        participantId_roundId: {
          participantId,
          roundId,
        },
      },
      update: {
        draftText: draftText || '',
        updatedAt: new Date(),
      },
      create: {
        participantId,
        roundId,
        draftText: draftText || '',
        isSubmitted: false,
      },
    });

    return res.json({ saved: true, timestamp: Date.now() });
  } catch (err) {
    return res.status(500).json({ error: 'Autosave failed' });
  }
});

// Report integrity event (tab switch, paste attempt, focus loss)
router.post('/integrity', async (req: Request, res: Response) => {
  try {
    const { competitionId, participantId, roundId, eventType, details, severity, duration } = req.body;
    if (!competitionId || !participantId || !eventType) {
      return res.status(400).json({ error: 'Invalid integrity event payload' });
    }

    // Determine severity based on event type if not explicitly provided
    let eventSeverity = severity || 'INFO';
    if (!severity) {
      switch (eventType) {
        case 'PASTE_ATTEMPT':
        case 'COPY_ATTEMPT':
          eventSeverity = 'WARNING';
          break;
        case 'TAB_SWITCH':
        case 'FOCUS_LOST':
          eventSeverity = 'INFO';
          break;
        case 'RAPID_TYPING':
        case 'SUSPICIOUS_PATTERN':
          eventSeverity = 'SUSPICIOUS';
          break;
        case 'MULTI_SESSION':
          eventSeverity = 'CRITICAL';
          break;
      }
    }

    const event = await prisma.integrityEvent.create({
      data: {
        competitionId,
        participantId,
        roundId: roundId || null,
        eventType,
        severity: eventSeverity,
        details: details || '',
        duration: duration || null,
      },
    });

    return res.json({ success: true, eventId: event.id });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to record integrity event' });
  }
});

export default router;
