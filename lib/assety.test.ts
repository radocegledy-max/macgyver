import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { MAKETA, POCET_IKON_MODULOV, ikonaModulu } from './assety'

const KOREN = fileURLToPath(new URL('..', import.meta.url))
const naDisku = (cesta: string) => join(KOREN, 'public', cesta)

describe('ikonaModulu', () => {
  it('vráti cestu s dvojmiestnym číslom', () => {
    expect(ikonaModulu(1)).toBe('/assets/ikony/ikona-01.webp')
    expect(ikonaModulu(19)).toBe('/assets/ikony/ikona-19.webp')
  })

  it('každá z 19 ikon existuje v public/ a je to WebP', () => {
    for (let cislo = 1; cislo <= POCET_IKON_MODULOV; cislo++) {
      const subor = naDisku(ikonaModulu(cislo))
      expect(existsSync(subor), subor).toBe(true)
      const hlavicka = readFileSync(subor).subarray(0, 12).toString('latin1')
      expect(hlavicka.startsWith('RIFF') && hlavicka.endsWith('WEBP'), subor).toBe(true)
    }
  })

  it.each([0, 20, -1, 1.5, Number.NaN])('odmietne neplatné číslo %s', (cislo) => {
    expect(() => ikonaModulu(cislo)).toThrow(RangeError)
  })
})

describe('MAKETA', () => {
  it('obrázok, model a textúra existujú v public/', () => {
    for (const cesta of Object.values(MAKETA)) expect(existsSync(naDisku(cesta)), cesta).toBe(true)
  })

  it('GLB má platnú hlavičku glTF 2', () => {
    const hlavicka = readFileSync(naDisku(MAKETA.glb)).subarray(0, 8)
    expect(hlavicka.subarray(0, 4).toString('latin1')).toBe('glTF')
    expect(hlavicka.readUInt32LE(4)).toBe(2)
  })

  it('assety v public/ sú bajt po bajte zhodné s podkladmi v docs/dizajn/assets', () => {
    for (const cesta of [...Array.from({ length: POCET_IKON_MODULOV }, (_, i) => ikonaModulu(i + 1)), ...Object.values(MAKETA)]) {
      const zdroj = join(KOREN, 'docs/dizajn', cesta)
      expect(readFileSync(naDisku(cesta)).equals(readFileSync(zdroj)), cesta).toBe(true)
    }
  })
})

describe('odkazy na _blob z prototypu', () => {
  const PRIECINKY = ['app', 'components', 'lib', 'public']
  const TEXTOVE = /\.(tsx?|mts|mjs|js|css|json|html|svg|md)$/

  function subory(priecinok: string): string[] {
    if (!existsSync(priecinok)) return []
    return readdirSync(priecinok).flatMap((meno) => {
      const cesta = join(priecinok, meno)
      return statSync(cesta).isDirectory() ? subory(cesta) : TEXTOVE.test(meno) ? [cesta] : []
    })
  }

  it('v aplikácii nie je žiadny (docs/PRAVIDLA-VYVOJA.md)', () => {
    const vzor = ['/_', 'blob/'].join('') // aby tento test nenašiel sám seba
    const najdene = PRIECINKY.flatMap((p) => subory(join(KOREN, p)))
      .filter((s) => readFileSync(s, 'utf8').includes(vzor))
      .map((s) => relative(KOREN, s))
    expect(najdene).toEqual([])
  })
})
