/**
 * AI-Powered NLP Parser using LangChain and OpenAI
 * Parses natural language meeting requests into structured data
 */

import { PromptTemplate } from '@langchain/core/prompts';
import { StructuredOutputParser } from '@langchain/core/output_parsers';
import { z } from 'zod';
import { logger } from '../logger';
import { getLLM } from './llm-config';
import type { CalendarProvider } from '../calendar-provider';

// Define the schema for parsed meeting requests
const meetingRequestSchema = z.object({
  intent: z.enum(['schedule', 'reschedule', 'cancel', 'check_availability', 'general_chat', 'unclear']),
  participants: z.array(z.string()).describe('Email addresses or names of participants'),
  duration: z.number().describe('Meeting duration in minutes (default 30)'),
  dateReference: z.string().optional().describe('Date reference like "tomorrow", "next week", "Monday"'),
  preferredTimeRange: z
    .object({
      start: z.string().optional(),
      end: z.string().optional(),
    })
    .optional()
    .describe('Preferred time range in 24h format like "14:00" to "15:00"'),
  title: z.string().optional().describe('Meeting title or subject'),
  urgency: z.enum(['low', 'medium', 'high']).optional(),
  missingFields: z.array(z.string()).describe('List of required information that is missing'),
  confidence: z.number().describe('Confidence score from 0-100'),
  summary: z.string().describe('Human-readable summary of the parsed request'),
});

export type ParsedMeetingRequest = z.infer<typeof meetingRequestSchema> & {
  /** Provider hint extracted from the message ("google" | "microsoft" | undefined) */
  providerHint?: CalendarProvider;
};

/**
 * Detect if the user specified a calendar provider in their message.
 * Looks for phrases like "on google", "use outlook", "microsoft calendar", etc.
 */
export function detectProviderHint(message: string): CalendarProvider | undefined {
  const lower = message.toLowerCase();

  const googlePatterns = [
    'on google', 'use google', 'google calendar', 'gcal',
    'in google', 'to google', 'with google',
  ];
  const microsoftPatterns = [
    'on outlook', 'use outlook', 'outlook calendar',
    'microsoft calendar', 'on microsoft', 'use microsoft',
    'office calendar', 'office 365', 'o365',
    'in outlook', 'to outlook', 'with outlook',
  ];

  if (googlePatterns.some((p) => lower.includes(p))) return 'google';
  if (microsoftPatterns.some((p) => lower.includes(p))) return 'microsoft';
  return undefined;
}

/**
 * Check if message is asking to cancel a meeting
 */
function isCancelRequest(message: string): boolean {
  const lower = message.toLowerCase();
  const cancelKeywords = ['cancel', 'delete', 'remove', 'drop', 'abort', 'scrap', 'kill'];
  const meetingKeywords = ['meeting', 'event', 'schedule', 'appointment', 'call', 'booking', 'it'];
  const hasCancelWord = cancelKeywords.some(k => lower.includes(k));
  const hasMeetingWord = meetingKeywords.some(k => lower.includes(k));
  // Also treat "cancel with <email>" as a cancel request
  const hasEmail = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(message);
  const hasWithKeyword = lower.includes('with');
  return hasCancelWord && (hasMeetingWord || (hasEmail && hasWithKeyword) || hasEmail);
}

/**
 * Parsed cancel request with target meeting clues
 */
export interface ParsedCancelRequest {
  targetParticipantEmails: string[];
  targetDateReference?: string;
  targetTitleKeyword?: string;
  /** Provider hint extracted from message */
  providerHint?: CalendarProvider;
}

/**
 * Parse cancel-specific details from user message.
 * Extracts target meeting clues (participant, date, title keyword).
 */
