import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Netlify's deploy context (production, branch-deploy, deploy-preview), baked in at build.
  env: { DEPLOY_CONTEXT: process.env.CONTEXT ?? 'dev' },
  serverExternalPackages: ['@react-pdf/renderer'],
  outputFileTracingIncludes: {
    '/api/briefs/[id]/pdf': ['./lib/pdf/fonts/**/*', './public/brand/thought-collective-mark.png', './public/brand/sonant-mark-light.png'],
  },
  experimental: {
    serverActions: {
      bodySizeLimit: '50mb',
    },
  },
  async redirects() {
    return [
      { source: '/browse', destination: '/briefs', permanent: true },
      { source: '/browse/:id', destination: '/briefs/:id', permanent: true },
      { source: '/submissions', destination: '/dashboard', permanent: false },
      { source: '/music', destination: '/dashboard', permanent: false },
      // Old pages, now covered by houses.
      { source: '/catalogs', destination: '/houses', permanent: false },
      { source: '/catalog', destination: '/houses', permanent: false },
      { source: '/community', destination: '/practice', permanent: false },
      { source: '/generator', destination: '/practice/new', permanent: false },
      { source: '/thought-collective', destination: '/thoughtcollective', permanent: false },
      { source: '/royalties', destination: '/', permanent: false },
    ];
  },
};

export default nextConfig;
