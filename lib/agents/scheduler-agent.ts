/**
 * Scheduler Agent Orchestrator
 * Main agent that coordinates the entire scheduling workflow
 * Supports multi-calendar: Google Calendar + Microsoft Outlook
 */

import { prisma } from '../prisma';
import { logger } from '../logger';
import { parseSchedulingRequest, generateClarificationQuestion, parseRescheduleDetails, parseCancelDetails, detectProviderHint } from './nlp-parser';
import type { ParsedMeetingRequest, ParsedRescheduleRequest, ParsedCancelRequest } from './nlp-parser';
import { findAvailableSlots, checkAvailability } from './availability-finder';
import { composeSchedulingEmail, composeConfirmationEmail } from './email-composer';
import {
  searchAllEvents,
  createEvent,
  updateEvent,
  deleteEvent,
  getUserCalendarAccounts,
  getAccountForProvider,
  providerLabel,
  providerCalendarName,
} from '../calendar-provider';
import type { UnifiedEvent, CalendarProvider, CalendarAccountInfo } from '../calendar-provider';
import { sendEmail } from '../email';
import { getLLM } from './llm-config';
import { v4 as uuid } from 'uuid';

// ─── Provider selection conversation state (in-memory) ───
export interface ProviderSelectionState {
  /** What we're waiting to do once provider is chosen */
  pendingAction: 'create';
  /** Original parsed request data */
  parsedRequest: any;
  /** Date range for scheduling */
  dateRange: { start: Date; end: Date };
  /** Request ID in DB */
  requestId: string;
}

const providerSelectionStates = new Map<string, ProviderSelectionState>();

export function getProviderSelectionState(userId: string): ProviderSelectionState | undefined {
  return providerSelectionStates.get(userId);
}
export function clearProviderSelectionState(userId: string): void {
  providerSelectionStates.delete(userId);
}

export interface ImportanceSelectionState {
  message: string;
  parsedRequest: ParsedMeetingRequest;
  context?: Partial<SchedulingContext>;
}

const importanceSelectionStates = new Map<string, ImportanceSelectionState>();

function getImportanceSelectionState(userId: string): ImportanceSelectionState | undefined {
  return importanceSelectionStates.get(userId);
}

function clearImportanceSelectionState(userId: string): void {
  importanceSelectionStates.delete(userId);
}

// ─── Request-level provider choice (in-memory) ───
// When the user (or auto-detection) picks a provider during scheduling,
// we store it here so that confirmSlotSelection can look it up later.
const requestProviderMap = new Map<string, CalendarProvider>();

export function setRequestProvider(requestId: string, provider: CalendarProvider): void {
  requestProviderMap.set(requestId, provider);
}
export function getRequestProvider(requestId: string): CalendarProvider | undefined {
  return requestProviderMap.get(requestId);
}
export function clearRequestProvider(requestId: string): void {
  requestProviderMap.delete(requestId);
}

function parseImportanceChoice(message: string): boolean | null {
  const lower = message.toLowerCase().trim();

  if (
    lower === 'yes' ||
    lower === 'y' ||
    lower.includes('important') ||
    lower.includes('high priority') ||
    lower.includes('not movable')
  ) {
    return true;
  }

  if (
    lower === 'no' ||
    lower === 'n' ||
    lower.includes('movable') ||
    lower.includes('flexible') ||
    lower.includes('not important')
  ) {
    return false;
  }

  return null;
}

function detectImportancePreference(message: string): boolean | undefined {
  const lower = message.toLowerCase();

  if (
    lower.includes('important') ||
    lower.includes('high priority') ||
    lower.includes('not movable')
  ) {
    return true;
  }

  if (
    lower.includes('movable') ||
    lower.includes('flexible') ||
    lower.includes('not important')
  ) {
    return false;
  }

  return undefined;
}

function detectMovabilityUpdateIntent(message: string): 'important' | 'movable' | null {
  const lower = message.toLowerCase();
  const hasUpdateVerb =
    lower.includes('mark') ||
    lower.includes('set') ||
    lower.includes('make') ||
    lower.includes('update');
  const hasMeetingWord =
    lower.includes('meeting') ||
    lower.includes('event') ||
    lower.includes('request');

  if (!hasUpdateVerb || !hasMeetingWord) return null;

  if (lower.includes('movable') || lower.includes('flexible')) return 'movable';
  if (lower.includes('important') || lower.includes('high priority')) return 'important';
  return null;
}

async function getProtectedProviderEventIds(userId: string): Promise<Set<string>> {
  const protectedRequests = await prisma.schedulingRequests.findMany({
    where: {
      UserId: userId,
      Status: { in: ['Booked', 'AwaitingExternalReply', 'AwaitingUserConfirm', 'Proposed'] },
    },
    include: {
      ProposedSlots: {
        where: { IsSelected: true, Important: true },
      },
      Events: true,
    },
  });

  const providerEventIds = new Set<string>();
  for (const req of protectedRequests) {
    if (req.ProposedSlots.length === 0) continue;
    for (const ev of req.Events) {
      if (ev.ProviderEventId) {
        providerEventIds.add(ev.ProviderEventId);
      }
    }
  }

  return providerEventIds;
}

function requestMatchesClues(
  request: {
    Title: string | null;
    Participants: Array<{ Email: string | null }>;
    ProposedSlots: Array<{ IsSelected: boolean; StartTimeUtc: Date }>;
  },
  details: ParsedCancelRequest
): boolean {
  const clueEmails = details.targetParticipantEmails.map((e) => e.toLowerCase());
  const participantEmails = request.Participants.map((p) => (p.Email || '').toLowerCase());
  const hasEmailMatch =
    clueEmails.length === 0 || clueEmails.some((email) => participantEmails.includes(email));

  const hasTitleMatch =
    !details.targetTitleKeyword ||
    (request.Title || '').toLowerCase().includes(details.targetTitleKeyword.toLowerCase());

  let hasDateMatch = true;
  if (details.targetDateReference) {
    const range = calculateDateRange(details.targetDateReference);
    const selectedSlot = request.ProposedSlots.find((slot) => slot.IsSelected);
    if (selectedSlot) {
      const ts = selectedSlot.StartTimeUtc.getTime();
      hasDateMatch = ts >= range.start.getTime() && ts <= range.end.getTime();
    }
  }

  return hasEmailMatch && hasTitleMatch && hasDateMatch;
}

async function updateRequestImportanceFromChat(
  userId: string,
  message: string,
  important: boolean
): Promise<AgentResponse> {
  const requestId = uuid();
  const details = parseCancelDetails(message);

  const candidateRequests = await prisma.schedulingRequests.findMany({
    where: {
      UserId: userId,
      Status: { in: ['Proposed', 'AwaitingUserConfirm', 'AwaitingExternalReply', 'Booked'] },
    },
    include: {
      Participants: true,
      ProposedSlots: true,
      Events: true,
    },
    orderBy: { UpdatedAtUtc: 'desc' },
    take: 10,
  });

  const matches = candidateRequests.filter((req: {
    Title: string | null;
    Participants: Array<{ Email: string | null }>;
    ProposedSlots: Array<{ IsSelected: boolean; StartTimeUtc: Date }>;
  }) => requestMatchesClues(req, details));

  if (matches.length === 0) {
    return {
      message: "I couldn't find a matching meeting request to update.",
      requiresUserAction: true,
      context: { requestId, userId, conversationState: 'initial' },
    };
  }

  if (matches.length > 1) {
    return {
      message:
        'I found multiple matching meetings. Please include a participant email or date so I can update the correct one.',
      requiresUserAction: true,
      context: { requestId, userId, conversationState: 'clarifying' },
    };
  }

  const target = matches[0];
  await prisma.proposedSlots.updateMany({
    where: { RequestId: target.RequestId },
    data: { Important: important },
  });

  await prisma.events.updateMany({
    where: { RequestId: target.RequestId },
    data: { Importance: important ? 'Protected' : 'Movable' },
  });

  return {
    message: important
      ? `Marked "${target.Title || 'Meeting'}" as important. It can no longer be cancelled or rescheduled.`
      : `Marked "${target.Title || 'Meeting'}" as movable. It can now be rescheduled or cancelled.`,
    requiresUserAction: false,
    context: { requestId, userId, conversationState: 'completed' },
  };
}

/**
 * Handle follow-up when user is choosing between Google and Outlook (provider selection).
 * Called from Slack events handler before falling through to normal processing.
 */
export async function handleProviderSelectionFollowUp(
  userId: string,
  message: string
): Promise<AgentResponse | null> {
  const state = providerSelectionStates.get(userId);
  if (!state) return null;

  const requestId = state.requestId;
  const lower = message.toLowerCase().trim();

  // Determine chosen provider from reply
  let chosenProvider: CalendarProvider | undefined;
  if (lower === '1' || lower.includes('google')) {
    chosenProvider = 'google';
  } else if (lower === '2' || lower.includes('outlook') || lower.includes('microsoft')) {
    chosenProvider = 'microsoft';
  }

  if (!chosenProvider) {
    return {
      message: 'Please reply **1** for Google Calendar or **2** for Outlook Calendar.',
      requiresUserAction: true,
      context: { requestId, userId, conversationState: 'clarifying' },
    };
  }

  // Clean up the provider selection state
  clearProviderSelectionState(userId);

  // Store the chosen provider for this request
  setRequestProvider(requestId, chosenProvider);

  try {
    const user = await prisma.users.findUnique({
      where: { UserId: userId },
      include: { CalendarAccounts: { where: { IsActive: true } } },
    });

    if (!user) throw new Error('User not found');

    const parsed = state.parsedRequest;
    const dateRange = state.dateRange;

    // Find available slots (checks BOTH calendars for conflicts)
    const availableSlots = await findAvailableSlots({
      userId,
      participantEmails: parsed.participants || [],
      durationMinutes: parsed.duration || 30,
      startDate: dateRange.start,
      endDate: dateRange.end,
      timezone: user.TimeZone || 'UTC',
      maxSlots: 3,
      preferredTimeStart: parsed.preferredTimeStart,
      preferredTimeEnd: parsed.preferredTimeEnd,
    });

    if (availableSlots.length === 0) {
      return {
        message: "I couldn't find any available time slots in that date range. Try a different day or time preference.",
        requiresUserAction: true,
        context: { requestId, userId, conversationState: 'initial' },
      };
    }

    // Save proposed slots
    for (let i = 0; i < availableSlots.length; i++) {
      await prisma.proposedSlots.create({
        data: {
          RequestId: requestId,
          StartTimeUtc: availableSlots[i].start,
          EndTimeUtc: availableSlots[i].end,
          RankScore: Math.round(availableSlots[i].confidence * 100),
          Important: !!parsed.important,
        },
      });
    }

    // Update request status from NeedInfo to Proposed so slot selection can find it
    await prisma.schedulingRequests.update({
      where: { RequestId: requestId },
      data: { Status: 'Proposed' },
    });

    const displaySlots = availableSlots.map((slot, idx) => ({
      start: slot.start,
      end: slot.end,
      display: formatSlotDisplay(slot, idx + 1, user.TimeZone || 'UTC'),
    }));

    const slotText = displaySlots.map((s) => s.display).join('\n');
    const providerName = providerCalendarName(chosenProvider);

    return {
      message:
        `Great! I found ${availableSlots.length} available time slots for your meeting (will be added to **${providerName}**):\n\n` +
        slotText +
        `\n\n**To book a slot, reply with the number (1, 2, or 3).**`,
      requiresUserAction: true,
      slots: displaySlots,
      context: {
        requestId,
        userId,
        conversationState: 'proposing',
        parsedRequest: { ...parsed, chosenProvider },
        proposedSlots: availableSlots,
      },
    };
  } catch (error) {
    logger.error('Provider selection follow-up error', {
      error: (error as Error).message,
      stack: (error as Error).stack,
      name: (error as Error).name,
      userId,
      requestId,
    });
    return {
      message: `I encountered an error while finding time slots: ${(error as Error).message}. Please try again.`,
      requiresUserAction: true,
      context: { requestId, userId, conversationState: 'initial' },
    };
  }
}

