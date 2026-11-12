import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { compile } from 'tailwindcss'
import { describe, expect, it } from 'vitest'

/**
 * Stráž tokenov: app/globals.css skompilovaný rovnakým Tailwindom (4.3.5) s triedami, ktoré používa
 * prototyp, musí dať to isté CSS ako docs/dizajn/artboardy/rozpocet.css – okrem zámerných rozdielov nižšie.
 */

const KOREN = fileURLToPath(new URL('..', import.meta.url))
const TAILWIND = dirname(createRequire(join(KOREN, 'package.json')).resolve('tailwindcss/package.json'))

const prototyp = readFileSync(join(KOREN, 'docs/dizajn/artboardy/rozpocet.css'), 'utf8')
const globals = readFileSync(join(KOREN, 'app/globals.css'), 'utf8')

/** Zámerné rozdiely oproti prototypu (pozri hlavičku globals.css). */
const ZAMERNE_ROZDIELY: [hladaj: string, nahrad: string][] = [
  // písma dodáva next/font (samohostované, so záložnou rodinou „Inter Fallback“ / „Sora Fallback“)
  ['--font-sans: "Inter",', '--font-sans: var(--pismo-inter),'],
  ['--font-display: "Sora",', '--font-display: var(--pismo-sora),'],
  // .sc-interp patrí iba runtime-u dizajnového nástroja (rozbor §8.4)
  ['  .sc-interp {\n    font: inherit;\n    color: inherit;\n  }\n', ''],
  // prístupnosť (docs/ODCHYLKY.md): focus Tabom sa neschová pod lepiacu lištu (WCAG 2.4.11)…
  [
    '    --rz-shadow-pop: 0 2px 6px rgb(22 26 45 / 0.08), 0 30px 70px -16px rgb(22 26 45 / 0.32);\n  }\n',
    '    --rz-shadow-pop: 0 2px 6px rgb(22 26 45 / 0.08), 0 30px 70px -16px rgb(22 26 45 / 0.32);\n    scroll-padding-top: 124px;\n    @media (width >= 48rem) {\n      scroll-padding-top: 72px;\n    }\n  }\n',
  ],
  // …a tlačidlo kalendára v poli dátumu má viditeľný focus (WCAG 2.4.7)
  [
    '  :focus-visible {\n    outline: 3px solid var(--color-focus);\n    outline-offset: 2px;\n  }\n',
    '  :focus-visible {\n    outline: 3px solid var(--color-focus);\n    outline-offset: 2px;\n  }\n  input[type="date"]:focus-within {\n    outline: 3px solid var(--color-focus);\n    outline-offset: 2px;\n  }\n',
  ],
  // vedomá výnimka ANALYZA R55: text skupiny Interiér vo svetlom režime o odtieň tmavší (#0B7F5A má na card-2 4,39 : 1
  // a na --color-interier-soft 4,43 : 1) – kontrast stráži test nižšie; rozpocet.css ostáva nezmenený
  ['    --color-interier-ink: #0B7F5A;\n', '    --color-interier-ink: #0B7D59;\n'],
]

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

/** Všetky triedy, ktoré sa v rozpocet.css objavujú v selektoroch (s odstránenými escape znakmi). */
function triedyPrototypu(): Set<string> {
  const triedy = new Set<string>()
  for (const m of prototyp.matchAll(/\.((?:\\.|[A-Za-z0-9_-])+)/g)) {
    if (m[1]) triedy.add(m[1].replace(/\\(.)/g, '$1'))
  }
  return triedy
}

/** Premenné `--x: hodnota` z prvého bloku so zadaným selektorom. */
function premenne(css: string, selektor: string): Map<string, string> {
  const zaciatok = css.indexOf(`${selektor} {`)
  if (zaciatok < 0) throw new Error(`Blok ${selektor} sa v CSS nenašiel.`)
  const telo = css.slice(zaciatok, css.indexOf('\n  }', zaciatok))
  return new Map([...telo.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1] ?? '', (m[2] ?? '').replace(/\s+/g, ' ')]))
}

function bezHlavicky(css: string) {
  return css.replace(/^\/\*! tailwindcss v[^*]*\*\/\n/, '')
}

/** Relatívna jas farby #RRGGBB podľa WCAG 2.2 (sRGB). */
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

const SKUPINY = ['stavba', 'povrchy', 'interier', 'rezia'] as const

