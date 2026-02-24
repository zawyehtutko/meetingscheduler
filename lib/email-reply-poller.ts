/**
 * Background poller for inbound email replies.
 * Runs server-side and periodically calls /api/email/inbound.
 */

import { logger } from './logger';

type PollerGlobals = {
  emailReplyPollerStarted?: boolean;
  emailReplyPollerRunning?: boolean;
  emailReplyPollerTimer?: NodeJS.Timeout;
};

const globalForPoller = global as unknown as PollerGlobals;

function pollerEnabled(): boolean {
  const raw = (process.env.EMAIL_REPLY_POLLER_ENABLED || 'true').toLowerCase().trim();
  return raw !== 'false' && raw !== '0' && raw !== 'off' && raw !== 'no';
}

function pollIntervalMs(): number {
  const parsed = parseInt(process.env.EMAIL_REPLY_POLLER_INTERVAL_MS || '30000', 10);
  if (Number.isNaN(parsed)) return 30000;
  return Math.max(10000, parsed);
}

function pollBaseUrl(): string {
  const host = process.env.EMAIL_REPLY_POLLER_HOST || '127.0.0.1';
  const port = process.env.PORT || '3000';
  return `http://${host}:${port}`;
}

async function pollOnce(): Promise<void> {
  if (globalForPoller.emailReplyPollerRunning) {
    logger.warn('Email reply poller tick skipped (previous run still active)');
    return;
  }

  globalForPoller.emailReplyPollerRunning = true;
  try {
    const url = `${pollBaseUrl()}/api/email/inbound`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });

    if (!response.ok) {
      const body = await response.text().catch(() => '');
      logger.error('Email reply poller request failed', {
        status: response.status,
        statusText: response.statusText,
        body: body.slice(0, 500),
      });
      return;
    }

    const payload = await response.json().catch(() => null);
    logger.info('Email reply poller tick complete', {
      total: payload?.total ?? 0,
      processed: payload?.processed ?? 0,
      success: payload?.success ?? true,
    });
  } catch (error) {
    logger.error('Email reply poller tick error', {
      error: (error as Error).message,
    });
  } finally {
    globalForPoller.emailReplyPollerRunning = false;
  }
}

export function ensureEmailReplyPollerStarted(): void {
  if (globalForPoller.emailReplyPollerStarted) return;
  if (!pollerEnabled()) {
    logger.info('Email reply poller disabled by env', {
      EMAIL_REPLY_POLLER_ENABLED: process.env.EMAIL_REPLY_POLLER_ENABLED,
    });
    return;
  }

  const intervalMs = pollIntervalMs();
  globalForPoller.emailReplyPollerStarted = true;

  logger.info('Email reply poller started', {
    intervalMs,
    baseUrl: pollBaseUrl(),
  });

  // Run immediately once, then continue polling on interval.
  void pollOnce();
  globalForPoller.emailReplyPollerTimer = setInterval(() => {
    void pollOnce();
  }, intervalMs);
}

export function getEmailReplyPollerStatus(): {
  enabled: boolean;
  started: boolean;
  running: boolean;
  intervalMs: number;
  baseUrl: string;
} {
  return {
    enabled: pollerEnabled(),
    started: !!globalForPoller.emailReplyPollerStarted,
    running: !!globalForPoller.emailReplyPollerRunning,
    intervalMs: pollIntervalMs(),
    baseUrl: pollBaseUrl(),
  };
}
