# Testing & Verification

## Quick Start
```bash
# Command to start the entire stack
docker-compose up --build
```

## Verification Scripts

### 1. Health Check
```bash
curl http://localhost:8000/health
# Expected: {"status": "ok"}
```

### 2. Core Feature Test
```bash
# [Command to test main functionality]
```

### 3. Automated Tests
```bash
# Run unit tests
pytest
```
