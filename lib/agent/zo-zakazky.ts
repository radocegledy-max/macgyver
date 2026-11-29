/**
 * Vznik skriptu (docs/AGENT.md §3): „Uložiť zákazku ako skript“ (`skriptZoZakazky`) a „Uložiť ako skript – nabudúce
 * bez AI“ z prijatého návrhu AI (`krokyZOperacii`; od kola k11 aj s prácami dynamického konfigurátora, ak sa dajú
 * vyjadriť bez straty). Čisté funkcie – prehľad krokov pred uložením kreslí rozhranie, uloží server action `ulozSkript`.
 */
import type { Cislo, Miestnost, Platba, Polozka, Rozpocet, Termin } from '@/lib/kalkulacia'
import { d } from '@/lib/kalkulacia/desatinne'
import {
  jeVecVMriezke,
  konfigZRychlehoStartu,
  kusyVyskytu,
  miestoKusu,
  modulyNaCitanie,
  najdiDlazdicu,
  obsahDefinicie,
  pridajZoStartu,
  parameterKariet,
  rozdelenieNavrhu,
  rozdelenieZvycajne,
  sucetKusov,
  vlastneVolbyParametra,
  volbaKarty,
  volbyParametra,
  vyberMiestnosti,
  vyskytySPrepojenia,
  zdrojeGenerovania,
} from '@/lib/kalkulacia/konfigurator'
import type { DefiniciaKonfiguratora, Dlazdica, HodnotaParametra, Id, KonfigModulu, RychlyStart, StavSucasti, Uuid, VyberMiestnosti, Vyskyt, VyskytStartu, ZdrojPrac } from '@/lib/kalkulacia/konfigurator/typy'
import type { Operacia } from '@/lib/operacie'
import { zostavaZVyberu } from '@/lib/zostavy'
import type { PravidloMnozstva } from '@/lib/zostavy/typy'
import type { KrokSkriptu, MiestaKusov, PolozkaKroku } from './kroky'
import { NAJVIAC_POLOZIEK_KROKU } from './kroky'

/** Predvolené hodnoty konfigurátora zo Správy (prirážka, texty) – skript nesie iba to, čo sa od nich líši. */
export type PredvoleneKonfiguratora = { prirazka: Cislo; poznamky: string[]; termin: Termin; platby: Platba[] }

export type KontextZoZakazky = {
  /** aktívne položky cenníka konfigurátora (id → názov) – položka mimo cenníka sa do skriptu nedostane */
  cenniky: Readonly<Record<string, ReadonlyMap<string, { nazov: string }>>>
  predvolene: Readonly<Record<string, PredvoleneKonfiguratora>>
  /** revízie definícií (voľby dynamického konfigurátora) */
  definicie: Readonly<Record<Uuid, DefiniciaKonfiguratora>>
}

/** Čo sa do skriptu nedostane (povie to veta pod prehľadom). */
export type Nezahrnute = {
  modul: string
  /** ručné položky mimo cenníka konfigurátora */
  mimoCennika: number
  /** tá istá položka cenníka viackrát (do skriptu raz) */
  opakovane: number
  /** vlastné voľby a vlastné práce dynamického konfigurátora */
  vlastne: number
  /**
   * práce (v 02 skupiny materiálu) s ručnou úpravou, ktorú štart skriptu nenesie – konkrétne miestnosti, ktoré sa nedajú
   * povedať značkami, vlastné množstvo, rozmer, prepnuté súčasti (v skupine prepnuté riadky, ručné počty a „Ako sa to
   * ráta“); skript ich pridá s predvoleným nastavením
   */
  upravy: number
  /** z `upravy` veci (kusy po miestnostiach): kusy rozmiestnené ručne alebo prepnuté riadky – skript dá kusy na
   * predvolené miesto (iba keď je aspoň jedna) */
  upravyVeci?: number
  /**
   * z `upravy` veci v mriežke so zvyčajnými počtami (kolo k15): ručne upravené počty v miestnostiach, počty na kus
   * alebo prepnuté riadky – skript dá zvyčajné počty podľa miestností a predvolené hodnoty (iba keď je aspoň jedna)
   */
  upravyZvycajne?: number
  /**
   * kolo k16 (dlaždica s kartami volieb – 05): vlastné karty zákazky („Korok“) – do skriptu nejdú (skript ich v inej
   * zákazke nemá ako založiť), veta povie „uložte ju do Správy“; v `vlastne` sa nerátajú
   */
  vlastneKarty?: string[]
  /**
   * z `upravy` úpravy, ktoré štart skriptu nenesie, pomenované (kolo k16): „Soklové lišty – vynechané miestnosti“,
   * „Podložka pod podlahu – upravené čísla“, „Podlaha – vypnutý riadok“ – skript použije čísla z definície
   */
  upravyPomenovane?: string[]
  /**
   * kolo k17 (N5 A-2): vlastné voľby veci zákazky („Šatník podľa výkresu 06“) – do skriptu nejdú (veta „uložte ho do
   * Správy“); v `vlastne` sa nerátajú
   */
  vlastneVeci?: string[]
  /** kolo k17 (N5 A-2): texty do ponuky (`ParameterText.udaj` – „Dekor“) – patria iba tejto zákazke, skript ich nenesie */
  texty?: string[]
  /**
   * kolo k22 (A1): veci, ktorých kusy skript nesie po miestnostiach (`miestaKusov`) – v inej zákazke ich dá do miestností
   * s rovnakým názvom alebo druhom; čo tam nebude, vynechá a povie to (veta pod prehľadom; iba keď je aspoň jedna)
   */
  miestaVeci?: number
  /**
   * kolo k17 (U11): konfigurátor so štartom „Podľa zákazky“, ktorého voľby nie sú presne tým štartom – skript ich uloží
   * tak, ako sú (v inej zákazke sa podľa jej obsahu neprispôsobia)
   */
  bezZakazky?: true
}

export type NavrhSkriptuZoZakazky = { kroky: KrokSkriptu[]; nezahrnute: Nezahrnute[] }

const rovnakyJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/**
 * Značky, ktoré presne vymedzia `skupina` (každá miestnosť skupiny má aspoň jednu, žiadna miestnosť `mimo` nemá ani
 * jednu) – čo najmenej značiek, pri rovnosti v poradí miestností; inak null.
 */
function znackyVymedzenia(skupina: readonly Miestnost[], mimo: readonly Miestnost[]): string[] | null {
  const kandidati = [...new Set(skupina.flatMap((m) => m.znacky))].filter((z) => !mimo.some((m) => m.znacky.includes(z)))
  const zostava = new Set(skupina.map((m) => m.kod))
  const out: string[] = []
  while (zostava.size > 0) {
    let najlepsia: string | null = null
    let pokryje = 0
    for (const z of kandidati) {
      const n = skupina.filter((m) => zostava.has(m.kod) && m.znacky.includes(z)).length
      if (n > pokryje) [najlepsia, pokryje] = [z, n]
    }
    if (najlepsia === null) return null
    const znacka = najlepsia
    out.push(znacka)
    for (const m of skupina) if (m.znacky.includes(znacka)) zostava.delete(m.kod)
  }
  return out
}

/**
 * `ibaJednaZnacka` – prijatý návrh AI z príkazu (docs/AGENT.md §10.4): iba „všetky“ alebo jedna značka, ktorá miestnosti
 * presne vymedzí; viac značiek ani doplnok nie („vymaľuj obývačku a spálňu“ by v zákazke s jednou kúpeľňou vyšlo „bez
 * mokrých“ a skript s tou frázou by v inej zákazke vymaľoval aj kuchyňu a chodbu).
 */
