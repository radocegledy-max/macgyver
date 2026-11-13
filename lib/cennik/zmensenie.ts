/**
 * Zmenšenie obrázka cenníka v prehliadači pred odoslaním (iba prehliadač – canvas, `createImageBitmap`): fotka
 * z mobilu (5 MB, 4 000 px) sa prekreslí tak, aby dlhšia strana mala najviac 1 200 px, a uloží ako WebP (kde ho
 * prehliadač nevie zakódovať, JPEG na bielom pozadí) s kvalitou 0,85 – výsledok má typicky 100 – 400 kB a zmestí
 * sa do limitu servera 1 MB. Malý obrázok sa neprekresľuje (kvalita aj priehľadnosť PNG ostanú). Typ súboru
 * aj tu určí obsah, nie prípona; server ho overí znova.
 */
import { HLASKY_OBRAZKA, KVALITA, MAX_OBRAZOK_B, MAX_VSTUP_B, overVstup, rozmerZmenseny, trebaPrekreslit } from './obrazok'

export type PripravenyObrazok = { ok: true; subor: Blob; prekresleny: boolean } | { ok: false; sprava: string }

/** Canvas → Blob daného typu; null = prehliadač ho nevie zakódovať (vráti iný typ) alebo zlyhal. */
function naBlob(canvas: HTMLCanvasElement, typ: 'image/webp' | 'image/jpeg', kvalita: number): Promise<Blob | null> {
  return new Promise((hotovo) => canvas.toBlob((b) => hotovo(b && b.type === typ ? b : null), typ, kvalita))
}

/** Prekreslí bitmapu do rozmeru `ciel`: WebP, inak JPEG (priehľadné miesta biele – JPEG priehľadnosť nemá). */
async function prekresli(bitmapa: ImageBitmap, ciel: { sirka: number; vyska: number }, kvalita: number): Promise<Blob | null> {
  const canvas = document.createElement('canvas')
  canvas.width = ciel.sirka
  canvas.height = ciel.vyska
  const kontext = canvas.getContext('2d')
  if (!kontext) return null
  kontext.imageSmoothingEnabled = true
  kontext.imageSmoothingQuality = 'high'
  kontext.drawImage(bitmapa, 0, 0, ciel.sirka, ciel.vyska)
  const webp = await naBlob(canvas, 'image/webp', kvalita)
  if (webp) return webp
  kontext.globalCompositeOperation = 'destination-over'
  kontext.fillStyle = '#fff'
  kontext.fillRect(0, 0, ciel.sirka, ciel.vyska)
  return naBlob(canvas, 'image/jpeg', kvalita)
}

/**
 * Pripraví vybraný, pretiahnutý alebo vložený súbor na odoslanie: overí typ podľa obsahu (JPEG, PNG, WebP; SVG
 * a iné odmietne), veľkosť (25 MB) a počet bodov, a podľa potreby obrázok zmenší (`trebaPrekreslit`). Keď ani pri
 * nižšej kvalite nevyjde do 1 MB, vráti hlášku.
 */
export async function pripravObrazok(subor: Blob): Promise<PripravenyObrazok> {
  // obrovský súbor sa ani nenačíta do pamäte
  if (subor.size > MAX_VSTUP_B) return { ok: false, sprava: HLASKY_OBRAZKA.velkyVstup }
  const data = new Uint8Array(await subor.arrayBuffer())
  const r = overVstup(data)
  if (!r.ok) return r
  let bitmapa: ImageBitmap
  try {
    // rozmery a kreslenie po otočení podľa EXIF (fotka z mobilu na výšku)
    bitmapa = await createImageBitmap(new Blob([data], { type: r.typ }))
  } catch {
    return { ok: false, sprava: HLASKY_OBRAZKA.poskodeny }
  }
  try {
    const zobrazeny = { sirka: bitmapa.width, vyska: bitmapa.height }
    if (!trebaPrekreslit(r, zobrazeny, data.length)) return { ok: true, subor: new Blob([data], { type: r.typ }), prekresleny: false }
    const ciel = rozmerZmenseny(zobrazeny.sirka, zobrazeny.vyska)
    for (const kvalita of [KVALITA, 0.7, 0.55]) {
      const blob = await prekresli(bitmapa, ciel, kvalita)
      if (!blob) break
      if (blob.size <= MAX_OBRAZOK_B) return { ok: true, subor: blob, prekresleny: true }
    }
    return { ok: false, sprava: HLASKY_OBRAZKA.zmensenie }
  } finally {
    bitmapa.close()
  }
}

/**
 * Prvý súbor zo schránky (Ctrl V) alebo z pretiahnutia; null = iba text. Typ sa tu nekontroluje – nesprávny súbor
 * dostane hlášku z `pripravObrazok`.
 */
export function suborZPrenosu(prenos: DataTransfer | null): File | null {
  if (!prenos) return null
  const subor = prenos.files[0]
  if (subor) return subor
  for (const p of Array.from(prenos.items)) {
    if (p.kind === 'file') {
      const s = p.getAsFile()
      if (s) return s
    }
  }
  return null
}
