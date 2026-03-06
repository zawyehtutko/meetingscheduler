# Signal42 Infrastructure Service Layers

**Prepared by:** Tim Hussain
**For:** Jason Liew, Managing Director — Product & Engineering
**Date:** February 2026

---

## Executive Summary

As we scale Signal42's AI product capabilities, we've identified three external service layers that eliminate significant engineering overhead, reduce maintenance burden, and allow us to move faster on client delivery. Rather than building and maintaining these foundational layers ourselves, we plug into managed services that specialise in each area.

**The three layers:**

| Layer | Service | What It Solves |
|-------|---------|---------------|
| **AI Model Routing** | OpenRouter | One API for all AI models (Claude, GPT, Gemini, etc.) — swap models instantly, no code changes |
| **Tool & API Execution** | Composio | Pre-built, authenticated connections to 250+ external APIs — our AI agents can take real-world actions |
| **Identity & Access** | WorkOS | Enterprise-grade login, SSO, user management, and permissions for our applications |

**Why this matters:** Each of these layers would take 2-6 months of engineering time to build in-house, require ongoing maintenance as upstream APIs change, and distract from the work that actually differentiates us — building intelligent products for clients. These three services together cost a fraction of what a single engineer would cost to maintain equivalent functionality.

---

## Layer 1: AI Model Routing — OpenRouter

### What It Is

OpenRouter is a unified gateway that sits between our applications and every major AI model provider. We make one API call in a standard format, and OpenRouter routes it to whichever model we specify — Claude, GPT-4o, Gemini, Llama, Mistral, or any of 400+ models.

### The Problem It Solves

Every AI provider has its own SDK, its own API format, its own authentication, and its own rate limits. When Anthropic updates the Claude API (which happens regularly), our code breaks unless we update it. Multiply that across 4-5 providers and it becomes a constant maintenance tax.

OpenRouter absorbs all of that. They track every SDK change, every API update, every new model release. We write to one API and it works across all providers.

### How It Works

```
Our App → OpenRouter (one API key, one format) → Claude / GPT / Gemini / etc.
```

- **One API key** for all models
- **One billing relationship** — no separate accounts with Anthropic, OpenAI, Google, etc.
- **Pass-through pricing** — no markup on model costs; OpenRouter charges a 5.5% fee on credit purchases
- **Model switching** — change a single string in config to swap from Claude to GPT-4o
- **Zero infrastructure** — fully managed, cloud-hosted

### Cost

Pay-as-you-go. No monthly minimums. At our current scale (15-30 users), we're well within their standard tier. The 5.5% fee on credits is the only overhead vs. going direct to each provider — easily justified by the engineering time saved.

### Impact on Product Design

- **Client proposals can be model-agnostic.** We promise the capability, not the model. If a client's compliance team objects to OpenAI, we switch to Claude with zero rework.
- **A/B testing models becomes trivial.** We can benchmark Claude vs. GPT-4o vs. Gemini on a client's actual data before committing to one.
- **Cost optimisation at the model level.** Route simple queries to cheaper models (e.g. Haiku, GPT-4o-mini) and complex ones to premium models — same codebase, config-level change.

### Impact on Dev & Engineering

- No more maintaining separate SDK integrations for each provider
- No more emergency patches when a provider changes their API
- Standardised error handling, logging, and token counting across all models
- New models available immediately on release — no integration work needed

### Use Cases

1. **RAG Engine (rag-engine-v2):** Currently hardcoded to one model. With OpenRouter, we can offer clients a choice of model, or dynamically select based on query complexity.
2. **Client POCs:** Spin up a demo on Claude today, switch to GPT-4o tomorrow if the client prefers — zero code changes, same deployment.
3. **OpenClaw (Legal AI):** Route sensitive legal queries to models with better compliance postures, route summarisation to cheaper models.
4. **Cost management:** Dashboard visibility into spend per model, per client, per project. One invoice instead of four.

---

## Layer 2: Tool & API Execution — Composio

### What It Is

Composio is a managed platform that gives our AI agents the ability to take real-world actions — send emails, create Jira tickets, update Slack channels, pull data from Google Sheets, interact with CRMs, and 250+ other integrations. It handles all the OAuth flows, token management, and API execution.

### The Problem It Solves

