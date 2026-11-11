/**
 * Cesty k statickým assetom v public/assets. Jediné miesto, kde sú napísané.
 * Prototyp na ne odkazoval cez _blob/<id> (docs/dizajn/blob-mapa.json) – v aplikácii nikdy.
 *
 * Ikony sú WebP 512 × 512 (nie PNG 1024 z Handoffu – rozbor §9 R15), číslo ikony = číslo modulu
 * (1–18 konfigurátory, 19 Zhrnutie). Textúra 3D makety je mimo GLB (R17): načítať zvlášť,
 * `flipY = false`, sRGB.
 */

export const POCET_IKON_MODULOV = 19

const ZAKLAD = '/assets'

/** Cesta k izometrickej ikone modulu 1–19. */
export function ikonaModulu(cislo: number): string {
  if (!Number.isInteger(cislo) || cislo < 1 || cislo > POCET_IKON_MODULOV) {
    throw new RangeError(`Ikona modulu musí mať číslo 1–${POCET_IKON_MODULOV}, dostala ${cislo}.`)
  }
  return `${ZAKLAD}/ikony/ikona-${String(cislo).padStart(2, '0')}.webp`
}

/** Maketa bytu na rozcestníku: obrázok (záloha za 3D), model GLB a jeho textúra. */
export const MAKETA = {
  obrazok: `${ZAKLAD}/maketa/byt-maketa.webp`,
  glb: `${ZAKLAD}/maketa/byt-maketa.glb`,
  textura: `${ZAKLAD}/maketa/byt-maketa-textura.webp`,
} as const
