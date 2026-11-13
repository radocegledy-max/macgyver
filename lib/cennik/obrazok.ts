/**
 * Obrázok položky cenníka (jeden na položku) – pravidlá spoločné pre prehliadač aj server, bez serverových závislostí.
 *
 * - Prijíma sa iba JPEG, PNG a WebP; typ určí obsah (magické bajty – lib/obrazky/hlavicka.ts), nie prípona ani typ
 *   z prehliadača. SVG (môže obsahovať skript) a čokoľvek iné sa odmietne zrozumiteľnou hláškou.
 * - Prehliadač pred odoslaním obrázok zmenší (dlhšia strana najviac {@link CIEL_STRANA_PX}, WebP alebo JPEG
 *   s kvalitou {@link KVALITA}), aby fotka z mobilu prešla; server aj tak overí typ, veľkosť
 *   ({@link MAX_OBRAZOK_B}) a rozmery z hlavičky súboru ({@link MAX_STRANA_PX}).
 * - Obrázok sa ukladá podľa obsahu (id = SHA-256 dát) a vydáva ho trasa {@link adresaObrazka} – iba prihlásenému
 *   používateľovi, ktorý číta cenník.
 */
import { fcislo } from '@/lib/kalkulacia/format'
import { rozpoznajRaster, vyzeraAkoSvg, type DruhRastra } from '@/lib/obrazky/hlavicka'

/** Najväčší obrázok, ktorý prijme server (po zmenšení v prehliadači má fotka typicky 100 – 400 kB). */
export const MAX_OBRAZOK_B = 1024 * 1024
/** Najväčší súbor, ktorý prehliadač ešte skúsi zmenšiť (fotka z mobilu má 3 – 12 MB). */
export const MAX_VSTUP_B = 25 * 1024 * 1024
/** Najväčšia šírka aj výška, ktorú prijme server (prehliadač posiela najviac {@link CIEL_STRANA_PX}). */
export const MAX_STRANA_PX = 4000
/** Dlhšia strana obrázka po zmenšení v prehliadači. */
export const CIEL_STRANA_PX = 1200
/** Kvalita WebP / JPEG pri zmenšení. */
export const KVALITA = 0.85
/** Najviac megapixelov, ktoré prehliadač dekóduje pri zmenšení (ochrana pamäte telefónu). */
export const MAX_MEGAPIXELOV = 60

/** Typy, ktoré ponúkne výber súboru (server typ aj tak overí z obsahu). */
export const PRIJIMA_OBRAZKY = 'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp'

const px = (n: number) => fcislo(String(n), 0, 0)

export const HLASKY_OBRAZKA = {
  prazdny: 'Vyberte obrázok (JPEG, PNG alebo WebP).',
  typ: 'Obrázok musí byť JPEG, PNG alebo WebP. Iný súbor sa do cenníka nahrať nedá.',
  svg: 'Obrázok SVG sa z bezpečnostných dôvodov nahrať nedá. Uložte ho ako PNG alebo JPEG.',
  poskodeny: 'Súbor sa nedá prečítať ako obrázok. Skúste ho uložiť znova v grafickom programe.',
  velkyVstup: 'Súbor je väčší ako 25 MB. Vyberte menšiu fotku.',
  velky: 'Obrázok je väčší ako 1 MB. Nahrajte ho znova – aplikácia ho pred odoslaním zmenší.',
  rozmer: `Obrázok má príliš veľké rozmery (najviac ${px(MAX_STRANA_PX)} × ${px(MAX_STRANA_PX)} px).`,
  megapixely: `Obrázok má príliš veľa bodov (najviac ${MAX_MEGAPIXELOV} megapixelov). Zmenšite ho v grafickom programe.`,
  zmensenie: 'Obrázok sa v prehliadači nepodarilo zmenšiť. Skúste inú fotku alebo ju uložte ako JPEG.',
} as const

/** Tvar id obrázka (SHA-256 v hex). */
export const TVAR_ID_OBRAZKA = /^[0-9a-f]{64}$/

/** Obrázok položky v zozname a v konfigurátore (bez dát): id = odtlačok obsahu, rozmery z hlavičky. */
export type ObrazokPolozky = { id: string; sirka: number; vyska: number }

/** Obrázok v Cenníku (zoznam, panel): navyše typ a veľkosť v bajtoch. */
export type ObrazokCennika = ObrazokPolozky & { typ: string; velkost: number }

