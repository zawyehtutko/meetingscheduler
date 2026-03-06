# S42 Portal Integration Guide

**Last Updated:** December 2025

> **⚠️ DEPRECATION NOTICE (March 2026):** This custom auth system is being replaced by **WorkOS** for all new projects. WorkOS provides enterprise-grade SSO, SCIM directory sync, user management, and audit logs out of the box — eliminating the need for custom JWT issuance, manual public key sharing, and per-tool auth code. See [infrastructure-service-layers.md](./infrastructure-service-layers.md) for the new approach. This document remains as reference for legacy tools still on the s42-login system.

This document explains how Signal42 tools integrate with the central S42 Portal for authentication.

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           S42 PORTAL (s42-login)                            │
│                        github.com/ObjectiveFunction/s42-login               │
│                                                                             │
│  ┌─────────────────────┐           ┌─────────────────────────────────────┐  │
│  │  Frontend           │           │  Backend                            │  │
│  │  - Login page       │           │  - User management (PostgreSQL)     │  │
│  │  - Register page    │◄─────────►│  - OAuth2 (Google)                  │  │
│  │  - Profile/Settings │           │  - Email/password auth              │  │
│  │                     │           │  - JWT token issuance (RS256)       │  │
│  │  Local: :5173       │           │  - Refresh token rotation (Redis)   │  │
│  │  Prod: portal.s42   │           │  Local: :8001                       │  │
│  └─────────────────────┘           └─────────────────┬───────────────────┘  │
│                                                      │                      │
│                                    ┌─────────────────┴───────────────────┐  │
│                                    │  JWT_PUBLIC_KEY (shared)            │  │
│                                    │  Set in each tool's .env            │  │
│                                    └─────────────────┬───────────────────┘  │
└──────────────────────────────────────────────────────┼──────────────────────┘
                                                       │
                 ┌─────────────────────────────────────┼─────────────────────────────────────┐
                 │                                     │                                     │
                 ▼                                     ▼                                     ▼
    ┌────────────────────────┐          ┌────────────────────────┐          ┌────────────────────────┐
    │  PERSONA PANEL         │          │  FUTURE TOOL           │          │  FUTURE TOOL           │
    │  (Panel Advisory)      │          │  (e.g., Sales Hunter)  │          │  (e.g., Doc Ingestion) │
    │                        │          │                        │          │                        │
    │  Frontend: :3005       │          │  Frontend: :300X       │          │  Frontend: :300X       │
    │  Backend: :8007        │          │  Backend: :800X        │          │  Backend: :800X        │
    │                        │          │                        │          │                        │
    │  Verifies JWT with     │          │  Same pattern          │          │  Same pattern          │
    │  shared public key     │          │                        │          │                        │
    └────────────────────────┘          └────────────────────────┘          └────────────────────────┘
```

---

## Key Concepts

### 1. Portal = Central Auth (Separate Repo)

The **S42 Portal** (`s42-login`) is its own repo because:
- It serves multiple tools
- It handles sensitive auth logic
- It deploys independently
- It has its own database (users, sessions)

**Repo:** `github.com/ObjectiveFunction/s42-login`

### 2. Tools = Consumers (Separate Repos)

Each **Tool** (persona-panel, sales-hunter, etc.) is its own repo because:
- They have different release cycles
- They can be deployed independently
- They don't share code, only JWT tokens
- Different teams could work on different tools

**Example Repo:** `github.com/ObjectiveFunction/persona-panel`

### 3. No Combined Codebase Needed

There is **NO** combined codebase. The connection happens at runtime via:
- Shared cookies (same domain in production)
- Shared JWT public key (copied to each tool's .env)

---

## Integration Pattern

### Step 1: Portal Issues JWT Token

When a user logs in at the portal:
1. Portal backend validates credentials
2. Portal issues JWT (signed with RS256 private key)
3. Portal sets `access_token` cookie
4. Portal sets `refresh_token` cookie (httpOnly)

### Step 2: Tool Verifies JWT Token

When user visits a tool:
1. Tool frontend reads `access_token` from cookie
2. Tool backend verifies token using **public key**
3. No database call needed - stateless verification
4. If invalid, redirect to portal login

### Step 3: Cookie Sharing (Production)

In production, all services use the same parent domain:
- Portal: `portal.signal42.com`
- Persona Panel: `panel.signal42.com`
- Cookies set with `domain=.signal42.com` are shared

---

## Adding a New Tool

### Required Environment Variables

```env
# Copy from s42-login/.env (the public key only)
JWT_PUBLIC_KEY="-----BEGIN PUBLIC KEY-----
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA...
-----END PUBLIC KEY-----"

# Auth configuration
AUTH_REQUIRED=true                    # Set false for local dev without portal
PORTAL_URL=http://localhost:5173      # Portal frontend URL
VITE_PORTAL_URL=http://localhost:5173 # For frontend env

# Production values
# AUTH_REQUIRED=true
# PORTAL_URL=https://portal.signal42.com
# VITE_PORTAL_URL=https://portal.signal42.com
# VITE_COOKIE_DOMAIN=.signal42.com
```

### Required Backend Code

Create `app/auth/verify.py`:

```python
"""JWT verification for S42 Portal authentication.

Stateless verification using the public key from S42 Portal.
No database required.
"""

from typing import Optional
from fastapi import HTTPException, Request, status
from jose import JWTError, jwt
from ..core.config import settings