// ─── Reschedule conversation state stored per-user (in-memory) ───
export interface RescheduleState {
  /** Step in the reschedule flow */
  step: 'awaiting_event_selection' | 'awaiting_new_date' | 'awaiting_slot_selection';
  /** The list of candidate events shown to the user */
  candidateEvents: UnifiedEvent[];
  /** The selected event to reschedule */
  selectedEvent?: UnifiedEvent;
  /** Candidate new time slots offered to the user */
  candidateSlots?: Array<{ start: Date; end: Date }>;
  /** Calendar account info for the selected event */
  calendarAccount: CalendarAccountInfo;
  /** Original parsed reschedule details */
  parsedDetails: ParsedRescheduleRequest;
}

/** In-memory map: UserId → active reschedule conversation */
const rescheduleStates = new Map<string, RescheduleState>();

export function getRescheduleState(userId: string): RescheduleState | undefined {
  return rescheduleStates.get(userId);
}

export function clearRescheduleState(userId: string): void {
  rescheduleStates.delete(userId);
}

// ─── Cancel conversation state stored per-user (in-memory) ───
export interface CancelState {
  /** Step in the cancel flow */
  step: 'awaiting_event_selection' | 'awaiting_confirmation';
  /** Candidate events shown to user for selection */
  candidateEvents: UnifiedEvent[];
  /** The event selected for cancellation */
  selectedEvent?: UnifiedEvent;
  /** Calendar account info for the selected event */
  calendarAccount: CalendarAccountInfo;
  /** Parsed cancel details */
  parsedDetails: ParsedCancelRequest;
}

const cancelStates = new Map<string, CancelState>();

export function getCancelState(userId: string): CancelState | undefined {
  return cancelStates.get(userId);
}

export function clearCancelState(userId: string): void {
  cancelStates.delete(userId);
}

type EventImportance = 'Protected' | 'Movable';

function getEventImportanceKey(provider: CalendarProvider, providerEventId: string): string {
  return `${provider}:${providerEventId}`;
}

function normalizeProviderForImportance(rawProvider: string): CalendarProvider | null {
  const provider = rawProvider.toLowerCase();
  if (provider === 'google') return 'google';
  if (provider === 'microsoft' || provider === 'outlook') return 'microsoft';
  return null;
}

async function getImportanceLookupForEvents(
  userId: string,
  events: UnifiedEvent[]
): Promise<Map<string, EventImportance>> {
  const lookup = new Map<string, EventImportance>();
  const providerEventIds = Array.from(
    new Set(events.map((e) => e.providerEventId).filter(Boolean))
  );

  if (providerEventIds.length === 0) return lookup;

  const trackedEvents = await prisma.events.findMany({
    where: {
      SchedulingRequests: { UserId: userId },
      ProviderEventId: { in: providerEventIds },
    },
    select: {
      Provider: true,
      ProviderEventId: true,
      Importance: true,
    },
  });

  for (const trackedEvent of trackedEvents) {
    const provider = normalizeProviderForImportance(trackedEvent.Provider);
    if (!provider) continue;
    lookup.set(
      getEventImportanceKey(provider, trackedEvent.ProviderEventId),
      trackedEvent.Importance === 'Protected' ? 'Protected' : 'Movable'
    );
  }

  return lookup;
}

function getMovabilityLabelForEvent(
  event: UnifiedEvent,
  importanceLookup: Map<string, EventImportance>
): string {
  const importance =
    importanceLookup.get(getEventImportanceKey(event.provider, event.providerEventId)) || 'Movable';
  return importance === 'Protected' ? ' [Not movable]' : ' [Movable]';
}

async function isEventNotMovable(userId: string, event: UnifiedEvent): Promise<boolean> {
  const importanceLookup = await getImportanceLookupForEvents(userId, [event]);
  const importance =
    importanceLookup.get(getEventImportanceKey(event.provider, event.providerEventId)) || 'Movable';
  return importance === 'Protected';
}

function buildNotMovableActionMessage(
  action: 'reschedule' | 'cancel',
  optionsCount?: number
): string {
  const actionVerb = action === 'reschedule' ? 'reschedule' : 'cancel';
  const baseMessage =
    `I can't ${actionVerb} this meeting because it is marked as **not movable**.`;

  if (typeof optionsCount === 'number' && optionsCount > 1) {
    return (
      `${baseMessage}\n\n` +
      `Please choose another meeting by replying with a number between 1 and ${optionsCount}.`
    );
  }

  return (
    `${baseMessage}\n\n` +
    `You can choose another meeting, or mark this one as movable first.`
  );
}

export interface SchedulingContext {
  requestId: string;
  userId: string;
  conversationState: 'initial' | 'clarifying' | 'proposing' | 'confirming' | 'completed';
  parsedRequest?: any;
  proposedSlots?: any[];
  selectedSlot?: number;
  platform?: 'slack' | 'teams' | 'web';
  channelId?: string;
}

export interface AgentResponse {
  message: string;
  requiresUserAction: boolean;
  context: SchedulingContext;
  slots?: Array<{
    start: Date;
    end: Date;
    display: string;
  }>;
}

/**
 * Process a scheduling request through the full workflow
 */
export async function processSchedulingRequest(
  message: string,
  userId: string,
  context?: Partial<SchedulingContext>
): Promise<AgentResponse> {
  const requestId = context?.requestId || uuid();

  try {
    logger.info('Scheduler agent processing request', {
      requestId,
      userId,
      state: context?.conversationState || 'initial',
    });

    // Get user details
    const user = await prisma.users.findUnique({
      where: { UserId: userId },
      include: {
        CalendarAccounts: {
          where: { IsActive: true },
        },
      },
    });

    if (!user) {
      return {
        message: "I couldn't find your account. Please ensure you're registered.",
        requiresUserAction: true,
        context: {
          requestId,
          userId,
          conversationState: 'initial',
        },
      };
    }

    // Check if user has calendars connected
    if (!user.CalendarAccounts || user.CalendarAccounts.length === 0) {
      return {
        message:
          "You haven't connected your calendar yet. Please visit the settings page to connect your Google Calendar so I can check your availability.",
        requiresUserAction: true,
        context: {
          requestId,
          userId,
          conversationState: 'initial',
        },
      };
    }

    const pendingImportance = getImportanceSelectionState(userId);
    if (pendingImportance) {
      const choice = parseImportanceChoice(message);
      if (choice === null) {
        return {
          message: 'Please reply with **yes** (important) or **no** (movable).',
          requiresUserAction: true,
          context: {
            requestId,
            userId,
            conversationState: 'clarifying',
          },
        };
      }

      clearImportanceSelectionState(userId);
      return await createSchedulingProposal(
        user,
        userId,
        requestId,
        pendingImportance.message,
        pendingImportance.parsedRequest,
        context,
        choice
      );
    }

    const movabilityIntent = detectMovabilityUpdateIntent(message);
    if (movabilityIntent) {
      return await updateRequestImportanceFromChat(
        userId,
        message,
        movabilityIntent === 'important'
      );
    }

    // Parse the request using AI
    const parsed = await parseSchedulingRequest(message, userId);

    // Handle check_availability intent - just show user's calendar
    if (parsed.intent === 'check_availability') {
      return await handleCheckAvailability(user, parsed, requestId, userId);
    }

    // Handle cancel intent
    if (parsed.intent === 'cancel') {
      return await handleCancel(user, message, requestId, userId);
    }

    // Handle reschedule intent
    if (parsed.intent === 'reschedule') {
      return await handleReschedule(user, parsed, message, requestId, userId);
    }

    // Handle general conversation / non-scheduling messages
    if (parsed.intent === 'general_chat' || parsed.intent === 'unclear') {
      return await handleGeneralChat(message, requestId, userId);
    }

    // Check if we need more information (only for scheduling intents)
    // Only block on truly critical missing fields — "participants" is required.
    // "time" and "date" are not critical since the system can find available slots
    // in a default date range (today/this week).
    const criticalMissing = (parsed.missingFields || []).filter(
      (f) => f === 'participants'
    );

    if (criticalMissing.length > 0) {
      const clarification = await generateClarificationQuestion(
        criticalMissing,
        message
      );

      // Save partial request
      await prisma.schedulingRequests.create({
        data: {
          UserId: userId,
          RequestType: 'Internal',
          Status: 'NeedInfo',
          OriginalText: message,
          Title: parsed.title || 'Meeting',
          DurationMinutes: parsed.duration || 30,
        },
      });

      return {
        message: clarification,
        requiresUserAction: true,
        context: {
          requestId,
          userId,
          conversationState: 'clarifying',
          parsedRequest: parsed,
        },
      };
    }

    const explicitImportance = detectImportancePreference(message);
    if (explicitImportance === undefined) {
      importanceSelectionStates.set(userId, {
        message,
        parsedRequest: parsed,
        context,
      });

      return {
        message: 'Do you want to mark this meeting as important? Reply **yes** or **no**.',
        requiresUserAction: true,
        context: {
          requestId,
          userId,
          conversationState: 'clarifying',
          parsedRequest: parsed,
        },
      };
    }

    return await createSchedulingProposal(
      user,
      userId,
      requestId,
      message,
      parsed,
      context,
      explicitImportance
    );
  } catch (error) {
    logger.error('Scheduler agent error', {
      requestId,
      error: (error as Error).message,
      stack: (error as Error).stack,
      name: (error as Error).name,
    });

    return {
      message:
        `I encountered an error: ${(error as Error).message}. Please try again or rephrase your message.`,
      requiresUserAction: true,
      context: {
        requestId,
        userId,
        conversationState: 'initial',
      },
    };
  }
}

