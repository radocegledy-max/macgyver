import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { compile } from 'tailwindcss'
import { describe, expect, it } from 'vitest'

/**
 * Stráž dizajnového systému Konceptu 3 (docs/KONCEPT-3.md §2): app/globals.css skompilovaný Tailwindom musí mať
 * tokeny s hodnotami zo zadania (svetlý režim), tie isté úlohy farieb v tmavom režime a kontrast textu aspoň
 * 4,5 : 1 na všetkých plochách, kde sa používa – v oboch režimoch. Nahrádza test zhody s prototypom.
 */

const KOREN = fileURLToPath(new URL('..', import.meta.url))
const TAILWIND = dirname(createRequire(join(KOREN, 'package.json')).resolve('tailwindcss/package.json'))
const globals = readFileSync(join(KOREN, 'app/globals.css'), 'utf8')

function nacitajStyl(id: string, zaklad: string) {
  const cesta =
    id === 'tailwindcss'
      ? join(TAILWIND, 'index.css')
      : id.startsWith('tailwindcss/')
        ? join(TAILWIND, id.slice('tailwindcss/'.length))
        : join(zaklad, id)
  return Promise.resolve({ path: cesta, base: dirname(cesta), content: readFileSync(cesta, 'utf8') })
}

async function skompiluj(kandidati: Iterable<string>) {
  const kompilator = await compile(globals, { base: join(KOREN, 'app'), loadStylesheet: nacitajStyl })
  return kompilator.build([...kandidati])
}

/** Premenné `--x: hodnota` z prvého bloku so zadaným selektorom. */
function premenne(css: string, selektor: string): Map<string, string> {
  const zaciatok = css.indexOf(`${selektor} {`)
  if (zaciatok < 0) throw new Error(`Blok ${selektor} sa v CSS nenašiel.`)
  const telo = css.slice(zaciatok, css.indexOf('\n  }', zaciatok))
  return new Map([...telo.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1] ?? '', (m[2] ?? '').replace(/\s+/g, ' ')]))
}

