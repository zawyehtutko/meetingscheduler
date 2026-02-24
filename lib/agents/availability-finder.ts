/**
 * Enhanced Availability Finder with Confidence Scoring
 * Finds optimal meeting times across multiple calendars (Google + Microsoft)
 */

import { prisma } from '../prisma';
import { logger } from '../logger';
import { listAllEvents } from '../calendar-provider';
import type { UnifiedBusyInterval } from '../calendar-provider';

export interface TimeSlot {
  start: Date;
  end: Date;
  confidence: number; // 0-1 score
  reason: string; // Human-readable explanation
  conflicts: string[]; // List of conflicting events
}

export interface AvailabilityOptions {
  userId: string;
  participantEmails: string[];
  durationMinutes: number;
  startDate: Date;
  endDate: Date;
  timezone?: string;
  maxSlots?: number;
  preferredTimeStart?: string; // "09:00"
  preferredTimeEnd?: string; // "17:00"
}

/**
 * Find available time slots with confidence scoring
 */
export async function findAvailableSlots(
  options: AvailabilityOptions
): Promise<TimeSlot[]> {
  const {
    userId,
    participantEmails,
    durationMinutes,
    startDate,
    endDate,
    timezone = 'UTC',
    maxSlots = 3,
    preferredTimeStart = '09:00',
    preferredTimeEnd = '17:00',
  } = options;

  try {
    logger.info('Finding available time slots', {
      userId,
      participants: participantEmails.length,
      duration: durationMinutes,
      dateRange: `${startDate.toISOString()} to ${endDate.toISOString()}`,
    });

    // Get user's calendar accounts
    const userCalendars = await prisma.calendarAccounts.findMany({
      where: {
        UserId: userId,
        IsActive: true,
      },
    });

    if (userCalendars.length === 0) {
      throw new Error('No active calendar accounts found');
    }

    // Fetch all busy times from ALL connected calendars (Google + Microsoft)
    const allIntervals = await listAllEvents(userId, startDate, endDate);
    const busyTimes: Array<{ start: Date; end: Date; title: string }> = allIntervals.map(
      (interval) => ({
        start: interval.startTime,
        end: interval.endTime,
        title: interval.title,
      })
    );

    // Generate candidate slots
    const candidateSlots = generateCandidateSlots(
      startDate,
      endDate,
      durationMinutes,
      preferredTimeStart,
      preferredTimeEnd
    );

    // Filter out conflicting slots and calculate confidence
    const availableSlots: TimeSlot[] = [];

    for (const slot of candidateSlots) {
      const conflicts = findConflicts(slot, busyTimes);
      
      if (conflicts.length === 0) {
        const confidence = calculateConfidenceScore(slot, preferredTimeStart, preferredTimeEnd);
        const reason = generateSlotReason(slot, confidence);

        availableSlots.push({
          start: slot.start,
          end: slot.end,
          confidence,
          reason,
          conflicts: [],
        });
      }
    }

    // Sort by confidence (highest first) and return top slots
    const topSlots = availableSlots
      .sort((a, b) => b.confidence - a.confidence)
      .slice(0, maxSlots);

    logger.info('Found available slots', {
      userId,
      totalSlots: availableSlots.length,
      topSlots: topSlots.length,
    });

    return topSlots;
  } catch (error) {
    logger.error('Failed to find available slots', {
      error: (error as Error).message,
      userId,
    });
    throw error;
  }
}

/**
 * Generate candidate time slots within working hours
 */