async function createSchedulingProposal(
  user: any,
  userId: string,
  requestId: string,
  message: string,
  parsed: ParsedMeetingRequest,
  context: Partial<SchedulingContext> | undefined,
  isImportant: boolean
): Promise<AgentResponse> {
  // Calculate date range from reference
  const dateRange = calculateDateRange(parsed.dateReference);

  // Provider choice: determine where to create the event
  const accounts = await getUserCalendarAccounts(userId);
  const hasGoogle = accounts.some((a) => a.provider === 'google');
  const hasMicrosoft = accounts.some((a) => a.provider === 'microsoft');
  const hasBothProviders = hasGoogle && hasMicrosoft;

  // Determine provider from: 1) user hint in message, 2) user default, 3) ask
  let chosenProvider: CalendarProvider | undefined = parsed.providerHint;
  if (!chosenProvider && (user as any).DefaultCalendarProvider) {
    chosenProvider = (user as any).DefaultCalendarProvider as CalendarProvider;
  }
  if (!chosenProvider && hasBothProviders) {
    // Need to ask the user. Save request so we can continue after provider choice.
    const schedulingRequest = await prisma.schedulingRequests.create({
      data: {
        UserId: userId,
        RequestType: parsed.participants.length > 0 ? 'External' : 'Internal',
        Status: 'NeedInfo',
        OriginalText: message,
        Title: parsed.title || 'Meeting',
        DurationMinutes: parsed.duration || 30,
        TimeWindowStartUtc: dateRange.start,
        TimeWindowEndUtc: dateRange.end,
      },
    });

    for (const email of parsed.participants || []) {
      await prisma.participants.create({
        data: {
          RequestId: schedulingRequest.RequestId,
          Email: email,
          Role: 'external',
          AttendanceStatus: 'Unknown',
        },
      });
    }

    providerSelectionStates.set(userId, {
      pendingAction: 'create',
      parsedRequest: { ...parsed, important: isImportant },
      dateRange,
      requestId: schedulingRequest.RequestId,
    });

    return {
      message:
        'Which calendar should I create this meeting on?\n\n' +
        '1) Google Calendar\n' +
        '2) Outlook Calendar\n\n' +
        'Reply **1** or **2**.',
      requiresUserAction: true,
      context: {
        requestId: schedulingRequest.RequestId,
        userId,
        conversationState: 'clarifying',
        parsedRequest: parsed,
      },
    };
  }

  // If only one provider connected, use it
  if (!chosenProvider) {
    chosenProvider = hasGoogle ? 'google' : 'microsoft';
  }

  // Find available slots (checks both calendars)
  const availableSlots = await findAvailableSlots({
    userId,
    participantEmails: parsed.participants || [],
    durationMinutes: parsed.duration || 30,
    startDate: dateRange.start,
    endDate: dateRange.end,
    timezone: user.TimeZone || 'UTC',
    maxSlots: 3,
  });

  if (availableSlots.length === 0) {
    return {
      message:
        "I couldn't find any available time slots that match your requirements. Would you like to try a different time range or duration?",
      requiresUserAction: true,
      context: {
        requestId,
        userId,
        conversationState: 'initial',
      },
    };
  }

  const schedulingRequest = await prisma.schedulingRequests.create({
    data: {
      UserId: userId,
      RequestType: parsed.participants.length > 0 ? 'External' : 'Internal',
      Status: 'Proposed',
      OriginalText: message,
      Title: parsed.title || 'Meeting',
      DurationMinutes: parsed.duration || 30,
      TimeWindowStartUtc: dateRange.start,
      TimeWindowEndUtc: dateRange.end,
    },
  });

  for (const email of parsed.participants || []) {
    await prisma.participants.create({
      data: {
        RequestId: schedulingRequest.RequestId,
        Email: email,
        Role: 'external',
        AttendanceStatus: 'Unknown',
      },
    });
  }

  for (let i = 0; i < availableSlots.length; i++) {
    await prisma.proposedSlots.create({
      data: {
        RequestId: schedulingRequest.RequestId,
        StartTimeUtc: availableSlots[i].start,
        EndTimeUtc: availableSlots[i].end,
        RankScore: Math.round(availableSlots[i].confidence * 100),
        Important: isImportant,
      },
    });
  }

  // Store chosen provider so confirmSlotSelection can look it up
  setRequestProvider(schedulingRequest.RequestId, chosenProvider);

  const displaySlots = availableSlots.map((slot, idx) => ({
    start: slot.start,
    end: slot.end,
    display: formatSlotDisplay(slot, idx + 1, user.TimeZone || 'UTC'),
  }));

  const slotText = displaySlots.map((s) => s.display).join('\n');
  const providerName = providerCalendarName(chosenProvider);
  const importanceLine = isImportant
    ? '\n\nThis meeting is marked as **important** (not movable).'
    : '\n\nThis meeting is marked as **movable**.';

  const responseMessage =
    `Great! I found ${availableSlots.length} available time slots for your meeting (will be added to **${providerName}**):\n\n` +
    slotText +
    importanceLine +
    `\n\n**To book a slot, reply with the number (1, 2, or 3).**`;

  return {
    message: responseMessage,
    requiresUserAction: true,
    slots: displaySlots,
    context: {
      requestId: schedulingRequest.RequestId,
      userId,
      conversationState: 'proposing',
      parsedRequest: { ...parsed, chosenProvider, important: isImportant },
      proposedSlots: availableSlots,
      platform: context?.platform,
      channelId: context?.channelId,
    },
  };
}

/**
 * Confirm and book a selected time slot
 * If there are external participants, sends a proposal email instead of booking immediately
 */
export async function confirmSlotSelection(
  userId: string,
  requestId: string,
  slotIndex: number
): Promise<AgentResponse> {
  try {
    logger.info('Confirming slot selection', {
      userId,
      requestId,
      slotIndex,
    });

    // Get scheduling request
    const request = await prisma.schedulingRequests.findUnique({
      where: { RequestId: requestId },
      include: {
        ProposedSlots: {
          orderBy: { RankScore: 'desc' },
        },
        Participants: true,
        Events: true, // Needed for reschedule detection
      },
    });

    if (!request || !request.ProposedSlots || request.ProposedSlots.length === 0) {
      return {
        message: "I couldn't find that scheduling request. Please start a new one.",
        requiresUserAction: true,
        context: {
          requestId,
          userId,
          conversationState: 'initial',
        },
      };
    }

    // Get user with ALL active calendar accounts
    const user = await prisma.users.findUnique({
      where: { UserId: userId },
      include: {
        CalendarAccounts: {
          where: { IsActive: true },
        },
      },
    });

    if (!user) {
      throw new Error('User not found');
    }

    // Determine which provider to use for this request
    const chosenProvider: CalendarProvider =
      getRequestProvider(requestId) ||
      ((user as any).DefaultCalendarProvider as CalendarProvider) ||
      (user.CalendarAccounts.some((a: any) => a.Provider === 'google') ? 'google' : 'microsoft');

    const calendarAccount = user.CalendarAccounts.find(
      (a: any) => a.Provider === chosenProvider
    );
    if (!calendarAccount) {
      return {
        message: `No ${providerCalendarName(chosenProvider)} account is connected. Please connect it at ${process.env.NEXT_PUBLIC_APP_URL || ''}/connect`,
        requiresUserAction: true,
        context: { requestId, userId, conversationState: 'initial' },
      };
    }

    // Get selected slot
    const selectedSlot = request.ProposedSlots[slotIndex];
    if (!selectedSlot) {
      return {
        message: `Invalid slot number. Please choose between 1 and ${request.ProposedSlots.length}.`,
        requiresUserAction: true,
        context: {
          requestId,
          userId,
          conversationState: 'proposing',
        },
      };
    }

    // Mark slot as selected (user's preferred slot)
    await prisma.proposedSlots.update({
      where: { SlotId: selectedSlot.SlotId },
      data: { IsSelected: true },
    });

    // Check if there are external participants
    const externalParticipants = request.Participants.filter(
      (p: any) => p.Email && p.Role === 'external'
    );

    if (externalParticipants.length > 0) {
      // --- EXTERNAL FLOW: Send proposal email with ALL slots ---
      return await sendProposalToExternal(request, user, externalParticipants, requestId, userId);
    } else {
      // --- INTERNAL FLOW: Book directly ---
      return await bookMeetingDirectly(request, user, selectedSlot, requestId, userId, chosenProvider, calendarAccount);
    }
  } catch (error) {
    logger.error('Failed to confirm slot', {
      error: (error as Error).message,
      requestId,
    });

    return {
      message:
        'I encountered an error booking the meeting. Please try again or contact support.',
      requiresUserAction: true,
      context: {
        requestId,
        userId,
        conversationState: 'proposing',
      },
    };
  }
}

/**
 * Send proposal email to external participants with all proposed time slots
 */
