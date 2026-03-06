# Release & Versioning Guide

This document defines how we version releases and communicate changes at S42 Labs.

**Last Updated:** December 2025

---

## Semantic Versioning

We use [Semantic Versioning](https://semver.org/) (SemVer) for all projects.

### Format

```
MAJOR.MINOR.PATCH
```

| Component | When to Increment | Example |
|-----------|-------------------|---------|
| **MAJOR** | Breaking changes (API incompatible) | `1.0.0` → `2.0.0` |
| **MINOR** | New features (backwards compatible) | `1.0.0` → `1.1.0` |
| **PATCH** | Bug fixes (backwards compatible) | `1.0.0` → `1.0.1` |

### Pre-release Versions

Use `0.x.y` until the first stable release:
- `0.1.0` - Initial development
- `0.2.0` - Major feature additions during development
- `1.0.0` - First stable, production-ready release

---

## What Constitutes a Breaking Change

### Breaking Changes (Require MAJOR Bump)

| Change Type | Example |
|-------------|---------|
| Removing endpoint | `DELETE /api/v1/old-endpoint` |
| Renaming endpoint | `/evaluate` → `/assess` |
| Changing required parameters | Adding new required field |
| Removing response fields | Removing `user.email` from response |
| Changing authentication | Bearer token → API key |
| Changing request format | JSON body → form data |
| Changing response format | JSON → XML |

### Non-Breaking Changes (MINOR or PATCH)

| Change Type | Version | Example |
|-------------|---------|---------|
| Adding new endpoint | MINOR | `POST /api/v1/new-feature` |
| Adding optional parameter | MINOR | New `?filter=` query param |
| Adding response field | MINOR | New `user.avatar` in response |
| Fixing bug | PATCH | Correct calculation error |
| Performance improvement | PATCH | Faster response time |
| Internal refactoring | PATCH | Code cleanup, no API change |

---

## CHANGELOG.md Format

We follow [Keep a Changelog](https://keepachangelog.com/) format.

### Structure

```markdown
# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/),
and this project adheres to [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added
- New feature description

### Changed
- Changes to existing functionality

### Deprecated
- Features to be removed in future versions

### Removed
- Removed features

### Fixed
- Bug fixes

### Security
- Security vulnerability fixes

## [1.1.0] - 2025-01-20

### Added
- Rate limiting for all API endpoints
- LLM retry logic with exponential backoff

### Fixed
- Timeout handling in evaluation endpoint

## [1.0.0] - 2025-01-15

### Added
- Initial release
- Persona evaluation endpoint
- Multi-persona synthesis
```

### Section Guidelines

| Section | Use For |
|---------|---------|
| **Added** | New features, endpoints, functionality |
| **Changed** | Changes to existing features |
| **Deprecated** | Features marked for future removal |
| **Removed** | Features removed in this version |
| **Fixed** | Bug fixes |
| **Security** | Security patches and fixes |

### Writing Good Entries

**Do:**
- Start with verb (Add, Fix, Update, Remove)
- Be specific about what changed
- Reference issue/PR numbers when relevant
- Write for users, not developers

**Don't:**
- Include internal refactoring (unless it affects users)
- Use technical jargon unnecessarily
- Write vague entries like "Various fixes"

**Examples:**

```markdown
# Good
- Add rate limiting to API endpoints (10 requests/minute for AI endpoints)
- Fix timeout handling when LLM provider is slow (#42)
- Remove deprecated `/api/legacy` endpoint

# Bad
- Fixed stuff
- Updated code
- Misc improvements
```

---

## When to Update CHANGELOG

### Every PR That Affects Users

If your PR:
- Adds a feature → Add entry under `[Unreleased] > Added`
- Fixes a bug → Add entry under `[Unreleased] > Fixed`
- Changes behaviour → Add entry under `[Unreleased] > Changed`
- Removes functionality → Add entry under `[Unreleased] > Removed`

### Skip CHANGELOG For

- Internal refactoring (no user-visible change)
- Documentation updates
- Test additions
- CI/CD changes
- Dependency updates (unless they change behaviour)

### Contractor Guidance

**When you submit a PR:**

1. Check if your change is user-facing
2. If yes, add an entry to `[Unreleased]` section
3. Use the appropriate subsection (Added, Fixed, etc.)
4. Keep entries concise but specific

**Example PR with changelog:**

```markdown
## What this PR does
Adds rate limiting to prevent API abuse.

## Changelog entry added
- Add rate limiting to API endpoints (10/min for AI, 100/min for reads)
```

---

## GitHub Releases

### When to Create a Release

Create a GitHub release when deploying to production with version-worthy changes.

### Tag Format

```
v1.0.0
```

Always prefix with `v`.

### Release Process

1. **Update CHANGELOG.md**
   - Move entries from `[Unreleased]` to new version section
   - Add date: `## [1.1.0] - 2025-01-20`

2. **Update version in code**
   ```python
   # app/main.py or pyproject.toml
   version = "1.1.0"
   ```

3. **Create and push tag**
   ```bash
   git tag v1.1.0
   git push origin v1.1.0
   ```

4. **Create GitHub release**
   ```bash
   gh release create v1.1.0 \
     --title "v1.1.0" \
     --notes-file RELEASE_NOTES.md
   ```

5. **Deploy to production**

### Release Notes Template

```markdown
## What's New

### Features
- Rate limiting for API endpoints
- LLM retry logic with fallback

### Fixes
- Timeout handling in evaluation endpoint

### Breaking Changes
None in this release.

## Upgrade Notes
No special steps required.

## Full Changelog
See [CHANGELOG.md](./CHANGELOG.md) for complete details.
```

---

## Version Locations

Keep version in sync across these locations:

| Location | Example |
|----------|---------|
| `pyproject.toml` | `version = "1.1.0"` |
| `app/main.py` (FastAPI) | `version="1.1.0"` in app definition |
| Git tag | `v1.1.0` |
| GitHub release | `v1.1.0` |
| CHANGELOG.md | `## [1.1.0] - 2025-01-20` |

### Checking Current Version

```bash
# From pyproject.toml
grep "version" pyproject.toml

# From git tags
git describe --tags --abbrev=0

# Latest GitHub release
gh release list --limit 1
```

---

## Contractor Summary

### Your Responsibilities

1. **Update CHANGELOG.md** for user-facing changes
2. **Add entries to `[Unreleased]`** section
3. **Use correct subsection** (Added, Fixed, Changed, etc.)
4. **Write clear, specific entries**

### Founders Handle

- Version number decisions
- Moving entries from Unreleased to versioned section
- Creating git tags
- Publishing GitHub releases
- Production deployments

### Quick Checklist

Before submitting PR:
- [ ] Is this change user-facing?
- [ ] If yes, did I add CHANGELOG entry?
- [ ] Is the entry in the correct section?
- [ ] Is the entry clear and specific?

---

## See Also

- `git-workflow.md` - PR process and branch naming
- `production-patterns.md` - Code patterns and standards
- `templates/CHANGELOG.md` - Starter template for new projects

