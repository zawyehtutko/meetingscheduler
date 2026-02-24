# Copilot Instructions

## Project Goal
Meeting scheduler with two primary pages:
- `/requests` as the startup dashboard (root `/` redirects here)
- `/connect` for calendar connections

## Tech Stack
- **Framework:** Next.js 16 (App Router) with React 19, TypeScript 5
- **Database:** SQL Server (via Prisma ORM, `sqlserver` provider)
- **AI:** Azure OpenAI (GPT-4o) via LangChain
- **Styling:** Tailwind CSS 4 (PostCSS plugin)
- **Email:** SendGrid / Resend / Nodemailer
- **OAuth:** Google, Microsoft, Slack
- **Package manager:** npm

## Project Structure
```
app/
  layout.tsx              # Root layout with TopNav
  page.tsx                # Redirects to /requests
  globals.css
  connect/page.tsx        # Calendar connection page
  requests/page.tsx       # Dashboard (startup page)
  requests/[id]/respond/  # External respondent page
  api/
    accounts/             # Calendar account CRUD
    calendar/events/      # Calendar event queries
    email/inbound/        # Inbound email webhook
    email/test-reply/     # Email reply testing
    health/               # Health check
    oauth/authorize/      # JWT-based auth
    oauth/google/         # Google OAuth start + callback
    oauth/microsoft/      # Microsoft OAuth start + callback
    oauth/slack/          # Slack OAuth start + callback
    requests/             # Scheduling request CRUD
    requests/[id]/cancel/ # Cancel a request (blocked if important)
    requests/[id]/confirm/# Confirm a request
    requests/[id]/external-reply/  # External participant reply
    requests/[id]/select-slot/     # Slot selection
    slack/events/         # Slack event webhook
    test-slack/           # Slack connection test
components/
  AccountCard.tsx         # Calendar account display
  ConfirmCard.tsx         # Meeting confirmation card
  SlotOptions.tsx         # Time slot selection UI
  TopNav.tsx              # Shared navigation bar (Dashboard + Connect)
lib/
  auth.ts                 # JWT authentication helpers
  cache.ts                # In-memory caching
  calendar-provider.ts    # Unified calendar abstraction
  email.ts                # Email sending utilities
  encryption.ts           # Token encryption/decryption
  gmail-reader.ts         # Gmail IMAP reader
  google-calendar.ts      # Google Calendar API
  logger.ts               # Structured logging
  microsoft-calendar.ts   # Microsoft Graph calendar API
  nlp.ts                  # Natural language processing
  oauth.ts                # OAuth flow helpers
  prisma.ts               # Prisma client singleton
  scheduling.ts           # Core scheduling logic
  slack.ts                # Slack API integration
  ws-events.ts            # No-op event stubs (WS transport removed)
  agents/
    availability-finder.ts  # Find available time slots
    email-composer.ts       # AI email drafting
    llm-config.ts           # Azure OpenAI / LangChain config
    nlp-parser.ts           # Parse scheduling intents
    scheduler-agent.ts      # Orchestrating scheduling agent
prisma/
  schema.prisma           # Database schema (SQL Server)
  seed.ts                 # Database seeder
  migrations/             # Prisma migrations
```

## Database Models (SQL Server via Prisma)
- **Users** — app users with optional Slack integration
- **CalendarAccounts** — linked Google/Microsoft calendar accounts
- **OAuthTokens** — encrypted OAuth tokens per calendar account
- **SchedulingRequests** — meeting scheduling requests with status workflow
- **ProposedSlots** — time slot proposals (has `Important` boolean flag)
- **Participants** — meeting participants with attendance status
- **ConversationMessages** — conversation history per request
- **EmailThreads** — email thread tracking per request
- **Events** — created calendar events (Importance: Protected/Movable)
- **ChatMessages** — general chat history (legacy, used by Slack bot)

## Required Rules
- Do not add or restore chat page UI.
- Do not add WebSocket code.
- Keep navigation between dashboard and connect page via TopNav component.
- Respect `important` scheduling behavior:
  - `important = true` means meeting cannot be cancelled or rescheduled.
  - Allow creating movable meetings when not important.
  - Scheduler agent asks user whether to mark meeting as important during creation.

## Coding Preferences
- Keep changes minimal and focused.
- Reuse existing APIs and styles where possible.
- Avoid adding new dependencies unless strictly required.
- Keep TypeScript strict and avoid `any` unless unavoidable.
- Use App Router conventions (server components by default, `"use client"` only when needed).
- All database access goes through `lib/prisma.ts`.

## Cleanup Instructions
- Remove unused files, routes, hooks, and libraries only when they are clearly unreferenced.
- Before deleting a file or dependency, search references first (imports, scripts, docs, config).
- Clean up related config entries when removing features (scripts, tsconfig, next config, package deps).
- Do not delete active database schema/migration files required by current runtime behavior.
- After cleanup, ensure project still builds and key flows (`/requests`, `/connect`, scheduling APIs) remain intact.
