/**
 * Simple in-memory cache with TTL
 * Used for caching calendar availability and OAuth tokens
 */

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

class Cache {
  private store: Map<string, CacheEntry<any>> = new Map();

  /**
   * Set a value in cache with TTL
   */
  set<T>(key: string, value: T, ttlMs: number): void {
    const expiresAt = Date.now() + ttlMs;
    this.store.set(key, { value, expiresAt });
  }

  /**
   * Get a value from cache
   * Returns null if expired or not found
   */
  get<T>(key: string): T | null {
    const entry = this.store.get(key) as CacheEntry<T> | undefined;

    if (!entry) {
      return null;
    }

    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }

    return entry.value;
  }

  /**
   * Check if key exists and is not expired
   */
  has(key: string): boolean {
    const entry = this.store.get(key);
    if (!entry) return false;

    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return false;
    }

    return true;
  }

  /**
   * Delete a key from cache
   */
  delete(key: string): boolean {
    return this.store.delete(key);
  }

  /**
   * Clear all cache
   */
  clear(): void {
    this.store.clear();
  }

  /**
   * Get current cache size
   */
  size(): number {
    return this.store.size;
  }
}

// Singleton instance
export const cache = new Cache();

// Calendar availability cache key builder
export function getCalendarCacheKey(userId: string, provider: string, accountId: string): string {
  return `calendar:${userId}:${provider}:${accountId}`;
}

// Default TTLs (in ms)
export const CACHE_TTLS = {
  CALENDAR_AVAILABILITY: 2 * 60 * 1000, // 2 minutes
  OAUTH_TOKEN: 30 * 60 * 1000, // 30 minutes
  USER_PROFILE: 60 * 60 * 1000, // 1 hour
};
