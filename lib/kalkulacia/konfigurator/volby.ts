/**
 * Čisté pomocníky na tvorbu volieb (nič nepočítajú s peniazmi): nový výskyt dlaždice s predvolenými hodnotami,
 * výber miestností podľa značiek, návrh množstva („podľa okien: 4“) a voľby z rýchleho štartu (§3.4 `RychlyStart`).
 * Používa ich rozhranie (lib/konfigurator/dynamicky/akcie.ts), odhad aj testy.
 *
 * Veci (zdroj `kusyVMiestnostiach`, docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §4.2): nový výskyt dá prvý kus do miestnosti
 * podľa kritérií (ďalší výskyt do miestnosti, kde kus dlaždice ešte nie je), výskyt štartu = predvolené miesto, návrh
 * alebo n kusov v každej vybranej miestnosti; `pridajZoStartu` = rýchly štart, ktorý iba pridáva.
 *
 * Konfigurátor 04 (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §2.3, §4.2): výskyt štartu podľa zvyčajných počtov
 * (`mnozstvo: zvycajne`), podmienený výskyt štartu (`VyskytStartu.ak` – vyhodnotí sa po ostatných výskytoch štartu),
 * odporúčanie s viacerými dlaždicami (`startZOdporucania` – `Odporucanie.aj`) a vec v mriežke bez kusu, ktorá sa
 * neráta ako pridaná (štart ju nahradí).
 */
