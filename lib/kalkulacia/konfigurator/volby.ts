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
 *
 * Konfigurátor 05 (docs/KONFIGURATOR-PODLAHA.md §3.1, §4.2): výber izieb `soZnackou.okrem`, výskyty podľa prepojenia
 * na iný konfigurátor (`vyskytySPrepojenia`, `VyskytStartu.podlaPrepojenia` so stavom iného konfigurátora `ine`), karty
 * volieb (jedna voľba = najviac jeden výskyt – výskyt štartu s voľbou, ktorú dlaždica má, sa zlúči do jej výskytu) a štart
 * s vetou `bezMiesta`, ktorý výskyt z miestností bez miestnosti nevloží.
 */
import { cislo, d, D } from '../desatinne'
import type { Cislo, Miestnost, VypocetMiestnosti } from '../typy'
import { aktivneDlazdice, jePridana, platiStav } from './generuj'
import { BEZ_KUSOV, miestoKusu, obsadeneKusmi, parameterPodlaPlochy, rozdelenieNavrhu, rozdelenieZvycajne, skupinyPodlaPlochy, volbaPodlaPlochy, vykonNaM3Modulu } from './kusy'
import { najcastejsiaVyska } from './miestnosti'
import { hodnotaParametra, hodnotyVyskytu, predvolenaHodnota, zvolenaVolba } from './podmienky'
import type { MiestnostKusu } from './kusy'
import type { PraceZdrojov } from './praca'
import { platiVazba } from './zakazka'
import { odporucanyVariant, pracaExistuje, praceZdroja, praceZdrojov, praceZPrace, vyhovujucePrace } from './praca'
import type {
  DefiniciaKonfiguratora,
  Dlazdica,
  HodnotaParametra,
  Id,
  KonfigModulu,
  NavrhMnozstva,
  ObsahZakazky,
  Odporucanie,
  ParameterSVolbami,
  Rozmiestnenie,
  RychlyStart,
  StavDlazdice,
  VyberMiestnosti,
  Vyskyt,
  VyskytPrace,
  VyskytStartu,
  VysledokVazby,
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
      // `okrem` (05): izby = `izba`, ale nie `mokra` ani `kuchyna`
      return zoradene.filter((m) => m.znacky.some((z) => vyber.znacky.includes(z)) && !m.znacky.some((z) => vyber.okrem?.includes(z))).map((m) => m.kod)
    case 'bezZnaciek':
      return zoradene.filter((m) => !m.znacky.some((z) => vyber.znacky.includes(z))).map((m) => m.kod)
    case 'prvaSoZnackou':
      return zoradene.filter((m) => m.znacky.includes(vyber.znacka)).slice(0, 1).map((m) => m.kod)
  }
}

/**
 * Návrh množstva (kusy): súčet okien, dverí, počet miestností s oknom, so značkou (bez značky všetky; bez značiek
 * `okrem`) alebo s dverami – súčet `rozdelenieNavrhu`.
 */
export function navrhMnozstva(navrh: NavrhMnozstva, miestnosti: readonly Miestnost[]): number {
  if (navrh.velicina === 'okna') return miestnosti.reduce((s, m) => s + m.okna, 0)
  if (navrh.velicina === 'dvere') return miestnosti.reduce((s, m) => s + m.dvere, 0)
  if (navrh.velicina === 'miestnostiSOknom') return miestnosti.filter((m) => m.okna > 0).length
  return Object.keys(rozdelenieNavrhu(navrh, miestnosti)).length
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
  konfig: Pick<KonfigModulu, 'dlazdice' | 'vykonNaM3'>,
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
  if (zdroj.druh === 'kusyVMiestnostiach') {
    const kod = miestoKusu(zdroj.predvolene, miestnosti, moznosti.prvy ? undefined : obsadeneKusmi(konfig, dlazdica.id))
    v.rozmiestnenie = jedenKus(kod)
    nastavPodlaPlochy(dlazdica, v, kod, miestnosti, vypocet, moznosti.prvy, vykonNaM3Modulu(definicia, konfig))
  }
  return v
}

/**
 * Voľba podľa plochy miestnosti (J-N2-2): výskyt veci dostane voľbu pásma miestnosti `kod` (bez rozmeru, „Inde“ = bez
 * zmeny); ďalší výskyt iba keď parameter nemá v `Dlazdica.novyVyskyt`. Mení výskyt na mieste (nový objekt volajúceho).
 */
