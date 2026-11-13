/**
 * Dodávatelia (Správa): texty riadku zoznamu, hľadanie a filter stavu – čisté funkcie bez Reactu a servera
 * (testuje ich texty.test.ts).
 */
import type { Cislo } from '@/lib/kalkulacia'
import { norm, plural, prirazkaVPoli } from '@/lib/kalkulacia/format'
import type { Dodavatel } from '@/lib/sprava/typy'

const NB = ' '

/** Položky dodávateľa v cenníku (obrazovka Položky a ceny s filtrom dodávateľa). */
export function odkazNaCennik(dodavatelId: string): string {
  return `/sprava/cennik?dodavatel=${encodeURIComponent(dodavatelId)}`
}

/** Adresa webu na odkaz: bez protokolu doplní https://; prázdny web null. */
export function webAdresa(web: string): string | null {
  const w = web.trim()
  if (!w) return null
  return /^https?:\/\//i.test(w) ? w : `https://${w}`
}

/** Web na zobrazenie bez protokolu a koncovej lomky („www.siko.sk“). */
export function textWebu(web: string): string {
  return web.trim().replace(/^https?:\/\//i, '').replace(/\/$/, '')
}

/** Rabat v texte: 0.12 → „12 %“; žiadny null. */
export function textRabatu(rabat: Cislo | null): string | null {
  return rabat === null ? null : `${prirazkaVPoli(rabat)}${NB}%`
}

/** „34 položiek“ (všetky položky cenníka s týmto dodávateľom, aj archivované). */
export function textPoloziek(pocet: number): string {
  return plural(pocet, 'položka', 'položky', 'položiek')
}

/** Tichý riadok pod názvom dodávateľa: „IČO 36123456 · rabat 12 % · neaktívny“ (iba to, čo má); nič = prázdny. */
export function popisDodavatela(d: Pick<Dodavatel, 'ico' | 'predvolenyRabat' | 'aktivny'>): string {
  const rabat = textRabatu(d.predvolenyRabat)
  return [d.ico ? `IČO ${d.ico}` : null, rabat ? `rabat ${rabat}` : null, d.aktivny ? null : 'neaktívny'].filter(Boolean).join(' · ')
}

export type FilterDodavatelov = 'vsetci' | 'aktivni' | 'neaktivni'

export const FILTRE_DODAVATELOV: readonly { kluc: FilterDodavatelov; nazov: string }[] = [
  { kluc: 'vsetci', nazov: 'Všetci' },
  { kluc: 'aktivni', nazov: 'Aktívni' },
  { kluc: 'neaktivni', nazov: 'Neaktívni' },
]

/** Počty pre výber stavu („Aktívni (25)“). */
export function poctyDodavatelov(zoznam: readonly Pick<Dodavatel, 'aktivny'>[]): Record<FilterDodavatelov, number> {
  const aktivni = zoznam.filter((d) => d.aktivny).length
  return { vsetci: zoznam.length, aktivni, neaktivni: zoznam.length - aktivni }
}

/** Hľadanie v názve, IČO, kontakte, e-maile, telefóne a webe bez diakritiky (všetky slová). */
export function zhodaDodavatela(d: Pick<Dodavatel, 'nazov' | 'ico' | 'kontakt' | 'email' | 'telefon' | 'web'>, dopyt: string): boolean {
  const slova = norm(dopyt.trim()).split(/\s+/).filter(Boolean)
  if (slova.length === 0) return true
  const text = norm([d.nazov, d.ico, d.kontakt, d.email, d.telefon, d.web].join(' '))
  return slova.every((s) => text.includes(s))
}

/** Dodávatelia vo filtri stavu a hľadaní (poradie ostáva – podľa názvu zo servera). */
export function vyberDodavatelov<T extends Pick<Dodavatel, 'nazov' | 'ico' | 'kontakt' | 'email' | 'telefon' | 'web' | 'aktivny'>>(
  zoznam: readonly T[],
  filter: FilterDodavatelov,
  dopyt: string,
): T[] {
  return zoznam.filter((d) => (filter === 'vsetci' || d.aktivny === (filter === 'aktivni')) && zhodaDodavatela(d, dopyt))
}

/** Veta, keď výberu nezodpovedá nikto. */
export function textPrazdnehoVyberu(filter: FilterDodavatelov, dopyt: string): string {
  const d = dopyt.trim()
  if (d) return `Hľadaniu „${d}“ nezodpovedá žiadny dodávateľ.`
  return filter === 'neaktivni' ? 'Žiadny dodávateľ nie je neaktívny.' : 'V tomto výbere nie je žiadny dodávateľ.'
}
