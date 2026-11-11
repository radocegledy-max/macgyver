// Zavádzač modulov pre skripty v Node 22 (bez ďalších závislostí):
//   node --import ./scripts/zavadzac.mjs --experimental-transform-types scripts/…/skript.ts
// Doplní to, čo inak robí bundler Next.js / Vite pre kód v lib/: alias „@/…“ z tsconfig.json a importy
// bez prípony („./importer“ → ./importer.ts, „./schema“ → ./schema/index.ts). Balíky v node_modules rieši Node sám.
import { existsSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { fileURLToPath } from 'node:url'

const KOREN = new URL('../', import.meta.url)
const PRIPONY = ['.ts', '.tsx', '/index.ts', '/index.tsx']

registerHooks({
  resolve(specifier, context, nextResolve) {
    const nasRodic = Boolean(context.parentURL?.startsWith('file:')) && !context.parentURL?.includes('/node_modules/')
    const alias = specifier.startsWith('@/')
    const relativny = specifier.startsWith('./') || specifier.startsWith('../')
    if (!nasRodic || !(alias || relativny)) return nextResolve(specifier, context)
    const url = alias ? new URL(specifier.slice(2), KOREN) : new URL(specifier, context.parentURL)
    if (/\.[cm]?[jt]sx?$|\.json$/.test(url.pathname) && existsSync(fileURLToPath(url))) {
      return nextResolve(url.href, context)
    }
    for (const pripona of PRIPONY) {
      const kandidat = new URL(url.href.replace(/\/$/, '') + pripona)
      if (existsSync(fileURLToPath(kandidat))) return nextResolve(kandidat.href, context)
    }
    return nextResolve(url.href, context)
  },
})
