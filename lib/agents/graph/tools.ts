import type { ParsedMeetingRequest } from '../nlp-parser';
import { parseSchedulingRequest } from '../nlp-parser';
import type { AgentResponse, SchedulingContext } from '../scheduler-agent';
import { processSchedulingRequest as runLegacyAgent } from '../scheduler-agent';

export async function parseIntentTool(
  message: string,
  userId: string
): Promise<ParsedMeetingRequest> {
  return parseSchedulingRequest(message, userId);
}

export async function runLegacyOrchestratorTool(
  message: string,
  userId: string,
  context?: Partial<SchedulingContext>
): Promise<AgentResponse> {
  return runLegacyAgent(message, userId, context);
}

