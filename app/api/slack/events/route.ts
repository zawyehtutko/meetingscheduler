import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { logger } from '@/lib/logger';
import {
  processSchedulingRequest as processWithAgent,
  confirmSlotSelection,
  handleRescheduleFollowUp,
  getRescheduleState,
  handleCancelFollowUp,
  getCancelState,
  handleProviderSelectionFollowUp,
  getProviderSelectionState,
} from '@/lib/agents/scheduler-agent';
import { v4 as uuid } from 'uuid';
import crypto from 'crypto';
import { emitChatMessage, emitRequestUpdate } from '@/lib/ws-events';
import { setRequestSlackThreadContext, clearRequestSlackThreadContext } from '@/lib/slack-thread-context';
import { ensureEmailReplyPollerStarted } from '@/lib/email-reply-poller';

/**
 * Verify Slack request signature
 */
function verifySlackSignature(
  signingSecret: string,
  requestSignature: string,
  timestamp: string,
  body: string
): boolean {
  try {
    // Verify timestamp is within 5 minutes
    const currentTime = Math.floor(Date.now() / 1000);
    if (Math.abs(currentTime - parseInt(timestamp)) > 60 * 5) {
      return false;
    }

    // Compute signature
    const sigBasestring = `v0:${timestamp}:${body}`;
    const mySignature =
      'v0=' +
      crypto
        .createHmac('sha256', signingSecret)
        .update(sigBasestring)
        .digest('hex');

    // Use timingSafeEqual only if both strings are same length
    if (mySignature.length !== requestSignature.length) {
      return false;
    }

    return crypto.timingSafeEqual(
      Buffer.from(mySignature),
      Buffer.from(requestSignature)
    );
  } catch (error) {
    logger.error('Signature verification error', { error: (error as Error).message });
    return false;
  }
}

/**
 * Send message to Slack channel or DM
 * @param target - User ID (for DM) or Channel ID (for channel reply)
 * @param message - Message text to send
 * @param botToken - Slack bot token
 * @param replyToChannel - If true, send directly to channel; if false, open DM first
 * @param threadTs - If provided, reply inside this thread instead of posting a new message
 */
async function sendSlackMessage(
  target: string,
  message: string,
  botToken: string,
  replyToChannel: boolean = false,
  threadTs?: string
): Promise<boolean> {
  try {
    let channelId = target;

    // If not replying to a channel, open a DM first
    if (!replyToChannel) {
      const channelResponse = await fetch('https://slack.com/api/conversations.open', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${botToken}`,
        },
        body: JSON.stringify({
          users: target,
        }),
      });

      const channelData = await channelResponse.json();
      if (!channelData.ok) {
        logger.error('Failed to open Slack DM channel', { 
          error: channelData.error,
          userId: target 
        });
        return false;
      }

      channelId = channelData.channel.id;
    }

    // Build payload — include thread_ts when replying inside a thread
    const payload: Record<string, string> = {
      channel: channelId,
      text: message,
    };
    if (threadTs) {
      payload.thread_ts = threadTs;
    }

    // Send the message to the channel (or thread)
    const response = await fetch('https://slack.com/api/chat.postMessage', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${botToken}`,
      },
      body: JSON.stringify(payload),
    });

    const data = await response.json();
    if (!data.ok) {
      logger.error('Failed to send Slack message', { error: data.error, channelId, threadTs });
      return false;
    }
    
    logger.info('Slack message sent successfully', { target, channelId, replyToChannel, threadTs });
    return true;
  } catch (error) {
    logger.error('Error sending Slack message', { 
      error: (error as Error).message,
      target 
    });
    return false;
  }
}

/**
 * Process scheduling request from Slack message using AI Agent
 * @param replyChannelId - If provided, reply to this channel; otherwise reply via DM
 * @param threadTs - If provided, reply inside this thread
 */
