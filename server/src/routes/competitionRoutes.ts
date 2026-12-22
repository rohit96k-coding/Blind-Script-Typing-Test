import { Router, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { authenticateHost, AuthRequest } from '../middleware/auth.js';
import {
  createCompetitionWithRounds,
  duplicateCompetition,
  addRoundToCompetition,
  removeRoundFromCompetition,
  getLeaderboardData,
  generateCsvReport,
  updateRoundRankings,
} from '../services/competitionService.js';
import { alignWords, computeScoreByEvaluationMethod } from '../services/scoringEngine.js';

const router = Router();

// List all competitions for the host
router.get('/', authenticateHost, async (req: AuthRequest, res: Response) => {
  try {
    const competitions = await prisma.competition.findMany({
      where: { hostId: req.user!.id },
      include: {
        rounds: {
          select: { id: true, roundNumber: true, title: true, status: true, typingDurationSec: true, difficultyLevel: true },
          orderBy: { roundNumber: 'asc' },
        },
        _count: {
          select: { participants: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return res.json({ competitions });
  } catch (err) {
    console.error('Error fetching competitions:', err);
    return res.status(500).json({ error: 'Failed to fetch competitions' });
  }
});

// Create new competition
const createCompetitionSchema = z.object({
  name: z.string().min(3),
  description: z.string().optional(),
  roomCode: z.string().optional(),
  roomPassword: z.string().optional(),
  maxParticipants: z.number().int().min(1).max(100).default(20),
  scoringMethod: z.string().default('WEIGHTED'),
  accuracyWeight: z.number().min(0).max(100).default(70),
  speedWeight: z.number().min(0).max(100).default(30),
  targetWpm: z.number().int().min(10).max(200).default(50),
  resultVisibility: z.string().default('AFTER_ROUND'),
  mode: z.string().default('LIVE'),
  numberOfRounds: z.number().int().min(1).max(3).default(3),
  competitionDate: z.string().optional(),
  startTime: z.string().optional(),
  registrationStatus: z.string().default('OPEN'),
  requireApproval: z.boolean().default(false),
  breakTimeSec: z.number().int().min(0).max(300).default(30),
  countdownSec: z.number().int().min(0).max(30).default(5),
  autoStartRounds: z.boolean().default(false),
  rounds: z.array(z.object({
    roundNumber: z.number().int(),
    title: z.string().min(1),
    description: z.string().optional(),
    contentType: z.string().default('PARAGRAPH'),
    referenceText: z.string().min(5),
    instructions: z.string().optional(),
    previewDurationSec: z.number().int().min(5).default(30),
    typingDurationSec: z.number().int().min(10).default(300),
    targetWpm: z.number().int().default(50),
    accuracyWeight: z.number().default(70),
    speedWeight: z.number().default(30),
    difficultyLevel: z.string().default('MEDIUM'),
    displayMode: z.string().default('MEMORIZATION'),
    accuracyRequirement: z.number().optional(),
  })).optional(),
});

router.post('/', authenticateHost, async (req: AuthRequest, res: Response) => {
  try {
    const validated = createCompetitionSchema.parse(req.body);
    const competition = await createCompetitionWithRounds(req.user!.id, validated);
    return res.status(201).json({ competition });
  } catch (err: any) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: err.errors[0].message });
    }
    console.error('Create competition error:', err);
    return res.status(500).json({ error: 'Failed to create competition' });
  }
});

// Duplicate competition
router.post('/:id/duplicate', authenticateHost, async (req: AuthRequest, res: Response) => {
  try {
    const competition = await duplicateCompetition(req.user!.id, req.params.id);
    return res.status(201).json({ competition });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to duplicate competition' });
  }
});

// Get single competition with full details
router.get('/:id', authenticateHost, async (req: AuthRequest, res: Response) => {
  try {
    const competition = await prisma.competition.findUnique({
      where: { id: req.params.id },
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
          orderBy: { joinedAt: 'asc' },
          include: {
            integrityEvents: {
              orderBy: { timestamp: 'desc' },
            },
          },
        },
        auditLogs: {
          orderBy: { timestamp: 'desc' },
          take: 50,
        },
        integrityEvents: {
          orderBy: { timestamp: 'desc' },
          include: {
            participant: {
              select: { id: true, displayName: true },
            },
          },
        },
      },
    });

    if (!competition) {
      return res.status(404).json({ error: 'Competition not found' });
    }

    return res.json({ competition });
  } catch (err) {
    console.error('Get competition error:', err);
    return res.status(500).json({ error: 'Failed to retrieve competition' });
  }
});

