/**
 * Logo firmy do PDF ponuky (Nastavenia, iba Admin): kontrola súboru a príprava na uloženie do DB (`nastavenia.firma_logo`).
 *
 * - Typ sa určí z obsahu súboru (magické bajty), nie z prípony ani z typu, ktorý pošle prehliadač.
 * - PNG a JPEG sa uložia bez zmeny, ak hlavička obrázka dáva platné rozmery do {@link MAX_ROZMER_PX}.
 * - SVG sa **neuloží ako SVG**: vykreslí sa v Chromiu (JavaScript vypnutý, sieť zablokovaná, CSP bez skriptov,
 *   obrázok cez `<img>`, kde SVG skripty ani externé zdroje nikdy nebežia) a uloží sa výsledný PNG. Do aplikácie,
 *   náhľadu ani PDF sa teda nikdy nedostane SVG z cudzieho súboru. SVG s DOCTYPE / ENTITY sa odmietne hneď.
 *
 * Iba server (rastrovanie potrebuje Chromium z PLAYWRIGHT_BROWSERS_PATH, rovnaké ako PDF ponuky).
 */
import { ChybaPdf, vykresliPng } from '@/lib/export/pdf/prehliadac'

/** Najväčší nahratý súbor (server actions majú limit tela 1 MB vrátane multipart). */
export const MAX_LOGO_B = 512 * 1024
/** Najväčšia šírka aj výška PNG / JPEG (pamäť pri vykreslení PDF). */
export const MAX_ROZMER_PX = 4000
/** Rámec, do ktorého sa vykreslí SVG (PDF ho zobrazí v 220 × 56 CSS px – rezerva na tlač). */
export const RAMEC_SVG = { sirka: 1200, vyska: 400 } as const

export const HLASKY_LOGA = {
  prazdne: 'Vyberte súbor s logom (PNG, JPG alebo SVG).',
  velke: 'Logo je väčšie ako 512 kB. Zmenšite ho alebo uložte v inom formáte.',
  typ: 'Logo musí byť obrázok PNG, JPG alebo SVG.',
  poskodene: 'Súbor sa nedá prečítať ako obrázok. Skúste ho uložiť znova v grafickom programe.',
  rozmer: `Logo má príliš veľké rozmery (najviac ${MAX_ROZMER_PX} × ${MAX_ROZMER_PX} px).`,
  svgDoctype: 'SVG s definíciou DOCTYPE alebo ENTITY nie je povolené. Uložte logo ako obyčajné SVG alebo PNG.',
  svgNeplatne: 'SVG sa nepodarilo vykresliť. Skontrolujte súbor alebo nahrajte logo ako PNG.',
  svgServer: 'SVG sa teraz nepodarilo spracovať. Skúste to o chvíľu znova alebo nahrajte logo ako PNG.',
} as const

export type DruhLoga = 'png' | 'jpeg' | 'svg'

export type RozpoznaneLogo =
  | { ok: true; druh: 'png' | 'jpeg'; sirka: number; vyska: number }
  | { ok: true; druh: 'svg'; text: string; pomer: number }
  | { ok: false; sprava: string }

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

function zacinaNa(data: Uint8Array, vzor: readonly number[]): boolean {
  return vzor.every((b, i) => data[i] === b)
}

function u16(data: Uint8Array, i: number): number {
  return ((data[i] ?? 0) << 8) | (data[i + 1] ?? 0)
}

function u32(data: Uint8Array, i: number): number {
  return (((data[i] ?? 0) << 24) >>> 0) + ((data[i + 1] ?? 0) << 16) + ((data[i + 2] ?? 0) << 8) + (data[i + 3] ?? 0)
}

/** Rozmery PNG z hlavičky IHDR; null = poškodený súbor. */
function rozmerPng(data: Uint8Array): { sirka: number; vyska: number } | null {
  if (data.length < 33) return null
  if (String.fromCharCode(...data.subarray(12, 16)) !== 'IHDR') return null
  return { sirka: u32(data, 16), vyska: u32(data, 20) }
}

/** Rozmery JPEG zo segmentu SOFn; null = poškodený súbor. */
function rozmerJpeg(data: Uint8Array): { sirka: number; vyska: number } | null {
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
    const dlzka = u16(data, i + 2)
    if (dlzka < 2) return null
    const sof = znacka >= 0xc0 && znacka <= 0xcf && znacka !== 0xc4 && znacka !== 0xc8 && znacka !== 0xcc
    if (sof) return { vyska: u16(data, i + 5), sirka: u16(data, i + 7) }
    if (znacka === 0xd9 || znacka === 0xda) return null
    i += 2 + dlzka
  }
  return null
}

