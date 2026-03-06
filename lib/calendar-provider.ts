/**
 * Unified Calendar Provider Abstraction Layer
 *
 * Provides a single interface for Google Calendar and Microsoft Outlook operations.
 * All bot/scheduling code should use these helpers instead of calling provider
 * libraries directly, so adding a third provider later is trivial.
 */

import { prisma } from './prisma';
import { logger } from './logger';

// ── Google Calendar imports ──
import {
  fetchGoogleCalendarEvents,
  searchGoogleCalendarEvents,
  createGoogleCalendarEvent,
  rescheduleGoogleCalendarEvent,
  cancelGoogleCalendarEvent,
  checkAndRefreshGoogleToken,
} from './google-calendar';
import type { CalendarEventDetail as GoogleEventDetail } from './google-calendar';

// ── Microsoft Calendar imports ──
import {
  fetchMicrosoftCalendarEvents,
  searchMicrosoftCalendarEvents,
  createMicrosoftCalendarEvent,
  rescheduleMicrosoftCalendarEvent,
  cancelMicrosoftCalendarEvent,
} from './microsoft-calendar';

// ─────────────────────────────────────────────
//  Shared types
// ─────────────────────────────────────────────

export type CalendarProvider = 'google' | 'microsoft';

/** Normalised event returned by all provider operations */
export interface UnifiedEvent {
  provider: CalendarProvider;
  providerEventId: string;
  calendarAccountId: string;
  title: string;
  start: Date;
  end: Date;
  durationMinutes: number;
  attendees: string[];
  location: string | null;
  meetLink: string | null;
  isAllDay: boolean;
  organizer: string | null;
}

/** Lightweight busy interval used by availability engine */
export interface UnifiedBusyInterval {
  provider: CalendarProvider;
  startTime: Date;
  endTime: Date;
  title: string;
}

/** Payload to create or update an event */
export interface EventPayload {
  summary: string;
  description?: string;
  startTime: Date;
  endTime: Date;
  attendees?: string[];
  location?: string;
}

/** Calendar account row with provider info */
export interface CalendarAccountInfo {
  calendarAccountId: string;
  provider: CalendarProvider;
  accountEmail: string;
}

// ─────────────────────────────────────────────
//  Helpers
// ─────────────────────────────────────────────

function normaliseProvider(raw: string): CalendarProvider {
  const lower = raw.toLowerCase();
  if (lower === 'google') return 'google';
  if (lower === 'microsoft') return 'microsoft';
  throw new Error(`Unknown calendar provider: ${raw}`);
}

/**
 * Get all active calendar accounts for a user, typed.
 */
export async function getUserCalendarAccounts(userId: string): Promise<CalendarAccountInfo[]> {
  const accounts = await prisma.calendarAccounts.findMany({
    where: { UserId: userId, IsActive: true },
  });

  return accounts.map((a: {
    CalendarAccountId: string;
    Provider: string;
    AccountEmail: string;
  }) => ({
    calendarAccountId: a.CalendarAccountId,
    provider: normaliseProvider(a.Provider),
    accountEmail: a.AccountEmail,
  }));
}

/**
 * Get the first account for a specific provider (convenience helper).
 */
export async function getAccountForProvider(
  userId: string,
  provider: CalendarProvider
): Promise<CalendarAccountInfo | null> {
  const accounts = await getUserCalendarAccounts(userId);
  return accounts.find((a) => a.provider === provider) || null;
}

// ─────────────────────────────────────────────
//  LIST EVENTS (read from one provider)
// ─────────────────────────────────────────────

/**
 * Fetch busy intervals from a single calendar account.
 */
export async function listEvents(
  account: CalendarAccountInfo,
  startDate: Date,
  endDate: Date
): Promise<UnifiedBusyInterval[]> {
  if (account.provider === 'google') {
    await checkAndRefreshGoogleToken(account.calendarAccountId);
    const events = await fetchGoogleCalendarEvents(account.calendarAccountId, startDate, endDate);
    return events.map((e) => ({
      provider: 'google' as CalendarProvider,
      startTime: e.startTime,
      endTime: e.endTime,
      title: e.title || 'Busy',
    }));
  }

  if (account.provider === 'microsoft') {
    const events = await fetchMicrosoftCalendarEvents(account.calendarAccountId, startDate, endDate);
    return events.map((e) => ({
      provider: 'microsoft' as CalendarProvider,
      startTime: e.startTime,
      endTime: e.endTime,
      title: e.title || 'Busy',
    }));
  }

  throw new Error(`Unsupported provider: ${account.provider}`);
}

// ─────────────────────────────────────────────
//  LIST ALL (read from ALL providers for a user)
// ─────────────────────────────────────────────

/**
 * Fetch busy intervals from **all** connected calendars for a user.
 * Returns merged list sorted by startTime.
 */
export async function listAllEvents(
  userId: string,
  startDate: Date,
  endDate: Date
): Promise<UnifiedBusyInterval[]> {
  const accounts = await getUserCalendarAccounts(userId);
  const allIntervals: UnifiedBusyInterval[] = [];

  const fetches = accounts.map(async (account) => {
    try {
      const intervals = await listEvents(account, startDate, endDate);
      return intervals;
    } catch (error) {
      logger.warn('Failed to fetch events from provider', {
        provider: account.provider,
        calendarAccountId: account.calendarAccountId,
        error: (error as Error).message,
      });
      return [];
    }
  });

  const results = await Promise.all(fetches);
  for (const batch of results) {
    allIntervals.push(...batch);
  }

  // Sort by start time
  allIntervals.sort((a, b) => a.startTime.getTime() - b.startTime.getTime());

  return allIntervals;
}

