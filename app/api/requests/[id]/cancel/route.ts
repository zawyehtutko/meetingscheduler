import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { logger } from '@/lib/logger';
import { randomUUID } from 'crypto';
import { cancelGoogleCalendarEvent } from '@/lib/google-calendar';
import { emitRequestUpdate } from '@/lib/ws-events';

/**
 * POST /api/requests/:id/cancel
 * User cancels a scheduling request
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const requestId = randomUUID();

  try {
    const { userId } = await request.json();
    const { id: schedulingRequestId } = await params;

    logger.info('Request cancellation', {
      requestId,
      schedulingRequestId,
      userId,
    });

    // Get the scheduling request with user's calendar accounts
    const schedulingRequest = await prisma.schedulingRequests.findUnique({
      where: { RequestId: schedulingRequestId },
      include: {
        ProposedSlots: {
          where: { IsSelected: true },
        },
        Events: true,
        Users: {
          include: {
            CalendarAccounts: {
              where: { IsActive: true, Provider: 'google' },
            },
          },
        },
      },
    });

    if (!schedulingRequest) {
      return NextResponse.json(
        { error: 'Scheduling request not found' },
        { status: 404 }
      );
    }

    if (schedulingRequest.UserId !== userId) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 403 }
      );
    }

    const selectedImportant = schedulingRequest.ProposedSlots.some(
      (slot: { Important: boolean }) => slot.Important
    );
    if (selectedImportant) {
      return NextResponse.json(
        { error: 'This meeting is marked as important and cannot be cancelled.' },
        { status: 400 }
      );
    }

    // Delete events from Google Calendar
    const googleAccount = schedulingRequest.Users.CalendarAccounts?.[0];
    for (const event of schedulingRequest.Events) {
      if (event.Provider === 'google' && event.ProviderEventId && googleAccount) {
        try {
          await cancelGoogleCalendarEvent(googleAccount.CalendarAccountId, event.ProviderEventId);
          logger.info('Google Calendar event deleted', {
            eventId: event.ProviderEventId,
            requestId: schedulingRequestId,
          });
        } catch (calError) {
          logger.error('Failed to delete Google Calendar event', {
            error: (calError as Error).message,
            eventId: event.ProviderEventId,
          });
          // Continue anyway — delete local records
        }
      }
    }

    // Update status to Cancelled
    await prisma.schedulingRequests.update({
      where: { RequestId: schedulingRequestId },
      data: {
        Status: 'Cancelled',
      },
    });

    // Delete events from local DB
    if (schedulingRequest.Events.length > 0) {
      await prisma.events.deleteMany({
        where: { RequestId: schedulingRequestId },
      });
    }

    // Close associated email threads
    await prisma.emailThreads.updateMany({
      where: { RequestId: schedulingRequestId, Status: { not: 'Closed' } },
      data: { Status: 'Closed' },
    });

    // Save assistant response
    await prisma.conversationMessages.create({
      data: {
        SenderRole: 'bot',
        MessageText: 'Understood, I\'ve cancelled this scheduling request and removed it from your calendar.',
        RequestId: schedulingRequestId,
      },
    });

    // Push real-time update to web UI
    emitRequestUpdate(userId, {
      requestId: schedulingRequestId,
      status: 'Cancelled',
      message: 'Scheduling request cancelled and removed from Google Calendar.',
    });

    return NextResponse.json({
      requestId,
      status: 'Cancelled',
      message: 'Scheduling request cancelled and removed from Google Calendar.',
    });
  } catch (error) {
    logger.error('Cancellation error', {
      requestId,
      error: (error as Error).message,
    });

    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
