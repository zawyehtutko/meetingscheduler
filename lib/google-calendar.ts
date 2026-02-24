/**
 * Google Calendar API integration
 * Handles calendar event fetching, creation, and token refresh
 */

import { google } from 'googleapis';
import { prisma } from './prisma';
import { decryptFromString, encryptToString } from './encryption';
import { logger } from './logger';

const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET;

/**
 * Get OAuth2 client for a calendar account
 */
async function getGoogleOAuth2Client(calendarAccountId: string) {
  if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET) {
    throw new Error('Google OAuth credentials not configured');
  }

  // Get account and tokens
  const account = await prisma.calendarAccounts.findUnique({
    where: { CalendarAccountId: calendarAccountId },
    include: { OAuthTokens: true },
  });

  if (!account || !account.OAuthTokens) {
    throw new Error('Calendar account or tokens not found');
  }

  const oauth2Client = new google.auth.OAuth2(
    GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET,
    process.env.NEXT_PUBLIC_APP_URL + '/api/oauth/google/callback'
  );

  // Decrypt tokens
  const accessToken = decryptFromString(account.OAuthTokens.AccessTokenEnc);
  const refreshToken = account.OAuthTokens.RefreshTokenEnc
    ? decryptFromString(account.OAuthTokens.RefreshTokenEnc)
    : null;

  oauth2Client.setCredentials({
    access_token: accessToken,
    refresh_token: refreshToken,
  });

  // Set up automatic token refresh
  oauth2Client.on('tokens', async (tokens) => {
    try {
      if (tokens.access_token) {
        await prisma.oAuthTokens.update({
          where: { CalendarAccountId: calendarAccountId },
          data: {
            AccessTokenEnc: encryptToString(tokens.access_token),
            ExpiresAtUtc: tokens.expiry_date
              ? new Date(tokens.expiry_date)
              : null,
            UpdatedAtUtc: new Date(),
          },
        });
        logger.info('Google access token refreshed', { calendarAccountId });
      }
    } catch (error) {
      logger.error('Failed to save refreshed token', {
        calendarAccountId,
        error: (error as Error).message,
      });
    }
  });

  return oauth2Client;
}

/**
 * Fetch calendar events from Google Calendar
 */
export async function fetchGoogleCalendarEvents(
  calendarAccountId: string,
  startDate: Date,
  endDate: Date
): Promise<Array<{ startTime: Date; endTime: Date; title?: string }>> {
  try {
    const oauth2Client = await getGoogleOAuth2Client(calendarAccountId);
    const calendar = google.calendar({ version: 'v3', auth: oauth2Client });

    const response = await calendar.events.list({
      calendarId: 'primary',
      timeMin: startDate.toISOString(),
      timeMax: endDate.toISOString(),
      singleEvents: true,
      orderBy: 'startTime',
    });

    const events = response.data.items || [];
    const busyIntervals: Array<{ startTime: Date; endTime: Date; title?: string }> = [];

    for (const event of events) {
      // Skip all-day events and events without start/end times
      if (!event.start?.dateTime || !event.end?.dateTime) {
        continue;
      }

      // Skip declined events
      if (event.status === 'cancelled') {
        continue;
      }

      busyIntervals.push({
        startTime: new Date(event.start.dateTime),
        endTime: new Date(event.end.dateTime),
        title: event.summary || 'Busy',
      });
    }

    logger.debug('Fetched Google Calendar events', {
      calendarAccountId,
      eventCount: busyIntervals.length,
    });

    return busyIntervals;
  } catch (error) {
    logger.error('Error fetching Google Calendar events', {
      calendarAccountId,
      error: (error as Error).message,
    });
    throw error;
  }
}

/**
 * Rich calendar event data for search/reschedule operations
 */
export interface CalendarEventDetail {
  eventId: string;
  title: string;
  startTime: Date;
  endTime: Date;
  durationMinutes: number;
  attendees: string[];
  organizerEmail?: string;
  location?: string;
  description?: string;
  htmlLink?: string;
}

