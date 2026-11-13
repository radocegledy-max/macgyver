/**
 * Rozpoznanie rastrového obrázka podľa obsahu (magické bajty) a jeho rozmery z hlavičky súboru – bez dekódovania
 * obrazových dát. Čisté funkcie bez závislostí: používa ich server (logo firmy, obrázky cenníka) aj prehliadač
 * (kontrola pred zmenšením). Typ sa nikdy neurčuje z prípony ani z typu, ktorý pošle prehliadač.
 */

export type DruhRastra = 'png' | 'jpeg' | 'webp'

/** Rozmery z hlavičky; null = súbor sa začína ako obrázok, ale hlavička je poškodená alebo neúplná. */
export type RozmerRastra = { sirka: number; vyska: number }

/** MIME typ podľa druhu (uloží sa a pošle v `Content-Type`). */
export const MIME_RASTRA: Record<DruhRastra, 'image/png' | 'image/jpeg' | 'image/webp'> = {
  png: 'image/png',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
}

export const PODPIS_PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const
export const PODPIS_JPEG = [0xff, 0xd8, 0xff] as const

export function zacinaNa(data: Uint8Array, vzor: readonly number[], od = 0): boolean {
  return vzor.every((b, i) => data[od + i] === b)
}

function ascii(data: Uint8Array, od: number, dlzka: number): string {
  return String.fromCharCode(...data.subarray(od, od + dlzka))
}

function u16be(data: Uint8Array, i: number): number {
  return ((data[i] ?? 0) << 8) | (data[i + 1] ?? 0)
}

function u16le(data: Uint8Array, i: number): number {
  return (data[i] ?? 0) | ((data[i + 1] ?? 0) << 8)
}

function u24le(data: Uint8Array, i: number): number {
  return (data[i] ?? 0) | ((data[i + 1] ?? 0) << 8) | ((data[i + 2] ?? 0) << 16)
}

function u32be(data: Uint8Array, i: number): number {
  return (((data[i] ?? 0) << 24) >>> 0) + ((data[i + 1] ?? 0) << 16) + ((data[i + 2] ?? 0) << 8) + (data[i + 3] ?? 0)
}

/** Rozmery PNG z hlavičky IHDR (prvý chunk); null = poškodený súbor. */
export function rozmerPng(data: Uint8Array): RozmerRastra | null {
  if (data.length < 33) return null
  if (ascii(data, 12, 4) !== 'IHDR') return null
  return { sirka: u32be(data, 16), vyska: u32be(data, 20) }
}

/** Rozmery JPEG zo segmentu SOFn (prechádza segmenty od začiatku); null = poškodený súbor. */
export function rozmerJpeg(data: Uint8Array): RozmerRastra | null {
  let i = 2
  while (i + 9 < data.length) {
    if (data[i] !== 0xff) return null
    const znacka = data[i + 1] as number
    // výplň 0xFF a značky bez dĺžky
    if (znacka === 0xff) {
      i += 1
      continue
    }
    if (znacka === 0xd8 || (znacka >= 0xd0 && znacka <= 0xd7) || znacka === 0x01) {
      i += 2
      continue
    }
    const dlzka = u16be(data, i + 2)
    if (dlzka < 2) return null
    const sof = znacka >= 0xc0 && znacka <= 0xcf && znacka !== 0xc4 && znacka !== 0xc8 && znacka !== 0xcc
    if (sof) return { vyska: u16be(data, i + 5), sirka: u16be(data, i + 7) }
    if (znacka === 0xd9 || znacka === 0xda) return null
    i += 2 + dlzka
  }
  return null
}

/** Je to kontajner WebP (`RIFF….WEBP`)? */
export function jeWebp(data: Uint8Array): boolean {
  return data.length >= 12 && ascii(data, 0, 4) === 'RIFF' && ascii(data, 8, 4) === 'WEBP'
}

/**
 * Rozmery WebP z prvého chunku: `VP8 ` (stratový – kľúčový snímok so štartovacím kódom 9d 01 2a), `VP8L`
 * (bezstratový – podpis 0x2f a 14-bitové rozmery) alebo `VP8X` (rozšírený – 24-bitové rozmery plátna); null =
 * poškodený alebo neznámy chunk.
 */
export function rozmerWebp(data: Uint8Array): RozmerRastra | null {
  if (!jeWebp(data) || data.length < 30) return null
  const chunk = ascii(data, 12, 4)
  if (chunk === 'VP8 ') {
    if (!zacinaNa(data, [0x9d, 0x01, 0x2a], 23)) return null
    return { sirka: u16le(data, 26) & 0x3fff, vyska: u16le(data, 28) & 0x3fff }
  }
  if (chunk === 'VP8L') {
    if (data[20] !== 0x2f) return null
    const b = (data[21] ?? 0) | ((data[22] ?? 0) << 8) | ((data[23] ?? 0) << 16) | ((data[24] ?? 0) << 24)
    return { sirka: (b & 0x3fff) + 1, vyska: ((b >>> 14) & 0x3fff) + 1 }
  }
  if (chunk === 'VP8X') return { sirka: u24le(data, 24) + 1, vyska: u24le(data, 27) + 1 }
  return null
}

export type RozpoznanyRaster =
  | { ok: true; druh: DruhRastra; typ: (typeof MIME_RASTRA)[DruhRastra]; sirka: number; vyska: number }
  /** `neznamy` = nie je to PNG, JPEG ani WebP; `poskodeny` = začiatok sedí, hlavička nie (alebo rozmer 0) */
  | { ok: false; dovod: 'neznamy' | 'poskodeny' }

/** PNG, JPEG alebo WebP podľa obsahu s rozmermi z hlavičky. */
export function rozpoznajRaster(data: Uint8Array): RozpoznanyRaster {
  let druh: DruhRastra
  let rozmer: RozmerRastra | null
  if (zacinaNa(data, PODPIS_PNG)) {
    druh = 'png'
    rozmer = rozmerPng(data)
  } else if (zacinaNa(data, PODPIS_JPEG)) {
    druh = 'jpeg'
    rozmer = rozmerJpeg(data)
  } else if (jeWebp(data)) {
    druh = 'webp'
    rozmer = rozmerWebp(data)
  } else {
    return { ok: false, dovod: 'neznamy' }
  }
  if (!rozmer || rozmer.sirka === 0 || rozmer.vyska === 0) return { ok: false, dovod: 'poskodeny' }
  return { ok: true, druh, typ: MIME_RASTRA[druh], ...rozmer }
}

/** Vyzerá obsah ako SVG (text, ktorý sa po BOM, XML deklarácii a komentároch začína `<svg`, alebo ho obsahuje)? */
export function vyzeraAkoSvg(data: Uint8Array): boolean {
  let text: string
  try {
    // stream: znak rozdelený na hranici 4 kB nie je chyba
    text = new TextDecoder('utf-8', { fatal: true }).decode(data.subarray(0, 4096), { stream: true })
  } catch {
    return false
  }
  const t = text.replace(/^﻿/, '').trimStart()
  return t.startsWith('<') && /<svg[\s>/]/i.test(t)
}