async function sendProposalToExternal(
  request: any,
  user: any,
  externalParticipants: any[],
  requestId: string,
  userId: string
): Promise<AgentResponse> {
  // Build the list of all proposed slots for the email
  const slotsForEmail = request.ProposedSlots.map((slot: any) => ({
    start: slot.StartTimeUtc,
    end: slot.EndTimeUtc,
    confidence: slot.RankScore / 100,
  }));

  const participantEmails = externalParticipants.map((p: any) => p.Email);
  const organizerName = user.DisplayName || user.Email;
  const timezone = user.TimeZone || 'UTC';

  // Send proposal email to each external participant
  for (const participant of externalParticipants) {
    try {
      // Compose email with AI
      const composed = await composeSchedulingEmail({
        recipientEmail: participant.Email,
        recipientName: participant.Name || participant.Email,
        organizerName,
        meetingTitle: request.Title || 'Meeting',
        proposedSlots: slotsForEmail,
        timezone,
        additionalContext: 'Please reply to this email with your preferred option number (e.g. "1", "2", or "3").',
      });

      // Build plain-text slot list for the email body
      const slotLines = request.ProposedSlots.map((slot: any, idx: number) => {
        const dateStr = slot.StartTimeUtc.toLocaleDateString('en-US', {
          weekday: 'long',
          month: 'long',
          day: 'numeric',
          year: 'numeric',
        });
        const timeStr = slot.StartTimeUtc.toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
        });
        const endTimeStr = slot.EndTimeUtc.toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
        });
        return `  Option ${idx + 1}:  ${dateStr}  ${timeStr} - ${endTimeStr} (${timezone})`;
      }).join('\n');

      const textBody = `Hi ${participant.Name || 'there'},\n\n` +
        `${organizerName} would like to schedule a meeting with you: ${request.Title || 'Meeting'}\n\n` +
        `Here are the available time slots:\n\n` +
        `${slotLines}\n\n` +
        `Please reply to this email with the option number you prefer.\n` +
        `For example, reply with "1", "Option 2", or "Select 3".\n\n` +
        `Best regards,\n${organizerName}`;

      const htmlBody = `
        <html>
          <body style="font-family: Arial, sans-serif; color: #333; max-width: 600px; margin: 0 auto;">
            <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 24px; border-radius: 12px 12px 0 0;">
              <h2 style="color: white; margin: 0;">📅 Meeting Proposal</h2>
              <p style="color: rgba(255,255,255,0.9); margin: 8px 0 0 0;">${request.Title || 'Meeting'}</p>
            </div>
            <div style="padding: 24px; border: 1px solid #e5e7eb; border-top: none; border-radius: 0 0 12px 12px;">
              <p>Hi ${participant.Name || 'there'},</p>
              <p><strong>${organizerName}</strong> would like to schedule a meeting with you.</p>
              <p>Here are the available time slots:</p>
              <div style="background: #f9fafb; padding: 16px; border-radius: 8px; margin: 16px 0; font-family: monospace; line-height: 2;">
${request.ProposedSlots.map((slot: any, idx: number) => {
  const dateStr = slot.StartTimeUtc.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  const timeStr = slot.StartTimeUtc.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  const endTimeStr = slot.EndTimeUtc.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  return `                <p style="margin: 8px 0;"><strong>Option ${idx + 1}:</strong> ${dateStr} &mdash; ${timeStr} - ${endTimeStr} (${timezone})</p>`;
}).join('\n')}
              </div>
              <p style="background: #eff6ff; padding: 12px; border-radius: 8px; border-left: 4px solid #3b82f6;">
                <strong>How to respond:</strong> Simply reply to this email with the option number you prefer.<br/>
                For example: <em>"1"</em>, <em>"Option 2"</em>, or <em>"Select 3"</em>
              </p>
              <p>Best regards,<br/>${organizerName}</p>
            </div>
          </body>
        </html>
      `;

      // Send the email
      const emailResult = await sendEmail({
        to: participant.Email,
        subject: composed.subject || `Meeting Proposal: ${request.Title || 'Meeting'}`,
        htmlBody,
        textBody,
      });

      // Create email thread record
      await prisma.emailThreads.create({
        data: {
          RequestId: request.RequestId,
          ExternalEmail: participant.Email,
          Provider: 'smtp',
          LastMessageId: emailResult.messageId,
          Status: 'Sent',
        },
      });

      logger.info('Proposal email sent to external participant', {
        requestId: request.RequestId,
        recipientEmail: participant.Email,
        messageId: emailResult.messageId,
      });
    } catch (error) {
      logger.error('Failed to send proposal email', {
        error: (error as Error).message,
        recipientEmail: participant.Email,
        requestId: request.RequestId,
      });
    }
  }

  // Update request status to AwaitingExternalReply
  await prisma.schedulingRequests.update({
    where: { RequestId: request.RequestId },
    data: { Status: 'AwaitingExternalReply' },
  });

  const participantsList = participantEmails.join(', ');
  const slotsDisplay = request.ProposedSlots.map((slot: any, idx: number) => {
    const dateStr = slot.StartTimeUtc.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    });
    const timeStr = slot.StartTimeUtc.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });
    return `${idx + 1}. ${dateStr} at ${timeStr}`;
  }).join('\n');

  const responseMessage =
    `📧 **Proposal Email Sent!**\n\n` +
    `I've emailed the following proposed times to **${participantsList}**:\n\n` +
    `${slotsDisplay}\n\n` +
    `⏳ Waiting for their response. I'll notify you once they pick a time!\n\n` +
    `You can track this request in the **Scheduling Requests** page.`;

  // Save the proposal email sent message to conversation history
  await prisma.conversationMessages.create({
    data: {
      RequestId: request.RequestId,
      SenderRole: 'bot',
      MessageText: responseMessage,
    },
  });

  return {
    message: responseMessage,
    requiresUserAction: false,
    context: {
      requestId,
      userId,
      conversationState: 'completed',
    },
  };
}

/**
 * Book a meeting directly (no external participants)
 * Also handles reschedule — if there's an existing event, update it instead of creating new
 * Supports both Google and Microsoft providers via unified abstraction.
 */
async function bookMeetingDirectly(
  request: any,
  user: any,
  selectedSlot: any,
  requestId: string,
  userId: string,
  chosenProvider?: CalendarProvider,
  calendarAccount?: any
): Promise<AgentResponse> {
  // Check if this is a reschedule (existing event)
  const existingEvent = request.Events?.[0];
  const isReschedule = !!existingEvent;

  // Determine provider and account
  const provider: CalendarProvider = chosenProvider ||
    getRequestProvider(requestId) ||
    ((user as any).DefaultCalendarProvider as CalendarProvider) ||
    (calendarAccount?.Provider) ||
    'google';

  const account = calendarAccount || user.CalendarAccounts?.find((a: any) => a.Provider === provider);

  let calendarEventId: string | null = null;

  if (account) {
    const accountInfo: CalendarAccountInfo = {
      calendarAccountId: account.CalendarAccountId,
      provider: account.Provider as CalendarProvider,
      accountEmail: account.AccountEmail || '',
    };

    try {
      if (isReschedule && existingEvent.ProviderEventId) {
        // Reschedule — update existing event
        calendarEventId = await updateEvent(accountInfo, existingEvent.ProviderEventId, {
          summary: request.Title || 'Meeting',
          startTime: selectedSlot.StartTimeUtc,
          endTime: selectedSlot.EndTimeUtc,
          attendees: request.Participants.map((p: any) => p.Email).filter(Boolean),
        });

        // Update event in database
        await prisma.events.update({
          where: { EventId: existingEvent.EventId },
          data: {
            StartTimeUtc: selectedSlot.StartTimeUtc,
            EndTimeUtc: selectedSlot.EndTimeUtc,
          },
        });

        logger.info('Calendar event rescheduled', {
          provider,
          eventId: existingEvent.ProviderEventId,
          requestId: request.RequestId,
        });
      } else {
        // New booking — create event
        calendarEventId = await createEvent(accountInfo, {
          summary: request.Title || 'Meeting',
          description: request.OriginalText || '',
          startTime: selectedSlot.StartTimeUtc,
          endTime: selectedSlot.EndTimeUtc,
          attendees: request.Participants.map((p: any) => p.Email).filter(Boolean),
        });

        // Save event to database
        await prisma.events.create({
          data: {
            RequestId: request.RequestId,
            Provider: provider,
            ProviderEventId: calendarEventId,
            ProviderCalendarId: account.CalendarAccountId,
            Title: request.Title || 'Meeting',
            StartTimeUtc: selectedSlot.StartTimeUtc,
            EndTimeUtc: selectedSlot.EndTimeUtc,
            Importance: 'Protected',
          },
        });
      }
    } catch (error) {
      logger.error('Failed to create/update calendar event', {
        error: (error as Error).message,
        requestId: request.RequestId,
        provider,
        isReschedule,
      });
    }
  }

  // Clean up request provider map
  clearRequestProvider(request.RequestId);

  // Update request status
  await prisma.schedulingRequests.update({
    where: { RequestId: request.RequestId },
    data: { Status: 'Booked' },
  });

  // Format confirmation message
  const dateStr = selectedSlot.StartTimeUtc.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
  const timeStr = selectedSlot.StartTimeUtc.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  });

  const participantsList =
    request.Participants.map((p: any) => p.Name || p.Email).join(', ') || 'None';

  const calLabel = providerCalendarName(provider);
  const confirmationMessage = isReschedule
    ? `🔄 **Meeting Rescheduled!**\n\n` +
      `📅 **${request.Title || 'Meeting'}**\n` +
      `🕐 New time: ${dateStr} at ${timeStr}\n` +
      `👥 Attendees: ${participantsList}\n\n` +
      `${calendarEventId ? `✅ Updated in your ${calLabel}!` : '⚠️ Please update your calendar manually'}`
    : `🎉 **Meeting Booked Successfully!**\n\n` +
      `📅 **${request.Title || 'Meeting'}**\n` +
      `🕐 ${dateStr} at ${timeStr}\n` +
      `👥 Attendees: ${participantsList}\n\n` +
      `${calendarEventId ? `✅ Added to your ${calLabel}!` : '⚠️ Please add to your calendar manually'}`;

  return {
    message: confirmationMessage,
    requiresUserAction: false,
    context: {
      requestId: request.RequestId,
      userId,
      conversationState: 'completed',
    },
  };
}

/**
 * Handle cancel intent — search ALL connected calendars, let user pick, confirm, then cancel.
 *
 * Flow:
 * 1. Parse cancel clues (participant email, date, title keyword)
 * 2. Search all connected calendars for matching events
 * 3. If 0 → "not found"
 * 4. If 1 → ask for confirmation
 * 5. If many → let user pick, then confirm
 * 6. On confirmation → delete from the correct calendar + notify
 */
