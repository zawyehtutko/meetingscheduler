import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { logger } from '@/lib/logger';
import { randomUUID } from 'crypto';
import { createGoogleCalendarEvent } from '@/lib/google-calendar';
import { sendMeetingNotification } from '@/lib/slack';
import { emitRequestUpdate, emitChatMessage } from '@/lib/ws-events';

/**
 * POST /api/requests/:id/confirm
 * User confirms the meeting and it gets booked
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const requestId = randomUUID();

  try {
    const { userId } = await request.json();
    const { id: schedulingRequestId } = await params;

    logger.info('Meeting confirmation', {
      requestId,
      schedulingRequestId,
      userId,
    });

    // Get the scheduling request
    const schedulingRequest = await prisma.schedulingRequests.findUnique({
      where: { RequestId: schedulingRequestId },
      include: {
        ProposedSlots: {
          where: { IsSelected: true },
        },
        Participants: true,
        Users: {
          include: {
            CalendarAccounts: {
              where: {
                IsActive: true,
                Provider: 'google',
              },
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

    const selectedSlot = schedulingRequest.ProposedSlots[0];
    if (!selectedSlot) {
      return NextResponse.json(
        { error: 'No slot selected' },
        { status: 400 }
      );
    }

    // Get user's Google Calendar account
    const googleAccount = schedulingRequest.Users.CalendarAccounts?.[0];
    if (!googleAccount) {
      return NextResponse.json(
        { error: 'No Google Calendar connected. Please connect your calendar first.' },
        { status: 400 }
      );
    }

    // Prepare attendees list
    const attendees = schedulingRequest.Participants
      .map((p: any) => p.Email as string)
      .filter(Boolean);

    let calendarEventId: string | undefined;
    let calendarEventLink: string | undefined;

    // Create event in Google Calendar
    try {
      calendarEventId = await createGoogleCalendarEvent(
        googleAccount.CalendarAccountId,
        {
          summary: schedulingRequest.Title || 'Meeting',
          description: schedulingRequest.OriginalText || '',
          startTime: selectedSlot.StartTimeUtc,
          endTime: selectedSlot.EndTimeUtc,
          attendees,
        }
      );

      calendarEventLink = undefined; // htmlLink not returned by helper

      logger.info('Google Calendar event created', {
        requestId,
        calendarEventId,
        calendarEventLink,
      });
    } catch (error) {
      logger.error('Failed to create Google Calendar event', {
        requestId,
        error: (error as Error).message,
      });
      // Continue anyway to save the event locally
    }

    // Create the event in local database
    const event = await prisma.events.create({
      data: {
        RequestId: schedulingRequestId,
        Provider: 'google',
        ProviderEventId: calendarEventId || '',
        Title: schedulingRequest.Title || 'Meeting',
        StartTimeUtc: selectedSlot.StartTimeUtc,
        EndTimeUtc: selectedSlot.EndTimeUtc,
        Importance: selectedSlot.Important ? 'Protected' : 'Movable',
      },
    });

    // Update scheduling request status
    await prisma.schedulingRequests.update({
      where: { RequestId: schedulingRequestId },
      data: {
        Status: 'Booked',
      },
    });

    const dateStr = selectedSlot.StartTimeUtc.toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
    });
    const timeStr = selectedSlot.StartTimeUtc.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });

    let assistantMessage = `Great! Your meeting is confirmed:\n\n**${schedulingRequest.Title || 'Meeting'}**\n${dateStr} at ${timeStr}\n\nAttendees: ${schedulingRequest.Participants.map((p: any) => p.Name || p.Email).join(', ')}`;

    if (calendarEventLink) {
      assistantMessage += `\n\n[View in Google Calendar](${calendarEventLink})`;
    }

    // Save assistant response
    await prisma.conversationMessages.create({
      data: {
        SenderRole: 'bot',
        MessageText: assistantMessage,
        RequestId: schedulingRequestId,
      },
    });

    // Send Slack notification if connected
    if (schedulingRequest.Users.SlackAccessToken) {
      try {
        await sendMeetingNotification(
          schedulingRequest.Users.SlackAccessToken,
          schedulingRequest.Users.SlackUserId || '',
          {
            title: schedulingRequest.Title || 'Meeting',
            startTime: selectedSlot.StartTimeUtc,
            endTime: selectedSlot.EndTimeUtc,
            participants: schedulingRequest.Participants.map((p: any) => p.Email).filter(Boolean),
          }
        );
        logger.info('Slack notification sent', { requestId });
      } catch (error) {
        logger.error('Failed to send Slack notification', {
          requestId,
          error: (error as Error).message,
        });
        // Don't fail the request if Slack notification fails
      }
    }

    // Push real-time update to web UI
    emitRequestUpdate(userId, {
      requestId: schedulingRequestId,
      status: 'Booked',
      title: schedulingRequest.Title || 'Meeting',
      message: assistantMessage,
    });
    emitChatMessage(userId, {
      id: randomUUID(),
      role: 'assistant',
      content: assistantMessage,
      timestamp: new Date().toISOString(),
    });

    return NextResponse.json({
      requestId,
      status: 'Booked',
      message: assistantMessage,
      eventId: event.EventId,
      event: {
        id: event.EventId,
        title: event.Title,
        startTime: event.StartTimeUtc.toISOString(),
        endTime: event.EndTimeUtc.toISOString(),
        providerId: event.ProviderEventId,
        calendarEventId,
        calendarEventLink,
      },
    });
  } catch (error) {
    logger.error('Confirmation error', {
      requestId,
      error: (error as Error).message,
    });

    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
