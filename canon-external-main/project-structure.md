# Standard Project Structure

This document defines the **mandatory** structure for all new projects in this workspace. Adhering to this structure ensures consistency, portability, and compatibility with our engineering workflow.

**Last Updated:** December 2025

---

## GitHub Repository Policy

| Rule | Requirement |
|------|-------------|
| **Organization** | All repos **MUST** be under `ObjectiveFunction` org |
| **Visibility** | All repos **MUST** be `private` |
| **Personal Repos** | **NEVER** create repos under `timhussain` personal account |

### Creating a New Repo

```bash
# Use the new-project.sh script (recommended)
./new-project.sh my-project github

# Or manually via gh CLI
gh repo create ObjectiveFunction/my-project --private --source=. --remote=origin --push
```

### Checking Repo Location

Before pushing, verify remote points to ObjectiveFunction:
```bash
git remote -v
# Should show: origin https://github.com/ObjectiveFunction/project-name.git
```

---

## Dependency Management

### pyproject.toml (Required)

All Python projects **MUST** use `pyproject.toml` for dependency management. Do not use `requirements.txt` as the primary dependency file.

```toml
[build-system]
requires = ["hatchling"]
build-backend = "hatchling.build"

[project]
name = "my-project"
version = "1.0.0"
requires-python = ">=3.12"
dependencies = [
    "fastapi>=0.115.0",
    "uvicorn[standard]>=0.32.0",
    "pydantic>=2.0.0",
    "pydantic-settings>=2.0.0",
    # Add your dependencies here
]

[project.optional-dependencies]
dev = [
    "pytest>=8.0.0",
    "pytest-asyncio>=1.0.0",
    "ruff>=0.8.0",
    "mypy>=1.13.0",
]

[tool.ruff]
line-length = 100
target-version = "py312"

[tool.ruff.lint]
select = ["E", "F", "I", "W"]

[tool.mypy]
python_version = "3.12"
strict = true

[tool.pytest.ini_options]
asyncio_mode = "auto"
testpaths = ["tests"]
```

### Install Commands

```bash
# Production install
pip install -e .

# Development install (includes dev dependencies)
pip install -e ".[dev]"
```

---

## Environment Configuration

### ENVIRONMENT Variable

All projects must support the `ENVIRONMENT` variable:

| Value | Purpose |
|-------|---------|
| `development` | Local development (default) |
| `staging` | Staging/dev environment |
| `production` | Production environment |

### Environment-Specific Defaults

```python
# app/core/config.py
from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    ENVIRONMENT: str = "development"
    
    @property
    def is_development(self) -> bool:
        return self.ENVIRONMENT == "development"
    
    @property
    def is_production(self) -> bool:
        return self.ENVIRONMENT == "production"
    
    # Environment-specific defaults
    LOG_LEVEL: str = "DEBUG"  # Override: INFO in staging, WARNING in prod
    RATE_LIMIT_ENABLED: bool = False  # Override: True in staging/prod
    DB_ECHO: bool = True  # Override: False in staging/prod
```

### Environment Files

| File | Purpose | Git Status |
|------|---------|------------|
| `.env` | Local development secrets | **gitignored** |
| `.env.local` | Personal overrides | **gitignored** |
| `.env.template` | Example config (no secrets) | **committed** |
| `_canon/.env.master` | Master API keys (admin only) | **gitignored** |

### Setting Up Project Environment

Use the setup script to create a project's `.env` from the master keys:

```bash
# From within a project directory
../_canon/scripts/setup_project_env.sh

# Or specify a project path
_canon/scripts/setup_project_env.sh ./rag-engine
```

This script:
1. Copies API keys from `_canon/.env.master`
2. Merges with project-specific settings from `.env.template`
3. Creates a ready-to-use `.env` file

**First-time setup:** Copy the example and add your keys:
```bash
cp _canon/scripts/env.master.example _canon/.env.master
# Then edit .env.master with your actual API keys
```

**Production secrets:** Use Fly.io secrets, not .env files.

```bash
# Set production secrets
fly secrets set ANTHROPIC_API_KEY=sk-... --app my-app
```

### External Developer Access

The `.env.master` file is **gitignored** and NOT in the repository. External developers will:
- See `.env.template` files (showing what keys are needed)
- NOT see actual API keys in the repo
- Need to either:
  - Use their own API keys (their own OpenAI/Anthropic accounts)
  - Receive keys through a secure channel (1Password, encrypted message)
  - Be granted access to a shared dev key set

This is the correct security model - secrets are never in version control.

---

## Required Files

Every project **MUST** have these files:

### Root Level

| File | Purpose | Template |
|------|---------|----------|
| `AGENTS.md` | AI assistant context | `_canon/templates/AGENTS.md` |
| `DEVLOG.md` | Development state and decisions | `_canon/templates/DEVLOG.md` |
| `TESTING.md` | Test strategy and commands | `_canon/templates/TESTING.md` |
| `CONTRIBUTING.md` | How to contribute | Project-specific |
| `README.md` | Project overview and setup | Project-specific |
| `CHANGELOG.md` | Version history | `_canon/templates/CHANGELOG.md` |
| `docker-compose.yml` | Local development | `_canon/templates/docker-compose.yml` |

### Deployment Files (When Applicable)

