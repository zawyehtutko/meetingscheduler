import crypto from 'crypto';

/**
 * AES-256-GCM encryption utility for secure token storage
 * Uses a master key from environment variable
 */

const ALGORITHM = 'aes-256-gcm';
const AUTH_TAG_LENGTH = 16;
const IV_LENGTH = 12; // 96 bits recommended for GCM
const SALT_LENGTH = 16;

function getEncryptionKey(): Buffer {
  const masterKey = process.env.ENCRYPTION_KEY;
  if (!masterKey) {
    throw new Error('ENCRYPTION_KEY environment variable not set');
  }

  // If key is a hex string, convert it; otherwise, derive from password
  if (masterKey.length === 64) {
    // Assume it's a 32-byte hex string
    return Buffer.from(masterKey, 'hex');
  }

  // Derive a key from the provided password
  return crypto
    .pbkdf2Sync(masterKey, 'meeting-scheduler', 100000, 32, 'sha256');
}

export interface EncryptedData {
  encrypted: string; // base64 encoded
  iv: string; // base64 encoded
  authTag: string; // base64 encoded
}

/**
 * Encrypt sensitive data using AES-256-GCM
 */
export function encrypt(plaintext: string): EncryptedData {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  let encrypted = cipher.update(plaintext, 'utf8', 'hex');
  encrypted += cipher.final('hex');

  const authTag = cipher.getAuthTag();

  return {
    encrypted: Buffer.from(encrypted, 'hex').toString('base64'),
    iv: iv.toString('base64'),
    authTag: authTag.toString('base64'),
  };
}

/**
 * Decrypt encrypted data using AES-256-GCM
 */
export function decrypt(encryptedData: EncryptedData): string {
  const key = getEncryptionKey();
  const iv = Buffer.from(encryptedData.iv, 'base64');
  const authTag = Buffer.from(encryptedData.authTag, 'base64');
  const encrypted = Buffer.from(encryptedData.encrypted, 'base64');

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);

  let decrypted = decipher.update(encrypted);
  decrypted = Buffer.concat([decrypted, decipher.final()]);

  return decrypted.toString('utf8');
}

/**
 * Encrypt and return as JSON string for database storage
 */
export function encryptToString(plaintext: string): string {
  return JSON.stringify(encrypt(plaintext));
}

/**
 * Decrypt from JSON string retrieved from database
 */
export function decryptFromString(encryptedString: string): string {
  const encryptedData = JSON.parse(encryptedString) as EncryptedData;
  return decrypt(encryptedData);
}

/**
 * Generate a random encryption key for setup
 */
export function generateEncryptionKey(): string {
  return crypto.randomBytes(32).toString('hex');
}
