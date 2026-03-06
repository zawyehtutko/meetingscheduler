# Deployment Lifecycle & Environment Strategy

How code moves from a developer's machine to a running environment. This is the operational spine for all Signal42 products.

**Last Updated:** March 2026

---

## Principles

1. **Git is the single source of truth.** Nothing runs anywhere unless it's committed and pushed. No manual `fly deploy` from local machines.
2. **One long-lived branch: `main`.** No `staging`, `develop`, or `release` branches. Environments are deployment targets, not branches.
3. **Feature branches are short-lived.** Branch from main, PR back to main, delete the branch.
4. **Contractors submit PRs. Signal42 team merges.** No direct pushes to `main` by contractors.
5. **Every deployment is traceable.** You can always answer: "What commit is running in this environment?"

---

## Environments

### Phase 1: Low Alpha (March–April 2026)

Every product gets a single environment for internal dogfooding.

| Environment | Purpose | Who Uses It | Deploy Trigger |
|-------------|---------|-------------|----------------|
| `dev` | Internal dogfooding, building, testing | Signal42 team + contractors | Auto-deploy on merge to `main` |

**Naming:** `{product}-{service}-dev` on Fly.io (e.g., `signal-dictation-backend-dev`)

**What "dev" means:** A live, running instance that the team can use and test. Not localhost — a real deployment. But understood to be unstable and subject to breaking changes.

### Phase 2: Alpha (April–May 2026)

Products ready for external testers get a second environment.

| Environment | Purpose | Who Uses It | Deploy Trigger |
|-------------|---------|-------------|----------------|
| `dev` | Internal building and testing | Signal42 team + contractors | Auto-deploy on merge to `main` |
| `alpha` | External testers, client previews | Selected external users | Manual promote from `dev` via git tag |

**Naming:** `{product}-{service}-alpha` on Fly.io

**Promotion flow:**
```
main (commit) → auto-deploy → dev
                                ↓
              git tag v0.x.0 → manual deploy → alpha
```

**Alpha expectations (communicated to testers):**
- Features may be incomplete
- Data may be reset without notice
- Uptime is not guaranteed
- Feedback channels are active (define per product)

### Phase 3: Production (June 2026+)

Full enterprise deployment for paying users.

| Environment | Purpose | Who Uses It | Deploy Trigger |
|-------------|---------|-------------|----------------|
| `dev` | Building and testing | Internal team | Auto-deploy on merge to `main` |
| `staging` | Pre-production validation | Internal QA | Manual promote from `dev` |
| `prod` | Live users | Customers | Manual promote from `staging` via release tag |

**This phase requires:** Monitoring, alerting, incident response, database migration strategy, rollback procedures. These will be documented when Phase 3 begins.

---

## The Development Flow (Day-to-Day for Contractors)

### 1. Pick Up Work

Work is assigned via ClickUp tasks. Each task maps to a feature branch.

### 2. Branch from Main

```bash
git checkout main
git pull origin main
git checkout -b feature/add-user-dashboard
```

### 3. Develop Locally

- Run the product locally using Docker Compose
- Follow the project's `AGENTS.md` for local setup
- Commit often with conventional commit messages

### 4. Push and Create PR

```bash
git push -u origin feature/add-user-dashboard
gh pr create --title "feat: add user dashboard" --body "Description..."
```

### 5. Automated Checks Run

| Check | What It Does | Blocks Merge? |
|-------|-------------|---------------|
| CI (lint, type check, tests) | Validates code quality | Yes |
| CodeRabbit | AI code review | Review, not blocking |
| Build verification | Docker build succeeds | Yes |

### 6. Signal42 Team Reviews and Merges

- Contractors **cannot merge their own PRs**
- Signal42 team member reviews, requests changes if needed, then merges
- Merge strategy: **squash and merge** (clean history)

### 7. Auto-Deploy to Dev

After merge to `main`, GitHub Actions automatically:
1. Builds the Docker image
2. Deploys to the `dev` environment on Fly.io
3. Runs post-deploy health check
4. Reports status back to the commit

### 8. Verify in Dev

The person who merged verifies the deployment is healthy:
```bash
flyctl status --app {product}-{service}-dev
curl https://{product}-{service}-dev.fly.dev/health
```

---

