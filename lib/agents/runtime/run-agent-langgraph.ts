import { logger } from '../../logger';
import type { SchedulingContext, AgentResponse } from '../scheduler-agent';
import { processSchedulingRequest as runLegacyAgent } from '../scheduler-agent';
import { runSchedulingGraph } from '../graph/scheduling-graph';

export interface RunAgentTurnLangGraphInput {
  userId: string;
  message: string;
  context?: Partial<SchedulingContext>;
}

/**
 * LangGraph runtime entrypoint.
 * Falls back to legacy orchestration to keep behavior stable if graph execution fails.
 */
export async function runAgentTurnLangGraph(
  input: RunAgentTurnLangGraphInput
): Promise<AgentResponse> {
  try {
    return await runSchedulingGraph(input);
  } catch (error) {
    logger.error('LangGraph runtime failed, falling back to legacy agent', {
      userId: input.userId,
      error: (error as Error).message,
    });

    return runLegacyAgent(input.message, input.userId, input.context);
  }
}

