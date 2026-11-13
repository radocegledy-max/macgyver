/**
 * Pravidlá obrázka cenníka: overenie na serveri (typ z obsahu, 1 MB, 4 000 px) a v prehliadači pred zmenšením
 * (25 MB, 60 Mpx), kedy prekresliť, rozmer po zmenšení, popis a adresa.
 */
import { describe, expect, it } from 'vitest'
import { hlavickaJpeg, hlavickaWebp, png } from '@/lib/testy/obrazky'
import {
  adresaObrazka,
  CIEL_STRANA_PX,
  HLASKY_OBRAZKA,
  MAX_OBRAZOK_B,
  MAX_VSTUP_B,
  overObrazok,
  overVstup,
  popisObrazka,
  rozmerZmenseny,
  trebaPrekreslit,
  TVAR_ID_OBRAZKA,
} from './obrazok'

const text = (t: string) => new TextEncoder().encode(t)
/** Platná hlavička + výplň do danej veľkosti. */
const sVyplnou = (hlavicka: Uint8Array, bajtov: number) => {
  const d = new Uint8Array(bajtov)
  d.set(hlavicka)
  return d
}

describe('overObrazok (server)', () => {
  it('JPEG, PNG a WebP s typom z obsahu', () => {
    expect(overObrazok(png(4, 3))).toEqual({ ok: true, druh: 'png', typ: 'image/png', sirka: 4, vyska: 3 })
    expect(overObrazok(hlavickaJpeg(1200, 1600))).toEqual({ ok: true, druh: 'jpeg', typ: 'image/jpeg', sirka: 1200, vyska: 1600 })
    expect(overObrazok(hlavickaWebp('VP8 ', 1200, 300))).toMatchObject({ ok: true, typ: 'image/webp' })
  })

  it('podvrhnutý súbor s príponou .png: HTML a iné → typ, SVG → vlastná hláška', () => {
    expect(overObrazok(text('<!doctype html><title>x</title><script>alert(1)</script>'))).toEqual({ ok: false, sprava: HLASKY_OBRAZKA.typ })
    expect(overObrazok(text('GIF89a'))).toEqual({ ok: false, sprava: HLASKY_OBRAZKA.typ })
    expect(overObrazok(text('<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'))).toEqual({
      ok: false,
      sprava: HLASKY_OBRAZKA.svg,
    })
  })

  it('prázdny, nad 1 MB, poškodený, nad 4 000 px', () => {
    expect(overObrazok(new Uint8Array())).toEqual({ ok: false, sprava: HLASKY_OBRAZKA.prazdny })
    expect(overObrazok(sVyplnou(hlavickaJpeg(100, 100), MAX_OBRAZOK_B + 1))).toEqual({ ok: false, sprava: HLASKY_OBRAZKA.velky })
    expect(overObrazok(sVyplnou(hlavickaJpeg(100, 100), MAX_OBRAZOK_B))).toMatchObject({ ok: true })
    expect(overObrazok(png(2, 2).subarray(0, 24))).toEqual({ ok: false, sprava: HLASKY_OBRAZKA.poskodeny })
    expect(overObrazok(hlavickaWebp('VP8X', 4001, 10))).toEqual({ ok: false, sprava: HLASKY_OBRAZKA.rozmer })
    expect(overObrazok(hlavickaJpeg(4000, 4000))).toMatchObject({ ok: true })
    expect(HLASKY_OBRAZKA.rozmer).toBe('Obrázok má príliš veľké rozmery (najviac 4 000 × 4 000 px).')
  })
})

describe('overVstup (prehliadač pred zmenšením)', () => {
  it('veľká fotka z mobilu prejde (zmenší sa), nad 25 MB alebo 60 Mpx nie', () => {
    expect(overVstup(sVyplnou(hlavickaJpeg(4032, 3024), 5 * 1024 * 1024))).toMatchObject({ ok: true, sirka: 4032, vyska: 3024 })
    expect(overVstup(sVyplnou(hlavickaJpeg(100, 100), MAX_VSTUP_B + 1))).toEqual({ ok: false, sprava: HLASKY_OBRAZKA.velkyVstup })
    expect(overVstup(hlavickaWebp('VP8X', 10000, 7000))).toEqual({ ok: false, sprava: HLASKY_OBRAZKA.megapixely })
    expect(overVstup(text('<svg/>'))).toEqual({ ok: false, sprava: HLASKY_OBRAZKA.svg })
  })
})

describe('zmenšenie', () => {
  it('prekresliť iba veľký, ťažký alebo otočený obrázok', () => {
    expect(trebaPrekreslit({ sirka: 800, vyska: 600 }, { sirka: 800, vyska: 600 }, 200_000)).toBe(false)
    expect(trebaPrekreslit({ sirka: CIEL_STRANA_PX, vyska: 10 }, { sirka: CIEL_STRANA_PX, vyska: 10 }, 1000)).toBe(false)
    expect(trebaPrekreslit({ sirka: CIEL_STRANA_PX + 1, vyska: 10 }, { sirka: CIEL_STRANA_PX + 1, vyska: 10 }, 1000)).toBe(true)
    expect(trebaPrekreslit({ sirka: 800, vyska: 600 }, { sirka: 800, vyska: 600 }, MAX_OBRAZOK_B + 1)).toBe(true)
    // EXIF: hlavička naležato, prehliadač ukáže na výšku
    expect(trebaPrekreslit({ sirka: 800, vyska: 600 }, { sirka: 600, vyska: 800 }, 1000)).toBe(true)
  })

  it('dlhšia strana 1 200 px, pomer strán ostáva, malý obrázok sa nezväčší', () => {
    expect(rozmerZmenseny(4032, 3024)).toEqual({ sirka: 1200, vyska: 900 })
    expect(rozmerZmenseny(3024, 4032)).toEqual({ sirka: 900, vyska: 1200 })
    expect(rozmerZmenseny(6000, 2)).toEqual({ sirka: 1200, vyska: 1 })
    expect(rozmerZmenseny(640, 480)).toEqual({ sirka: 640, vyska: 480 })
  })
})

describe('popis a adresa', () => {
  it('údaje obrázka v paneli a adresa trasy', () => {
    expect(popisObrazka({ id: 'a', typ: 'image/webp', sirka: 1200, vyska: 800, velkost: 188_416 })).toBe('1 200 × 800 px · WebP · 184 kB')
    expect(popisObrazka({ id: 'a', typ: 'image/png', sirka: 1, vyska: 1, velkost: 67 })).toBe('1 × 1 px · PNG · 1 kB')
    expect(popisObrazka({ id: 'a', typ: 'image/jpeg', sirka: 10, vyska: 10, velkost: 2048 })).toBe('10 × 10 px · JPEG · 2 kB')
    const id = 'ab'.repeat(32)
    expect(TVAR_ID_OBRAZKA.test(id)).toBe(true)
    expect(TVAR_ID_OBRAZKA.test(id.toUpperCase())).toBe(false)
    expect(adresaObrazka(id)).toBe(`/api/cennik/obrazok/${id}`)
  })
})