async function processSchedulingRequest(
  slackUserId: string,
  slackTeamId: string,
  messageText: string,
  botToken: string,
  replyChannelId?: string,
  threadTs?: string
): Promise<void> {
  try {
    logger.info('Processing Slack scheduling request with AI agent', {
      slackUserId,
      messageLength: messageText.length,
    });

    // Find user by Slack ID
    const user = await prisma.users.findFirst({
      where: {
        SlackUserId: slackUserId,
        SlackTeamId: slackTeamId,
      },
      include: {
        CalendarAccounts: {
          where: {
            IsActive: true,
          },
        },
      },
    });

    // Determine where to send the reply
    const replyTarget = replyChannelId || slackUserId;
    const replyToChannel = !!replyChannelId;

    if (!user) {
      await sendSlackMessage(
        replyTarget,
        "👋 Hi! I need to set up your account first.\n\n**Setup Steps:**\n1. Visit: " + process.env.NEXT_PUBLIC_APP_URL + "/connect\n2. Connect your Slack account (this links you to the app)\n3. Connect your Google Calendar (so I can check availability)\n\nOnce connected, message me again and I'll help you schedule meetings! 🗓️",
        botToken,
        replyToChannel,
        threadTs
      );
      return;
    }

    // Use AI agent to process the request
    const agentResponse = await processWithAgent(messageText, user.UserId, {
      platform: 'slack',
      channelId: replyTarget,
    });

    // Send agent's response to Slack (in the same thread if applicable)
    await sendSlackMessage(replyTarget, agentResponse.message, botToken, replyToChannel, threadTs);

    // Push real-time update to web UI
    emitChatMessage(user.UserId, {
      id: uuid(),
      role: 'assistant',
      content: `[Slack] ${agentResponse.message}`,
      timestamp: new Date().toISOString(),
    });

    logger.info('AI agent response sent to Slack', {
      userId: user.UserId,
      hasSlots: !!agentResponse.slots && agentResponse.slots.length > 0,
    });
  } catch (error) {
    logger.error('Error processing Slack scheduling request with AI', {
      error: (error as Error).message,
      stack: (error as Error).stack,
      slackUserId,
    });

    const replyTarget = replyChannelId || slackUserId;
    const replyToChannel = !!replyChannelId;
    await sendSlackMessage(
      replyTarget,
      '❌ Sorry, I encountered an error processing your request. Please try again.',
      botToken,
      replyToChannel,
      threadTs
    );
  }
}

/**
 * Process slot selection from Slack message using AI Agent
 */
async function processSlotSelection(
  slackUserId: string,
  slackTeamId: string,
  message: string,
  botToken: string,
  replyChannelId?: string,
  threadTs?: string
): Promise<boolean> {
  try {
    // Check if message is a number (1, 2, or 3)
    const slotNumber = parseInt(message.trim());
    if (isNaN(slotNumber) || slotNumber < 1 || slotNumber > 3) {
      return false; // Not a slot selection
    }

    const replyTarget = replyChannelId || slackUserId;
    const replyToChannel = !!replyChannelId;

    // Find user
    const user = await prisma.users.findFirst({
      where: {
        SlackUserId: slackUserId,
        SlackTeamId: slackTeamId,
      },
    });

    if (!user) {
      return false;
    }

    // Find the most recent Proposed scheduling request
    const schedulingRequest = await prisma.schedulingRequests.findFirst({
      where: {
        UserId: user.UserId,
        Status: 'Proposed',
      },
      orderBy: {
        CreatedAtUtc: 'desc',
      },
    });

    if (!schedulingRequest) {
      await sendSlackMessage(
        replyTarget,
        "❌ I couldn't find any pending slot selections. Please request a new meeting time.",
        botToken,
        replyToChannel,
        threadTs
      );
      return true;
    }

    // Use AI agent to confirm the slot
    const confirmation = await confirmSlotSelection(
      user.UserId,
      schedulingRequest.RequestId,
      slotNumber - 1 // Agent uses 0-based indexing
    );

    // Send confirmation message to Slack
    await sendSlackMessage(
      replyTarget,
      confirmation.message,
      botToken,
      replyToChannel,
      threadTs
    );

    const isExternalProposalFlow = /proposal email sent/i.test(confirmation.message);
    if (replyChannelId && isExternalProposalFlow) {
      await setRequestSlackThreadContext(
        schedulingRequest.RequestId,
        replyChannelId,
        threadTs
      );
    } else {
      await clearRequestSlackThreadContext(schedulingRequest.RequestId);
    }

    // Push real-time update to web UI
    emitChatMessage(user.UserId, {
      id: uuid(),
      role: 'assistant',
      content: `[Slack] ${confirmation.message}`,
      timestamp: new Date().toISOString(),
    });

    emitRequestUpdate(user.UserId, {
      requestId: schedulingRequest.RequestId,
      status: 'Confirmed',
      message: confirmation.message,
    });

    logger.info('Slot confirmed via AI agent', {
      userId: user.UserId,
      requestId: schedulingRequest.RequestId,
      slotNumber,
      replyToChannel,
      threadTs,
    });

    return true;
  } catch (error) {
    logger.error('Error processing slot selection', {
      error: (error as Error).message,
      slackUserId,
    });
    return false;
  }
}