class TokenPayload:
    """Data extracted from a valid JWT token."""
    def __init__(self, user_id: str, email: str, token_type: str):
        self.user_id = user_id
        self.email = email
        self.token_type = token_type

def get_token_from_request(request: Request) -> Optional[str]:
    """Extract JWT from cookie or Authorization header."""
    # Check cookie first (browser auth)
    token = request.cookies.get("access_token")
    if token:
        return token
    
    # Check header (API clients)
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        return auth_header[7:]
    
    return None

def verify_token(token: str) -> Optional[TokenPayload]:
    """Verify JWT using portal's public key."""
    if not settings.JWT_PUBLIC_KEY:
        return None
    
    public_key = settings.JWT_PUBLIC_KEY.replace("\\n", "\n")
    
    try:
        payload = jwt.decode(token, public_key, algorithms=["RS256"])
        user_id = payload.get("sub")
        email = payload.get("email")
        token_type = payload.get("type", "access")
        
        if not user_id or not email:
            return None
        
        return TokenPayload(user_id=user_id, email=email, token_type=token_type)
    except JWTError:
        return None

async def require_auth(request: Request) -> TokenPayload:
    """FastAPI dependency for protected endpoints."""
    # Dev mode bypass
    if not settings.AUTH_REQUIRED:
        return TokenPayload(user_id="dev-user", email="dev@localhost", token_type="access")
    
    token = get_token_from_request(request)
    if not token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated")
    
    token_data = verify_token(token)
    if not token_data or token_data.token_type != "access":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token")
    
    return token_data
```

### Required Frontend Code

Create `contexts/AuthContext.tsx`:

```tsx
import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react'

const PORTAL_URL = import.meta.env.VITE_PORTAL_URL || 'http://localhost:5173'
const PORTAL_API_URL = import.meta.env.VITE_PORTAL_API_URL || 'http://localhost:8001'

interface User {
  id: string
  email: string
  name: string | null
}

interface AuthContextType {
  user: User | null
  isLoading: boolean
  isAuthenticated: boolean
  logout: () => void
  portalUrl: string
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

function getAccessToken(): string | null {
  const cookies = document.cookie.split(';')
  for (const cookie of cookies) {
    const [name, value] = cookie.trim().split('=')
    if (name === 'access_token') return value
  }
  return null
}

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const payload = token.split('.')[1]
    return JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')))
  } catch {
    return null
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    const token = getAccessToken()
    if (!token) {
      setIsLoading(false)
      return
    }
    
    const payload = decodeJwtPayload(token)
    if (payload?.sub && payload?.email) {
      setUser({
        id: payload.sub as string,
        email: payload.email as string,
        name: (payload.name as string) || null,
      })
    }
    setIsLoading(false)
  }, [])

  const logout = useCallback(() => {
    document.cookie = 'access_token=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;'
    document.cookie = 'refresh_token=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;'
    setUser(null)
    window.location.href = `${PORTAL_URL}/login`
  }, [])

  return (
    <AuthContext.Provider value={{ user, isLoading, isAuthenticated: !!user, logout, portalUrl: PORTAL_URL }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within AuthProvider')
  return context
}
```

---

## Port Assignments

| Service | Backend | Frontend |
|---------|---------|----------|
| **S42 Portal** | :8001 | :5173 |
| **Persona Panel** | :8007 | :3005 |
| *(Next tool)* | :8008 | :3006 |

---

## Local Development Workflow

### Running Portal + Tool Together

```bash
# Terminal 1: Start Portal
cd s42-login
docker-compose up -d  # PostgreSQL + Redis
cd backend && uvicorn app.main:app --reload --port 8001
# Terminal 2: Portal frontend
cd s42-login/frontend && npm run dev  # :5173

# Terminal 3: Start Tool (e.g., persona-panel)
cd persona-panel
docker-compose up --build  # or run separately
```

### Running Tool Without Portal (Dev Mode)

Set in tool's `.env`:
```env
AUTH_REQUIRED=false
```

This bypasses auth and uses a mock user.

---

## Production Deployment (Fly.io)

Each service deploys to its own Fly.io app:

| Service | Fly App Name | URL |
|---------|--------------|-----|
| Portal Backend | `s42-portal-backend` | `s42-portal-backend.fly.dev` |
| Portal Frontend | `s42-portal` | `portal.signal42.com` |
| Persona Panel Backend | `persona-panel-backend` | `persona-panel-backend.fly.dev` |
| Persona Panel Frontend | `persona-panel` | `panel.signal42.com` |

### Shared Secrets

Use Fly.io secrets to share the JWT public key:
```bash
# Set on each tool
fly secrets set JWT_PUBLIC_KEY="$(cat public_key.pem)" -a persona-panel-backend
```

---

## FAQ

### Q: Why not a monorepo?

**A:** Separate repos provide:
- Independent deployment cycles
- Clear ownership boundaries
- Simpler CI/CD per service
- Ability to open-source individual tools if needed

### Q: What if I need user data in a tool?

**A:** The JWT contains `sub` (user_id), `email`, and `name`. If you need more:
1. Store tool-specific user data in the tool's own database
2. Use the `user_id` as foreign key
3. Don't duplicate auth logic - trust the JWT

### Q: How do I add a new OAuth provider?

**A:** Only modify `s42-login`. Tools don't care how users authenticated - they just verify the JWT.

---

## Related Documents

- [Project Structure](./project-structure.md) - Standard repo layout
- [Port Registry](./port-registry.json) - All service URLs and ports
- [Fly.io Deployment](./deployment/fly-io-deployment.md) - Production deployment

