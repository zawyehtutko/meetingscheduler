import { NextRequest, NextResponse } from 'next/server';
import { getGoogleAuthUrl, getMicrosoftAuthUrl } from '@/lib/oauth';
import crypto from 'crypto';

/**
 * POST /api/oauth/authorize
 * Initiates OAuth flow by generating state and redirecting to provider
 */
export async function POST(request: NextRequest) {
  try {
    const { provider } = await request.json();

    if (!['google', 'microsoft'].includes(provider)) {
      return NextResponse.json(
        { error: 'Invalid provider' },
        { status: 400 }
      );
    }

    // Generate random state for CSRF protection
    const state = crypto.randomBytes(32).toString('hex');

    // Store state in temporary cookie (or session)
    const response = NextResponse.json({ ok: true });
    response.cookies.set('oauth_state', state, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 10 * 60, // 10 minutes
    });

    // Get authorization URL
    const authUrl =
      provider === 'google'
        ? getGoogleAuthUrl(state)
        : getMicrosoftAuthUrl(state);

    return NextResponse.json({
      authUrl,
      state,
    });
  } catch (error) {
    console.error('OAuth authorize error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
