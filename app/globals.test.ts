import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { compile } from 'tailwindcss'
import { describe, expect, it } from 'vitest'

/**
 * Stráž dizajnového systému Vzhľadu B (docs/VZHLAD-B.md §2): app/globals.css skompilovaný Tailwindom musí mať tokeny
 * s hodnotami zo zadania (obsah vo svetlom aj tmavom režime, bočný panel), tie isté úlohy farieb v tmavom režime
 * a kontrast textu aspoň 4,5 : 1 na všetkých plochách, kde sa používa – v oboch režimoch aj v bočnom paneli.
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

/** Hodnoty z dizajn manuálu MACGYVER by SPRÁVCOVIA (obsah, svetlý režim). */
const ZADANIE: Record<string, string> = {
  '--color-bg': '#F6F6F9',
  '--color-card': '#FFFFFF',
  '--color-hlavicka': '#FAFAFC',
  '--color-line': '#E2E3EA',
  '--color-line-2': '#ECECF2',
  '--color-ramik': '#D2D4DF',
  '--color-ramik-2': '#B4B8CA',
  '--color-ink': '#2B2B30',
  '--color-ink-2': '#54545A',
  '--color-accent': '#4F65AB',
  '--color-accent-ink': '#364A8A',
  '--color-accent-soft': '#EDF0FA',
  '--color-vybrany': '#F1F3FA',
  '--color-na-akcente': '#FFFFFF',
  '--color-focus': '#4F65AB',
  '--color-profit': '#15803D',
  '--color-profit-soft': '#DCFCE7',
  '--color-warn-ink': '#92400E',
  '--color-warn-soft': '#FEF3C7',
  '--color-error': '#B91C1C',
  '--color-error-soft': '#FEE2E2',
}

/** Hodnoty z dizajn manuálu MACGYVER by SPRÁVCOVIA (tmavý režim obsahu). */
const ZADANIE_TMAVE: Record<string, string> = {
  '--color-bg': '#131418',
  '--color-card': '#1C1D23',
  '--color-hlavicka': '#202128',
  '--color-line': '#2E303B',
  '--color-ink': '#F0F1F5',
  '--color-ink-2': '#B2B4C2',
  '--color-accent': '#95A8DF',
  '--color-vybrany': '#272B3B',
}

/** Bočný panel – Geppetto Apple HIG svetlý panel (#F8F8FA) s akcentom MacGyver by Správcovia. */
const PANEL: Record<string, string> = {
  '--color-panel': '#F8F8FA',
  '--color-panel-ink': '#2B2B30',
  '--color-panel-ink-2': '#54545A',
  '--color-panel-aktivny': '#E8ECF8',
  '--color-panel-line': '#E2E3EA',
  '--color-panel-accent': '#364A8A',
  '--color-panel-buduci': '#B4B8CA',
  '--color-panel-kruh': '#4F65AB',
  '--color-logo': '#8496CC',
}

/** Bočný panel v tmavom režime obsahu (Apple dark sidebar). */
const PANEL_TMAVY: Record<string, string> = {
  '--color-panel': '#18191F',
  '--color-panel-ink': '#F0F1F5',
  '--color-panel-ink-2': '#B2B4C2',
  '--color-panel-aktivny': '#272B3B',
  '--color-panel-line': '#2E303B',
  '--color-panel-accent': '#BAC7EC',
  '--color-panel-buduci': '#5E606D',
  '--color-panel-kruh': '#4F65AB',
}

/** Farebné tokeny obsahu, ktoré musí mať každý režim (tie isté úlohy farieb). */
const FAREBNE = [
  ...Object.keys(ZADANIE),
  '--color-card-2',
  '--color-card-3',
  '--color-pas',
  '--color-ink-3',
  '--color-zaskrtnutie',
  '--color-accent-hover',
  '--color-accent-2',
  '--color-warn',
  '--color-ai',
  '--color-ai-soft',
]

/**
 * Text × plocha, ktoré sa v rozhraní stretávajú (≥ 4,5 : 1). Plné tlačidlo = `na-akcente` na `accent` (aj pri
 * prejdení `accent-hover`); text akcentom iba na bielych a neutrálnych plochách, na akcentovej ploche `accent-ink`.
 */
