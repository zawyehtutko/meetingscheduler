import { logger } from '../../logger';
import type { SchedulingGraphState } from './state';
import { parseIntentTool, runLegacyOrchestratorTool } from './tools';

export async function parseIntentNode(state: SchedulingGraphState) {
  const parsed = await parseIntentTool(state.message, state.userId);

  logger.info('LangGraph parsed intent', {
    userId: state.userId,
    intent: parsed.intent,
    confidence: parsed.confidence,
  });

  return {
    parsedIntent: parsed.intent,
    parsedRequest: parsed,
    runtimeNotes: `intent:${parsed.intent}`,
  };
}

export function routeAfterParse(state: SchedulingGraphState): 'schedule' | 'legacy' {
  return state.parsedIntent === 'schedule' ? 'schedule' : 'legacy';
}

export async function scheduleNode(state: SchedulingGraphState) {
  const response = await runLegacyOrchestratorTool(
    state.message,
    state.userId,
    state.context
  );

  return {
    response,
    runtimeNotes: 'route:schedule',
  };
}

export async function legacyNode(state: SchedulingGraphState) {
  const response = await runLegacyOrchestratorTool(
    state.message,
    state.userId,
    state.context
  );

  return {
    response,
    runtimeNotes: 'route:legacy',
  };
}

