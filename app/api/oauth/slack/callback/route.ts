import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { encryptToString } from '@/lib/encryption';
import { logger } from '@/lib/logger';
import axios from 'axios';

const SLACK_CLIENT_ID = process.env.SLACK_CLIENT_ID;
const SLACK_CLIENT_SECRET = process.env.SLACK_CLIENT_SECRET;
const APP_URL = process.env.NEXT_PUBLIC_APP_URL;

/**
 * GET /api/oauth/slack/callback
 * Slack OAuth callback - exchanges code for tokens and stores integration
 */
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const code = searchParams.get('code');
    const state = searchParams.get('state');
    const error = searchParams.get('error');

    // Check for OAuth errors
    if (error) {
      logger.warn(`Slack OAuth error: ${error}`);
      return NextResponse.redirect(
        new URL(`/connect?error=slack_oauth_failed`, request.nextUrl)
      );
    }

    if (!code) {
      return NextResponse.redirect(
        new URL('/connect?error=missing_code', request.nextUrl)
      );
    }

    // Verify state
    const storedState = request.cookies.get('slack_oauth_state')?.value;
    logger.info('Slack OAuth callback state check', {
      receivedState: state,
      hasStoredState: !!storedState,
      allCookies: request.cookies.getAll().map(c => c.name),
    });
    if (!state || state !== storedState) {
      logger.warn('CSRF state mismatch in Slack OAuth callback', { 
        receivedState: state, 
        storedState,
        hasStoredState: !!storedState,
        allCookies: request.cookies.getAll().map(c => c.name),
      });
      return NextResponse.redirect(
        new URL('/connect?error=slack_csrf_failed', request.nextUrl)
      );
    }

    // Exchange code for tokens
    const tokenResponse = await axios.post(
      'https://slack.com/api/oauth.v2.access',
      null,
      {
        params: {
          client_id: SLACK_CLIENT_ID,
          client_secret: SLACK_CLIENT_SECRET,
          code,
          redirect_uri: `${APP_URL}/api/oauth/slack/callback`,
        },
      }
    );

    if (!tokenResponse.data.ok) {
      logger.error('Slack token exchange failed', {
        error: tokenResponse.data.error,
      });
      return NextResponse.redirect(
        new URL('/connect?error=token_exchange_failed', request.nextUrl)
      );
    }

    const { access_token, team, authed_user } = tokenResponse.data;

    // Get user info
    const userInfoResponse = await axios.get(
      'https://slack.com/api/users.info',
      {
        params: { user: authed_user.id },
        headers: {
          Authorization: `Bearer ${access_token}`,
        },
      }
    );

    const userEmail = userInfoResponse.data.user?.profile?.email || authed_user.id;
    const userName = userInfoResponse.data.user?.real_name || userInfoResponse.data.user?.name;

    // Get userId from cookie
    const userId = request.cookies.get('slack_oauth_userId')?.value;
    if (!userId) {
      return NextResponse.redirect(
        new URL('/connect?error=missing_user_id', request.nextUrl)
      );
    }

    let user = await prisma.users.findUnique({
      where: { UserId: userId },
    });

    if (!user) {
      user = await prisma.users.create({
        data: {
          UserId: userId,
          Email: userEmail,
          DisplayName: userName,
          TimeZone: 'UTC',
        },
      });
    }

    // Update user with Slack integration data
    await prisma.users.update({
      where: { UserId: userId },
      data: {
        SlackTeamId: team.id,
        SlackTeamName: team.name,
        SlackUserId: authed_user.id,
        SlackAccessToken: encryptToString(access_token),
        UpdatedAtUtc: new Date(),
      },
    });

    logger.info('Slack OAuth callback successful', {
      userId: user.UserId,
      team: team.name,
      userEmail,
    });

    // Redirect to connect page with success message using APP_URL
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin;
    const redirectUrl = new URL('/connect', appUrl);
    redirectUrl.searchParams.set('success', 'slack_connected');
    const response = NextResponse.redirect(redirectUrl);
    
    // Clear OAuth cookies
    response.cookies.delete('slack_oauth_state');
    response.cookies.delete('slack_oauth_userId');
    
    return response;
  } catch (error) {
    const errMsg = error instanceof Error ? error.message : String(error);
    const errCode = (error as { code?: string }).code;
    logger.error('Slack OAuth callback error', {
      message: errMsg,
      code: errCode,
      stack: error instanceof Error ? error.stack : undefined,
      databaseUrl: process.env.DATABASE_URL?.replace(/password=[^;]+/, 'password=****')?.substring(0, 80),
    });

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
    const redirectUrl = new URL('/connect', appUrl);
    const shortError = errMsg.length > 100 ? errMsg.substring(0, 100) : errMsg;
    redirectUrl.searchParams.set('error', `slack_callback_failed: ${shortError}`);
    return NextResponse.redirect(redirectUrl);
  }
}
