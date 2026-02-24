import { NextRequest, NextResponse } from 'next/server';
import { logger } from '@/lib/logger';
import { randomUUID } from 'crypto';

const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET;
const APP_URL = process.env.NEXT_PUBLIC_APP_URL;

/**
 * GET /api/oauth/google/start
 * Initiate Google Calendar OAuth flow
 */
export async function GET(request: NextRequest) {
  try {
    if (!GOOGLE_CLIENT_ID || !APP_URL) {
      return NextResponse.json(
        { error: 'Google OAuth not configured' },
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
      client_id: GOOGLE_CLIENT_ID,
      redirect_uri: `${APP_URL}/api/oauth/google/callback`,
      response_type: 'code',
      scope: [
        'https://www.googleapis.com/auth/calendar',
        'https://www.googleapis.com/auth/calendar.events',
        'https://www.googleapis.com/auth/userinfo.email',
        'https://www.googleapis.com/auth/userinfo.profile',
      ].join(' '),
      access_type: 'offline',
      prompt: 'consent',
      state,
    });

    const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;

    logger.info('Google OAuth flow initiated', { state, userId });

    // Redirect to Google with state and userId in secure httpOnly cookies
    // Use secure=true when behind HTTPS (ngrok) even in development
    const isHttps = process.env.NEXT_PUBLIC_APP_URL?.startsWith('https');
    const response = NextResponse.redirect(authUrl);
    response.cookies.set('google_oauth_state', state, {
      httpOnly: true,
      secure: isHttps || process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 600, // 10 minutes
      path: '/',
    });
    response.cookies.set('google_oauth_userId', userId, {
      httpOnly: true,
      secure: isHttps || process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 600, // 10 minutes
      path: '/',
    });

    return response;
  } catch (error) {
    logger.error('Google OAuth start error', {
      error: (error as Error).message,
    });

    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
