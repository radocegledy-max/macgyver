/**
 * Logo firmy: rozpoznanie typu z obsahu, rozmery, veľkosť, odmietnutie SVG s DOCTYPE a rastrovanie SVG do PNG
 * v skutočnom Chromiu (ako PDF ponuky – PLAYWRIGHT_BROWSERS_PATH); kolo k24 b-C10 – WebP sa prevedie na PNG tým istým
 * Chromiom, nečitateľný WebP povie, ako ho uložiť.
 */
import { afterAll, describe, expect, it } from 'vitest'
import { zatvorPrehliadac } from '@/lib/export/pdf/prehliadac'
import { FORMATY_LOGA } from './formaty-loga'
import { HLASKY_LOGA, MAX_LOGO_B, pomerSvg, rozmerRastra, rozmerRastraWebp, rozpoznajLogo, spracujLogo } from './logo'

process.env.PLAYWRIGHT_BROWSERS_PATH ??= '/srv/macguyver/browsers'
afterAll(async () => {
  await zatvorPrehliadac()
})

/** 1 × 1 px PNG */
const PNG_1PX = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64')

/** Hlavička JPEG (SOI, APP0 JFIF, SOF0 200 × 100 px) – na rozpoznanie stačí. */
function jpeg(sirka: number, vyska: number): Uint8Array {
  return Uint8Array.from([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00,
    0xff, 0xc0, 0x00, 0x11, 0x08, vyska >> 8, vyska & 255, sirka >> 8, sirka & 255, 0x03, 0x01, 0x22, 0x00, 0x02, 0x11, 0x01, 0x03, 0x11, 0x01,
    0xff, 0xd9,
  ])
}

/** 40 × 20 px bezstratový WebP (VP8L) – fialový obdĺžnik na priehľadnom pozadí. */
const WEBP_40X20 = Buffer.from('UklGRjAAAABXRUJQVlA4TCMAAAAvJ8AEEA8wW7M18PMf8FATgACjmf6d1ucSIKL/E4BRbXkFIwA=', 'base64')

const svg = (telo: string, atributy = 'viewBox="0 0 300 100"') =>
  new TextEncoder().encode(`<?xml version="1.0" encoding="UTF-8"?>\n<!-- logo -->\n<svg xmlns="http://www.w3.org/2000/svg" ${atributy}>${telo}</svg>`)

function rozmerPng(data: Buffer): [number, number] {
  return [data.readUInt32BE(16), data.readUInt32BE(20)]
}

describe('rozpoznajLogo', () => {
  it('PNG a JPEG podľa obsahu s rozmermi z hlavičky', () => {
    expect(rozpoznajLogo(PNG_1PX)).toEqual({ ok: true, druh: 'png', sirka: 1, vyska: 1 })
    expect(rozpoznajLogo(jpeg(200, 100))).toEqual({ ok: true, druh: 'jpeg', sirka: 200, vyska: 100 })
  })

  it('prázdny, príliš veľký, iný typ, poškodený, príliš veľké rozmery', () => {
    expect(rozpoznajLogo(new Uint8Array())).toEqual({ ok: false, sprava: HLASKY_LOGA.prazdne })
    expect(rozpoznajLogo(new Uint8Array(MAX_LOGO_B + 1))).toEqual({ ok: false, sprava: HLASKY_LOGA.velke })
    expect(rozpoznajLogo(new TextEncoder().encode('GIF89a…'))).toEqual({ ok: false, sprava: HLASKY_LOGA.typ })
    // hlavička WebP bez obrázka (k24 b-C10 – WebP sa prijíma, toto je poškodený súbor)
    expect(rozpoznajLogo(Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]))).toEqual({ ok: false, sprava: HLASKY_LOGA.poskodene })
    expect(rozpoznajLogo(Uint8Array.from([0xff, 0xfe, 0x00, 0x80]))).toEqual({ ok: false, sprava: HLASKY_LOGA.typ })
    expect(rozpoznajLogo(PNG_1PX.subarray(0, 20))).toEqual({ ok: false, sprava: HLASKY_LOGA.poskodene })
    expect(rozpoznajLogo(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 1, 0, 0, 0, 0, 0, 0]))).toEqual({ ok: false, sprava: HLASKY_LOGA.poskodene })
    expect(rozpoznajLogo(jpeg(5000, 100))).toEqual({ ok: false, sprava: HLASKY_LOGA.rozmer })
    const velkyPng = Buffer.from(PNG_1PX)
    velkyPng.writeUInt32BE(4001, 16)
    expect(rozpoznajLogo(velkyPng)).toEqual({ ok: false, sprava: HLASKY_LOGA.rozmer })
  })

  it('SVG s deklaráciou a komentárom; DOCTYPE / ENTITY odmietne', () => {
    const r = rozpoznajLogo(svg('<rect width="300" height="100"/>'))
    expect(r).toMatchObject({ ok: true, druh: 'svg', pomer: 3 })
    expect(rozpoznajLogo(new TextEncoder().encode('<!DOCTYPE svg [<!ENTITY a "x">]><svg xmlns="http://www.w3.org/2000/svg"/>'))).toEqual({
      ok: false,
      sprava: HLASKY_LOGA.svgDoctype,
    })
    expect(rozpoznajLogo(svg('<!ENTITY lol "lol">'))).toEqual({ ok: false, sprava: HLASKY_LOGA.svgDoctype })
    expect(rozpoznajLogo(new TextEncoder().encode('<html><svg></svg></html>'))).toEqual({ ok: false, sprava: HLASKY_LOGA.typ })
  })

  it('pomer strán SVG: viewBox, width/height, inak 2 : 1', () => {
    expect(pomerSvg('<svg viewBox="0,0,40,20">')).toBe(2)
    expect(pomerSvg("<svg width='120px' height='40'>")).toBe(3)
    expect(pomerSvg('<svg width="100%" height="50%">')).toBe(2)
    expect(pomerSvg('<svg viewBox="0 0 0 10" width="10" height="20">')).toBe(0.5)
  })

  it('k24 b-C10: WebP podľa obsahu s rozmermi; príliš veľké rozmery; hlášky so zoznamom ako pri obrázku položky', () => {
    expect(rozpoznajLogo(WEBP_40X20)).toEqual({ ok: true, druh: 'webp', sirka: 40, vyska: 20 })
    const velky = Buffer.from(WEBP_40X20)
    // VP8L: 14-bitová šírka − 1 v bitoch 0 – 13 za podpisom 0x2f (bajt 21 …) → 4096 px
    velky.writeUInt16LE(0x0fff, 21)
    expect(rozpoznajLogo(velky)).toEqual({ ok: false, sprava: HLASKY_LOGA.rozmer })
    expect(FORMATY_LOGA).toBe('JPEG, PNG, WebP alebo SVG')
    expect(HLASKY_LOGA.typ).toBe('Logo musí byť obrázok JPEG, PNG, WebP alebo SVG.')
    expect(HLASKY_LOGA.prazdne).toBe('Vyberte súbor s logom (JPEG, PNG, WebP alebo SVG).')
    expect(HLASKY_LOGA.webp).toBe('Logo vo formáte WebP uložte ako PNG alebo JPG (napríklad v Skicári).')
  })

  it('k24 b-C10: rozmer PNG z WebP vojde do 1200 × 400 px a nikdy nie je väčší ako pôvodný', () => {
    expect(rozmerRastraWebp({ sirka: 40, vyska: 20 })).toEqual({ sirka: 40, vyska: 20 })
    expect(rozmerRastraWebp({ sirka: 2400, vyska: 800 })).toEqual({ sirka: 1200, vyska: 400 })
    expect(rozmerRastraWebp({ sirka: 600, vyska: 1200 })).toEqual({ sirka: 200, vyska: 400 })
    expect(rozmerRastraWebp({ sirka: 4000, vyska: 1 })).toEqual({ sirka: 1200, vyska: 1 })
  })

  it('rozmer rastra vojde do 1200 × 400 px', () => {
    expect(rozmerRastra(3)).toEqual({ sirka: 1200, vyska: 400 })
    expect(rozmerRastra(6)).toEqual({ sirka: 1200, vyska: 200 })
    expect(rozmerRastra(0.5)).toEqual({ sirka: 200, vyska: 400 })
    expect(rozmerRastra(Number.NaN)).toEqual({ sirka: 800, vyska: 400 })
    expect(rozmerRastra(100000)).toEqual({ sirka: 1200, vyska: 1 })
  })
})

