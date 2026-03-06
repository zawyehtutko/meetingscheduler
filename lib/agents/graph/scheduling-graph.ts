import { END, START, StateGraph } from '@langchain/langgraph';
import { logger } from '../../logger';
import type { AgentResponse } from '../scheduler-agent';
import {
  SchedulingGraphStateAnnotation,
  type RunSchedulingGraphInput,
  type SchedulingGraphState,
} from './state';
import { parseIntentNode, routeAfterParse, scheduleNode, legacyNode } from './nodes';

function buildSchedulingGraph() {
  return new StateGraph(SchedulingGraphStateAnnotation)
    .addNode('parse_intent', parseIntentNode)
    .addNode('schedule', scheduleNode)
    .addNode('legacy', legacyNode)
    .addEdge(START, 'parse_intent')
    .addConditionalEdges('parse_intent', routeAfterParse, {
      schedule: 'schedule',
      legacy: 'legacy',
    })
    .addEdge('schedule', END)
    .addEdge('legacy', END)
    .compile();
}

let compiledSchedulingGraph: ReturnType<typeof buildSchedulingGraph> | null = null;

function getCompiledSchedulingGraph() {
  if (!compiledSchedulingGraph) {
    compiledSchedulingGraph = buildSchedulingGraph();
  }
  return compiledSchedulingGraph;
}

export async function runSchedulingGraph(
  input: RunSchedulingGraphInput
): Promise<AgentResponse> {
  const graph = getCompiledSchedulingGraph();

  const result = (await graph.invoke({
    userId: input.userId,
    message: input.message,
    context: input.context,
  })) as SchedulingGraphState;

  if (result.response) {
    return result.response;
  }

  logger.error('LangGraph execution completed without agent response', {
    userId: input.userId,
    runtimeNotes: result.runtimeNotes,
    parsedIntent: result.parsedIntent,
  });

  throw new Error('LangGraph execution completed without an agent response');
}

