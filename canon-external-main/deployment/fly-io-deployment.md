# Fly.io Deployment Guide

Complete guide for deploying applications to Fly.io with Docker.

## Prerequisites

### Install Fly CLI
```bash
# macOS
brew install flyctl

# Verify installation
flyctl version
```

### Login to Fly.io
```bash
flyctl auth login
flyctl auth whoami  # Verify
```

## Pre-Deployment Checklist

### Local Docker Testing
- [ ] Docker Desktop running: `docker info`
- [ ] Environment file exists: `cp env.template .env`
- [ ] Docker build succeeds: `docker-compose build`
- [ ] Services start locally: `docker-compose up -d`
- [ ] Health checks pass: `curl http://localhost:8001/health`
- [ ] Test core workflows (upload, process, etc.)

## Infrastructure Setup (One-Time)

### 1. Create PostgreSQL Database
```bash
flyctl postgres create \
  --name [app]-db-prod \
  --region ams \
  --initial-cluster-size 1 \
  --vm-size shared-cpu-1x \
  --volume-size 10
```
**Save the connection string!**

### 2. Create Redis Instance
```bash
flyctl redis create \
  --name [app]-redis-prod \
  --region ams \
  --plan Free
```
**Save the connection string!**

### 3. Create Storage Volumes (if needed)
```bash
flyctl volumes create data_storage \
  --region ams \
  --size 10 \
  --yes
```

## App Configuration

### Verify fly.toml Files
Ensure each service has a `fly.toml` with:
- Correct app name (following `[repo]-[service]-[env]` convention)
- Correct region (match database/Redis)
- Health check endpoint
- Port configuration

### Naming Convention
To ensure isolation across multiple projects and environments, strictly follow this naming convention for Fly.io apps:

`[repo-name]-[service]-[environment]`

**Examples:**
- `doc-ingestion-backend-staging`
- `doc-ingestion-worker-prod`
- `onetag-api-staging`

**Why?** Fly.io app names are globally unique. This pattern prevents collisions and makes it obvious which repo and environment an app belongs to.

### Set Secrets
```bash
# Backend secrets
flyctl secrets set \
  --app [app]-backend-prod \
  OPENAI_API_KEY="sk-..." \
  ANTHROPIC_API_KEY="sk-ant-..." \
  DATABASE_URL="postgres://..." \
  REDIS_URL="<REDIS_URL_PLACEHOLDER>"

# Worker secrets (if separate app)
flyctl secrets set \
  --app [app]-worker-prod \
  OPENAI_API_KEY="sk-..." \
  DATABASE_URL="postgres://..." \
  REDIS_URL="<REDIS_URL_PLACEHOLDER>"

# Frontend build args
flyctl secrets set \
  --app [app]-frontend-prod \
  VITE_API_URL="https://[app]-backend-prod.fly.dev"
```

## Deployment

### Option A: Automated Script
```bash
./deploy-to-fly.sh
```

### Option B: Manual Deployment
```bash
# Deploy backend
cd backend
flyctl launch --config fly.toml --name [app]-backend-prod --no-deploy
flyctl deploy --config fly.toml

# Deploy worker (if separate)
flyctl launch --config fly-worker.toml --name [app]-worker-prod --no-deploy
flyctl deploy --config fly-worker.toml

# Deploy frontend
cd ../frontend
flyctl launch --config fly.toml --name [app]-frontend-prod --no-deploy
flyctl deploy --config fly.toml
```

## Post-Deployment Verification

### Health Checks
```bash
# Check status
flyctl status --app [app]-backend-prod

# Test health endpoint
curl https://[app]-backend-prod.fly.dev/health

# Check logs
flyctl logs --app [app]-backend-prod
```

### Database Verification
```bash
# Connect to database
flyctl postgres connect --app [app]-db-prod

# Verify tables
\dt
SELECT COUNT(*) FROM [table_name];
```

## Secrets Management

### View Secrets (names only)
```bash
flyctl secrets list --app [app]-backend-prod
```

### Update Secrets
```bash
# Single secret
flyctl secrets set KEY="value" --app [app]-backend-prod

# Multiple secrets
flyctl secrets set \
  --app [app]-backend-prod \
  KEY1="value1" \
  KEY2="value2"
```

### Remove Secret
```bash
flyctl secrets unset SECRET_NAME --app [app]-backend-prod
```

**Note:** Apps automatically restart when secrets are updated.

## Troubleshooting

### Apps Fail to Start
- Check secrets: `flyctl secrets list --app [app]`
- Verify connection strings (DATABASE_URL, REDIS_URL)
- Check logs: `flyctl logs --app [app]`

### Health Checks Failing
- Verify port configuration in fly.toml
- Test health endpoint exists: `/health`
- SSH into app: `flyctl ssh console --app [app]`

### Frontend Can't Reach Backend
- Verify `VITE_API_URL` is correct
- Check CORS configuration in backend
- Test backend URL accessibility

## Monitoring

### Set Up Billing Alerts
- Go to Fly.io dashboard
- Set warning at $25/month
- Set critical at $50/month

### Monitor Usage
```bash
flyctl billing show
flyctl machine list --app [app]
```

## Useful Commands

```bash
# View all apps
flyctl apps list

# Check app status
flyctl status --app [app]

# View logs
flyctl logs --app [app]

# SSH into app
flyctl ssh console --app [app]

# Restart app
flyctl apps restart [app]

# Scale resources
flyctl scale memory 1024 --app [app]
```

## Related Documentation

- [Fly.io Official Docs](https://fly.io/docs/)
- [Secrets Management](https://fly.io/docs/reference/secrets/)
- [PostgreSQL on Fly](https://fly.io/docs/postgres/)

## Multi-Project Management

When working with multiple repositories:

1.  **Local Isolation**: Use the `PORT` variable in your `.env` file to run different projects on different localhost ports (e.g., 3000, 3001, 3002). See `_canon/development/docker-guide.md`.
2.  **Fly.io Isolation**: Always use the naming convention `[repo]-[service]-[env]` to keep deployments distinct.
3.  **Context Switching**: You can switch between projects freely. Since each has its own `fly.toml` and unique app name, `flyctl` commands run from the project root will automatically target the correct application.
