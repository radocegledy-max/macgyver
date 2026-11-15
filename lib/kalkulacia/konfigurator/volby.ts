/**
 * Čisté pomocníky na tvorbu volieb (nič nepočítajú s peniazmi): nový výskyt dlaždice s predvolenými hodnotami,
 * výber miestností podľa značiek, návrh množstva („podľa okien: 4“) a voľby z rýchleho štartu (§3.4 `RychlyStart`).
 * Používa ich rozhranie (lib/konfigurator/dynamicky/akcie.ts), odhad aj testy.
 */
import { cislo, d, D } from '../desatinne'
import type { Miestnost, VypocetMiestnosti } from '../typy'
import { najcastejsiaVyska } from './miestnosti'
import { predvolenaHodnota } from './podmienky'
import type {
  DefiniciaKonfiguratora,
  Dlazdica,
  HodnotaParametra,
  Id,
  KonfigModulu,
  NavrhMnozstva,
  RychlyStart,
  VyberMiestnosti,
  Vyskyt,
} from './typy'

/** Kódy miestností podľa výberu (v poradí miestností). */
export function vyberMiestnosti(vyber: VyberMiestnosti, miestnosti: readonly Miestnost[]): string[] {
  const zoradene = [...miestnosti].sort((a, b) => a.poradie - b.poradie)
  switch (vyber.druh) {
    case 'vsetky':
      return zoradene.map((m) => m.kod)
    case 'ziadne':
      return []
    case 'soZnackou':
      return zoradene.filter((m) => m.znacky.some((z) => vyber.znacky.includes(z))).map((m) => m.kod)
    case 'bezZnaciek':
      return zoradene.filter((m) => !m.znacky.some((z) => vyber.znacky.includes(z))).map((m) => m.kod)
    case 'prvaSoZnackou':
      return zoradene.filter((m) => m.znacky.includes(vyber.znacka)).slice(0, 1).map((m) => m.kod)
  }
}

/** Návrh množstva (kusy): súčet okien, dverí alebo počet miestností so značkou (bez značky všetky). */
export function navrhMnozstva(navrh: NavrhMnozstva, miestnosti: readonly Miestnost[]): number {
  if (navrh.velicina === 'okna') return miestnosti.reduce((s, m) => s + m.okna, 0)
  if (navrh.velicina === 'dvere') return miestnosti.reduce((s, m) => s + m.dvere, 0)
  return miestnosti.filter((m) => navrh.znacka === null || m.znacky.includes(navrh.znacka)).length
}

/** Miestnosti obsadené inými výskytmi dlaždíc tej istej skupiny (napr. podlaha: miestnosť najviac v jednej podlahe). */
export function obsadeneMiestnosti(definicia: DefiniciaKonfiguratora, konfig: Pick<KonfigModulu, 'dlazdice'>, skupina: Id, okremVyskytu: string | null = null): Set<string> {
  const out = new Set<string>()
  for (const krok of definicia.kroky) {
    for (const dl of [...krok.dlazdice, ...(krok.detaily?.dlazdice ?? [])]) {
      const stav = konfig.dlazdice[dl.id]
      if (dl.skupinaMiestnosti !== skupina || !stav?.zapnuta) continue
      for (const v of stav.vyskyty) if (v.id !== okremVyskytu && v.vlastne === null) v.miestnosti.forEach((m) => out.add(m))
    }
  }
  return out
}

export type MoznostiVyskytu = {
  /** id nového výskytu (UUID od klienta) */
  id: string
  /** prvý výskyt dlaždice: dostane predvolené miestnosti; ďalší dostane `novyVyskyt` parametre */
  prvy: boolean
}

