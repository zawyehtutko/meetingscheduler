import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { logger } from '@/lib/logger';
import { ensureEmailReplyPollerStarted } from '@/lib/email-reply-poller';
import { isSlackThreadContextMessage } from '@/lib/slack-thread-context';
import { isValidUserId } from '@/lib/user-id';
import { getPrismaErrorCode, isPrismaInitOrTlsError } from '@/lib/prisma-error';

/**
 * GET /api/requests
 * Fetch all scheduling requests for a user
 */
export async function GET(request: NextRequest) {
  try {
    ensureEmailReplyPollerStarted();

    const userId = request.nextUrl.searchParams.get('userId');
    const status = request.nextUrl.searchParams.get('status');

    if (!userId) {
      return NextResponse.json(
        { error: 'Missing userId parameter' },
        { status: 400 }
      );
    }

    if (!isValidUserId(userId)) {
      return NextResponse.json(
        { error: 'Invalid userId format. Expected UUID.' },
        { status: 400 }
      );
    }

    // Build where clause
    const where: { UserId: string; Status?: string } = { UserId: userId };
    if (status && status !== 'all') {
      where.Status = status;
    }

    const requests = await prisma.schedulingRequests.findMany({
      where,
      include: {
        Participants: true,
        ProposedSlots: {
          orderBy: { RankScore: 'desc' },
        },
        EmailThreads: true,
        Events: true,
        ConversationMessages: {
          orderBy: { CreatedAtUtc: 'asc' },
        },
      },
      orderBy: { CreatedAtUtc: 'desc' },
      take: 50,
    });

    const formatted = requests.map((req) => {
      const selectedSlot = req.ProposedSlots.find((s) => s.IsSelected);
      const isImportant = selectedSlot?.Important ?? req.ProposedSlots.some((s) => s.Important);

      return {
        id: req.RequestId,
        title: req.Title || 'Untitled Meeting',
        description: req.OriginalText || '',
        status: req.Status,
        isImportant,
        requestType: req.RequestType,
        duration: req.DurationMinutes,
        timeWindowStart: req.TimeWindowStartUtc?.toISOString() || null,
        timeWindowEnd: req.TimeWindowEndUtc?.toISOString() || null,
        createdAt: req.CreatedAtUtc.toISOString(),
        updatedAt: req.UpdatedAtUtc.toISOString(),
        participants: req.Participants.map((p) => ({
          id: p.ParticipantId,
          email: p.Email || '',
          name: p.Name || p.Email || '',
          role: p.Role,
          attendanceStatus: p.AttendanceStatus,
        })),
        proposedSlots: req.ProposedSlots.map((s, idx) => ({
          index: idx,
          slotId: s.SlotId,
          startTime: s.StartTimeUtc.toISOString(),
          endTime: s.EndTimeUtc.toISOString(),
          isSelected: s.IsSelected,
          important: s.Important,
          rankScore: s.RankScore,
        })),
        selectedSlot: selectedSlot
          ? {
              startTime: selectedSlot.StartTimeUtc.toISOString(),
              endTime: selectedSlot.EndTimeUtc.toISOString(),
            }
          : null,
        emailThreads: req.EmailThreads.map((t) => ({
          threadId: t.ThreadId,
          externalEmail: t.ExternalEmail,
          status: t.Status,
          createdAt: t.CreatedAtUtc.toISOString(),
        })),
        conversationMessages: req.ConversationMessages
          .filter((m) => !isSlackThreadContextMessage(m.MessageText || ''))
          .map((m) => ({
            id: m.MessageId,
            role: m.SenderRole === 'bot' ? 'assistant' : m.SenderRole,
            text: m.MessageText,
            createdAt: m.CreatedAtUtc.toISOString(),
          })),
        hasCalendarEvent: req.Events.length > 0,
        calendarProvider: req.Events[0]?.Provider || null,
      };
    });

    return NextResponse.json({
      requests: formatted,
      total: formatted.length,
    });
  } catch (error) {
    if (isPrismaInitOrTlsError(error)) {
      const code = getPrismaErrorCode(error) || 'DB_INIT_ERROR';
      logger.error('Fetch requests database init error', {
        error: (error as Error).message,
        code,
      });

      return NextResponse.json(
        { error: 'Database connection failed', code },
        { status: 503 }
      );
    }

    logger.error('Fetch requests error', {
      error: (error as Error).message,
    });
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