async function handleCancel(
  user: any,
  message: string,
  requestId: string,
  userId: string
): Promise<AgentResponse> {
  try {
    // ── Step 1: Parse cancel clues ──
    const details = parseCancelDetails(message);

    logger.info('Cancel details parsed', {
      userId,
      emails: details.targetParticipantEmails,
      targetDate: details.targetDateReference,
      titleKw: details.targetTitleKeyword,
    });

    const hasClues = details.targetParticipantEmails.length > 0 ||
      details.targetDateReference ||
      details.targetTitleKeyword;

    // ── Step 2: Search ALL connected calendars ──
    const accounts = await getUserCalendarAccounts(userId);
    if (accounts.length === 0) {
      return {
        message: "You don't have any calendar connected. Please connect your calendar first at " +
          (process.env.NEXT_PUBLIC_APP_URL || '') + '/connect',
        requiresUserAction: true,
        context: { requestId, userId, conversationState: 'initial' },
      };
    }

    const searchStart = new Date();
    searchStart.setHours(0, 0, 0, 0);
    const searchEnd = new Date();
    searchEnd.setDate(searchEnd.getDate() + 60);
    searchEnd.setHours(23, 59, 59, 999);

    const matchingEvents = await searchAllEvents(
      userId,
      searchStart,
      searchEnd,
      hasClues
        ? {
            attendeeEmails: details.targetParticipantEmails.length > 0
              ? details.targetParticipantEmails
              : undefined,
            titleKeyword: details.targetTitleKeyword || undefined,
          }
        : undefined
    );

    // ── Step 3: No results ──
    if (matchingEvents.length === 0) {
      return {
        message: "I couldn't find any matching upcoming meetings on your calendar. " +
          'Can you be more specific? Try mentioning a person\'s email, a date, or a meeting name.',
        requiresUserAction: true,
        context: { requestId, userId, conversationState: 'initial' },
      };
    }

    // ── Step 4: Single match → ask for confirmation ──
    if (matchingEvents.length === 1) {
      const ev = matchingEvents[0];
      const notMovable = await isEventNotMovable(userId, ev);
      if (notMovable) {
        return {
          message: buildNotMovableActionMessage('cancel'),
          requiresUserAction: true,
          context: { requestId, userId, conversationState: 'initial' },
        };
      }
      const evAccount = accounts.find((a: CalendarAccountInfo) => a.provider === ev.provider) || accounts[0];
      cancelStates.set(userId, {
        step: 'awaiting_confirmation',
        candidateEvents: matchingEvents,
        selectedEvent: ev,
        calendarAccount: evAccount,
        parsedDetails: details,
      });

      return {
        message: buildCancelConfirmationMessage(ev),
        requiresUserAction: true,
        context: { requestId, userId, conversationState: 'confirming' },
      };
    }

    // ── Step 5: Multiple matches → let user pick ──
    const eventsToShow = matchingEvents.slice(0, 5);

    // Default to first account; actual account will be resolved when user picks an event
    cancelStates.set(userId, {
      step: 'awaiting_event_selection',
      candidateEvents: eventsToShow,
      calendarAccount: accounts[0],
      parsedDetails: details,
    });

    const importanceLookup = await getImportanceLookupForEvents(userId, eventsToShow);

    const listText = eventsToShow.map((ev, idx) => {
      const dateStr = ev.start.toLocaleDateString('en-US', {
        weekday: 'short', month: 'short', day: 'numeric',
      });
      const timeStr = ev.start.toLocaleTimeString('en-US', {
        hour: '2-digit', minute: '2-digit',
      });
      const attendeeStr = ev.attendees.length > 0
        ? ` – with ${ev.attendees.slice(0, 2).join(', ')}${ev.attendees.length > 2 ? '...' : ''}`
        : '';
      const pLabel = accounts.length > 1 ? ` ${providerLabel(ev.provider)}` : '';
      const movabilityLabel = getMovabilityLabelForEvent(ev, importanceLookup);
      return `${idx + 1}. ${dateStr}, ${timeStr} – ${ev.title}${attendeeStr}${pLabel}${movabilityLabel}`;
    }).join('\n');

    return {
      message:
        `I found multiple upcoming meetings. Which one do you want to cancel?\n\n` +
        `${listText}\n\n` +
        `Reply with 1${eventsToShow.length > 1 ? `, 2${eventsToShow.length > 2 ? `, … or ${eventsToShow.length}` : ''}` : ''}.`,
      requiresUserAction: true,
      context: { requestId, userId, conversationState: 'clarifying' },
    };
  } catch (error) {
    logger.error('Failed to start cancel flow', {
      error: (error as Error).message,
      userId,
    });
    clearCancelState(userId);
    return {
      message: 'I encountered an error while looking for your meeting. Please try again.',
      requiresUserAction: true,
      context: { requestId, userId, conversationState: 'initial' },
    };
  }
}

/**
 * Build the confirmation prompt shown before actually cancelling a meeting.
 */
function buildCancelConfirmationMessage(ev: UnifiedEvent): string {
  const dateStr = ev.start.toLocaleDateString('en-US', {
    weekday: 'long', month: 'long', day: 'numeric', year: 'numeric',
  });
  const timeStr = ev.start.toLocaleTimeString('en-US', {
    hour: '2-digit', minute: '2-digit',
  });
  const attendeeList = ev.attendees.length > 0 ? ev.attendees.join(', ') : 'No other attendees';
  const pLabel = providerLabel(ev.provider);

  return (
    `Are you sure you want to cancel this meeting?\n\n` +
    `📅 **${ev.title}** [${pLabel}]\n` +
    `🕐 ${dateStr} at ${timeStr}\n` +
    `👥 ${attendeeList}\n\n` +
    `Reply **yes** to confirm or **no** to keep it.`
  );
}

/**
 * Execute the actual calendar deletion for a confirmed cancel.
 * Works with both Google and Microsoft calendars via unified abstraction.
 */
async function executeCancelEvent(
  calendarAccount: CalendarAccountInfo,
  selectedEvent: UnifiedEvent,
  userId: string
): Promise<AgentResponse> {
  const requestId = uuid();

  if (await isEventNotMovable(userId, selectedEvent)) {
    clearCancelState(userId);
    return {
      message: buildNotMovableActionMessage('cancel'),
      requiresUserAction: true,
      context: { requestId, userId, conversationState: 'initial' },
    };
  }

  try {
    await deleteEvent(calendarAccount, selectedEvent.providerEventId);
  } catch (calError) {
    const errMsg = (calError as Error).message;
    if (errMsg.includes('Not Found') || errMsg.includes('notFound') || errMsg.includes('404')) {
      clearCancelState(userId);
      return {
        message: 'This meeting no longer exists on your calendar. It may have already been deleted.',
        requiresUserAction: false,
        context: { requestId, userId, conversationState: 'completed' },
      };
    }
    clearCancelState(userId);
    return {
      message: 'Something went wrong while deleting the event from your calendar. Please try again.',
      requiresUserAction: true,
      context: { requestId, userId, conversationState: 'initial' },
    };
  }

  clearCancelState(userId);

  const dateStr = selectedEvent.start.toLocaleDateString('en-US', {
    weekday: 'long', month: 'long', day: 'numeric', year: 'numeric',
  });
  const timeStr = selectedEvent.start.toLocaleTimeString('en-US', {
    hour: '2-digit', minute: '2-digit',
  });
  const attendeeList = selectedEvent.attendees.length > 0
    ? selectedEvent.attendees.join(', ')
    : 'No other attendees';
  const calLabel = providerCalendarName(calendarAccount.provider);

  return {
    message:
      `🗑️ **Meeting Cancelled**\n\n` +
      `The following meeting has been cancelled:\n\n` +
      `📅 **${selectedEvent.title}**\n` +
      `🕐 ${dateStr} at ${timeStr}\n` +
      `👥 ${attendeeList}\n\n` +
      `✅ Removed from your ${calLabel}.\n` +
      `📧 All attendees have been notified.`,
    requiresUserAction: false,
    context: { requestId, userId, conversationState: 'completed' },
  };
}

/**
 * Handle a follow-up message when the user is in an active cancel conversation.
 * Called from the Slack events handler before falling through to normal processing.
 */
export async function handleCancelFollowUp(
  userId: string,
  message: string
): Promise<AgentResponse | null> {
  const state = cancelStates.get(userId);
  if (!state) return null;

  const requestId = uuid();

  try {
    // ── Event selection step ──
    if (state.step === 'awaiting_event_selection') {
      const choice = parseInt(message.trim());
      if (isNaN(choice) || choice < 1 || choice > state.candidateEvents.length) {
        return {
          message: `Please reply with a number between 1 and ${state.candidateEvents.length}.`,
          requiresUserAction: true,
          context: { requestId, userId, conversationState: 'clarifying' },
        };
      }

      const selectedEvent = state.candidateEvents[choice - 1];
      if (await isEventNotMovable(userId, selectedEvent)) {
        return {
          message: buildNotMovableActionMessage('cancel', state.candidateEvents.length),
          requiresUserAction: true,
          context: { requestId, userId, conversationState: 'clarifying' },
        };
      }
      state.selectedEvent = selectedEvent;
      state.step = 'awaiting_confirmation';

      return {
        message: buildCancelConfirmationMessage(selectedEvent),
        requiresUserAction: true,
        context: { requestId, userId, conversationState: 'confirming' },
      };
    }

    // ── Confirmation step ──
    if (state.step === 'awaiting_confirmation') {
      const lower = message.toLowerCase().trim();

      if (lower === 'yes' || lower === 'y' || lower === 'confirm' || lower === 'ok' || lower === 'sure') {
        if (await isEventNotMovable(userId, state.selectedEvent!)) {
          if (state.candidateEvents.length > 1) {
            state.selectedEvent = undefined;
            state.step = 'awaiting_event_selection';
            return {
              message: buildNotMovableActionMessage('cancel', state.candidateEvents.length),
              requiresUserAction: true,
              context: { requestId, userId, conversationState: 'clarifying' },
            };
          }

          clearCancelState(userId);
          return {
            message: buildNotMovableActionMessage('cancel'),
            requiresUserAction: true,
            context: { requestId, userId, conversationState: 'initial' },
          };
        }

        // Resolve the correct calendar account for the selected event
        const evAccount: CalendarAccountInfo = state.selectedEvent
          ? { ...state.calendarAccount, provider: state.selectedEvent.provider }
          : state.calendarAccount;
        return await executeCancelEvent(
          evAccount,
          state.selectedEvent!,
          userId
        );
      }

      if (lower === 'no' || lower === 'n' || lower === 'nope' || lower === 'cancel' || lower === 'nevermind' || lower === 'never mind') {
        clearCancelState(userId);
        return {
          message: 'Okay, the meeting has **not** been cancelled. Let me know if you need anything else!',
          requiresUserAction: false,
          context: { requestId, userId, conversationState: 'completed' },
        };
      }

      // Unrecognized reply
      return {
        message: 'Please reply **yes** to confirm the cancellation or **no** to keep the meeting.',
        requiresUserAction: true,
        context: { requestId, userId, conversationState: 'confirming' },
      };
    }

    clearCancelState(userId);
    return null;
  } catch (error) {
    logger.error('Error in cancel follow-up', {
      error: (error as Error).message,
      userId,
      step: state.step,
    });
    clearCancelState(userId);
    return {
      message: 'Something went wrong during the cancel process. Please try again.',
      requiresUserAction: true,
      context: { requestId, userId, conversationState: 'initial' },
    };
  }
}

