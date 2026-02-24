import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { logger } from '@/lib/logger';

/**
 * DELETE /api/accounts/:id
 * Disconnect a calendar account
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const userId = request.nextUrl.searchParams.get('userId');
    const { id: accountId } = await params;

    if (!userId) {
      return NextResponse.json(
        { error: 'Missing userId' },
        { status: 400 }
      );
    }

    // Verify ownership
    const account = await prisma.calendarAccounts.findUnique({
      where: { CalendarAccountId: accountId },
    });

    if (!account || account.UserId !== userId) {
      return NextResponse.json(
        { error: 'Account not found or unauthorized' },
        { status: 404 }
      );
    }

    // Delete associated OAuth tokens first
    await prisma.oAuthTokens.deleteMany({
      where: { CalendarAccountId: accountId },
    });

    // Delete the account
    await prisma.calendarAccounts.delete({
      where: { CalendarAccountId: accountId },
    });

    logger.info('Calendar account deleted', {
      accountId,
      provider: account.Provider,
      userId,
    });

    return NextResponse.json({
      message: 'Account disconnected',
    });
  } catch (error) {
    logger.error('Delete account error', {
      error: (error as Error).message,
    });

    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
