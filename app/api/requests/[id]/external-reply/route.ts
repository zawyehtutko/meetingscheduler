import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { logger } from '@/lib/logger';
import { createGoogleCalendarEvent } from '@/lib/google-calendar';
import { sendEmail } from '@/lib/email';
import { composeConfirmationEmail } from '@/lib/agents/email-composer';
import { emitRequestUpdate, emitChatMessage } from '@/lib/ws-events';
import { randomUUID } from 'crypto';

/**
 * GET /api/requests/:id/external-reply
 * Returns the scheduling request details for external party to view proposed slots
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: schedulingRequestId } = await params;

    const schedulingRequest = await prisma.schedulingRequests.findUnique({
      where: { RequestId: schedulingRequestId },
      include: {
        ProposedSlots: {
          orderBy: { RankScore: 'desc' },
        },
        Participants: true,
        Users: true,
      },
    });

    if (!schedulingRequest) {
      return NextResponse.json(
        { error: 'Scheduling request not found' },
        { status: 404 }
      );
    }

    // Only allow viewing if status is AwaitingExternalReply
    if (schedulingRequest.Status !== 'AwaitingExternalReply') {
      return NextResponse.json({
        requestId: schedulingRequestId,
        status: schedulingRequest.Status,
        title: schedulingRequest.Title,
        message:
          schedulingRequest.Status === 'Booked'
            ? 'This meeting has already been confirmed.'
            : 'This request is no longer accepting responses.',
        slots: [],
      });
    }

    const slots = schedulingRequest.ProposedSlots.map((
      slot: { SlotId: string; StartTimeUtc: Date; EndTimeUtc: Date },
      idx: number
    ) => ({
      index: idx,
      slotId: slot.SlotId,
      startTime: slot.StartTimeUtc.toISOString(),
      endTime: slot.EndTimeUtc.toISOString(),
      displayDate: slot.StartTimeUtc.toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      }),
      displayTime: `${slot.StartTimeUtc.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
      })} - ${slot.EndTimeUtc.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
      })}`,
    }));

    return NextResponse.json({
      requestId: schedulingRequestId,
      status: schedulingRequest.Status,
      title: schedulingRequest.Title || 'Meeting',
      organizer: schedulingRequest.Users.DisplayName || schedulingRequest.Users.Email,
      duration: schedulingRequest.DurationMinutes,
      participants: schedulingRequest.Participants.map((p: { Email: string | null; Name: string | null }) => ({
        email: p.Email,
        name: p.Name,
      })),
      slots,
    });
  } catch (error) {
    logger.error('External reply GET error', {
      error: (error as Error).message,
    });
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/requests/:id/external-reply
 * External party selects a time slot
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: schedulingRequestId } = await params;
    const { slotIndex, email } = await request.json();

    logger.info('External party slot selection', {
      schedulingRequestId,
      slotIndex,
      email,
    });

    if (slotIndex === undefined || slotIndex < 0) {
      return NextResponse.json(
        { error: 'Invalid slot index' },
        { status: 400 }
      );
    }

    // Get the scheduling request
    const schedulingRequest = await prisma.schedulingRequests.findUnique({
      where: { RequestId: schedulingRequestId },
      include: {
        ProposedSlots: {
          orderBy: { RankScore: 'desc' },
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

    if (schedulingRequest.Status !== 'AwaitingExternalReply') {
      return NextResponse.json(
        {
          error: 'This request has already been confirmed or is no longer active.',
          status: schedulingRequest.Status,
        },
        { status: 400 }
      );
    }

    if (slotIndex >= schedulingRequest.ProposedSlots.length) {
      return NextResponse.json(
        { error: 'Slot index out of range' },
        { status: 400 }
      );
    }

    const selectedSlot = schedulingRequest.ProposedSlots[slotIndex];

    // Mark selected slot
    await prisma.proposedSlots.updateMany({
      where: { RequestId: schedulingRequestId, IsSelected: true },
      data: { IsSelected: false },
    });
    await prisma.proposedSlots.update({
      where: { SlotId: selectedSlot.SlotId },
      data: { IsSelected: true },
    });

    // Create calendar event
    let calendarEventId: string | null = null;
    const googleAccount = schedulingRequest.Users.CalendarAccounts?.[0];

    if (googleAccount) {
      try {
        calendarEventId = await createGoogleCalendarEvent(
          googleAccount.CalendarAccountId,
          {
            summary: schedulingRequest.Title || 'Meeting',
            description: schedulingRequest.OriginalText || '',
            startTime: selectedSlot.StartTimeUtc,
            endTime: selectedSlot.EndTimeUtc,
            attendees: schedulingRequest.Participants
              .map((p: { Email: string | null }) => p.Email)
              .filter(Boolean) as string[],
          }
        );

        // Save event to database
        await prisma.events.create({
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

        logger.info('Calendar event created from external reply', {
          requestId: schedulingRequestId,
          calendarEventId,
        });
      } catch (error) {
        logger.error('Failed to create calendar event from external reply', {
          error: (error as Error).message,
          requestId: schedulingRequestId,
        });
      }
    }

    // Update request status to Booked
    await prisma.schedulingRequests.update({
      where: { RequestId: schedulingRequestId },
      data: { Status: 'Booked' },
    });

    // Update participant attendance status
    if (email) {
      await prisma.participants.updateMany({
        where: {
          RequestId: schedulingRequestId,
          Email: email,
        },
        data: { AttendanceStatus: 'Confirmed' },
      });
    }

    // Update email thread status
    await prisma.emailThreads.updateMany({
      where: { RequestId: schedulingRequestId },
      data: { Status: 'Closed' },
    });

    // Send confirmation email to external party
    const organizerName = schedulingRequest.Users.DisplayName || schedulingRequest.Users.Email;
    const respondentName = email
      ? schedulingRequest.Participants.find((p: { Email: string | null; Name: string | null }) => p.Email === email)?.Name || email
      : 'Participant';

    try {
      const confirmEmail = await composeConfirmationEmail(
        email || '',
        respondentName,
        organizerName,
        schedulingRequest.Title || 'Meeting',
        { start: selectedSlot.StartTimeUtc, end: selectedSlot.EndTimeUtc },
        undefined,
        schedulingRequest.Users.TimeZone || 'UTC'
      );

      const dateStr = selectedSlot.StartTimeUtc.toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      });
      const timeStr = selectedSlot.StartTimeUtc.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
      });

      const confirmHtml = `
        <html>
          <body style="font-family: Arial, sans-serif; color: #333; max-width: 600px; margin: 0 auto;">
            <div style="background: linear-gradient(135deg, #10b981 0%, #059669 100%); padding: 24px; border-radius: 12px 12px 0 0;">
              <h2 style="color: white; margin: 0;">✅ Meeting Confirmed!</h2>
            </div>
            <div style="padding: 24px; border: 1px solid #e5e7eb; border-top: none; border-radius: 0 0 12px 12px;">
              <p>Hi ${respondentName},</p>
              <p>Great news! Your meeting has been confirmed.</p>
              <div style="background: #f0fdf4; padding: 16px; border-radius: 8px; margin: 16px 0; border-left: 4px solid #10b981;">
                <p style="margin: 4px 0;"><strong>📅 ${schedulingRequest.Title || 'Meeting'}</strong></p>
                <p style="margin: 4px 0;">🕐 ${dateStr} at ${timeStr}</p>
                <p style="margin: 4px 0;">👥 Organized by ${organizerName}</p>
              </div>
              ${calendarEventId ? '<p>A calendar invitation has been sent to your email.</p>' : ''}
              <p>Best regards,<br/>${organizerName}</p>
            </div>
          </body>
        </html>
      `;

      if (email) {
        await sendEmail({
          to: email,
          subject: confirmEmail.subject || `Meeting Confirmed: ${schedulingRequest.Title}`,
          htmlBody: confirmHtml,
          textBody: confirmEmail.body,
        });

        logger.info('Confirmation email sent to external party', {
          requestId: schedulingRequestId,
          recipientEmail: email,
        });
      }
    } catch (error) {
      logger.error('Failed to send confirmation email', {
        error: (error as Error).message,
        requestId: schedulingRequestId,
      });
    }

    // Also send confirmation to organizer
    try {
      const dateStr = selectedSlot.StartTimeUtc.toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      });
      const timeStr = selectedSlot.StartTimeUtc.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
      });

      await sendEmail({
        to: schedulingRequest.Users.Email,
        subject: `Meeting Confirmed: ${schedulingRequest.Title || 'Meeting'}`,
        htmlBody: `
          <html>
            <body style="font-family: Arial, sans-serif; color: #333;">
              <h2>🎉 Meeting Confirmed!</h2>
              <p><strong>${respondentName}</strong> has confirmed the meeting.</p>
              <div style="background: #f0fdf4; padding: 16px; border-radius: 8px; border-left: 4px solid #10b981;">
                <p><strong>${schedulingRequest.Title || 'Meeting'}</strong></p>
                <p>📅 ${dateStr} at ${timeStr}</p>
                <p>👥 ${respondentName}</p>
              </div>
              ${calendarEventId ? '<p>✅ Added to your Google Calendar.</p>' : ''}
            </body>
          </html>
        `,
        textBody: `Meeting Confirmed: ${schedulingRequest.Title}\n${dateStr} at ${timeStr}\nConfirmed by: ${respondentName}`,
      });
    } catch (error) {
      logger.error('Failed to send organizer confirmation email', {
        error: (error as Error).message,
      });
    }

    const dateStr = selectedSlot.StartTimeUtc.toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });
    const timeStr = selectedSlot.StartTimeUtc.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });

    // Push real-time update to organizer's web UI
    const bookedMsg = `Meeting confirmed for ${dateStr} at ${timeStr}. A confirmation email has been sent.`;
    emitRequestUpdate(schedulingRequest.UserId, {
      requestId: schedulingRequestId,
      status: 'Booked',
      title: schedulingRequest.Title || 'Meeting',
      message: bookedMsg,
    });
    emitChatMessage(schedulingRequest.UserId, {
      id: randomUUID(),
      role: 'assistant',
      content: `📬 **External reply received!** ${respondentName} confirmed the meeting: ${schedulingRequest.Title || 'Meeting'} on ${dateStr} at ${timeStr}.`,
      timestamp: new Date().toISOString(),
    });

    return NextResponse.json({
      success: true,
      status: 'Booked',
      message: bookedMsg,
      event: {
        title: schedulingRequest.Title || 'Meeting',
        startTime: selectedSlot.StartTimeUtc.toISOString(),
        endTime: selectedSlot.EndTimeUtc.toISOString(),
      },
    });
  } catch (error) {
    logger.error('External reply POST error', {
      error: (error as Error).message,
    });

    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
