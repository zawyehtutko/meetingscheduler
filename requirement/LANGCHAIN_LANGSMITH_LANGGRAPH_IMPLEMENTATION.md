# LangChain, LangSmith, and LangGraph Implementation Plan

## 1. Goal

Implement a durable, observable, and unified AI orchestration layer for this project by:

1. Keeping LangChain for model and structured parsing.
2. Enabling LangSmith for tracing, debugging, and eval readiness.
3. Introducing LangGraph for multi-step conversation workflows and persistent state.

## 2. Current Architecture (What Exists Now)

The project already uses LangChain-style chains and custom orchestration:

- LLM config: `lib/agents/llm-config.ts`
- Intent parsing + structured output: `lib/agents/nlp-parser.ts`
- Main orchestrator: `lib/agents/scheduler-agent.ts`
- Slack entrypoint uses orchestrator: `app/api/slack/events/route.ts`

Current gaps:

1. Multi-turn state is in memory (`Map` objects in `scheduler-agent.ts`), so state is lost on restart and unsafe for multi-instance deployment.
2. Web flow has partially legacy endpoints (`app/api/requests/[id]/confirm/route.ts`) that bypass unified provider logic.
3. LangSmith environment variables exist, but tracing is not fully integrated with request metadata and tags.

## 3. Target Architecture

### 3.1 Layering

1. Transport layer:
   - Slack: `app/api/slack/events/route.ts`
   - Web/API routes
   - Email inbound processor
2. Agent runtime layer:
   - New LangGraph workflow runner (single entrypoint)
3. Domain tools layer (reuse existing code):
   - Calendar operations: `lib/calendar-provider.ts`
   - Availability: `lib/agents/availability-finder.ts`
   - Email composition/sending: `lib/agents/email-composer.ts`, `lib/email.ts`
   - Persistence: Prisma models in `prisma/schema.prisma`

### 3.2 Flow Ownership

LangGraph owns:

1. Intent routing.
2. Step transitions (clarify -> propose -> confirm -> external wait -> booked).
3. Follow-up state and recovery.

Domain modules own:

1. Business logic details (availability, calendar mutation, email send).
2. Data model writes to existing scheduling tables.

## 4. Implementation Phases

## Phase 0: Baseline and Safety

1. Keep existing `scheduler-agent.ts` behavior as source of truth.
2. Add a feature flag:
   - `AGENT_RUNTIME=legacy|langgraph`
3. Route handler calls selected runtime based on feature flag.

This allows rollback without redeploying code changes.

## Phase 1: LangSmith First (No Behavior Change)

### 1. Environment

Use existing env keys from `.env.example`:

- `LANGSMITH_API_KEY`
- `LANGSMITH_TRACING=true`
- `LANGSMITH_PROJECT=meeting-scheduler`

### 2. Add request metadata to model invocations

In `llm-config.ts`, return model instances with `withConfig()` metadata where available:

- `requestId`
- `userId`
- `platform` (`slack`, `web`, `email`)
- `intent` (when known)

Expected result:

1. Full LLM trace visibility per request.
2. Faster triage for parser errors and misroutes.

## Phase 2: Unify Entrypoints

Create a single service entrypoint:

- `lib/agents/runtime/run-agent.ts`

Export:

- `runAgentTurn(input): Promise<AgentResponse>`

Then wire:

1. Slack route to `runAgentTurn`.
2. Test route to `runAgentTurn`.
3. Web chat route (or request route) to `runAgentTurn`.

Deprecate direct booking logic paths that bypass provider abstraction (notably old Google-only confirm route behavior).

## Phase 3: Introduce LangGraph Runtime

Create files:

1. `lib/agents/graph/state.ts`
2. `lib/agents/graph/nodes.ts`
3. `lib/agents/graph/tools.ts`
4. `lib/agents/graph/scheduling-graph.ts`
5. `lib/agents/runtime/run-agent-langgraph.ts`

### 3.1 Graph State Shape

Recommended state (JSON-serializable):

```ts
type AgentGraphState = {
  requestId: string;
  userId: string;
  platform: "slack" | "web" | "email";
  channelId?: string;
  threadTs?: string;

  rawMessage: string;
  intent?: "schedule" | "reschedule" | "cancel" | "check_availability" | "general_chat" | "unclear";

  parsed?: Record<string, unknown>;
  missingFields?: string[];
  selectedProvider?: "google" | "microsoft";

  candidateEvents?: Array<Record<string, unknown>>;
  candidateSlots?: Array<{ start: string; end: string; score?: number }>;
  selectedSlotIndex?: number;

  status:
    | "initial"
    | "clarifying"
    | "proposing"
    | "awaiting_external_reply"
    | "confirming"
    | "completed"
    | "failed";

  responseMessage?: string;
  requiresUserAction?: boolean;
};
```