import { cislo, d, D } from '../desatinne'
import type { Miestnost, VypocetMiestnosti } from '../typy'
import { jePridana, platiStav } from './generuj'
import { miestoKusu, obsadeneKusmi, rozdelenieNavrhu, rozdelenieZvycajne } from './kusy'
import { najcastejsiaVyska } from './miestnosti'
import { predvolenaHodnota } from './podmienky'
import type { PraceZdrojov } from './praca'
import { odporucanyVariant, pracaExistuje, praceZdrojov, praceZPrace, vyhovujucePrace } from './praca'
import type {
  DefiniciaKonfiguratora,
  Dlazdica,
  HodnotaParametra,
  Id,
  KonfigModulu,
  NavrhMnozstva,
  Odporucanie,
  Rozmiestnenie,
  RychlyStart,
  StavDlazdice,
  VyberMiestnosti,
  Vyskyt,
  VyskytPrace,
  VyskytStartu,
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

/** Návrh množstva (kusy): súčet okien, dverí, počet miestností s oknom alebo so značkou (bez značky všetky). */
export function navrhMnozstva(navrh: NavrhMnozstva, miestnosti: readonly Miestnost[]): number {
  if (navrh.velicina === 'okna') return miestnosti.reduce((s, m) => s + m.okna, 0)
  if (navrh.velicina === 'dvere') return miestnosti.reduce((s, m) => s + m.dvere, 0)
  if (navrh.velicina === 'miestnostiSOknom') return miestnosti.filter((m) => m.okna > 0).length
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
  const v: Vyskyt = {
    id: moznosti.id,
    parametre,
    miestnosti: kody,
    vlastne: null,
    kusy: null,
    rozmer: zdroj.druh === 'rozmer' ? { dlzka: cislo(d(zdroj.dlzka)), vyska: najcastejsiaVyska(miestnosti, vypocet) } : null,
    sucasti: {},
  }
  // vec: jeden kus do miestnosti podľa kritérií – ďalší výskyt do miestnosti, kde kus dlaždice ešte nie je; inak „Inde“
  if (zdroj.druh === 'kusyVMiestnostiach') v.rozmiestnenie = jedenKus(miestoKusu(zdroj.predvolene, miestnosti, moznosti.prvy ? undefined : obsadeneKusmi(konfig, dlazdica.id)))
  return v
}

/** Rozmiestnenie s jedným kusom v miestnosti (null = „Inde“). */
export function jedenKus(kod: string | null): Rozmiestnenie {
  return kod === null ? { miestnosti: {}, inde: '1' } : { miestnosti: { [kod]: '1' }, inde: '0' }
}

/**
 * Rozmiestnenie výskytu štartu pri veci (§4.2): `miestnosti: null` + bez množstva = predvolené miesto (`predvolene` –
 * rozmiestnenie nového výskytu), `mnozstvo: navrh` = rozdelenie návrhu (bez neho alebo prázdne → null, výskyt sa
 * nevloží), `miestnosti: výber` = n kusov (`pevne`, predvolene 1) v každej vybranej miestnosti (prázdny výber → null),
 * `miestnosti: null` + `pevne n` = n kusov v predvolenom mieste. Výber s návrhom = návrh iba vo vybraných miestnostiach.
 * `mnozstvo: zvycajne` = zvyčajný počet veci v každej miestnosti výberu (`miestnosti: null` = všetky miestnosti
 * zákazky), miestnosti s 0 sa vynechajú; nič = null (výskyt sa nevloží).
 */
export function rozmiestnenieStartu(
  dl: Pick<Dlazdica, 'navrhMnozstva'> & Partial<Pick<Dlazdica, 'zvycajne'>>,
  vs: Pick<VyskytStartu, 'miestnosti' | 'mnozstvo'>,
  miestnosti: readonly Miestnost[],
  predvolene: Rozmiestnenie,
): Rozmiestnenie | null {
  const vybrane = vs.miestnosti === null ? null : new Set(vyberMiestnosti(vs.miestnosti, miestnosti))
  if (vs.mnozstvo?.druh === 'zvycajne') {
    const r = rozdelenieZvycajne(dl, miestnosti, vybrane === null ? undefined : [...vybrane])
    return Object.keys(r).length === 0 ? null : { miestnosti: r, inde: '0' }
  }
  if (vs.mnozstvo?.druh === 'navrh') {
    if (dl.navrhMnozstva === null) return null
    const rozdelenie = Object.entries(rozdelenieNavrhu(dl.navrhMnozstva, miestnosti)).filter(([kod]) => vybrane === null || vybrane.has(kod))
    return rozdelenie.length === 0 ? null : { miestnosti: Object.fromEntries(rozdelenie), inde: '0' }
  }
  const n = vs.mnozstvo?.druh === 'pevne' ? cislo(D.max(d(vs.mnozstvo.hodnota).toDecimalPlaces(0, D.ROUND_HALF_UP), 1)) : '1'
  if (vybrane !== null) return vybrane.size === 0 ? null : { miestnosti: Object.fromEntries([...vybrane].map((kod) => [kod, n])), inde: '0' }
  const [kod] = Object.keys(predvolene.miestnosti)
  return kod === undefined ? { miestnosti: {}, inde: n } : { miestnosti: { [kod]: n }, inde: '0' }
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
  // výskyty s podmienkou (`ak`) až po ostatných – podmienka sa vyhodnotí nad voľbami zákazky spolu s výskytmi štartu
  const poradie = [...start.vyskyty.filter((vs) => vs.ak === undefined), ...start.vyskyty.filter((vs) => vs.ak !== undefined)]
  for (const vs of poradie) {
    const dl = najdiDlazdicu(definicia, vs.dlazdica)
    // skrytá dlaždica sa v novej voľbe neponúka (Správa ju skryla) – ani rýchlym štartom
    if (!dl || dl.skryta) continue
    if (vs.ak !== undefined && !platiStav(definicia, { ...novy, dlazdice: { ...konfig.dlazdice, ...novy.dlazdice } }, vs.ak)) continue
    const stav = novy.dlazdice[dl.id] ?? { zapnuta: true, vyskyty: [] }
    const praceSkupiny = prace !== null && dl.mnozstvo.druh === 'zPrace' ? praceZPrace(dl.mnozstvo, prace) : undefined
    // skupina bez práce sa nepridá; skupina má jeden výskyt
    if (praceSkupiny !== undefined && (praceSkupiny.length === 0 || stav.vyskyty.length > 0)) continue
    const vyskyt = novyVyskyt(definicia, dl, novy, miestnosti, vypocet, { id: noveId(), prvy: stav.vyskyty.length === 0, ...(praceSkupiny ? { prace: praceSkupiny } : {}) })
    if (vyskyt.rozmiestnenie) {
      // vec: predvolené miesto, návrh alebo kusy vo vybraných miestnostiach (miestnosti a kusy výskytu ostávajú prázdne)
      const r = rozmiestnenieStartu(dl, vs, miestnosti, vyskyt.rozmiestnenie)
      if (r === null) continue
      vyskyt.rozmiestnenie = r
    } else if (vs.miestnosti) {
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
    // množstvo veci je v rozmiestnení (kusy ostávajú null)
    if (!vyskyt.rozmiestnenie && vs.mnozstvo?.druh === 'pevne') vyskyt.kusy = cislo(d(vs.mnozstvo.hodnota))
    else if (!vyskyt.rozmiestnenie && vs.mnozstvo?.druh === 'navrh' && dl.navrhMnozstva) vyskyt.kusy = String(navrhMnozstva(dl.navrhMnozstva, miestnosti))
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

/** Akú miestnosť vec potrebuje, keď ju štart nemal kam dať: podľa návrhu s oknom / s dverami, inak vhodnú. */
export type MiestoVeci = 'sOknom' | 'sDverami' | 'vhodna'

/** Miesto veci slovami (4. pád): „zákazka nemá miestnosť s oknom“, „najprv pridajte miestnosť s oknom“. */
export const TEXT_MIESTA_VECI: Readonly<Record<MiestoVeci, string>> = { sOknom: 'miestnosť s oknom', sDverami: 'miestnosť s dverami', vhodna: 'vhodnú miestnosť' }

/**
 * Prečo rýchly štart dlaždicu nepridal: je už zapnutá s výskytom, jej práca (materiál) v zákazke nie je, alebo vec
 * nemá v zákazke miestnosť (návrh „do každej miestnosti s oknom“ bez takej miestnosti, vybrané miestnosti, ktoré
 * zákazka nemá).
 */
export type PreskocenieStartu = { dlazdica: Dlazdica; dovod: 'zapnuta' | 'bezPrace' } | { dlazdica: Dlazdica; dovod: 'bezMiesta'; miesto: MiestoVeci }

/** Miesto, ktoré výskyt štartu veci potrebuje (návrh podľa okien / dverí, inak vhodná miestnosť). */
function miestoVyskytuVeci(dl: Dlazdica, vs: VyskytStartu): MiestoVeci {
  // zvyčajné počty: zákazka nemá miestnosť, kde by vec zvyčajne bola – „vhodnú miestnosť“
  const v = vs.mnozstvo?.druh === 'navrh' ? dl.navrhMnozstva?.velicina : undefined
  return v === 'okna' || v === 'miestnostiSOknom' ? 'sOknom' : v === 'dvere' ? 'sDverami' : 'vhodna'
}

export type VysledokPridaniaZoStartu = {
  /** voľby po štarte (bez pridania tie isté voľby) */
  konfig: KonfigModulu
  /** dlaždice, ktoré štart pridal (v poradí výskytov štartu), s počtom výskytov */
  pridane: { dlazdica: Id; vyskyty: number }[]
  /** dlaždice štartu, ktoré sa nepridali, v poradí (môžu sa opakovať) */
  preskocene: PreskocenieStartu[]
}

/**
 * Výskyt odporúčania ako rýchly štart (`pridajZoStartu` – rozhranie aj odhad): výskyt odporúčania (bez neho
 * predvolený výskyt dlaždice) a výskyty „pridá aj“ (`Odporucanie.aj` – „Pridať oboje“), jedna dávka.
 */
export function startZOdporucania(o: Pick<Odporucanie, 'dlazdica' | 'vyskyt' | 'aj'>): RychlyStart {
  const hlavny: VyskytStartu = o.vyskyt ?? { dlazdica: o.dlazdica, miestnosti: null, parametre: {}, mnozstvo: null }
  return { id: `odporucanie-${o.dlazdica}`, nazov: '', ikona: '', vyskyty: [hlavny, ...(o.aj ?? [])] }
}

/**
 * Rýchly štart, ktorý **iba pridáva** (R6, docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §4.2): nové dlaždice z výskytov štartu,
 * zapnuté dlaždice zákazky ostávajú, ako sú (štart ich preskočí – `preskocene` s dôvodom), skupina materiálu, ktorej
 * práca v zákazke nie je, sa nepridá. Výskyty sa skladajú `konfigZRychlehoStartu` (aj „Materiál ku všetkým prácam“
 * nad aktuálnymi prácami); vypnutá dlaždica so zapamätanými výskytmi dostane výskyty štartu. Vec, ktorú štart nemá
 * kam dať, je v `preskocene` s dôvodom `bezMiesta` (karta štartu a veta skriptu to povedia). Jedno pravidlo pre
 * rýchly štart v rozhraní, krok skriptu (`lib/agent/spustenie.ts`) aj odporúčanie s výskytom. Vec v mriežke bez
 * kusu (prázdny stĺpec, §4.3) nie je „zapnutá s výskytom“ – štart jej prázdne výskyty nahradí (Vrátiť ich vráti).
 */
export function pridajZoStartu(
  definicia: DefiniciaKonfiguratora,
  start: RychlyStart,
  konfig: KonfigModulu,
  miestnosti: readonly Miestnost[],
  vypocet: VypocetMiestnosti,
  noveId: () => string,
  zdroje?: Readonly<Record<string, ZdrojPrac>>,
): VysledokPridaniaZoStartu {
  const prace: PraceZdrojov | null = zdroje ? praceZdrojov(definicia, zdroje, miestnosti, vypocet).prace : null
  const zapnutaSVyskytom = (k: Pick<KonfigModulu, 'dlazdice'>, id: Id) => jePridana(definicia, k, id)
  const preskocene: PreskocenieStartu[] = []
  const volne: VyskytStartu[] = []
  for (const vs of start.vyskyty) {
    const dl = najdiDlazdicu(definicia, vs.dlazdica)
    if (!dl) continue
    if (zapnutaSVyskytom(konfig, dl.id)) {
      preskocene.push({ dlazdica: dl, dovod: 'zapnuta' })
      continue
    }
    // skupina, ktorej práca v zákazke nie je, sa nepridá – povie sa prečo
    if (prace !== null && !pracaExistuje(dl, prace)) {
      preskocene.push({ dlazdica: dl, dovod: 'bezPrace' })
      continue
    }
    volne.push(vs)
  }
  if (volne.length === 0 && !(start.vsetkyZPrace && prace !== null)) return { konfig, pridane: [], preskocene }
  const zoStartu = konfigZRychlehoStartu(definicia, { ...start, vyskyty: volne }, konfig, miestnosti, vypocet, noveId, zdroje)
  // vec, ktorú štart nemal kam dať (návrh bez miestnosti s oknom, vybrané miestnosti, ktoré zákazka nemá) – povie sa prečo
  for (const vs of volne) {
    const dl = najdiDlazdicu(definicia, vs.dlazdica) as Dlazdica
    if (dl.mnozstvo.druh !== 'kusyVMiestnostiach' || dl.skryta || zoStartu.dlazdice[dl.id]) continue
    if (preskocene.some((p) => p.dovod === 'bezMiesta' && p.dlazdica.id === dl.id)) continue
    preskocene.push({ dlazdica: dl, dovod: 'bezMiesta', miesto: miestoVyskytuVeci(dl, vs) })
  }
  const nove: [Id, StavDlazdice][] = []
  for (const [id, stav] of Object.entries(zoStartu.dlazdice)) {
    if (!zapnutaSVyskytom(konfig, id)) {
      nove.push([id, stav])
      continue
    }
    // „Materiál ku všetkým prácam“ – skupina, ktorú zákazka už má, ostane, ako je
    preskocene.push({ dlazdica: najdiDlazdicu(definicia, id) as Dlazdica, dovod: 'zapnuta' })
  }
  if (nove.length === 0) return { konfig, pridane: [], preskocene }
  return {
    konfig: { ...konfig, dlazdice: { ...konfig.dlazdice, ...Object.fromEntries(nove) } },
    pridane: nove.map(([dlazdica, stav]) => ({ dlazdica, vyskyty: stav.vyskyty.length })),
    preskocene,
  }
}