describe('spracujLogo', { timeout: 60_000 }, () => {
  it('PNG a JPEG ostanú bez zmeny', async () => {
    expect(await spracujLogo(PNG_1PX)).toEqual({ ok: true, typ: 'image/png', data: PNG_1PX })
    const j = jpeg(200, 100)
    expect(await spracujLogo(j)).toEqual({ ok: true, typ: 'image/jpeg', data: Buffer.from(j) })
  })

  it('SVG sa uloží ako PNG – skripty, udalosti ani externé odkazy v ňom neostanú', async () => {
    const nebezpecne = svg(
      '<script>alert(1)</script><image href="https://example.invalid/x.png" width="10" height="10"/>' +
        '<rect width="300" height="100" fill="#5B74FF" onload="alert(2)"/>',
    )
    const v = await spracujLogo(nebezpecne)
    expect(v.ok).toBe(true)
    if (!v.ok) return
    expect(v.typ).toBe('image/png')
    expect(v.data.subarray(0, 8)).toEqual(PNG_1PX.subarray(0, 8))
    expect(rozmerPng(v.data)).toEqual([1200, 400])
    const text = v.data.toString('latin1')
    expect(text).not.toContain('<script')
    expect(text).not.toContain('example.invalid')
  })

  it('poškodené SVG sa nevykreslí → zrozumiteľná hláška', async () => {
    expect(await spracujLogo(svg('<rect width="300" height="100"', 'viewBox="0 0 300 100"'))).toEqual({ ok: false, sprava: HLASKY_LOGA.svgNeplatne })
  })

  it('k24 b-C10: WebP sa uloží ako PNG v pôvodnom rozmere (Chromium, bez novej závislosti)', async () => {
    const v = await spracujLogo(WEBP_40X20)
    expect(v.ok).toBe(true)
    if (!v.ok) return
    expect(v.typ).toBe('image/png')
    expect(v.data.subarray(0, 8)).toEqual(PNG_1PX.subarray(0, 8))
    expect(rozmerPng(v.data)).toEqual([40, 20])
  })

  it('k24 b-C10: WebP, ktorý Chromium neprečíta → „uložte ako PNG alebo JPG“', async () => {
    // rozšírená hlavička VP8X s plátnom 100 × 50 px, ale bez obrázka (chýba chunk VP8 / VP8L)
    const zly = Buffer.alloc(30)
    zly.write('RIFF', 0, 'latin1')
    zly.writeUInt32LE(22, 4)
    zly.write('WEBPVP8X', 8, 'latin1')
    zly.writeUInt32LE(10, 16)
    zly.writeUIntLE(99, 24, 3)
    zly.writeUIntLE(49, 27, 3)
    expect(rozpoznajLogo(zly)).toEqual({ ok: true, druh: 'webp', sirka: 100, vyska: 50 })
    expect(await spracujLogo(zly)).toEqual({ ok: false, sprava: HLASKY_LOGA.webp })
  })
})