export type MoznostiVyberu = {
  ibaJednaZnacka?: boolean
  /**
   * kolo k16 (dlaždica s kartami – podlaha): pred „bez značiek“ aj výber so značkou a vylúčením („izba okrem mokra,
   * kuchyna“ – aj keď Chodba nemá značku) – 01 – 04 ho nepoužívajú (ich skripty sa nemenia)
   */
  okrem?: boolean
}

/**
 * Výber miestností výskytu bez konkrétnych kódov: všetky miestnosti → „všetky“; miestnosti, ktoré presne vymedzujú
 * značky → „so značkou“ (aj viac značiek: kuchyňa + mokré); miestnosti, ktoré ostanú po vynechaní značiek → „bez
 * značiek“ (obytné = bez mokrých a kuchyne); inak null (predvolené miestnosti dlaždice – `skriptZoZakazky` taký
 * výskyt započíta medzi ručné úpravy, ak predvolené miestnosti vyjdú inak).
 */
export function vyberZMiestnosti(kody: readonly string[], miestnosti: readonly Miestnost[], { ibaJednaZnacka = false, okrem = false }: MoznostiVyberu = {}): VyberMiestnosti | null {
  if (kody.length === 0 || miestnosti.length === 0) return null
  const vybrane = new Set(kody)
  if (miestnosti.every((m) => vybrane.has(m.kod))) return { druh: 'vsetky' }
  const zvolene = miestnosti.filter((m) => vybrane.has(m.kod))
  if (zvolene.length === 0) return null
  const ostatne = miestnosti.filter((m) => !vybrane.has(m.kod))
  const so = znackyVymedzenia(zvolene, ostatne)
  if (so !== null && (!ibaJednaZnacka || so.length === 1)) return { druh: 'soZnackou', znacky: so }
  if (ibaJednaZnacka) return null
  if (okrem) {
    const x = vyberSOkrem(zvolene, ostatne)
    if (x) return x
  }
  const bez = znackyVymedzenia(ostatne, zvolene)
  if (bez !== null) return { druh: 'bezZnaciek', znacky: bez }
  return null
}

/**
 * Výber „so značkou … okrem …“ (kolo k16): značky, ktoré pokryjú vybrané miestnosti (aj keď ich majú aj iné), a značky,
 * ktoré vylúčia ostatné miestnosti s nimi a žiadna vybraná ich nemá („izba okrem mokra, kuchyna“). Miestnosť bez
 * značky sa takto vybrať nedá – null.
 */
function vyberSOkrem(zvolene: readonly Miestnost[], ostatne: readonly Miestnost[]): VyberMiestnosti | null {
  const znacky: string[] = []
  const zostava = new Set(zvolene.map((m) => m.kod))
  while (zostava.size > 0) {
    let najlepsia: string | null = null
    let pokryje = 0
    for (const z of new Set(zvolene.flatMap((m) => m.znacky))) {
      const n = zvolene.filter((m) => zostava.has(m.kod) && m.znacky.includes(z)).length
      if (n > pokryje) [najlepsia, pokryje] = [z, n]
    }
    if (najlepsia === null) return null
    const znacka = najlepsia
    znacky.push(znacka)
    for (const m of zvolene) if (m.znacky.includes(znacka)) zostava.delete(m.kod)
  }
  const falosne = ostatne.filter((m) => m.znacky.some((z) => znacky.includes(z)))
  if (falosne.length === 0) return { druh: 'soZnackou', znacky }
  const okrem = znackyVymedzenia(falosne, zvolene)
  return okrem === null ? null : { druh: 'soZnackou', znacky, okrem }
}

/**
 * Vec (kusy po miestnostiach, kolo k14): definícia dlaždice a miestnosti, kde už má kus predošlý výskyt tej istej veci
 * (predvolené miesto ďalšieho výskytu – ako „+ Pridať ďalšie …“). Kolo k15: `mriezka` = vec v kroku s mriežkou
 * (zvyčajné počty, `dlazdica.zvycajne`).
 */
export type VecStartu = { dlazdica: Pick<Dlazdica, 'mnozstvo' | 'navrhMnozstva'> & Partial<Pick<Dlazdica, 'zvycajne'>>; obsadene?: ReadonlySet<string>; mriezka?: boolean }

/**
 * Výskyt zákazky → výskyt štartu skriptu (jediný prevod pre „Uložiť zákazku ako skript“ aj návrh AI s prácami):
 * miestnosti ako výber bez kódov (`vyberZMiestnosti`), parametre bez vlastných volieb zákazky (x-… – parameter
 * ostane predvolený), kusy ako pevné množstvo. Vec (`vec`) – miesto podľa značiek a okien, nie podľa kódov
 * (`miestoVeci`).
 */
export function vyskytStartu(
  dlazdica: string,
  v: Vyskyt,
  miestnosti: readonly Miestnost[],
  moznosti: MoznostiVyberu & { vec?: VecStartu; vlastne?: true; bezParametrov?: ReadonlySet<string> } = {},
): VyskytStartu {
  const parametre: Record<string, HodnotaParametra> = {}
  for (const [p, h] of Object.entries(v.parametre)) {
    // vlastná voľba zákazky (x-…) sa do skriptu nedá preniesť – parameter ostane predvolený
    if (typeof h === 'string' && h.startsWith('x-')) continue
    // text do ponuky (kolo k17 – `ParameterText.udaj`, dekor) patrí iba tejto zákazke
    if (moznosti.bezParametrov?.has(p)) continue
    parametre[p] = h
  }
  if (moznosti.vec && moznosti.vec.dlazdica.mnozstvo.druh === 'kusyVMiestnostiach') {
    const m = miestoVeci(v, moznosti.vec, miestnosti, moznosti)
    return { dlazdica, miestnosti: m.miestnosti, mnozstvo: m.mnozstvo, parametre }
  }
  // vlastné množstvo dlaždice odvodenej z kariet (05 – „prechodové lišty 5, upravené · návrh 4“, kolo k16) = pevné
  const mnozstvo = moznosti.vlastne && v.vlastne !== null ? { druh: 'pevne' as const, hodnota: v.vlastne } : v.kusy !== null ? { druh: 'pevne' as const, hodnota: v.kusy } : null
  return { dlazdica, miestnosti: vyberZMiestnosti(v.miestnosti, miestnosti, moznosti), parametre, mnozstvo }
}

/**
 * Kde sú kusy veci, povedané bez kódov miestností (docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §8) – skript pustený v inej
 * zákazke ich rozmiestni podľa jej značiek a okien:
 * 1. všetky kusy na predvolenom mieste (prvá miestnosť podľa kritérií veci; zákazka bez miestností = „Inde“) →
 *    `miestnosti: null` (+ počet, keď je viac ako 1);
 * 2. presne návrh (po jednom v každej miestnosti s oknom …) → `mnozstvo: navrh`;
 * 3. rovnaký počet v miestnostiach, ktoré presne vymedzia značky (`vyberZMiestnosti`) → výber + počet v každej;
 * 4. inak predvolené miesto s celkovým počtom – samo by to skript nezopakoval; kolo k22 (A1): `poMiestach` = skript
 *    nesie aj miesta kusov (`miestaKusov` – názov a druh miestnosti), v inej zákazke ich dá podľa nich.
 */