| File | Purpose |
|------|---------|
| `fly.toml` | Production Fly.io config |
| `fly.dev.toml` | Dev environment Fly.io config |
| `Dockerfile` | Container definition |

### GitHub Files

| File | Purpose | Template |
|------|---------|----------|
| `.github/workflows/ci.yml` | CI pipeline | `_canon/templates/github-actions/ci-python.yml` |
| `.github/PULL_REQUEST_TEMPLATE.md` | PR template | `_canon/templates/github-actions/PULL_REQUEST_TEMPLATE.md` |

---

## Directory Structure

### Full Project Layout

```text
project-name/
├── .github/
│   ├── workflows/
│   │   └── ci.yml              # CI pipeline
│   └── PULL_REQUEST_TEMPLATE.md
├── backend/
│   ├── app/
│   │   ├── api/                # Route handlers (or routes/)
│   │   │   ├── __init__.py
│   │   │   └── routes.py
│   │   ├── core/               # Core infrastructure
│   │   │   ├── __init__.py
│   │   │   ├── config.py       # Pydantic settings
│   │   │   ├── logging_config.py # Structlog setup
│   │   │   ├── rate_limit.py   # Slowapi config
│   │   │   └── retry.py        # Tenacity retry logic
│   │   ├── middleware/         # Custom middleware
│   │   │   ├── __init__.py
│   │   │   └── request_logging.py
│   │   ├── models/             # Database/Pydantic models
│   │   │   └── __init__.py
│   │   ├── __init__.py
│   │   └── main.py             # FastAPI entry point
│   ├── tests/
│   │   ├── __init__.py
│   │   ├── conftest.py         # Pytest fixtures
│   │   └── test_api.py
│   ├── pyproject.toml          # Dependencies and tools
│   └── Dockerfile
├── frontend/                   # (if applicable)
│   ├── src/
│   ├── package.json
│   └── Dockerfile
├── docs/                       # Project-specific docs
│   └── ...
├── .env.template               # Example config (no secrets)
├── .gitignore
├── AGENTS.md
├── CHANGELOG.md
├── CONTRIBUTING.md
├── DEVLOG.md
├── docker-compose.yml
├── fly.toml
├── fly.dev.toml
├── README.md
└── TESTING.md
```

### Core Directory (`backend/app/core/`)

This directory contains infrastructure code used across the application:

| File | Purpose |
|------|---------|
| `config.py` | Environment-aware settings (Pydantic) |
| `logging_config.py` | Structured logging setup (structlog) |
| `rate_limit.py` | Rate limiting configuration (slowapi) |
| `retry.py` | LLM retry logic (tenacity) |

See `production-patterns.md` for implementation details.

---

## Naming Conventions

| Type | Convention | Example |
|------|------------|---------|
| Directories/Repos | kebab-case | `sales-hunter-tool` |
| Python files | snake_case | `data_processor.py` |
| Python classes | PascalCase | `DataProcessor` |
| Python functions | snake_case | `process_data()` |
| Environment variables | SCREAMING_SNAKE | `DATABASE_URL` |
| API endpoints | kebab-case | `/api/v1/user-profiles` |

---

## Standard Files Content

### README.md

Must contain:
- **Goal:** What does this project do?
- **Quick Start:** How to run with Docker
- **Environment:** What keys are needed in `.env`
- **API Documentation:** Link to `/docs`

### .gitignore

Must include:
```gitignore
# Environment
.env
.env.local
.env.*.local

# Python
__pycache__/
*.py[cod]
.venv/
venv/
*.egg-info/
.mypy_cache/
.ruff_cache/

# IDE
.vscode/
.idea/

# OS
.DS_Store
Thumbs.db

# Testing
.pytest_cache/
.coverage
htmlcov/
```

### .env.template

Example configuration with all keys (no real values):
```bash
# Environment: development | staging | production
ENVIRONMENT=development

# Database
DATABASE_URL=<DATABASE_URL_PLACEHOLDER>

# API Keys (get from provider dashboards)
ANTHROPIC_API_KEY=

# Application
LOG_LEVEL=DEBUG
```

---

## Quick Reference

### Starting a New Project

1. Create repo under ObjectiveFunction
2. Run `../_canon/scaffold_repo.sh` to apply templates
3. Copy CI template: `_canon/templates/github-actions/ci-python.yml`
4. Copy PR template: `_canon/templates/github-actions/PULL_REQUEST_TEMPLATE.md`
5. Create `pyproject.toml` with dependencies
6. Set up `.env.template`
7. Update `AGENTS.md` with project context

### Checking Compliance

```bash
# Required files exist?
ls AGENTS.md DEVLOG.md TESTING.md CONTRIBUTING.md README.md CHANGELOG.md

# pyproject.toml exists?
ls backend/pyproject.toml

# .github setup?
ls .github/workflows/ci.yml .github/PULL_REQUEST_TEMPLATE.md

# .env.template committed?
git ls-files | grep ".env.template"

# .env gitignored?
grep "^\.env$" .gitignore
```

---

## See Also

- `workflow-guide.md` - The AGENTS/DEVLOG/TESTING workflow
- `git-workflow.md` - Git and GitHub processes
- `production-patterns.md` - Code patterns (rate limiting, retry, logging)
- `templates/` - File templates for new projects
