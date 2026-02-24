/**
 * Microsoft Calendar API integration (Microsoft Graph)
 * Handles calendar event fetching, creation, update, deletion, and token refresh
 */

import { prisma } from './prisma';
import { decryptFromString, encryptToString } from './encryption';
import { logger } from './logger';
import { refreshAccessToken } from './oauth';

const GRAPH_BASE = 'https://graph.microsoft.com/v1.0';

/**
 * Get a valid Microsoft access token for a calendar account.
 * Automatically refreshes if expired or expiring within 5 minutes.
 */
async function getMicrosoftAccessToken(calendarAccountId: string): Promise<string> {
  const account = await prisma.calendarAccounts.findUnique({
    where: { CalendarAccountId: calendarAccountId },
    include: { OAuthTokens: true },
  });

  if (!account || !account.OAuthTokens) {
    throw new Error('Microsoft calendar account or tokens not found');
  }

  const expiresAt = account.OAuthTokens.ExpiresAtUtc;
  const now = new Date();
  const fiveMinutesFromNow = new Date(now.getTime() + 5 * 60 * 1000);

  // Token is still valid
  if (expiresAt && expiresAt > fiveMinutesFromNow) {
    return decryptFromString(account.OAuthTokens.AccessTokenEnc);
  }

  // Token expired or expiring — refresh
  if (!account.OAuthTokens.RefreshTokenEnc) {
    throw new Error('No refresh token available for Microsoft account');
  }

  const refreshToken = decryptFromString(account.OAuthTokens.RefreshTokenEnc);
  logger.info('Refreshing Microsoft access token', { calendarAccountId });

  const tokens = await refreshAccessToken('microsoft', refreshToken);

  // Persist new tokens
  await prisma.oAuthTokens.update({
    where: { CalendarAccountId: calendarAccountId },
    data: {
      AccessTokenEnc: encryptToString(tokens.accessToken),
      RefreshTokenEnc: tokens.refreshToken
        ? encryptToString(tokens.refreshToken)
        : undefined,
      ExpiresAtUtc: tokens.expiresIn
        ? new Date(Date.now() + tokens.expiresIn * 1000)
        : null,
      UpdatedAtUtc: new Date(),
    },
  });

  return tokens.accessToken;
}

/**
 * Helper – call Microsoft Graph with auto-retry on 401
 */
async function graphFetch(
  calendarAccountId: string,
  path: string,
  options: RequestInit = {}
): Promise<Response> {
  let accessToken = await getMicrosoftAccessToken(calendarAccountId);

  const doFetch = (token: string) =>
    fetch(`${GRAPH_BASE}${path}`, {
      ...options,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
    });

  let response = await doFetch(accessToken);

  // If 401, force-refresh and retry once
  if (response.status === 401) {
    logger.warn('Microsoft Graph 401 — forcing token refresh', { calendarAccountId });
    const account = await prisma.calendarAccounts.findUnique({
      where: { CalendarAccountId: calendarAccountId },
      include: { OAuthTokens: true },
    });
    if (account?.OAuthTokens?.RefreshTokenEnc) {
      const refreshToken = decryptFromString(account.OAuthTokens.RefreshTokenEnc);
      const tokens = await refreshAccessToken('microsoft', refreshToken);
      await prisma.oAuthTokens.update({
        where: { CalendarAccountId: calendarAccountId },
        data: {
          AccessTokenEnc: encryptToString(tokens.accessToken),
          RefreshTokenEnc: tokens.refreshToken
            ? encryptToString(tokens.refreshToken)
            : undefined,
          ExpiresAtUtc: tokens.expiresIn
            ? new Date(Date.now() + tokens.expiresIn * 1000)
            : null,
          UpdatedAtUtc: new Date(),
        },
      });
      accessToken = tokens.accessToken;
      response = await doFetch(accessToken);
    }
  }

  return response;
}

// ─────────────────────────────────────────────
// Re-export the CalendarEventDetail interface to share with google-calendar
// ─────────────────────────────────────────────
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

// ─────────────────────────────────────────────
//  LIST / SEARCH
// ─────────────────────────────────────────────