// Update competition settings
router.put('/:id', authenticateHost, async (req: AuthRequest, res: Response) => {
  try {
    const {
      name, description, maxParticipants, resultVisibility, targetWpm,
      accuracyWeight, speedWeight, roomPassword, competitionDate, startTime,
      registrationStatus, requireApproval, breakTimeSec, countdownSec, autoStartRounds,
      status
    } = req.body;

    const updateData: any = {};

    if (name) updateData.name = name;
    if (description !== undefined) updateData.description = description;
    if (maxParticipants) updateData.maxParticipants = Number(maxParticipants);
    if (resultVisibility) updateData.resultVisibility = resultVisibility;
    if (targetWpm) updateData.targetWpm = Number(targetWpm);
    if (accuracyWeight !== undefined) updateData.accuracyWeight = Number(accuracyWeight);
    if (speedWeight !== undefined) updateData.speedWeight = Number(speedWeight);
    if (roomPassword !== undefined) updateData.roomPassword = roomPassword || null;
    if (competitionDate !== undefined) updateData.competitionDate = competitionDate || null;
    if (startTime !== undefined) updateData.startTime = startTime || null;
    if (registrationStatus) updateData.registrationStatus = registrationStatus;
    if (requireApproval !== undefined) updateData.requireApproval = Boolean(requireApproval);
    if (breakTimeSec !== undefined) updateData.breakTimeSec = Number(breakTimeSec);
    if (countdownSec !== undefined) updateData.countdownSec = Number(countdownSec);
    if (autoStartRounds !== undefined) updateData.autoStartRounds = Boolean(autoStartRounds);
    if (status) updateData.status = status;

    const competition = await prisma.competition.update({
      where: { id: req.params.id },
      data: updateData,
    });

    await prisma.auditLog.create({
      data: {
        competitionId: req.params.id,
        actor: 'HOST',
        action: 'EDIT_COMPETITION',
        details: `Updated settings: ${Object.keys(updateData).join(', ')}`,
      },
    });

    return res.json({ competition });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to update competition' });
  }
});

// Delete competition
router.delete('/:id', authenticateHost, async (req: AuthRequest, res: Response) => {
  try {
    await prisma.competition.delete({
      where: { id: req.params.id },
    });
    return res.json({ success: true, message: 'Competition deleted' });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to delete competition' });
  }
});

// Add a new round to competition
router.post('/:id/rounds', authenticateHost, async (req: AuthRequest, res: Response) => {
  try {
    const round = await addRoundToCompetition(req.params.id, req.body);
    return res.status(201).json({ round });
  } catch (err: any) {
    return res.status(400).json({ error: err.message || 'Failed to add round' });
  }
});

// Remove a round from competition
router.delete('/:id/rounds/:roundId', authenticateHost, async (req: AuthRequest, res: Response) => {
  try {
    const result = await removeRoundFromCompetition(req.params.id, req.params.roundId);
    return res.json(result);
  } catch (err: any) {
    return res.status(400).json({ error: err.message || 'Failed to remove round' });
  }
});