function miestoVeci(v: Vyskyt, vec: VecStartu, miestnosti: readonly Miestnost[], moznosti: MoznostiVyberu): Pick<VyskytStartu, 'miestnosti' | 'mnozstvo'> & { poMiestach?: true } {
  const z = vec.dlazdica.mnozstvo as Extract<Dlazdica['mnozstvo'], { druh: 'kusyVMiestnostiach' }>
  const k = kusyVyskytu(v, miestnosti)
  const pocet = (n: string): VyskytStartu['mnozstvo'] => (d(n).eq(1) ? null : { druh: 'pevne', hodnota: n })
  const bezInde = d(k.inde).isZero()
  // 0. vec v mriežke (kolo k15): presne zvyčajné počty – všetky miestnosti, alebo miestnosti vymedzené značkami
  const zvycajne = vec.mriezka === true && vec.dlazdica.zvycajne ? vec.dlazdica : null
  if (zvycajne && bezInde && k.podla.length > 0) {
    const kusy = Object.fromEntries(k.podla)
    if (rovnakeKusy(kusy, rozdelenieZvycajne(zvycajne, miestnosti))) return { miestnosti: null, mnozstvo: { druh: 'zvycajne' } }
    const vyber = vyberZMiestnosti(k.podla.map(([kod]) => kod), miestnosti, moznosti)
    if (vyber && rovnakeKusy(kusy, rozdelenieZvycajne(zvycajne, miestnosti, vyberMiestnosti(vyber, miestnosti)))) return { miestnosti: vyber, mnozstvo: { druh: 'zvycajne' } }
  }
  const miesto = miestoKusu(z.predvolene, miestnosti, vec.obsadene)
  const naMieste = miesto === null ? k.podla.length === 0 : bezInde && k.podla.length === 1 && k.podla[0]?.[0] === miesto
  if (naMieste && d(k.spolu).gt(0)) return { miestnosti: null, mnozstvo: pocet(k.spolu) }
  if (vec.dlazdica.navrhMnozstva && bezInde && k.podla.length > 0) {
    const navrh = Object.entries(rozdelenieNavrhu(vec.dlazdica.navrhMnozstva, miestnosti))
    if (navrh.length === k.podla.length && navrh.every(([kod, n], i) => k.podla[i]?.[0] === kod && d(k.podla[i]?.[1] ?? '0').eq(n))) return { miestnosti: null, mnozstvo: { druh: 'navrh' } }
  }
  const prvy = k.podla[0]?.[1]
  if (bezInde && prvy !== undefined && k.podla.every(([, n]) => d(n).eq(prvy))) {
    const vyber = vyberZMiestnosti(k.podla.map(([kod]) => kod), miestnosti, moznosti)
    if (vyber) return { miestnosti: vyber, mnozstvo: pocet(prvy) }
  }
  // vec v mriežke s ručne upravenými počtami: zvyčajné počty (miestnosti podľa značiek) sú bližšie než všetko
  // pod „Inde“ – skript to nezopakuje presne a veta pod prehľadom to povie (`upravyZvycajne`)
  if (zvycajne && Object.keys(rozdelenieZvycajne(zvycajne, miestnosti)).length > 0) return { miestnosti: null, mnozstvo: { druh: 'zvycajne' } }
  return { miestnosti: null, mnozstvo: d(k.spolu).gt(1) ? { druh: 'pevne', hodnota: k.spolu } : null, ...(k.podla.length > 0 ? { poMiestach: true as const } : {}) }
}

/**
 * Výskyt štartu veci s celkovým počtom kusov na predvolenom mieste (bez miestností, pevný počet ≥ 2) – tvar, ktorý
 * skript spred kola k22 nesie aj pri kusoch v rôznych miestnostiach (kolo k22 A1: pri ňom sa rozhoduje podľa návrhu).
 */
export function jeKusNaMieste(definicia: DefiniciaKonfiguratora, vs: Pick<VyskytStartu, 'dlazdica' | 'miestnosti' | 'mnozstvo' | 'podlaPrepojenia'>): boolean {
  return vs.miestnosti === null && vs.podlaPrepojenia !== true && vs.mnozstvo?.druh === 'pevne' && d(vs.mnozstvo.hodnota).gte(2) && najdiDlazdicu(definicia, vs.dlazdica)?.mnozstvo.druh === 'kusyVMiestnostiach'
}

/**
 * Miesta kusov výskytu veci pre skript (kolo k22 A1, R3): iba keď ich nepovie výber ani návrh (`miestoVeci` krok 4) –
 * každá miestnosť s kusmi menom a značkami a kusy „Inde“. Skript ich v inej zákazke dá do miestnosti s rovnakým
 * názvom, inak s rovnakým druhom, inak podľa návrhu dlaždice; čo nemá kam, vynechá a povie to (`lib/agent/spustenie.ts`).
 */
export function miestaKusov(v: Vyskyt, vec: VecStartu, miestnosti: readonly Miestnost[], moznosti: MoznostiVyberu = {}): MiestaKusov | null {
  if (vec.dlazdica.mnozstvo.druh !== 'kusyVMiestnostiach' || !miestoVeci(v, vec, miestnosti, moznosti).poMiestach) return null
  const k = kusyVyskytu(v, miestnosti)
  const podlaKodu = new Map(miestnosti.map((m) => [m.kod, m]))
  return {
    miestnosti: k.podla.flatMap(([kod, n]) => {
      const m = podlaKodu.get(kod)
      return m ? [{ nazov: m.nazov, znacky: [...m.znacky], kusy: n }] : []
    }),
    inde: k.inde,
  }
}

/** Rovnaké kusy po miestnostiach (kód → počet; rovnaké kódy, rovnaké čísla). */
function rovnakeKusy(a: Readonly<Record<string, string>>, b: Readonly<Record<string, string>>): boolean {
  const ka = Object.keys(a)
  return ka.length === Object.keys(b).length && ka.every((kod) => b[kod] !== undefined && d(a[kod] as string).eq(b[kod] as string))
}

/**
 * Výskyty veci → výskyty štartu: každý ďalší výskyt vidí miestnosti s kusmi predošlých (predvolené miesto ďalšieho).
 * `mriezka` (kolo k15) = vec v kroku s mriežkou – zvyčajné počty (`miestoVeci` krok 0); prázdne stĺpce vynechá volajúci
 * (`vyskytyNaSkript`).
 */
function vyskytyVeci(id: string, dl: Dlazdica, vyskyty: readonly Vyskyt[], miestnosti: readonly Miestnost[], moznosti: MoznostiVyberu = {}, mriezka = false, bezParametrov?: ReadonlySet<string>): VyskytStartu[] {
  return vyskytyVeciSMiestami(id, dl, vyskyty, miestnosti, moznosti, mriezka, bezParametrov).starty
}

/** `vyskytyVeci` a ku každému výskytu miesta kusov pre skript (`miestaKusov`, kolo k22 A1; null = netreba). */
function vyskytyVeciSMiestami(
  id: string,
  dl: Dlazdica,
  vyskyty: readonly Vyskyt[],
  miestnosti: readonly Miestnost[],
  moznosti: MoznostiVyberu = {},
  mriezka = false,
  bezParametrov?: ReadonlySet<string>,
): { starty: VyskytStartu[]; miesta: (MiestaKusov | null)[] } {
  const obsadene = new Set<string>()
  const starty: VyskytStartu[] = []
  const miesta: (MiestaKusov | null)[] = []
  for (const [i, v] of vyskyty.entries()) {
    const vec: VecStartu = { dlazdica: dl, ...(i > 0 ? { obsadene: new Set(obsadene) } : {}), ...(mriezka ? { mriezka } : {}) }
    starty.push(vyskytStartu(id, v, miestnosti, { ...moznosti, ...(bezParametrov ? { bezParametrov } : {}), vec }))
    miesta.push(miestaKusov(v, vec, miestnosti, moznosti))
    for (const [kod] of kusyVyskytu(v, miestnosti).podla) obsadene.add(kod)
  }
  return { starty, miesta }
}

/** Výskyty zapnutej dlaždice, ktoré idú do skriptu: pri veci v mriežke bez prázdnych stĺpcov (kolo k15, §4.3). */
function vyskytyNaSkript(definicia: DefiniciaKonfiguratora, id: string, vyskyty: readonly Vyskyt[]): Vyskyt[] {
  return jeVecVMriezke(definicia, id) ? vyskyty.filter((v) => d(sucetKusov(v)).gt(0)) : [...vyskyty]
}

