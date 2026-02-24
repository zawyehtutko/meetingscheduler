import { PrismaClient } from '@prisma/client';
import { encryptToString } from '../lib/encryption';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Starting database seed...');

  // Clean up existing data (optional - comment out for production)
  // await prisma.conversationMessage.deleteMany();
  // await prisma.proposedSlot.deleteMany();
  // await prisma.participant.deleteMany();
  // await prisma.schedulingRequest.deleteMany();
  // await prisma.event.deleteMany();
  // await prisma.calendarAccount.deleteMany();
  // await prisma.user.deleteMany();

  // Create demo user
  const user = await prisma.user.upsert({
    where: { email: 'demo@example.com' },
    update: {},
    create: {
      email: 'demo@example.com',
      name: 'Demo User',
      timezone: 'America/New_York',
    },
  });

  console.log(`✓ Created user: ${user.email}`);

  // Create demo calendar account (Google)
  const googleAccount = await prisma.calendarAccount.create({
    data: {
      userId: user.id,
      provider: 'google',
      email: 'demo@gmail.com',
      displayName: 'Demo Google Calendar',
      accessToken: encryptToString('demo_google_access_token_encrypted'),
      refreshToken: encryptToString('demo_google_refresh_token_encrypted'),
      accessTokenExpiry: new Date(Date.now() + 3600 * 1000),
      scope: JSON.stringify(['calendar', 'calendar.events', 'userinfo']),
      isActive: true,
      lastSyncedAt: new Date(),
    },
  });

  console.log(`✓ Created Google calendar account: ${googleAccount.email}`);

  // Create demo scheduling request
  const now = new Date();
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);

  const schedulingRequest = await prisma.schedulingRequest.create({
    data: {
      userId: user.id,
      title: 'Team Sync Meeting',
      description: 'Weekly team synchronization and updates',
      status: 'Proposed',
      initiatorEmail: user.email,
      duration: 30,
      importance: 'Movable',
      startTimeRange: tomorrow.toISOString(),
      endTimeRange: new Date(tomorrow.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    },
  });

  console.log(`✓ Created scheduling request: ${schedulingRequest.title}`);

  // Create participants
  const participant1 = await prisma.participant.create({
    data: {
      schedulingRequestId: schedulingRequest.id,
      email: 'alice@example.com',
      name: 'Alice Johnson',
      isInternal: true,
      hasCalendarAccess: true,
    },
  });

  const participant2 = await prisma.participant.create({
    data: {
      schedulingRequestId: schedulingRequest.id,
      email: 'bob@example.com',
      name: 'Bob Smith',
      isInternal: false,
      hasCalendarAccess: false,
    },
  });

  console.log(`✓ Created participants: ${participant1.name}, ${participant2.name}`);

  // Create proposed slots
  const slot1 = new Date(tomorrow);
  slot1.setHours(10, 0, 0, 0);

  const slot2 = new Date(tomorrow);
  slot2.setHours(14, 0, 0, 0);

  const slot3 = new Date(tomorrow);
  slot3.setDate(slot3.getDate() + 1);
  slot3.setHours(11, 0, 0, 0);

  const proposedSlot1 = await prisma.proposedSlot.create({
    data: {
      schedulingRequestId: schedulingRequest.id,
      startTime: slot1,
      endTime: new Date(slot1.getTime() + 30 * 60 * 1000),
      score: 95,
      reason: 'Preferred time slot (10-11 AM, optimal for most participants)',
    },
  });

  const proposedSlot2 = await prisma.proposedSlot.create({
    data: {
      schedulingRequestId: schedulingRequest.id,
      startTime: slot2,
      endTime: new Date(slot2.getTime() + 30 * 60 * 1000),
      score: 85,
      reason: 'Good alternative (2-3 PM, post-lunch slot)',
    },
  });

  const proposedSlot3 = await prisma.proposedSlot.create({
    data: {
      schedulingRequestId: schedulingRequest.id,
      startTime: slot3,
      endTime: new Date(slot3.getTime() + 30 * 60 * 1000),
      score: 75,
      reason: 'Alternative next day (11 AM, good availability)',
    },
  });

  console.log(`✓ Created 3 proposed time slots`);

  // Create sample event (booked meeting)
  const eventDate = new Date(tomorrow);
  eventDate.setHours(10, 0, 0, 0);

  const event = await prisma.event.create({
    data: {
      userId: user.id,
      schedulingRequestId: schedulingRequest.id,
      proposedSlotId: proposedSlot1.id,
      title: 'Team Sync Meeting',
      description: 'Weekly team synchronization and updates',
      startTime: eventDate,
      endTime: new Date(eventDate.getTime() + 30 * 60 * 1000),
      location: 'Conference Room A / Zoom',
      googleEventId: 'demo_google_event_id',
      microsoftEventId: null,
      isConferenceCall: true,
      conferenceLink: 'https://zoom.us/j/1234567890',
    },
  });

  console.log(`✓ Created event: ${event.title}`);

  // Create conversation messages
  const message1 = await prisma.conversationMessage.create({
    data: {
      userId: user.id,
      role: 'user',
      content: 'Can you schedule a team sync for next week?',
    },
  });

  const message2 = await prisma.conversationMessage.create({
    data: {
      userId: user.id,
      role: 'assistant',
      content:
        'I found 3 great time slots for your team sync. Which one works best for you?',
    },
  });

  console.log(`✓ Created 2 conversation messages`);

  console.log('\n✅ Database seed completed successfully!');
  console.log(`
Demo Data Created:
- User: ${user.email}
- Calendar Account: ${googleAccount.email}
- Scheduling Request: ${schedulingRequest.title}
- Participants: ${participant1.name}, ${participant2.name}
- Proposed Slots: 3 slots
- Event: ${event.title}
- Messages: 2 messages

Try logging in with userId: ${user.id}
  `);
}

main()
  .catch((e) => {
    console.error('❌ Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
