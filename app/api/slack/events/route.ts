import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { logger } from '@/lib/logger';
import { runAgentTurn } from '@/lib/agents/runtime/run-agent';
import { v4 as uuid } from 'uuid';
import crypto from 'crypto';
import { emitChatMessage } from '@/lib/ws-events';
import {
  setRequestSlackThreadContext,
  clearRequestSlackThreadContext,
} from '@/lib/slack-thread-context';
import { ensureEmailReplyPollerStarted } from '@/lib/email-reply-poller';

/**
 * Verify Slack request signature.
 */
function verifySlackSignature(
  signingSecret: string,
  requestSignature: string,
  timestamp: string,
  body: string
): boolean {
  try {
    const currentTime = Math.floor(Date.now() / 1000);
    if (Math.abs(currentTime - parseInt(timestamp, 10)) > 60 * 5) {
      return false;
    }

    const sigBasestring = `v0:${timestamp}:${body}`;
    const mySignature =
      'v0=' +
      crypto
        .createHmac('sha256', signingSecret)
        .update(sigBasestring)
        .digest('hex');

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
 * Send a message to Slack channel or DM.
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

    if (!replyToChannel) {
      const channelResponse = await fetch('https://slack.com/api/conversations.open', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${botToken}`,
        },
        body: JSON.stringify({ users: target }),
      });

      const channelData = await channelResponse.json();
      if (!channelData.ok) {
        logger.error('Failed to open Slack DM channel', {
          error: channelData.error,
          userId: target,
        });
        return false;
      }

      channelId = channelData.channel.id;
    }

    const payload: Record<string, string> = {
      channel: channelId,
      text: message,
    };
    if (threadTs) payload.thread_ts = threadTs;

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
      logger.error('Failed to send Slack message', {
        error: data.error,
        channelId,
        threadTs,
      });
      return false;
    }

    logger.info('Slack message sent successfully', {
      target,
      channelId,
      replyToChannel,
      threadTs,
    });
    return true;
  } catch (error) {
    logger.error('Error sending Slack message', {
      error: (error as Error).message,
      target,
    });
    return false;
  }
}

/**
 * Process a Slack message using the unified runtime facade.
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
    logger.info('Processing Slack message with unified agent runtime', {
      slackUserId,
      messageLength: messageText.length,
    });

    const user = await prisma.users.findFirst({
      where: {
        SlackUserId: slackUserId,
        SlackTeamId: slackTeamId,
      },
      include: {
        CalendarAccounts: {
          where: { IsActive: true },
        },
      },
    });

    const replyTarget = replyChannelId || slackUserId;
    const replyToChannel = !!replyChannelId;

    if (!user) {
      await sendSlackMessage(
        replyTarget,
        `Hi! I need to set up your account first.\n\n` +
          `Setup steps:\n` +
          `1. Visit: ${process.env.NEXT_PUBLIC_APP_URL}/connect\n` +
          `2. Connect your Slack account\n` +
          `3. Connect your calendar\n\n` +
          `Once connected, message me again and I can schedule meetings.`,
        botToken,
        replyToChannel,
        threadTs
      );
      return;
    }

    const agentResponse = await runAgentTurn({
      userId: user.UserId,
      message: messageText,
      context: {
        platform: 'slack',
        channelId: replyTarget,
      },
    });

    await sendSlackMessage(
      replyTarget,
      agentResponse.message,
      botToken,
      replyToChannel,
      threadTs
    );

    const requestId = agentResponse.context?.requestId;
    const isExternalProposalFlow = /proposal email sent/i.test(agentResponse.message);
    if (requestId) {
      if (replyChannelId && isExternalProposalFlow) {
        await setRequestSlackThreadContext(requestId, replyChannelId, threadTs);
      } else if (!isExternalProposalFlow) {
        await clearRequestSlackThreadContext(requestId);
      }
    }

    emitChatMessage(user.UserId, {
      id: uuid(),
      role: 'assistant',
      content: `[Slack] ${agentResponse.message}`,
      timestamp: new Date().toISOString(),
    });

    logger.info('Unified agent response sent to Slack', {
      userId: user.UserId,
      requestId: requestId || undefined,
      hasSlots: !!agentResponse.slots?.length,
      requiresUserAction: agentResponse.requiresUserAction,
    });
  } catch (error) {
    logger.error('Error processing Slack message', {
      error: (error as Error).message,
      stack: (error as Error).stack,
      slackUserId,
    });

    const replyTarget = replyChannelId || slackUserId;
    const replyToChannel = !!replyChannelId;
    await sendSlackMessage(
      replyTarget,
      'Sorry, I encountered an error processing your request. Please try again.',
      botToken,
      replyToChannel,
      threadTs
    );
  }
}

async function processRescheduleOrNormal(
  slackUserId: string,
  slackTeamId: string,
  messageText: string,
  botToken: string,
  replyChannelId?: string,
  threadTs?: string
): Promise<void> {
  await processSchedulingRequest(
    slackUserId,
    slackTeamId,
    messageText,
    botToken,
    replyChannelId,
    threadTs
  );
}

/**
 * POST /api/slack/events
 */
export async function POST(request: NextRequest) {
  try {
    ensureEmailReplyPollerStarted();

    const body = await request.text();
    const payload = JSON.parse(body);

    const signingSecret = process.env.SLACK_SIGNING_SECRET || '';
    const requestSignature = request.headers.get('x-slack-signature') || '';
    const timestamp = request.headers.get('x-slack-request-timestamp') || '';

    if (
      signingSecret &&
      !verifySlackSignature(signingSecret, requestSignature, timestamp, body)
    ) {
      logger.warn('Invalid Slack signature');
      return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
    }

    if (payload.type === 'url_verification') {
      logger.info('Slack URL verification challenge received');
      return NextResponse.json({ challenge: payload.challenge });
    }

    if (payload.type === 'event_callback') {
      const event = payload.event;

      if (event.bot_id || event.subtype === 'bot_message') {
        return NextResponse.json({ ok: true });
      }

      if (event.type === 'message' && event.channel_type === 'im') {
        const slackUserId = event.user;
        const slackTeamId = payload.team_id;
        const messageText = event.text;
        const botToken = process.env.SLACK_BOT_TOKEN || '';
        const threadTs: string | undefined = event.thread_ts || undefined;

        processRescheduleOrNormal(
          slackUserId,
          slackTeamId,
          messageText,
          botToken,
          undefined,
          threadTs
        ).catch((error) => {
          logger.error('Error in background processing', { error: error.message });
        });

        return NextResponse.json({ ok: true });
      }

      if (event.type === 'app_mention') {
        const slackUserId = event.user;
        const slackTeamId = payload.team_id;
        const channelId = event.channel;
        const messageText = event.text.replace(/<@[A-Z0-9]+>/g, '').trim();
        const botToken = process.env.SLACK_BOT_TOKEN || '';
        const threadTs: string | undefined = event.thread_ts || event.ts;

        processRescheduleOrNormal(
          slackUserId,
          slackTeamId,
          messageText,
          botToken,
          channelId,
          threadTs
        ).catch((error) => {
          logger.error('Error in background processing', { error: error.message });
        });

        return NextResponse.json({ ok: true });
      }

      if (
        event.type === 'message' &&
        !event.subtype &&
        (event.channel_type === 'channel' || event.channel_type === 'group') &&
        event.thread_ts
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

        processRescheduleOrNormal(
          slackUserId,
          slackTeamId,
          messageText,
          botToken,
          channelId,
          threadTs
        ).catch((error) => {
          logger.error('Error in thread reply processing', { error: error.message });
        });

        return NextResponse.json({ ok: true });
      }
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    logger.error('Slack events error', { error: (error as Error).message });
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