/**
 * Fetch Microsoft calendar events for a date range.
 * Uses /me/calendarView which expands recurring events.
 */
export async function fetchMicrosoftCalendarEvents(
  calendarAccountId: string,
  startDate: Date,
  endDate: Date
): Promise<Array<{ startTime: Date; endTime: Date; title?: string }>> {
  try {
    const params = new URLSearchParams({
      startDateTime: startDate.toISOString(),
      endDateTime: endDate.toISOString(),
      $orderby: 'start/dateTime',
      $top: '100',
      $select: 'id,subject,start,end,isAllDay,isCancelled,showAs',
    });

    const response = await graphFetch(
      calendarAccountId,
      `/me/calendarView?${params.toString()}`
    );

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(`Graph calendarView failed: ${err.error?.message || response.statusText}`);
    }

    const data = await response.json();
    const items: any[] = data.value || [];
    const busyIntervals: Array<{ startTime: Date; endTime: Date; title?: string }> = [];

    for (const item of items) {
      if (item.isCancelled) continue;
      if (item.isAllDay) continue;
      if (item.showAs === 'free') continue;

      busyIntervals.push({
        startTime: new Date(item.start.dateTime + 'Z'),
        endTime: new Date(item.end.dateTime + 'Z'),
        title: item.subject || 'Busy',
      });
    }

    logger.debug('Fetched Microsoft Calendar events', {
      calendarAccountId,
      eventCount: busyIntervals.length,
    });

    return busyIntervals;
  } catch (error) {
    logger.error('Error fetching Microsoft Calendar events', {
      calendarAccountId,
      error: (error as Error).message,
    });
    throw error;
  }
}

/**
 * Search Microsoft Calendar events with optional attendee / title filters.
 */
export async function searchMicrosoftCalendarEvents(
  calendarAccountId: string,
  startDate: Date,
  endDate: Date,
  filters?: {
    attendeeEmails?: string[];
    titleKeyword?: string;
  }
): Promise<CalendarEventDetail[]> {
  try {
    const params = new URLSearchParams({
      startDateTime: startDate.toISOString(),
      endDateTime: endDate.toISOString(),
      $orderby: 'start/dateTime',
      $top: '50',
      $select: 'id,subject,start,end,isAllDay,isCancelled,attendees,organizer,location,body,webLink',
    });

    const response = await graphFetch(
      calendarAccountId,
      `/me/calendarView?${params.toString()}`
    );

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(`Graph search failed: ${err.error?.message || response.statusText}`);
    }

    const data = await response.json();
    const items: any[] = data.value || [];
    const results: CalendarEventDetail[] = [];

    for (const item of items) {
      if (item.isCancelled) continue;
      if (item.isAllDay) continue;

      const start = new Date(item.start.dateTime + 'Z');
      const end = new Date(item.end.dateTime + 'Z');
      const attendees: string[] = (item.attendees || [])
        .map((a: any) => a.emailAddress?.address || '')
        .filter(Boolean);

      const detail: CalendarEventDetail = {
        eventId: item.id,
        title: item.subject || 'Untitled',
        startTime: start,
        endTime: end,
        durationMinutes: Math.round((end.getTime() - start.getTime()) / (1000 * 60)),
        attendees,
        organizerEmail: item.organizer?.emailAddress?.address,
        location: item.location?.displayName || undefined,
        description: item.body?.content || undefined,
        htmlLink: item.webLink || undefined,
      };

      // Apply optional filters
      if (filters?.attendeeEmails && filters.attendeeEmails.length > 0) {
        const lowerAttendees = attendees.map((e) => e.toLowerCase());
        const match = filters.attendeeEmails.some((email) =>
          lowerAttendees.includes(email.toLowerCase())
        );
        if (!match) continue;
      }

      if (filters?.titleKeyword) {
        if (!detail.title.toLowerCase().includes(filters.titleKeyword.toLowerCase())) continue;
      }

      results.push(detail);
    }

    logger.info('Searched Microsoft Calendar events', {
      calendarAccountId,
      totalItems: items.length,
      matchedItems: results.length,
    });

    return results;
  } catch (error) {
    logger.error('Error searching Microsoft Calendar events', {
      calendarAccountId,
      error: (error as Error).message,
    });
    throw error;
  }
}

