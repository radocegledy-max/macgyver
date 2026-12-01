/**
 * Logo firmy do PDF ponuky (Nastavenia, iba Admin): kontrola súboru a príprava na uloženie do DB (`nastavenia.firma_logo`).
 *
 * - Typ sa určí z obsahu súboru (magické bajty), nie z prípony ani z typu, ktorý pošle prehliadač.
 * - PNG a JPEG sa uložia bez zmeny, ak hlavička obrázka dáva platné rozmery do {@link MAX_ROZMER_PX}.
 * - SVG sa **neuloží ako SVG**: vykreslí sa v Chromiu (JavaScript vypnutý, sieť zablokovaná, CSP bez skriptov,
 *   obrázok cez `<img>`, kde SVG skripty ani externé zdroje nikdy nebežia) a uloží sa výsledný PNG. Do aplikácie,
 *   náhľadu ani PDF sa teda nikdy nedostane SVG z cudzieho súboru. SVG s DOCTYPE / ENTITY sa odmietne hneď.
 * - WebP (kolo k24 b-C10 – logo z webu firmy) prevedie na PNG to isté Chromium (bez novej závislosti): vykreslí sa
 *   v rámci {@link RAMEC_SVG} (nikdy väčší ako pôvodný obrázok) a uloží sa PNG. Keď ho Chromium nevie prečítať, hláška
 *   povie, ako ho uložiť ako PNG alebo JPG.
 *
 * Iba server (rastrovanie potrebuje Chromium z PLAYWRIGHT_BROWSERS_PATH, rovnaké ako PDF ponuky).
 */
import type { Page } from 'playwright-core'
import { ChybaPdf, vykresliPng } from '@/lib/export/pdf/prehliadac'
import { jeWebp, PODPIS_JPEG, PODPIS_PNG, rozmerJpeg, rozmerPng, rozmerWebp, zacinaNa } from '@/lib/obrazky/hlavicka'
import { FORMATY_LOGA } from './formaty-loga'

/** Najväčší nahratý súbor (server actions majú limit tela 1 MB vrátane multipart). */
export const MAX_LOGO_B = 512 * 1024
/** Najväčšia šírka aj výška PNG / JPEG (pamäť pri vykreslení PDF). */
export const MAX_ROZMER_PX = 4000
/** Rámec, do ktorého sa vykreslí SVG (PDF ho zobrazí v 220 × 56 CSS px – rezerva na tlač). */
export const RAMEC_SVG = { sirka: 1200, vyska: 400 } as const

export const HLASKY_LOGA = {
  prazdne: `Vyberte súbor s logom (${FORMATY_LOGA}).`,
  velke: 'Logo je väčšie ako 512 kB. Zmenšite ho alebo uložte v inom formáte.',
  typ: `Logo musí byť obrázok ${FORMATY_LOGA}.`,
  webp: 'Logo vo formáte WebP uložte ako PNG alebo JPG (napríklad v Skicári).',
  poskodene: 'Súbor sa nedá prečítať ako obrázok. Skúste ho uložiť znova v grafickom programe.',
  rozmer: `Logo má príliš veľké rozmery (najviac ${MAX_ROZMER_PX} × ${MAX_ROZMER_PX} px).`,
  svgDoctype: 'SVG s definíciou DOCTYPE alebo ENTITY nie je povolené. Uložte logo ako obyčajné SVG alebo PNG.',
  svgNeplatne: 'SVG sa nepodarilo vykresliť. Skontrolujte súbor alebo nahrajte logo ako PNG.',
  svgServer: 'SVG sa teraz nepodarilo spracovať. Skúste to o chvíľu znova alebo nahrajte logo ako PNG.',
} as const

export type DruhLoga = 'png' | 'jpeg' | 'webp' | 'svg'