/**
 * Skupina materiálu (02) má úpravu riadkov, ktorú štart skriptu nenesie: prepnutý riadok („dodá klient“, „Ešte sa
 * hodí“), ručný počet alebo „Ako sa to ráta“. Skript skupinu pridá s predvolenými riadkami.
 */
function maUpravySkupiny(v: Vyskyt): boolean {
  return Object.values(v.sucasti).some((s) => s.zapnuta !== undefined || s.mnozstvo !== undefined || Object.keys(s.ako ?? {}).length > 0)
}

/**
 * Čo štart skriptu z výskytu práce nenesie v parametroch: miestnosti (množina), vlastné množstvo, rozmer, súčasti;
 * pri veci aj kusy po miestnostiach (rozmiestnenie, ktoré skript nezopakuje presne).
 */
const otlacokUprav = (v: Vyskyt) =>
  kanonicky({
    miestnosti: [...v.miestnosti].sort(),
    vlastne: v.vlastne,
    kusy: v.kusy,
    rozmer: v.rozmer,
    sucasti: v.sucasti,
    ...(v.rozmiestnenie ? { rozmiestnenie: v.rozmiestnenie } : {}),
    // vypnutý hlavný riadok a vynechané miestnosti (05, kolo k16) – skript ich nenesie; 01 – 04 ich nemajú
    ...(v.hlavnyVypnuty ? { hlavnyVypnuty: true } : {}),
    ...(v.vynechane && v.vynechane.length > 0 ? { vynechane: v.vynechane } : {}),
    // plochy práce iného konfigurátora (09, kolo k17) – skript ich dá podľa prepojenia; 01 – 05 ich nemajú
    ...(v.plochy && v.plochy.length > 0 ? { plochy: [...v.plochy].sort() } : {}),
  })

/** Čísla pravidiel súčastí upravené v zákazke (krat, deliteľ, rezerva – kolo k16). */
const CISLA_SUCASTI = ['krat', 'delitel', 'rezerva'] as const

/** Výskyt bez úprav, ktoré sa dajú pomenovať (vynechané miestnosti, vypnutý riadok, čísla pravidiel súčastí). */
function bezPomenovanych(v: Vyskyt): Vyskyt {
  const sucasti: Record<string, StavSucasti> = {}
  for (const [id, x] of Object.entries(v.sucasti)) {
    const y: StavSucasti = { ...x }
    for (const pole of CISLA_SUCASTI) delete y[pole]
    if (Object.keys(y).length > 0) sucasti[id] = y
  }
  const zvysok: Vyskyt = { ...v, sucasti }
  delete zvysok.hlavnyVypnuty
  delete zvysok.vynechane
  return zvysok
}

/** Pomenované úpravy výskytu („vynechané miestnosti“, „vypnutý riadok“, „upravené čísla“), ktoré skript nenesie. */
function pomenovaneUpravy(v: Vyskyt): string[] {
  return [
    ...(v.vynechane && v.vynechane.length > 0 ? ['vynechané miestnosti'] : []),
    ...(v.hlavnyVypnuty ? ['vypnutý riadok'] : []),
    ...(Object.values(v.sucasti).some((x) => CISLA_SUCASTI.some((pole) => x[pole] !== undefined)) ? ['upravené čísla'] : []),
  ]
}

/**
 * Výskyty štartu z volieb s pevným množstvom pri dlaždici odvodenej z miestností inej dlaždice (05 – prechodové lišty,
 * kolo k16): štart dá pevné množstvo do `kusy`, ktoré odvodený zdroj nepoužíva – tu z neho je vlastné množstvo
 * („upravené · návrh 4“). Iba výskyty, ktoré `pred` nemá; ostatné dlaždice bez zmeny (01 – 04 kusy pri odvodenej
 * dlaždici nemajú – bez zmeny).
 */
export function vlastneZoStartu(definicia: DefiniciaKonfiguratora, pred: Pick<KonfigModulu, 'dlazdice'>, po: KonfigModulu): KonfigModulu {
  let zmena = false
  const dlazdice: KonfigModulu['dlazdice'] = {}
  for (const [id, stav] of Object.entries(po.dlazdice)) {
    const dl = najdiDlazdicu(definicia, id)
    const doteraz = new Set((pred.dlazdice[id]?.vyskyty ?? []).map((v) => v.id))
    if (dl?.mnozstvo.druh !== 'odvodene' || !stav.vyskyty.some((v) => !doteraz.has(v.id) && v.kusy !== null)) {
      dlazdice[id] = stav
      continue
    }
    zmena = true
    dlazdice[id] = { ...stav, vyskyty: stav.vyskyty.map((v) => (!doteraz.has(v.id) && v.kusy !== null ? { ...v, vlastne: v.kusy, kusy: null } : v)) }
  }
  return zmena ? { ...po, dlazdice } : po
}

/**
 * Karty volieb (05 Podlaha, kolo k16 – docs/KONFIGURATOR-PODLAHA.md §8.1) → výskyty štartu bez kódov miestností:
 * 1. všetky karty presne ako výskyty iného konfigurátora v prepojení (podlaha = pokládka v Stavbe – práca, každá voľba
 *    s tými istými miestnosťami, rovnaké ostatné voľby) → jeden výskyt `podlaPrepojenia` (v inej zákazke podľa jej 01);
 * 2. inak každá karta zvlášť: miestnosti presne ako návrh „Naraz:“ (izby, celý byt okrem …) → jeho výber, inak výber
 *    podľa značiek aj s vylúčením (`vyberZMiestnosti` s `okrem`), inak predvolené (ručná úprava);
 * vlastná karta zákazky („Korok“) sa nezaradí – vráti jej názov (`vlastne`).
 */