/**
 * Unified message handler. Priority:
 * 1. Active provider selection conversation
 * 2. Active cancel conversation
 * 3. Active reschedule conversation (multi-step state)
 * 4. Slot selection for a pending proposal (1/2/3)
 * 5. New scheduling/general request
 */
async function processRescheduleOrNormal(
  slackUserId: string,
  slackTeamId: string,
  messageText: string,
  botToken: string,
  replyChannelId?: string,
  threadTs?: string
): Promise<void> {
  try {
    // Find user
    const user = await prisma.users.findFirst({
      where: {
        SlackUserId: slackUserId,
        SlackTeamId: slackTeamId,
      },
      include: {
        CalendarAccounts: { where: { IsActive: true } },
      },
    });

    const replyTarget = replyChannelId || slackUserId;
    const replyToChannel = !!replyChannelId;

    if (!user) {
      // Not registered — show setup message (delegate to normal flow)
      await processSchedulingRequest(slackUserId, slackTeamId, messageText, botToken, replyChannelId, threadTs);
      return;
    }

    // 1) Check if user has a pending provider selection (Google vs Outlook)
    const providerState = getProviderSelectionState(user.UserId);
    if (providerState) {
      logger.info('Handling provider selection follow-up', {
        userId: user.UserId,
        message: messageText,
      });

      const response = await handleProviderSelectionFollowUp(user.UserId, messageText);
      if (response) {
        await sendSlackMessage(replyTarget, response.message, botToken, replyToChannel, threadTs);
        return;
      }
    }

    // 2) Check if user has an active cancel conversation
    const cancelState = getCancelState(user.UserId);
    if (cancelState) {
      logger.info('Handling cancel follow-up', {
        userId: user.UserId,
        step: cancelState.step,
        message: messageText,
      });

      const response = await handleCancelFollowUp(user.UserId, messageText);
      if (response) {
        await sendSlackMessage(replyTarget, response.message, botToken, replyToChannel, threadTs);
        return;
      }
    }

    // 3) Check if user has an active reschedule conversation
    const rescheduleState = getRescheduleState(user.UserId);
    if (rescheduleState) {
      logger.info('Handling reschedule follow-up', {
        userId: user.UserId,
        step: rescheduleState.step,
        message: messageText,
      });

      const response = await handleRescheduleFollowUp(user.UserId, messageText, user);
      if (response) {
        await sendSlackMessage(replyTarget, response.message, botToken, replyToChannel, threadTs);
        return;
      }
      // If null returned, state was cleared — fall through to normal processing
    }

    // 4) Check if this is a slot selection (1, 2, or 3) for a pending proposal
    const isSlotSelection = await processSlotSelection(
      slackUserId,
      slackTeamId,
      messageText,
      botToken,
      replyChannelId,
      threadTs
    );
    if (isSlotSelection) return;

    // 5) Not a follow-up — treat as a new request
    await processSchedulingRequest(slackUserId, slackTeamId, messageText, botToken, replyChannelId, threadTs);
  } catch (error) {
    logger.error('Error in processRescheduleOrNormal', {
      error: (error as Error).message,
      slackUserId,
    });
    await sendSlackMessage(
      replyChannelId || slackUserId,
      '❌ Sorry, I encountered an error processing your request. Please try again.',
      botToken,
      !!replyChannelId,
      threadTs
    );
  }
}