export type RozpoznaneLogo =
  | { ok: true; druh: 'png' | 'jpeg' | 'webp'; sirka: number; vyska: number }
  | { ok: true; druh: 'svg'; text: string; pomer: number }
  | { ok: false; sprava: string }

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
  if (zacinaNa(data, PODPIS_PNG)) {
    const r = rozmerPng(data)
    if (!r || r.sirka === 0 || r.vyska === 0) return { ok: false, sprava: HLASKY_LOGA.poskodene }
    if (r.sirka > MAX_ROZMER_PX || r.vyska > MAX_ROZMER_PX) return { ok: false, sprava: HLASKY_LOGA.rozmer }
    return { ok: true, druh: 'png', ...r }
  }
  if (zacinaNa(data, PODPIS_JPEG)) {
    const r = rozmerJpeg(data)
    if (!r || r.sirka === 0 || r.vyska === 0) return { ok: false, sprava: HLASKY_LOGA.poskodene }
    if (r.sirka > MAX_ROZMER_PX || r.vyska > MAX_ROZMER_PX) return { ok: false, sprava: HLASKY_LOGA.rozmer }
    return { ok: true, druh: 'jpeg', ...r }
  }
  if (jeWebp(data)) {
    const r = rozmerWebp(data)
    if (!r || r.sirka === 0 || r.vyska === 0) return { ok: false, sprava: HLASKY_LOGA.poskodene }
    if (r.sirka > MAX_ROZMER_PX || r.vyska > MAX_ROZMER_PX) return { ok: false, sprava: HLASKY_LOGA.rozmer }
    return { ok: true, druh: 'webp', ...r }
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

/**
 * Rozmer PNG pre WebP: vojde do {@link RAMEC_SVG} so zachovaným pomerom strán, nikdy väčší ako pôvodný obrázok (PDF
 * logo zobrazí v 220 × 56 CSS px), aspoň 1 px.
 */
export function rozmerRastraWebp(r: { sirka: number; vyska: number }): { sirka: number; vyska: number } {
  const mierka = Math.min(1, RAMEC_SVG.sirka / r.sirka, RAMEC_SVG.vyska / r.vyska)
  return { sirka: Math.max(1, Math.round(r.sirka * mierka)), vyska: Math.max(1, Math.round(r.vyska * mierka)) }
}

/** HTML stránky, ktorá SVG (alebo WebP) zobrazí ako obrázok (bez skriptov a sieťových požiadaviek). */
export function htmlRastra(obrazok: string | Uint8Array, rozmer: { sirka: number; vyska: number }, typ: 'image/svg+xml' | 'image/webp' = 'image/svg+xml'): string {
  const b64 = (typeof obrazok === 'string' ? Buffer.from(obrazok, 'utf8') : Buffer.from(obrazok)).toString('base64')
  return (
    '<!doctype html><html><head><meta charset="utf-8">' +
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">` +
    `<style>html,body{margin:0;padding:0;background:transparent}img{display:block;width:${rozmer.sirka}px;height:${rozmer.vyska}px}</style>` +
    `</head><body><img id="logo" alt="" src="data:${typ};base64,${b64}"></body></html>`
  )
}

/** Obrázok v `<img id="logo">` sa načítal (aj dekódoval) – inak vykreslenie nič neuloží. */
const nacitany = async (stranka: Page) =>
  stranka.locator('#logo').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0 && img.naturalHeight > 0)

export type SpracovaneLogo = { ok: true; typ: 'image/png' | 'image/jpeg'; data: Buffer } | { ok: false; sprava: string }

/** Overí súbor a pripraví ho na uloženie: PNG / JPEG bez zmeny, SVG a WebP → PNG z Chromia. */
export async function spracujLogo(data: Uint8Array): Promise<SpracovaneLogo> {
  const r = rozpoznajLogo(data)
  if (!r.ok) return r
  if (r.druh === 'png' || r.druh === 'jpeg') return { ok: true, typ: r.druh === 'png' ? 'image/png' : 'image/jpeg', data: Buffer.from(data) }
  const svg = r.druh === 'svg'
  const rozmer = svg ? rozmerRastra(r.pomer) : rozmerRastraWebp(r)
  try {
    const png = await vykresliPng(svg ? htmlRastra(r.text, rozmer) : htmlRastra(data, rozmer, 'image/webp'), rozmer, nacitany)
    if (!png) return { ok: false, sprava: svg ? HLASKY_LOGA.svgNeplatne : HLASKY_LOGA.webp }
    return { ok: true, typ: 'image/png', data: png }
  } catch (e) {
    if (!(e instanceof ChybaPdf)) console.error(`Logo: rastrovanie ${svg ? 'SVG' : 'WebP'} zlyhalo${e instanceof Error ? ` ${e.name}` : ''}.`)
    return { ok: false, sprava: svg ? HLASKY_LOGA.svgServer : HLASKY_LOGA.webp }
  }
}
