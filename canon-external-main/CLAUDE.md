# Claude Code - Canon (Cross-Project Standards)

## Purpose

This folder is the single source of truth for standards, guides, and templates shared across all Signal42 projects. Start with `INDEX.md` for a complete navigation guide.

## Reading Order

1. `INDEX.md` — Agent navigation guide with priority reading order
2. `BUGS.md` — Check before any deployment or git operations
3. `infrastructure-service-layers.md` — **Service layer architecture (OpenRouter, Composio, WorkOS)**
4. `model-reference.md` — Current AI model IDs, APIs, pricing
5. `git-workflow.md` — Branching, commits, PR process

## Key Files

| File | Purpose |
|------|---------|
| `infrastructure-service-layers.md` | **Service layer architecture: OpenRouter (AI routing), Composio (tool execution), WorkOS (identity & access)** |
| `model-reference.md` | Single source of truth for AI model IDs and pricing |
| `ai-api-guide.md` | API integration patterns — legacy, new projects use OpenRouter |
| `git-workflow.md` | Git branching, commits, PR process |
| `production-patterns.md` | Rate limiting, retry, logging, health checks |
| `project-structure.md` | Standard project layout |
| `frontend-templates-guide.md` | React/Next.js templates, shadcn/ui |
| `s42-portal-integration.md` | Legacy auth integration — new projects use WorkOS |
| `deployment/fly-io-deployment.md` | Fly.io deployment procedures |
| `port-registry.json` | All service URLs and ports |

## Rules

- Model info only lives in `model-reference.md` — never duplicate elsewhere
- **New AI integrations use OpenRouter** — not direct provider SDKs
- **New auth uses WorkOS** — not the legacy s42-login system
- **Agentic tool execution uses Composio** — not custom API adaptors
- Cross-project standards go here; project-specific details go in project AGENTS.md
- Use `templates/` when scaffolding new repos
- All repos must be under `ObjectiveFunction` org, set to private
