# Production Patterns Guide

This document defines the production hardening patterns standardised across S42 Labs projects. These patterns prevent outages, control costs, and ensure reliability.

**Last Updated:** December 2025

---

## Rate Limiting

### Overview

All public endpoints must have rate limiting to prevent abuse and cost explosions, especially AI/LLM endpoints.

**Library:** `slowapi`

### Standard Limits

| Endpoint Type | Limit | Rationale |
|---------------|-------|-----------|
| AI/LLM endpoints | 10/minute per IP | Prevent cost explosion |
| File upload endpoints | 20/minute per IP | Prevent storage abuse |
| Read endpoints | 100/minute per IP | Allow normal usage |
| Health endpoints | Exempt | Must always respond |

### Implementation

```python
# app/core/rate_limit.py
from fastapi import Request
from slowapi import Limiter
from slowapi.util import get_remote_address

from .config import settings


def get_client_ip(request: Request) -> str:
    """Extract client IP, handling proxies."""
    forwarded = request.headers.get("X-Forwarded-For")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return get_remote_address(request)


limiter = Limiter(
    key_func=get_client_ip,
    enabled=settings.RATE_LIMIT_ENABLED,
    default_limits=[settings.RATE_LIMIT_DEFAULT],
)
```

### Configuration

```python
# app/core/config.py
class Settings(BaseSettings):
    ENVIRONMENT: str = "development"
    
    # Rate limiting - disabled in development for easier testing
    RATE_LIMIT_ENABLED: bool = Field(default_factory=lambda: 
        os.getenv("ENVIRONMENT", "development") != "development"
    )
    RATE_LIMIT_DEFAULT: str = "100/minute"
    RATE_LIMIT_AI_ENDPOINTS: str = "10/minute"
    RATE_LIMIT_UPLOAD_ENDPOINTS: str = "20/minute"
```

### Usage in Routes

```python
from slowapi import Limiter
from app.core.rate_limit import limiter, get_rate_limit_ai

@router.post("/evaluate")
@limiter.limit(get_rate_limit_ai)  # 10/minute
async def evaluate(request: Request, ...):
    ...

@router.get("/health")  # No rate limit decorator = exempt
async def health():
    ...
```

### Integration with FastAPI

```python
# app/main.py
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)
```

**Reference Implementation:** `persona-panel/backend/app/core/rate_limit.py`

---

## LLM Retry Logic

### Overview

LLM API calls can fail transiently. Retry logic handles these failures gracefully without masking permanent errors.

**Library:** `tenacity`

### Retry Strategy

| Error Type | Status | Retry? | Rationale |
|------------|--------|--------|-----------|
| Rate limit | 429 | Yes | Temporary, backoff helps |
| Timeout | - | Yes | Network issues, try again |
| Server error | 500, 502, 503, 504 | Yes | Provider issues, temporary |
| Bad request | 400 | No | Fix the request |
| Unauthorized | 401 | No | Fix the API key |
| Not found | 404 | No | Resource doesn't exist |

### Standard Configuration

| Setting | Value | Rationale |
|---------|-------|-----------|
| Max attempts | 3 | Balance reliability vs latency |
| Min wait | 2 seconds | Give provider time to recover |
| Max wait | 10 seconds | Don't wait too long |
| Backoff | Exponential | Increasingly spaced retries |

### Implementation

```python
# app/core/retry.py
from anthropic import APIStatusError, APITimeoutError, RateLimitError
from tenacity import (
    retry,
    retry_if_exception,
    stop_after_attempt,
    wait_exponential,
)

from .config import settings
from .logging_config import get_logger

logger = get_logger(__name__)


def is_retryable_error(exception: BaseException) -> bool:
    """Determine if an exception should trigger a retry."""
    if isinstance(exception, RateLimitError):
        return True
    if isinstance(exception, APITimeoutError):
        return True
    if isinstance(exception, APIStatusError):
        return exception.status_code >= 500  # Server errors only
    return False


def create_retry_decorator(max_retries: int | None = None):
    """Create a tenacity retry decorator."""
    retries = max_retries or settings.LLM_MAX_RETRIES
    
    return retry(
        retry=retry_if_exception(is_retryable_error),
        stop=stop_after_attempt(retries),
        wait=wait_exponential(
            min=settings.LLM_RETRY_MIN_WAIT,
            max=settings.LLM_RETRY_MAX_WAIT,
        ),
        reraise=True,
    )
```

### Model Fallback Pattern

When primary model fails after all retries, optionally try a fallback model:

