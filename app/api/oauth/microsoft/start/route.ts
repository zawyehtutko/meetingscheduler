import { NextRequest, NextResponse } from 'next/server';
import { getMicrosoftAuthUrl } from '@/lib/oauth';
import { randomBytes } from 'crypto';
import { logger } from '@/lib/logger';

/**
 * GET /api/oauth/microsoft/start
 * Initiates Microsoft OAuth flow - redirects to Microsoft login
 */
export async function GET(request: NextRequest) {
  try {
    // Get userId from query params
    const userId = request.nextUrl.searchParams.get('userId');
    if (!userId) {
      return NextResponse.redirect(
        new URL('/connect?error=missing_user_id', request.nextUrl)
      );
    }

    // Generate random state for CSRF protection
    const state = randomBytes(32).toString('hex');

    // Get auth URL
    const authUrl = getMicrosoftAuthUrl(state);

    logger.info('Microsoft OAuth flow initiated', { state, userId });

    // Redirect to Microsoft with state and userId in secure httpOnly cookies
    // Use secure=true when behind HTTPS (ngrok) even in development
    const isHttps = process.env.NEXT_PUBLIC_APP_URL?.startsWith('https');
    const response = NextResponse.redirect(authUrl);
    response.cookies.set('ms_oauth_state', state, {
      httpOnly: true,
      secure: isHttps || process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 600, // 10 minutes
      path: '/',
    });
    response.cookies.set('ms_oauth_userId', userId, {
      httpOnly: true,
      secure: isHttps || process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 600, // 10 minutes
      path: '/',
    });

    return response;
  } catch (error) {
    logger.error('Microsoft OAuth start error', { error });
    return NextResponse.json(
      { error: 'Failed to initiate OAuth' },
      { status: 500 }
    );
  }
}