/**
 * Search Google Calendar for upcoming events matching optional filters.
 * Returns rich event details (eventId, attendees, etc.) needed for reschedule.
 *
 * @param calendarAccountId - The linked calendar account
 * @param startDate - Start of search window
 * @param endDate - End of search window
 * @param filters - Optional filters for attendee email, title keyword, or specific time
 */
export async function searchGoogleCalendarEvents(
  calendarAccountId: string,
  startDate: Date,
  endDate: Date,
  filters?: {
    attendeeEmails?: string[];
    titleKeyword?: string;
  }
): Promise<CalendarEventDetail[]> {
  try {
    const oauth2Client = await getGoogleOAuth2Client(calendarAccountId);
    const calendar = google.calendar({ version: 'v3', auth: oauth2Client });

    const response = await calendar.events.list({
      calendarId: 'primary',
      timeMin: startDate.toISOString(),
      timeMax: endDate.toISOString(),
      singleEvents: true,
      orderBy: 'startTime',
      maxResults: 50,
    });

    const items = response.data.items || [];
    const results: CalendarEventDetail[] = [];

    for (const item of items) {
      // Skip all-day events and cancelled events
      if (!item.start?.dateTime || !item.end?.dateTime) continue;
      if (item.status === 'cancelled') continue;

      const start = new Date(item.start.dateTime);
      const end = new Date(item.end.dateTime);
      const attendees = (item.attendees || [])
        .map((a) => a.email || '')
        .filter(Boolean);

      const detail: CalendarEventDetail = {
        eventId: item.id || '',
        title: item.summary || 'Untitled',
        startTime: start,
        endTime: end,
        durationMinutes: Math.round((end.getTime() - start.getTime()) / (1000 * 60)),
        attendees,
        organizerEmail: item.organizer?.email,
        location: item.location || undefined,
        description: item.description || undefined,
        htmlLink: item.htmlLink || undefined,
      };

      // Apply filters
      if (filters?.attendeeEmails && filters.attendeeEmails.length > 0) {
        const lowerAttendees = attendees.map((e) => e.toLowerCase());
        const match = filters.attendeeEmails.some((email) =>
          lowerAttendees.includes(email.toLowerCase())
        );
        if (!match) continue;
      }

      if (filters?.titleKeyword) {
        const kw = filters.titleKeyword.toLowerCase();
        if (!(detail.title.toLowerCase().includes(kw))) continue;
      }

      results.push(detail);
    }

    logger.info('Searched Google Calendar events', {
      calendarAccountId,
      totalItems: items.length,
      matchedItems: results.length,
      filters: {
        attendeeEmails: filters?.attendeeEmails?.length || 0,
        titleKeyword: filters?.titleKeyword || null,
      },
    });

    return results;
  } catch (error) {
    logger.error('Error searching Google Calendar events', {
      calendarAccountId,
      error: (error as Error).message,
    });
    throw error;
  }
}

/**
 * Create a calendar event in Google Calendar
 */
export async function createGoogleCalendarEvent(
  calendarAccountId: string,
  event: {
    summary: string;
    description?: string;
    startTime: Date;
    endTime: Date;
    attendees?: string[];
    location?: string;
  }
): Promise<string> {
  try {
    const oauth2Client = await getGoogleOAuth2Client(calendarAccountId);
    const calendar = google.calendar({ version: 'v3', auth: oauth2Client });

    const response = await calendar.events.insert({
      calendarId: 'primary',
      conferenceDataVersion: 1,
      requestBody: {
        summary: event.summary,
        description: event.description,
        location: event.location,
        start: {
          dateTime: event.startTime.toISOString(),
          timeZone: 'UTC',
        },
        end: {
          dateTime: event.endTime.toISOString(),
          timeZone: 'UTC',
        },
        attendees: event.attendees?.map((email) => ({ email })),
        reminders: {
          useDefault: true,
        },
        conferenceData: {
          createRequest: {
            requestId: `meeting-${Date.now()}`,
            conferenceSolutionKey: { type: 'hangoutsMeet' },
          },
        },
      },
    });

    const eventId = response.data.id;
    const eventLink = response.data.htmlLink;

    logger.info('Created Google Calendar event', {
      calendarAccountId,
      eventId,
      eventLink,
    });

    return eventId || '';
  } catch (error) {
    logger.error('Error creating Google Calendar event', {
      calendarAccountId,
      error: (error as Error).message,
    });
    throw error;
  }
}

