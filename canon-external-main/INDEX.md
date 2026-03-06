# Canon Index - Agent Reading Guide

**Purpose:** This index tells AI agents how to navigate the Canon efficiently.

**Last Updated:** March 2026

---

## START HERE

If you're an AI agent reading this Canon for the first time, follow this reading order:

### Priority 0: CHECK FIRST (Blockers)

| File | Purpose | When |
|------|---------|------|
| **`BUGS.md`** | **Cross-project issues & blockers** | **Before ANY deployment or git operations** |

### Priority 1: Always Read (Core Standards)

| File | Purpose | When |
|------|---------|------|
| `README.md` | Overview of Canon structure | Always |
| `infrastructure-service-layers.md` | **Service layer architecture (OpenRouter, Composio, WorkOS)** | **Any new project, AI integration, auth, or external API work** |
| `model-reference.md` | Current AI model IDs and APIs | Any AI integration |
| `git-workflow.md` | Git branching, commits, PR process | Any code changes |
| `workflow-guide.md` | Three-file workflow system | New repos, onboarding |
| `project-structure.md` | Standard project layout | New repos |

### Priority 2: Task-Specific

| File | Purpose | When |
|------|---------|------|
| `one-shot-build-guide.md` | Preparing prompts for large autonomous builds | One-shot websites, MVPs, full products |
| `frontend-templates-guide.md` | React/Next.js templates & components | Building any frontend |
| `production-patterns.md` | Rate limiting, retry, logging patterns | Building production features |
| `release-versioning.md` | Semantic versioning, changelog format | Preparing releases |
| `s42-portal-integration.md` | Legacy S42 Portal auth (**being replaced by WorkOS — see infrastructure-service-layers.md**) | Reference only |
| `ai-api-guide.md` | Provider-specific API patterns (**new projects should use OpenRouter — see infrastructure-service-layers.md**) | Reference for provider-specific features |
| `prompting-guide.md` | Prompt engineering patterns | Optimizing AI interactions |
| `deployment/deployment-lifecycle.md` | **How code moves through environments, contractor workflow, CI/CD** | Any deployment, onboarding, environment questions |
| `deployment/fly-io-deployment.md` | Fly.io commands and infrastructure setup | Deploying to Fly.io |
| `development/development-process.md` | Coding session workflow | Development sessions |
| `development/docker-guide.md` | Docker/port management | Local development |
| `repo-inventory.md` | Workspace-wide repo sync/governance snapshot | Admin and portfolio review |
| `agent-governance-recommendations.md` | Prioritized cleanup plan for agent operations | Standardizing repo agent setup |

### Priority 3: Reference (As Needed)

| File | Purpose | When |
|------|---------|------|
| `port-registry.json` | Service URLs and ports | Finding where services run |
| `frontend/react-templates-database.json` | Full searchable template database | Finding specific templates |
| `bug-tracking-template.md` | Bug documentation format | Tracking bugs |
| `templates/*` | Repo scaffolding templates | Creating new repos |
| `templates/github-actions/*` | CI/CD templates | Setting up pipelines |

---

## File Descriptions

### Root Files

| File | Description |
|------|-------------|
| **`BUGS.md`** | **CRITICAL: Cross-project blockers and open issues - CHECK BEFORE DEPLOYING** |
| `README.md` | Canon overview, structure explanation, philosophy |
| `INDEX.md` | This file - agent navigation guide |
| `CHANGELOG.md` | Canon version history and notable changes |
| `infrastructure-service-layers.md` | **Service layer architecture: OpenRouter (AI routing), Composio (tool execution), WorkOS (identity & access)** |
| `git-workflow.md` | **Git branching, commits, PR process, CodeRabbit** |
| `production-patterns.md` | **Rate limiting, retry logic, logging, health checks, API versioning** |
| `release-versioning.md` | **Semantic versioning, changelog format, release process** |
| `model-reference.md` | **Single source of truth** for all AI models, IDs, pricing |
| `s42-portal-integration.md` | How tools integrate with S42 Portal auth |
| `ai-api-guide.md` | Comprehensive API integration patterns (OpenAI, Anthropic, Google) |
| `prompting-guide.md` | GPT-5.x prompting best practices |
| `project-structure.md` | Standard project directory layout, pyproject.toml, GitHub policy |
| `workflow-guide.md` | AGENTS.md / DEVLOG.md / TESTING.md workflow |
| `frontend-templates-guide.md` | **React/Next.js templates, shadcn/ui, component libraries** |
| `bug-tracking-template.md` | Bug report format with 3-attempt rule |
| `port-registry.json` | All project ports and URLs |
| `one-shot-build-guide.md` | **Preparing and prompting large autonomous builds (Opus 4.6+)** |
| `scaffold_repo.sh` | Script to apply templates to new repos |
| `repo-inventory.md` | Workspace-wide inventory of git sync and governance coverage |
| `agent-governance-recommendations.md` | Recommended operating model for AGENTS/CLAUDE and repo governance |

### `/deployment/`

| File | Description |
|------|-------------|
| `deployment-lifecycle.md` | **Deployment lifecycle, environment strategy, contractor workflow, CI/CD pipelines** |
| `fly-io-deployment.md` | Fly.io commands, infrastructure setup, secrets management |

### `/frontend/`

| File | Description |
|------|-------------|
| `react-templates-database.json` | **Full searchable database** of 35+ React/Next.js templates and component libraries with project recommendations |

### `/development/`

| File | Description |
|------|-------------|
| `development-process.md` | AI-assisted coding session workflow |
| `docker-guide.md` | Docker setup, port isolation, common commands |

### `/templates/`

