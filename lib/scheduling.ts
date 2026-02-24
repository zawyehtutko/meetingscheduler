/**
 * Scheduling engine for finding available time slots
 * Merges calendar availability and suggests optimal slots
 */

import { prisma } from './prisma';
import { cache, getCalendarCacheKey, CACHE_TTLS } from './cache';
import { logger } from './logger';
import { fetchGoogleCalendarEvents, checkAndRefreshGoogleToken } from './google-calendar';

export interface TimeSlot {
  startTime: Date;
  endTime: Date;
}

export interface BusyInterval {
  startTime: Date;
  endTime: Date;
}

export interface AvailabilitySlot {
  startTime: Date;
  endTime: Date;
  score: number; // 0-100, higher is better
  reason: string;
}

/**
 * Get user's calendar availability by merging all connected calendars
 */
export async function getUserAvailability(
  userId: string,
  startDate: Date,
  endDate: Date
): Promise<BusyInterval[]> {
  const user = await prisma.users.findUnique({
    where: { UserId: userId },
    include: {
      CalendarAccounts: true,
    },
  });

  if (!user) {
    throw new Error('User not found');
  }

  const busyIntervals: BusyInterval[] = [];

  // Fetch events from all calendar accounts
  for (const account of user.CalendarAccounts) {
    try {
      // Check and refresh token if needed (for Google)
      if (account.Provider.toLowerCase() === 'google') {
        await checkAndRefreshGoogleToken(account.CalendarAccountId);
      }

      // Try cache first
      const cacheKey = getCalendarCacheKey(
        userId,
        account.Provider,
        account.CalendarAccountId
      );
      let events = cache.get<any[]>(cacheKey);

      if (!events) {
        // Fetch from provider
        if (account.Provider.toLowerCase() === 'google') {
          events = await fetchGoogleCalendarEvents(
            account.CalendarAccountId,
            startDate,
            endDate
          );
        } else if (account.Provider.toLowerCase() === 'microsoft') {
          events = await fetchMicrosoftCalendarEvents(
            account.CalendarAccountId,
            startDate,
            endDate
          );
        }

        if (events && events.length > 0) {
          cache.set(cacheKey, events, CACHE_TTLS.CALENDAR_AVAILABILITY);
        }
      }

      // Convert to busy intervals
      if (events) {
        for (const event of events) {
          busyIntervals.push({
            startTime: new Date(event.startTime),
            endTime: new Date(event.endTime),
          });
        }
      }
    } catch (error) {
      logger.warn('Failed to fetch calendar events', {
        userId,
        provider: account.Provider,
        error: (error as Error).message,
      });
    }
  }

  return busyIntervals;
}

/**
 * Fetch Microsoft Calendar events (stub - requires @microsoft/microsoft-graph-client)
 */
async function fetchMicrosoftCalendarEvents(
  _accountId: string,
  _startDate: Date,
  _endDate: Date
): Promise<any[]> {
  // TODO: Implement with @microsoft/microsoft-graph-client
  // This is a stub that returns empty array
  logger.debug('Fetching Microsoft Calendar events (stub implementation)');
  return [];
}

/**
 * Find free slots in a time window given busy intervals
 */