## CI/CD Pipeline (GitHub Actions)

### Standard Workflow: `deploy-dev.yml`

Every product must have this workflow in `.github/workflows/`:

```yaml
name: Deploy to Dev

on:
  push:
    branches: [main]

jobs:
  deploy:
    name: Build & Deploy to Dev
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Setup Fly CLI
        uses: superfly/flyctl-actions/setup-flyctl@master

      - name: Deploy to Fly.io
        run: flyctl deploy --remote-only
        env:
          FLY_API_TOKEN: ${{ secrets.FLY_API_TOKEN }}

      - name: Verify deployment
        run: |
          sleep 10
          curl -f https://${{ vars.FLY_APP_NAME }}.fly.dev/health || exit 1
```

### For Products with Frontend + Backend

```yaml
name: Deploy to Dev

on:
  push:
    branches: [main]

jobs:
  deploy-backend:
    name: Deploy Backend
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: superfly/flyctl-actions/setup-flyctl@master
      - run: flyctl deploy --remote-only --config fly-backend.toml
        env:
          FLY_API_TOKEN: ${{ secrets.FLY_API_TOKEN }}

  deploy-frontend:
    name: Deploy Frontend
    needs: deploy-backend
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: superfly/flyctl-actions/setup-flyctl@master
      - run: flyctl deploy --remote-only --config fly-frontend.toml
        env:
          FLY_API_TOKEN: ${{ secrets.FLY_API_TOKEN }}
```

Frontend deploys **after** backend to ensure API compatibility.

---

## Promoting to Alpha (Phase 2)

When a product is ready for external testers:

### 1. Tag the Release

```bash
git tag -a v0.3.0 -m "Alpha release: user dashboard, API v1, auth flow"
git push origin v0.3.0
```

### 2. GitHub Actions Deploys to Alpha

A separate workflow triggers on version tags:

```yaml
name: Deploy to Alpha

on:
  push:
    tags: ['v*']

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: superfly/flyctl-actions/setup-flyctl@master
      - run: flyctl deploy --remote-only --config fly-alpha.toml
        env:
          FLY_API_TOKEN: ${{ secrets.FLY_API_TOKEN }}
```

### 3. Separate Fly.io App + Config

Alpha gets its own `fly-alpha.toml` with:
- Different app name (`{product}-{service}-alpha`)
- Its own database (separate from dev)
- Its own secrets
- Potentially different resource allocation

---

## Rollback Procedures

### Dev Environment (Quick)

```bash
# Find the last working deployment
fly releases --app {product}-{service}-dev

# Rollback to previous version
fly deploy --image {previous-image} --app {product}-{service}-dev
```

Or revert the commit and let CI redeploy:

```bash
git revert HEAD
git push origin main
# CI auto-deploys the reverted state
```

### Alpha Environment

Alpha only deploys on tags, so rollback means redeploying the previous tag:

```bash
# List recent tags
git tag --sort=-creatordate | head -5

# Checkout previous tag and deploy
git checkout v0.2.0
fly deploy --remote-only --config fly-alpha.toml
git checkout main
```

---

## Fly.io App Naming Convention

### Format

```
{product}-{service}-{environment}
```

### Components

| Component | Values | Examples |
|-----------|--------|---------|
| `product` | Repo/product name (kebab-case) | `signal-dictation`, `s42-ops-agent` |
| `service` | Service role | `backend`, `frontend`, `worker`, `db` |
| `environment` | Deployment target | `dev`, `alpha`, `prod` |

### Examples

| App Name | What It Is |
|----------|-----------|
| `signal-dictation-backend-dev` | Dictation backend, internal testing |
| `signal-dictation-backend-alpha` | Dictation backend, external testers |
| `s42-ops-frontend-dev` | Ops agent frontend, internal |
| `campaign-lifecycle-backend-dev` | Campaign tool backend, internal |

### Shared Infrastructure

| App Name | What It Is |
|----------|-----------|
| `s42-db-dev` | Shared PostgreSQL for dev |
| `s42-db-alpha` | Shared PostgreSQL for alpha |
| `signal42-cms` | Payload CMS (shared across website products) |

---

## Secrets Management

### Per-Environment Secrets

Each environment has its own secrets. Never share secrets across environments.