/**
 * Handle reschedule intent — Full 12-step deterministic reschedule flow.
 * Searches ALL connected calendars (Google + Microsoft).
 *
 * 1. Intent already detected (by NLP parser)
 * 2. Parse target meeting clues + new time preference
 * 3. Search all connected calendars for matching events
 * 4. Disambiguate if multiple events found
 * 5. Select target event
 * 6. Determine target date range for new time
 * 7. Find 3 free slots
 * 8. Present slots to user
 * 9-10. (Slot selection + calendar update handled by handleRescheduleSlotSelection)
 */
async function handleReschedule(
  user: any,
  parsed: any,
  message: string,
  requestId: string,
  userId: string
): Promise<AgentResponse> {
  try {
    // ── Step 2: Parse reschedule details ──
    const details = parseRescheduleDetails(message);

    logger.info('Reschedule details parsed', {
      userId,
      emails: details.targetParticipantEmails,
      targetDate: details.targetDateReference,
      titleKw: details.targetTitleKeyword,
      newDate: details.newDateReference,
      newTime: details.newTimePreference,
    });

    // Need at least one clue to find the meeting
    const hasClues = details.targetParticipantEmails.length > 0 ||
      details.targetDateReference ||
      details.targetTitleKeyword;

    // ── Step 3: Search all connected calendars ──
    const accounts = await getUserCalendarAccounts(userId);
    if (accounts.length === 0) {
      return {
        message: "You don't have any calendar connected. Please connect your calendar first at " +
          (process.env.NEXT_PUBLIC_APP_URL || '') + '/connect',
        requiresUserAction: true,
        context: { requestId, userId, conversationState: 'initial' },
      };
    }

    // Search window: next 60 days from today
    const searchStart = new Date();
    searchStart.setHours(0, 0, 0, 0);
    const searchEnd = new Date();
    searchEnd.setDate(searchEnd.getDate() + 60);
    searchEnd.setHours(23, 59, 59, 999);

    const matchingEvents = await searchAllEvents(
      userId,
      searchStart,
      searchEnd,
      hasClues
        ? {
            attendeeEmails: details.targetParticipantEmails.length > 0
              ? details.targetParticipantEmails
              : undefined,
            titleKeyword: details.targetTitleKeyword || undefined,
          }
        : undefined // no filters → return all upcoming events
    );

    // ── Step 3.1: Result handling ──
    if (matchingEvents.length === 0) {
      return {
        message: "I couldn't find any matching upcoming meetings on your calendar. " +
          'Can you be more specific? Try mentioning a person\'s email, a date, or a meeting name.',
        requiresUserAction: true,
        context: { requestId, userId, conversationState: 'initial' },
      };
    }

    if (matchingEvents.length === 1) {
      // ── Single match → auto-select and proceed to Step 5-7 ──
      const selectedEvent = matchingEvents[0];
      const notMovable = await isEventNotMovable(userId, selectedEvent);
      if (notMovable) {
        return {
          message: buildNotMovableActionMessage('reschedule'),
          requiresUserAction: true,
          context: { requestId, userId, conversationState: 'initial' },
        };
      }
      const evAccount = accounts.find((a: CalendarAccountInfo) => a.provider === selectedEvent.provider) || accounts[0];
      return await proceedWithReschedule(user, selectedEvent, details, evAccount, requestId, userId);
    }

    // ── Step 4: Multiple events → disambiguate ──
    // Show at most 5 events
    const eventsToShow = matchingEvents.slice(0, 5);

    // Save state for the next user reply
    rescheduleStates.set(userId, {
      step: 'awaiting_event_selection',
      candidateEvents: eventsToShow,
      calendarAccount: accounts[0],
      parsedDetails: details,
    });

    const importanceLookup = await getImportanceLookupForEvents(userId, eventsToShow);

    const listText = eventsToShow.map((ev, idx) => {
      const dateStr = ev.start.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      });
      const timeStr = ev.start.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
      });
      const attendeeStr = ev.attendees.length > 0
        ? ` – with ${ev.attendees.slice(0, 2).join(', ')}${ev.attendees.length > 2 ? '...' : ''}`
        : '';
      const pLabel = accounts.length > 1 ? ` ${providerLabel(ev.provider)}` : '';
      const movabilityLabel = getMovabilityLabelForEvent(ev, importanceLookup);
      return `${idx + 1}. ${dateStr}, ${timeStr} – ${ev.title}${attendeeStr}${pLabel}${movabilityLabel}`;
    }).join('\n');

    return {
      message:
        `I found multiple upcoming meetings. Which one do you want to reschedule?\n\n` +
        `${listText}\n\n` +
        `Reply with 1${eventsToShow.length > 1 ? `, 2${eventsToShow.length > 2 ? `, … or ${eventsToShow.length}` : ''}` : ''}.`,
      requiresUserAction: true,
      context: {
        requestId,
        userId,
        conversationState: 'clarifying',
      },
    };
  } catch (error) {
    logger.error('Failed to start reschedule flow', {
      error: (error as Error).message,
      userId,
    });
    clearRescheduleState(userId);
    return {
      message: 'I encountered an error while looking for your meeting. Please try again.',
      requiresUserAction: true,
      context: { requestId, userId, conversationState: 'initial' },
    };
  }
}

/**
 * Steps 5-8: After a single event is selected, determine the target date range,
 * find 3 free slots, and present them to the user.
 */
async function proceedWithReschedule(
  user: any,
  selectedEvent: UnifiedEvent,
  details: ParsedRescheduleRequest,
  calendarAccount: CalendarAccountInfo,
  requestId: string,
  userId: string
): Promise<AgentResponse> {
  // ── Step 4 (extract details) ──
  if (await isEventNotMovable(userId, selectedEvent)) {
    clearRescheduleState(userId);
    return {
      message: buildNotMovableActionMessage('reschedule'),
      requiresUserAction: true,
      context: { requestId, userId, conversationState: 'initial' },
    };
  }

  const durationMinutes = details.durationOverride > 0
    ? details.durationOverride
    : selectedEvent.durationMinutes;

  // ── Step 5: Determine target date range ──
  if (!details.newDateReference && !details.newTimePreference) {
    // Ask user for the new time
    rescheduleStates.set(userId, {
      step: 'awaiting_new_date',
      candidateEvents: [],
      selectedEvent,
      calendarAccount,
      parsedDetails: details,
    });

    const currentDateStr = selectedEvent.start.toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'short',
      day: 'numeric',
    });
    const currentTimeStr = selectedEvent.start.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });

    return {
      message:
        `I found your meeting:\n\n` +
        `📅 **${selectedEvent.title}**\n` +
        `🕐 ${currentDateStr} at ${currentTimeStr}\n` +
        `👥 ${selectedEvent.attendees.join(', ') || 'No other attendees'}\n\n` +
        `When would you like to move this meeting to? ` +
        `(e.g. "tomorrow", "next Monday", "next week")`,
      requiresUserAction: true,
      context: { requestId, userId, conversationState: 'clarifying' },
    };
  }

  const dateRange = calculateDateRange(details.newDateReference || 'this week');

  // If user specified a time preference, narrow the preferred window
  let preferredTimeStart = '09:00';
  let preferredTimeEnd = '17:00';
  if (details.newTimePreference) {
    const tp = details.newTimePreference.toLowerCase();
    if (tp === 'morning') {
      preferredTimeStart = '09:00';
      preferredTimeEnd = '12:00';
    } else if (tp === 'afternoon') {
      preferredTimeStart = '13:00';
      preferredTimeEnd = '17:00';
    } else if (tp === 'evening') {
      preferredTimeStart = '17:00';
      preferredTimeEnd = '20:00';
    } else {
      // Try to parse e.g. "3pm" into a narrow window
      const match = tp.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i);
      if (match) {
        let hour = parseInt(match[1]);
        if (match[3]?.toLowerCase() === 'pm' && hour < 12) hour += 12;
        if (match[3]?.toLowerCase() === 'am' && hour === 12) hour = 0;
        preferredTimeStart = `${String(hour).padStart(2, '0')}:00`;
        preferredTimeEnd = `${String(Math.min(hour + 2, 20)).padStart(2, '0')}:00`;
      }
    }
  }

  // ── Step 6: Find available time slots ──
  const availableSlots = await findAvailableSlots({
    userId,
    participantEmails: selectedEvent.attendees,
    durationMinutes,
    startDate: dateRange.start,
    endDate: dateRange.end,
    timezone: user.TimeZone || 'UTC',
    maxSlots: 3,
    preferredTimeStart,
    preferredTimeEnd,
  });

  if (availableSlots.length === 0) {
    // Keep selectedEvent in state so user can try a different date
    rescheduleStates.set(userId, {
      step: 'awaiting_new_date',
      candidateEvents: [],
      selectedEvent,
      calendarAccount,
      parsedDetails: details,
    });

    return {
      message:
        `I couldn't find any free time in that date range for your ${durationMinutes}-minute meeting. ` +
        `Want me to check another day? (e.g. "next Tuesday", "next week")`,
      requiresUserAction: true,
      context: { requestId, userId, conversationState: 'clarifying' },
    };
  }

  // ── Step 7: Propose slots to user ──
  const candidateSlots = availableSlots.map((s) => ({ start: s.start, end: s.end }));

  rescheduleStates.set(userId, {
    step: 'awaiting_slot_selection',
    candidateEvents: [],
    selectedEvent,
    candidateSlots,
    calendarAccount,
    parsedDetails: details,
  });

  const currentDateStr = selectedEvent.start.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
  const currentTimeStr = selectedEvent.start.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  });

  const slotLines = candidateSlots.map((slot, idx) => {
    const d = slot.start.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    });
    const t = slot.start.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });
    return `${idx + 1}. ${d}, ${t}`;
  }).join('\n');

  return {
    message:
      `🔄 **Reschedule: ${selectedEvent.title}**\n\n` +
      `Current time: ${currentDateStr} at ${currentTimeStr}\n` +
      `👥 ${selectedEvent.attendees.join(', ') || 'No other attendees'}\n\n` +
      `Here are ${candidateSlots.length} new available time slots:\n\n` +
      `${slotLines}\n\n` +
      `Reply with 1, 2, or 3 to reschedule.`,
    requiresUserAction: true,
    context: {
      requestId,
      userId,
      conversationState: 'proposing',
    },
  };
}

