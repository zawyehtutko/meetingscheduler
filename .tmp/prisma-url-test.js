const { PrismaClient } = require('@prisma/client');

const urls = [
  "sqlserver://meeting-scheduler-sql.database.windows.net:1433;database=MeetingSchedulerDB;user=admindb;password=P@ssw0rd;encrypt=true;trustServerCertificate=true;connectionTimeout=30",
  "sqlserver://meeting-scheduler-sql.database.windows.net:1433;database=MeetingSchedulerDB;username=admindb;password=P@ssw0rd;encrypt=true;trustServerCertificate=true;connectionTimeout=30",
  "sqlserver://admindb:P%40ssw0rd@meeting-scheduler-sql.database.windows.net:1433;database=MeetingSchedulerDB;encrypt=true;trustServerCertificate=true;connectionTimeout=30",
  "sqlserver://admindb@meeting-scheduler-sql:P%40ssw0rd@meeting-scheduler-sql.database.windows.net:1433;database=MeetingSchedulerDB;encrypt=true;trustServerCertificate=true;connectionTimeout=30"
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
      console.log(' -> code:', e?.code || e?.errorCode || '');
      console.log(' -> msg:', e?.message?.split('\n').slice(-1)[0]);
    } finally {
      try { await prisma.$disconnect(); } catch {}
    }
  }
})();