export function parseCancelDetails(message: string): ParsedCancelRequest {
  const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
  const emails = message.match(emailRegex) || [];

  // Target date reference
  let targetDateReference: string | undefined;
  const targetDateMatch = message.match(/\b(?:the|my)\s+(?:meeting|call|event)?\s*(?:on|at|from|for)?\s*(tomorrow|today|monday|tuesday|wednesday|thursday|friday|saturday|sunday|next\s+\w+|\d{1,2}(?::\d{2})?\s*(?:am|pm))/i);
  if (targetDateMatch) {
    targetDateReference = targetDateMatch[1];
  }
  const possessiveMatch = message.match(/\b(tomorrow|today|monday|tuesday|wednesday|thursday|friday|saturday|sunday)(?:'s|s)\s+(?:meeting|call|event)/i);
  if (possessiveMatch) {
    targetDateReference = possessiveMatch[1];
  }

  // Title keyword
  let targetTitleKeyword: string | undefined;
  const titleMatch = message.match(/\b(standup|stand-up|review|interview|sync|1-on-1|1:1|one-on-one|retro|retrospective|sprint|planning|demo|kickoff|catch-?up|check-?in|brainstorm|debrief|onboarding|training)\b/i);
  if (titleMatch) {
    targetTitleKeyword = titleMatch[1];
  }

  return {
    targetParticipantEmails: emails,
    targetDateReference,
    targetTitleKeyword,
    providerHint: detectProviderHint(message),
  };
}

/**
 * Check if message is asking to reschedule a meeting
 */
function isRescheduleRequest(message: string): boolean {
  const lower = message.toLowerCase();
  const rescheduleKeywords = ['reschedule', 'move', 'change time', 'change the time', 'postpone', 'delay', 'push back', 'push forward', 'shift', 'move the meeting', 'different time', 'update meeting'];
  return rescheduleKeywords.some(k => lower.includes(k));
}

/**
 * Parsed reschedule request with target meeting clues and new time preference
 */
export interface ParsedRescheduleRequest {
  /** Emails of participants to match against existing events */
  targetParticipantEmails: string[];
  /** Date/time clue to identify the meeting (e.g. "tomorrow", "3pm", "next Tuesday") */
  targetDateReference?: string;
  /** Title keyword to match (e.g. "standup", "review") */
  targetTitleKeyword?: string;
  /** New date preference for the rescheduled meeting */
  newDateReference?: string;
  /** New time preference (e.g. "3pm", "afternoon") */
  newTimePreference?: string;
  /** Duration override in minutes (0 = keep original) */
  durationOverride: number;
  /** Provider hint extracted from message */
  providerHint?: CalendarProvider;
}

/**
 * Parse reschedule-specific details from user message.
 * Extracts target meeting clues + new time preferences.
 */
export function parseRescheduleDetails(message: string): ParsedRescheduleRequest {
  const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
  const emails = message.match(emailRegex) || [];

  // Extract "to <date>" pattern for the NEW time
  let newDateReference: string | undefined;
  let newTimePreference: string | undefined;

  // Patterns like "to tomorrow", "to next Monday", "to Friday"
  const toDateMatch = message.match(/\bto\s+(tomorrow|today|next\s+\w+|this\s+\w+|monday|tuesday|wednesday|thursday|friday|saturday|sunday|feb(?:ruary)?\s+\d+|mar(?:ch)?\s+\d+|jan(?:uary)?\s+\d+|\d{1,2}\/\d{1,2})/i);
  if (toDateMatch) {
    newDateReference = toDateMatch[1];
  }

  // Patterns like "to 3pm", "to 3:00 PM", "in the afternoon", "in the morning"
  const toTimeMatch = message.match(/\bto\s+(\d{1,2}(?::\d{2})?\s*(?:am|pm))/i);
  if (toTimeMatch) {
    newTimePreference = toTimeMatch[1];
  }
  const periodMatch = message.match(/\bin the\s+(morning|afternoon|evening)/i);
  if (periodMatch) {
    newTimePreference = periodMatch[1];
  }

  // If no "to <date>" but there's a standalone "next week", "next Monday" etc. at end
  if (!newDateReference) {
    const standaloneNew = message.match(/(?:reschedule|move|postpone|shift|change).*?(?:to|for|on)\s+(tomorrow|next\s+\w+|this\s+\w+|monday|tuesday|wednesday|thursday|friday|saturday|sunday)/i);
    if (standaloneNew) {
      newDateReference = standaloneNew[1];
    }
  }

  // Try to find the target meeting date (the meeting they want to reschedule)
  // Look for patterns that reference the CURRENT meeting, not the new time
  let targetDateReference: string | undefined;
  // "reschedule the meeting on <date>", "move the 3pm meeting", "reschedule tomorrow's meeting"
  const targetDateMatch = message.match(/\b(?:the|my)\s+(?:meeting|call|event)?\s*(?:on|at|from|for)?\s*(tomorrow|today|monday|tuesday|wednesday|thursday|friday|saturday|sunday|next\s+\w+|\d{1,2}(?::\d{2})?\s*(?:am|pm))/i);
  if (targetDateMatch && targetDateMatch[1] !== newDateReference) {
    targetDateReference = targetDateMatch[1];
  }
  // "tomorrow's meeting" pattern
  const possessiveMatch = message.match(/\b(tomorrow|today|monday|tuesday|wednesday|thursday|friday|saturday|sunday)(?:'s|s)\s+(?:meeting|call|event)/i);
  if (possessiveMatch) {
    targetDateReference = possessiveMatch[1];
  }

  // Extract title keyword (e.g. "standup", "review", "interview", "sync")
  let targetTitleKeyword: string | undefined;
  const titleMatch = message.match(/\b(standup|stand-up|review|interview|sync|1-on-1|1:1|one-on-one|retro|retrospective|sprint|planning|demo|kickoff|catch-?up|check-?in|brainstorm|debrief|onboarding|training)\b/i);
  if (titleMatch) {
    targetTitleKeyword = titleMatch[1];
  }

  // Duration override
  let durationOverride = 0;
  const durationMatch = message.match(/(\d+)\s*(hour|hr|minute|min)/i);
  if (durationMatch) {
    const num = parseInt(durationMatch[1]);
    durationOverride = durationMatch[2].toLowerCase().startsWith('h') ? num * 60 : num;
  }

  return {
    targetParticipantEmails: emails,
    targetDateReference,
    targetTitleKeyword,
    newDateReference,
    newTimePreference,
    durationOverride,
    providerHint: detectProviderHint(message),
  };
}

/**
 * Check if message is asking to view/check schedule (not create a meeting)
 */
function isCheckScheduleRequest(message: string): { isCheck: boolean; dateReference?: string } {
  const lowerMessage = message.toLowerCase();
  
  // Keywords that indicate viewing/checking (not scheduling)
  const viewKeywords = ['check', 'list', 'show', 'view', 'see', "what's", 'what is', 'what do i have', 'do i have', 'am i free', 'am i busy', 'my schedule', 'my calendar', 'my meetings', 'my availability'];
  
  // Check if any view keyword is present
  const hasViewKeyword = viewKeywords.some(keyword => lowerMessage.includes(keyword));
  
  if (!hasViewKeyword) {
    return { isCheck: false };
  }
  
  // Make sure they're not trying to schedule WITH someone
  // If they mention "with [person]" or an email, it's likely a scheduling request
  const hasSchedulingIntent = /\bwith\s+\w+|@\w+\.\w+|\bschedule\s+(a|an)\s+meeting\b|\bbook\b|\bset up\b/i.test(message);
  
  if (hasSchedulingIntent) {
    return { isCheck: false };
  }
  
  // Extract date reference
  let dateReference: string | undefined;
  if (/\btoday\b/i.test(message)) dateReference = 'today';
  else if (/\btomorrow\b/i.test(message)) dateReference = 'tomorrow';
  else if (/\bthis week\b/i.test(message)) dateReference = 'this week';
  else if (/\bnext week\b/i.test(message)) dateReference = 'next week';
  else if (/\bmonday\b/i.test(message)) dateReference = 'monday';
  else if (/\btuesday\b/i.test(message)) dateReference = 'tuesday';
  else if (/\bwednesday\b/i.test(message)) dateReference = 'wednesday';
  else if (/\bthursday\b/i.test(message)) dateReference = 'thursday';
  else if (/\bfriday\b/i.test(message)) dateReference = 'friday';
  else if (/\bsaturday\b/i.test(message)) dateReference = 'saturday';
  else if (/\bsunday\b/i.test(message)) dateReference = 'sunday';
  else dateReference = 'today'; // Default to today
  
  return { isCheck: true, dateReference };
}

/**
 * Parse a natural language scheduling request using AI
 */
export async function parseSchedulingRequest(
  message: string,
  userId?: string
): Promise<ParsedMeetingRequest> {
  // First, check if this is a simple "check my schedule" request
  const checkResult = isCheckScheduleRequest(message);
  if (checkResult.isCheck) {
    logger.info('Detected check_availability request via keywords', {
      userId,
      dateReference: checkResult.dateReference,
    });
    
    return {
      intent: 'check_availability',
      participants: [],
      duration: 30,
      dateReference: checkResult.dateReference,
      missingFields: [],
      confidence: 95,
      summary: `User wants to check their schedule for ${checkResult.dateReference}`,
      providerHint: detectProviderHint(message),
    };
  }

  // Check for cancel intent
  if (isCancelRequest(message)) {
    logger.info('Detected cancel request via keywords', { userId });
    return {
      intent: 'cancel',
      participants: [],
      duration: 30,
      missingFields: [],
      confidence: 90,
      summary: 'User wants to cancel a meeting',
      providerHint: detectProviderHint(message),
    };
  }

  // Check for reschedule intent
  if (isRescheduleRequest(message)) {
    logger.info('Detected reschedule request via keywords', { userId });
    // Extract date reference for the new time
    let dateReference: string | undefined;
    const dateMatch = message.match(/\b(today|tomorrow|next week|monday|tuesday|wednesday|thursday|friday|saturday|sunday|next\s+\w+)\b/i);
    if (dateMatch) dateReference = dateMatch[1];

    return {
      intent: 'reschedule',
      participants: [],
      duration: 30,
      dateReference,
      missingFields: dateReference ? [] : ['time'],
      confidence: 90,
      summary: 'User wants to reschedule a meeting',
      providerHint: detectProviderHint(message),
    };
  }
  
  try {
    const parser = StructuredOutputParser.fromZodSchema(meetingRequestSchema);

    const prompt = PromptTemplate.fromTemplate(
      `You are an AI meeting scheduling assistant. Parse the following meeting request and extract structured information.

Current date: {currentDate}

Meeting request: "{message}"

IMPORTANT - INTENT DETECTION (determine this FIRST):
- "check_availability" = user wants to VIEW/CHECK/SEE their schedule, calendar, availability, or meetings
  Examples: "check my schedule", "what's on my calendar", "am I free tomorrow", "show my meetings", "what do I have tomorrow", "check my availability", "do I have any meetings"
- "schedule" = user wants to CREATE/BOOK a new meeting with someone (must mention another person or ask to set up a meeting)
- "reschedule" = user wants to MOVE/CHANGE an existing meeting to a different time
- "cancel" = user wants to REMOVE/DELETE a meeting

If the user says "check", "view", "show", "see", "what's", "what do I have", "list" followed by schedule/calendar/meetings/availability → intent is "check_availability"

Extract the following information:
- Intent: Based on rules above (schedule, reschedule, cancel, check_availability, or unclear)
- Participants: Email addresses or names mentioned (extract as many as found)
- Duration: Meeting length in minutes (default to 30 if not specified)
- Date reference: When they want to meet (e.g., "tomorrow", "next week", "Monday", "Feb 10")
- Preferred time range: If a specific time is mentioned (e.g., "at 2pm" = {{start: "14:00"}})
- Title: A brief meeting title (infer from context if not explicit)
- Urgency: How urgent is this? (low/medium/high - infer from words like "urgent", "ASAP", "when possible")
- Missing fields: What information is still needed? (list: "participants", "time", "date", etc.)
- Confidence: How confident are you in this parsing (0-100)?
- Summary: A one-sentence human-readable summary of what was parsed

Guidelines:
- Extract ALL email addresses found (even if multiple)
- For "schedule" or "reschedule" intent: If no participants mentioned, add "participants" to missingFields
- For "check_availability" intent: Do NOT add "participants" to missingFields - user just wants to see their own calendar
- If no time/date mentioned for schedule/reschedule, add "time" to missingFields
- For "check_availability", if no date mentioned, default to "today" or "this week" - do NOT add to missingFields
- Be generous with duration - default to 30 minutes
- Infer title from context (e.g., "call with John" = "Call with John")
- High confidence (90+) only if all key fields are clear

{format_instructions}

Output:`
    );

    const model = getLLM(
      { temperature: 0.3 },
      {
        runName: 'parse_scheduling_request',
        userId,
        platform: 'agent',
        intent: 'parse_scheduling_request',
        tags: ['agent', 'nlp', 'intent-parser'],
      }
    );

    const chain = prompt.pipe(model).pipe(parser);

    const result = await chain.invoke({
      message,
      currentDate: new Date().toISOString().split('T')[0],
      format_instructions: parser.getFormatInstructions(),
    }) as ParsedMeetingRequest;

    logger.info('AI parsed scheduling request', {
      userId,
      intent: result.intent,
      participants: result.participants?.length || 0,
      confidence: result.confidence,
    });

    return {
      ...result,
      providerHint: detectProviderHint(message),
    };
  } catch (error) {
    logger.error('AI parsing failed, using fallback', {
      error: (error as Error).message,
      userId,
    });

    // Fallback to simple parsing
    return fallbackParse(message);
  }
}

/**
 * Fallback parser when AI is unavailable
 */
function fallbackParse(message: string): ParsedMeetingRequest {
  const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
  const participants = message.match(emailRegex) || [];

  let duration = 30;
  const durationMatch = message.match(/(\d+)\s*(hour|hr|minute|min)/i);
  if (durationMatch) {
    const num = parseInt(durationMatch[1]);
    duration = durationMatch[2].toLowerCase().startsWith('h') ? num * 60 : num;
  }

  const missingFields: string[] = [];
  if (participants.length === 0) missingFields.push('participants');
  
  const hasTime = /\b(today|tomorrow|next week|monday|tuesday|wednesday|thursday|friday|at \d+|morning|afternoon)\b/i.test(message);
  if (!hasTime) missingFields.push('time');

  return {
    intent: 'schedule',
    participants,
    duration,
    missingFields,
    confidence: 65,
    summary: `Meeting request with ${participants.length} participants, ${duration} minutes`,
    providerHint: detectProviderHint(message),
  };
}

/**
 * Generate a clarifying question when information is missing
 */
export async function generateClarificationQuestion(
  missingFields: string[],
  context?: string
): Promise<string> {
  if (missingFields.length === 0) {
    return 'I have all the information needed. Please confirm to proceed.';
  }

  try {
    const model = getLLM(
      { temperature: 0.7 },
      {
        runName: 'generate_clarification_question',
        platform: 'agent',
        intent: 'clarification',
        tags: ['agent', 'nlp', 'clarification'],
        metadata: {
          missingFields,
        },
      }
    );

    const prompt = `You are a friendly AI scheduling assistant. The user is trying to schedule a meeting but is missing some information.

Missing fields: ${missingFields.join(', ')}
Context: ${context || 'None'}

Generate a polite, conversational question to ask for the missing information. Keep it concise and natural.
Ask about the most critical missing field first.

Examples:
- If missing participants: "Who would you like to meet with?"
- If missing time: "When would you like to schedule this meeting?"
- If missing both: "Who should I invite, and when would you prefer to meet?"

Your question:`;

    const response = await model.invoke(prompt);
    return response.content.toString();
  } catch (error) {
    // Fallback to simple questions
    if (missingFields.includes('participants')) {
      return 'Who would you like to schedule this meeting with? (Please provide email addresses)';
    }
    if (missingFields.includes('time')) {
      return 'When would you like to schedule this meeting? (e.g., "tomorrow at 2pm" or "next Tuesday")';
    }
    return `I need more information: ${missingFields.join(', ')}. Can you provide these details?`;
  }
}
