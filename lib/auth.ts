import { RequestCookie } from 'next/dist/compiled/@edge-runtime/cookies';
import jwt from 'jsonwebtoken';
import { cookies } from 'next/headers';

export interface SessionPayload {
  userId: string;
  email: string;
  iat?: number;
  exp?: number;
}

const SECRET_KEY = process.env.JWT_SECRET || 'dev-secret-key-change-in-production';
const SESSION_DURATION = 30 * 24 * 60 * 60 * 1000; // 30 days in ms
const TOKEN_DURATION = '30d';

/**
 * Create a JWT token for a user session
 */
export function createToken(payload: SessionPayload): string {
  return jwt.sign(payload, SECRET_KEY, {
    expiresIn: TOKEN_DURATION,
  });
}

/**
 * Verify and decode a JWT token
 */
export function verifyToken(token: string): SessionPayload | null {
  try {
    const decoded = jwt.verify(token, SECRET_KEY) as SessionPayload;
    return decoded;
  } catch (error) {
    return null;
  }
}

/**
 * Set session cookie
 */
export async function setSessionCookie(payload: SessionPayload): Promise<void> {
  const token = createToken(payload);
  const cookieStore = await cookies();

  cookieStore.set('session', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: SESSION_DURATION / 1000, // Convert to seconds
    path: '/',
  });
}

/**
 * Get session from cookie
 */
export async function getSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get('session')?.value;

  if (!token) return null;

  return verifyToken(token);
}

/**
 * Clear session cookie
 */
export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete('session');
}

/**
 * Require authentication middleware
 */
export async function requireAuth(): Promise<SessionPayload> {
  const session = await getSession();
  if (!session) {
    throw new Error('Unauthorized');
  }
  return session;
}
