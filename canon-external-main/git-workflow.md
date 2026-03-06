# Git Workflow Guide

This document defines how we use Git and GitHub at S42 Labs. All contributors (including contractors) must follow these standards.

**Last Updated:** December 2025

---

## Branching Strategy

### Protected Branches

| Branch | Purpose | Protection |
|--------|---------|------------|
| `main` | Production-ready code | PR required, CI must pass, admin merge only |

**Rule:** Never commit directly to `main`. All changes go through pull requests.

### Branch Naming

Use prefixes to indicate the type of work:

| Prefix | Use For | Example |
|--------|---------|---------|
| `feature/` | New features | `feature/add-persona-export` |
| `fix/` | Bug fixes | `fix/evaluation-timeout` |
| `refactor/` | Code restructuring | `refactor/graph-state` |
| `docs/` | Documentation only | `docs/update-api-guide` |
| `chore/` | Maintenance tasks | `chore/update-dependencies` |

**Format:** `prefix/short-description` (lowercase, hyphens, no spaces)

### Creating a Branch

```bash
# Always start from latest main
git checkout main
git pull origin main

# Create your branch
git checkout -b feature/my-feature
```

---

## Commit Messages

### Format

```
Short summary (50 chars max)

Longer description if needed. Wrap at 72 characters.
Explain what and why, not how.

Refs #123 (optional issue reference)
```

### Rules

1. **First line:** Imperative mood, max 50 characters
   - Good: `Add rate limiting to API endpoints`
   - Bad: `Added rate limiting` / `Adding rate limiting`

2. **Blank line** between summary and body

3. **Body (optional):** Explain context, motivation, trade-offs

4. **References:** Link issues with `Refs #123` or `Fixes #123`

### Examples

**Simple change:**
```
Fix timeout in evaluation endpoint
```

**Complex change:**
```
Add LLM retry logic with exponential backoff

Implements retry decorator for all LLM calls to handle transient
failures. Retries on 429 (rate limit), 500-504 (server errors),
and timeouts. Uses exponential backoff from 2s to 10s.

Does NOT retry on 400/401/404 as these indicate permanent errors.

Refs #42
```

**Breaking change:**
```
Move API routes to /api/v1/ prefix

BREAKING CHANGE: All API endpoints now require /api/v1/ prefix.
Health endpoints remain at root level.

Migration:
- POST /api/evaluate -> POST /api/v1/evaluate
- GET /api/personas -> GET /api/v1/personas
```

---

## Pull Request Process

### 1. Create the PR

```bash
# Push your branch
git push -u origin feature/my-feature

# Create PR via CLI (recommended)
gh pr create --title "feat: Add my feature" --body "Description here"

# Or use GitHub web interface
```

### 2. Fill Out the PR Template

Every PR must include:

- **What this PR does:** Brief description of changes
- **How to test:** Steps to verify the changes work
- **Checklist:** Confirm tests pass, docs updated, no secrets committed

### 3. Wait for Automated Checks

| Check | What It Does | Must Pass? |
|-------|--------------|------------|
| **CI** | Runs linting, type checking, tests | Yes |
| **CodeRabbit** | AI-powered code review | Review comments |

**Do not merge** until CI passes.

### 4. Address CodeRabbit Feedback

CodeRabbit provides automated code review. How to handle:

| Feedback Type | Action |
|---------------|--------|
| **Security issues** | Fix immediately |
| **Bugs/errors** | Fix before merge |
| **Best practices** | Fix if reasonable effort |
| **Nitpicks/style** | Note in PR, fix if quick |
| **False positives** | Explain why you're ignoring |

Comment on feedback you're intentionally not addressing so reviewers understand.

### 5. Request Human Review (When Available)

For significant changes, request review from team members. For solo work or time-sensitive PRs, proceed after CI + CodeRabbit pass.

### 6. Merge

**Merge strategy:** Squash and merge (combines all commits into one)

```bash
# Via CLI
gh pr merge --squash --delete-branch

# Or via GitHub web interface: "Squash and merge" button
```

The feature branch is automatically deleted after merge.

### 7. Sync Local

```bash
git checkout main
git pull origin main
```

---

## Code Review Expectations

### What Reviewers Look For

1. **Correctness:** Does the code do what it claims?
2. **Security:** No secrets, proper auth, input validation
3. **Performance:** No obvious inefficiencies
4. **Maintainability:** Clear code, good naming, appropriate comments
5. **Tests:** New features have tests, bug fixes have regression tests
6. **Documentation:** README/docs updated if behaviour changes

### As a PR Author

- Keep PRs focused (one feature/fix per PR)
- Write clear descriptions
- Respond to feedback promptly
- Don't take feedback personally

### As a Reviewer

- Be constructive, not critical
- Explain the "why" behind suggestions
- Approve when ready, don't block on nitpicks
- Use "Request changes" only for blocking issues

---

## Branch Protection Rules

### What's Enforced

| Rule | Setting |
|------|---------|
| Require pull request | Yes |
| Require CI to pass | Yes |
| Require CodeRabbit review | Yes (informational) |
| Require approval | When team available |
| Allow force push | No |
| Allow deletion | No |

### Emergency Bypass

In emergencies (production down, security issue), admins can bypass protection:

```bash
gh pr merge --admin --squash
```

**Always:** Document why bypass was needed in the PR description.

---

## Quick Reference

### Daily Workflow

```bash
# Start of day: sync main
git checkout main && git pull

# Start work: create branch
git checkout -b feature/my-feature

# Work: commit often
git add . && git commit -m "Add feature component"

# End of work: push
git push -u origin feature/my-feature

# Ready for review: create PR
gh pr create

# After merge: clean up
git checkout main && git pull
git branch -d feature/my-feature  # delete local branch
```

### Common Commands

```bash
# Check current branch
git branch

# See recent commits
git log --oneline -10

# Check PR status
gh pr status

# View PR checks
gh pr checks

# Merge PR (after approval)
gh pr merge --squash --delete-branch
```

---

## See Also

- `CONTRIBUTING.md` in each repo for project-specific guidelines
- `production-patterns.md` for code standards
- `release-versioning.md` for release process