/**
 * POST /api/slack/events
 * Handle incoming Slack events
 */
export async function POST(request: NextRequest) {
  try {
    ensureEmailReplyPollerStarted();

    // Get raw body for signature verification
    const body = await request.text();
    const payload = JSON.parse(body);

    // Verify Slack signature
    const signingSecret = process.env.SLACK_SIGNING_SECRET || '';
    const requestSignature = request.headers.get('x-slack-signature') || '';
    const timestamp = request.headers.get('x-slack-request-timestamp') || '';

    if (signingSecret && !verifySlackSignature(signingSecret, requestSignature, timestamp, body)) {
      logger.warn('Invalid Slack signature');
      return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
    }

    // Handle URL verification challenge
    if (payload.type === 'url_verification') {
      logger.info('Slack URL verification challenge received');
      return NextResponse.json({ challenge: payload.challenge });
    }

    // Handle event callbacks
    if (payload.type === 'event_callback') {
      const event = payload.event;

      // Ignore bot messages to prevent loops
      if (event.bot_id || event.subtype === 'bot_message') {
        return NextResponse.json({ ok: true });
      }

      // Handle direct messages
      if (event.type === 'message' && event.channel_type === 'im') {
        const slackUserId = event.user;
        const slackTeamId = payload.team_id;
        const messageText = event.text;
        const botToken = process.env.SLACK_BOT_TOKEN || '';
        const threadTs: string | undefined = event.thread_ts || undefined;

        processRescheduleOrNormal(slackUserId, slackTeamId, messageText, botToken, undefined, threadTs).catch(
          (error) => {
            logger.error('Error in background processing', { error: error.message });
          }
        );

        // Respond to Slack immediately
        return NextResponse.json({ ok: true });
      }

      // Handle app mentions - reply in the same channel (and thread if threaded)
      if (event.type === 'app_mention') {
        const slackUserId = event.user;
        const slackTeamId = payload.team_id;
        const channelId = event.channel;
        // Remove bot mention from text
        const messageText = event.text.replace(/<@[A-Z0-9]+>/g, '').trim();
        const botToken = process.env.SLACK_BOT_TOKEN || '';
        // Reply in the same thread if the mention was inside a thread
        const threadTs: string | undefined = event.thread_ts || event.ts;

        processRescheduleOrNormal(slackUserId, slackTeamId, messageText, botToken, channelId, threadTs).catch(
          (error) => {
            logger.error('Error in background processing', { error: error.message });
          }
        );

        return NextResponse.json({ ok: true });
      }

      // Handle channel / group messages (thread replies)
      // When a user replies inside a thread in a channel, the bot responds in that thread.
      // Requires the `message.channels` and `message.groups` event subscriptions in your Slack app.
      if (
        event.type === 'message' &&
        !event.subtype &&
        (event.channel_type === 'channel' || event.channel_type === 'group') &&
        event.thread_ts  // Only respond to thread replies, not every channel message
      ) {
        const slackUserId = event.user;
        const slackTeamId = payload.team_id;
        const channelId = event.channel;
        const messageText = (event.text || '').replace(/<@[A-Z0-9]+>/g, '').trim();
        const botToken = process.env.SLACK_BOT_TOKEN || '';
        const threadTs: string = event.thread_ts;

        if (!messageText) {
          return NextResponse.json({ ok: true });
        }

        logger.info('Handling channel thread reply', {
          slackUserId,
          channelId,
          threadTs,
        });

        processRescheduleOrNormal(slackUserId, slackTeamId, messageText, botToken, channelId, threadTs).catch(
          (error) => {
            logger.error('Error in thread reply processing', { error: error.message });
          }
        );

        return NextResponse.json({ ok: true });
      }
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    logger.error('Slack events error', { error: (error as Error).message });
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
