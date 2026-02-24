import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  output: 'standalone',
  outputFileTracingIncludes: {
    '/api/**': [
      './node_modules/.prisma/**',
      './node_modules/@prisma/client/**',
    ],
  },
  allowedDevOrigins: [
    'meeting-scheduler-app-dev.azurewebsites.net',
    'http://meeting-scheduler-app-dev.azurewebsites.net',
    'https://meeting-scheduler-app-dev.azurewebsites.net',
    'doughty-unquickly-maurita.ngrok-free.dev',
    'http://doughty-unquickly-maurita.ngrok-free.dev',
    'https://doughty-unquickly-maurita.ngrok-free.dev'
  ],
  turbopack: {
    root: __dirname,
  },
};

export default nextConfig;