| File | Description |
|------|-------------|
| `AGENTS.md` | Project context template for AI agents |
| `DEVLOG.md` | Development log template |
| `TESTING.md` | Testing verification template |
| `CHANGELOG.md` | Changelog template (Keep a Changelog format) |
| `docker-compose.yml` | Base Docker Compose template |

### `/templates/github-actions/`

| File | Description |
|------|-------------|
| `ci-python.yml` | Python CI template (ruff, mypy, pytest) |
| `ci-markdown.yml` | Markdown CI template (link validation) |
| `PULL_REQUEST_TEMPLATE.md` | Standard PR template |

### `/scripts/`

| File | Description |
|------|-------------|
| `assign_port.py` | Assigns unique ports to projects |

---

## Common Scenarios

### "I'm running a large one-shot build"

1. Read `one-shot-build-guide.md` → Full checklist and principles
2. Run the document prep agent to process source material into `_prepared/`
3. Ensure target project has an `AGENTS.md` with brand system and architecture
4. Set up hooks: Stop hook (prevents finishing without working build)
5. Set up skills: `/validate` for checkpoint testing
6. Run `/review-build-prompt` on your prompt (global skill)
7. Launch build in Act Mode

### "I'm onboarding as a new developer/contractor"

1. Read `deployment/deployment-lifecycle.md` → Onboarding reading order (starts here)
2. Read `git-workflow.md` → How to branch, commit, PR
3. Read `project-structure.md` → How repos are organised
4. Read `production-patterns.md` → Code quality standards
5. Read `release-versioning.md` → CHANGELOG and versioning
6. Read your assigned project's `AGENTS.md` → Project-specific context
7. Get local dev running with Docker Compose
8. Submit a trivial PR to prove the workflow works

### "I need to set up a new repo"

1. Read `project-structure.md` → Standard layout + GitHub policy
2. Read `workflow-guide.md` → The three-file system
3. Run `./scaffold_repo.sh` → Apply templates
4. Copy `templates/github-actions/ci-python.yml` → Set up CI
5. Copy `templates/github-actions/PULL_REQUEST_TEMPLATE.md` → PR template
6. Copy `templates/CHANGELOG.md` → Start changelog
7. Check `port-registry.json` → Avoid port conflicts

### "I need to set up CI for a new project"

1. Copy `templates/github-actions/ci-python.yml` to `.github/workflows/ci.yml`
2. Adjust `working-directory` if needed
3. Add environment variables for tests
4. Copy `templates/github-actions/PULL_REQUEST_TEMPLATE.md` to `.github/`

### "I need to add rate limiting"

1. Read `production-patterns.md` → Rate Limiting section
2. Add `slowapi` to dependencies
3. Create `app/core/rate_limit.py` following the pattern
4. Add rate limiter to FastAPI app
5. Apply decorators to routes

### "I need to add auth to a new tool"

1. Read `infrastructure-service-layers.md` → **Use WorkOS for all new auth implementations**
2. Use WorkOS SDKs for SSO, user management, and directory sync
3. Reference `s42-portal-integration.md` → Only for legacy tools still on the old s42-login system

### "I need to integrate an AI API"

1. Read `infrastructure-service-layers.md` → **Use OpenRouter for all new AI integrations**
2. Read `model-reference.md` → Get current model IDs and capabilities
3. Read `production-patterns.md` → Retry logic and rate limiting
4. Read `prompting-guide.md` → Optimize prompts
5. Reference `ai-api-guide.md` → Only if you need provider-specific features not available via OpenRouter

### "I need to build a frontend"

1. Read `frontend-templates-guide.md` → Standard templates and components
2. Check `frontend/react-templates-database.json` → Full searchable database
3. Always use shadcn/ui as foundation
4. For AI chat → Use Assistant UI
5. For dashboards → Use Shadcn Admin + Tremor
6. For SaaS → Use Next.js SaaS Starter

### "I need to deploy to production"

1. Check `BUGS.md` → Any blockers?
2. Read `deployment/fly-io-deployment.md` → Deployment guide
3. Check `model-reference.md` → Verify production model choices
4. Update `CHANGELOG.md` → Document changes
5. Follow `release-versioning.md` → Version and tag

### "I'm starting a development session"

1. Read `development/development-process.md` → Session workflow
2. Check `port-registry.json` → Find service URLs
3. Read `development/docker-guide.md` → Docker commands
4. Read `git-workflow.md` → Branching and commits

### "I'm preparing a release"

1. Read `release-versioning.md` → Versioning rules
2. Update `CHANGELOG.md` → Move entries from Unreleased
3. Update version in `pyproject.toml` and `main.py`
4. Create git tag
5. Create GitHub release

### "I found a bug"

1. Read `bug-tracking-template.md` → Documentation format
2. Follow the 3-attempt rule before searching web

---

## Important Rules

1. **Model Information:** Always get model IDs from `model-reference.md` - never embed model info in other documents
2. **No Duplicates:** If content exists in one file, reference it - don't copy it
3. **Update Dates:** When updating any file, update the "Last Updated" date
4. **Canon vs Repo:** Cross-project standards go in Canon; project-specific details go in the repo
5. **Templates:** Use templates from `templates/` when starting new projects

---

## Maintenance

This Canon should be reviewed and updated:

- **Monthly:** Check model-reference.md for new model releases
- **Weekly:** Refresh `repo-inventory.md` and review `agent-governance-recommendations.md` action status
- **Quarterly:** Review all guides for accuracy
- **On Major Changes:** Update affected guides immediately
- **After Engineering Phases:** Document new patterns in production-patterns.md

**Last Full Review:** March 2026
