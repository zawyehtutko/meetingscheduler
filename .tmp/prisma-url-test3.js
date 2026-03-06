const { PrismaClient } = require('@prisma/client');
const u = "sqlserver://meeting-scheduler-sql.database.windows.net:1433;database=MeetingSchedulerDB;user=admindb@meeting-scheduler-sql;password=P@ssw0rd;encrypt=true;trustServerCertificate=true;connectionTimeout=30";
const prisma = new PrismaClient({ datasources: { db: { url: u } } });
prisma.calendarAccounts.findMany({ take: 1 })
  .then((rows) => console.log('OK', rows.length))
  .catch((e) => {
    console.log('NAME', e?.name);
    console.log('MSG', e?.message?.split('\n').slice(-1)[0]);
  })
  .finally(() => prisma.$disconnect().catch(() => {}));