/** Adresa, z ktorej prehliadač obrázok načíta (trasa app/api/cennik/obrazok/[id]). */
export function adresaObrazka(id: string): string {
  return `/api/cennik/obrazok/${id}`
}

export type OverenyObrazok =
  | { ok: true; druh: DruhRastra; typ: 'image/png' | 'image/jpeg' | 'image/webp'; sirka: number; vyska: number }
  | { ok: false; sprava: string }

function overTyp(data: Uint8Array): OverenyObrazok {
  if (data.length === 0) return { ok: false, sprava: HLASKY_OBRAZKA.prazdny }
  const r = rozpoznajRaster(data)
  if (r.ok) return { ok: true, druh: r.druh, typ: r.typ, sirka: r.sirka, vyska: r.vyska }
  if (r.dovod === 'poskodeny') return { ok: false, sprava: HLASKY_OBRAZKA.poskodeny }
  return { ok: false, sprava: vyzeraAkoSvg(data) ? HLASKY_OBRAZKA.svg : HLASKY_OBRAZKA.typ }
}

/** Server: typ podľa obsahu, najviac {@link MAX_OBRAZOK_B} a {@link MAX_STRANA_PX} × {@link MAX_STRANA_PX} px. */
export function overObrazok(data: Uint8Array): OverenyObrazok {
  if (data.length > MAX_OBRAZOK_B) return { ok: false, sprava: HLASKY_OBRAZKA.velky }
  const r = overTyp(data)
  if (r.ok && (r.sirka > MAX_STRANA_PX || r.vyska > MAX_STRANA_PX)) return { ok: false, sprava: HLASKY_OBRAZKA.rozmer }
  return r
}

/**
 * Prehliadač pred zmenšením: typ podľa obsahu, súbor najviac {@link MAX_VSTUP_B} a {@link MAX_MEGAPIXELOV}
 * megapixelov (rozmer nad {@link MAX_STRANA_PX} nevadí – obrázok sa zmenší).
 */
export function overVstup(data: Uint8Array): OverenyObrazok {
  if (data.length > MAX_VSTUP_B) return { ok: false, sprava: HLASKY_OBRAZKA.velkyVstup }
  const r = overTyp(data)
  if (r.ok && r.sirka * r.vyska > MAX_MEGAPIXELOV * 1_000_000) return { ok: false, sprava: HLASKY_OBRAZKA.megapixely }
  return r
}

/**
 * Treba obrázok v prehliadači prekresliť? Áno, ak je dlhšia strana nad {@link CIEL_STRANA_PX}, súbor nad
 * {@link MAX_OBRAZOK_B}, alebo sa rozmery po otočení podľa EXIF líšia od hlavičky (fotka z mobilu na výšku – server
 * by uložil rozmery naležato). Malý obrázok sa neprekresľuje (kvalita, priehľadnosť PNG ostanú).
 */
export function trebaPrekreslit(
  hlavicka: { sirka: number; vyska: number },
  zobrazeny: { sirka: number; vyska: number },
  bajtov: number,
): boolean {
  return (
    Math.max(hlavicka.sirka, hlavicka.vyska) > CIEL_STRANA_PX ||
    bajtov > MAX_OBRAZOK_B ||
    hlavicka.sirka !== zobrazeny.sirka ||
    hlavicka.vyska !== zobrazeny.vyska
  )
}

/** Rozmer po zmenšení: dlhšia strana najviac {@link CIEL_STRANA_PX}, pomer strán ostáva, aspoň 1 px. */
export function rozmerZmenseny(sirka: number, vyska: number, ciel: number = CIEL_STRANA_PX): { sirka: number; vyska: number } {
  const k = Math.min(1, ciel / Math.max(sirka, vyska))
  return { sirka: Math.max(1, Math.round(sirka * k)), vyska: Math.max(1, Math.round(vyska * k)) }
}

/** „1 200 × 800 px · WebP · 184 kB“ – údaje obrázka v paneli položky. */
export function popisObrazka(o: ObrazokCennika): string {
  const typ = o.typ === 'image/jpeg' ? 'JPEG' : o.typ === 'image/png' ? 'PNG' : o.typ === 'image/webp' ? 'WebP' : o.typ
  return `${px(o.sirka)} × ${px(o.vyska)} px · ${typ} · ${px(Math.max(1, Math.round(o.velkost / 1024)))} kB`
}