function vyskytyKariet(
  r: Rozpocet,
  konfig: KonfigModulu,
  dl: Dlazdica,
  vyskyty: readonly Vyskyt[],
  ine: Readonly<Record<string, ZdrojPrac>> | undefined,
  bezParametrov: ReadonlySet<string> = new Set(),
): { starty: VyskytStartu[]; vlastne: string[]; miesta?: (MiestaKusov | null)[] } {
  const par = parameterKariet(dl)
  if (!par) return { starty: vyskyty.map((v) => vyskytStartu(dl.id, v, r.miestnosti, { okrem: true, bezParametrov })), vlastne: [] }
  const vlastneVolby = new Set(vlastneVolbyParametra(konfig, dl.id, par.id).map((o) => o.id))
  const vlastne: string[] = []
  const bezne: Vyskyt[] = []
  for (const v of vyskyty) {
    const volba = volbaKarty(konfig, dl, v)
    if (volba !== null && vlastneVolby.has(volba)) vlastne.push(volbyParametra(konfig, dl.id, par).find((o) => o.id === volba)?.nazov ?? volba)
    else bezne.push(v)
  }
  const rovnakeKody = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x) => b.includes(x))
  // 1. ako pokládka: všetky skupiny prepojenia = všetky karty s tými istými miestnosťami a rovnakými ostatnými voľbami;
  // kolo k17: pri plochách práce tie isté plochy, pri karte veci tie isté kusy po miestnostiach
  const skupiny = vyskytySPrepojenia(dl, ine, r.miestnosti)
  const ostatneVolby = (v: Vyskyt) => kanonicky(Object.fromEntries(Object.entries(v.parametre).filter(([p]) => p !== par.id && !bezParametrov.has(p))))
  const sediSkupina = (g: (typeof skupiny)[number], v: Vyskyt) => {
    if (g.volba !== volbaKarty(konfig, dl, v)) return false
    if (dl.mnozstvo.druh === 'plochyPrace') return rovnakeKody(g.plochy ?? [], v.plochy ?? [])
    if (dl.mnozstvo.druh === 'kusyVMiestnostiach') return g.rozmiestnenie !== undefined && kanonicky(kusyVyskytu(v, r.miestnosti).podla) === kanonicky(Object.entries(g.rozmiestnenie.miestnosti)) && d(kusyVyskytu(v, r.miestnosti).inde).eq(g.rozmiestnenie.inde)
    return rovnakeKody(g.kody, v.miestnosti)
  }
  const zhodne = skupiny.length > 0 && skupiny.length === bezne.length && bezne.every((v) => v.vlastne === null && skupiny.some((g) => sediSkupina(g, v)))
  if (zhodne && new Set(bezne.map(ostatneVolby)).size === 1) {
    const parametre = Object.fromEntries(Object.entries((bezne[0] as Vyskyt).parametre).filter(([p]) => p !== par.id && !bezParametrov.has(p)))
    return { starty: [{ dlazdica: dl.id, miestnosti: null, parametre, mnozstvo: null, podlaPrepojenia: true }], vlastne }
  }
  // karta veci (10, kolo k17): každá karta ako vec – kusy podľa značiek a okien (`miestoVeci`), voľba karty v parametroch
  if (dl.mnozstvo.druh === 'kusyVMiestnostiach') return { ...vyskytyVeciSMiestami(dl.id, dl, bezne, r.miestnosti, { okrem: true }, false, bezParametrov), vlastne }
  // 2. každá karta zvlášť – návrh „Naraz:“, výber podľa značiek s vylúčením
  const navrhy = (dl.navrhyMiestnosti ?? []).flatMap((n) => (n.vyber.druh === 'podlaPrepojenia' ? [] : [{ vyber: n.vyber, kody: vyberMiestnosti(n.vyber, r.miestnosti) }]))
  const starty = bezne.map((v) => {
    const s = vyskytStartu(dl.id, v, r.miestnosti, { okrem: true, bezParametrov })
    const navrh = v.vlastne === null ? navrhy.find((n) => n.kody.length > 0 && rovnakeKody(n.kody, v.miestnosti)) : undefined
    return navrh ? { ...s, miestnosti: navrh.vyber } : s
  })
  return { starty, vlastne }
}

/** Dlaždice, ktoré sa rátajú z dlaždice s kartami (odvodené z jej miestností, podložka z jej m² – kolo k16). */
function zKariet(definicia: DefiniciaKonfiguratora, dl: Dlazdica): Id | null {
  const karty = definicia.kroky.flatMap((k) => [...k.dlazdice, ...(k.detaily?.dlazdice ?? [])]).filter((x) => x.kartyVolieb)
  for (const x of karty) {
    if (dl.mnozstvo.druh === 'odvodene' && dl.mnozstvo.zDlazdice === x.id) return x.id
    if (dl.sucasti.some((s) => s.mnozstvo.druh === 'kusyDlazdic' && (x.znacky ?? []).includes(s.mnozstvo.znacka))) return x.id
  }
  return null
}

/**
 * Voľby dynamického konfigurátora → vložené výskyty (bez vlastných volieb a prác) a počet prác s ručnou úpravou,
 * ktorú skript nenesie (`upravy`): štart sa nanečisto spustí nad prázdnymi voľbami tej istej zákazky a každý výskyt,
 * ktorý vyjde inak (iné miestnosti, vlastné množstvo, rozmer, prepnuté súčasti), sa započíta. Skupina materiálu (02)
 * ide ako výskyt s variantom a rezervou (parametre); započíta sa, keď má prepnuté riadky, ručné počty alebo „Ako sa
 * to ráta“.
 */
