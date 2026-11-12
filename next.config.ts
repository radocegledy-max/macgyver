import { execSync } from 'node:child_process'
import type { NextConfig } from 'next'

/**
 * Verzia aplikácie pre /api/zdravie. Zapečie sa pri builde:
 * 1. premenná APP_VERZIA (napr. z nasadzovacieho skriptu),
 * 2. inak krátky hash aktuálneho commitu,
 * 3. inak „dev“ (build mimo gitu).
 */
function verziaAplikacie(): string {
  const zPremennej = process.env.APP_VERZIA?.trim()
  if (zPremennej) return zPremennej
  try {
    return execSync('git rev-parse --short HEAD', {
      stdio: ['ignore', 'pipe', 'ignore'],
    })
      .toString()
      .trim()
  } catch {
    return 'dev'
  }
}

const nextConfig: NextConfig = {
  output: 'standalone',
  // PDF ponuky: statické rezy písiem čítané za behu (lib/export/pdf/pisma.ts) – standalone ich inak nepribalí.
  // playwright-core je v predvolenom zozname serverExternalPackages Next.js (načíta ho Node, trasovanie ho pribalí).
  outputFileTracingIncludes: {
    '/api/export/pdf': ['./lib/export/pdf/pisma/*.woff2'],
  },
  poweredByHeader: false,
  reactStrictMode: true,
  env: {
    APP_VERZIA: verziaAplikacie(),
  },
  // Bezpečnostné hlavičky, ktoré neposiela nginx (ten posiela HSTS, X-Content-Type-Options,
  // Referrer-Policy, X-Frame-Options a Permissions-Policy). CSP s nonce posiela proxy.ts.
  async headers() {
    return [
      {
        source: '/:cesta*',
        headers: [
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
          { key: 'Cross-Origin-Resource-Policy', value: 'same-origin' },
          { key: 'Origin-Agent-Cluster', value: '?1' },
          { key: 'X-Permitted-Cross-Domain-Policies', value: 'none' },
        ],
      },
    ]
  },
}

export default nextConfig
