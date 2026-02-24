// Test script to simulate the exact OAuth callback database operations
require('dotenv').config({ path: '.env.local' });
const { PrismaClient } = require('@prisma/client');
const crypto = require('crypto');

const prisma = new PrismaClient({ log: ['error', 'warn'] });

// Simulate encryption (same as lib/encryption.ts)
function encryptToString(plaintext) {
  const masterKey = process.env.ENCRYPTION_KEY;
  if (!masterKey) throw new Error('ENCRYPTION_KEY not set');
  const key = Buffer.from(masterKey, 'hex');
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  let encrypted = cipher.update(plaintext, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag();
  return JSON.stringify({
    encrypted: Buffer.from(encrypted, 'hex').toString('base64'),
    iv: iv.toString('base64'),
    authTag: authTag.toString('base64'),
  });
}

async function testOAuthFlow() {
  console.log('=== Testing OAuth Callback DB Operations on Azure SQL ===\n');
  console.log('DATABASE_URL:', process.env.DATABASE_URL?.replace(/password=[^;]+/, 'password=****'));

  const testUserId = crypto.randomUUID();
  const testEmail = `test-${Date.now()}@gmail.com`;
  const testMsEmail = `test-${Date.now()}@outlook.com`;

  try {
    // ------- STEP 1: Test user creation (Google callback) -------
    console.log('\n--- Step 1: Create user (simulating Google OAuth callback) ---');
    let user = await prisma.users.findUnique({ where: { UserId: testUserId } });
    console.log('User lookup result:', user ? 'Found' : 'Not found');

    if (!user) {
      user = await prisma.users.create({
        data: {
          UserId: testUserId,
          Email: testEmail,
          DisplayName: 'Test User',
          TimeZone: 'UTC',
        },
      });
      console.log('✅ User created:', user.UserId);
    }

    // ------- STEP 2: Create Google calendar account -------
    console.log('\n--- Step 2: Upsert Google CalendarAccount ---');
    const googleAccount = await prisma.calendarAccounts.upsert({
      where: {
        UserId_Provider_AccountEmail: {
          UserId: testUserId,
          Provider: 'google',
          AccountEmail: testEmail,
        },
      },
      create: {
        UserId: testUserId,
        Provider: 'google',
        AccountEmail: testEmail,
        ProviderAccountId: 'google-123',
        IsActive: true,
      },
      update: {
        IsActive: true,
        UpdatedAtUtc: new Date(),
      },
    });
    console.log('✅ Google CalendarAccount upserted:', googleAccount.CalendarAccountId);

    // ------- STEP 3: Store Google OAuth tokens -------
    console.log('\n--- Step 3: Upsert Google OAuthTokens ---');
    const fakeAccessToken = 'ya29.fake-google-access-token-' + Date.now();
    const fakeRefreshToken = '1//fake-refresh-token-' + Date.now();
    
    const encryptedAccess = encryptToString(fakeAccessToken);
    const encryptedRefresh = encryptToString(fakeRefreshToken);
    console.log('Encrypted access token length:', encryptedAccess.length);
    console.log('Encrypted refresh token length:', encryptedRefresh.length);

    await prisma.oAuthTokens.upsert({
      where: {
        CalendarAccountId: googleAccount.CalendarAccountId,
      },
      create: {
        CalendarAccountId: googleAccount.CalendarAccountId,
        AccessTokenEnc: encryptedAccess,
        RefreshTokenEnc: encryptedRefresh,
        ExpiresAtUtc: new Date(Date.now() + 3600 * 1000),
        Scopes: JSON.stringify('https://www.googleapis.com/auth/calendar'),
      },
      update: {
        AccessTokenEnc: encryptedAccess,
        RefreshTokenEnc: encryptedRefresh,
        ExpiresAtUtc: new Date(Date.now() + 3600 * 1000),
        Scopes: JSON.stringify('https://www.googleapis.com/auth/calendar'),
        UpdatedAtUtc: new Date(),
      },
    });
    console.log('✅ Google OAuthTokens stored successfully');

    // ------- STEP 4: Create Microsoft calendar account (same userId) -------
    console.log('\n--- Step 4: Upsert Microsoft CalendarAccount (same user) ---');
    
    // Check user exists (as Microsoft callback would)
    user = await prisma.users.findUnique({ where: { UserId: testUserId } });
    console.log('User lookup for Microsoft callback:', user ? 'Found' : 'Not found');

    const msAccount = await prisma.calendarAccounts.upsert({
      where: {
        UserId_Provider_AccountEmail: {
          UserId: testUserId,
          Provider: 'microsoft',
          AccountEmail: testMsEmail,
        },
      },
      create: {
        UserId: testUserId,
        Provider: 'microsoft',
        AccountEmail: testMsEmail,
        IsActive: true,
      },
      update: {
        IsActive: true,
        UpdatedAtUtc: new Date(),
      },
    });
    console.log('✅ Microsoft CalendarAccount upserted:', msAccount.CalendarAccountId);

    // ------- STEP 5: Store Microsoft OAuth tokens -------
    console.log('\n--- Step 5: Upsert Microsoft OAuthTokens ---');
    const fakeMsToken = 'eyJ0-fake-ms-token-' + Date.now();
    await prisma.oAuthTokens.upsert({
      where: {
        CalendarAccountId: msAccount.CalendarAccountId,
      },
      create: {
        CalendarAccountId: msAccount.CalendarAccountId,
        AccessTokenEnc: encryptToString(fakeMsToken),
        RefreshTokenEnc: encryptToString('fake-ms-refresh-' + Date.now()),
        ExpiresAtUtc: new Date(Date.now() + 3600 * 1000),
        Scopes: JSON.stringify('Calendars.ReadWrite'),
      },
      update: {
        AccessTokenEnc: encryptToString(fakeMsToken),
        RefreshTokenEnc: encryptToString('fake-ms-refresh-' + Date.now()),
        ExpiresAtUtc: new Date(Date.now() + 3600 * 1000),
        Scopes: JSON.stringify('Calendars.ReadWrite'),
        UpdatedAtUtc: new Date(),
      },
    });
    console.log('✅ Microsoft OAuthTokens stored successfully');

    // ------- STEP 6: Verify data was stored properly -------
    console.log('\n--- Step 6: Verify data integrity ---');
    const storedUser = await prisma.users.findUnique({
      where: { UserId: testUserId },
      include: { CalendarAccounts: { include: { OAuthTokens: true } } },
    });

    console.log('User:', storedUser?.Email);
    console.log('Calendar Accounts:', storedUser?.CalendarAccounts.length);

    for (const acc of storedUser?.CalendarAccounts || []) {
      console.log(`  - ${acc.Provider}: ${acc.AccountEmail} (active: ${acc.IsActive})`);
      console.log(`    Token stored: ${acc.OAuthTokens ? 'Yes' : 'No'}`);
      if (acc.OAuthTokens) {
        console.log(`    Token encrypted length: ${acc.OAuthTokens.AccessTokenEnc.length}`);
      }
    }

    console.log('\n✨ ALL OAUTH DB OPERATIONS PASSED! ✨');
    console.log('The Azure SQL database works correctly for OAuth flows.');

    // ------- CLEANUP: Remove test data -------
    console.log('\n--- Cleaning up test data ---');
    await prisma.oAuthTokens.deleteMany({
      where: { CalendarAccountId: { in: [googleAccount.CalendarAccountId, msAccount.CalendarAccountId] } },
    });
    await prisma.calendarAccounts.deleteMany({ where: { UserId: testUserId } });
    await prisma.users.delete({ where: { UserId: testUserId } });
    console.log('✅ Test data cleaned up');

  } catch (error) {
    console.error('\n❌ FAILED at step:', error.message);
    console.error('Error code:', error.code);
    console.error('Meta:', error.meta);
    console.error('Full error:', error);

    // Cleanup attempt
    try {
      await prisma.oAuthTokens.deleteMany({ where: { CalendarAccounts: { UserId: testUserId } } });
      await prisma.calendarAccounts.deleteMany({ where: { UserId: testUserId } });
      await prisma.users.deleteMany({ where: { UserId: testUserId } });
    } catch (e) { /* ignore cleanup errors */ }
  } finally {
    await prisma.$disconnect();
  }
}

testOAuthFlow();
