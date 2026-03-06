import { Annotation } from '@langchain/langgraph';
import type { ParsedMeetingRequest } from '../nlp-parser';
import type { AgentResponse, SchedulingContext } from '../scheduler-agent';

export type SchedulingIntent = ParsedMeetingRequest['intent'];

export interface RunSchedulingGraphInput {
  userId: string;
  message: string;
  context?: Partial<SchedulingContext>;
}

export const SchedulingGraphStateAnnotation = Annotation.Root({
  userId: Annotation<string>(),
  message: Annotation<string>(),
  context: Annotation<Partial<SchedulingContext> | undefined>(),
  parsedIntent: Annotation<SchedulingIntent | undefined>(),
  parsedRequest: Annotation<ParsedMeetingRequest | undefined>(),
  response: Annotation<AgentResponse | undefined>(),
  runtimeNotes: Annotation<string | undefined>(),
});

export type SchedulingGraphState = typeof SchedulingGraphStateAnnotation.State;

