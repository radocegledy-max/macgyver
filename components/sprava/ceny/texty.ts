/**
 * Ceny a prirážky (Správa): texty a výpočty obrazovky bez Reactu a servera – zmenené polia spoločných pravidiel,
 * počet starých cien pri zadanom počte mesiacov a tiché vety pod nadpismi častí (testuje ich texty.test.ts).
 */
import { hranicaStarejCeny } from '@/lib/cennik'
import type { Cislo } from '@/lib/kalkulacia'
import { plural, prirazkaVPoli } from '@/lib/kalkulacia/format'
import type { PravidlaCien } from '@/lib/sprava/typy'
import { MAX_MESIACOV_STAREJ_CENY, type VstupPravidielCien } from '@/lib/sprava/vstupy'

const NB = ' '

/** Percentá v poli („20“, „12,5“); null = prázdne pole. */
export function vPoli(x: Cislo | null): string {
  return x === null ? '' : prirazkaVPoli(x)
}

/** Polia formulára Spoločné prirážky a DPH (texty, ako ich admin píše). */
export type PoliaSpolocnych = { predvolenaPrirazka: string; minimalnaPrirazka: string; sadzbaDph: string }

export function poliaSpolocnych(p: Pick<PravidlaCien, 'predvolenaPrirazka' | 'minimalnaPrirazka' | 'sadzbaDph'>): PoliaSpolocnych {
  return { predvolenaPrirazka: prirazkaVPoli(p.predvolenaPrirazka), minimalnaPrirazka: vPoli(p.minimalnaPrirazka), sadzbaDph: prirazkaVPoli(p.sadzbaDph) }
}

/** Iba zmenené polia (server dostane len to, čo admin naozaj zmenil – zvyšok nechá tak). */
export function zmenySpolocnych(polia: PoliaSpolocnych, p: Pick<PravidlaCien, 'predvolenaPrirazka' | 'minimalnaPrirazka' | 'sadzbaDph'>): VstupPravidielCien {
  const ulozene = poliaSpolocnych(p)
  const zmeny: VstupPravidielCien = {}
  for (const k of ['predvolenaPrirazka', 'minimalnaPrirazka', 'sadzbaDph'] as const) {
    if (polia[k].trim() !== ulozene[k]) zmeny[k] = polia[k]
  }
  return zmeny
}

/** Spoločná hodnota v texte: „prirážka 20 %, minimum 15 %“ / „…, minimum bez kontroly“. */
export function textSpolocnych(p: Pick<PravidlaCien, 'predvolenaPrirazka' | 'minimalnaPrirazka'>): string {
  const minimum = p.minimalnaPrirazka === null ? 'minimum bez kontroly' : `minimum ${prirazkaVPoli(p.minimalnaPrirazka)}${NB}%`
  return `prirážka ${prirazkaVPoli(p.predvolenaPrirazka)}${NB}%, ${minimum}`
}

/** „3 konfigurátory majú vlastnú hodnotu.“ / „Všetky konfigurátory majú spoločné hodnoty.“ */
export function textVlastnych(konfiguratory: readonly { predvolenaPrirazka: Cislo | null; minimalnaPrirazka: Cislo | null }[]): string {
  const n = konfiguratory.filter((k) => k.predvolenaPrirazka !== null || k.minimalnaPrirazka !== null).length
  if (n === 0) return 'Všetky konfigurátory majú spoločné hodnoty.'
  return `${plural(n, 'konfigurátor má', 'konfigurátory majú', 'konfigurátorov má')} vlastnú hodnotu.`
}

/** „27 aktívnych dodávateľov · 3 s rabatom“ (prázdne: „Zatiaľ žiadny aktívny dodávateľ.“). */
export function textRabatov(dodavatelia: readonly { predvolenyRabat: Cislo | null }[]): string {
  if (dodavatelia.length === 0) return 'Zatiaľ žiadny aktívny dodávateľ.'
  const sRabatom = dodavatelia.filter((x) => x.predvolenyRabat !== null).length
  return `${plural(dodavatelia.length, 'aktívny dodávateľ', 'aktívni dodávatelia', 'aktívnych dodávateľov')} · ${sRabatom > 0 ? `${sRabatom} s${NB}rabatom` : 'zatiaľ bez rabatov'}`
}

/** Platný počet mesiacov upozornenia (1 – 120) alebo null. */
export function mesiacovZTextu(text: string): number | null {
  const t = text.trim()
  if (!/^\d+$/.test(t)) return null
  const n = Number(t)
  return n >= 1 && n <= MAX_MESIACOV_STAREJ_CENY ? n : null
}

/** Počet cien starších než hranica pri danom počte mesiacov; neplatný počet → null. */
export function pocetStarych(datumy: readonly string[], mesiacov: string, dnes: string): number | null {
  const n = mesiacovZTextu(mesiacov)
  if (n === null) return null
  const hranica = hranicaStarejCeny(n, dnes)
  return datumy.filter((x) => x < hranica).length
}

/** Tichá veta pod poľom upozornenia: koho by sa to dnes týkalo. */
export function textStarychCien(mesiacov: string, pocet: number | null, sCenou: number): string {
  if (mesiacov.trim() === '') return 'Upozornenie je vypnuté.'
  if (pocet === null) return 'Zadajte počet mesiacov.'
  return `Dnes by sa to týkalo ${plural(pocet, 'položky', 'položiek', 'položiek')} z ${plural(sCenou, 'položky', 'položiek', 'položiek')} s cenou.`
}
