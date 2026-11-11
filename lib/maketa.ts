/**
 * 3D maketa bytu na rozcestníku – parametre scény a čisté výpočty (Main:1307–1389, rozbor §7).
 * Používa ich components/hub/Maketa3D.tsx; tu sú kvôli testom a aby čísla z prototypu boli na jednom mieste.
 */

/** Kedy sa 3D vôbec spustí: šírka rozcestníka aspoň 768 px (Main:1061). */
export const MIN_SIRKA_3D = 768

export const SCENA = {
  /** polovičná výška záberu ortografickej kamery */
  zaber: 1.06,
  /** elevácia kamery (izometria 35,26°) */
  elevacia: 0.6155,
  vzdialenost: 9,
  azimutStart: 0.35,
  /** výška bodu, kam kamera mieri, pred načítaním modelu; po načítaní výška modelu × 0,42 */
  lookYStart: 0.25,
  lookYPomer: 0.42,
  /** samootáčanie (rad na snímku) */
  otacanie: 0.0022,
  /** ťahanie: azimut −= Δx × 0,009 */
  tahanie: 0.009,
  /** pootočenie pri scrolle: priebeh 0 → 1 pridá až 1,1 rad */
  scroll: 1.1,
  /** natočenie kamery na skupinu */
  natocenie: { trvanie: 700, ease: 'outCubic' },
  /** prelínanie obrázka a plátna po načítaní */
  prelinanie: 300,
} as const

const DVE_PI = Math.PI * 2

/**
 * Cieľový azimut kamery pri zvýraznení skupiny: azimut skupiny mínus pootočenie zo scrollu, posunutý
 * o celé otáčky čo najbližšie k aktuálnemu azimutu – kamera sa natočí najkratšou cestou (Main:1377).
 */
export function cielovyAzimut(azimutSkupiny: number, aktualny: number, scrollAz: number): number {
  const ciel = azimutSkupiny - scrollAz
  return ciel + Math.round((aktualny - ciel) / DVE_PI) * DVE_PI
}

/** Poloha kamery pre azimut (vrátane scrollu) a výšku pohľadu (Main:1329). */
export function polohaKamery(az: number, lookY: number): [number, number, number] {
  const { elevacia: el, vzdialenost: r } = SCENA
  return [r * Math.cos(el) * Math.sin(az), r * Math.sin(el) + lookY, r * Math.cos(el) * Math.cos(az)]
}

/** Frustum ortografickej kamery pre pomer strán javiska (Main:1328). */
export function frustum(sirka: number, vyska: number): { left: number; right: number; top: number; bottom: number } {
  const s = SCENA.zaber
  const a = vyska > 0 ? sirka / vyska : 1
  return { left: -s * a, right: s * a, top: s, bottom: -s }
}

/** Poloha 3D štítku skupiny – na strane modelu k azimutu skupiny (Main:1340). */
export function polohaStitku(azimutSkupiny: number): [number, number, number] {
  const a = azimutSkupiny + Math.PI
  return [Math.sin(a) * -0.45, 0.52, Math.cos(a) * -0.45]
}

/** Plátno štítku 768 × 220: pilulka šírky min(700, text + 72) v strede, výška 92, rádius 46 (Main:1333–1337). */
export const STITOK = { sirka: 768, vyska: 220, pismo: '600 40px Inter, system-ui, sans-serif', mierka: [1.5, 0.43] } as const

export function pilulkaStitku(sirkaTextu: number): { x: number; sirka: number } {
  const sirka = Math.min(700, sirkaTextu + 72)
  return { x: (STITOK.sirka - sirka) / 2, sirka }
}
