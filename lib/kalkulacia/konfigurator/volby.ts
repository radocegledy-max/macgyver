/**
 * Čisté pomocníky na tvorbu volieb (nič nepočítajú s peniazmi): nový výskyt dlaždice s predvolenými hodnotami,
 * výber miestností podľa značiek, návrh množstva („podľa okien: 4“) a voľby z rýchleho štartu (§3.4 `RychlyStart`).
 * Používa ich rozhranie (lib/konfigurator/dynamicky/akcie.ts), odhad aj testy.
 */
import { cislo, d, D } from '../desatinne'
import type { Miestnost, VypocetMiestnosti } from '../typy'
import { najcastejsiaVyska } from './miestnosti'
import { predvolenaHodnota } from './podmienky'
import type { PraceZdrojov } from './praca'
import { odporucanyVariant, praceZdrojov, praceZPrace, vyhovujucePrace } from './praca'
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
  VyskytPrace,
  ZdrojPrac,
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
  /**
   * skupina materiálu: práce skupiny (`praceSkupiny`) – počiatočný variant bude odporúčaný (`odporucanyVariant`), ak
   * jeho podmienka nad prácami platí, inak predvolený (rozhodnutie k bodu 7); potom sa variant sám nemení
   */
  prace?: readonly VyskytPrace[]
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
  if (moznosti.prace) Object.assign(parametre, odporucanyVariant(dlazdica, moznosti.prace))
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
 * Skupina materiálu do rýchleho štartu „Materiál ku všetkým prácam“ so značkou: súčasti bez značky sa vypnú; skupina
 * bez uplatnenej súčasti so značkou sa nepridá (null).
 */
function sucastiSoZnackou(dl: Dlazdica, prace: readonly VyskytPrace[], znacka: string): Vyskyt['sucasti'] | null {
  const uplatnene = dl.sucasti.filter((s) => vyhovujucePrace(s.ak, prace).length > 0)
  if (!uplatnene.some((s) => s.znacky?.includes(znacka))) return null
  const out: Vyskyt['sucasti'] = {}
  for (const s of dl.sucasti) if (s.zapnuta && !s.znacky?.includes(znacka)) out[s.id] = { zapnuta: false }
  return out
}

/**
 * Voľby po rýchlom štarte (ako `stavPresetu` v ukážke): všetky dlaždice sa nahradia výskytmi štartu; vlastné voľby,
 * vlastné práce, prepisy cien a snímka ostávajú. Výskyt s výberom `prvaSoZnackou` bez takej miestnosti sa nevloží,
 * neznáma dlaždica sa vynechá. `noveId` prideľuje id výskytov.
 *
 * Materiál z prác (docs/KONFIGURATOR-MATERIAL.md §6, §8.2) – iba so `zdroje` (`zdrojeGenerovania`): skupina, ktorej
 * práca v zákazke nie je, sa vynechá (aj druhý výskyt tej istej skupiny), `vsetkyZPrace` pridá skupinu ku každej
 * práci, ktorá je (v poradí definície, bez skrytých); počiatočný variant skupiny je odporúčaný podľa prác. Bez
 * `zdroje` sa skupiny ani `vsetkyZPrace` nevyhodnocujú (01 bez zmeny).
 */
export function konfigZRychlehoStartu(
  definicia: DefiniciaKonfiguratora,
  start: RychlyStart,
  konfig: KonfigModulu,
  miestnosti: readonly Miestnost[],
  vypocet: VypocetMiestnosti,
  noveId: () => string,
  zdroje?: Readonly<Record<string, ZdrojPrac>>,
): KonfigModulu {
  const novy: KonfigModulu = { ...konfig, dlazdice: {} }
  const podlaKodu = new Map(miestnosti.map((m) => [m.kod, m]))
  const prace: PraceZdrojov | null = zdroje ? praceZdrojov(definicia, zdroje, miestnosti, vypocet).prace : null
  for (const vs of start.vyskyty) {
    const dl = najdiDlazdicu(definicia, vs.dlazdica)
    // skrytá dlaždica sa v novej voľbe neponúka (Správa ju skryla) – ani rýchlym štartom
    if (!dl || dl.skryta) continue
    const stav = novy.dlazdice[dl.id] ?? { zapnuta: true, vyskyty: [] }
    const praceSkupiny = prace !== null && dl.mnozstvo.druh === 'zPrace' ? praceZPrace(dl.mnozstvo, prace) : undefined
    // skupina bez práce sa nepridá; skupina má jeden výskyt
    if (praceSkupiny !== undefined && (praceSkupiny.length === 0 || stav.vyskyty.length > 0)) continue
    const vyskyt = novyVyskyt(definicia, dl, novy, miestnosti, vypocet, { id: noveId(), prvy: stav.vyskyty.length === 0, ...(praceSkupiny ? { prace: praceSkupiny } : {}) })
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
  if (start.vsetkyZPrace && prace !== null) {
    const znacka = start.vsetkyZPrace.znacka
    for (const krok of definicia.kroky) {
      for (const dl of [...krok.dlazdice, ...(krok.detaily?.dlazdice ?? [])]) {
        if (dl.mnozstvo.druh !== 'zPrace' || dl.skryta || novy.dlazdice[dl.id]) continue
        const p = praceZPrace(dl.mnozstvo, prace)
        if (p.length === 0) continue
        const sucasti = znacka === null ? {} : sucastiSoZnackou(dl, p, znacka)
        if (sucasti === null) continue
        const vyskyt = novyVyskyt(definicia, dl, novy, miestnosti, vypocet, { id: noveId(), prvy: true, prace: p })
        novy.dlazdice[dl.id] = { zapnuta: true, vyskyty: [{ ...vyskyt, sucasti }] }
      }
    }
  }
  return novy
}