```bash
# Dev secrets
flyctl secrets set --app {product}-backend-dev \
  DATABASE_URL="postgres://..." \
  OPENAI_API_KEY="sk-..."

# Alpha secrets (different!)
flyctl secrets set --app {product}-backend-alpha \
  DATABASE_URL="postgres://..." \
  OPENAI_API_KEY="sk-..."
```

### GitHub Actions Secrets

Store the Fly.io deploy token at the **organisation level** so all repos can deploy:

| Secret | Scope | Purpose |
|--------|-------|---------|
| `FLY_API_TOKEN` | Organisation | Fly.io deployment authentication |

### Who Can Manage Secrets

| Action | Who |
|--------|-----|
| View secret names | Signal42 team |
| Set/update secrets | Signal42 team only |
| Request new secret | Contractors via PR (add to `.env.template`) |

**Contractors never handle production secrets directly.** They add variables to `.env.template` with placeholder values, and Signal42 team sets the real values in Fly.io.

---

## Contractor Permissions

### What Contractors Can Do

- Create branches from `main`
- Push to their own feature branches
- Create pull requests
- Comment on PRs and issues
- View CI/CD logs for their PRs
- Access `dev` environment URLs for testing

### What Contractors Cannot Do

- Push directly to `main`
- Merge pull requests
- Access Fly.io dashboard or secrets
- Deploy to any environment
- Create or delete Fly.io apps
- Access `.env.master` or production credentials

### Access Setup (Per Contractor)

1. Add to `ObjectiveFunction` GitHub org with **write** access to assigned repos
2. Share `dev` environment URLs
3. Provide project `AGENTS.md` and canon reading list
4. No Fly.io account access needed

---

## Onboarding Reading Order (For Contractors)

Contractors should read these canon docs in this order:

| Order | Document | Time | What They Learn |
|-------|----------|------|-----------------|
| 1 | `git-workflow.md` | 10 min | How to branch, commit, PR |
| 2 | `project-structure.md` | 10 min | How repos are organised |
| 3 | `production-patterns.md` | 15 min | Code quality standards |
| 4 | `deployment-lifecycle.md` (this doc) | 10 min | How code gets deployed |
| 5 | `release-versioning.md` | 5 min | CHANGELOG, versioning |
| 6 | Project `AGENTS.md` | 10 min | Project-specific context |

Total: ~1 hour of reading before first commit.

---

## Migration: Cleaning Up Current State

Several products currently have inconsistent naming or manual deployments. As contractors come on board, standardise each product:

### Checklist Per Product

- [ ] Fly.io app name follows `{product}-{service}-{env}` convention
- [ ] `fly.toml` has correct app name
- [ ] `.github/workflows/deploy-dev.yml` exists and triggers on `main`
- [ ] No stale branches (delete merged feature branches)
- [ ] `AGENTS.md` is current
- [ ] `.env.template` exists with all required variables
- [ ] Health check endpoint exists (`/health`)
- [ ] `CHANGELOG.md` exists (can be empty `[Unreleased]`)

---

## Quick Reference

### "I merged a PR. What happens next?"

1. GitHub Actions builds and deploys to dev automatically
2. Check deployment: `fly status --app {product}-{service}-dev`
3. Verify health: `curl https://{product}-{service}-dev.fly.dev/health`
4. If broken: revert the commit, CI redeploys clean state

### "We want external testers on this product."

1. Create `fly-alpha.toml` with alpha app name
2. Create alpha Fly.io app and set secrets
3. Add `deploy-alpha.yml` workflow (triggers on tags)
4. Tag a release: `git tag -a v0.1.0 -m "First alpha"`
5. Share alpha URL with testers

### "Something is broken in dev."

1. Check logs: `fly logs --app {product}-{service}-dev`
2. If bad merge: `git revert HEAD && git push` (CI redeploys)
3. If infra issue: `fly apps restart {product}-{service}-dev`
4. If data issue: Check database, may need manual fix

---

## See Also

- `git-workflow.md` — Branching and PR process
- `release-versioning.md` — Versioning and changelogs
- `deployment/fly-io-deployment.md` — Fly.io commands and infrastructure setup
- `production-patterns.md` — Code quality standards
- `development/docker-guide.md` — Local development with Docker
