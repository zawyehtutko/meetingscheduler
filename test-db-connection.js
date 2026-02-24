// Test Database Connection Script
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient({
  log: ['query', 'info', 'warn', 'error'],
});

async function testConnection() {
  console.log('🔍 Testing database connection...\n');
  console.log('DATABASE_URL:', process.env.DATABASE_URL?.replace(/:[^:@]+@/, ':****@') || 'NOT SET');
  console.log('');

  try {
    // Test 1: Simple connection test
    console.log('Test 1: Attempting to connect to database...');
    await prisma.$connect();
    console.log('✅ Successfully connected to database!\n');

    // Test 2: Run a simple query
    console.log('Test 2: Running a test query...');
    const result = await prisma.$queryRaw`SELECT @@VERSION as version, DB_NAME() as database_name`;
    console.log('✅ Query executed successfully!');
    console.log('Database:', result[0]?.database_name || 'Unknown');
    console.log('SQL Server Version:', result[0]?.version?.substring(0, 100) || 'Unknown');
    console.log('');

    // Test 3: Check if tables exist
    console.log('Test 3: Checking database schema...');
    const tables = await prisma.$queryRaw`
      SELECT TABLE_NAME 
      FROM INFORMATION_SCHEMA.TABLES 
      WHERE TABLE_TYPE = 'BASE TABLE' 
      AND TABLE_CATALOG = DB_NAME()
      ORDER BY TABLE_NAME
    `;
    
    if (tables.length > 0) {
      console.log('✅ Found', tables.length, 'tables in database:');
      tables.forEach((table, index) => {
        console.log(`   ${index + 1}. ${table.TABLE_NAME}`);
      });
    } else {
      console.log('⚠️  No tables found. You may need to run migrations:');
      console.log('   npx prisma migrate deploy');
    }
    console.log('');

    // Test 4: Check specific tables
    console.log('Test 4: Checking for required application tables...');
    const requiredTables = [
      'Users',
      'CalendarAccounts',
      'SchedulingRequests',
      'Participants',
      'ProposedSlots',
      'Events'
    ];

    const tableNames = tables.map(t => t.TABLE_NAME);
    const missingTables = requiredTables.filter(table => !tableNames.includes(table));

    if (missingTables.length === 0) {
      console.log('✅ All required tables exist!');
    } else {
      console.log('⚠️  Missing tables:', missingTables.join(', '));
      console.log('   Run migrations: npx prisma migrate deploy');
    }
    console.log('');

    // Test 5: Try to count records in Users table (if exists)
    if (tableNames.includes('Users')) {
      console.log('Test 5: Checking Users table...');
      const userCount = await prisma.users.count();
      console.log('✅ Users table accessible. Record count:', userCount);
    }

    console.log('\n✨ DATABASE CONNECTION TEST PASSED! ✨\n');
    return true;

  } catch (error) {
    console.error('\n❌ DATABASE CONNECTION FAILED!\n');
    console.error('Error Details:');
    console.error('  Code:', error.code);
    console.error('  Message:', error.message);
    
    if (error.message.includes('Login failed')) {
      console.error('\n🔧 Troubleshooting: Authentication Error');
      console.error('  - Check username and password in DATABASE_URL');
      console.error('  - Verify SQL Server allows SQL authentication');
      console.error('  - Check if user exists and has proper permissions');
    } else if (error.message.includes('timeout') || error.message.includes('ETIMEDOUT')) {
      console.error('\n🔧 Troubleshooting: Connection Timeout');
      console.error('  - Check if SQL Server is running');
      console.error('  - Verify server address and port');
      console.error('  - Check firewall settings');
      console.error('  - Ensure SQL Server allows remote connections');
    } else if (error.message.includes('ECONNREFUSED')) {
      console.error('\n🔧 Troubleshooting: Connection Refused');
      console.error('  - SQL Server may not be running');
      console.error('  - Check if port 1433 is correct');
      console.error('  - Verify TCP/IP is enabled in SQL Server Configuration');
    } else if (error.message.includes('database') && error.message.includes('does not exist')) {
      console.error('\n🔧 Troubleshooting: Database Not Found');
      console.error('  - Create the database: CREATE DATABASE MeetingSchedulerDB');
      console.error('  - Or run migrations: npx prisma migrate deploy');
    }
    
    console.error('\nFull error:', error);
    return false;

  } finally {
    await prisma.$disconnect();
    console.log('🔌 Disconnected from database\n');
  }
}

// Run the test
testConnection()
  .then((success) => {
    process.exit(success ? 0 : 1);
  })
  .catch((error) => {
    console.error('Unexpected error:', error);
    process.exit(1);
  });
