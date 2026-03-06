# Changelog — Canon (Cross-Project Standards)

All notable changes to the Canon will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/).

---

## [Unreleased]

## 2026-03-03

### Added
- `infrastructure-service-layers.md` — New service layer architecture document covering OpenRouter (AI model routing), Composio (tool & API execution), and WorkOS (identity & access)
- OpenRouter section in `model-reference.md` with unified API gateway guidance and environment variables
- WorkOS and Composio environment variables to `model-reference.md`
- Service Layer Quick Reference table to `templates/AGENTS.md`

### Changed
- `CLAUDE.md` — Updated reading order and key files to prioritise infrastructure service layers; added rules for OpenRouter, WorkOS, and Composio
- `INDEX.md` — Added `infrastructure-service-layers.md` to Priority 1 (Always Read); updated "integrate an AI API" and "add auth to a tool" scenarios to reflect new service layers; marked legacy files
- `README.md` — Added infrastructure service layers to Quick Start table; updated auth reference to point to WorkOS
- `model-reference.md` — Added OpenRouter as recommended API gateway; restructured API access section with OpenRouter-first, direct providers as legacy
- `templates/AGENTS.md` — Added infrastructure service layers, WorkOS, and Composio to cross-project references; added Auth and External Integrations to architecture section

### Deprecated
- `s42-portal-integration.md` — Custom JWT auth system being replaced by WorkOS for all new projects (deprecation notice added)
- `ai-api-guide.md` — Direct provider SDK patterns superseded by OpenRouter for new projects (notice added); retained as reference for provider-specific features

---

## 2026-02-08

### Added
- Claude Opus 4.6 and GPT-5.3-Codex to `model-reference.md`
- Voyage 4 embedding family to `model-reference.md`
- `one-shot-build-guide.md` — Guide for large autonomous builds

### Changed
- Updated cost tables, decision tree, and deprecated model list in `model-reference.md`

---

## 2026-01-16

### Added
- `voyage-multimodal-3.5` documentation to `model-reference.md`
- `repo-inventory.md` — Workspace-wide repo governance snapshot
- `agent-governance-recommendations.md` — Prioritised cleanup plan

---

## 2025-12-21

### Added
- Gemini 3 Flash to `model-reference.md` and `ai-api-guide.md`
- `frontend-templates-guide.md` and `frontend/react-templates-database.json`

### Changed
- Updated routing examples and cost tiers for Gemini 3 Flash

---

## 2025-12-13

### Added
- `model-reference.md` — Single source of truth for all AI model information
- `production-patterns.md` — Rate limiting, retry, logging, health checks
- `signal-platform-architecture.md` — Unified technical architecture
- `capabilities-brief.md` — Technology capabilities inventory

---

## 2025-10-22

### Added
- Initial Canon structure
- `ai-api-guide.md`, `prompting-guide.md`, `project-structure.md`
- `s42-portal-integration.md`, `git-workflow.md`, `workflow-guide.md`
- Templates: `AGENTS.md`, `DEVLOG.md`, `TESTING.md`, `CHANGELOG.md`
- Deployment guide, Docker guide, development process