/**
 * Reschedule (update) a calendar event in Google Calendar
 */
export async function rescheduleGoogleCalendarEvent(
  calendarAccountId: string,
  providerEventId: string,
  updates: {
    startTime: Date;
    endTime: Date;
    summary?: string;
    description?: string;
    attendees?: string[];
    location?: string;
  }
): Promise<string> {
  try {
    const oauth2Client = await getGoogleOAuth2Client(calendarAccountId);
    const calendar = google.calendar({ version: 'v3', auth: oauth2Client });

    const requestBody: Record<string, unknown> = {
      start: {
        dateTime: updates.startTime.toISOString(),
        timeZone: 'UTC',
      },
      end: {
        dateTime: updates.endTime.toISOString(),
        timeZone: 'UTC',
      },
    };

    if (updates.summary !== undefined) requestBody.summary = updates.summary;
    if (updates.description !== undefined) requestBody.description = updates.description;
    if (updates.location !== undefined) requestBody.location = updates.location;
    if (updates.attendees !== undefined) {
      requestBody.attendees = updates.attendees.map((email) => ({ email }));
    }

    const response = await calendar.events.patch({
      calendarId: 'primary',
      eventId: providerEventId,
      sendUpdates: 'all',
      requestBody,
    });

    logger.info('Rescheduled Google Calendar event', {
      calendarAccountId,
      eventId: providerEventId,
      newStart: updates.startTime.toISOString(),
    });

    return response.data.id || providerEventId;
  } catch (error) {
    logger.error('Error rescheduling Google Calendar event', {
      calendarAccountId,
      providerEventId,
      error: (error as Error).message,
    });
    throw error;
  }
}

/**
 * Cancel (delete) a calendar event in Google Calendar
 */
export async function cancelGoogleCalendarEvent(
  calendarAccountId: string,
  providerEventId: string
): Promise<void> {
  try {
    const oauth2Client = await getGoogleOAuth2Client(calendarAccountId);
    const calendar = google.calendar({ version: 'v3', auth: oauth2Client });

    await calendar.events.delete({
      calendarId: 'primary',
      eventId: providerEventId,
      sendUpdates: 'all', // notify attendees about cancellation
    });

    logger.info('Cancelled Google Calendar event', {
      calendarAccountId,
      providerEventId,
    });
  } catch (error) {
    logger.error('Error cancelling Google Calendar event', {
      calendarAccountId,
      providerEventId,
      error: (error as Error).message,
    });
    throw error;
  }
}

/**
 * Check if a token needs refresh (within 5 minutes of expiry)
 */
export async function checkAndRefreshGoogleToken(
  calendarAccountId: string
): Promise<void> {
  const account = await prisma.calendarAccounts.findUnique({
    where: { CalendarAccountId: calendarAccountId },
    include: { OAuthTokens: true },
  });

  if (!account || !account.OAuthTokens) {
    throw new Error('Calendar account or tokens not found');
  }

  const expiresAt = account.OAuthTokens.ExpiresAtUtc;
  if (!expiresAt) {
    return; // No expiry time set
  }

  const now = new Date();
  const fiveMinutesFromNow = new Date(now.getTime() + 5 * 60 * 1000);

  if (expiresAt <= fiveMinutesFromNow) {
    logger.info('Token expired or expiring soon, forcing refresh', {
      calendarAccountId,
    });
    // Force a refresh by making a simple API call
    const oauth2Client = await getGoogleOAuth2Client(calendarAccountId);
    const calendar = google.calendar({ version: 'v3', auth: oauth2Client });
    await calendar.calendarList.list({ maxResults: 1 });
  }
}