/** Nový výskyt dlaždice s predvolenými hodnotami (ako `novyVys` v ukážke). */
export function novyVyskyt(
  definicia: DefiniciaKonfiguratora,
  dlazdica: Dlazdica,
  konfig: Pick<KonfigModulu, 'dlazdice'>,
  miestnosti: readonly Miestnost[],
  vypocet: VypocetMiestnosti,
  moznosti: MoznostiVyskytu,
): Vyskyt {
  const parametre: Record<Id, HodnotaParametra> = {}
  for (const p of dlazdica.parametre) {
    const h = predvolenaHodnota(p)
    if (h !== null) parametre[p.id] = h
  }
  if (!moznosti.prvy) Object.assign(parametre, dlazdica.novyVyskyt)
  const zdroj = dlazdica.mnozstvo
  let kody: string[] = []
  if (zdroj.druh === 'miestnosti' && moznosti.prvy) kody = vyberMiestnosti(zdroj.predvoleneMiestnosti, miestnosti)
  if (dlazdica.skupinaMiestnosti !== null) {
    const obsadene = obsadeneMiestnosti(definicia, konfig, dlazdica.skupinaMiestnosti)
    kody = kody.filter((k) => !obsadene.has(k))
  }
  return {
    id: moznosti.id,
    parametre,
    miestnosti: kody,
    vlastne: null,
    kusy: null,
    rozmer: zdroj.druh === 'rozmer' ? { dlzka: cislo(d(zdroj.dlzka)), vyska: najcastejsiaVyska(miestnosti, vypocet) } : null,
    sucasti: {},
  }
}

/** Dlaždica definície podľa id (aj v detailoch). */
export function najdiDlazdicu(definicia: DefiniciaKonfiguratora, id: Id): Dlazdica | null {
  for (const krok of definicia.kroky) {
    const dl = [...krok.dlazdice, ...(krok.detaily?.dlazdice ?? [])].find((x) => x.id === id)
    if (dl) return dl
  }
  return null
}

/**
 * Voľby po rýchlom štarte (ako `stavPresetu` v ukážke): všetky dlaždice sa nahradia výskytmi štartu; vlastné voľby,
 * vlastné práce, prepisy cien a snímka ostávajú. Výskyt s výberom `prvaSoZnackou` bez takej miestnosti sa nevloží,
 * neznáma dlaždica sa vynechá. `noveId` prideľuje id výskytov.
 */
export function konfigZRychlehoStartu(
  definicia: DefiniciaKonfiguratora,
  start: RychlyStart,
  konfig: KonfigModulu,
  miestnosti: readonly Miestnost[],
  vypocet: VypocetMiestnosti,
  noveId: () => string,
): KonfigModulu {
  const novy: KonfigModulu = { ...konfig, dlazdice: {} }
  const podlaKodu = new Map(miestnosti.map((m) => [m.kod, m]))
  for (const vs of start.vyskyty) {
    const dl = najdiDlazdicu(definicia, vs.dlazdica)
    // skrytá dlaždica sa v novej voľbe neponúka (Správa ju skryla) – ani rýchlym štartom
    if (!dl || dl.skryta) continue
    const stav = novy.dlazdice[dl.id] ?? { zapnuta: true, vyskyty: [] }
    const vyskyt = novyVyskyt(definicia, dl, novy, miestnosti, vypocet, { id: noveId(), prvy: stav.vyskyty.length === 0 })
    if (vs.miestnosti) {
      vyskyt.miestnosti = vyberMiestnosti(vs.miestnosti, miestnosti)
      if (vs.miestnosti.druh === 'prvaSoZnackou' && vyskyt.miestnosti.length === 0) continue
    }
    for (const [id, h] of Object.entries(vs.parametre)) {
      if (typeof h !== 'object') {
        vyskyt.parametre[id] = h
        continue
      }
      const m = podlaKodu.get(vyskyt.miestnosti[0] as string)
      if (m?.dlzka != null && m.sirka !== null) vyskyt.parametre[id] = cislo(D.max(d(m.dlzka), d(m.sirka)))
    }
    if (vs.mnozstvo?.druh === 'pevne') vyskyt.kusy = cislo(d(vs.mnozstvo.hodnota))
    else if (vs.mnozstvo?.druh === 'navrh' && dl.navrhMnozstva) vyskyt.kusy = String(navrhMnozstva(dl.navrhMnozstva, miestnosti))
    novy.dlazdice[dl.id] = { zapnuta: true, vyskyty: [...stav.vyskyty, vyskyt] }
  }
  return novy
}
