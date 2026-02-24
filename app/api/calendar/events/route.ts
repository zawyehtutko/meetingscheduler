import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { logger } from '@/lib/logger';
import { fetchGoogleCalendarEvents } from '@/lib/google-calendar';
import { fetchMicrosoftCalendarEvents } from '@/lib/microsoft-calendar';
import { isValidUserId } from '@/lib/user-id';
import { getPrismaErrorCode, isPrismaInitOrTlsError } from '@/lib/prisma-error';

/**
 * GET /api/calendar/events
 * Fetch calendar events from all connected calendars (Google + Microsoft)
 */
export async function GET(request: NextRequest) {
  try {
    const userId = request.nextUrl.searchParams.get('userId');
    const daysParam = request.nextUrl.searchParams.get('days');
    const days = daysParam ? parseInt(daysParam) : 30; // Default 30 days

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

    // Get user with calendar accounts
    const user = await prisma.users.findUnique({
      where: { UserId: userId },
      include: {
        CalendarAccounts: {
          where: { IsActive: true },
        },
      },
    });

    if (!user) {
      return NextResponse.json(
        { error: 'User not found' },
        { status: 404 }
      );
    }

    // Calculate date range
    const startDate = new Date();
    startDate.setHours(0, 0, 0, 0);
    
    const endDate = new Date();
    endDate.setDate(endDate.getDate() + days);
    endDate.setHours(23, 59, 59, 999);

    const allEvents: any[] = [];

    // Fetch events from all connected calendars
    for (const account of user.CalendarAccounts) {
      try {
        const providerLower = account.Provider.toLowerCase();

        if (providerLower === 'google') {
          const events = await fetchGoogleCalendarEvents(
            account.CalendarAccountId,
            startDate,
            endDate
          );

          events.forEach((event) => {
            allEvents.push({
              provider: 'google',
              accountEmail: account.AccountEmail,
              startTime: event.startTime.toISOString(),
              endTime: event.endTime.toISOString(),
              duration: Math.round(
                (event.endTime.getTime() - event.startTime.getTime()) / (1000 * 60)
              ),
            });
          });
        } else if (providerLower === 'microsoft') {
          const events = await fetchMicrosoftCalendarEvents(
            account.CalendarAccountId,
            startDate,
            endDate
          );

          events.forEach((event) => {
            allEvents.push({
              provider: 'microsoft',
              accountEmail: account.AccountEmail,
              startTime: event.startTime.toISOString(),
              endTime: event.endTime.toISOString(),
              duration: Math.round(
                (event.endTime.getTime() - event.startTime.getTime()) / (1000 * 60)
              ),
            });
          });
        }
      } catch (error) {
        logger.error('Error fetching calendar events', {
          userId,
          provider: account.Provider,
          accountId: account.CalendarAccountId,
          error: (error as Error).message,
        });
        // Continue with other accounts even if one fails
      }
    }

    // Sort by start time
    allEvents.sort((a, b) => 
      new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
    );

    logger.info('Calendar events fetched', {
      userId,
      accountCount: user.CalendarAccounts.length,
      eventCount: allEvents.length,
    });

    return NextResponse.json({
      events: allEvents,
      startDate: startDate.toISOString(),
      endDate: endDate.toISOString(),
    });
  } catch (error) {
    if (isPrismaInitOrTlsError(error)) {
      const code = getPrismaErrorCode(error) || 'DB_INIT_ERROR';
      logger.error('Calendar events database init error', {
        error: (error as Error).message,
        code,
      });

      return NextResponse.json(
        { error: 'Database connection failed', code },
        { status: 503 }
      );
    }

    logger.error('Calendar events fetch error', {
      error: (error as Error).message,
    });

    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