export function findFreeSlots(
  busyIntervals: BusyInterval[],
  startDate: Date,
  endDate: Date,
  slotDuration: number, // minutes
  businessHoursStart: number = 9, // 9 AM
  businessHoursEnd: number = 17 // 5 PM
): TimeSlot[] {
  // Sort busy intervals
  const sorted = busyIntervals
    .sort((a, b) => a.startTime.getTime() - b.startTime.getTime())
    .filter((interval) => interval.endTime > startDate && interval.startTime < endDate);

  const slots: TimeSlot[] = [];
  let currentTime = new Date(startDate);

  for (let d = new Date(startDate); d < endDate; d.setDate(d.getDate() + 1)) {
    // Skip weekends
    if (d.getUTCDay() === 0 || d.getUTCDay() === 6) continue;

    // Check each half-hour in business hours
    for (let hour = businessHoursStart; hour < businessHoursEnd; hour++) {
      for (let minute = 0; minute < 60; minute += 30) {
        const slotStart = new Date(d);
        slotStart.setUTCHours(hour, minute, 0, 0);

        const slotEnd = new Date(slotStart);
        slotEnd.setUTCMinutes(slotEnd.getUTCMinutes() + slotDuration);

        // Check if slot goes past business hours
        if (slotEnd.getUTCHours() > businessHoursEnd) continue;

        // Check if slot conflicts with busy intervals
        const isAvailable = !sorted.some(
          (busy) => busy.startTime < slotEnd && busy.endTime > slotStart
        );

        if (isAvailable) {
          slots.push({ startTime: slotStart, endTime: slotEnd });
        }
      }
    }
  }

  return slots;
}

/**
 * Score and rank time slots
 * Prefers: mid-morning, half-hour boundaries, less calendar load nearby
 */
export function rankSlots(
  slots: TimeSlot[],
  busyIntervals: BusyInterval[],
  maxSlots: number = 3
): AvailabilitySlot[] {
  const scored = slots
    .map((slot) => ({
      ...slot,
      score: scoreSlot(slot, busyIntervals),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, maxSlots);

  return scored.map((slot) => ({
    startTime: slot.startTime,
    endTime: slot.endTime,
    score: slot.score,
    reason: getReason(slot),
  }));
}

/**
 * Score a single time slot (0-100)
 */
function scoreSlot(slot: TimeSlot, busyIntervals: BusyInterval[]): number {
  let score = 50;

  const hour = slot.startTime.getUTCHours();
  const minute = slot.startTime.getUTCMinutes();

  // Prefer mid-morning (10-11 AM)
  if (hour === 10) {
    score += 20;
  } else if (hour === 11) {
    score += 15;
  } else if (hour === 9) {
    score += 10;
  } else if (hour >= 14 && hour <= 15) {
    // Also like early afternoon (2-3 PM)
    score += 8;
  }

  // Prefer on the hour or half-hour
  if (minute === 0 || minute === 30) {
    score += 5;
  }

  // Penalize if there are busy events within 1 hour
  const busyNearby = busyIntervals.filter((busy) => {
    const bufferTime = 60 * 60 * 1000; // 1 hour
    return (
      busy.startTime < new Date(slot.endTime.getTime() + bufferTime) &&
      busy.endTime > new Date(slot.startTime.getTime() - bufferTime)
    );
  }).length;

  score -= busyNearby * 5;

  return Math.max(0, Math.min(100, score));
}

/**
 * Generate human-readable reason for slot suggestion
 */
function getReason(slot: { startTime: Date; endTime: Date }): string {
  const hour = slot.startTime.getUTCHours();

  if (hour >= 9 && hour <= 11) {
    return 'Morning slot - peak productivity';
  } else if (hour === 12) {
    return 'Lunch time slot';
  } else if (hour >= 14 && hour <= 16) {
    return 'Afternoon slot - good for focus';
  } else {
    return 'Available slot';
  }
}

/**
 * Merge overlapping busy intervals
 */
export function mergeBusyIntervals(intervals: BusyInterval[]): BusyInterval[] {
  if (intervals.length === 0) return [];

  const sorted = [...intervals].sort(
    (a, b) => a.startTime.getTime() - b.startTime.getTime()
  );

  const merged: BusyInterval[] = [sorted[0]];

  for (let i = 1; i < sorted.length; i++) {
    const current = sorted[i];
    const last = merged[merged.length - 1];

    if (current.startTime <= last.endTime) {
      // Overlapping, merge
      last.endTime = new Date(Math.max(last.endTime.getTime(), current.endTime.getTime()));
    } else {
      // No overlap, add as separate interval
      merged.push(current);
    }
  }

  return merged;
}
