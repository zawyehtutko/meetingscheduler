<!-- markdown-link-check-disable -->
# Canon — External Partner Reference

> This repository is a curated mirror of Signal42's internal engineering standards.
> It is automatically synchronised and sanitised for external partner use.

## What Is This?

Canon is Signal42's single source of truth for:

- **AI model integration** — which models, APIs, and routing patterns to use
- **Infrastructure service layers** — OpenRouter, Composio, WorkOS
- **Project structure** — how repos are organised, templates, and scaffolding
- **Git workflow** — branching, commits, PRs, and CI/CD process
- **Production patterns** — rate limiting, retry, logging, health checks
- **Deployment** — Fly.io procedures and configuration
- **Frontend** — React/Next.js templates and component patterns

## Getting Started

1. Start with [`INDEX.md`](INDEX.md) — the navigation guide with priority reading order
2. Read [`git-workflow.md`](git-workflow.md) — our branching and PR process
3. Read [`infrastructure-service-layers.md`](infrastructure-service-layers.md) — the three core service layers
4. Browse [`templates/`](templates/) — reusable project templates

## Credentials & API Keys

This mirror has placeholder values where credentials appear (e.g. `<OPENAI_API_KEY>`).
To get the actual keys for your development environment:

1. Contact your Signal42 project lead
2. Keys will be shared via a secure channel (never committed to repos)
3. Follow the `.env` patterns documented in [`project-structure.md`](project-structure.md)

## Table of Contents

| File | Purpose |
|------|---------|
| `INDEX.md` | Agent navigation guide with priority reading order |
| `model-reference.md` | Current AI model IDs, APIs, pricing |
| `infrastructure-service-layers.md` | OpenRouter, Composio, WorkOS service layers |
| `ai-api-guide.md` | API integration patterns |
| `git-workflow.md` | Branching, commits, PR process |
| `production-patterns.md` | Rate limiting, retry, logging, health checks |
| `project-structure.md` | Standard project layout |
| `frontend-templates-guide.md` | React/Next.js templates, shadcn/ui |
| `deployment/fly-io-deployment.md` | Fly.io deployment procedures |
| `port-registry.json` | All service URLs and ports |

## Contact

- **Jason Liew** — Signal42 founder
- **Tim Hussain** — Technical lead

---

*This mirror is updated automatically. Do not edit files directly — changes will be overwritten on the next sync.*
