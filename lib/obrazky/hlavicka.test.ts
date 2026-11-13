/**
 * Rozpoznanie obrázka podľa magických bajtov a rozmery z hlavičky: PNG, JPEG, WebP (VP8, VP8L, VP8X), poškodené
 * a podvrhnuté súbory (HTML, SVG, GIF s príponou .png – prípona sa nikdy nečíta).
 */
import { describe, expect, it } from 'vitest'
import { hlavickaJpeg, hlavickaWebp, png } from '@/lib/testy/obrazky'
import { rozmerJpeg, rozmerPng, rozmerWebp, rozpoznajRaster, vyzeraAkoSvg } from './hlavicka'

const text = (t: string) => new TextEncoder().encode(t)

describe('rozpoznajRaster', () => {
  it('PNG, JPEG a WebP podľa obsahu s rozmermi z hlavičky', () => {
    expect(rozpoznajRaster(png(3, 2))).toEqual({ ok: true, druh: 'png', typ: 'image/png', sirka: 3, vyska: 2 })
    expect(rozpoznajRaster(hlavickaJpeg(1200, 800))).toEqual({ ok: true, druh: 'jpeg', typ: 'image/jpeg', sirka: 1200, vyska: 800 })
    expect(rozpoznajRaster(hlavickaWebp('VP8 ', 1200, 900))).toEqual({ ok: true, druh: 'webp', typ: 'image/webp', sirka: 1200, vyska: 900 })
    expect(rozpoznajRaster(hlavickaWebp('VP8L', 640, 16383))).toEqual({ ok: true, druh: 'webp', typ: 'image/webp', sirka: 640, vyska: 16383 })
    expect(rozpoznajRaster(hlavickaWebp('VP8X', 5000, 1))).toEqual({ ok: true, druh: 'webp', typ: 'image/webp', sirka: 5000, vyska: 1 })
  })

  it('podvrhnutý súbor: HTML, SVG, GIF, PDF, prázdny – neznámy typ (bez ohľadu na príponu)', () => {
    for (const obsah of [
      text('<!doctype html><html><body><script>alert(1)</script></body></html>'),
      text('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>'),
      text('GIF89a\x01\x00\x01\x00'),
      text('%PDF-1.7'),
      new Uint8Array(),
      // RIFF bez WEBP (WAV)
      Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x41, 0x56, 0x45]),
    ]) {
      expect(rozpoznajRaster(obsah)).toEqual({ ok: false, dovod: 'neznamy' })
    }
  })

  it('poškodená hlavička alebo nulový rozmer', () => {
    expect(rozpoznajRaster(png(1, 1).subarray(0, 20))).toEqual({ ok: false, dovod: 'poskodeny' })
    expect(rozpoznajRaster(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 1, 0, 0, 0, 0, 0, 0]))).toEqual({ ok: false, dovod: 'poskodeny' })
    expect(rozpoznajRaster(hlavickaJpeg(0, 10))).toEqual({ ok: false, dovod: 'poskodeny' })
    const bezStartu = hlavickaWebp('VP8 ', 10, 10)
    bezStartu[23] = 0
    expect(rozpoznajRaster(bezStartu)).toEqual({ ok: false, dovod: 'poskodeny' })
    const zlyPodpis = hlavickaWebp('VP8L', 10, 10)
    zlyPodpis[20] = 0
    expect(rozpoznajRaster(zlyPodpis)).toEqual({ ok: false, dovod: 'poskodeny' })
    const neznamyChunk = hlavickaWebp('VP8X', 10, 10)
    neznamyChunk.write('ALPH', 12, 'ascii')
    expect(rozpoznajRaster(neznamyChunk)).toEqual({ ok: false, dovod: 'poskodeny' })
    expect(rozpoznajRaster(hlavickaWebp('VP8 ', 10, 10).subarray(0, 24))).toEqual({ ok: false, dovod: 'poskodeny' })
  })

  it('JPEG: rozmery z SOF2 za segmentom APP1 a výplňou 0xFF; skenovanie bez SOF je poškodené', () => {
    const app1 = [0xff, 0xe1, 0x00, 0x06, 0x45, 0x78, 0x69, 0x66]
    const sof2 = [0xff, 0xc2, 0x00, 0x11, 0x08, 0x01, 0x00, 0x02, 0x00, 0x03, 0x01, 0x22, 0x00, 0x02, 0x11, 0x01, 0x03, 0x11, 0x01]
    expect(rozmerJpeg(Uint8Array.from([0xff, 0xd8, ...app1, 0xff, ...sof2]))).toEqual({ sirka: 512, vyska: 256 })
    expect(rozmerJpeg(Uint8Array.from([0xff, 0xd8, 0xff, 0xda, 0x00, 0x08, 0, 0, 0, 0, 0, 0, 0, 0]))).toBeNull()
    expect(rozmerPng(text('\x89PNG\r\n\x1a\n0000XXXX0000000000000000000000000'))).toBeNull()
    expect(rozmerWebp(text('RIFF0000WEBPVP8 '))).toBeNull()
  })
})

describe('vyzeraAkoSvg', () => {
  it('SVG aj s BOM, deklaráciou a komentárom; HTML so <svg> vnútri tiež (odmietne sa ako SVG)', () => {
    expect(vyzeraAkoSvg(text('﻿<?xml version="1.0"?>\n<!-- logo --><svg viewBox="0 0 1 1"/>'))).toBe(true)
    expect(vyzeraAkoSvg(text('<html><body><svg></svg></body></html>'))).toBe(true)
    expect(vyzeraAkoSvg(text('<html><body>ahoj</body></html>'))).toBe(false)
    expect(vyzeraAkoSvg(png(1, 1))).toBe(false)
    expect(vyzeraAkoSvg(Uint8Array.from([0xff, 0xfe, 0x00, 0x80]))).toBe(false)
  })
})
