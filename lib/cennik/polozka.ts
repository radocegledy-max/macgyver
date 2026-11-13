/**
 * Položka zákazky z položky cenníka (výber v konfigurátore = operácia `polozka.pridaj`) a údaje medzi cenníkom
 * a zákazkou. Čisté funkcie; množstvo a väzbu na výmeru rieši rovnako ako detail riadku (lib/operacie/polozky.ts).
 */
import { normalizujMj } from '@/lib/ai/text'
import type { Vymera } from '@/lib/kalkulacia'
import { POLIA_UDAJOV } from '@/lib/konfigurator/udaje'
import type { NovaPolozka } from '@/lib/operacie'
import { novaPolozka } from '@/lib/operacie'
import { cenyPolozky } from './cena'
import type { PolozkaCennikaZaklad } from './typy'

/** Polia údajov, ktoré má cenník (údaje položky zákazky bez miestnosti – tá patrí zákazke). */
export const POLIA_UDAJOV_CENNIKA = POLIA_UDAJOV.filter((p) => p !== 'miestnost')

export type PoleUdajaCennika = (typeof POLIA_UDAJOV_CENNIKA)[number]

/** MJ výmery, keď ju výmera nemá (rovnako ako stránka Výmery). */
const MJ_VYMERY = 'm2'

/**
 * Údaje pre cenník z údajov položky zákazky (alebo z importu): iba polia cenníka (výrobca, materiál / popis, typ,
 * orientácia, rozmer, kód produktu, profesia), orezané, bez prázdnych. Miestnosť a interné kľúče (`cislo`, `blok`,
 * výrazy z Excelu) vypadnú.
 */
export function udajeCennika(udaje: Readonly<Record<string, string>>): Record<string, string> {
  const out: Record<string, string> = {}
  for (const pole of POLIA_UDAJOV_CENNIKA) {
    const h = udaje[pole]?.replace(/\r\n?/g, '\n').trim()
    if (h) out[pole] = h.slice(0, 4000)
  }
  return out
}

/** Rovnaká MJ na porovnanie („m²“ = „m2“, „ks.“ = „ks“). */
export function rovnakaMj(a: string, b: string): boolean {
  return normalizujMj(a.trim()) === normalizujMj(b.trim())
}

/**
 * Značka MJ do číselníka: orezaná, „m2“ → „m²“, „sety“ → „set“ (iba číselník – dáta zákaziek a cenníka sa nemenia).
 */
export function znackaMj(mj: string): string {
  const x = mj.trim()
  if (x === 'm2') return 'm²'
  if (x === 'sety') return 'set'
  return x
}

/** Plošná alebo dĺžková MJ (m², m, bm) – pri nej konfigurátor ponúka množstvo „z výmery“. */
export function jeMjVymery(mj: string): boolean {
  return ['m2', 'm', 'bm'].includes(normalizujMj(mj.trim()))
}

/** Dĺžka: meter a bežný meter sú pre výmeru tá istá jednotka (obvod miestnosti v m sa hodí aj na lištu v bm). */
const DLZKA = new Set(['m', 'bm'])

/** Zhodná jednotka položky a výmery („z výmery“): rovnaká MJ, alebo obe dĺžkové (m = bm). */
export function rovnakaJednotkaVymery(mjPolozky: string, mjVymery: string): boolean {
  return rovnakaMj(mjPolozky, mjVymery) || (DLZKA.has(normalizujMj(mjPolozky.trim())) && DLZKA.has(normalizujMj(mjVymery.trim())))
}

/** Jednotka novej výmery pre položku (`m2`, `m`, `bm`); iná MJ položky = predvolená plocha `m2`. */
export function jednotkaNovejVymery(mjPolozky: string): 'm2' | 'm' | 'bm' {
  const x = normalizujMj(mjPolozky.trim())
  return x === 'm' || x === 'bm' ? x : 'm2'
}

/** Výmera, na ktorú sa nová položka naviaže: predvolená väzba cenníka, ak ju zákazka má a MJ sedí (alebo chýba). */
export function vazbaZCennika(p: Pick<PolozkaCennikaZaklad, 'mj' | 'predvolenaVazba'>, vymery: readonly Vymera[]): Vymera | null {
  if (p.predvolenaVazba === null) return null
  const v = vymery.find((x) => x.kod === p.predvolenaVazba)
  if (!v) return null
  if (p.mj.trim() !== '' && !rovnakaMj(p.mj, v.mj.trim() || MJ_VYMERY)) return null
  return v
}

export type MoznostiPolozkyZCennika = {
  /** id novej položky (klient: `crypto.randomUUID()`) */
  id: string
  /** výmery zákazky (predvolená väzba); bez nich sa položka nenaviaže */
  vymery?: readonly Vymera[]
}

/**
 * Nová položka zákazky z položky cenníka – obsah operácie `polozka.pridaj`:
 * predmet = názov, MJ, údaje (bez miestnosti), dodávateľ (text), ceny a režim z aktuálnej ceny (`list` s rabatom,
 * inak `inherit`, bez ceny = bez nákupu), `katalogPolozkaId`, množstvo = predvolené alebo 1. Ak má cenník predvolenú
 * väzbu a zákazka takú výmeru (s rovnakou MJ), množstvo sa naviaže na výmeru (vlastné množstvo ostane prázdne;
 * položka bez MJ dostane MJ výmery).
 */
export function polozkaZCennika(p: PolozkaCennikaZaklad, moznosti: MoznostiPolozkyZCennika): NovaPolozka {
  const vymera = vazbaZCennika(p, moznosti.vymery ?? [])
  const mj = p.mj.trim() === '' && vymera ? vymera.mj.trim() || MJ_VYMERY : p.mj.trim()
  return novaPolozka(moznosti.id, {
    predmet: p.nazov.trim().slice(0, 500),
    mj: mj.slice(0, 20),
    dodavatel: (p.dodavatel?.nazov ?? '').trim().slice(0, 200),
    udaje: udajeCennika(p.udaje),
    ...cenyPolozky(p.cena),
    mnozstvo: vymera ? null : (p.predvoleneMnozstvo ?? '1'),
    vazba: vymera?.kod ?? null,
    vazbaPrerusena: false,
    katalogPolozkaId: p.id,
  })
}
