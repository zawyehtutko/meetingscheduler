/**
 * NLP-lite parser for meeting scheduling requests
 * Deterministic parsing without heavy ML dependencies
 * Extracts: participants, time references, duration, title
 */

import { logger } from './logger';

export interface ParsedRequest {
  participants: string[]; // emails or names
  timeReference?: string; // "today", "tomorrow", "next week", "next Monday", etc.
  duration: number; // minutes
  title?: string;
  missingFields: string[]; // list of required fields that couldn't be parsed
  confidence: number; // 0-100
}

/**
 * Email regex pattern
 */
const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;

/**
 * Common time phrase patterns
 */
const TIME_PATTERNS = {
  today: /\btoday\b/i,
  tomorrow: /\btomorrow\b/i,
  thisWeek: /\bthis week\b/i,
  nextWeek: /\bnext week\b/i,
  nextMonday: /\bnext monday\b/i,
  nextTuesday: /\bnext tuesday\b/i,
  nextWednesday: /\bnext wednesday\b/i,
  nextThursday: /\bnext thursday\b/i,
  nextFriday: /\bnext friday\b/i,
  nextSaturday: /\bnext saturday\b/i,
  nextSunday: /\bnext sunday\b/i,
};

/**
 * Duration patterns
 */
const DURATION_PATTERNS = [
  { regex: /(\d+)\s*hours?/i, multiplier: 60 },
  { regex: /(\d+)\s*minutes?|(\d+)\s*mins?/i, multiplier: 1 },
];

/**
 * Parse a natural language scheduling request
 */
export function parseSchedulingRequest(input: string): ParsedRequest {
  logger.debug('Parsing scheduling request', { input });

  const result: ParsedRequest = {
    participants: [],
    duration: 30, // default
    missingFields: [],
    confidence: 100,
  };

  // Extract emails
  const emailMatches = input.match(EMAIL_REGEX);
  if (emailMatches) {
    result.participants.push(...emailMatches);
  }

  // Extract names (simple heuristic: capitalized words after "with" or "schedule")
  const nameMatches = input.match(/(?:with|meet|call|schedule)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*)/gi);
  if (nameMatches) {
    nameMatches.forEach((match) => {
      const name = match.replace(/^(?:with|meet|call|schedule)\s+/i, '').trim();
      if (!result.participants.includes(name)) {
        result.participants.push(name);
      }
    });
  }

  // Remove duplicates
  result.participants = [...new Set(result.participants)];

  // Extract time reference
  for (const [timeKey, pattern] of Object.entries(TIME_PATTERNS)) {
    if (pattern.test(input)) {
      result.timeReference = timeKey;
      break;
    }
  }

  // Extract duration
  for (const { regex, multiplier } of DURATION_PATTERNS) {
    const match = input.match(regex);
    if (match) {
      const number = parseInt(match[1] || match[2], 10);
      if (!isNaN(number)) {
        result.duration = number * multiplier;
        break;
      }
    }
  }

  // Extract title (first sentence or between "call" and keywords)
  const titleMatch = input.match(/(?:about|for|titled|call)?\s*([^.!?]+)/i);
  if (titleMatch) {
    let title = titleMatch[1].trim();
    // Remove common scheduling verbs
    title = title.replace(/^(?:schedule|call|meet|discuss)\s+/i, '');
    // Remove with/participant info
    title = title.replace(/\s+(?:with|to|at|on).*/i, '');
    if (title.length > 5 && title.length < 200) {
      result.title = title;
    }
  }

  // Validate and assess confidence
  if (result.participants.length === 0) {
    result.missingFields.push('participants');
    result.confidence -= 20;
  }

  if (!result.timeReference) {
    result.missingFields.push('time');
    result.confidence -= 15;
  }

  result.confidence = Math.max(0, result.confidence);

  logger.debug('Parsed scheduling request', { result });

  return result;
}

/**
 * Convert time reference to a date range
 * Returns { startDate, endDate } in UTC
 */
export function getDateRangeFromTimeRef(
  timeRef: string | undefined,
  fromDate: Date = new Date()
): { startDate: Date; endDate: Date } {
  const start = new Date(fromDate);
  start.setUTCHours(0, 0, 0, 0);

  let end = new Date(start);

  switch (timeRef) {
    case 'today':
      end.setUTCDate(end.getUTCDate() + 1);
      break;

    case 'tomorrow':
      start.setUTCDate(start.getUTCDate() + 1);
      end.setUTCDate(end.getUTCDate() + 2);
      break;

    case 'thisWeek': {
      const day = start.getUTCDay();
      const daysUntilFriday = 5 - day; // Friday is day 5
      end.setUTCDate(start.getUTCDate() + Math.max(1, daysUntilFriday));
      break;
    }

    case 'nextWeek': {
      const day = start.getUTCDay();
      const daysUntilMonday = (8 - day) % 7 || 1;
      start.setUTCDate(start.getUTCDate() + daysUntilMonday);
      end.setUTCDate(start.getUTCDate() + 7);
      break;
    }

    case 'nextMonday':
    case 'nextTuesday':
    case 'nextWednesday':
    case 'nextThursday':
    case 'nextFriday':
    case 'nextSaturday':
    case 'nextSunday': {
      const dayName = timeRef.replace('next', '').toLowerCase();
      const targetDay = getDayOfWeek(dayName);
      const currentDay = start.getUTCDay();
      let daysAhead = targetDay - currentDay;
      if (daysAhead <= 0) {
        daysAhead += 7;
      }
      start.setUTCDate(start.getUTCDate() + daysAhead);
      end.setUTCDate(start.getUTCDate() + 1);
      break;
    }

    default:
      // Default to next 7 days
      end.setUTCDate(end.getUTCDate() + 7);
  }

  return { startDate: start, endDate: end };
}

/**
 * Get day of week number (0-6)
 */
function getDayOfWeek(dayName: string): number {
  const days: { [key: string]: number } = {
    sunday: 0,
    monday: 1,
    tuesday: 2,
    wednesday: 3,
    thursday: 4,
    friday: 5,
    saturday: 6,
  };
  return days[dayName] ?? 1;
}

/**
 * Generate follow-up question for missing fields
 */
export function generateFollowUpQuestion(missingFields: string[]): string {
  if (missingFields.includes('participants') && missingFields.includes('time')) {
    return "Who do you want to meet with, and when? (e.g., 'Schedule a call with john@example.com next Tuesday')";
  }

  if (missingFields.includes('participants')) {
    return 'Who should this meeting be with? (name or email)';
  }

  if (missingFields.includes('time')) {
    return 'When would you like to meet? (e.g., today, tomorrow, next week, next Monday)';
  }

  return 'Can you provide more details about this meeting?';
}
