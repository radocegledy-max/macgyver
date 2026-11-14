/**
 * Písma PDF ako base64 pre `@font-face` v šablóne.
 *
 * Statické rezy Inter (400, 500, 600) a Sora (700, 800) v `lib/export/pdf/pisma` vznikli z variabilných písiem
 * (kedysi v app/pisma; aplikácia má od Vzhľadu B Manrope, PDF ostáva pri Interi a Sore – licencie SIL OFL 1.1 sú
 * pri rezoch: `OFL-Inter.txt`, `OFL-Sora.txt`) skriptom `scripts/pisma-pdf.py`: variabilné písmo by Chromium vložil do PDF ako Type 3
 * (väčší súbor, horší text), statické vloží ako TrueType s podmnožinou znakov. Čítajú sa raz za beh procesu;
 * v standalone builde ich pribalí `outputFileTracingIncludes` v next.config.ts (trasa /api/export/pdf).
 */
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { PismaPdf, RezPisma } from './sablona'

const REZY: Omit<RezPisma, 'base64'>[] = [
  ...([400, 500, 600] as const).flatMap((vaha) =>
    (['latin', 'latin-ext'] as const).map((podmnozina) => ({ rodina: 'Inter' as const, vaha, podmnozina })),
  ),
  ...([700, 800] as const).flatMap((vaha) =>
    (['latin', 'latin-ext'] as const).map((podmnozina) => ({ rodina: 'Sora' as const, vaha, podmnozina })),
  ),
]

let nacitane: Promise<PismaPdf> | null = null

/** Priečinok s písmami PDF v koreni aplikácie (vývoj, testy aj standalone – `process.cwd()`). */
export function priecinokPisiem(): string {
  return join(process.cwd(), 'lib', 'export', 'pdf', 'pisma')
}

export function suborRezu(r: Omit<RezPisma, 'base64'>): string {
  return `${r.rodina.toLowerCase()}-${r.vaha}-${r.podmnozina}.woff2`
}

export function nacitajPisma(): Promise<PismaPdf> {
  nacitane ??= Promise.all(
    REZY.map(async (r) => ({ ...r, base64: (await readFile(join(priecinokPisiem(), suborRezu(r)))).toString('base64') })),
  ).catch((e: unknown) => {
    nacitane = null
    throw e
  })
  return nacitane
}
