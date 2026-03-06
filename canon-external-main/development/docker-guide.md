# Docker Development Guide

This guide establishes the standard for local development using Docker across all projects.

## Core Principles

1.  **Port Isolation**: Every project must be able to run simultaneously without port conflicts.
2.  **Environment Parity**: Local Docker environments should mirror production as closely as possible.
3.  **Standard Configuration**: All projects use a consistent `docker-compose.yml` structure.

## Port Management Strategy

To avoid "Port 3000" conflicts when running multiple projects, we use environment variables to dynamically assign host ports.

### 1. The `.env` File
Every project must have a `.env` file (git-ignored) created from a `.env.template`. This file **MUST** define a `PORT` variable.

**Example `.env`:**
```bash
# Application Port (Change this if running multiple apps!)
PORT=3000

# Database Port (Optional, if exposing DB to host)
DB_PORT=5432
```

### 2. The `docker-compose.yml`
Map the host port (from `.env`) to the container's internal port (usually fixed).

**Example:**
```yaml
services:
  app:
    build: .
    ports:
      - "${PORT}:3000"  # Maps host $PORT to container 3000
    env_file:
      - .env
```

### 3. Workflow
1.  Clone the repo.
2.  `cp .env.template .env`
3.  Edit `.env`: Set `PORT` to a unique value (e.g., 3001, 3002) if 3000 is taken.
4.  `docker-compose up`

## Network Isolation

Docker Compose automatically creates a default network for each project (based on the directory name). This ensures that:
- Service names (e.g., `db`, `redis`) are unique *within* the project's network.
- You can have a `db` service in Project A and a `db` service in Project B running simultaneously without conflict, as long as they don't bind to the same *host* port.

## Common Commands

```bash
# Start services (detached)
docker-compose up -d

# View logs
docker-compose logs -f

# Rebuild containers
docker-compose up -d --build

# Stop services
docker-compose down
```