/** Atribút koreňového prvku `<svg …>` (jednoduché aj dvojité úvodzovky). */
function atribut(tag: string, nazov: string): string | null {
  const m = new RegExp(`\\s${nazov}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(tag)
  return m ? (m[1] ?? m[2] ?? null) : null
}

/** Dĺžka v px alebo bez jednotky; percentá a iné jednotky = neznáma. */
function dlzka(text: string | null): number | null {
  const m = /^\s*(\d+(?:\.\d+)?)\s*(px)?\s*$/.exec(text ?? '')
  const n = m ? Number(m[1]) : NaN
  return Number.isFinite(n) && n > 0 ? n : null
}

/** Pomer strán SVG z `viewBox`, inak z `width` / `height`, inak 2 : 1 (predvolený rozmer obrázka 300 × 150). */
export function pomerSvg(korenovyTag: string): number {
  const vb = atribut(korenovyTag, 'viewBox')
    ?.trim()
    .split(/[\s,]+/)
    .map(Number)
  if (vb && vb.length === 4 && vb.every(Number.isFinite) && (vb[2] as number) > 0 && (vb[3] as number) > 0) {
    return (vb[2] as number) / (vb[3] as number)
  }
  const s = dlzka(atribut(korenovyTag, 'width'))
  const v = dlzka(atribut(korenovyTag, 'height'))
  return s && v ? s / v : 2
}

/** Text SVG bez BOM, XML deklarácie a úvodných komentárov; null = nie je to SVG. */
function koren(text: string): { zvysok: string } | null {
  let t = text.replace(/^﻿/, '').trimStart()
  t = t.replace(/^<\?xml[^>]*\?>\s*/i, '')
  for (;;) {
    const m = /^<!--[\s\S]*?-->\s*/.exec(t)
    if (!m) break
    t = t.slice(m[0].length)
  }
  return /^<svg[\s>/]/.test(t) ? { zvysok: t } : null
}

/**
 * Rozpozná logo podľa obsahu: PNG, JPEG (s rozmermi z hlavičky) alebo SVG (text a pomer strán).
 * Nič neukladá ani nevykresľuje – čistá funkcia pre testy aj server action.
 */
export function rozpoznajLogo(data: Uint8Array): RozpoznaneLogo {
  if (data.length === 0) return { ok: false, sprava: HLASKY_LOGA.prazdne }
  if (data.length > MAX_LOGO_B) return { ok: false, sprava: HLASKY_LOGA.velke }
  if (zacinaNa(data, PNG)) {
    const r = rozmerPng(data)
    if (!r || r.sirka === 0 || r.vyska === 0) return { ok: false, sprava: HLASKY_LOGA.poskodene }
    if (r.sirka > MAX_ROZMER_PX || r.vyska > MAX_ROZMER_PX) return { ok: false, sprava: HLASKY_LOGA.rozmer }
    return { ok: true, druh: 'png', ...r }
  }
  if (zacinaNa(data, [0xff, 0xd8, 0xff])) {
    const r = rozmerJpeg(data)
    if (!r || r.sirka === 0 || r.vyska === 0) return { ok: false, sprava: HLASKY_LOGA.poskodene }
    if (r.sirka > MAX_ROZMER_PX || r.vyska > MAX_ROZMER_PX) return { ok: false, sprava: HLASKY_LOGA.rozmer }
    return { ok: true, druh: 'jpeg', ...r }
  }
  let text: string
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(data)
  } catch {
    return { ok: false, sprava: HLASKY_LOGA.typ }
  }
  const t = text.replace(/^﻿/, '').trimStart()
  if (t.startsWith('<') && /<svg[\s>/]/.test(t) && /<!DOCTYPE|<!ENTITY/i.test(t)) return { ok: false, sprava: HLASKY_LOGA.svgDoctype }
  const k = koren(text)
  if (!k) return { ok: false, sprava: HLASKY_LOGA.typ }
  const tag = /^<svg[^>]*>/.exec(k.zvysok)?.[0] ?? '<svg>'
  return { ok: true, druh: 'svg', text, pomer: pomerSvg(tag) }
}

/** Rozmer PNG pre SVG daného pomeru strán: vojde do {@link RAMEC_SVG}, aspoň 1 px. */
export function rozmerRastra(pomer: number): { sirka: number; vyska: number } {
  const { sirka, vyska } = RAMEC_SVG
  const p = Number.isFinite(pomer) && pomer > 0 ? pomer : 2
  return p >= sirka / vyska
    ? { sirka, vyska: Math.max(1, Math.round(sirka / p)) }
    : { sirka: Math.max(1, Math.round(vyska * p)), vyska }
}

/** HTML stránky, ktorá SVG zobrazí ako obrázok (bez skriptov a sieťových požiadaviek). */
export function htmlRastra(svg: string, rozmer: { sirka: number; vyska: number }): string {
  const b64 = Buffer.from(svg, 'utf8').toString('base64')
  return (
    '<!doctype html><html><head><meta charset="utf-8">' +
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">` +
    `<style>html,body{margin:0;padding:0;background:transparent}img{display:block;width:${rozmer.sirka}px;height:${rozmer.vyska}px}</style>` +
    `</head><body><img id="logo" alt="" src="data:image/svg+xml;base64,${b64}"></body></html>`
  )
}

export type SpracovaneLogo = { ok: true; typ: 'image/png' | 'image/jpeg'; data: Buffer } | { ok: false; sprava: string }

/** Overí súbor a pripraví ho na uloženie: PNG / JPEG bez zmeny, SVG → PNG z Chromia. */
export async function spracujLogo(data: Uint8Array): Promise<SpracovaneLogo> {
  const r = rozpoznajLogo(data)
  if (!r.ok) return r
  if (r.druh !== 'svg') return { ok: true, typ: r.druh === 'png' ? 'image/png' : 'image/jpeg', data: Buffer.from(data) }
  const rozmer = rozmerRastra(r.pomer)
  try {
    const png = await vykresliPng(htmlRastra(r.text, rozmer), rozmer, async (stranka) =>
      stranka.locator('#logo').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0 && img.naturalHeight > 0),
    )
    if (!png) return { ok: false, sprava: HLASKY_LOGA.svgNeplatne }
    return { ok: true, typ: 'image/png', data: png }
  } catch (e) {
    if (!(e instanceof ChybaPdf)) console.error(`Logo: rastrovanie SVG zlyhalo${e instanceof Error ? ` ${e.name}` : ''}.`)
    return { ok: false, sprava: HLASKY_LOGA.svgServer }
  }
}