```python
async def call_with_fallback(
    primary_func: Callable,
    fallback_func: Callable | None,
    *args, **kwargs
) -> Any:
    """Call primary with retry, fall back on failure."""
    retry_decorator = create_retry_decorator()
    
    try:
        @retry_decorator
        async def call_primary():
            return await primary_func(*args, **kwargs)
        return await call_primary()
    
    except (RateLimitError, APITimeoutError, APIStatusError) as e:
        if fallback_func is None:
            raise
        
        logger.warning("llm_primary_failed_trying_fallback")
        
        @retry_decorator
        async def call_fallback():
            return await fallback_func(*args, **kwargs)
        return await call_fallback()
```

### Configuration

```python
# app/core/config.py
class Settings(BaseSettings):
    LLM_MAX_RETRIES: int = 3
    LLM_RETRY_MIN_WAIT: float = 2.0
    LLM_RETRY_MAX_WAIT: float = 10.0
    LLM_FALLBACK_ENABLED: bool = True
```

**Reference Implementation:** `persona-panel/backend/app/core/retry.py`

---

## Connection Pooling (Database)

### Overview

Database connections are expensive to create. Connection pooling reuses connections efficiently.

**Library:** SQLAlchemy async

### Standard Configuration

| Setting | Value | Rationale |
|---------|-------|-----------|
| `pool_size` | 5 | Base number of persistent connections |
| `max_overflow` | 10 | Additional connections under load |
| `pool_pre_ping` | True | Validates connections before use |

### Implementation

```python
# app/database.py
from sqlalchemy.ext.asyncio import (
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

engine = create_async_engine(
    database_url,
    echo=settings.db_echo,  # True in dev, False in prod
    pool_pre_ping=True,     # Validates connections
    pool_size=5,            # Base pool size
    max_overflow=10,        # Extra connections under load
)

async_session_maker = async_sessionmaker(
    engine,
    class_=AsyncSession,
    expire_on_commit=False,
)


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    """Dependency to get database session."""
    async with async_session_maker() as session:
        try:
            yield session
        finally:
            await session.close()
```

### Why `pool_pre_ping`?

Without `pool_pre_ping`, stale connections (closed by database timeout, network issues) cause errors. With it enabled, SQLAlchemy tests each connection before use and replaces dead ones automatically.

**Reference Implementation:** `s42-login/backend/app/database.py`

---

## Structured Logging

### Overview

Structured logs are machine-parseable (JSON in production) while remaining human-readable in development.

**Library:** `structlog`

### Output by Environment

| Environment | Format | Example |
|-------------|--------|---------|
| Development | Coloured console | Human-readable with colours |
| Staging | JSON | Machine-parseable |
| Production | JSON | Machine-parseable for log aggregation |

### Implementation

```python
# app/core/logging_config.py
import structlog
from .config import settings


def setup_logging() -> None:
    """Configure structlog based on environment."""
    is_dev = settings.is_development
    
    shared_processors = [
        structlog.contextvars.merge_contextvars,
        structlog.stdlib.add_logger_name,
        structlog.stdlib.add_log_level,
        structlog.processors.TimeStamper(fmt="iso"),
        structlog.processors.UnicodeDecoder(),
    ]
    
    if is_dev:
        # Development: coloured console output
        processors = shared_processors + [
            structlog.dev.ConsoleRenderer(colors=True)
        ]
    else:
        # Production: JSON output
        processors = shared_processors + [
            structlog.processors.format_exc_info,
            structlog.processors.JSONRenderer()
        ]
    
    structlog.configure(
        processors=processors,
        wrapper_class=structlog.stdlib.BoundLogger,
        logger_factory=structlog.stdlib.LoggerFactory(),
        cache_logger_on_first_use=True,
    )


def get_logger(name: str):
    """Get a structured logger."""
    return structlog.get_logger(name)
```

### Request Context Middleware

Bind request context (request_id, user_id) to all logs within a request:

```python
# app/middleware/request_logging.py
import uuid
from starlette.middleware.base import BaseHTTPMiddleware
import structlog

class RequestLoggingMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request, call_next):
        request_id = str(uuid.uuid4())[:8]
        
        # Bind context for all logs in this request
        structlog.contextvars.bind_contextvars(request_id=request_id)
        
        logger.info("request_started", 
            method=request.method,
            path=request.url.path,
        )
        
        response = await call_next(request)
        
        logger.info("request_completed",
            status_code=response.status_code,
        )
        
        # Add request ID to response headers
        response.headers["X-Request-ID"] = request_id
        
        # Clear context
        structlog.contextvars.clear_contextvars()
        
        return response
```

### Key Events to Log

| Event | Level | When |
|-------|-------|------|
| `request_started` | INFO | Start of each request |
| `request_completed` | INFO | End of each request |
| `auth_success` / `auth_failure` | INFO/WARNING | Authentication attempts |
| `llm_retry` | INFO | LLM retry attempts |
| `llm_failed` | ERROR | LLM call exhausted retries |
| `rate_limit_exceeded` | WARNING | Rate limit hit |

