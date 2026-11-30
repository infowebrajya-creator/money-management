import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@mymoney/business-logic', '@mymoney/shared-types', '@mymoney/transaction-engine', '@mymoney/ui', '@mymoney/validation'],
};

export default nextConfig;
