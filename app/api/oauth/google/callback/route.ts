import { NextRequest, NextResponse } from 'next/server';
import { exchangeCodeForTokens } from '@/lib/oauth';
import { prisma } from '@/lib/prisma';
import { encryptToString } from '@/lib/encryption';
import { getSession } from '@/lib/auth';
import axios from 'axios';
import { logger } from '@/lib/logger';

/**
 * GET /api/oauth/google/callback
 * Google OAuth callback - exchanges code for tokens and stores calendar account
 */
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const code = searchParams.get('code');
    const state = searchParams.get('state');
    const error = searchParams.get('error');

    // Check for OAuth errors
    if (error) {
      logger.warn(`Google OAuth error: ${error}`);
      return NextResponse.redirect(
        new URL(`/?error=google_oauth_failed`, request.nextUrl)
      );
    }

    if (!code) {
      return NextResponse.redirect(
        new URL('/connect?error=missing_code', request.nextUrl)
      );
    }

    // Verify state
    const storedState = request.cookies.get('google_oauth_state')?.value;
    logger.info('Google OAuth callback state check', {
      receivedState: state,
      hasStoredState: !!storedState,
      allCookies: request.cookies.getAll().map(c => c.name),
    });
    if (!state || state !== storedState) {
      logger.warn('CSRF state mismatch in Google OAuth callback', {
        receivedState: state,
        storedState,
        hasStoredState: !!storedState,
        allCookies: request.cookies.getAll().map(c => c.name),
      });
      return NextResponse.redirect(
        new URL('/connect?error=csrf_failed', request.nextUrl)
      );
    }

    // Get userId from cookie
    const userId = request.cookies.get('google_oauth_userId')?.value;
    if (!userId) {
      logger.warn('Google OAuth callback: missing userId cookie', {
        allCookies: request.cookies.getAll().map(c => c.name),
      });
      return NextResponse.redirect(
        new URL('/connect?error=missing_user_id', request.nextUrl)
      );
    }

    // Exchange code for tokens
    const tokens = await exchangeCodeForTokens('google', code);

    // Get user profile from Google
    const profileResponse = await axios.get(
      'https://www.googleapis.com/oauth2/v2/userinfo',
      {
        headers: {
          Authorization: `Bearer ${tokens.accessToken}`,
        },
      }
    );

    const { email, name } = profileResponse.data;

    logger.info('Google OAuth: token exchange and profile fetch successful', {
      email,
      userId,
      dbHost: process.env.DATABASE_URL?.match(/(localhost|[\w-]+\.database\.windows\.net)/)?.[1] || 'unknown',
    });

    // Get or create user
    let user = await prisma.users.findUnique({
      where: { UserId: userId },
    });

    if (!user) {
      logger.info('Google OAuth: creating new user', { userId, email });
      user = await prisma.users.create({
        data: {
          UserId: userId,
          Email: email,
          DisplayName: name || email,
          TimeZone: 'UTC',
        },
      });
      logger.info('Google OAuth: user created successfully', { userId });
    }

    // Create or update calendar account
    const calendarAccount = await prisma.calendarAccounts.upsert({
      where: {
        UserId_Provider_AccountEmail: {
          UserId: userId,
          Provider: 'google',
          AccountEmail: email,
        },
      },
      create: {
        UserId: userId,
        Provider: 'google',
        AccountEmail: email,
        ProviderAccountId: profileResponse.data.id,
        IsActive: true,
      },
      update: {
        IsActive: true,
        UpdatedAtUtc: new Date(),
      },
    });

    // Create or update OAuth tokens
    await prisma.oAuthTokens.upsert({
      where: {
        CalendarAccountId: calendarAccount.CalendarAccountId,
      },
      create: {
        CalendarAccountId: calendarAccount.CalendarAccountId,
        AccessTokenEnc: encryptToString(tokens.accessToken),
        RefreshTokenEnc: tokens.refreshToken ? encryptToString(tokens.refreshToken) : null,
        ExpiresAtUtc: tokens.expiresIn
          ? new Date(Date.now() + tokens.expiresIn * 1000)
          : null,
        Scopes: tokens.scope ? JSON.stringify(tokens.scope) : null,
      },
      update: {
        AccessTokenEnc: encryptToString(tokens.accessToken),
        RefreshTokenEnc: tokens.refreshToken ? encryptToString(tokens.refreshToken) : undefined,
        ExpiresAtUtc: tokens.expiresIn
          ? new Date(Date.now() + tokens.expiresIn * 1000)
          : null,
        Scopes: tokens.scope ? JSON.stringify(tokens.scope) : null,
        UpdatedAtUtc: new Date(),
      },
    });

    logger.info('Google OAuth callback successful', {
      userId: userId,
      email,
      provider: 'google',
    });

    // Clear OAuth cookies and redirect to connect page
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin;
    const redirectUrl = new URL('/connect', appUrl);
    redirectUrl.searchParams.set('success', 'google_connected');
    const response = NextResponse.redirect(redirectUrl);
    response.cookies.delete('google_oauth_state');
    response.cookies.delete('google_oauth_userId');

    return response;
  } catch (error) {
    const errMsg = error instanceof Error ? error.message : String(error);
    const errCode = (error as { code?: string }).code;
    logger.error('Google OAuth callback error', {
      message: errMsg,
      code: errCode,
      stack: error instanceof Error ? error.stack : undefined,
      databaseUrl: process.env.DATABASE_URL?.replace(/password=[^;]+/, 'password=****')?.substring(0, 80),
    });
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
    const redirectUrl = new URL('/connect', appUrl);
    // Include a more descriptive error for debugging
    const shortError = errMsg.length > 100 ? errMsg.substring(0, 100) : errMsg;
    redirectUrl.searchParams.set('error', `google_callback_failed: ${shortError}`);
    return NextResponse.redirect(redirectUrl);
  }
}