// Edit a specific round (guarded: cannot edit text if round is already running or completed)
router.put('/:id/rounds/:roundId', authenticateHost, async (req: AuthRequest, res: Response) => {
  try {
    const { roundId } = req.params;
    const {
      title, description, referenceText, instructions, previewDurationSec,
      typingDurationSec, targetWpm, accuracyWeight, speedWeight,
      difficultyLevel, displayMode, accuracyRequirement, contentType
    } = req.body;

    const currentRound = await prisma.round.findUnique({
      where: { id: roundId },
    });

    if (!currentRound) {
      return res.status(404).json({ error: 'Round not found' });
    }

    if (currentRound.status === 'RUNNING' || currentRound.status === 'COMPLETED') {
      return res.status(400).json({ error: 'Cannot modify a round that is currently running or already completed.' });
    }

    const updateData: any = {};
    if (title) updateData.title = title;
    if (description !== undefined) updateData.description = description;
    if (referenceText) updateData.referenceText = referenceText;
    if (instructions !== undefined) updateData.instructions = instructions;
    if (previewDurationSec) updateData.previewDurationSec = Number(previewDurationSec);
    if (typingDurationSec) updateData.typingDurationSec = Number(typingDurationSec);
    if (targetWpm) updateData.targetWpm = Number(targetWpm);
    if (accuracyWeight !== undefined) updateData.accuracyWeight = Number(accuracyWeight);
    if (speedWeight !== undefined) updateData.speedWeight = Number(speedWeight);
    if (difficultyLevel) updateData.difficultyLevel = difficultyLevel;
    if (displayMode) updateData.displayMode = displayMode;
    if (accuracyRequirement !== undefined) updateData.accuracyRequirement = accuracyRequirement ? Number(accuracyRequirement) : null;
    if (contentType) updateData.contentType = contentType;

    const updated = await prisma.round.update({
      where: { id: roundId },
      data: updateData,
    });

    await prisma.auditLog.create({
      data: {
        competitionId: req.params.id,
        actor: 'HOST',
        action: 'EDIT_ROUND',
        details: `Updated configuration for Round #${updated.roundNumber} (${updated.title})`,
      },
    });

    return res.json({ round: updated });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to update round' });
  }
});

// Reset a participant's attempt (Host override for technical glitch)
router.post('/:id/reset-attempt', authenticateHost, async (req: AuthRequest, res: Response) => {
  try {
    const { participantId, roundId } = req.body;
    if (!participantId || !roundId) {
      return res.status(400).json({ error: 'participantId and roundId required' });
    }

    // Delete existing attempt metrics and reset attempt
    const existing = await prisma.roundAttempt.findUnique({
      where: { participantId_roundId: { participantId, roundId } },
      include: { metrics: true },
    });

    if (existing) {
      if (existing.metrics) {
        await prisma.attemptMetrics.delete({ where: { attemptId: existing.id } });
      }
      await prisma.roundAttempt.delete({ where: { id: existing.id } });
    }

    await prisma.auditLog.create({
      data: {
        competitionId: req.params.id,
        actor: 'HOST',
        action: 'RESET_ATTEMPT',
        details: `Reset attempt for participant ${participantId} on round ${roundId}`,
      },
    });

    return res.json({ success: true, message: 'Attempt reset. Participant may now type again.' });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to reset attempt' });
  }
});

// Disqualify a participant
router.post('/:id/disqualify', authenticateHost, async (req: AuthRequest, res: Response) => {
  try {
    const { participantId, reason } = req.body;

    const participant = await prisma.participant.update({
      where: { id: participantId },
      data: {
        isDisqualified: true,
        disqualifyReason: reason || 'Violation of competition integrity rules',
      },
    });

    await prisma.auditLog.create({
      data: {
        competitionId: req.params.id,
        actor: 'HOST',
        action: 'DISQUALIFY_PARTICIPANT',
        details: `Disqualified participant "${participant.displayName}" - Reason: ${reason || 'Integrity rules violation'}`,
      },
    });

    return res.json({ success: true, participant });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to disqualify participant' });
  }
});

// Warn a participant
router.post('/:id/warn', authenticateHost, async (req: AuthRequest, res: Response) => {
  try {
    const { participantId, message } = req.body;
    if (!participantId) {
      return res.status(400).json({ error: 'participantId required' });
    }

    await prisma.auditLog.create({
      data: {
        competitionId: req.params.id,
        actor: 'HOST',
        action: 'WARN_PARTICIPANT',
        details: `Warned participant ${participantId}: ${message || 'Official warning'}`,
      },
    });

    return res.json({ success: true, message: 'Warning sent' });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to warn participant' });
  }
});