When an AI agent decides it needs to "send a Slack message" or "create a HubSpot contact," someone has to write the code that actually authenticates with Slack or HubSpot and makes the API call. For each integration, that means:

- Implementing the OAuth flow
- Securely storing and refreshing tokens
- Mapping to the provider's specific API format
- Handling rate limits, pagination, and errors
- Updating when the provider changes their API

Multiply that by 20, 50, or 100 integrations and it becomes a full-time engineering job. Composio handles all of it.

### How It Works

```
AI Model says: "Call send_slack_message(channel='#updates', text='...')"
    ↓
Our App passes that function call to Composio
    ↓
Composio authenticates with user's Slack → executes the API call → returns result
    ↓
Our App feeds the result back to the AI model
```

- **250+ pre-built connectors** — Google Suite, Microsoft 365, Slack, Jira, HubSpot, Salesforce, GitHub, Notion, and many more
- **Managed OAuth** — Users connect their accounts once via a widget; Composio handles token storage and refresh
- **Multi-tenant** — Each end-user's credentials are isolated; agents act on behalf of specific users
- **Python & TypeScript SDKs** — Drops into our existing FastAPI and React stacks

### Cost

Usage-based pricing with a free tier for development. Scales with the number of connected accounts and API calls. Significantly cheaper than the engineering time to build and maintain even 10 integrations in-house.

### Impact on Product Design

- **Agent capabilities expand massively.** Instead of "our agent can answer questions," it becomes "our agent can answer questions AND take actions in your existing tools."
- **Integration becomes a feature, not a project.** When a client says "can it connect to our Salesforce?" the answer is yes, and it takes hours not weeks.
- **New product lines.** We can offer AI-powered workflow automation as a service — agents that monitor, analyse, and act across a client's tool stack.

### Impact on Dev & Engineering

- No OAuth implementation per provider — Composio's widget handles the entire auth flow
- No token storage infrastructure — credentials never touch our servers
- No API maintenance — when Slack changes their API, Composio updates their connector
- Standardised tool-call interface — same pattern for every integration
- Focus engineering time on agent logic, not plumbing

### Use Cases

1. **AI Agent for Client Operations:** An agent that monitors a client's email, summarises key messages, creates tasks in their project management tool, and posts updates to Slack — all authenticated per-user.
2. **Data Pipeline Triggers:** AI agent detects an anomaly in a client's data → automatically creates a Jira ticket, notifies the team via Slack, and logs the event in Google Sheets.
3. **Document Workflows (signal-core-memory-knowledge):** Ingest documents from Google Drive, process them through our RAG engine, and push summaries back to Notion or Confluence.
4. **Client Onboarding Automation:** Connect to a new client's CRM, pull their customer data, enrich it with AI analysis, and push insights back — all through managed integrations.
5. **Multi-tool Research Agents:** Agent that searches across a client's email, Slack, Notion, and Google Drive to answer complex questions with full source attribution.

---

## Layer 3: Identity & Access — WorkOS

### What It Is

WorkOS provides enterprise-grade authentication, user management, and access control for our applications. It handles everything from basic login flows to complex enterprise SSO (Single Sign-On) and automated user provisioning.

### The Problem It Solves

Enterprise clients expect to log into our products using their existing identity provider (Okta, Azure AD, Google Workspace). They expect their IT teams to be able to provision and deprovision users automatically. They expect audit logs, MFA, and role-based access control. Building all of this from scratch is 3-6 months of engineering work and a permanent maintenance burden.

### How It Works

```
User clicks "Sign In"
    ↓
WorkOS handles the auth flow (email/password, Google, SSO via client's Okta/Azure AD)
    ↓
Our App receives a verified user session with profile data and permissions
    ↓
WorkOS continuously syncs user directories (SCIM) — users added/removed automatically
```

- **SSO** — One integration supports every major identity provider (Okta, Azure AD, Google Workspace, OneLogin, etc.)
- **Directory Sync / SCIM** — Automatically provision and deprovision users when a client's IT team makes changes
- **User Management** — Sign-up, login, sessions, MFA, email verification
- **Admin Portal** — White-label UI for client IT admins to self-configure SSO and directories
- **Audit Logs** — Compliance-grade event logging
- **Fine-grained Authorization** — Role-based and attribute-based access control
- **Pipes** — OAuth token management for connecting users' third-party accounts (Google, Slack, GitHub, etc.)