/**
 * Handle a follow-up message when the user is in an active reschedule conversation.
 * Called from the Slack events handler before falling through to normal processing.
 *
 * Steps 8-10: user selects slot → update Google Calendar → confirm.
 */
export async function handleRescheduleFollowUp(
  userId: string,
  message: string,
  user: any
): Promise<AgentResponse | null> {
  const state = rescheduleStates.get(userId);
  if (!state) return null;

  const requestId = uuid();

  try {
    // ── Step 4 continued: event selection ──
    if (state.step === 'awaiting_event_selection') {
      const choice = parseInt(message.trim());
      if (isNaN(choice) || choice < 1 || choice > state.candidateEvents.length) {
        return {
          message: `Please reply with a number between 1 and ${state.candidateEvents.length}.`,
          requiresUserAction: true,
          context: { requestId, userId, conversationState: 'clarifying' },
        };
      }

      const selectedEvent = state.candidateEvents[choice - 1];
      if (await isEventNotMovable(userId, selectedEvent)) {
        return {
          message: buildNotMovableActionMessage('reschedule', state.candidateEvents.length),
          requiresUserAction: true,
          context: { requestId, userId, conversationState: 'clarifying' },
        };
      }
      state.selectedEvent = selectedEvent;

      // Resolve the calendar account for the selected event's provider
      const allAccounts = await getUserCalendarAccounts(user.UserId);
      const evAccount = allAccounts.find(
        (a: CalendarAccountInfo) => a.provider === selectedEvent.provider
      ) || state.calendarAccount;

      // Now proceed to find slots (or ask for new date if not provided)
      return await proceedWithReschedule(
        user,
        selectedEvent,
        state.parsedDetails,
        evAccount,
        requestId,
        userId
      );
    }

    // ── Step 5 continued: user provides new date ──
    if (state.step === 'awaiting_new_date') {
      // The user's reply IS the new date reference
      const updatedDetails: ParsedRescheduleRequest = {
        ...state.parsedDetails,
        newDateReference: message.trim(),
      };

      // Also check for time preference
      const periodMatch = message.match(/\b(morning|afternoon|evening)\b/i);
      if (periodMatch) {
        updatedDetails.newTimePreference = periodMatch[1];
      }
      const timeMatch = message.match(/(\d{1,2}(?::\d{2})?\s*(?:am|pm))/i);
      if (timeMatch) {
        updatedDetails.newTimePreference = timeMatch[1];
      }

      return await proceedWithReschedule(
        user,
        state.selectedEvent!,
        updatedDetails,
        state.calendarAccount,
        requestId,
        userId
      );
    }

    // ── Steps 8-10: slot selection → update calendar → confirm ──
    if (state.step === 'awaiting_slot_selection') {
      // Check for "not these times" / rejection
      const lower = message.toLowerCase().trim();
      if (lower.includes('not these') || lower.includes('none') || lower.includes('other') || lower.includes('different')) {
        // Go back to Step 5
        state.step = 'awaiting_new_date';
        state.candidateSlots = undefined;
        return {
          message: 'No problem! When would you like me to look for available times instead? ' +
            '(e.g. "next Tuesday", "next week", "tomorrow afternoon")',
          requiresUserAction: true,
          context: { requestId, userId, conversationState: 'clarifying' },
        };
      }

      const choice = parseInt(message.trim());
      if (!state.candidateSlots || isNaN(choice) || choice < 1 || choice > state.candidateSlots.length) {
        return {
          message: `Please reply with a number between 1 and ${state.candidateSlots?.length || 3}.`,
          requiresUserAction: true,
          context: { requestId, userId, conversationState: 'proposing' },
        };
      }

      const chosenSlot = state.candidateSlots[choice - 1];
      const selectedEvent = state.selectedEvent!;
      if (await isEventNotMovable(userId, selectedEvent)) {
        clearRescheduleState(userId);
        return {
          message: buildNotMovableActionMessage('reschedule'),
          requiresUserAction: true,
          context: { requestId, userId, conversationState: 'initial' },
        };
      }
      const durationMs = state.parsedDetails.durationOverride > 0
        ? state.parsedDetails.durationOverride * 60 * 1000
        : selectedEvent.durationMinutes * 60 * 1000;

      const newStart = chosenSlot.start;
      const newEnd = new Date(newStart.getTime() + durationMs);

      // ── Step 9: Update calendar event via unified provider ──
      try {
        await updateEvent(state.calendarAccount, selectedEvent.providerEventId, {
          summary: selectedEvent.title,
          startTime: newStart,
          endTime: newEnd,
          attendees: selectedEvent.attendees,
        });
      } catch (calError) {
        const errMsg = (calError as Error).message;
        if (errMsg.includes('Not Found') || errMsg.includes('notFound') || errMsg.includes('404')) {
          clearRescheduleState(userId);
          return {
            message: 'This meeting no longer exists on your calendar. It may have been deleted.',
            requiresUserAction: false,
            context: { requestId, userId, conversationState: 'completed' },
          };
        }
        clearRescheduleState(userId);
        return {
          message: 'Something went wrong while updating your calendar. Please try again.',
          requiresUserAction: true,
          context: { requestId, userId, conversationState: 'initial' },
        };
      }

      // ── Step 10: Confirm to user ──
      const dateStr = newStart.toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      });
      const timeStr = newStart.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
      });
      const attendeeList = selectedEvent.attendees.length > 0
        ? selectedEvent.attendees.join(', ')
        : 'No other attendees';
      const calLabel = providerCalendarName(state.calendarAccount.provider);

      clearRescheduleState(userId);

      return {
        message:
          `🎉 **Meeting Rescheduled Successfully!**\n\n` +
          `📅 **Meeting:** ${selectedEvent.title}\n` +
          `🕐 **New time:** ${dateStr} at ${timeStr}\n` +
          `👥 **Attendees:** ${attendeeList}\n\n` +
          `✅ Your ${calLabel} has been updated.\n` +
          `📧 Updated invites have been sent to all attendees.`,
        requiresUserAction: false,
        context: { requestId, userId, conversationState: 'completed' },
      };
    }

    // Unknown state — clear and let normal flow handle it
    clearRescheduleState(userId);
    return null;
  } catch (error) {
    logger.error('Error in reschedule follow-up', {
      error: (error as Error).message,
      userId,
      step: state.step,
    });
    clearRescheduleState(userId);
    return {
      message: 'Something went wrong during the reschedule process. Please try again.',
      requiresUserAction: true,
      context: { requestId: requestId, userId, conversationState: 'initial' },
    };
  }
}

/**
 * Handle general conversation / non-scheduling messages using LLM
 */
async function handleGeneralChat(
  message: string,
  requestId: string,
  userId: string
): Promise<AgentResponse> {
  try {
    const model = getLLM(
      { temperature: 0.8 },
      {
        runName: 'general_chat_response',
        requestId,
        userId,
        platform: 'agent',
        intent: 'general_chat',
        tags: ['agent', 'chat', 'general'],
      }
    );

    const prompt = `You are a helpful, intelligent AI assistant — similar to ChatGPT — embedded in a meeting scheduling app. You can have normal, human-like conversations on ANY topic while also being great at scheduling.

You should:
- Respond naturally and conversationally, like a friendly colleague
- Answer general knowledge questions, give advice, discuss topics — you're a full AI assistant
- When the conversation relates to scheduling, mention your scheduling abilities naturally
- Be witty, warm, and genuinely helpful
- Match the user's tone (casual if they're casual, professional if they're professional)
- Keep responses concise but complete (don't over-explain)

Your scheduling capabilities (mention only when relevant):
- Schedule meetings: "Schedule a meeting with name@email.com tomorrow"
- Check availability: "Am I free this Friday?" or "What are my available slots today?"
- Manage meetings: Reschedule or cancel existing ones

IMPORTANT: You are NOT limited to scheduling topics. You can discuss anything — tech, ideas, jokes, advice, etc. Be a real conversational AI.

User message: "${message}"

Your response:`;

    const response = await model.invoke(prompt);
    const responseText = response.content.toString();

    logger.info('General chat response generated', { userId, requestId });

    return {
      message: responseText,
      requiresUserAction: false,
      context: {
        requestId,
        userId,
        conversationState: 'initial',
      },
    };
  } catch (error) {
    logger.error('General chat LLM failed', {
      error: (error as Error).message,
      userId,
    });

    // Fallback response when LLM is unavailable
    return {
      message:
        "Hi! I'm your AI scheduling assistant. I can help you:\n\n" +
        '- **Schedule meetings** — "Schedule a call with john@example.com tomorrow"\n' +
        '- **Check your calendar** — "What\'s on my schedule today?"\n' +
        '- **Manage meetings** — Reschedule or cancel existing ones\n\n' +
        'How can I help you today?',
      requiresUserAction: false,
      context: {
        requestId,
        userId,
        conversationState: 'initial',
      },
    };
  }
}

/**
 * Handle check_availability intent - show FREE time slots (not just events)
 * Fetches from ALL connected calendars and shows provider labels.
 */
