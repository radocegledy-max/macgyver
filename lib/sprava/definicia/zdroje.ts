/**
 * Zdroje skupín materiálu v editore Správy (docs/KONFIGURATOR-MATERIAL.md §7): aktívne definície iných
 * konfigurátorov, z ktorých prác sa smie počítať materiál (hĺbka 1 – zdroj sám z iného nepočíta a z editovaného
 * konfigurátora nepočíta nikto iný). Načíta ich server (`nacitajDefiniciuSpravyDb`), editor z nich ponúka prácu
 * („Murovanie a omietky › Nové priečky“), jej voľby a súčasti v podmienkach a náhľad vety výpočtu.
 */
import type { DefiniciaKonfiguratora, Dlazdica, Krok, ZdrojMnozstva } from '@/lib/kalkulacia/konfigurator/typy'
import { vsetkyDlazdice } from './upravy'

/** Zdrojový konfigurátor: kód, názov („Stavba – práca“) a jeho aktívna definícia. */
export type ZdrojDefinicieSpravy = { kod: string; nazov: string; definicia: DefiniciaKonfiguratora }

/** Zdroj množstva skupiny materiálu. */
export type ZdrojSkupiny = Extract<ZdrojMnozstva, { druh: 'zPrace' }>

/** Skupina materiálu = dlaždica so zdrojom množstva „Materiál k práci“. */
export function jeSkupina(dl: Pick<Dlazdica, 'mnozstvo'>): dl is Pick<Dlazdica, 'mnozstvo'> & { mnozstvo: ZdrojSkupiny } {
  return dl.mnozstvo.druh === 'zPrace'
}

/** Definícia počíta materiál z prác (má aspoň jednu skupinu). */
export function maSkupiny(def: DefiniciaKonfiguratora): boolean {
  return vsetkyDlazdice(def).some((m) => jeSkupina(m.dlazdica))
}

/** Práca zdroja, z ktorej skupina počíta: zdroj, jeho dlaždica a krok; chýba = null (zdroj alebo práca už nie je). */
export function pracaSkupiny(zdroje: readonly ZdrojDefinicieSpravy[], z: Pick<ZdrojSkupiny, 'modul' | 'dlazdica'>): { zdroj: ZdrojDefinicieSpravy; dlazdica: Dlazdica; krok: Krok } | null {
  const zdroj = zdroje.find((x) => x.kod === z.modul)
  const m = zdroj ? vsetkyDlazdice(zdroj.definicia).find((x) => x.dlazdica.id === z.dlazdica) : undefined
  return zdroj && m ? { zdroj, dlazdica: m.dlazdica, krok: m.krok } : null
}

/** Definície zdrojov podľa kódu (pre `overDefiniciu(…, { zdroje })`). */
export function definicieZdrojov(zdroje: readonly ZdrojDefinicieSpravy[]): Record<string, DefiniciaKonfiguratora> {
  return Object.fromEntries(zdroje.map((z) => [z.kod, z.definicia]))
}

/**
 * Práce zdroja, z ktorých sa smie počítať materiál (výber „Práca“ a nová skupina): dlaždice s hlavným riadkom – vec
 * bez hlavného riadku (WC, radiátor z 03 Zdravotechnika) množstvo práce nemá, ponúka sa až uložená skupina k nej.
 */
export function pracePreMaterial(def: DefiniciaKonfiguratora): ReturnType<typeof vsetkyDlazdice> {
  return vsetkyDlazdice(def).filter((m) => m.dlazdica.bezHlavnehoRiadku !== true)
}
