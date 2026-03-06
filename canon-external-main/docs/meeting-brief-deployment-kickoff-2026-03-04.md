# Meeting Brief: Deployment Process Kickoff
**Date:** 4 March 2026
**Attendees:** Tim Hussain, Jason Liew, [contractor team lead]
**Purpose:** Align on how contracted developers will work, deploy, and release across Signal42 products

---

## Context

- We're bringing on a contracted engineering team to build all products through to low alpha
- ~20 products across client work, internal tools, and Signal Corp
- All deployed on Fly.io, all repos in ObjectiveFunction GitHub org
- Timeline: low alpha (March–April) → selected external alpha (April–May) → enterprise readiness (June+)
- The canon (our cross-project standards repo) covers code standards and git workflow well, but was missing the deployment lifecycle — now added

---

## What We've Established

### Already documented in the canon:
- Git branching strategy (feature branches → PR → squash merge to main)
- Commit conventions (conventional commits)
- Code quality standards (rate limiting, health checks, structured logging, retry logic)
- Fly.io deployment commands and infrastructure setup
- Release versioning (semver, changelogs)
- Project structure and naming conventions

### Just added (today):
- **`deployment/deployment-lifecycle.md`** — The full operational workflow:
  - How code moves from developer → PR → merge → auto-deploy
  - Environment strategy: `dev` now, `alpha` when ready for testers, `prod` later
  - CI/CD pipeline templates (GitHub Actions → Fly.io)
  - Fly.io naming convention: `{product}-{service}-{env}`
  - Contractor permissions (can branch + PR, cannot merge or deploy)
  - Rollback procedures
  - Onboarding reading list (~1 hour)

---

## Proposed Workflow for Contractors

```
Contractor creates feature branch
        ↓
Develops locally (Docker Compose)
        ↓
Pushes branch, creates PR
        ↓
CI runs (lint, type check, tests, build)
CodeRabbit reviews automatically
        ↓
Signal42 team reviews + merges (squash)
        ↓
GitHub Actions auto-deploys to dev on Fly.io
        ↓
Verify health check passes
```

**Key principle:** Contractors never deploy directly. Every deployment is triggered by a merge to `main`, which only Signal42 can do.

---

## Discussion Points for Jason

### 1. Who reviews and merges PRs?

**Proposal:** Jason's team designs, Tim's team (or Jason) reviews and merges. But with 20 products and potentially high PR volume, we need to decide:
- Does Jason review all PRs, or do we designate per-product reviewers?
- Do contractors review each other's PRs before Signal42 reviews?
- What's the expected turnaround time on PR reviews? (blocking factor for contractors)

### 2. How do we handle cross-product dependencies?

Several products share infrastructure (databases, CMS, the canon itself). When a change to one product affects another:
- Who is responsible for identifying cross-product impact?
- Do we need integration tests across products, or is per-product CI sufficient for now?

### 3. What does "low alpha" look like per product?

For each product, we should define the minimum bar for "working low alpha":
- Core user flow works end-to-end
- Health check endpoint exists
- Deployed and running on Fly.io dev
- Basic error handling (doesn't crash on bad input)
- Data can be reset (no migration guarantees yet)

**Not required for low alpha:**
- Performance optimisation
- Full test coverage
- Monitoring/alerting
- Documentation beyond AGENTS.md

### 4. Contractor access and onboarding

**Proposed access model:**
| Access | Level |
|--------|-------|
| GitHub repos (assigned) | Write (branch + PR) |
| Fly.io dashboard | None |
| Secrets / API keys | None |
| Dev environment URLs | Read (for testing) |
| Canon repo | Read |
| ClickUp | Task-level (assigned work) |

**Onboarding flow:**
1. Add to GitHub org
2. Assign repos
3. Send canon reading list (~1 hour)
4. First task: get local dev running + submit a trivial PR (proves workflow works)

### 5. Current state cleanup

Before contractors start, we should standardise:

| Task | Status |
|------|--------|
| All repos on GitHub with remotes | ✅ Done (just fixed 3 missing) |
| All repos up to date with main | ✅ Done (just synced everything) |
| Canon pulled and pushed | ✅ Done |
| Signal42 Website committed + pushed | ✅ Done (was 97 uncommitted files) |
| Fly.io app naming standardised | ❌ Inconsistent — needs cleanup |
| deploy-dev.yml workflows added per product | ❌ Missing for most products |
| AGENTS.md current per product | 🟡 Varies |
| Branch protection enabled per repo | 🟡 Varies |

### 6. Fly.io naming cleanup

Current state is inconsistent. Examples of what needs fixing:

| Current Name | Should Be |
|--------------|-----------|
| `staging-signal42-website` | `signal42-website-frontend-dev` |
| `objectivefunction-s42-ops-backend-dev` | `s42-ops-backend-dev` |
| `campaign-lifecycle-intelligence-backend-prod` | `campaign-lifecycle-backend-dev` |
| `changan-audit-backend-prod` | `changan-audit-backend-dev` |

Several apps are named `-prod` but are actually dev/staging instances. This will confuse contractors.

**Recommendation:** Rename before they start, or at minimum document the actual environment each app represents.

### 7. Timeline proposal

| Week | Focus |
|------|-------|
| W/C 4 March | Contractor onboarding, canon reading, local setup, first trivial PRs |
| W/C 11 March | Start feature work across assigned products |
| W/C 25 March | First products reaching low alpha |
| April | Remaining products to low alpha, selected products begin external alpha |
| May | Alpha testing with external clients, iteration |
| June | Enterprise readiness assessment, VC preparation |

---

## Decisions Needed From This Meeting

1. **PR review ownership:** Who reviews what? Turnaround expectations?
2. **Contractor self-review:** Can contractors approve each other, or Signal42 only?
3. **Low alpha definition:** Agree on the minimum bar per product
4. **Product prioritisation:** Which products should reach alpha first? (client-facing vs internal)
5. **Fly.io cleanup:** Do we rename apps now, or document as-is?
6. **Contractor onboarding date:** When do they start? Do we need prep time?
7. **Communication channels:** Slack? ClickUp? How do contractors ask questions?

---

## Action Items (Pre-Meeting Prep)

- [x] Sync all repos to GitHub (done)
- [x] Pull/push canon (done)
- [x] Create deployment-lifecycle.md (done)
- [ ] Jason to review deployment-lifecycle.md before meeting
- [ ] Prepare product prioritisation list
- [ ] List which repos each contractor will work on
- [ ] Set up ClickUp workspace for contractor tasks