// ─────────────────────────────────────────────
//  CREATE
// ─────────────────────────────────────────────

/**
 * Create a calendar event in Microsoft Outlook (Graph)
 */
export async function createMicrosoftCalendarEvent(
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
    const body: Record<string, unknown> = {
      subject: event.summary,
      body: event.description
        ? { contentType: 'text', content: event.description }
        : undefined,
      start: {
        dateTime: event.startTime.toISOString().replace('Z', ''),
        timeZone: 'UTC',
      },
      end: {
        dateTime: event.endTime.toISOString().replace('Z', ''),
        timeZone: 'UTC',
      },
      attendees: (event.attendees || []).map((email) => ({
        emailAddress: { address: email },
        type: 'required',
      })),
      isOnlineMeeting: true,
      onlineMeetingProvider: 'teamsForBusiness',
    };

    if (event.location) {
      body.location = { displayName: event.location };
    }

    const response = await graphFetch(calendarAccountId, '/me/events', {
      method: 'POST',
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(`Graph createEvent failed: ${err.error?.message || response.statusText}`);
    }

    const created = await response.json();

    logger.info('Created Microsoft Calendar event', {
      calendarAccountId,
      eventId: created.id,
    });

    return created.id;
  } catch (error) {
    logger.error('Error creating Microsoft Calendar event', {
      calendarAccountId,
      error: (error as Error).message,
    });
    throw error;
  }
}

// ─────────────────────────────────────────────
//  UPDATE (RESCHEDULE)
// ─────────────────────────────────────────────

/**
 * Reschedule (patch) a Microsoft Calendar event
 */
export async function rescheduleMicrosoftCalendarEvent(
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
    const body: Record<string, unknown> = {
      start: {
        dateTime: updates.startTime.toISOString().replace('Z', ''),
        timeZone: 'UTC',
      },
      end: {
        dateTime: updates.endTime.toISOString().replace('Z', ''),
        timeZone: 'UTC',
      },
    };

    if (updates.summary !== undefined) body.subject = updates.summary;
    if (updates.description !== undefined) {
      body.body = { contentType: 'text', content: updates.description };
    }
    if (updates.location !== undefined) {
      body.location = { displayName: updates.location };
    }
    if (updates.attendees !== undefined) {
      body.attendees = updates.attendees.map((email) => ({
        emailAddress: { address: email },
        type: 'required',
      }));
    }

    const response = await graphFetch(
      calendarAccountId,
      `/me/events/${providerEventId}`,
      { method: 'PATCH', body: JSON.stringify(body) }
    );

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(`Graph updateEvent failed: ${err.error?.message || response.statusText}`);
    }

    const updated = await response.json();

    logger.info('Rescheduled Microsoft Calendar event', {
      calendarAccountId,
      eventId: providerEventId,
      newStart: updates.startTime.toISOString(),
    });

    return updated.id || providerEventId;
  } catch (error) {
    logger.error('Error rescheduling Microsoft Calendar event', {
      calendarAccountId,
      providerEventId,
      error: (error as Error).message,
    });
    throw error;
  }
}

// ─────────────────────────────────────────────
//  DELETE (CANCEL)
// ─────────────────────────────────────────────

/**
 * Cancel (delete) a Microsoft Calendar event
 */
export async function cancelMicrosoftCalendarEvent(
  calendarAccountId: string,
  providerEventId: string
): Promise<void> {
  try {
    const response = await graphFetch(
      calendarAccountId,
      `/me/events/${providerEventId}`,
      { method: 'DELETE' }
    );

    if (!response.ok && response.status !== 204) {
      const err = await response.json().catch(() => ({}));
      throw new Error(`Graph deleteEvent failed: ${err.error?.message || response.statusText}`);
    }

    logger.info('Cancelled Microsoft Calendar event', {
      calendarAccountId,
      providerEventId,
    });
  } catch (error) {
    logger.error('Error cancelling Microsoft Calendar event', {
      calendarAccountId,
      providerEventId,
      error: (error as Error).message,
    });
    throw error;
  }
}
