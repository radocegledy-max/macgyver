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
  poweredByHeader: false,
  reactStrictMode: true,
  env: {
    APP_VERZIA: verziaAplikacie(),
  },
}

export default nextConfig
