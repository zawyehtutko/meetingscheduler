# Project Context for AI Agents

## Mission
> [One sentence description of what this project does and its primary goal.]

## Architecture
- **Backend**: [e.g., FastAPI, Python 3.12]
- **Database**: [e.g., PostgreSQL, Redis]
- **AI/ML**: [e.g., Claude Sonnet 4.5 via OpenRouter, Pinecone]
- **Auth**: [e.g., WorkOS]
- **External Integrations**: [e.g., Composio for Slack, Gmail, etc.]
- **Infrastructure**: [e.g., Docker Compose, Fly.io]

## Key Files
- `src/main.py`: Entry point for the application.
- `src/core/config.py`: Configuration settings (pydantic).
- `docker-compose.yml`: Service orchestration.
- `.env`: Environment variables (not committed).

## Conventions
- **Code Style**: Python (PEP 8), TypeScript (Prettier).
- **Testing**: `pytest` for backend.
- **Commits**: Conventional Commits (feat:, fix:, docs:).

## Cross-Project References

> These resources live in `_canon/` and apply to all projects:

| Resource | Location | Use When |
|----------|----------|----------|
| **Infrastructure Service Layers** | `_canon/infrastructure-service-layers.md` | **Read first** — OpenRouter, Composio, WorkOS architecture |
| **Current AI Models** | `_canon/model-reference.md` | Choosing or implementing AI models |
| **Prompting Best Practices** | `_canon/prompting-guide.md` | Writing effective prompts |
| **Production Patterns** | `_canon/production-patterns.md` | Rate limiting, retry, logging, health checks |
| **Deployment Guide** | `_canon/deployment/fly-io-deployment.md` | Deploying to Fly.io |
| **Development Process** | `_canon/development/development-process.md` | Session workflow and checklists |
| **Port Registry** | `_canon/port-registry.json` | Finding service URLs and avoiding conflicts |

## Service Layer Quick Reference

| Layer | Service | Use For |
|-------|---------|---------|
| **AI Model Routing** | OpenRouter | All LLM API calls — one key, all models |
| **Tool & API Execution** | Composio | External API integrations (Slack, Gmail, Jira, etc.) |
| **Identity & Access** | WorkOS | Auth, SSO, user management, directory sync |

## Project-Specific Notes
> [Add any unique aspects of this project that agents should know about.]
