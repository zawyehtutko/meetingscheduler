import { NextResponse } from 'next/server';

/**
 * GET /api/test-slack
 * Test endpoint to verify Slack environment variables are loaded
 */
export async function GET() {
  const botToken = process.env.SLACK_BOT_TOKEN;
  const signingSecret = process.env.SLACK_SIGNING_SECRET;
  const clientId = process.env.SLACK_CLIENT_ID;
  const clientSecret = process.env.SLACK_CLIENT_SECRET;

  return NextResponse.json({
    status: 'Environment Check',
    slack: {
      botToken: botToken ? `${botToken.substring(0, 15)}...` : '❌ NOT SET',
      botTokenValid: botToken?.startsWith('xoxb-') ? '✅' : '❌',
      signingSecret: signingSecret ? '✅ SET' : '❌ NOT SET',
      clientId: clientId || '❌ NOT SET',
      clientSecret: clientSecret ? '✅ SET' : '❌ NOT SET',
    },
    timestamp: new Date().toISOString(),
  });
}