// Update participant approval status
router.put('/:id/participants/:pid/status', authenticateHost, async (req: AuthRequest, res: Response) => {
  try {
    const { status } = req.body; // APPROVED, REJECTED, BLOCKED
    if (!['APPROVED', 'REJECTED', 'BLOCKED', 'PENDING'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status' });
    }

    const participant = await prisma.participant.update({
      where: { id: req.params.pid },
      data: { approvalStatus: status },
    });

    return res.json({ success: true, participant });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to update participant status' });
  }
});

// Remove participant from competition
router.delete('/:id/participants/:pid', authenticateHost, async (req: AuthRequest, res: Response) => {
  try {
    await prisma.participant.delete({
      where: { id: req.params.pid },
    });

    await prisma.auditLog.create({
      data: {
        competitionId: req.params.id,
        actor: 'HOST',
        action: 'REMOVE_PARTICIPANT',
        details: `Removed participant ${req.params.pid}`,
      },
    });

    return res.json({ success: true, message: 'Participant removed' });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to remove participant' });
  }
});

// Review integrity event
router.put('/:id/integrity/:eventId/review', authenticateHost, async (req: AuthRequest, res: Response) => {
  try {
    const { note, severity } = req.body;

    const event = await prisma.integrityEvent.update({
      where: { id: req.params.eventId },
      data: {
        hostReviewed: true,
        hostNote: note || 'Reviewed by host',
        ...(severity && { severity }),
      },
    });

    return res.json({ success: true, event });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to review integrity event' });
  }
});

// Get Leaderboard Data
router.get('/:id/leaderboard', async (req, res) => {
  try {
    const data = await getLeaderboardData(req.params.id);
    if (!data) {
      return res.status(404).json({ error: 'Competition not found' });
    }
    return res.json(data);
  } catch (err) {
    return res.status(500).json({ error: 'Failed to retrieve leaderboard' });
  }
});

// Export CSV report
router.get('/:id/export', async (req, res) => {
  try {
    const data = await getLeaderboardData(req.params.id);
    if (!data) {
      return res.status(404).json({ error: 'Competition not found' });
    }

    const csvContent = generateCsvReport(data);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="typing_championship_${data.competition.roomCode}_report.csv"`);
    return res.send(csvContent);
  } catch (err) {
    return res.status(500).json({ error: 'Failed to generate CSV export' });
  }
});

// Saved Passages Management
router.get('/:id/passages', authenticateHost, async (req: AuthRequest, res: Response) => {
  try {
    const passages = await prisma.savedPassage.findMany({
      where: {
        OR: [
          { competitionId: req.params.id },
          { competitionId: null },
        ],
      },
      orderBy: { createdAt: 'desc' },
    });
    return res.json({ passages });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to fetch passages' });
  }
});

router.post('/:id/passages', authenticateHost, async (req: AuthRequest, res: Response) => {
  try {
    const { title, content, contentType, difficulty } = req.body;
    if (!title || !content) {
      return res.status(400).json({ error: 'Title and content are required' });
    }

    const passage = await prisma.savedPassage.create({
      data: {
        competitionId: req.params.id,
        title,
        content,
        contentType: contentType || 'PARAGRAPH',
        difficulty: difficulty || 'MEDIUM',
        charCount: content.length,
        wordCount: content.trim().split(/\s+/).filter(Boolean).length,
      },
    });

    return res.status(201).json({ passage });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to save passage' });
  }
});

router.delete('/:id/passages/:passageId', authenticateHost, async (req: AuthRequest, res: Response) => {
  try {
    await prisma.savedPassage.delete({
      where: { id: req.params.passageId },
    });
    return res.json({ success: true });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to delete passage' });
  }
});

// Get comprehensive attempt details with word alignment & replay data
router.get('/attempt/:attemptId/details', authenticateHost, async (req: AuthRequest, res: Response) => {
  try {
    const attempt = await prisma.roundAttempt.findUnique({
      where: { id: req.params.attemptId },
      include: {
        metrics: true,
        participant: true,
        round: {
          select: {
            id: true,
            roundNumber: true,
            title: true,
            referenceText: true,
            targetWpm: true,
            displayMode: true,
            typingDurationSec: true,
          },
        },
      },
    });

    if (!attempt) {
      return res.status(404).json({ error: 'Attempt not found' });
    }

    // Generate word alignment details for rich UI diffing (green/red)
    const wordAlignment = alignWords(attempt.round.referenceText, attempt.submittedText || attempt.draftText || '');

    // Parse replay data and highlights
    let replayEvents = [];
    let highlights = [];
    if (attempt.replayData) {
      try {
        const parsed = JSON.parse(attempt.replayData);
        if (Array.isArray(parsed)) {
          replayEvents = parsed;
        } else if (parsed && parsed.events) {
          replayEvents = parsed.events;
          highlights = parsed.highlights || [];
        }
      } catch {}
    }

    return res.json({
      attempt: {
        ...attempt,
        wordDetails: wordAlignment.wordDetails,
        replayEvents,
        highlights,
      },
    });
  } catch (err) {
    console.error('Error fetching attempt details:', err);
    return res.status(500).json({ error: 'Failed to fetch attempt details' });
  }
});

// Host manually adjusts score for a participant attempt
router.post('/attempt/:attemptId/manual-score', authenticateHost, async (req: AuthRequest, res: Response) => {
  try {
    const { manualScore, reason } = req.body;
    if (manualScore === undefined || isNaN(Number(manualScore))) {
      return res.status(400).json({ error: 'Valid manualScore is required' });
    }

    const attempt = await prisma.roundAttempt.findUnique({
      where: { id: req.params.attemptId },
      include: { metrics: true, round: true, participant: true },
    });

    if (!attempt || !attempt.metrics) {
      return res.status(404).json({ error: 'Attempt or metrics not found' });
    }

    const newScore = Math.max(0, Math.min(100, Number(manualScore)));

    await prisma.attemptMetrics.update({
      where: { id: attempt.metrics.id },
      data: {
        manualScore: newScore,
        manualScoreReason: reason || 'Host manual adjustment',
        finalScore: newScore,
        evaluationMethod: 'MANUAL',
      },
    });

    await prisma.auditLog.create({
      data: {
        competitionId: attempt.round.competitionId,
        actor: 'HOST',
        action: 'EDIT_ROUND',
        details: `Manual score override for ${attempt.participant.displayName} (Round #${attempt.round.roundNumber}): ${attempt.metrics.finalScore} -> ${newScore}. Reason: ${reason || 'Manual override'}`,
      },
    });

    await updateRoundRankings(attempt.roundId);

    return res.json({ success: true, finalScore: newScore });
  } catch (err) {
    console.error('Error updating manual score:', err);
    return res.status(500).json({ error: 'Failed to update manual score' });
  }
});