export function nastavPodlaPlochy(
  dl: Pick<Dlazdica, 'parametre' | 'mnozstvo' | 'novyVyskyt'>,
  v: Vyskyt,
  kod: string | null,
  miestnosti: readonly Miestnost[],
  vypocet: VypocetMiestnosti,
  prvy = true,
  wNaM3: Cislo | null = null,
): void {
  const p = parameterPodlaPlochy(dl)
  if (!p || kod === null || (!prvy && Object.hasOwn(dl.novyVyskyt, p.id))) return
  const volba = volbaPodlaPlochy(p.podlaPlochy as NonNullable<typeof p.podlaPlochy>, miestnosti.find((m) => m.kod === kod), vypocet, wNaM3)
  if (volba !== null) v.parametre = { ...v.parametre, [p.id]: volba }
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

/**
 * Skupina návrhu z prepojenia: voľba parametra tu (`BEZ_VOLBY` = prepojenie bez parametra tu) a kódy miestností
 * (v poradí miestností); pri veci tu kusy po miestnostiach (`rozmiestnenie`, kódy = miestnosti s kusom), pri plochách
 * práce tu id plôch (výskytov tam – `plochy`, kódy = ich miestnosti).
 */
export type SkupinaPrepojenia = { volba: Id; kody: string[]; rozmiestnenie?: Rozmiestnenie; plochy?: string[] }

/** Voľba skupiny prepojenia bez parametra tu (vešiak 09 ← 01): výskyt dostane predvolené a pevné parametre. */
export const BEZ_VOLBY = ''

/** Miestnosť pre návrh z prepojenia: kód, poradie, značky (voľba podľa značky), okná a dvere (miesto prvého kusu). */
type MiestnostPrepojenia = MiestnostKusu

/**
 * Výskyty dlaždice prepojenia iného konfigurátora (`Dlazdica.prepojenie`, docs/KONFIGURATOR-PODLAHA.md §3.1, kolo k17
 * U4): modul zapnutý s voľbami, dlaždica tam aktívna, existujúce miestnosti zákazky, zoskupené podľa voľby tu – voľba
 * tam z mapovania (`null` = nenavrhovať), inak podľa značky miestnosti (`podlaMiestnosti`, po miestnostiach), inak
 * `inak` (null = nič); poradie volieb parametra tu. Tvar podľa dlaždíc: miestnosti ↔ miestnosti (výskyty tam bez
 * vlastného množstva – 05), vec ↔ vec (kusy po miestnostiach, „Inde“ a zaniknuté miestnosti sa nenavrhnú), vec ← kusy
 * alebo vypínač tam (počet na predvolené miesto tu, inak „Inde“), plochy práce ← tá istá práca (každý výskyt tam je
 * plocha, aj s vlastným množstvom). Bez prepojenia, stavu iného modulu alebo miestností = prázdne. Iba na čítanie.
 */
export function vyskytySPrepojenia(
  dl: Pick<Dlazdica, 'prepojenie' | 'parametre'> & Partial<Pick<Dlazdica, 'mnozstvo'>>,
  ine: Readonly<Record<string, ZdrojPrac>> | undefined,
  miestnosti: readonly MiestnostPrepojenia[],
): SkupinaPrepojenia[] {
  return skupinyPrepojenia(dl, ine, miestnosti).skupiny
}

/** `vyskytySPrepojenia` a pri plochách práce kódy miestností každej plochy (plocha s vlastným množstvom = žiadne). */
function skupinyPrepojenia(
  dl: Pick<Dlazdica, 'prepojenie' | 'parametre'> & Partial<Pick<Dlazdica, 'mnozstvo'>>,
  ine: Readonly<Record<string, ZdrojPrac>> | undefined,
  miestnosti: readonly MiestnostPrepojenia[],
): { skupiny: SkupinaPrepojenia[]; kodyPloch: Map<string, string[]> } {
  const kodyPloch = new Map<string, string[]>()
  const p = dl.prepojenie
  const z = p ? ine?.[p.modul] : undefined
  if (!p || !z?.zapnuty || z.definicia === null || z.konfig === null) return { skupiny: [], kodyPloch }
  const zdroj = najdiDlazdicu(z.definicia, p.dlazdica)
  if (!zdroj || !aktivneDlazdice(z.definicia, z.konfig).has(zdroj.id)) return { skupiny: [], kodyPloch }
  const zoradene = [...miestnosti].sort((a, b) => a.poradie - b.poradie)
  const poradie = new Map(zoradene.map((m, i) => [m.kod, i]))
  const podlaKodu = new Map(zoradene.map((m) => [m.kod, m]))
  const tu = dl.mnozstvo?.druh
  /** Voľba tu pre voľbu tam a miestnosť (null = nenavrhovať). */
  const volbaTu = (tam: Id | undefined, kod: string | null): Id | null => {
    if (p.parameter === undefined) return BEZ_VOLBY
    if (tam !== undefined && Object.hasOwn(p.volby, tam)) return p.volby[tam] as Id | null
    if (kod === null || !p.podlaMiestnosti) return p.inak
    const znacky = (podlaKodu.get(kod) as MiestnostPrepojenia).znacky
    return p.podlaMiestnosti.find((x) => znacky.includes(x.znacka))?.volba ?? p.inak
  }
  const skupiny = new Map<Id, { kody: Set<string>; kusy: Map<string, number>; inde: number; plochy: string[] }>()
  const skupina = (volba: Id) => {
    const sk = skupiny.get(volba) ?? { kody: new Set<string>(), kusy: new Map<string, number>(), inde: 0, plochy: [] }
    skupiny.set(volba, sk)
    return sk
  }
  const naKusy = tu === 'kusyVMiestnostiach'
  for (const v of (z.konfig.dlazdice[zdroj.id] as StavDlazdice).vyskyty) {
    const tam = p.podla === undefined ? undefined : zvolenaVolba(hodnotyVyskytu(z.konfig, zdroj, v), p.podla)?.id
    if (tu === 'plochyPrace') {
      // plocha = výskyt práce tam (aj s vlastným množstvom – jeho m² platia, miestnosti nie)
      const ciel = volbaTu(tam, null)
      if (ciel === null) continue
      const sk = skupina(ciel)
      sk.plochy.push(v.id)
      const kody = v.vlastne === null ? v.miestnosti.filter((kod) => poradie.has(kod)) : []
      kodyPloch.set(v.id, kody)
      kody.forEach((kod) => sk.kody.add(kod))
      continue
    }
    if (naKusy && zdroj.mnozstvo.druh === 'kusyVMiestnostiach') {
      // vec ↔ vec: kusy po existujúcich miestnostiach, voľba po miestnostiach
      for (const [kod, n] of Object.entries((v.rozmiestnenie ?? BEZ_KUSOV).miestnosti)) {
        const x = d(n).toDecimalPlaces(0, D.ROUND_HALF_UP).toNumber()
        const ciel = poradie.has(kod) && x > 0 ? volbaTu(tam, kod) : null
        if (ciel === null) continue
        const sk = skupina(ciel)
        sk.kody.add(kod)
        sk.kusy.set(kod, (sk.kusy.get(kod) ?? 0) + x)
      }
      continue
    }
    if (naKusy && (zdroj.mnozstvo.druh === 'kusy' || zdroj.mnozstvo.druh === 'vypinac')) {
      // vec ← kusy tam (vešiak 01): počet na predvolené miesto veci tu, inak „Inde“
      const x = zdroj.mnozstvo.druh === 'vypinac' ? 1 : d(v.kusy ?? zdroj.mnozstvo.predvolene).toDecimalPlaces(0, D.ROUND_HALF_UP).toNumber()
      const predvolene = (dl.mnozstvo as Extract<Dlazdica['mnozstvo'], { druh: 'kusyVMiestnostiach' }>).predvolene
      const kod = miestoKusu(predvolene, zoradene)
      const ciel = x > 0 ? volbaTu(tam, kod) : null
      if (ciel === null) continue
      const sk = skupina(ciel)
      if (kod === null) sk.inde += x
      else {
        sk.kody.add(kod)
        sk.kusy.set(kod, (sk.kusy.get(kod) ?? 0) + x)
      }
      continue
    }
    if (naKusy || v.vlastne !== null) continue
    // miestnosti ↔ miestnosti (05): voľba po miestnostiach (bez pravidiel značiek = voľba výskytu)
    for (const kod of v.miestnosti) {
      const ciel = poradie.has(kod) ? volbaTu(tam, kod) : null
      if (ciel !== null) skupina(ciel).kody.add(kod)
    }
  }
  const par = p.parameter === undefined ? undefined : dl.parametre.find((x) => x.id === p.parameter)
  const volby = par && 'volby' in par ? par.volby.map((o) => o.id) : []
  const index = (id: Id) => (volby.includes(id) ? volby.indexOf(id) : volby.length)
  const podlaPoradia = (a: string, b: string) => (poradie.get(a) as number) - (poradie.get(b) as number)
  const out = [...skupiny]
    .sort(([a], [b]) => index(a) - index(b))
    .map(([volba, sk]): SkupinaPrepojenia => {
      const kody = [...sk.kody].sort(podlaPoradia)
      if (tu === 'plochyPrace') return { volba, kody, plochy: sk.plochy }
      if (!naKusy) return { volba, kody }
      return { volba, kody, rozmiestnenie: { miestnosti: Object.fromEntries(kody.map((kod) => [kod, String(sk.kusy.get(kod))])), inde: String(sk.inde) } }
    })
  return { skupiny: out, kodyPloch }
}

/**
 * Návrh z prepojenia, ktorý zákazka ešte nemá (pás návrhu, „Ako pokládka …“ – docs/KONFIGURATOR-PODLAHA.md §4.2):
 * skupiny `vyskytySPrepojenia` bez miestností, ktoré už majú výskyt zapnutej dlaždice tej istej skupiny miestností
 * (bez skupiny: výskyt tejto dlaždice); pri veci bez miestností, kde má zapnutá vec tu kus v ktoromkoľvek výskyte
 * (a bez „Inde“, keď ho tu niečo má – iba pridáva), pri plochách práce bez plôch, ktoré už má niektorý výskyt.
 * Skupina bez ničoho vypadne. Prázdne = pás sa neukáže.
 */
export function navrhPrepojenia(
  definicia: DefiniciaKonfiguratora,
  konfig: Pick<KonfigModulu, 'dlazdice'>,
  dl: Pick<Dlazdica, 'id' | 'prepojenie' | 'parametre' | 'skupinaMiestnosti'> & Partial<Pick<Dlazdica, 'mnozstvo'>>,
  ine: Readonly<Record<string, ZdrojPrac>> | undefined,
  miestnosti: readonly MiestnostPrepojenia[],
): SkupinaPrepojenia[] {
  const stav = konfig.dlazdice[dl.id]
  const vyskyty = stav?.zapnuta ? stav.vyskyty : []
  const { skupiny, kodyPloch } = skupinyPrepojenia(dl, ine, miestnosti)
  if (dl.mnozstvo?.druh === 'plochyPrace') {
    const majuVyskyt = new Set(vyskyty.flatMap((v) => v.plochy ?? []))
    const poradie = new Map([...miestnosti].sort((a, b) => a.poradie - b.poradie).map((m, i) => [m.kod, i]))
    return skupiny.flatMap((g) => {
      const plochy = (g.plochy as string[]).filter((x) => !majuVyskyt.has(x))
      if (plochy.length === 0) return []
      const kody = [...new Set(plochy.flatMap((x) => kodyPloch.get(x) as string[]))].sort((a, b) => (poradie.get(a) as number) - (poradie.get(b) as number))
      return [{ volba: g.volba, kody, plochy }]
    })
  }
  if (dl.mnozstvo?.druh === 'kusyVMiestnostiach') {
    const obsadene = obsadeneKusmi({ dlazdice: { [dl.id]: { zapnuta: true, vyskyty: [...vyskyty] } } }, dl.id)
    const indeTu = vyskyty.some((v) => d((v.rozmiestnenie ?? BEZ_KUSOV).inde).gt(0))
    return skupiny.flatMap((g) => {
      const r = g.rozmiestnenie as Rozmiestnenie
      const kody = g.kody.filter((kod) => !obsadene.has(kod))
      const inde = indeTu ? '0' : r.inde
      if (kody.length === 0 && !d(inde).gt(0)) return []
      return [{ volba: g.volba, kody, rozmiestnenie: { miestnosti: Object.fromEntries(kody.map((kod) => [kod, r.miestnosti[kod] as string])), inde } }]
    })
  }
  const obsadene =
    dl.skupinaMiestnosti !== null
      ? obsadeneMiestnosti(definicia, konfig, dl.skupinaMiestnosti)
      : new Set(vyskyty.filter((v) => v.vlastne === null).flatMap((v) => v.miestnosti))
  return skupiny.map((g) => ({ volba: g.volba, kody: g.kody.filter((kod) => !obsadene.has(kod)) })).filter((g) => g.kody.length > 0)
}

/**
 * Voľba karty výskytu (`Dlazdica.kartyVolieb`, docs/KONFIGURATOR-PODLAHA.md §2.3): id zvolenej voľby parametra kariet
 * (aj vlastnej voľby zákazky; chýbajúca hodnota = predvolená), neznáma hodnota = tá hodnota; dlaždica bez kariet = null.
 */
export function volbaKarty(konfig: Pick<KonfigModulu, 'vlastneVolby'>, dl: Pick<Dlazdica, 'id' | 'parametre' | 'kartyVolieb'>, v: Pick<Vyskyt, 'parametre'>): Id | null {
  const p = dl.kartyVolieb ? dl.parametre.find((x) => x.id === (dl.kartyVolieb as { parameter: Id }).parameter) : undefined
  if (!p) return null
  const h = hodnotaParametra(konfig, dl.id, p, v)
  if (h.typ === 'volba' && h.volba !== null) return h.volba.id
  const raw = v.parametre[p.id]
  return typeof raw === 'string' ? raw : null
}

/**
 * Karta veci (docs/KONFIGURATOR-SVIETIDLA-KUCHYNA.md J-N4-3): dlaždica s kartami volieb a kusmi po miestnostiach – karta
 * = voľba s kusmi; výskyt karty pri 0 kusoch ostáva (karta „pridaná · zatiaľ nikde“), zruší ho iba ✕.
 */
export function jeKartaVeci(dl: Pick<Dlazdica, 'kartyVolieb' | 'mnozstvo'>): boolean {
  return dl.kartyVolieb !== undefined && dl.mnozstvo.druh === 'kusyVMiestnostiach'
}

/** Parameter kariet dlaždice (cenový parameter z `kartyVolieb`), inak null. */
export function parameterKariet(dl: Pick<Dlazdica, 'parametre' | 'kartyVolieb'>): ParameterSVolbami | null {
  const p = dl.kartyVolieb ? dl.parametre.find((x) => x.id === (dl.kartyVolieb as { parameter: Id }).parameter) : undefined
  return p && 'volby' in p ? p : null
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
  ine?: Readonly<Record<string, ZdrojPrac>>,
  obsah?: ObsahZakazky,
): KonfigModulu {
  const novy: KonfigModulu = { ...konfig, dlazdice: {} }
  const podlaKodu = new Map(miestnosti.map((m) => [m.kod, m]))
  const prace: PraceZdrojov | null = zdroje ? praceZdrojov(definicia, zdroje, miestnosti, vypocet).prace : null
  // výskyty s podmienkou (`ak`) až po ostatných – podmienka sa vyhodnotí nad voľbami zákazky spolu s výskytmi štartu;
  // výskyt podľa prepojenia (05) = jeden výskyt za každú mapovanú voľbu s miestnosťami iného konfigurátora
  const poradie = [...start.vyskyty.filter((vs) => vs.ak === undefined), ...start.vyskyty.filter((vs) => vs.ak !== undefined)].flatMap((vs): VyskytStartuSKodmi[] => {
    if (vs.podlaPrepojenia !== true) return [vs]
    const dl = najdiDlazdicu(definicia, vs.dlazdica)
    const p = dl?.prepojenie
    if (!dl || !p) return []
    // pevné parametre prepojenia < parametre štartu < voľba z mapovania; vec dostane kusy skupiny, plochy jej plochy
    return vyskytySPrepojenia(dl, ine, miestnosti).map((g) => ({
      ...vs,
      parametre: { ...(p.parametre ?? {}), ...vs.parametre, ...(p.parameter === undefined ? {} : { [p.parameter]: g.volba }) },
      kody: g.kody,
      ...(g.rozmiestnenie ? { rozmiestnenie: g.rozmiestnenie } : {}),
      ...(g.plochy ? { plochy: g.plochy } : {}),
    }))
  })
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
      // vec: predvolené miesto, návrh alebo kusy vo vybraných miestnostiach (miestnosti a kusy výskytu ostávajú prázdne);
      // podľa prepojenia kusy skupiny (U4)
      const r = vs.rozmiestnenie ?? rozmiestnenieStartu(dl, vs, miestnosti, vyskyt.rozmiestnenie)
      if (r === null) continue
      vyskyt.rozmiestnenie = { miestnosti: { ...r.miestnosti }, inde: r.inde }
    } else if (vs.plochy) {
      // plochy práce podľa prepojenia (U1): plochy skupiny, miestnosti výskytu ostávajú prázdne
      vyskyt.plochy = [...vs.plochy]
    } else if (dl.mnozstvo.druh === 'plochyPrace') {
      // plochy práce bez prepojenia vo výskyte štartu: voľné plochy pre voľbu karty (zdroj zo zdrojov, inak z `ine`)
      const pevne = Object.fromEntries(Object.entries(vs.parametre).filter(([, h]) => typeof h !== 'object')) as Record<Id, HodnotaParametra>
      const volba = volbaKarty(novy, dl, { parametre: { ...vyskyt.parametre, ...pevne } }) ?? BEZ_VOLBY
      const plochy = plochyPreKartu(dl, volba, zdrojPlochVolieb(dl.mnozstvo.modul, zdroje, ine), miestnosti, vypocet)
      if (plochy.length > 0) vyskyt.plochy = plochy
    } else if (vs.kody) {
      vyskyt.miestnosti = [...vs.kody]
    } else if (vs.miestnosti) {
      vyskyt.miestnosti = vyberMiestnosti(vs.miestnosti, miestnosti)
      if (vs.miestnosti.druh === 'prvaSoZnackou' && vyskyt.miestnosti.length === 0) continue
      // štart s vetou „nemá kam“ (05): výskyt z miestností bez miestnosti výberu sa nevloží
      if (start.bezMiesta !== undefined && dl.mnozstvo.druh === 'miestnosti' && vyskyt.miestnosti.length === 0) continue
    }
    for (const [id, h] of Object.entries(vs.parametre)) {
      if (typeof h !== 'object') {
        vyskyt.parametre[id] = h
        continue
      }
      // vec (J-N5-4): prvá miestnosť s kusom v poradí miestností; „Inde“ = predvolená hodnota parametra
      const m = podlaKodu.get((vyskyt.rozmiestnenie ? prvaSKusom(vyskyt.rozmiestnenie, miestnosti) : vyskyt.miestnosti[0]) as string)
      if (m?.dlzka != null && m.sirka !== null) vyskyt.parametre[id] = cislo(D.max(d(m.dlzka), d(m.sirka)))
    }
    // množstvo veci je v rozmiestnení (kusy ostávajú null)
    if (!vyskyt.rozmiestnenie && vs.mnozstvo?.druh === 'pevne') vyskyt.kusy = cislo(d(vs.mnozstvo.hodnota))
    else if (!vyskyt.rozmiestnenie && vs.mnozstvo?.druh === 'navrh' && dl.navrhMnozstva) vyskyt.kusy = String(navrhMnozstva(dl.navrhMnozstva, miestnosti))
    // voľba podľa plochy (J-N2-2): výskyt veci bez zadaného parametra sa rozpadne na výskyty podľa pásiem miestností
    const vyskyty = vyskyt.rozmiestnenie ? podlaPlochyStartu(dl, vyskyt, vs.parametre, miestnosti, vypocet, noveId, vykonNaM3Modulu(definicia, konfig)) : [vyskyt]
    if (dl.kartyVolieb) {
      // karta (05): jedna voľba najviac v jednom výskyte – tá istá voľba sa zlúči, miestnosť inej podlahy sa nepresúva
      let karty: readonly Vyskyt[] = stav.vyskyty
      for (const x of vyskyty) karty = pridajKartuStartu(definicia, dl, novy, karty, x)
      novy.dlazdice[dl.id] = { zapnuta: true, vyskyty: [...karty] }
      continue
    }
    novy.dlazdice[dl.id] = { zapnuta: true, vyskyty: [...stav.vyskyty, ...vyskyty] }
  }
  // „Podľa zákazky“ (J-N6-2): každá dlaždica s platnou väzbou na obsah zákazky (poradie krokov, nie skrytá, nie už
  // vložená) s predvoleným výskytom; bez obsahu nič
  if (start.podlaZakazky && obsah !== undefined) {
    for (const krok of definicia.kroky) {
      for (const dl of [...krok.dlazdice, ...(krok.detaily?.dlazdice ?? [])]) {
        if (!dl.kZakazke || dl.skryta || novy.dlazdice[dl.id] || !platiVazba(dl.kZakazke, obsah).plati) continue
        novy.dlazdice[dl.id] = { zapnuta: true, vyskyty: [novyVyskyt(definicia, dl, novy, miestnosti, vypocet, { id: noveId(), prvy: true })] }
      }
    }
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

/**
 * Výskyt štartu veci s parametrom `podlaPlochy`, ktorý štart nezadal (J-N2-2): kusy sa zoskupia podľa pásiem miestností
 * (`skupinyPodlaPlochy`) – prvá skupina ostane vo výskyte, každá ďalšia je nový výskyt s tými istými voľbami a svojou
 * voľbou pásma. Inak výskyt bez zmeny.
 */
function podlaPlochyStartu(
  dl: Dlazdica,
  vyskyt: Vyskyt,
  zadane: VyskytStartu['parametre'],
  miestnosti: readonly Miestnost[],
  vypocet: VypocetMiestnosti,
  noveId: () => string,
  wNaM3: Cislo | null,
): Vyskyt[] {
  const r = vyskyt.rozmiestnenie as Rozmiestnenie
  if (parameterPodlaPlochy(dl) === null) return [vyskyt]
  const miesta: [string | null, number][] = [...Object.entries(r.miestnosti).map(([kod, n]): [string | null, number] => [kod, Number(n)]), ...(d(r.inde).gt(0) ? [[null, Number(r.inde)] as [null, number]] : [])]
  const skupiny = skupinyPodlaPlochy(dl, miesta, miestnosti, vypocet, zadane, wNaM3)
  return skupiny.map((g, i) => ({
    ...vyskyt,
    id: i === 0 ? vyskyt.id : noveId(),
    parametre: { ...vyskyt.parametre, ...g.volby },
    rozmiestnenie: {
      miestnosti: Object.fromEntries(g.miesta.filter(([kod]) => kod !== null).map(([kod, n]) => [kod as string, String(n)])),
      inde: String(g.miesta.find(([kod]) => kod === null)?.[1] ?? 0),
    },
  }))
}

/** Prvá miestnosť (v poradí miestností), v ktorej má rozmiestnenie kus; žiadna = undefined. */
function prvaSKusom(r: Rozmiestnenie, miestnosti: readonly Miestnost[]): string | undefined {
  return [...miestnosti].sort((a, b) => a.poradie - b.poradie).find((m) => d(r.miestnosti[m.kod] ?? '0').gt(0))?.kod
}

/** Výskyt štartu s kódmi miestností z prepojenia (`podlaPrepojenia` rozložený po voľbách), pri veci s kusmi, pri plochách s plochami. */
type VyskytStartuSKodmi = VyskytStartu & { kody?: string[]; rozmiestnenie?: Rozmiestnenie; plochy?: string[] }

/**
 * Výskyt štartu do dlaždice s kartami (iba pridáva): miestnosti obsadené inými výskytmi skupiny miestností (`konfig`
 * s výskytmi `vyskyty` tejto dlaždice) sa vynechajú – nič sa nepresúva; výskyt s tou istou voľbou karty dostane
 * chýbajúce voľné miestnosti (vlastné množstvo zruší), inak pribudne nový výskyt s voľnými miestnosťami. Bez zmeny vráti
 * to isté pole.
 */
function pridajKartuStartu(definicia: DefiniciaKonfiguratora, dl: Dlazdica, konfig: Pick<KonfigModulu, 'dlazdice' | 'vlastneVolby'>, vyskyty: readonly Vyskyt[], novy: Vyskyt): readonly Vyskyt[] {
  if (jeKartaVeci(dl)) return pridajKartuVeciStartu(dl, konfig, vyskyty, novy)
  if (dl.mnozstvo.druh === 'plochyPrace') return pridajKartuPlochStartu(dl, konfig, vyskyty, novy)
  const sTymito = { ...konfig, dlazdice: { ...konfig.dlazdice, [dl.id]: { zapnuta: true, vyskyty: [...vyskyty] } } }
  const obsadene = dl.skupinaMiestnosti === null ? new Set<string>() : obsadeneMiestnosti(definicia, sTymito, dl.skupinaMiestnosti)
  const volne = novy.miestnosti.filter((kod) => !obsadene.has(kod))
  const volba = volbaKarty(konfig, dl, novy)
  const ten = vyskyty.find((v) => volbaKarty(konfig, dl, v) === volba)
  if (!ten) return [...vyskyty, { ...novy, miestnosti: volne }]
  // bez skupiny miestností obsadené nie sú – miestnosť, ktorú výskyt už má, sa nezopakuje
  const pridat = volne.filter((kod) => !ten.miestnosti.includes(kod))
  if (pridat.length === 0) return vyskyty
  return vyskyty.map((v) => (v === ten ? { ...v, vlastne: null, miestnosti: [...v.miestnosti, ...pridat] } : v))
}

/**
 * Výskyt štartu do karty veci (J-N4-3, iba pridáva): tá istá voľba dostane kusy iba do miestností, kde ešte kus nemá
 * (a „Inde“, keď tam nič nemá) – nič sa nezdvojí; nová voľba = nový výskyt; výskyt štartu bez kusu nič nepridá. Bez
 * zmeny vráti to isté pole.
 */
function pridajKartuVeciStartu(dl: Dlazdica, konfig: Pick<KonfigModulu, 'vlastneVolby'>, vyskyty: readonly Vyskyt[], novy: Vyskyt): readonly Vyskyt[] {
  // výskyt štartu veci má vždy kus (`rozmiestnenieStartu` bez miesta výskyt nevloží)
  const r = novy.rozmiestnenie as Rozmiestnenie
  const volba = volbaKarty(konfig, dl, novy)
  const ten = vyskyty.find((v) => volbaKarty(konfig, dl, v) === volba)
  if (!ten) return [...vyskyty, novy]
  const pred = ten.rozmiestnenie ?? BEZ_KUSOV
  const miestnosti = { ...pred.miestnosti }
  let zmena = false
  // počty v miestnostiach sú celé ≥ 1 (schéma) – miestnosť s kusom sa nezdvojí; „Inde“ iba keď tam karta nič nemá
  for (const [kod, n] of Object.entries(r.miestnosti)) {
    if (Object.hasOwn(miestnosti, kod)) continue
    miestnosti[kod] = n
    zmena = true
  }
  const inde = d(pred.inde).isZero() ? r.inde : pred.inde
  if (!zmena && inde === pred.inde) return vyskyty
  return vyskyty.map((v) => (v === ten ? { ...v, rozmiestnenie: { miestnosti, inde } } : v))
}

/**
 * Výskyt štartu do karty z plôch práce (U1, iba pridáva): plochy, ktoré už má niektorý výskyt dlaždice, sa vynechajú
 * (nič sa nepresúva); tá istá voľba dostane zvyšné plochy (vlastné množstvo zruší), nová voľba = nový výskyt, bez voľnej
 * plochy nič. Bez zmeny vráti to isté pole.
 */
function pridajKartuPlochStartu(dl: Dlazdica, konfig: Pick<KonfigModulu, 'vlastneVolby'>, vyskyty: readonly Vyskyt[], novy: Vyskyt): readonly Vyskyt[] {
  const obsadene = new Set(vyskyty.flatMap((v) => v.plochy ?? []))
  const volne = (novy.plochy ?? []).filter((x) => !obsadene.has(x))
  if (volne.length === 0) return vyskyty
  const volba = volbaKarty(konfig, dl, novy)
  const ten = vyskyty.find((v) => volbaKarty(konfig, dl, v) === volba)
  if (!ten) return [...vyskyty, { ...novy, plochy: [...volne].sort() }]
  return vyskyty.map((v) => (v === ten ? { ...v, vlastne: null, plochy: [...new Set([...(v.plochy ?? []), ...volne])].sort() } : v))
}

/** Stav zdrojového konfigurátora plôch práce: zo zdrojov, keď ho majú, inak z `ine` (oba z `zdrojeGenerovania`). */
export function zdrojPlochVolieb(modul: string, zdroje: Readonly<Record<string, ZdrojPrac>> | undefined, ine: Readonly<Record<string, ZdrojPrac>> | undefined): Readonly<Record<string, ZdrojPrac>> | undefined {
  return zdroje?.[modul] ? zdroje : ine
}

/**
 * Voľné plochy pre kartu `volba` dlaždice z plôch práce (U1 – „pridajKartu dá voľné plochy“): výskyty práce zdroja,
 * ktoré spĺňajú `ak`, pri prepojení iba plochy skupiny tejto voľby (`vyskytySPrepojenia`), bez plôch v `obsadene`
 * (zoradené). `zdroje` = stav zdrojového konfigurátora (`KontextAkcie.zdroje` alebo `ine`); bez neho nič.
 */
export function plochyPreKartu(
  dl: Dlazdica,
  volba: Id,
  zdroje: Readonly<Record<string, ZdrojPrac>> | undefined,
  miestnosti: readonly Miestnost[],
  vypocet: VypocetMiestnosti,
  obsadene: ReadonlySet<string> = new Set(),
): string[] {
  if (dl.mnozstvo.druh !== 'plochyPrace') return []
  const z = zdroje?.[dl.mnozstvo.modul]
  if (!z) return []
  const platne = new Set(praceZPrace(dl.mnozstvo, new Map([[dl.mnozstvo.modul, praceZdroja(z, miestnosti, vypocet)]])).map((x) => x.vyskyt))
  const kandidati = dl.prepojenie ? (vyskytySPrepojenia(dl, zdroje, miestnosti).find((g) => g.volba === volba)?.plochy ?? []) : [...platne]
  return kandidati.filter((x) => platne.has(x) && !obsadene.has(x)).sort()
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
  return v === 'okna' || v === 'miestnostiSOknom' ? 'sOknom' : v === 'dvere' || v === 'miestnostiSDverami' ? 'sDverami' : 'vhodna'
}

export type VysledokPridaniaZoStartu = {
  /** voľby po štarte (bez pridania tie isté voľby) */
  konfig: KonfigModulu
  /** dlaždice, ktoré štart pridal (v poradí výskytov štartu), s počtom výskytov */
  pridane: { dlazdica: Id; vyskyty: number }[]
  /** dlaždice štartu, ktoré sa nepridali, v poradí (môžu sa opakovať) */
  preskocene: PreskocenieStartu[]
  /** iba štart „Podľa zákazky“ (J-N6-2): obsahy zákazky, podľa ktorých sa niečo pridalo (riadok „Podľa: …“ na karte) */
  zdroje?: VysledokVazby['zdroje']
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
  ine?: Readonly<Record<string, ZdrojPrac>>,
  obsah?: ObsahZakazky,
): VysledokPridaniaZoStartu {
  const prace: PraceZdrojov | null = zdroje ? praceZdrojov(definicia, zdroje, miestnosti, vypocet).prace : null
  const zapnutaSVyskytom = (k: Pick<KonfigModulu, 'dlazdice'>, id: Id) => jePridana(definicia, k, id)
  const preskocene: PreskocenieStartu[] = []
  const volne: VyskytStartu[] = []
  // karty (05): výskyty štartu do pridanej dlaždice s kartami sa zlúčia do jej výskytov (nič sa nepreskočí)
  const doKariet: VyskytStartu[] = []
  for (const vs of start.vyskyty) {
    const dl = najdiDlazdicu(definicia, vs.dlazdica)
    if (!dl) continue
    if (zapnutaSVyskytom(konfig, dl.id)) {
      if (dl.kartyVolieb && !dl.skryta) doKariet.push(vs)
      else preskocene.push({ dlazdica: dl, dovod: 'zapnuta' })
      continue
    }
    // skupina, ktorej práca v zákazke nie je, sa nepridá – povie sa prečo
    if (prace !== null && !pracaExistuje(dl, prace)) {
      preskocene.push({ dlazdica: dl, dovod: 'bezPrace' })
      continue
    }
    volne.push(vs)
  }
  const karty = doKariet.length > 0 ? pridajDoKariet(definicia, { ...start, vyskyty: doKariet }, konfig, miestnosti, vypocet, noveId, zdroje, ine) : []
  // štart bez vlastných výskytov, ktorý pridáva sám: „ku všetkým prácam“ (so zdrojmi), „Podľa zákazky“ (s obsahom)
  const sam = (start.vsetkyZPrace !== undefined && prace !== null) || (start.podlaZakazky === true && obsah !== undefined)
  if (volne.length === 0 && karty.length === 0 && !sam) return { konfig, pridane: [], preskocene }
  const zoStartu: Pick<KonfigModulu, 'dlazdice'> = volne.length === 0 && !sam ? { dlazdice: {} } : konfigZRychlehoStartu(definicia, { ...start, vyskyty: volne }, konfig, miestnosti, vypocet, noveId, zdroje, ine, obsah)
  // vec, ktorú štart nemal kam dať (návrh bez miestnosti s oknom, vybrané miestnosti, ktoré zákazka nemá), a výskyt
  // z miestností štartu s vetou „nemá kam“ bez miestnosti (05) – povie sa prečo
  for (const vs of volne) {
    const dl = najdiDlazdicu(definicia, vs.dlazdica) as Dlazdica
    const zMiestnosti = start.bezMiesta !== undefined && dl.mnozstvo.druh === 'miestnosti' && (vs.miestnosti !== null || vs.podlaPrepojenia === true)
    if ((dl.mnozstvo.druh !== 'kusyVMiestnostiach' && !zMiestnosti) || dl.skryta || zoStartu.dlazdice[dl.id]) continue
    if (preskocene.some((p) => p.dovod === 'bezMiesta' && p.dlazdica.id === dl.id)) continue
    preskocene.push({ dlazdica: dl, dovod: 'bezMiesta', miesto: miestoVyskytuVeci(dl, vs) })
  }
  const nove: [Id, StavDlazdice][] = [...karty]
  for (const [id, stav] of Object.entries(zoStartu.dlazdice)) {
    if (!zapnutaSVyskytom(konfig, id)) {
      nove.push([id, stav])
      continue
    }
    // „Materiál ku všetkým prácam“, „Podľa zákazky“ – dlaždica, ktorú zákazka už má, ostane, ako je
    preskocene.push({ dlazdica: najdiDlazdicu(definicia, id) as Dlazdica, dovod: 'zapnuta' })
  }
  if (nove.length === 0) return { konfig, pridane: [], preskocene }
  const out: VysledokPridaniaZoStartu = {
    konfig: { ...konfig, dlazdice: { ...konfig.dlazdice, ...Object.fromEntries(nove) } },
    pridane: nove.map(([dlazdica, stav]) => ({ dlazdica, vyskyty: stav.vyskyty.length })),
    preskocene,
  }
  if (start.podlaZakazky === true && obsah !== undefined) out.zdroje = zdrojePridanych(definicia, nove.map(([id]) => id), obsah)
  return out
}

/** Obsahy zákazky, podľa ktorých štart „Podľa zákazky“ pridal dlaždice (bez duplicít, v poradí pridania). */
function zdrojePridanych(definicia: DefiniciaKonfiguratora, ids: readonly Id[], obsah: ObsahZakazky): VysledokVazby['zdroje'] {
  const out: VysledokVazby['zdroje'] = []
  for (const id of ids) {
    const v = najdiDlazdicu(definicia, id)?.kZakazke
    for (const z of v ? platiVazba(v, obsah).zdroje : []) if (!out.some((x) => x.modul === z.modul && x.co === z.co)) out.push(z)
  }
  return out
}

/**
 * Výskyty štartu do pridaných dlaždíc s kartami (`pridajZoStartu`, 05): výskyty sa zložia ako v štarte a zlúčia do
 * výskytov dlaždice (`pridajKartuStartu` – tá istá voľba dostane chýbajúce voľné miestnosti, nová voľba = nový výskyt).
 * Vráti iba dlaždice, ktorým niečo pribudlo.
 */
function pridajDoKariet(
  definicia: DefiniciaKonfiguratora,
  start: RychlyStart,
  konfig: KonfigModulu,
  miestnosti: readonly Miestnost[],
  vypocet: VypocetMiestnosti,
  noveId: () => string,
  zdroje: Readonly<Record<string, ZdrojPrac>> | undefined,
  ine: Readonly<Record<string, ZdrojPrac>> | undefined,
): [Id, StavDlazdice][] {
  const zlozene = konfigZRychlehoStartu(definicia, start, konfig, miestnosti, vypocet, noveId, zdroje, ine)
  const out: [Id, StavDlazdice][] = []
  for (const [id, stav] of Object.entries(zlozene.dlazdice)) {
    const dl = najdiDlazdicu(definicia, id) as Dlazdica
    const pred = konfig.dlazdice[id] as StavDlazdice
    let vyskyty: readonly Vyskyt[] = pred.vyskyty
    for (const v of stav.vyskyty) {
      const dalsie = pridajKartuStartu(definicia, dl, konfig, vyskyty, v)
      // nový výskyt bez voľnej miestnosti nič nepridá (karta veci to rozhodne sama – výskyt bez kusu sa nepridá)
      vyskyty = dalsie.length > vyskyty.length && (dalsie.at(-1) as Vyskyt).miestnosti.length === 0 && !jeKartaVeci(dl) && dl.mnozstvo.druh !== 'plochyPrace' ? vyskyty : dalsie
    }
    if (vyskyty === pred.vyskyty) continue
    out.push([id, { ...pred, vyskyty: [...vyskyty] }])
  }
  return out
}