// ─────────────────────────────────────────────
//  SEARCH EVENTS (rich detail, with filters)
// ─────────────────────────────────────────────

/**
 * Search **all** connected calendars for matching events.
 * Returns normalised UnifiedEvent[] sorted by start.
 */
export async function searchAllEvents(
  userId: string,
  startDate: Date,
  endDate: Date,
  filters?: { attendeeEmails?: string[]; titleKeyword?: string }
): Promise<UnifiedEvent[]> {
  const accounts = await getUserCalendarAccounts(userId);
  const allEvents: UnifiedEvent[] = [];

  const searches = accounts.map(async (account) => {
    try {
      if (account.provider === 'google') {
        await checkAndRefreshGoogleToken(account.calendarAccountId);
        const events = await searchGoogleCalendarEvents(
          account.calendarAccountId,
          startDate,
          endDate,
          filters
        );
        return events.map((e) => toUnifiedEvent(e, 'google', account.calendarAccountId));
      }

      if (account.provider === 'microsoft') {
        const events = await searchMicrosoftCalendarEvents(
          account.calendarAccountId,
          startDate,
          endDate,
          filters
        );
        return events.map((e) => toUnifiedEvent(e, 'microsoft', account.calendarAccountId));
      }

      return [];
    } catch (error) {
      logger.warn('Search failed for provider', {
        provider: account.provider,
        calendarAccountId: account.calendarAccountId,
        error: (error as Error).message,
      });
      return [];
    }
  });

  const results = await Promise.all(searches);
  for (const batch of results) {
    allEvents.push(...batch);
  }

  allEvents.sort((a, b) => a.start.getTime() - b.start.getTime());
  return allEvents;
}

/** Convert provider-specific CalendarEventDetail → UnifiedEvent */
function toUnifiedEvent(
  e: GoogleEventDetail,
  provider: CalendarProvider,
  calendarAccountId: string
): UnifiedEvent {
  return {
    provider,
    providerEventId: e.eventId,
    calendarAccountId,
    title: e.title,
    start: e.startTime,
    end: e.endTime,
    durationMinutes: e.durationMinutes,
    attendees: e.attendees,
    location: e.location || null,
    meetLink: e.htmlLink || null,
    isAllDay: false,
    organizer: e.organizerEmail || null,
  };
}

// ─────────────────────────────────────────────
//  CREATE EVENT
// ─────────────────────────────────────────────

/**
 * Create an event on the specified provider.
 * Returns the provider event ID.
 */
export async function createEvent(
  account: CalendarAccountInfo,
  payload: EventPayload
): Promise<string> {
  if (account.provider === 'google') {
    return createGoogleCalendarEvent(account.calendarAccountId, payload);
  }

  if (account.provider === 'microsoft') {
    return createMicrosoftCalendarEvent(account.calendarAccountId, payload);
  }

  throw new Error(`Unsupported provider: ${account.provider}`);
}

// ─────────────────────────────────────────────
//  UPDATE / RESCHEDULE EVENT
// ─────────────────────────────────────────────

/**
 * Reschedule (patch) an event on the specified provider.
 */
export async function updateEvent(
  account: CalendarAccountInfo,
  providerEventId: string,
  updates: EventPayload
): Promise<string> {
  if (account.provider === 'google') {
    return rescheduleGoogleCalendarEvent(account.calendarAccountId, providerEventId, {
      startTime: updates.startTime,
      endTime: updates.endTime,
      summary: updates.summary,
      description: updates.description,
      attendees: updates.attendees,
      location: updates.location,
    });
  }

  if (account.provider === 'microsoft') {
    return rescheduleMicrosoftCalendarEvent(account.calendarAccountId, providerEventId, {
      startTime: updates.startTime,
      endTime: updates.endTime,
      summary: updates.summary,
      description: updates.description,
      attendees: updates.attendees,
      location: updates.location,
    });
  }

  throw new Error(`Unsupported provider: ${account.provider}`);
}

// ─────────────────────────────────────────────
//  DELETE / CANCEL EVENT
// ─────────────────────────────────────────────

/**
 * Delete an event on the specified provider.
 */
export async function deleteEvent(
  account: CalendarAccountInfo,
  providerEventId: string
): Promise<void> {
  if (account.provider === 'google') {
    return cancelGoogleCalendarEvent(account.calendarAccountId, providerEventId);
  }

  if (account.provider === 'microsoft') {
    return cancelMicrosoftCalendarEvent(account.calendarAccountId, providerEventId);
  }

  throw new Error(`Unsupported provider: ${account.provider}`);
}

// ─────────────────────────────────────────────
//  PROVIDER LABEL HELPERS (for Slack messages)
// ─────────────────────────────────────────────

/** Return a user-friendly label for use in Slack messages */
export function providerLabel(provider: CalendarProvider): string {
  return provider === 'google' ? '[Google]' : '[Outlook]';
}

/** Return a confirmation noun for use in messages */
export function providerCalendarName(provider: CalendarProvider): string {
  return provider === 'google' ? 'Google Calendar' : 'Outlook Calendar';
}
