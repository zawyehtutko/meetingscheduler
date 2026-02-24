// Test Slack connection and diagnose OAuth issues
require('dotenv').config({ path: '.env.local' });

const SLACK_BOT_TOKEN = process.env.SLACK_BOT_TOKEN;
const SLACK_CLIENT_ID = process.env.SLACK_CLIENT_ID;
const SLACK_CLIENT_SECRET = process.env.SLACK_CLIENT_SECRET;
const SLACK_SIGNING_SECRET = process.env.SLACK_SIGNING_SECRET;
const APP_URL = process.env.NEXT_PUBLIC_APP_URL;

async function testSlack() {
  console.log('=== Slack Connection Diagnostic ===\n');

  // 1. Check env vars
  console.log('--- Step 1: Environment Variables ---');
  console.log('SLACK_CLIENT_ID:', SLACK_CLIENT_ID ? `${SLACK_CLIENT_ID.substring(0, 10)}...` : '❌ NOT SET');
  console.log('SLACK_CLIENT_SECRET:', SLACK_CLIENT_SECRET ? `${SLACK_CLIENT_SECRET.substring(0, 8)}...` : '❌ NOT SET');
  console.log('SLACK_SIGNING_SECRET:', SLACK_SIGNING_SECRET ? `${SLACK_SIGNING_SECRET.substring(0, 8)}...` : '❌ NOT SET');
  console.log('SLACK_BOT_TOKEN:', SLACK_BOT_TOKEN ? `${SLACK_BOT_TOKEN.substring(0, 15)}...` : '❌ NOT SET');
  console.log('APP_URL:', APP_URL || '❌ NOT SET');
  console.log('Redirect URI:', APP_URL ? `${APP_URL}/api/oauth/slack/callback` : '❌ Cannot build');
  console.log('');

  if (!SLACK_BOT_TOKEN) {
    console.error('❌ SLACK_BOT_TOKEN is not set. Cannot proceed.');
    return;
  }

  // 2. Test auth.test (verify bot token)
  console.log('--- Step 2: Test Bot Token (auth.test) ---');
  try {
    const authRes = await fetch('https://slack.com/api/auth.test', {
      method: 'POST',
      headers: { Authorization: `Bearer ${SLACK_BOT_TOKEN}` },
    });
    const authData = await authRes.json();
    if (authData.ok) {
      console.log('✅ Bot token is valid!');
      console.log('   Bot User ID:', authData.user_id);
      console.log('   Bot Name:', authData.user);
      console.log('   Team:', authData.team);
      console.log('   Team ID:', authData.team_id);
      console.log('   URL:', authData.url);
    } else {
      console.log('❌ Bot token INVALID:', authData.error);
      console.log('   This means the bot token has expired or been revoked.');
      console.log('   You need to reinstall the Slack app or re-authorize.');
    }
    console.log('');
  } catch (e) {
    console.error('❌ Network error testing auth.test:', e.message);
    console.log('');
  }

  // 3. Test bot scopes
  console.log('--- Step 3: Check Bot Scopes ---');
  try {
    const scopeRes = await fetch('https://slack.com/api/auth.test', {
      method: 'POST',
      headers: { Authorization: `Bearer ${SLACK_BOT_TOKEN}` },
    });
    const scopeHeaders = Object.fromEntries(scopeRes.headers.entries());
    const scopes = scopeHeaders['x-oauth-scopes'] || 'unknown';
    console.log('Bot scopes:', scopes);
    
    const requiredScopes = ['chat:write', 'users:read', 'users:read.email', 'im:write'];
    const grantedScopes = scopes.split(',');
    const missing = requiredScopes.filter(s => !grantedScopes.includes(s));
    if (missing.length === 0) {
      console.log('✅ All required scopes are granted');
    } else {
      console.log('⚠️  Missing scopes:', missing.join(', '));
      console.log('   Re-install the Slack app to grant these scopes.');
    }
    console.log('');
  } catch (e) {
    console.error('❌ Error checking scopes:', e.message);
    console.log('');
  }

  // 4. Test sending a message to self
  console.log('--- Step 4: Test Conversations List (bot can access) ---');
  try {
    const convRes = await fetch('https://slack.com/api/conversations.list?types=im&limit=5', {
      headers: { Authorization: `Bearer ${SLACK_BOT_TOKEN}` },
    });
    const convData = await convRes.json();
    if (convData.ok) {
      console.log('✅ Can list conversations. DM channels:', convData.channels?.length || 0);
    } else {
      console.log('❌ Cannot list conversations:', convData.error);
    }
    console.log('');
  } catch (e) {
    console.error('❌ Error listing conversations:', e.message);
    console.log('');
  }

  // 5. Check OAuth redirect URI configuration
  console.log('--- Step 5: OAuth Configuration Check ---');
  const redirectUri = `${APP_URL}/api/oauth/slack/callback`;
  console.log('Expected redirect URI:', redirectUri);
  console.log('');
  console.log('⚠️  Make sure this EXACT URI is configured in your Slack app:');
  console.log('   1. Go to https://api.slack.com/apps');
  console.log('   2. Select your app');
  console.log('   3. OAuth & Permissions → Redirect URLs');
  console.log(`   4. Verify this URL is listed: ${redirectUri}`);
  console.log('');

  // 6. Test OAuth URL generation
  console.log('--- Step 6: OAuth URL Test ---');
  const oauthParams = new URLSearchParams({
    client_id: SLACK_CLIENT_ID,
    scope: 'chat:write,users:read,users:read.email,channels:read,im:write',
    redirect_uri: redirectUri,
    state: 'test-state',
  });
  const oauthUrl = `https://slack.com/oauth/v2/authorize?${oauthParams.toString()}`;
  console.log('OAuth URL:', oauthUrl.substring(0, 100) + '...');
  console.log('');

  // 7. Check cookie settings for ngrok
  console.log('--- Step 7: Cookie Configuration Check ---');
  const isHttps = APP_URL?.startsWith('https');
  console.log('APP_URL protocol:', isHttps ? 'HTTPS' : 'HTTP');
  console.log('NODE_ENV:', process.env.NODE_ENV);
  if (isHttps && process.env.NODE_ENV !== 'production') {
    console.log('⚠️  CRITICAL: App runs over HTTPS (ngrok) but NODE_ENV is not production.');
    console.log('   Cookies set with secure:true only when NODE_ENV=production will be DROPPED.');
    console.log('   Fix: Set cookie secure flag based on HTTPS, not just NODE_ENV.');
    console.log('   This is likely why OAuth fails — state/userId cookies are lost!');
  } else {
    console.log('✅ Cookie configuration looks correct');
  }
  console.log('');

  // 8. Test database connection for Slack user lookup
  console.log('--- Step 8: Database Check (Slack users) ---');
  try {
    const { PrismaClient } = require('@prisma/client');
    const prisma = new PrismaClient();
    const slackUsers = await prisma.users.findMany({
      where: { SlackUserId: { not: null } },
      select: { UserId: true, Email: true, SlackUserId: true, SlackTeamName: true },
    });
    console.log('Users with Slack connected:', slackUsers.length);
    for (const u of slackUsers) {
      console.log(`  - ${u.Email} (Slack: ${u.SlackUserId}, Team: ${u.SlackTeamName})`);
    }
    if (slackUsers.length === 0) {
      console.log('⚠️  No users have Slack connected in the database.');
      console.log('   This means OAuth callback never completed successfully.');
    }
    await prisma.$disconnect();
  } catch (e) {
    console.error('❌ Database error:', e.message);
  }

  console.log('');
  console.log('=== Diagnostic Complete ===');
}

testSlack();