describe('tokeny v app/globals.css', () => {
  it('používa ten istý Tailwind ako prototyp (4.3.5)', async () => {
    const verziaPrototypu = /tailwindcss v([\d.]+)/.exec(prototyp)?.[1]
    const { version } = (await import('tailwindcss/package.json', { with: { type: 'json' } })).default
    expect(version).toBe(verziaPrototypu)
  })

  it('svetlé a tmavé tokeny majú rovnaké názvy a hodnoty ako rozpocet.css', async () => {
    let ocakavane = prototyp
    for (const [hladaj, nahrad] of ZAMERNE_ROZDIELY) ocakavane = ocakavane.replace(hladaj, nahrad)
    const vystup = await skompiluj(triedyPrototypu())

    for (const selektor of [':root, :host', '[data-theme="dark"]', '[data-g="stavba"]', '[data-g="rezia"]']) {
      expect(Object.fromEntries(premenne(vystup, selektor)), selektor).toEqual(
        Object.fromEntries(premenne(ocakavane, selektor)),
      )
    }
  })

  it('celé skompilované CSS sa zhoduje s rozpocet.css (okrem zámerných rozdielov)', async () => {
    let ocakavane = bezHlavicky(prototyp)
    for (const [hladaj, nahrad] of ZAMERNE_ROZDIELY) {
      expect(ocakavane, `zámerný rozdiel „${hladaj.trim()}“ sa v prototype nenašiel`).toContain(hladaj)
      ocakavane = ocakavane.replace(hladaj, nahrad)
    }
    expect(bezHlavicky(await skompiluj(triedyPrototypu()))).toBe(ocakavane)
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

  it('R55: text skupiny (--g-ink) má kontrast aspoň 4,5 : 1 na card, card-2, bg a --g-soft vo svetlom aj tmavom režime', async () => {
    const vystup = await skompiluj(triedyPrototypu())
    const svetly = premenne(vystup, ':root, :host')
    const tmavy = premenne(vystup, '[data-theme="dark"]')
    const pomery: Record<string, number> = {}
    for (const [rezim, tokeny] of [['svetly', svetly], ['tmavy', tmavy]] as const) {
      const farba = (nazov: string) => {
        const v = tokeny.get(nazov)
        if (!v || !/^#[0-9A-F]{6}$/i.test(v)) throw new Error(`${rezim}: ${nazov} = ${v}`)
        return v
      }
      for (const g of SKUPINY) {
        const ink = farba(`--color-${g}-ink`)
        for (const podklad of ['card', 'card-2', 'bg', `${g}-soft`]) {
          pomery[`${rezim} ${g} na ${podklad}`] = kontrast(ink, farba(`--color-${podklad}`))
        }
      }
    }
    const pod = Object.entries(pomery).filter(([, x]) => x < 4.5)
    expect(pod, 'pod 4,5 : 1').toEqual([])
    // Interiér: nová farba tesne vyhovie na card-2 (4,50), odtieň prototypu nie
    expect(svetly.get('--color-interier-ink')).toBe('#0B7D59')
    expect(pomery['svetly interier na card-2']).toBeGreaterThan(4.5)
    expect(kontrast('#0B7F5A', '#EEF0F6')).toBeLessThan(4.4)
    expect(kontrast('#0B7F5A', '#DDF7EE')).toBeLessThan(4.5)
    // o krok svetlejší odtieň toho istého tónu (HSL svetlosť 26,9 %) ešte nevyhovie – #0B7D59 je najbližší vyhovujúci
    expect(kontrast('#0B7E5A', '#EEF0F6')).toBeLessThan(4.5)
  })

  it('farba 3D štítku skupiny je jej svetlý odtieň -ink z tokenov (aj Interiér podľa R55)', async () => {
    const { SKUPINY: katalog } = await import('@/lib/moduly')
    const vystup = await skompiluj(triedyPrototypu())
    const svetly = premenne(vystup, ':root, :host')
    expect(Object.fromEntries(katalog.map((s) => [s.kluc, s.farbaStitku]))).toEqual(Object.fromEntries(SKUPINY.map((g) => [g, svetly.get(`--color-${g}-ink`)])))
  })

  it('variant dark: sa riadi data-theme, nie systémom', async () => {
    const vystup = await skompiluj(['dark:bg-card'])
    expect(vystup).toContain(':where([data-theme="dark"], [data-theme="dark"] *)')
    expect(vystup).not.toContain('prefers-color-scheme')
  })
})