**Reference Implementation:** `persona-panel/backend/app/core/logging_config.py`

---

## Health Check Endpoints

### Overview

Health endpoints enable load balancers and orchestrators to determine service health.

### Two Endpoints

| Endpoint | Purpose | Checks | Response Time |
|----------|---------|--------|---------------|
| `GET /health` | Liveness | None (is process running?) | Immediate |
| `GET /ready` | Readiness | Dependencies (DB, APIs) | Max 5 seconds |

### Implementation

```python
# app/main.py

@app.get("/health")
async def health_check():
    """Liveness check - is the service running?"""
    return {
        "status": "healthy",
        "service": "my-service",
        "version": "1.0.0"
    }


@app.get("/ready")
async def readiness_check():
    """Readiness check - are dependencies healthy?"""
    checks = {}
    all_healthy = True
    
    # Check database (5 second timeout)
    try:
        await asyncio.wait_for(
            check_database_connection(),
            timeout=5.0
        )
        checks["database"] = "ok"
    except asyncio.TimeoutError:
        checks["database"] = "timeout"
        all_healthy = False
    except Exception as e:
        checks["database"] = "error"
        checks["error"] = str(e)
        all_healthy = False
    
    if all_healthy:
        return {"status": "ready", "checks": checks}
    else:
        return JSONResponse(
            status_code=503,
            content={"status": "not_ready", "checks": checks}
        )
```

### Key Rules

1. **Health endpoints are NOT rate limited** - they must always respond
2. **Health endpoints are NOT versioned** - keep at root level (`/health`, not `/api/v1/health`)
3. **Readiness checks have timeouts** - 5 seconds max per dependency
4. **Readiness returns 503** when dependencies fail (not 200 with error status)

### Fly.io Configuration

```toml
# fly.toml
[http_service]
  internal_port = 8000

[http_service.checks]
  [http_service.checks.health]
    path = "/health"
    interval = "10s"
    timeout = "2s"
```

---

## API Versioning

### Overview

API versioning allows breaking changes without disrupting existing clients.

### URL Structure

| Path Pattern | Example | Notes |
|--------------|---------|-------|
| `/api/v1/*` | `/api/v1/evaluate` | All API routes |
| `/health` | `/health` | Root level (not versioned) |
| `/ready` | `/ready` | Root level (not versioned) |
| `/` | `/` | Root info endpoint |
| `/docs` | `/docs` | OpenAPI docs (not versioned) |

### Implementation

```python
# app/main.py
from app.api import router

# Mount all API routes under /api/v1
app.include_router(router, prefix="/api/v1")

# Health endpoints at root (not versioned)
@app.get("/health")
async def health(): ...

@app.get("/ready")
async def ready(): ...
```

### When to Create v2

Create a new API version when you need to:
- Remove or rename endpoints
- Change request/response structure in breaking ways
- Remove or rename required parameters
- Change authentication requirements

### NOT Breaking (No Version Bump Needed)

- Adding new optional parameters
- Adding new endpoints
- Adding new fields to responses
- Fixing bugs in existing behaviour

### Deprecation Process

1. Add deprecation header to old version
2. Document sunset date in changelog
3. Notify clients (if known)
4. Maintain old version for minimum 3 months
5. Remove after sunset date

```python
@router.get("/old-endpoint", deprecated=True)
async def old_endpoint():
    response.headers["Deprecation"] = "true"
    response.headers["Sunset"] = "2025-06-01"
    ...
```

---

## Quick Reference

### Dependencies to Add

```toml
# pyproject.toml
dependencies = [
    "slowapi>=0.1.9",      # Rate limiting
    "tenacity>=8.0.0",     # Retry logic
    "structlog>=24.0.0",   # Structured logging
]
```

### Files to Create

```
backend/app/
├── core/
│   ├── config.py         # Environment-aware settings
│   ├── logging_config.py # Structured logging setup
│   ├── rate_limit.py     # Rate limiter configuration
│   └── retry.py          # LLM retry logic
├── middleware/
│   └── request_logging.py # Request context middleware
└── main.py               # Health endpoints, rate limit handler
```

### Environment Variables

```bash
# .env
ENVIRONMENT=development  # development | staging | production

# Rate limiting
RATE_LIMIT_ENABLED=false  # Disabled in development
RATE_LIMIT_AI_ENDPOINTS=10/minute

# Retry logic
LLM_MAX_RETRIES=3
LLM_RETRY_MIN_WAIT=2.0
LLM_RETRY_MAX_WAIT=10.0

# Logging
LOG_LEVEL=DEBUG  # DEBUG in dev, INFO in staging, WARNING in prod
```

---

## See Also

- `git-workflow.md` - PR and code review process
- `project-structure.md` - Standard project layout
- `release-versioning.md` - Version numbering and changelog