### Cost

Free tier available for development. Production pricing scales with monthly active users. Significantly cheaper than building and maintaining equivalent auth infrastructure.

### Impact on Product Design

- **Enterprise-ready from day one.** Every product we build can offer SSO, SCIM, and audit logs without custom engineering per client.
- **Faster enterprise sales cycles.** "Do you support Okta SSO?" is a checkbox, not a 6-week engineering project.
- **Multi-tenant by default.** Clean separation between client organisations, with each client's IT team managing their own users.
- **Security as a selling point.** MFA, audit logs, and directory sync are table stakes for enterprise buyers — WorkOS gives us all of them out of the box.

### Impact on Dev & Engineering

- No auth code to write or maintain — WorkOS SDKs handle the entire flow
- No per-client SSO configuration — WorkOS Admin Portal is self-serve
- No user database management for auth — WorkOS is the source of truth
- Compliance requirements (SOC2, GDPR) partially addressed by WorkOS's own certifications
- Engineering focuses on product logic, not login pages and password reset flows

### Use Cases

1. **OpenClaw (Legal AI):** Law firms require SSO via their firm's Azure AD. WorkOS enables this without custom integration per firm.
2. **Client-facing Dashboards (any project):** Any dashboard or portal we build for a client gets enterprise auth for free — SSO, MFA, directory sync.
3. **s42-login (Auth Portal):** Replace our current auth implementation with WorkOS, making it the unified auth layer across all Signal42 products.
4. **Multi-product SSO:** A client using both our RAG engine and our document platform logs in once and has access to both, with permissions managed centrally.
5. **Audit & Compliance:** Regulated clients (legal, financial) get detailed audit logs of every user action — required for their compliance frameworks.

---

## How the Three Layers Work Together

```
┌──────────────────────────────────────────────────────────────┐
│                     Signal42 Application                      │
│                                                              │
│   Product Logic • Agent Behaviour • Client-Specific Features │
├──────────────────────────────────────────────────────────────┤
│                                                              │
│   WorkOS (Identity & Access)                                 │
│   "Who is this user? Are they allowed to do this?"           │
│                                                              │
├──────────────────────────────────────────────────────────────┤
│                                                              │
│   Composio (Tool & API Execution)                            │
│   "The agent needs to send a Slack message and create        │
│    a Jira ticket — authenticate and execute."                │
│                                                              │
├──────────────────────────────────────────────────────────────┤
│                                                              │
│   OpenRouter (AI Model Routing)                              │
│   "Route this prompt to Claude / GPT / Gemini —             │
│    handle the SDK, billing, and model switching."            │
│                                                              │
└──────────────────────────────────────────────────────────────┘
```

**The flow in practice:**

1. A user logs into our app via **WorkOS** (SSO through their company's Okta)
2. They ask our AI agent a question that requires action
3. The prompt is sent via **OpenRouter** to Claude (or whichever model is configured)
4. Claude responds with a function call (e.g. "send a Slack message")
5. **Composio** authenticates with the user's Slack and executes the action
6. The result flows back through to the user

Each layer is independent. We can adopt them incrementally — OpenRouter first (simplest, immediate value), then WorkOS (when we need enterprise auth), then Composio (when we build agentic products that take actions).

---

## Summary: Build vs. Buy Decision

| Capability | Build In-House | Use Service Layer |
|-----------|---------------|------------------|
| AI model integration & switching | 2-4 weeks per provider, ongoing maintenance | OpenRouter: minutes to set up, zero maintenance |
| External API integrations (OAuth, execution) | 1-2 weeks per integration, ongoing maintenance | Composio: hours to set up, zero maintenance |
| Enterprise auth (SSO, SCIM, user management) | 3-6 months, ongoing maintenance | WorkOS: days to set up, zero maintenance |
| **Total engineering time saved** | | **6-12 months of development, permanently** |

The combined cost of all three services is a fraction of one engineer's salary, while freeing our entire engineering team to focus on what actually differentiates Signal42 — the intelligence layer, the product design, and the client-specific solutions.

---

*Questions? Reach out to Tim to walk through any of these layers in detail.*
