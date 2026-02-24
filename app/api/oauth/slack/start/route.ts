import { NextRequest, NextResponse } from 'next/server';
import { logger } from '@/lib/logger';
import { randomUUID } from 'crypto';

const SLACK_CLIENT_ID = process.env.SLACK_CLIENT_ID;
const APP_URL = process.env.NEXT_PUBLIC_APP_URL;

/**
 * GET /api/oauth/slack/start
 * Initiate Slack OAuth flow
 */
export async function GET(request: NextRequest) {
  try {
    if (!SLACK_CLIENT_ID || !APP_URL) {
      return NextResponse.json(
        { error: 'Slack OAuth not configured' },
        { status: 500 }
      );
    }

    // Get userId from query params
    const userId = request.nextUrl.searchParams.get('userId');
    if (!userId) {
      return NextResponse.redirect(
        new URL('/connect?error=missing_user_id', request.nextUrl)
      );
    }

    // Generate state for CSRF protection
    const state = randomUUID();

    // Create OAuth URL
    const params = new URLSearchParams({
      client_id: SLACK_CLIENT_ID,
      scope: [
        'chat:write',
        'users:read',
        'users:read.email',
        'channels:read',
        'im:write',
      ].join(','),
      redirect_uri: `${APP_URL}/api/oauth/slack/callback`,
      state,
    });

    const authUrl = `https://slack.com/oauth/v2/authorize?${params.toString()}`;

    logger.info('Slack OAuth flow initiated', { state, userId });

    // Redirect to Slack with state and userId in secure httpOnly cookies
    // Use secure=true when behind HTTPS (ngrok) even in development
    const isHttps = process.env.NEXT_PUBLIC_APP_URL?.startsWith('https');
    const response = NextResponse.redirect(authUrl);
    response.cookies.set('slack_oauth_state', state, {
      httpOnly: true,
      secure: isHttps || process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 600, // 10 minutes
      path: '/',
    });
    response.cookies.set('slack_oauth_userId', userId, {
      httpOnly: true,
      secure: isHttps || process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 600, // 10 minutes
      path: '/',
    });

    return response;
  } catch (error) {
    logger.error('Slack OAuth start error', {
      error: (error as Error).message,
    });

    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