// Update competition evaluation method and recompute all scores
router.post('/:id/evaluation-method', authenticateHost, async (req: AuthRequest, res: Response) => {
  try {
    const { evaluationMethod } = req.body;
    const validMethods = ['STANDARD', 'ACCURACY_FOCUSED', 'SPEED_FOCUSED', 'MANUAL', 'AI_ASSISTED'];
    if (!validMethods.includes(evaluationMethod)) {
      return res.status(400).json({ error: 'Invalid evaluation method' });
    }

    const comp = await prisma.competition.update({
      where: { id: req.params.id },
      data: { evaluationMethod },
    });

    // Recalculate scores for all submitted attempts in all rounds of this competition
    const rounds = await prisma.round.findMany({
      where: { competitionId: comp.id },
      include: {
        attempts: {
          where: { isSubmitted: true },
          include: { metrics: true },
        },
      },
    });

    for (const round of rounds) {
      for (const att of round.attempts) {
        if (att.metrics) {
          const newScore = computeScoreByEvaluationMethod(
            att.metrics as any,
            evaluationMethod,
            {
              targetWpm: round.targetWpm,
              manualScore: att.metrics.manualScore,
              aiScore: att.metrics.aiScore,
              backspaceCount: att.metrics.backspaceCount,
            }
          );
          await prisma.attemptMetrics.update({
            where: { id: att.metrics.id },
            data: {
              evaluationMethod,
              finalScore: newScore,
            },
          });
        }
      }
      await updateRoundRankings(round.id);
    }

    await prisma.auditLog.create({
      data: {
        competitionId: comp.id,
        actor: 'HOST',
        action: 'EDIT_ROUND',
        details: `Updated competition evaluation method to ${evaluationMethod} and recalculated all scores`,
      },
    });

    return res.json({ success: true, evaluationMethod });
  } catch (err) {
    console.error('Error updating evaluation method:', err);
    return res.status(500).json({ error: 'Failed to update evaluation method' });
  }
});

export default router;