function vyskytyZoZakazky(
  r: Rozpocet,
  kod: string,
  k: KontextZoZakazky,
): {
  vyskyty: VyskytStartu[]
  vlastne: number
  upravy: number
  upravyVeci: number
  upravyZvycajne: number
  vlastneKarty: string[]
  upravyPomenovane: string[]
  vlastneVeci: string[]
  texty: string[]
  start: { id: string; nazov: string } | null
  bezZakazky: boolean
  /** kolo k22 (A1): miesta kusov veci ku každému výskytu (null = netreba) */
  miesta: (MiestaKusov | null)[]
} {
  const m = r.moduly.find((x) => x.kod === kod)
  const konfig = m?.konfig
  const definicia = konfig ? k.definicie[konfig.definiciaId] : undefined
  if (!konfig || !definicia) return { vyskyty: [], vlastne: 0, upravy: 0, upravyVeci: 0, upravyZvycajne: 0, vlastneKarty: [], upravyPomenovane: [], vlastneVeci: [], texty: [], start: null, bezZakazky: false, miesta: [] }
  const vsetkyDlazdice = definicia.kroky.flatMap((x) => [...x.dlazdice, ...(x.detaily?.dlazdice ?? [])])
  // vlastné karty (05) idú zvlášť – veta „uložte ju do Správy“ (kolo k16); kolo k17: aj vlastné voľby veci (vlastný
  // výrobok – „Šatník podľa výkresu 06“)
  const kartove = new Set(vsetkyDlazdice.flatMap((dl) => (dl.kartyVolieb ? [`${dl.id}.${dl.kartyVolieb.parameter}`] : [])))
  const veci = new Set(vsetkyDlazdice.flatMap((dl) => (dl.mnozstvo.druh === 'kusyVMiestnostiach' && !dl.kartyVolieb ? [dl.id] : [])))
  const vlastneVeci = Object.entries(konfig.vlastneVolby).flatMap(([kluc, v]) => (veci.has(kluc.split('.')[0] as string) && konfig.dlazdice[kluc.split('.')[0] as string]?.zapnuta ? v.map((o) => o.nazov) : []))
  const vlastne = konfig.vlastneDlazdice.length + Object.entries(konfig.vlastneVolby).reduce((n, [kluc, v]) => n + (kartove.has(kluc) || (veci.has(kluc.split('.')[0] as string) && konfig.dlazdice[kluc.split('.')[0] as string]?.zapnuta) ? 0 : v.length), 0)
  // štart „Podľa zákazky“ (kolo k17, U11): voľby presne ako ten štart nad touto zákazkou → krok so štartom definície
  // (v inej zákazke podľa jej obsahu); inak výskyty ako doteraz a veta, že sa neprispôsobia
  const startZakazky = definicia.rychleStarty.find((x) => x.podlaZakazky === true) ?? null
  if (startZakazky && jePresneStart(r, konfig, definicia, startZakazky, k)) return { vyskyty: [], vlastne: 0, upravy: 0, upravyVeci: 0, upravyZvycajne: 0, vlastneKarty: [], upravyPomenovane: [], vlastneVeci: [], texty: [], start: { id: startZakazky.id, nazov: startZakazky.nazov }, bezZakazky: false, miesta: [] }
  const bezZakazky = startZakazky !== null && vsetkyDlazdice.some((dl) => dl.kZakazke && konfig.dlazdice[dl.id]?.zapnuta === true)
  const texty: string[] = []
  // stav konfigurátorov, ktoré definícia iba číta (prepojenie 05 na 01) – „ako pokládka“ a nanečisto štart skriptu
  const naCitanie = modulyNaCitanie(definicia)
  const ine = naCitanie.length > 0 ? zdrojeGenerovania(r, k.definicie, definicia, naCitanie) : undefined
  let upravy = 0
  let upravyVeci = 0
  let upravyZvycajne = 0
  const vlastneKarty: string[] = []
  const upravyPomenovane: string[] = []
  const vyskyty: VyskytStartu[] = []
  /** kolo k22 (A1): miesta kusov veci ku každému výskytu štartu (null = netreba) a podľa výskytu zákazky */
  const miesta: (MiestaKusov | null)[] = []
  const miestaVyskytu = new Map<string, MiestaKusov>()
  const sMiestami = (zdroj: readonly Vyskyt[], x: { starty: readonly VyskytStartu[]; miesta?: readonly (MiestaKusov | null)[] }) => {
    miesta.push(...x.starty.map((_, i) => x.miesta?.[i] ?? null))
    for (const [i, m] of (x.miesta ?? []).entries()) if (m && zdroj[i]) miestaVyskytu.set((zdroj[i] as Vyskyt).id, m)
  }
  const prace: { id: string; dl: Dlazdica; vyskyty: Vyskyt[]; vec: boolean; zvycajne: boolean; karty: boolean }[] = []
  for (const [id, stav] of Object.entries(konfig.dlazdice)) {
    const dl = najdiDlazdicu(definicia, id)
    if (!stav.zapnuta || !dl) continue
    let naSkript = vyskytyNaSkript(definicia, id, stav.vyskyty)
    if (naSkript.length === 0) continue
    const vec = dl.mnozstvo.druh === 'kusyVMiestnostiach'
    // texty do ponuky (kolo k17 – dekor) sa do skriptu nedostanú; vyplnené sa povedia vo vete
    const bezParametrov = new Set(dl.parametre.flatMap((p) => (p.typ === 'text' && p.udaj ? [p.id] : [])))
    for (const p of dl.parametre) {
      if (bezParametrov.has(p.id) && naSkript.some((v) => typeof v.parametre[p.id] === 'string' && (v.parametre[p.id] as string).trim() !== '') && !texty.includes(p.nazov)) texty.push(p.nazov)
    }
    if (dl.kartyVolieb) {
      const x = vyskytyKariet(r, konfig, dl, naSkript, ine, bezParametrov)
      vyskyty.push(...x.starty)
      vlastneKarty.push(...x.vlastne)
      const par = parameterKariet(dl)
      const vlastneVolby = new Set(par ? vlastneVolbyParametra(konfig, dl.id, par.id).map((o) => o.id) : [])
      naSkript = naSkript.filter((v) => !vlastneVolby.has(volbaKarty(konfig, dl, v) ?? ''))
      sMiestami(naSkript, x)
    } else if (vec) {
      const x = vyskytyVeciSMiestami(id, dl, naSkript, r.miestnosti, {}, jeVecVMriezke(definicia, id), bezParametrov.size > 0 ? bezParametrov : undefined)
      vyskyty.push(...x.starty)
      sMiestami(naSkript, x)
    } else {
      // dlaždica, ktorá sa ráta z kariet (podložka, lišty – 05): iba keď štart pridal podlahu, vlastný počet = pevné
      const karta = zKariet(definicia, dl)
      for (const v of naSkript) {
        vyskyty.push({ ...vyskytStartu(id, v, r.miestnosti, { ...(karta && dl.mnozstvo.druh === 'odvodene' ? { vlastne: true as const } : {}), ...(bezParametrov.size > 0 ? { bezParametrov } : {}) }), ...(karta ? { ak: { dlazdica: karta } } : {}) })
        miesta.push(null)
      }
    }
    if (dl.mnozstvo.druh === 'zPrace') upravy += naSkript.filter(maUpravySkupiny).length
    else prace.push({ id, dl, vyskyty: naSkript, vec, zvycajne: vec && dl.zvycajne !== undefined && jeVecVMriezke(definicia, id), karty: dl.kartyVolieb !== undefined })
  }
  if (prace.length > 0) {
    let n = 0
    const sKartami = prace.some((p) => p.karty)
    const prazdne: KonfigModulu = { definiciaId: konfig.definiciaId, dlazdice: {}, vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny: {} }
    const starty = vyskyty.filter((x) => prace.some((p) => p.id === x.dlazdica))
    const sim = vlastneZoStartu(definicia, prazdne, konfigZRychlehoStartu(definicia, { id: 'skript', nazov: '', ikona: 'skript', vyskyty: starty }, prazdne, r.miestnosti, r.vypocetMiestnosti, () => `s${++n}`, undefined, ine))
    for (const p of prace) {
      const zoSkriptu = sim.dlazdice[p.id]?.vyskyty ?? []
      // karty (05) sa párujú podľa voľby karty, ostatné výskyty podľa poradia
      const par = (v: Vyskyt, i: number) => (p.karty ? zoSkriptu.find((x) => volbaKarty(sim, p.dl, x) === volbaKarty(konfig, p.dl, v)) : zoSkriptu[i])
      let n = 0
      for (const [i, v] of p.vyskyty.entries()) {
        const s0 = par(v, i)
        // kolo k22 (A1): kusy s miestami (`miestaKusov`) skript rozmiestni podľa nich – v tej istej zákazke presne
        const s = s0 && miestaVyskytu.has(v.id) ? { ...s0, ...(v.rozmiestnenie ? { rozmiestnenie: v.rozmiestnenie } : {}) } : s0
        if (s && otlacokUprav(v) === otlacokUprav({ ...s, parametre: v.parametre })) continue
        n++
        // pomenované úpravy (vynechané miestnosti, vypnutý riadok, čísla pravidiel) – iba definícia s kartami (05);
        // 01 – 04 ich vety nemenia
        const mena = sKartami ? pomenovaneUpravy(v) : []
        if (!p.vec && s && mena.length > 0 && otlacokUprav(bezPomenovanych(v)) === otlacokUprav(bezPomenovanych(s))) upravyPomenovane.push(`${p.dl.nazov} – ${mena.join(' a ')}`)
      }
      upravy += n
      if (p.zvycajne) upravyZvycajne += n
      else if (p.vec) upravyVeci += n
    }
  }
  return { vyskyty, vlastne, upravy, upravyVeci, upravyZvycajne, vlastneKarty, upravyPomenovane, vlastneVeci, texty, start: null, bezZakazky, miesta }
}

/**
 * Voľby modulu sú presne štart `start` (kolo k17 – „Podľa zákazky“) nad touto zákazkou: tie isté zapnuté dlaždice,
 * tie isté výskyty (bez id), bez vlastných volieb, prác a prepisov cien. Štart sa spustí nanečisto nad prázdnymi
 * voľbami s obsahom tejto zákazky.
 */
function jePresneStart(r: Rozpocet, konfig: KonfigModulu, definicia: DefiniciaKonfiguratora, start: RychlyStart, k: KontextZoZakazky): boolean {
  if (konfig.vlastneDlazdice.length > 0 || Object.keys(konfig.vlastneVolby).length > 0 || Object.keys(konfig.prepisyCien).length > 0) return false
  const prazdne: KonfigModulu = { definiciaId: konfig.definiciaId, dlazdice: {}, vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny: {} }
  const naCitanie = modulyNaCitanie(definicia)
  const ine = naCitanie.length > 0 ? zdrojeGenerovania(r, k.definicie, definicia, naCitanie) : undefined
  let n = 0
  const sim = pridajZoStartu(definicia, start, prazdne, r.miestnosti, r.vypocetMiestnosti, () => `s${++n}`, undefined, ine, obsahDefinicie(r, definicia)).konfig
  const zapnute = (c: KonfigModulu) =>
    Object.entries(c.dlazdice)
      .filter(([, x]) => x.zapnuta && x.vyskyty.length > 0)
      .map(([id, x]) => [id, x.vyskyty.map(otlacokVyskytu).sort()] as const)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  const a = zapnute(konfig)
  return a.length > 0 && kanonicky(a) === kanonicky(zapnute(sim))
}

