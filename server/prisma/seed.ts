import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { SAMPLE_ROUND_PRESETS } from '../src/services/competitionService.js';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database...');

  // 1. Create or update Default Host
  const hostEmail = 'admin@blindtyping.com';
  const salt = await bcrypt.genSalt(10);
  const passwordHash = await bcrypt.hash('HostAdmin@2026', salt);

  const host = await prisma.user.upsert({
    where: { email: hostEmail },
    update: {
      name: 'SAMi Universe',
      passwordHash,
      role: 'HOST',
    },
    create: {
      email: hostEmail,
      name: 'SAMi Universe',
      passwordHash,
      role: 'HOST',
    },
  });

  console.log(`✅ Host user ensured: ${host.email}`);

  // 2. Create or reset Sample Competition "BLIND26"
  const roomCode = 'BLIND26';
  const existingComp = await prisma.competition.findUnique({
    where: { roomCode },
  });

  if (!existingComp) {
    const competition = await prisma.competition.create({
      data: {
        name: 'Inter-College Blind Script Championship 2026',
        description: 'Annual college-wide blind typing tournament testing precision, mental memory, and peak speed.',
        roomCode,
        maxParticipants: 25,
        scoringMethod: 'WEIGHTED',
        accuracyWeight: 70,
        speedWeight: 30,
        targetWpm: 50,
        resultVisibility: 'AFTER_ROUND',
        mode: 'LIVE',
        status: 'WAITING',
        currentRoundNumber: 1,
        hostId: host.id,
        rounds: {
          create: SAMPLE_ROUND_PRESETS.map((r) => ({
            roundNumber: r.roundNumber,
            title: r.title,
            contentType: r.contentType,
            referenceText: r.referenceText,
            instructions: r.instructions,
            previewDurationSec: r.previewDurationSec,
            typingDurationSec: r.typingDurationSec,
            targetWpm: r.targetWpm,
            accuracyWeight: r.accuracyWeight,
            speedWeight: r.speedWeight,
            status: 'PENDING',
          })),
        },
      },
    });

    // Add some sample participants for instant demo/testing
    const sampleParticipants = [
      { displayName: 'Rohit Sharma', participantNumber: 'TYP-01' },
      { displayName: 'Sarah Jenkins', participantNumber: 'TYP-02' },
      { displayName: 'Dev Patel', participantNumber: 'TYP-03' },
      { displayName: 'Aisha Khan', participantNumber: 'TYP-04' },
      { displayName: 'Marcus Vance', participantNumber: 'TYP-05' },
    ];

    for (const p of sampleParticipants) {
      await prisma.participant.create({
        data: {
          competitionId: competition.id,
          displayName: p.displayName,
          participantNumber: p.participantNumber,
          isOnline: true,
        },
      });
    }

    console.log(`✅ Created sample competition: "${competition.name}" [${roomCode}] with 3 rounds & ${sampleParticipants.length} initial participants`);
  } else {
    console.log(`ℹ️ Sample competition [${roomCode}] already exists.`);
  }

  console.log('🎉 Seeding completed successfully!');
}

main()
  .catch((e) => {
    console.error('❌ Error during seed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