function generateCandidateSlots(
  startDate: Date,
  endDate: Date,
  durationMinutes: number,
  workStart: string,
  workEnd: string
): Array<{ start: Date; end: Date }> {
  const slots: Array<{ start: Date; end: Date }> = [];
  const [startHour, startMin] = workStart.split(':').map(Number);
  const [endHour, endMin] = workEnd.split(':').map(Number);

  let currentDate = new Date(startDate);
  currentDate.setHours(0, 0, 0, 0);

  while (currentDate <= endDate) {
    // Skip weekends
    const dayOfWeek = currentDate.getDay();
    if (dayOfWeek === 0 || dayOfWeek === 6) {
      currentDate.setDate(currentDate.getDate() + 1);
      continue;
    }

    // Generate slots for each working hour
    let currentHour = startHour;
    let currentMinute = startMin;

    while (
      currentHour < endHour ||
      (currentHour === endHour && currentMinute < endMin)
    ) {
      const slotStart = new Date(currentDate);
      slotStart.setHours(currentHour, currentMinute, 0, 0);

      const slotEnd = new Date(slotStart);
      slotEnd.setMinutes(slotEnd.getMinutes() + durationMinutes);

      // Only add if slot ends within working hours
      if (
        slotEnd.getHours() < endHour ||
        (slotEnd.getHours() === endHour && slotEnd.getMinutes() <= endMin)
      ) {
        slots.push({ start: slotStart, end: slotEnd });
      }

      // Move to next 30-minute block
      currentMinute += 30;
      if (currentMinute >= 60) {
        currentHour++;
        currentMinute = 0;
      }
    }

    currentDate.setDate(currentDate.getDate() + 1);
  }

  return slots;
}

/**
 * Find conflicts between a slot and busy times
 */
function findConflicts(
  slot: { start: Date; end: Date },
  busyTimes: Array<{ start: Date; end: Date; title: string }>
): string[] {
  const conflicts: string[] = [];

  for (const busy of busyTimes) {
    // Check for overlap
    if (slot.start < busy.end && slot.end > busy.start) {
      conflicts.push(busy.title);
    }
  }

  return conflicts;
}

/**
 * Calculate confidence score for a time slot
 * Based on: time of day, day of week, proximity to preferences
 */
function calculateConfidenceScore(
  slot: { start: Date; end: Date },
  preferredStart: string,
  preferredEnd: string
): number {
  let score = 1.0;

  const hour = slot.start.getHours();
  const dayOfWeek = slot.start.getDay();

  // Preferred time bonus (10am-4pm = highest)
  if (hour >= 10 && hour < 16) {
    score *= 1.0; // Optimal time
  } else if (hour === 9 || hour === 16) {
    score *= 0.9; // Good time
  } else if (hour === 8 || hour === 17) {
    score *= 0.7; // Acceptable
  } else {
    score *= 0.5; // Less ideal
  }

  // Day of week bonus (Mon-Thu = better than Friday)
  if (dayOfWeek >= 2 && dayOfWeek <= 4) {
    score *= 1.0; // Tue-Thu
  } else if (dayOfWeek === 1 || dayOfWeek === 5) {
    score *= 0.9; // Mon or Fri
  }

  // Morning preference (10-11am is prime meeting time)
  if (hour === 10 || hour === 11) {
    score *= 1.1;
  }

  // Afternoon dip (2-3pm post-lunch is okay)
  if (hour === 14 || hour === 15) {
    score *= 0.95;
  }

  return Math.min(score, 1.0); // Cap at 1.0
}

/**
 * Generate human-readable reason for slot recommendation
 */
function generateSlotReason(slot: { start: Date; end: Date }, confidence: number): string {
  const hour = slot.start.getHours();
  const dayOfWeek = slot.start.getDay();

  if (confidence >= 0.95) {
    return 'Optimal meeting time';
  } else if (hour >= 10 && hour < 12) {
    return 'Great morning time';
  } else if (hour >= 14 && hour < 16) {
    return 'Good afternoon slot';
  } else if (hour === 9) {
    return 'Early morning option';
  } else if (hour === 16 || hour === 17) {
    return 'Late afternoon available';
  } else if (dayOfWeek === 5) {
    return 'Friday availability';
  } else {
    return 'Available time';
  }
}

/**
 * Check availability for a specific time range
 */
export async function checkAvailability(
  userId: string,
  startTime: Date,
  endTime: Date
): Promise<{ available: boolean; conflicts: string[] }> {
  try {
    // Fetch from ALL connected calendars (Google + Microsoft)
    const allIntervals = await listAllEvents(userId, startTime, endTime);
    const conflicts: string[] = [];

    for (const interval of allIntervals) {
      if (startTime < interval.endTime && endTime > interval.startTime) {
        conflicts.push(interval.title || 'Busy');
      }
    }

    return {
      available: conflicts.length === 0,
      conflicts,
    };
  } catch (error) {
    logger.error('Failed to check availability', {
      error: (error as Error).message,
      userId,
    });
    throw error;
  }
}
