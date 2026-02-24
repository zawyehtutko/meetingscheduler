import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

/**
 * Health check endpoint for Azure App Service
 * Tests database connectivity and returns service status
 */
export async function GET() {
  try {
    const dbInfo = await prisma.$queryRaw<Array<{ version: string; database_name: string }>>`SELECT @@VERSION as version, DB_NAME() as database_name`;
    const dbHost = process.env.DATABASE_URL?.match(/(localhost|[\w-]+\.database\.windows\.net)/)?.[1] || 'unknown';

    return NextResponse.json({
      status: 'healthy',
      timestamp: new Date().toISOString(),
      database: 'connected',
      databaseHost: dbHost,
      databaseName: dbInfo[0]?.database_name || 'unknown',
      isAzureSQL: dbInfo[0]?.version?.includes('Azure') || false,
      service: 'meeting-scheduler',
      version: process.env.npm_package_version || '0.1.0',
      appUrl: process.env.NEXT_PUBLIC_APP_URL || 'not set',
      websocket: {
        enabled: false,
      },
    });
  } catch (error) {
    console.error('Health check failed:', error);

    return NextResponse.json(
      {
        status: 'unhealthy',
        timestamp: new Date().toISOString(),
        database: 'disconnected',
        error: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 503 }
    );
  }
}