/** Ručné položky konfigurátora (bez generovaných riadkov) → položky kroku s pravidlom množstva. */
function polozkyZoZakazky(polozky: readonly Polozka[], cennik: ReadonlyMap<string, { nazov: string }>): { polozky: PolozkaKroku[]; mimoCennika: number; opakovane: number } {
  const rucne = polozky.filter((p) => p.konfigKluc === null)
  const v = zostavaZVyberu(rucne, cennik)
  return {
    polozky: v.polozky.slice(0, NAJVIAC_POLOZIEK_KROKU).map((x) => ({ katalogPolozkaId: x.katalogPolozkaId, nazov: cennik.get(x.katalogPolozkaId)?.nazov ?? '', pravidlo: x.pravidlo })),
    mimoCennika: v.mimoCennika,
    opakovane: v.opakovane + Math.max(0, v.polozky.length - NAJVIAC_POLOZIEK_KROKU),
  }
}

/**
 * Zákazka → kroky skriptu: zapnuté konfigurátory; v každom voľby dynamického konfigurátora ako vložené výskyty,
 * položky z cenníka (naviazané na výmeru → výmera × 1, inak pevné, bez množstva → podľa cenníka), prirážka a texty,
 * ktoré sa líšia od predvolených. Generované riadky, ručné položky mimo cenníka a vlastné voľby sa nedostanú –
 * vráti ich počty (`nezahrnute`).
 */
export function skriptZoZakazky(r: Rozpocet, k: KontextZoZakazky): NavrhSkriptuZoZakazky {
  const zapnute = [...r.moduly].filter((m) => m.zapnuty).sort((a, b) => a.poradie - b.poradie)
  const kroky: KrokSkriptu[] = []
  const nezahrnute: Nezahrnute[] = []
  if (zapnute.length > 0) kroky.push({ druh: 'konfiguratory', kody: zapnute.map((m) => m.kod) })
  for (const m of zapnute) {
    const n: Nezahrnute = { modul: m.kod, mimoCennika: 0, opakovane: 0, vlastne: 0, upravy: 0 }
    const { vyskyty, vlastne, upravy, upravyVeci, upravyZvycajne, vlastneKarty, upravyPomenovane, vlastneVeci, texty: textyPonuky, start, bezZakazky, miesta } = vyskytyZoZakazky(r, m.kod, k)
    n.vlastne = vlastne
    n.upravy = upravy
    if (upravyVeci > 0) n.upravyVeci = upravyVeci
    if (upravyZvycajne > 0) n.upravyZvycajne = upravyZvycajne
    if (vlastneKarty.length > 0) n.vlastneKarty = vlastneKarty
    if (upravyPomenovane.length > 0) n.upravyPomenovane = upravyPomenovane
    if (vlastneVeci.length > 0) n.vlastneVeci = vlastneVeci
    if (textyPonuky.length > 0) n.texty = textyPonuky
    if (bezZakazky && vyskyty.length > 0) n.bezZakazky = true
    // štart „Podľa zákazky“ (kolo k17): v inej zákazke sa prispôsobí jej obsahu
    if (start !== null) kroky.push({ druh: 'rychlyStart', modul: m.kod, nazov: start.nazov, start: { druh: 'definicia', id: start.id } })
    // kolo k22 (A1): skript nesie miesta kusov vecí, ktoré nepovie výber ani návrh; pole ide aj vtedy, keď má štart vec
    // s kusmi na predvolenom mieste (`pevne`, bez miestností) – skript uložený od k22 ju tak v inej zákazke nechá
    // (skript spred k22 pole nemá a také kusy dá podľa návrhu dlaždice – `lib/agent/spustenie.ts`)
    const def = m.konfig ? k.definicie[m.konfig.definiciaId] : undefined
    const prve = vyskyty.slice(0, 100)
    const miestaKroku = miesta.slice(0, 100)
    const nesieMiesta = def !== undefined && prve.some((x, i) => miestaKroku[i] !== null || jeKusNaMieste(def, x))
    if (vyskyty.length > 0) kroky.push({ druh: 'rychlyStart', modul: m.kod, nazov: m.nazov, start: { druh: 'vyskyty', vyskyty: prve, ...(nesieMiesta ? { miesta: miestaKroku } : {}) } })
    const sMiestami = miestaKroku.filter((x) => x !== null).length
    if (sMiestami > 0) n.miestaVeci = sMiestami
    const p = polozkyZoZakazky(m.polozky, k.cenniky[m.kod] ?? new Map())
    n.mimoCennika = p.mimoCennika
    n.opakovane = p.opakovane
    if (p.polozky.length > 0) kroky.push({ druh: 'polozky', modul: m.kod, polozky: p.polozky })
    const pred = k.predvolene[m.kod]
    if (pred && !d(pred.prirazka).eq(m.prirazka)) kroky.push({ druh: 'prirazka', modul: m.kod, prirazka: m.prirazka })
    const texty: Extract<KrokSkriptu, { druh: 'texty' }> = { druh: 'texty', modul: m.kod }
    if (pred && m.poznamky.length > 0 && !rovnakyJson(m.poznamky, pred.poznamky)) texty.poznamky = [...m.poznamky]
    if (pred && !rovnakyJson(m.termin, pred.termin)) texty.termin = { ...m.termin }
    if (pred && m.platby.length > 0 && !rovnakyJson(m.platby, pred.platby)) texty.platby = m.platby.map((x) => ({ ...x }))
    if (texty.poznamky || texty.termin || texty.platby) kroky.push(texty)
    if (n.mimoCennika > 0 || n.opakovane > 0 || n.vlastne > 0 || n.upravy > 0 || (n.vlastneKarty?.length ?? 0) > 0 || (n.vlastneVeci?.length ?? 0) > 0 || (n.texty?.length ?? 0) > 0 || n.bezZakazky || (n.miestaVeci ?? 0) > 0) nezahrnute.push(n)
  }
  return { kroky, nezahrnute }
}

/** Pravidlo množstva novej položky z návrhu (väzba → výmera × 1, množstvo → pevné, inak podľa cenníka). */
function pravidloPolozky(p: { mnozstvo: Cislo | null; vazba: string | null }): PravidloMnozstva {
  if (p.vazba !== null) return { druh: 'vymera', kod: p.vazba, koeficient: '1' }
  if (p.mnozstvo !== null && d(p.mnozstvo).gt(0)) return { druh: 'pevne', mnozstvo: p.mnozstvo }
  return { druh: 'cennik' }
}

/** Stav pred návrhom a definície – na prevod prác dynamického konfigurátora (kolo k11). */
export type KontextKrokov = { rozpocet: Rozpocet; definicie: Readonly<Record<Uuid, DefiniciaKonfiguratora>> }

const kanonicky = (x: unknown): string => {
  if (Array.isArray(x)) return `[${x.map(kanonicky).join(',')}]`
  if (x && typeof x === 'object') return `{${Object.keys(x).sort().map((k) => `${JSON.stringify(k)}:${kanonicky((x as Record<string, unknown>)[k])}`).join(',')}}`
  return JSON.stringify(x)
}

/** Výskyt bez id (porovnanie: miestnosti ako množina, parametre bez ohľadu na poradie kľúčov). */
const otlacokVyskytu = (v: Vyskyt) => kanonicky({ ...v, id: null, miestnosti: [...v.miestnosti].sort() })

/**
 * Voľby dynamického konfigurátora z návrhu (`konfig.nastav`) → krok `rychlyStart` s vloženými výskytmi – iba keď
 * návrh **pridal celé nové dlaždice** a prevod je bez straty: rovnaký prevod ako „Uložiť zákazku ako skript“
 * (`vyskytStartu`) spustený nad stavom pred návrhom (`konfigZRychlehoStartu`, ako skript) vyrobí presne tie isté
 * výskyty (miestnosti, voľby, kusy, rozmer, súčasti). Inak null: zmena existujúcej dlaždice (aj ďalší výskyt –
 * skript zapnutú dlaždicu preskočí), vlastné voľby a práce, prepis ceny, konkrétne miestnosti, ktoré iná zákazka mať
 * nebude (výber bez kódov by vyšiel inak), vlastné množstvo, rozmer či súčasti, ktoré štart skriptu nenesie.
 */
