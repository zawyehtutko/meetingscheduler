import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { logger } from '@/lib/logger';
import { fetchUnreadReplies, extractSlotSelection } from '@/lib/gmail-reader';
import { createEvent } from '@/lib/calendar-provider';
import type { CalendarAccountInfo, CalendarProvider } from '@/lib/calendar-provider';
import { getRequestProvider } from '@/lib/agents/scheduler-agent';
import { sendEmail } from '@/lib/email';
import { composeConfirmationEmail } from '@/lib/agents/email-composer';
import { emitRequestUpdate, emitChatMessage } from '@/lib/ws-events';
import { randomUUID } from 'crypto';
import { sendSlackMessage as sendSlackApiMessage } from '@/lib/slack';
import { getRequestSlackThreadContext, clearRequestSlackThreadContext } from '@/lib/slack-thread-context';
import { ensureEmailReplyPollerStarted, getEmailReplyPollerStatus } from '@/lib/email-reply-poller';

/**
 * POST /api/email/inbound
 * Poll Gmail for replies to proposal emails and process slot selections.
 * Called periodically by the client or a cron job.
 */
export async function POST() {
  try {
    logger.info('Starting email reply polling');

    // Fetch unread replies from Gmail
    const replies = await fetchUnreadReplies();

    if (replies.length === 0) {
      return NextResponse.json({
        success: true,
        processed: 0,
        message: 'No new replies found',
      });
    }

    logger.info('Processing email replies', { count: replies.length });

    let processed = 0;
    const results: Array<{ from: string; status: string; requestId?: string }> = [];
    const threadInclude = {
      SchedulingRequests: {
        include: {
          ProposedSlots: { orderBy: { RankScore: 'desc' as const } },
          Participants: true,
          Users: {
            include: {
              CalendarAccounts: {
                where: { IsActive: true },
              },
            },
          },
        },
      },
    };

    for (const reply of replies) {
      try {
        const normalizedFrom = (reply.from || '').trim().toLowerCase();
        const referenceIds = (reply.references?.match(/<[^>]+>/g) || []).map((id) => id.trim());

        // Find the email thread by matching the In-Reply-To or References header
        // against our stored LastMessageId
        let thread = null;

        if (reply.inReplyTo) {
          thread = await prisma.emailThreads.findFirst({
            where: { LastMessageId: reply.inReplyTo },
            include: threadInclude,
          });
        }

        if (!thread && referenceIds.length > 0) {
          thread = await prisma.emailThreads.findFirst({
            where: {
              LastMessageId: { in: referenceIds },
            },
            include: threadInclude,
            orderBy: { CreatedAtUtc: 'desc' },
          });
        }

        // Also try matching by sender email + active request
        if (!thread && normalizedFrom) {
          thread = await prisma.emailThreads.findFirst({
            where: {
              ExternalEmail: normalizedFrom,
              Status: 'Sent',
              SchedulingRequests: { Status: 'AwaitingExternalReply' },
            },
            include: threadInclude,
            orderBy: { CreatedAtUtc: 'desc' },
          });
        }

        if (!thread) {
          logger.warn('No matching email thread found for reply', {
            from: reply.from,
            subject: reply.subject,
            inReplyTo: reply.inReplyTo,
            references: reply.references,
          });
          results.push({ from: reply.from, status: 'no_thread_found' });
          continue;
        }

        const schedulingRequest = thread.SchedulingRequests;

        // Skip if already booked
        if (schedulingRequest.Status !== 'AwaitingExternalReply') {
          logger.info('Request already processed', {
            requestId: schedulingRequest.RequestId,
            status: schedulingRequest.Status,
          });
          results.push({
            from: reply.from,
            status: 'already_processed',
            requestId: schedulingRequest.RequestId,
          });
          continue;
        }

        // Extract slot selection from reply text
        const slotIndex = extractSlotSelection(reply.textBody);

        if (slotIndex === undefined || slotIndex >= schedulingRequest.ProposedSlots.length) {
          logger.warn('Could not extract valid slot selection from reply', {
            from: reply.from,
            requestId: schedulingRequest.RequestId,
            textBody: reply.textBody.substring(0, 200),
          });

          // Update thread status to Replied (unclear)
          await prisma.emailThreads.update({
            where: { ThreadId: thread.ThreadId },
            data: { Status: 'Replied' },
          });

          results.push({
            from: reply.from,
            status: 'unclear_selection',
            requestId: schedulingRequest.RequestId,
          });
          continue;
        }

        const selectedSlot = schedulingRequest.ProposedSlots[slotIndex];

        logger.info('Slot selected from email reply', {
          requestId: schedulingRequest.RequestId,
          from: reply.from,
          slotIndex,
          startTime: selectedSlot.StartTimeUtc,
        });

        // Mark selected slot
        await prisma.proposedSlots.updateMany({
          where: { RequestId: schedulingRequest.RequestId, IsSelected: true },
          data: { IsSelected: false },
        });
        await prisma.proposedSlots.update({
          where: { SlotId: selectedSlot.SlotId },
          data: { IsSelected: true },
        });

        // Create calendar event using the correct provider
        let calendarEventId: string | null = null;
        const calendarAccounts = schedulingRequest.Users.CalendarAccounts || [];

        // Determine which provider to use:
        // 1) In-memory request→provider map (set when user originally chose)
        // 2) First available account (prefer microsoft if user chose Outlook originally)
        const storedProvider = getRequestProvider(schedulingRequest.RequestId);
        const calAccount = storedProvider
          ? calendarAccounts.find((a: { Provider: string }) => a.Provider.toLowerCase() === storedProvider)
          : calendarAccounts[0];

        if (calAccount) {
          const provider = calAccount.Provider.toLowerCase() as CalendarProvider;
          const accountInfo: CalendarAccountInfo = {
            calendarAccountId: calAccount.CalendarAccountId,
            provider,
            accountEmail: calAccount.AccountEmail || '',
          };

          try {
            calendarEventId = await createEvent(accountInfo, {
              summary: schedulingRequest.Title || 'Meeting',
              description: schedulingRequest.OriginalText || '',
              startTime: selectedSlot.StartTimeUtc,
              endTime: selectedSlot.EndTimeUtc,
              attendees: schedulingRequest.Participants
                .map((p: { Email: string | null }) => p.Email)
                .filter(Boolean) as string[],
            });

            await prisma.events.create({
              data: {
                RequestId: schedulingRequest.RequestId,
                Provider: provider,
                ProviderEventId: calendarEventId || '',
                Title: schedulingRequest.Title || 'Meeting',
                StartTimeUtc: selectedSlot.StartTimeUtc,
                EndTimeUtc: selectedSlot.EndTimeUtc,
                Importance: selectedSlot.Important ? 'Protected' : 'Movable',
              },
            });

            logger.info('Calendar event created from email reply', {
              requestId: schedulingRequest.RequestId,
              calendarEventId,
              provider,
            });
          } catch (calError) {
            logger.error('Failed to create calendar event from email reply', {
              error: (calError as Error).message,
              requestId: schedulingRequest.RequestId,
              provider,
            });
          }
        }

        // Update request status to Booked
        await prisma.schedulingRequests.update({
          where: { RequestId: schedulingRequest.RequestId },
          data: { Status: 'Booked' },
        });

        // Update participant attendance
        await prisma.participants.updateMany({
          where: {
            RequestId: schedulingRequest.RequestId,
            Email: reply.from,
          },
          data: { AttendanceStatus: 'Confirmed' },
        });

        // Update email thread
        await prisma.emailThreads.update({
          where: { ThreadId: thread.ThreadId },
          data: { Status: 'Closed' },
        });

        // Send confirmation emails
        const organizerName = schedulingRequest.Users.DisplayName || schedulingRequest.Users.Email;
        const respondentName = schedulingRequest.Participants.find(
          (p: { Email: string | null; Name: string | null }) => p.Email === reply.from
        )?.Name || reply.from;

        const dateStr = selectedSlot.StartTimeUtc.toLocaleDateString('en-US', {
          weekday: 'long', month: 'long', day: 'numeric', year: 'numeric',
        });
        const timeStr = selectedSlot.StartTimeUtc.toLocaleTimeString('en-US', {
          hour: '2-digit', minute: '2-digit',
        });

        // Confirmation to external party
        try {
          const confirmEmail = await composeConfirmationEmail(
            reply.from,
            respondentName,
            organizerName,
            schedulingRequest.Title || 'Meeting',
            { start: selectedSlot.StartTimeUtc, end: selectedSlot.EndTimeUtc },
            undefined,
            schedulingRequest.Users.TimeZone || 'UTC'
          );

          await sendEmail({
            to: reply.from,
            subject: confirmEmail.subject || `Meeting Confirmed: ${schedulingRequest.Title}`,
            htmlBody: `
              <html>
                <body style="font-family: Arial, sans-serif; color: #333;">
                  <h2>✅ Meeting Confirmed!</h2>
                  <p>Hi ${respondentName},</p>
                  <p>Your meeting has been confirmed based on your email reply.</p>
                  <div style="background: #f0fdf4; padding: 16px; border-radius: 8px; border-left: 4px solid #10b981;">
                    <p><strong>📅 ${schedulingRequest.Title || 'Meeting'}</strong></p>
                    <p>🕐 ${dateStr} at ${timeStr}</p>
                    <p>👥 Organized by ${organizerName}</p>
                  </div>
                  ${calendarEventId ? '<p>A calendar invitation has been sent to your email.</p>' : ''}
                  <p>Best regards,<br/>${organizerName}</p>
                </body>
              </html>
            `,
            textBody: confirmEmail.body,
          });
        } catch (emailErr) {
          logger.error('Failed to send confirmation to external party', {
            error: (emailErr as Error).message,
          });
        }

        // Confirmation to organizer
        try {
          await sendEmail({
            to: schedulingRequest.Users.Email,
            subject: `Meeting Confirmed: ${schedulingRequest.Title || 'Meeting'}`,
            htmlBody: `
              <html>
                <body style="font-family: Arial, sans-serif; color: #333;">
                  <h2>🎉 Meeting Confirmed via Email Reply!</h2>
                  <p><strong>${respondentName}</strong> replied to your proposal email and selected <strong>Option ${slotIndex + 1}</strong>.</p>
                  <div style="background: #f0fdf4; padding: 16px; border-radius: 8px; border-left: 4px solid #10b981;">
                    <p><strong>${schedulingRequest.Title || 'Meeting'}</strong></p>
                    <p>📅 ${dateStr} at ${timeStr}</p>
                    <p>👥 ${respondentName}</p>
                  </div>
                  ${calendarEventId ? '<p>✅ Added to your Google Calendar.</p>' : ''}
                </body>
              </html>
            `,
            textBody: `Meeting Confirmed: ${schedulingRequest.Title}\n${dateStr} at ${timeStr}\nConfirmed by: ${respondentName} (replied Option ${slotIndex + 1} via email)`,
          });
        } catch (emailErr) {
          logger.error('Failed to send organizer confirmation', {
            error: (emailErr as Error).message,
          });
        }

        const assistantContent = `Email reply received: ${respondentName} confirmed the meeting "${schedulingRequest.Title || 'Meeting'}" for ${dateStr} at ${timeStr}. It has been added to your calendar.`;

        await prisma.conversationMessages.create({
          data: {
            RequestId: schedulingRequest.RequestId,
            SenderRole: 'bot',
            MessageText: assistantContent,
          },
        });

        // Push real-time WS notification to organizer
        emitRequestUpdate(schedulingRequest.UserId, {
          requestId: schedulingRequest.RequestId,
          status: 'Booked',
          title: schedulingRequest.Title || 'Meeting',
          message: `${respondentName} confirmed via email reply - ${dateStr} at ${timeStr}`,
        });
        emitChatMessage(schedulingRequest.UserId, {
          id: randomUUID(),
          role: 'assistant',
          content: assistantContent,
          timestamp: new Date().toISOString(),
        });

        // If this request originated from a Slack thread, notify that thread too.
        const slackContext = await getRequestSlackThreadContext(schedulingRequest.RequestId);
        const botToken = process.env.SLACK_BOT_TOKEN || '';
        const slackMessage = `📬 ${assistantContent}`;
        if (slackContext && botToken) {
          const slackSendResult = await sendSlackApiMessage(botToken, {
            channel: slackContext.channelId,
            threadTs: slackContext.threadTs,
            text: slackMessage,
          });

          if (!slackSendResult.ok) {
            logger.warn('Failed to post email reply result to Slack thread', {
              requestId: schedulingRequest.RequestId,
              channelId: slackContext.channelId,
              threadTs: slackContext.threadTs,
              error: slackSendResult.error,
            });
          }
        } else if (botToken && schedulingRequest.Users.SlackUserId) {
          const dmSendResult = await sendSlackApiMessage(botToken, {
            channel: schedulingRequest.Users.SlackUserId,
            text: slackMessage,
          });

          if (!dmSendResult.ok) {
            logger.warn('Failed to post email reply result to Slack DM fallback', {
              requestId: schedulingRequest.RequestId,
              slackUserId: schedulingRequest.Users.SlackUserId,
              error: dmSendResult.error,
            });
          }
        } else {
          logger.warn('No Slack thread context available for email reply notification', {
            requestId: schedulingRequest.RequestId,
            hasContext: !!slackContext,
            hasBotToken: !!botToken,
          });
        }
        await clearRequestSlackThreadContext(schedulingRequest.RequestId);

        processed++;
        results.push({
          from: reply.from,
          status: 'booked',
          requestId: schedulingRequest.RequestId,
        });

      } catch (replyErr) {
        logger.error('Failed to process email reply', {
          error: (replyErr as Error).message,
          from: reply.from,
        });
        results.push({ from: reply.from, status: 'error' });
      }
    }

    logger.info('Email reply polling complete', {
      total: replies.length,
      processed,
    });

    return NextResponse.json({
      success: true,
      total: replies.length,
      processed,
      results,
    });
  } catch (error) {
    logger.error('Email polling error', {
      error: (error as Error).message,
    });

    return NextResponse.json(
      { error: 'Failed to poll emails', details: (error as Error).message },
      { status: 500 }
    );
  }
}

/**
 * GET /api/email/inbound
 * Health check / status for the email polling endpoint
 */
export async function GET() {
  ensureEmailReplyPollerStarted();

  const hasCredentials = !!(process.env.SMTP_USER && process.env.SMTP_PASS);

  let pendingCount = 0;
  try {
    pendingCount = await prisma.schedulingRequests.count({
      where: { Status: 'AwaitingExternalReply' },
    });
  } catch {
    // ignore
  }

  return NextResponse.json({
    status: 'ok',
    configured: hasCredentials,
    pendingRequests: pendingCount,
    poller: getEmailReplyPollerStatus(),
  });
}