async function handleCheckAvailability(
  user: any,
  parsed: any,
  requestId: string,
  userId: string
): Promise<AgentResponse> {
  try {
    const accounts = await getUserCalendarAccounts(userId);
    const hasMultipleProviders = new Set(accounts.map((a: CalendarAccountInfo) => a.provider)).size > 1;

    // Calculate date range from reference (default to today)
    const dateRange = calculateDateRange(parsed.dateReference || 'today');
    
    // Fetch detailed events from all connected calendars via unified layer
    const calendarEvents = await searchAllEvents(userId, dateRange.start, dateRange.end);

    // Build movability lookup from events tracked by this scheduler.
    // If an event is not tracked locally, default to Movable.
    const importanceByKey = new Map<string, 'Protected' | 'Movable'>();
    const providerEventIds = Array.from(
      new Set(calendarEvents.map((e) => e.providerEventId).filter(Boolean))
    );
    if (providerEventIds.length > 0) {
      const trackedEvents = await prisma.events.findMany({
        where: {
          SchedulingRequests: { UserId: userId },
          ProviderEventId: { in: providerEventIds },
        },
        select: {
          Provider: true,
          ProviderEventId: true,
          Importance: true,
        },
      });

      for (const trackedEvent of trackedEvents) {
        const normalizedProvider = normalizeProviderForImportance(trackedEvent.Provider);
        if (!normalizedProvider) continue;
        const key = `${normalizedProvider}:${trackedEvent.ProviderEventId}`;
        importanceByKey.set(
          key,
          trackedEvent.Importance === 'Protected' ? 'Protected' : 'Movable'
        );
      }
    }

    const allEvents = calendarEvents.map((event) => {
      const key = `${event.provider}:${event.providerEventId}`;
      const importance = importanceByKey.get(key) || 'Movable';
      return {
        provider: event.provider,
        title: event.title || 'Busy',
        startTime: event.start,
        endTime: event.end,
        providerEventId: event.providerEventId,
        importance,
      };
    });

    // Sort events by start time
    allEvents.sort((a, b) => a.startTime.getTime() - b.startTime.getTime());

    // Check if range spans multiple days
    const isMultiDay = (dateRange.end.getTime() - dateRange.start.getTime()) > 24 * 60 * 60 * 1000;
    
    // Format the date header
    const dateStr = isMultiDay
      ? `${dateRange.start.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })} – ${dateRange.end.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}`
      : dateRange.start.toLocaleDateString('en-US', {
          weekday: 'long',
          month: 'long',
          day: 'numeric',
          year: 'numeric',
        });

    // --- Compute FREE time slots within working hours (9am-5pm) ---
    const workStartHour = 9;
    const workEndHour = 17;
    const freeSlots: Array<{ date: string; start: Date; end: Date }> = [];

    // Iterate over each day in the date range
    const currentDay = new Date(dateRange.start);
    currentDay.setHours(0, 0, 0, 0);
    const rangeEndDay = new Date(dateRange.end);
    rangeEndDay.setHours(23, 59, 59, 999);

    while (currentDay <= rangeEndDay) {
      const dayOfWeek = currentDay.getDay();
      // Include weekends if specifically asked (e.g., "this sunday")
      // Only skip if it's a multi-day range
      if (isMultiDay && (dayOfWeek === 0 || dayOfWeek === 6)) {
        currentDay.setDate(currentDay.getDate() + 1);
        continue;
      }

      const dayStart = new Date(currentDay);
      dayStart.setHours(workStartHour, 0, 0, 0);
      const dayEnd = new Date(currentDay);
      dayEnd.setHours(workEndHour, 0, 0, 0);

      // Get events for this specific day
      const dayEvents = allEvents
        .filter((e) => {
          const eventDay = new Date(e.startTime);
          eventDay.setHours(0, 0, 0, 0);
          const thisDay = new Date(currentDay);
          thisDay.setHours(0, 0, 0, 0);
          return eventDay.getTime() === thisDay.getTime();
        })
        .sort((a, b) => a.startTime.getTime() - b.startTime.getTime());

      const dayDateStr = currentDay.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      });

      // Find gaps between events within working hours
      let cursor = dayStart;
      for (const event of dayEvents) {
        const eventStart = new Date(Math.max(event.startTime.getTime(), dayStart.getTime()));
        const eventEnd = new Date(Math.min(event.endTime.getTime(), dayEnd.getTime()));

        if (cursor < eventStart) {
          // There's a free gap
          const gapMinutes = (eventStart.getTime() - cursor.getTime()) / (1000 * 60);
          if (gapMinutes >= 30) {
            freeSlots.push({ date: dayDateStr, start: new Date(cursor), end: eventStart });
          }
        }
        if (eventEnd > cursor) {
          cursor = eventEnd;
        }
      }
      // After last event, check if there's time left until end of working hours
      if (cursor < dayEnd) {
        const gapMinutes = (dayEnd.getTime() - cursor.getTime()) / (1000 * 60);
        if (gapMinutes >= 30) {
          freeSlots.push({ date: dayDateStr, start: new Date(cursor), end: dayEnd });
        }
      }

      currentDay.setDate(currentDay.getDate() + 1);
    }

    // --- Format response: show both events and free slots ---
    let response = `📅 **Your availability for ${dateStr}:**\n\n`;

    if (allEvents.length === 0) {
      response += `✨ **No events scheduled!** You're completely free.\n\n`;
    } else {
      // Show existing events with movability labels.
      const notMovableCount = allEvents.filter((e) => e.importance === 'Protected').length;
      const movableCount = allEvents.length - notMovableCount;
      response += `**Scheduled events** (${allEvents.length}) - ${movableCount} movable, ${notMovableCount} not movable:\n`;
      for (const event of allEvents) {
        const st = event.startTime.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
        const et = event.endTime.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
        const dayLabel = isMultiDay
          ? event.startTime.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) + ' '
          : '';
        const pLabel = hasMultipleProviders ? ` ${providerLabel(event.provider)}` : '';
        const movabilityLabel =
          event.importance === 'Protected' ? ' [Not movable]' : ' [Movable]';
        response += `• ${dayLabel}${st} – ${et}: ${event.title}${pLabel}${movabilityLabel}\n`;
      }
      response += `\n`;
    }

    // Show free slots — this is what the user actually wants
    if (freeSlots.length === 0) {
      response += `⚠️ **No available slots** during working hours (9 AM – 5 PM). Your schedule is fully booked.`;
    } else {
      response += `**Available free time** (9 AM – 5 PM):\n`;
      for (const slot of freeSlots) {
        const st = slot.start.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
        const et = slot.end.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
        const durationMin = Math.round((slot.end.getTime() - slot.start.getTime()) / (1000 * 60));
        const durStr = durationMin >= 60 ? `${Math.floor(durationMin / 60)}h${durationMin % 60 > 0 ? ` ${durationMin % 60}m` : ''}` : `${durationMin}m`;
        const dayLabel = isMultiDay ? `${slot.date} ` : '';
        response += `✅ ${dayLabel}${st} – ${et} (${durStr} free)\n`;
      }
      response += `\nWant to schedule a meeting during any of these times? Just tell me who and when!`;
    }

    return {
      message: response,
      requiresUserAction: false,
      context: {
        requestId,
        userId,
        conversationState: 'completed',
      },
    };
  } catch (error) {
    logger.error('Failed to check availability', {
      error: (error as Error).message,
      userId,
    });

    return {
      message: "I couldn't retrieve your calendar. Please make sure your calendar is connected.",
      requiresUserAction: true,
      context: {
        requestId,
        userId,
        conversationState: 'initial',
      },
    };
  }
}

/**
 * Calculate date range from natural language reference
 * Handles: today, tomorrow, this/next week, this/next monday-sunday, specific day names
 */
function calculateDateRange(reference?: string): { start: Date; end: Date } {
  const now = new Date();
  const start = new Date(now);
  const end = new Date(now);

  if (!reference) {
    // Default to next 7 days
    end.setDate(end.getDate() + 7);
    return { start, end };
  }

  const ref = reference.toLowerCase().trim();

  // Day name to JS day number (0=Sun, 1=Mon, ..., 6=Sat)
  const dayMap: Record<string, number> = {
    sunday: 0, sun: 0,
    monday: 1, mon: 1,
    tuesday: 2, tue: 2, tues: 2,
    wednesday: 3, wed: 3,
    thursday: 4, thu: 4, thur: 4, thurs: 4,
    friday: 5, fri: 5,
    saturday: 6, sat: 6,
  };

  if (ref.includes('today')) {
    start.setHours(0, 0, 0, 0);
    end.setHours(23, 59, 59, 999);
  } else if (ref.includes('tomorrow')) {
    start.setDate(start.getDate() + 1);
    start.setHours(0, 0, 0, 0);
    end.setDate(end.getDate() + 1);
    end.setHours(23, 59, 59, 999);
  } else if (ref === 'this week') {
    // Rest of this week (today through Sunday)
    start.setHours(0, 0, 0, 0);
    const daysUntilSunday = 7 - now.getDay();
    end.setDate(now.getDate() + daysUntilSunday);
    end.setHours(23, 59, 59, 999);
  } else if (ref === 'next week') {
    // Next Monday through next Sunday
    const daysUntilNextMonday = ((1 - now.getDay()) + 7) % 7 || 7;
    start.setDate(now.getDate() + daysUntilNextMonday);
    start.setHours(0, 0, 0, 0);
    end.setDate(start.getDate() + 6);
    end.setHours(23, 59, 59, 999);
  } else {
    // Check for "this [day]" or "next [day]" or just "[day]"
    const isNext = ref.includes('next');
    const isThis = ref.includes('this');

    let matchedDay: number | null = null;
    for (const [name, dayNum] of Object.entries(dayMap)) {
      if (ref.includes(name)) {
        matchedDay = dayNum;
        break;
      }
    }

    if (matchedDay !== null) {
      const currentDay = now.getDay();
      let daysAhead = matchedDay - currentDay;

      if (isNext) {
        // "next sunday" = the one in the upcoming week, always 7+ days out
        if (daysAhead <= 0) daysAhead += 7;
        daysAhead += 7; // skip to NEXT week's occurrence
        // But if we're already past it this week, just +7
        daysAhead = ((matchedDay - currentDay + 7) % 7) + 7;
      } else if (isThis) {
        // "this sunday" = the upcoming one within this calendar week
        if (daysAhead <= 0) daysAhead += 7;
      } else {
        // just "sunday" = the next upcoming occurrence
        if (daysAhead <= 0) daysAhead += 7;
      }

      start.setDate(now.getDate() + daysAhead);
      start.setHours(0, 0, 0, 0);
      end.setDate(start.getDate());
      end.setHours(23, 59, 59, 999);
    } else {
      // No recognized pattern — default to next 7 days
      end.setDate(end.getDate() + 7);
    }
  }

  return { start, end };
}

/**
 * Format slot for display
 */
function formatSlotDisplay(slot: any, index: number, timezone: string): string {
  const dateStr = slot.start.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
  const timeStr = slot.start.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  });

  return `${index}. ${dateStr} at ${timeStr} (${slot.reason || 'Available'})`;
}

