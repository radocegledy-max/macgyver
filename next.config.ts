import { execSync } from 'node:child_process'
import type { NextConfig } from 'next'
import { LIMIT_TELA_NEXT } from './lib/subory'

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
  // Na serveri (systemd) beží standalone server; na Verceli používa natívny serverless výstup.
  output: process.env.VERCEL ? undefined : 'standalone',
  serverExternalPackages: ['@sparticuz/chromium'],
  // PDF ponuky: playwright-core je v predvolenom zozname serverExternalPackages Next.js (načíta ho Node a trasovanie
  // pribalí jeho kód), ale súbor browsers.json (revízie prehliadačov) číta za behu cez require s vypočítanou cestou –
  // trasovanie ho nenájde a bez neho sa Chromium nespustí. Na Verceli sa pribalia aj binárky @sparticuz/chromium.
  // Statické rezy písiem číta lib/export/pdf/pisma.ts.
  outputFileTracingIncludes: {
    '/api/export/pdf': [
      './node_modules/playwright-core/browsers.json',
      './node_modules/@sparticuz/chromium/bin/**',
      './lib/export/pdf/pisma/*.woff2',
    ],
    // Nastavenia / Firmy: logo SVG/WebP sa pred uložením vykreslí v tom istom Chromiu do PNG (lib/nastavenia/logo.ts)
    '/nastavenia': ['./node_modules/playwright-core/browsers.json', './node_modules/@sparticuz/chromium/bin/**'],
    '/sprava/firma': ['./node_modules/playwright-core/browsers.json', './node_modules/@sparticuz/chromium/bin/**'],
    '/sprava/firma/[id]': ['./node_modules/playwright-core/browsers.json', './node_modules/@sparticuz/chromium/bin/**'],
  },
  // Import Excelu a PDF (najviac 10 MB, lib/subory.ts): server actions majú predvolene limit tela 1 MB a proxy
  // bufferuje 10 MB – oba limity s rezervou na multipart. Väčší súbor odmietne vlastná kontrola so slovenskou hláškou.
  experimental: {
    serverActions: { bodySizeLimit: LIMIT_TELA_NEXT },
    proxyClientMaxBodySize: LIMIT_TELA_NEXT,
  },
  poweredByHeader: false,
  reactStrictMode: true,
  env: {
    APP_VERZIA: verziaAplikacie(),
  },
  // Bezpečnostné hlavičky (vrátane PWA Service Workera a manifestu). CSP s nonce posiela proxy.ts.
  async headers() {
    return [
      {
        source: '/sw.js',
        headers: [
          { key: 'Content-Type', value: 'application/javascript; charset=utf-8' },
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'Service-Worker-Allowed', value: '/' },
        ],
      },
      {
        source: '/manifest.webmanifest',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=3600' },
        ],
      },
      {
        source: '/:cesta*',
        headers: [
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
          { key: 'Cross-Origin-Resource-Policy', value: 'same-origin' },
          { key: 'Origin-Agent-Cluster', value: '?1' },
          { key: 'X-Permitted-Cross-Domain-Policies', value: 'none' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
        ],
      },
    ]
  },
}

export default nextConfig
