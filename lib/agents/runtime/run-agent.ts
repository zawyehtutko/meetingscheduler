import { prisma } from '../../prisma';
import { logger } from '../../logger';
import {
  processSchedulingRequest as runLegacyAgent,
  confirmSlotSelection,
  handleRescheduleFollowUp,
  getRescheduleState,
  handleCancelFollowUp,
  getCancelState,
  handleProviderSelectionFollowUp,
  getProviderSelectionState,
  type AgentResponse,
  type SchedulingContext,
} from '../scheduler-agent';
import { runAgentTurnLangGraph } from './run-agent-langgraph';

export type AgentRuntime = 'legacy' | 'langgraph';

export interface RunAgentTurnInput {
  userId: string;
  message: string;
  context?: Partial<SchedulingContext>;
}

export function getAgentRuntime(): AgentRuntime {
  const runtime = process.env.AGENT_RUNTIME?.toLowerCase();
  return runtime === 'langgraph' ? 'langgraph' : 'legacy';
}

function isLangGraphEnabled(): boolean {
  return getAgentRuntime() === 'langgraph';
}

function buildInitialResponse(userId: string, requestId?: string): AgentResponse {
  return {
    message: "I couldn't process an empty message. Please send a scheduling request.",
    requiresUserAction: true,
    context: {
      requestId: requestId || 'unknown',
      userId,
      conversationState: 'initial',
    },
  };
}

async function tryHandleProviderFollowUp(
  userId: string,
  message: string
): Promise<AgentResponse | null> {
  const providerState = getProviderSelectionState(userId);
  if (!providerState) return null;
  return handleProviderSelectionFollowUp(userId, message);
}

async function tryHandleCancelFollowUp(
  userId: string,
  message: string
): Promise<AgentResponse | null> {
  const cancelState = getCancelState(userId);
  if (!cancelState) return null;
  return handleCancelFollowUp(userId, message);
}

async function tryHandleRescheduleFollowUp(
  userId: string,
  message: string
): Promise<AgentResponse | null> {
  const rescheduleState = getRescheduleState(userId);
  if (!rescheduleState) return null;

  const user = await prisma.users.findUnique({
    where: { UserId: userId },
    include: {
      CalendarAccounts: {
        where: { IsActive: true },
      },
    },
  });

  if (!user) {
    logger.warn('Reschedule follow-up skipped because user does not exist', { userId });
    return null;
  }

  return handleRescheduleFollowUp(userId, message, user);
}

async function tryHandleSlotSelection(
  userId: string,
  message: string
): Promise<AgentResponse | null> {
  const slotNumber = parseInt(message.trim(), 10);
  if (Number.isNaN(slotNumber) || slotNumber < 1 || slotNumber > 3) {
    return null;
  }

  const schedulingRequest = await prisma.schedulingRequests.findFirst({
    where: {
      UserId: userId,
      Status: 'Proposed',
    },
    orderBy: {
      CreatedAtUtc: 'desc',
    },
  });

  if (!schedulingRequest) return null;

  return confirmSlotSelection(userId, schedulingRequest.RequestId, slotNumber - 1);
}

export async function runAgentTurn(input: RunAgentTurnInput): Promise<AgentResponse> {
  const message = (input.message || '').trim();
  const context = input.context;

  if (!message) {
    return buildInitialResponse(input.userId, context?.requestId);
  }

  const providerFollowUp = await tryHandleProviderFollowUp(input.userId, message);
  if (providerFollowUp) return providerFollowUp;

  const cancelFollowUp = await tryHandleCancelFollowUp(input.userId, message);
  if (cancelFollowUp) return cancelFollowUp;

  const rescheduleFollowUp = await tryHandleRescheduleFollowUp(input.userId, message);
  if (rescheduleFollowUp) return rescheduleFollowUp;

  const slotSelection = await tryHandleSlotSelection(input.userId, message);
  if (slotSelection) return slotSelection;

  if (isLangGraphEnabled()) {
    return runAgentTurnLangGraph({
      userId: input.userId,
      message,
      context,
    });
  }

  return runLegacyAgent(message, input.userId, context);
}

