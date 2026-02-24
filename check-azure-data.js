const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();

async function check() {
  try {
    const users = await p.users.findMany();
    console.log('Users in Azure DB:', JSON.stringify(users, null, 2));
    console.log('Total users:', users.length);

    const accounts = await p.calendarAccounts.findMany({ include: { OAuthTokens: true } });
    console.log('\nCalendar Accounts:', JSON.stringify(accounts, null, 2));
    console.log('Total accounts:', accounts.length);
  } catch (e) {
    console.error('Error:', e.message);
  } finally {
    await p.$disconnect();
  }
}
check();