function krokPrac(op: Extract<Operacia, { typ: 'konfig.nastav' }>, k: KontextKrokov): KrokSkriptu | null {
  const novy = op.konfig
  const m = k.rozpocet.moduly.find((x) => x.kod === op.modul)
  const definicia = novy ? k.definicie[novy.definiciaId] : undefined
  if (!novy || !m || !definicia) return null
  const stary: KonfigModulu = m.konfig ?? { definiciaId: novy.definiciaId, dlazdice: {}, vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny: {} }
  if (stary.definiciaId !== novy.definiciaId) return null
  if (kanonicky([stary.vlastneVolby, stary.vlastneDlazdice, stary.prepisyCien]) !== kanonicky([novy.vlastneVolby, novy.vlastneDlazdice, novy.prepisyCien])) return null
  const nove: string[] = []
  for (const [id, s] of Object.entries(novy.dlazdice)) {
    const predtym = stary.dlazdice[id]
    if (predtym && predtym.vyskyty.length > 0) {
      if (kanonicky(predtym) !== kanonicky(s)) return null
      continue
    }
    if (s.zapnuta && s.vyskyty.length > 0) nove.push(id)
    else if (s.vyskyty.length > 0) return null
  }
  // dlaždica, ktorú návrh odobral (bola, už nie je)
  if (Object.entries(stary.dlazdice).some(([id, s]) => s.vyskyty.length > 0 && !novy.dlazdice[id])) return null
  if (nove.length === 0) return null
  const starty = nove.flatMap((id) => {
    const vyskyty = novy.dlazdice[id]?.vyskyty ?? []
    const dl = najdiDlazdicu(definicia, id)
    if (dl?.mnozstvo.druh === 'kusyVMiestnostiach') return vyskytyVeci(id, dl, vyskyty, k.rozpocet.miestnosti, { ibaJednaZnacka: true }, jeVecVMriezke(definicia, id))
    return vyskyty.map((v) => vyskytStartu(id, v, k.rozpocet.miestnosti, { ibaJednaZnacka: true }))
  })
  if (starty.length > 100) return null
  // bez straty: štart skriptu nad stavom pred návrhom vyrobí tie isté výskyty
  let n = 0
  const sim = konfigZRychlehoStartu(definicia, { id: 'skript', nazov: '', ikona: 'skript', vyskyty: starty }, stary, k.rozpocet.miestnosti, k.rozpocet.vypocetMiestnosti, () => `s${++n}`)
  for (const id of nove) {
    const a = (sim.dlazdice[id]?.vyskyty ?? []).map(otlacokVyskytu)
    const b = (novy.dlazdice[id]?.vyskyty ?? []).map(otlacokVyskytu)
    if (a.length !== b.length || a.some((x, i) => x !== b[i])) return null
  }
  // kolo k22 (A1): kusy na predvolenom mieste sú tu presne tie z návrhu – skript ich v inej zákazke nechá na predvolenom
  // mieste (pole miest bez miest = skript od k22, nie náhradný návrh dlaždice)
  const miesta = starty.some((x) => jeKusNaMieste(definicia, x)) ? { miesta: starty.map(() => null) } : {}
  return { druh: 'rychlyStart', modul: op.modul, nazov: m.nazov, start: { druh: 'vyskyty', vyskyty: starty, ...miesta } }
}

/**
 * Prijatý návrh AI → kroky skriptu, ak sa dá celý vyjadriť krokmi: zapnutie konfigurátorov, položky z cenníka
 * (`katalogPolozkaId`), prirážka a texty konfigurátora; nové sekcie sa vynechajú (vzniknú s položkami). S `k` (stav
 * pred návrhom) aj práce dynamického konfigurátora ako `rychlyStart` s vloženými výskytmi (`krokPrac` – iba bez
 * straty); generované riadky ich voľieb sa vynechajú (skript ich vyrobí sám). Inak null – napr. zmena ceny, výmery,
 * miestnosti alebo položka mimo cenníka.
 */
export function krokyZOperacii(operacie: readonly Operacia[], k?: KontextKrokov): KrokSkriptu[] | null {
  const zapnut: string[] = []
  const polozky = new Map<string, PolozkaKroku[]>()
  const prace: KrokSkriptu[] = []
  const ostatne: KrokSkriptu[] = []
  // moduly s voľbami (návrh ich mení, alebo ich zákazka má a návrh mení voľby či zapnutie) – ich generované riadky sú
  // dôsledok volieb, nie samostatné kroky; aj riadky závislého modulu (materiál 02), ktoré prepočítala zmena 01 –
  // skript ich vyrobí sám (krok `rychlyStart` 01 aj zapnutie)
  const zmenaVolieb = operacie.some((o) => o.typ === 'konfig.nastav' || (o.typ === 'modul.uprav' && o.zmeny.zapnuty !== undefined))
  const sVolbami = new Set([
    ...operacie.flatMap((o) => (o.typ === 'konfig.nastav' ? [o.modul] : [])),
    ...(zmenaVolieb ? (k?.rozpocet.moduly.filter((m) => m.konfig !== null).map((m) => m.kod) ?? []) : []),
  ])
  const generovany = (modul: string, id: string) => k?.rozpocet.moduly.find((m) => m.kod === modul)?.polozky.some((p) => p.id === id && p.konfigKluc !== null) === true
  for (const op of operacie) {
    if (op.typ === 'sekcia.pridaj') continue
    if (op.typ === 'konfig.nastav') {
      const krok = k ? krokPrac(op, k) : null
      if (!krok) return null
      prace.push(krok)
      continue
    }
    if ((op.typ === 'polozka.uprav' || op.typ === 'polozka.odstran') && sVolbami.has(op.modul) && generovany(op.modul, op.id)) continue
    if (op.typ === 'polozka.pridaj') {
      if (op.polozka.konfigKluc !== null && sVolbami.has(op.modul)) continue
      if (op.polozka.katalogPolozkaId === null || op.polozka.konfigKluc !== null) return null
      const zoznam = polozky.get(op.modul) ?? []
      if (!zoznam.some((x) => x.katalogPolozkaId === op.polozka.katalogPolozkaId)) {
        zoznam.push({ katalogPolozkaId: op.polozka.katalogPolozkaId as string, nazov: op.polozka.predmet.slice(0, 500), pravidlo: pravidloPolozky(op.polozka) })
      }
      polozky.set(op.modul, zoznam)
      continue
    }
    if (op.typ === 'modul.uprav') {
      const { zapnuty, prirazka, poznamky, termin, platby } = op.zmeny
      if (zapnuty === false) return null
      if (zapnuty === true && !zapnut.includes(op.modul)) zapnut.push(op.modul)
      if (prirazka !== undefined) ostatne.push({ druh: 'prirazka', modul: op.modul, prirazka })
      if (poznamky !== undefined || termin !== undefined || platby !== undefined) {
        ostatne.push({ druh: 'texty', modul: op.modul, ...(poznamky ? { poznamky } : {}), ...(termin ? { termin } : {}), ...(platby ? { platby } : {}) })
      }
      continue
    }
    return null
  }
  const kroky: KrokSkriptu[] = []
  if (zapnut.length > 0) kroky.push({ druh: 'konfiguratory', kody: zapnut })
  kroky.push(...prace)
  for (const [modul, p] of polozky) kroky.push({ druh: 'polozky', modul, polozky: p.slice(0, NAJVIAC_POLOZIEK_KROKU) })
  kroky.push(...ostatne)
  return kroky.length > 0 ? kroky : null
}
