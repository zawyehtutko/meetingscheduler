/**
 * Next.js instrumentation hook - runs once on server startup.
 * Used to start background processes like the email reply poller.
 * https://nextjs.org/docs/app/building-your-application/optimizing/instrumentation
 */
export async function register() {
  // Only run in the Node.js runtime (not Edge runtime), and only on the server.
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { ensureEmailReplyPollerStarted } = await import('@/lib/email-reply-poller');
    ensureEmailReplyPollerStarted();
  }
}
