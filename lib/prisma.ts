import prismaClientPackage from '@prisma/client';

/**
 * Singleton Prisma Client instance for Next.js
 * Prevents multiple client instances during hot reloads in development
 * Detects DATABASE_URL changes and recreates the client if needed
 */

type PrismaClientInstance = {
  $disconnect: () => Promise<void>;
  [key: string]: any;
};

type PrismaClientCtor = new (options?: {
  log?: Array<'error' | 'warn'>;
}) => PrismaClientInstance;

const MissingPrismaClient = class {
  constructor() {
    throw new Error('Prisma client is not generated. Run "npx prisma generate" to continue.');
  }
} as unknown as PrismaClientCtor;

const PrismaClient = (
  (prismaClientPackage as unknown as { PrismaClient?: PrismaClientCtor }).PrismaClient ||
  MissingPrismaClient
) as PrismaClientCtor;

const globalForPrisma = global as unknown as {
  prisma: PrismaClientInstance;
  prismaDbUrl?: string;
};

function createPrismaClient(): PrismaClientInstance {
  return new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
  });
}

// Detect if DATABASE_URL changed (e.g., switched between local and Azure SQL)
// If so, disconnect old client and create a new one
const currentDbUrl = process.env.DATABASE_URL || '';
if (globalForPrisma.prisma && globalForPrisma.prismaDbUrl !== currentDbUrl) {
  // DATABASE_URL changed — disconnect old client
  globalForPrisma.prisma.$disconnect().catch(() => {});
  globalForPrisma.prisma = createPrismaClient();
  globalForPrisma.prismaDbUrl = currentDbUrl;
}

export const prisma =
  globalForPrisma.prisma || createPrismaClient();

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
  globalForPrisma.prismaDbUrl = currentDbUrl;
}

export default prisma;