### 3.2 Node Design

Recommended nodes:

1. `loadUserNode`
2. `parseIntentNode`
3. `routeIntentNode`
4. `scheduleNode`
5. `rescheduleNode`
6. `cancelNode`
7. `checkAvailabilityNode`
8. `generalChatNode`
9. `finalizeNode`

Node internals should call existing domain modules first, not re-implement business logic.

### 3.3 Tool Mapping (Reuse Existing Functions)

1. Parse request:
   - `parseSchedulingRequest` from `lib/agents/nlp-parser.ts`
2. Availability:
   - `findAvailableSlots` from `lib/agents/availability-finder.ts`
3. Calendar operations:
   - `createEvent`, `updateEvent`, `deleteEvent` from `lib/calendar-provider.ts`
4. Email proposal:
   - `composeSchedulingEmail` + `sendEmail`

## Phase 4: Persist Conversation State (Replace In-Memory Maps)

Replace in-memory structures in `scheduler-agent.ts`:

1. `providerSelectionStates`
2. `importanceSelectionStates`
3. `rescheduleStates`
4. `cancelStates`
5. `requestProviderMap`

with database-backed checkpoint/session storage.

### 4.1 Prisma Model (Suggested)

Add to `prisma/schema.prisma`:

```prisma
model AgentSessions {
  SessionId      String   @id @default(dbgenerated("newid()")) @db.UniqueIdentifier
  UserId         String   @db.UniqueIdentifier
  Platform       String   @db.NVarChar(20)
  ThreadKey      String?  @db.NVarChar(200)
  Status         String   @db.NVarChar(40)
  GraphStateJson String   @db.NVarChar(Max)
  ExpiresAtUtc   DateTime?
  CreatedAtUtc   DateTime @default(dbgenerated("sysutcdatetime()"))
  UpdatedAtUtc   DateTime @default(dbgenerated("sysutcdatetime()"))

  @@index([UserId, Platform, UpdatedAtUtc(sort: Desc)])
  @@index([ExpiresAtUtc])
}
```

Use a deterministic `ThreadKey` for Slack thread continuity:

- `slack:{teamId}:{channelId}:{threadTsOrMessageTs}`

## Phase 5: Migrate Legacy Endpoints

### 5.1 High Priority

Refactor these to call unified runtime:

1. `app/api/requests/[id]/select-slot/route.ts`
2. `app/api/requests/[id]/confirm/route.ts`

Reason: avoid divergence from provider-neutral and LangGraph-driven flow.

### 5.2 Email Inbound

`app/api/email/inbound/route.ts` currently checks request provider using in-memory map fallback. Move provider resolution to durable request/session data.

## 5. Testing Plan

## 5.1 Unit Tests

1. Intent parsing with ambiguous inputs.
2. Provider selection routing.
3. Reschedule not-movable guard.
4. External proposal branch.

## 5.2 Integration Tests

1. Slack DM happy path: schedule -> slots -> pick -> booked.
2. Slack thread + external participant path -> email reply -> booked.
3. Restart simulation: pending reschedule step survives process restart.

## 5.3 Observability Acceptance

In LangSmith, each request should show:

1. Root run tagged by `userId`, `requestId`, `platform`.
2. Child runs for parser, availability, and calendar actions.
3. Error traces with stack context and state snapshot.

## 6. Rollout Strategy

1. Deploy with `AGENT_RUNTIME=legacy`.
2. Enable LangSmith tracing in production.
3. Canary `AGENT_RUNTIME=langgraph` for a small subset (internal users or test workspace).
4. Compare:
   - Booking success rate
   - Clarification loop rate
   - Error rate
   - Mean response latency
5. Promote fully after parity.

## 7. Definition of Done

Implementation is complete when:

1. All user-facing scheduling flows run through one runtime entrypoint.
2. Multi-turn state is durable across restart and multi-instance execution.
3. Legacy in-memory conversation maps are removed.
4. LangSmith traces cover all LLM and graph transitions with useful metadata.
5. Web and Slack behavior are functionally consistent.

## 8. Recommended Build Order (Practical Sequence)

1. Add `run-agent.ts` facade with legacy delegation.
2. Add LangSmith metadata tagging in existing LangChain calls.
3. Implement LangGraph graph with a minimal schedule-only path.
4. Add persistence model for graph sessions.
5. Migrate reschedule/cancel flows.
6. Migrate legacy web endpoints to the runtime.
7. Remove in-memory maps and legacy direct paths.

