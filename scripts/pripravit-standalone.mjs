// Po `next build`: standalone výstup neobsahuje public/ ani .next/static/ (Next.js ich nekopíruje,
// aby ich mohla servírovať CDN). U nás ich servíruje sám server.js, preto ich skopírujeme k nemu.
// Spúšťa sa automaticky v `pnpm build`.
import { cpSync, existsSync, rmSync } from 'node:fs'
import { join } from 'node:path'

if (process.env.VERCEL) {
  console.log('Vercel build – preskakujem prípravu standalone výstupu.')
  process.exit(0)
}

const koren = process.cwd()
const standalone = join(koren, '.next', 'standalone')

if (!existsSync(join(standalone, 'server.js'))) {
  console.error('Chýba .next/standalone/server.js – spusti najprv `next build` s output: "standalone".')
  process.exit(1)
}

for (const [z, kam] of [
  [join(koren, 'public'), join(standalone, 'public')],
  [join(koren, '.next', 'static'), join(standalone, '.next', 'static')],
]) {
  rmSync(kam, { recursive: true, force: true })
  cpSync(z, kam, { recursive: true })
}

console.log('Standalone pripravený: .next/standalone (public + .next/static skopírované).')
