const { PrismaClient } = require('@prisma/client');

const urls = [
  "sqlserver://meeting-scheduler-sql.database.windows.net:1433;database=MeetingSchedulerDB;user=admindb;password=P@ssw0rd;encrypt=false;trustServerCertificate=true;connectionTimeout=30",
  "sqlserver://meeting-scheduler-sql.database.windows.net:1433;database=MeetingSchedulerDB;user=admindb;password=P@ssw0rd;encrypt=true;trustServerCertificate=false;connectionTimeout=30"
];

(async () => {
  for (const u of urls) {
    const prisma = new PrismaClient({ datasources: { db: { url: u } } });
    try {
      await prisma.calendarAccounts.findMany({ take: 1 });
      console.log('OK', u);
    } catch (e) {
      console.log('FAIL', u);
      console.log(' -> name:', e?.name);
      console.log(' -> msg:', e?.message?.split('\n').slice(-1)[0]);
    } finally {
      try { await prisma.$disconnect(); } catch {}
    }
  }
})();
