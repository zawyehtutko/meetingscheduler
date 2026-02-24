interface PrismaErrorLike {
  name?: string;
  code?: string;
  errorCode?: string;
  message?: string;
}

function asPrismaErrorLike(error: unknown): PrismaErrorLike {
  if (!error || typeof error !== 'object') {
    return {};
  }

  return error as PrismaErrorLike;
}

export function getPrismaErrorCode(error: unknown): string | undefined {
  const prismaError = asPrismaErrorLike(error);
  return prismaError.errorCode || prismaError.code;
}

export function isPrismaInitOrTlsError(error: unknown): boolean {
  const prismaError = asPrismaErrorLike(error);
  const code = prismaError.errorCode || prismaError.code || '';
  const name = prismaError.name || '';
  const message = prismaError.message || '';

  return (
    code === 'P1011' ||
    name === 'PrismaClientInitializationError' ||
    message.includes('PrismaClientInitializationError') ||
    message.includes('Error opening a TLS connection')
  );
}