const TEXTY = ['ink', 'ink-2', 'ink-3', 'accent', 'profit', 'error', 'warn-ink', 'ai']
const PLOCHY = ['bg', 'card', 'card-2', 'hlavicka', 'pas', 'vybrany']
const PARY: [text: string, plocha: string][] = [
  ...TEXTY.flatMap((t) => PLOCHY.map((p): [string, string] => [t, p])),
  ['ink', 'accent-soft'],
  ['ink-2', 'accent-soft'],
  ['accent-ink', 'accent-soft'],
  ['accent-ink', 'accent-2'],
  ['accent-ink', 'card'],
  ['accent-ink', 'vybrany'],
  ['ink', 'card-3'],
  ['ink-2', 'card-3'],
  ['ink-3', 'card-3'],
  ['profit', 'profit-soft'],
  ['warn-ink', 'warn-soft'],
  ['error', 'error-soft'],
  ['ai', 'ai-soft'],
  ['na-akcente', 'accent'],
  ['na-akcente', 'accent-hover'],
]

/** Text × plocha v bočnom paneli (overuje sa v svetlom aj tmavom režime). */
const PARY_PANELA: [text: string, plocha: string][] = [
  ['panel-ink', 'panel'],
  ['panel-ink-2', 'panel'],
  ['panel-accent', 'panel'],
  ['panel-ink', 'panel-aktivny'],
  ['panel-ink-2', 'panel-aktivny'],
  ['panel-accent', 'panel-aktivny'],
  ['panel-accent', 'panel-line'],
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

describe('tokeny v app/globals.css (Geppetto Apple HIG × MacGyver by Správcovia)', () => {
  it('svetlý režim má farby zo zadania', async () => {
    const { svetly } = await tokeny()
    expect(Object.fromEntries(Object.keys(ZADANIE).map((k) => [k, svetly.get(k)?.toUpperCase()]))).toEqual(ZADANIE)
  })

  it('tmavý režim obsahu má farby zo zadania; bočný panel sa prispôsobuje svetlému (Geppetto) aj tmavému režimu', async () => {
    const { svetly, tmavy } = await tokeny()
    expect(Object.fromEntries(Object.keys(ZADANIE_TMAVE).map((k) => [k, tmavy.get(k)?.toUpperCase()]))).toEqual(ZADANIE_TMAVE)
    expect(Object.fromEntries(Object.keys(PANEL).map((k) => [k, svetly.get(k)?.toUpperCase()]))).toEqual(PANEL)
    expect(Object.fromEntries(Object.keys(PANEL_TMAVY).map((k) => [k, tmavy.get(k)?.toUpperCase()]))).toEqual(PANEL_TMAVY)
  })

  it('tmavý režim má tie isté úlohy farieb (všetky farebné tokeny) a je skutočne tmavý', async () => {
    const { svetly, tmavy } = await tokeny()
    for (const t of FAREBNE) {
      expect(farba(svetly, 'svetly', t), t).toMatch(/^#/)
      expect(farba(tmavy, 'tmavy', t), t).toMatch(/^#/)
    }
    expect(jas(farba(tmavy, 'tmavy', '--color-bg'))).toBeLessThan(0.02)
    expect(jas(farba(tmavy, 'tmavy', '--color-ink'))).toBeGreaterThan(0.8)
  })

  it('text má kontrast aspoň 4,5 : 1 na každej svojej ploche v oboch režimoch', async () => {
    const { svetly, tmavy } = await tokeny()
    const pod: string[] = []
    for (const [rezim, t] of [['svetly', svetly], ['tmavy', tmavy]] as const) {
      for (const [text, plocha] of PARY) {
        const pomer = kontrast(farba(t, rezim, `--color-${text}`), farba(t, rezim, `--color-${plocha}`))
        if (pomer < 4.5) pod.push(`${rezim}: ${text} na ${plocha} = ${pomer.toFixed(2)}`)
      }
      for (const [text, plocha] of PARY_PANELA) {
        const pomer = kontrast(farba(t, rezim, `--color-${text}`), farba(t, rezim, `--color-${plocha}`))
        if (pomer < 4.5) pod.push(`${rezim} panel: ${text} na ${plocha} = ${pomer.toFixed(2)}`)
      }
      const pomerKruh = kontrast('#FFFFFF', farba(t, rezim, '--color-panel-kruh'))
      if (pomerKruh < 4.5) pod.push(`${rezim} panel: biela na panel-kruh = ${pomerKruh.toFixed(2)}`)
    }
    expect(pod).toEqual([])
  })

  it('obrys focusu, upozornenia a vybraného stavu je viditeľný (≥ 3 : 1 na pozadí)', async () => {
    const { svetly, tmavy } = await tokeny()
    for (const [rezim, t] of [['svetly', svetly], ['tmavy', tmavy]] as const) {
      for (const n of ['focus', 'accent', 'warn', 'zaskrtnutie']) {
        expect(kontrast(farba(t, rezim, `--color-${n}`), farba(t, rezim, '--color-bg')), `${rezim} ${n}`).toBeGreaterThanOrEqual(3)
      }
    }
  })

  it('farby skupín v rozhraní nie sú: žiadna obrazovka nepoužíva tokeny skupín ani --g / data-g; tokeny ostávajú iba pre PDF', async () => {
    const { readdirSync, statSync } = await import('node:fs')
    const subory: string[] = []
    const prejdi = (priecinok: string) => {
      for (const meno of readdirSync(join(KOREN, priecinok))) {
        const cesta = join(priecinok, meno)
        if (statSync(join(KOREN, cesta)).isDirectory()) prejdi(cesta)
        else if (/\.tsx?$/.test(meno) && !/\.test\.tsx?$/.test(meno)) subory.push(cesta)
      }
    }
    for (const p of ['app', 'components']) prejdi(p)
    const skupiny = /\b(?:bg|text|ring|border|fill|stroke|outline|decoration|from|to)-(?:stavba|povrchy|interier|rezia)\b|data-g\b|var\(--g\b/
    expect(subory.filter((s) => skupiny.test(readFileSync(join(KOREN, s), 'utf8')))).toEqual([])
    expect(globals).not.toMatch(/--g[:\s]|--g-ink|--g-soft|@utility elev-|--color-night/)
  })

  it('jedno písmo Manrope, žiadny Inter, Sora ani bodky; rozmazaný tieň iba v utilite `tien`', async () => {
    const { svetly } = await tokeny()
    expect(svetly.get('--font-sans')).toMatch(/^var\(--pismo-manrope\)/)
    expect(svetly.has('--font-display')).toBe(false)
    expect(globals).not.toMatch(/sora|pismo-inter/i)
    expect(globals).not.toMatch(/@utility dots/)
    expect(globals).not.toMatch(/radial-gradient/)
    // tiene: rámiky (`inset` alebo 0 0 0 1px) – jediný rozmazaný je mäkký tieň dialógu, panela a ponuky (`tien`)
    const tiene = [...globals.matchAll(/(@utility [\w-]+ \{\s*)?box-shadow:\s*([^;]+);/g)].map((m) => ({ utilita: m[1] ?? '', hodnota: m[2] ?? '' }))
    expect(tiene.length).toBeGreaterThan(0)
    for (const t of tiene) {
      if (t.utilita.includes('@utility tien ')) expect(t.hodnota).toMatch(/^0 0 0 1px var\(--color-line\), /)
      else expect(t.hodnota, t.hodnota).toMatch(/^(none|(inset )?0 0 0 [12](\.5)?px var\(--color-[\w-]+\))$/)
    }
  })

  it('typografia: základ 14 px / 1,45, štítok stĺpca 11 px / 800 verzálkami', async () => {
    const { svetly } = await tokeny()
    expect(svetly.get('--text-base')).toBe('0.875rem')
    expect(svetly.get('--text-base--line-height')).toBe('1.45')
    const vystup = await skompiluj(['stitok-stlpca'])
    expect(vystup).toMatch(/\.stitok-stlpca \{\s*font-size: 11px;\s*line-height: 1\.4;\s*font-weight: 800;\s*letter-spacing: 0\.06em;\s*text-transform: uppercase;/)
  })

  it('tvary: box 16 px (Geppetto Apple HIG), tlačidlo a pole 10 px; utility rámikov, tieňa a šírky obsahu existujú', async () => {
    const { svetly } = await tokeny()
    expect(svetly.get('--radius-card')).toBe('1rem')
    expect(svetly.get('--radius-xl')).toBe('0.625rem')
    const vystup = await skompiluj(['ramik', 'ramik-pola', 'ramik-vybrany', 'tien', 'max-w-obsah', 'max-w-siroky', 'rounded-card', 'bg-pas', 'text-accent'])
    expect(vystup).toMatch(/\.ramik \{\s*box-shadow: inset 0 0 0 1px var\(--color-line\)/)
    expect(vystup).toMatch(/\.ramik-pola \{\s*box-shadow: inset 0 0 0 1px var\(--color-ramik\)/)
    expect(vystup).toMatch(/\.ramik-vybrany \{\s*box-shadow: inset 0 0 0 2px var\(--color-accent\)/)
    expect(vystup).toMatch(/\.tien \{\s*box-shadow: 0 0 0 1px var\(--color-line\), /)
    expect(vystup).toMatch(/\.max-w-obsah \{\s*max-width: var\(--container-obsah\)/)
    expect(premenne(vystup, ':root, :host').get('--container-obsah')).toBe('75rem')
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