/** Relatívny jas farby #RRGGBB podľa WCAG 2.2 (sRGB). */
function jas(hex: string): number {
  const [r, g, b] = (hex.slice(1).match(/../g) ?? []).map((x) => {
    const c = parseInt(x, 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** Kontrastný pomer dvoch farieb (1 – 21). */
function kontrast(a: string, b: string): number {
  const [x, y] = [jas(a), jas(b)].sort((p, q) => q - p) as [number, number]
  return (x + 0.05) / (y + 0.05)
}

/** Hodnoty zo zadania (§2 Farby, svetlý režim). */
const ZADANIE: Record<string, string> = {
  '--color-bg': '#FFFFFF',
  '--color-card': '#FFFFFF',
  '--color-card-2': '#F4F5F7',
  '--color-pas': '#FAFAFB',
  '--color-line': '#E5E7EB',
  '--color-ramik': '#D9DCE3',
  '--color-ink': '#12141C',
  '--color-ink-2': '#5B6272',
  '--color-accent': '#3550E6',
  '--color-accent-soft': '#F3F5FF',
  '--color-focus': '#3550E6',
  '--color-profit': '#0B7A4C',
  '--color-profit-soft': '#DFF5EA',
  '--color-warn-ink': '#6B4A00',
  '--color-warn-soft': '#FFF6DD',
  '--color-error': '#C62828',
  '--color-error-soft': '#FDE8E8',
}

/** Farebné tokeny, ktoré musí mať každý režim (tie isté úlohy farieb). */
const FAREBNE = [
  ...Object.keys(ZADANIE),
  '--color-card-3',
  '--color-ink-3',
  '--color-accent-2',
  '--color-warn',
  '--color-ai',
  '--color-ai-soft',
  '--color-night',
  '--color-night-ink',
]

/**
 * Text × plocha, ktoré sa v rozhraní stretávajú (≥ 4,5 : 1). Hlavné tlačidlo = `bg` na `ink` (čierne s bielym textom,
 * v tmavom režime naopak).
 */
const TEXTY = ['ink', 'ink-2', 'ink-3', 'accent', 'profit', 'error', 'warn-ink', 'ai']
const PLOCHY = ['bg', 'card', 'card-2', 'pas']
const PARY: [text: string, plocha: string][] = [
  ...TEXTY.flatMap((t) => PLOCHY.map((p): [string, string] => [t, p])),
  ['ink', 'accent-soft'],
  ['ink-2', 'accent-soft'],
  ['accent', 'accent-soft'],
  ['accent', 'accent-2'],
  ['ink', 'card-3'],
  ['ink-2', 'card-3'],
  ['ink-3', 'card-3'],
  ['profit', 'profit-soft'],
  ['warn-ink', 'warn-soft'],
  ['error', 'error-soft'],
  ['ai', 'ai-soft'],
  ['night-ink', 'night'],
  ['bg', 'ink'],
]

async function tokeny() {
  const vystup = await skompiluj(['bg-card'])
  return { svetly: premenne(vystup, ':root, :host'), tmavy: premenne(vystup, '[data-theme="dark"]') }
}

function farba(tokeny: Map<string, string>, rezim: string, nazov: string): string {
  const v = tokeny.get(nazov)
  if (!v || !/^#[0-9A-F]{6}$/i.test(v)) throw new Error(`${rezim}: ${nazov} = ${v}`)
  return v
}

describe('tokeny v app/globals.css (Koncept 3 §2)', () => {
  it('svetlý režim má farby zo zadania', async () => {
    const { svetly } = await tokeny()
    expect(Object.fromEntries(Object.keys(ZADANIE).map((k) => [k, svetly.get(k)?.toUpperCase()]))).toEqual(ZADANIE)
  })

  it('tmavý režim má tie isté úlohy farieb (všetky farebné tokeny) a je skutočne tmavý', async () => {
    const { svetly, tmavy } = await tokeny()
    for (const t of FAREBNE) {
      expect(farba(svetly, 'svetly', t), t).toMatch(/^#/)
      expect(farba(tmavy, 'tmavy', t), t).toMatch(/^#/)
    }
    expect(jas(farba(tmavy, 'tmavy', '--color-bg'))).toBeLessThan(0.02)
    expect(jas(farba(tmavy, 'tmavy', '--color-ink'))).toBeGreaterThan(0.85)
  })

  it('text má kontrast aspoň 4,5 : 1 na každej svojej ploche v oboch režimoch', async () => {
    const { svetly, tmavy } = await tokeny()
    const pod: string[] = []
    for (const [rezim, t] of [['svetly', svetly], ['tmavy', tmavy]] as const) {
      for (const [text, plocha] of PARY) {
        const pomer = kontrast(farba(t, rezim, `--color-${text}`), farba(t, rezim, `--color-${plocha}`))
        if (pomer < 4.5) pod.push(`${rezim}: ${text} na ${plocha} = ${pomer.toFixed(2)}`)
      }
    }
    expect(pod).toEqual([])
  })

  it('obrys focusu, upozornenia a vybraného stavu je viditeľný (≥ 3 : 1 na pozadí)', async () => {
    const { svetly, tmavy } = await tokeny()
    for (const [rezim, t] of [['svetly', svetly], ['tmavy', tmavy]] as const) {
      for (const n of ['focus', 'accent', 'warn']) {
        expect(kontrast(farba(t, rezim, `--color-${n}`), farba(t, rezim, '--color-bg')), `${rezim} ${n}`).toBeGreaterThanOrEqual(3)
      }
    }
  })

  it('farby skupín v rozhraní nie sú: tokeny stavba / povrchy / interier / rezia aj --g prekrýva akcent (@layer base)', async () => {
    const vystup = await skompiluj(['bg-stavba', 'text-povrchy-ink', 'bg-interier-soft'])
    // blok `:root` v @layer base (za @layer theme – vyhráva nad pôvodnými hodnotami skupín, ktoré ostávajú iba pre PDF)
    const base = vystup.slice(vystup.indexOf('@layer base {'))
    // všetky bloky `:root {` v base spolu
    const prekrytie = new Map<string, string>()
    for (let i = base.indexOf(':root {'); i >= 0; i = base.indexOf(':root {', i + 1)) for (const [k, v] of premenne(base.slice(i), ':root')) prekrytie.set(k, v)
    expect(prekrytie.get('--g')).toBe('var(--color-accent)')
    for (const g of ['stavba', 'povrchy', 'interier', 'rezia']) {
      expect(prekrytie.get(`--color-${g}`), g).toBe('var(--color-accent)')
      expect(prekrytie.get(`--color-${g}-ink`), g).toBe('var(--color-accent)')
      expect(prekrytie.get(`--color-${g}-soft`), g).toBe('var(--color-accent-soft)')
    }
    expect(vystup.indexOf('@layer theme')).toBeLessThan(vystup.indexOf('@layer base {'))
    expect(vystup).toMatch(/\.bg-stavba \{\s*background-color: var\(--color-stavba\)/)
  })

  it('jedno písmo Inter, žiadna Sora, bodky ani vrhnuté tiene', async () => {
    const { svetly } = await tokeny()
    expect(svetly.get('--font-sans')).toMatch(/^var\(--pismo-inter\)/)
    expect(svetly.get('--font-display')).toBe(svetly.get('--font-sans'))
    expect(globals).not.toMatch(/sora/i)
    expect(globals).not.toMatch(/@utility dots/)
    expect(globals).not.toMatch(/radial-gradient/)
    // tiene sú iba rámiky (`inset` alebo 0 0 0 1px), nikdy rozmazané
    const tiene = [...globals.matchAll(/box-shadow:\s*([^;]+);/g)].map((m) => m[1] ?? '')
    expect(tiene.length).toBeGreaterThan(0)
    for (const t of tiene) expect(t, t).toMatch(/^(inset )?0 0 0 [12]px var\(--color-[\w-]+\)$/)
  })

  it('tvary: karta 14 px, tlačidlo a pole 12 px; utility rámikov a šírky obsahu existujú', async () => {
    const { svetly } = await tokeny()
    expect(svetly.get('--radius-card')).toBe('0.875rem')
    expect(svetly.get('--radius-xl') ?? '0.75rem').toBe('0.75rem')
    const vystup = await skompiluj(['ramik', 'ramik-pola', 'ramik-vybrany', 'max-w-obsah', 'max-w-siroky', 'rounded-card', 'bg-pas', 'text-accent'])
    expect(vystup).toMatch(/\.ramik \{\s*box-shadow: inset 0 0 0 1px var\(--color-line\)/)
    expect(vystup).toMatch(/\.ramik-pola \{\s*box-shadow: inset 0 0 0 1px var\(--color-ramik\)/)
    expect(vystup).toMatch(/\.ramik-vybrany \{\s*box-shadow: inset 0 0 0 2px var\(--color-accent\)/)
    expect(vystup).toMatch(/\.max-w-obsah \{\s*max-width: var\(--container-obsah\)/)
    expect(premenne(vystup, ':root, :host').get('--container-obsah')).toBe('60rem')
    expect(premenne(vystup, ':root, :host').get('--container-siroky')).toBe('75rem')
  })

  it('breakpointy md / lg / xl majú rovnaké hodnoty ako container queries @tab / @lap / @desk', async () => {
    const vystup = await skompiluj(['md:flex', 'lg:flex', 'xl:flex', '@tab:flex', '@lap:flex', '@desk:flex'])
    for (const [media, kontajner, rem] of [
      ['md', 'tab', '48rem'],
      ['lg', 'lap', '64rem'],
      ['xl', 'desk', '80rem'],
    ] as const) {
      expect(vystup).toMatch(new RegExp(`@media \\(width >= ${rem}\\) \\{\\s*\\.${media}\\\\:flex`))
      expect(vystup).toMatch(new RegExp(`@container \\(width >= ${rem}\\) \\{\\s*\\.\\\\@${kontajner}\\\\:flex`))
    }
  })

  it('pohyb: pri prefers-reduced-motion žiadne prechody ani animácie', () => {
    expect(globals).toMatch(/@media \(prefers-reduced-motion: reduce\) \{[^}]*transition-duration: 0s !important;/)
  })

  it('variant dark sa riadi data-theme, nie systémom', async () => {
    const vystup = await skompiluj(['dark:bg-card'])
    expect(vystup).toContain(':where([data-theme="dark"], [data-theme="dark"] *)')
    expect(vystup).not.toContain('prefers-color-scheme')
  })
})
