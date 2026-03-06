/**
 * Persistent Slack thread context helpers.
 * Context is stored in ConversationMessages so async inbound email processing
 * can access it across route handlers and process restarts.
 */

import { prisma } from './prisma';
import { logger } from './logger';

export interface SlackThreadContext {
  channelId: string;
  threadTs?: string;
  capturedAt: number;
}

export const SLACK_THREAD_CONTEXT_PREFIX = 'meta_slack_thread:';
const LEGACY_SLACK_THREAD_CONTEXT_PREFIX = '[meta:slack-thread]';

function serializeContext(ctx: SlackThreadContext): string {
  return `${SLACK_THREAD_CONTEXT_PREFIX}${JSON.stringify(ctx)}`;
}

function parseContext(messageText: string): SlackThreadContext | undefined {
  let payload = '';
  if (messageText.startsWith(SLACK_THREAD_CONTEXT_PREFIX)) {
    payload = messageText.slice(SLACK_THREAD_CONTEXT_PREFIX.length);
  } else if (messageText.startsWith(LEGACY_SLACK_THREAD_CONTEXT_PREFIX)) {
    payload = messageText.slice(LEGACY_SLACK_THREAD_CONTEXT_PREFIX.length);
  } else {
    return undefined;
  }

  try {
    const parsed = JSON.parse(payload) as SlackThreadContext;
    if (!parsed?.channelId) return undefined;
    return parsed;
  } catch {
    return undefined;
  }
}

export function isSlackThreadContextMessage(messageText: string): boolean {
  return (
    messageText.startsWith(SLACK_THREAD_CONTEXT_PREFIX) ||
    messageText.startsWith(LEGACY_SLACK_THREAD_CONTEXT_PREFIX)
  );
}

async function listContextRows(requestId: string): Promise<Array<{ MessageId: string; MessageText: string }>> {
  const rows = await prisma.conversationMessages.findMany({
    where: {
      RequestId: requestId,
      SenderRole: 'bot',
    },
    select: {
      MessageId: true,
      MessageText: true,
    },
    orderBy: { CreatedAtUtc: 'desc' },
    take: 100,
  });

  return rows.filter((row: { MessageId: string; MessageText: string }) =>
    isSlackThreadContextMessage(row.MessageText || '')
  );
}

export async function setRequestSlackThreadContext(
  requestId: string,
  channelId: string,
  threadTs?: string
): Promise<void> {
  if (!requestId || !channelId) return;

  const existingRows = await listContextRows(requestId);
  if (existingRows.length > 0) {
    await prisma.conversationMessages.deleteMany({
      where: {
        MessageId: { in: existingRows.map((r) => r.MessageId) },
      },
    });
  }

  await prisma.conversationMessages.create({
    data: {
      RequestId: requestId,
      SenderRole: 'bot',
      MessageText: serializeContext({
        channelId,
        threadTs,
        capturedAt: Date.now(),
      }),
    },
  });
}

export async function getRequestSlackThreadContext(
  requestId: string
): Promise<SlackThreadContext | undefined> {
  const rows = await listContextRows(requestId);
  for (const row of rows) {
    const parsed = parseContext(row.MessageText || '');
    if (parsed) return parsed;
  }

  if (rows.length > 0) {
    logger.warn('Invalid Slack thread context payload', { requestId });
  }
  return undefined;
}

export async function clearRequestSlackThreadContext(requestId: string): Promise<void> {
  const rows = await listContextRows(requestId);
  if (rows.length === 0) return;

  await prisma.conversationMessages.deleteMany({
    where: {
      MessageId: { in: rows.map((r) => r.MessageId) },
    },
  });
}
