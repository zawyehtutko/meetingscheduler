import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { logger } from '@/lib/logger';
import { isValidUserId } from '@/lib/user-id';
import { getPrismaErrorCode, isPrismaInitOrTlsError } from '@/lib/prisma-error';

/**
 * GET /api/accounts
 * Get all connected calendar accounts for the user
 */
export async function GET(request: NextRequest) {
  try {
    const userId = request.nextUrl.searchParams.get('userId');

    if (!userId) {
      return NextResponse.json(
        { error: 'Missing userId' },
        { status: 400 }
      );
    }

    if (!isValidUserId(userId)) {
      return NextResponse.json(
        { error: 'Invalid userId format. Expected UUID.' },
        { status: 400 }
      );
    }

    const accounts = await prisma.calendarAccounts.findMany({
      where: { UserId: userId },
      select: {
        CalendarAccountId: true,
        Provider: true,
        AccountEmail: true,
        IsActive: true,
        CreatedAtUtc: true,
      },
    });

    // Transform to match frontend interface
    const transformedAccounts = accounts.map((acc: {
      CalendarAccountId: string;
      Provider: string;
      AccountEmail: string;
      IsActive: boolean;
    }) => ({
      id: acc.CalendarAccountId,
      provider: acc.Provider.toLowerCase(),
      email: acc.AccountEmail,
      displayName: acc.AccountEmail,
      isActive: acc.IsActive,
      lastSyncedAt: null,
    }));

    return NextResponse.json({
      accounts: transformedAccounts,
    });
  } catch (error) {
    if (isPrismaInitOrTlsError(error)) {
      const code = getPrismaErrorCode(error) || 'DB_INIT_ERROR';
      logger.error('Get accounts database init error', {
        error: (error as Error).message,
        code,
      });

      return NextResponse.json(
        { error: 'Database connection failed', code },
        { status: 503 }
      );
    }

    logger.error('Get accounts error', {
      error: (error as Error).message,
    });

    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
