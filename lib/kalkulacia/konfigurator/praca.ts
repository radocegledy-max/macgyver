/**
 * Materiál z prác (docs/KONFIGURATOR-MATERIAL.md §3): práce zdrojového konfigurátora (výskyty 01), podmienka nad
 * prácou, výpočet spotreby (základ × násobky × spotreba, rezerva, celé balenia) a odporúčaný variant. Čisté funkcie
 * nad decimal.js – volá ich generátor (skupiny `zPrace`), zosúladenie, strážca, rozhranie aj Správa (náhľad vety).
 *
 * Zaokrúhľovanie (§3.3): veličiny miestností a hlavné množstvá prác ostávajú na 2 desatinné miesta (zo zdroja),
 * spotreba sa počíta presne bez medzizaokrúhlenia; počet balení = `ceil6` (nahor, po zaokrúhlení na 6 desatinných
 * miest – 3,5 ÷ 0,6 nedá „6,0000…01“ → 7), bez balenia na 2 desatinné miesta. Informačné medzisúčty vo výsledku
 * (`zaklad`, `potreba`, `sRezervou`) sú na 6 desatinných miest.
 */
import type { Desatinne } from '../desatinne'
import { cislo, d, D, JEDNA, NULA, STO } from '../desatinne'
import type { Cislo, Miestnost, Rozpocet, VypocetMiestnosti } from '../typy'
import { dlazdiceModulu, generujModul } from './generuj'
import { hodnotaVeliciny, r2, velicinyMiestnosti } from './miestnosti'
import type { HodnotyVyskytu } from './podmienky'
import { hodnotyVyskytu, platiPodmienkaVyskytu, zvolenaVolba } from './podmienky'
import { cislaMimoRozsahu } from './rozsah'
import type {
  ChybaGenerovania,
  DefiniciaKonfiguratora,
  Dlazdica,
  Id,
  PodmienkaPrace,
  PravidloSpotreby,
  PrepisSpotreby,
  PrispevokSpotreby,
  RozpisRastra,
  Uuid,
  VelicinyMiestnosti,
  VolbaCeny,
  VolbaPriplatku,
  VyskytPrace,
  VypocetSpotreby,
  ZakladSpotreby,
  ZdrojMnozstva,
  ZdrojPrac,
} from './typy'

/** Kľúč „Ako sa to ráta“ pre súčasť bez variantu. */
export const BEZ_VARIANTU = '-'

/** Zdroj množstva skupiny materiálu. */
export type ZdrojZPrace = Extract<ZdrojMnozstva, { druh: 'zPrace' }>

/** Práce zdrojov definície: kód zdroja → dlaždica zdroja → výskyty v poradí generovania. */
export type PraceZdrojov = ReadonlyMap<string, ReadonlyMap<Id, readonly VyskytPrace[]>>

/** Všetky dlaždice definície (aj v detailoch) v poradí krokov. */
function dlazdiceDefinicie(def: DefiniciaKonfiguratora): Dlazdica[] {
  return def.kroky.flatMap((k) => [...k.dlazdice, ...(k.detaily?.dlazdice ?? [])])
}

/**
 * Kódy zdrojových konfigurátorov definície (z dlaždíc `zPrace` – materiál 02 – a `plochyPrace` – plochy 09, kolo k17
 * U1) v poradí; prázdne = definícia nie je závislá. Závislosť riadi zosúladenie (`doplnZavisle`), strážcu aj stav
 * zdrojov generátora; čo je „materiál“, hovorí `zdrojeMaterialu`.
 */
export function zdrojeDefinicie(def: DefiniciaKonfiguratora): string[] {
  const out: string[] = []
  for (const dl of dlazdiceDefinicie(def)) {
    if ((dl.mnozstvo.druh === 'zPrace' || dl.mnozstvo.druh === 'plochyPrace') && !out.includes(dl.mnozstvo.modul)) out.push(dl.mnozstvo.modul)
  }
  return out
}

/**
 * Kódy konfigurátorov, z ktorých prác definícia ráta **materiál** (dlaždice `zPrace`) – pás prác, texty materiálu,
 * výber modulov pre AI. Plochy práce (`plochyPrace`) sem nepatria (09 nie je materiál k práci).
 */
export function zdrojeMaterialu(def: DefiniciaKonfiguratora): string[] {
  const out: string[] = []
  for (const dl of dlazdiceDefinicie(def)) if (dl.mnozstvo.druh === 'zPrace' && !out.includes(dl.mnozstvo.modul)) out.push(dl.mnozstvo.modul)
  return out
}

/**
 * Kódy konfigurátorov, ktorých stav definícia číta (iba na čítanie – riadky od nich nezávisia): odporúčania z iného
 * konfigurátora (`Odporucanie.zKonfiguratora`, docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §4.5), potom prepojenia dlaždíc
 * (`Dlazdica.prepojenie`, docs/KONFIGURATOR-PODLAHA.md §4.2) – v poradí, bez duplicít. Stav týchto modulov je
 * `ZakladPohladu.ine` / `KontextAkcie.ine`.
 */
export function modulyNaCitanie(def: DefiniciaKonfiguratora): string[] {
  const out: string[] = []
  for (const k of def.kroky) {
    for (const o of k.odporucania) if (o.zKonfiguratora && !out.includes(o.zKonfiguratora.modul)) out.push(o.zKonfiguratora.modul)
  }
  for (const dl of dlazdiceDefinicie(def)) if (dl.prepojenie && !out.includes(dl.prepojenie.modul)) out.push(dl.prepojenie.modul)
  return out
}

/** Staré meno `modulyNaCitanie` (03 – odporúčania z iného konfigurátora); pri definícii bez prepojenia to isté. */
export const modulyOdporucani = modulyNaCitanie

/**
 * Stav zdrojov zo zákazky pre generovanie závislej definície: `zapnuty`, voľby a ich pripnutá revízia. Zdroj, ktorý
 * v zákazke nie je alebo nemá voľby, má práce prázdne. Zdroj s voľbami, ktorého revízia nie je v `definicie`, sa
 * **vynechá** – generátor ohlási `chybaZdroj`, zosúladenie zlyhá a riadky sa nezmažú pre chýbajúci vstup.
 *
 * `kody` = stav týchto modulov namiesto zdrojov definície (odporúčania z iného konfigurátora – `modulyOdporucani`,
 * `ZakladPohladu.ine`); vynechané = zdroje definície (`zdrojeDefinicie`).
 */
export function zdrojeGenerovania(
  r: Pick<Rozpocet, 'moduly'>,
  definicie: Readonly<Record<Uuid, DefiniciaKonfiguratora>>,
  def: DefiniciaKonfiguratora,
  kody: readonly string[] = zdrojeDefinicie(def),
): Record<string, ZdrojPrac> {
  const out: Record<string, ZdrojPrac> = {}
  for (const kod of kody) {
    const m = r.moduly.find((x) => x.kod === kod)
    if (!m?.konfig) {
      out[kod] = { zapnuty: m?.zapnuty ?? false, definicia: null, konfig: null }
      continue
    }
    if (Object.hasOwn(definicie, m.konfig.definiciaId)) {
      out[kod] = { zapnuty: m.zapnuty, definicia: definicie[m.konfig.definiciaId] as DefiniciaKonfiguratora, konfig: m.konfig }
    }
  }
  return out
}

/**
 * Posledné práce zdroja podľa objektu stavu zdroja: rozhranie počíta generátor závislej definície pre každý odhad
 * (dlaždice, rýchle štarty) nad tými istými zdrojmi – zdroj sa vygeneruje raz. Vstupy sú nemenné (stav obchodu).
 */
const pamatPrac = new WeakMap<ZdrojPrac, { miestnosti: readonly Miestnost[]; vypocet: VypocetMiestnosti; prace: ReadonlyMap<Id, readonly VyskytPrace[]> }>()

/**
 * Práce jedného zdroja: `generujModul` zdroja (bez zdrojov – hĺbka 1) a výskyty aktívnych dlaždíc s množstvom,
 * MJ, krátkym popisom, dĺžkou (zdroj rozmer), kódmi miestností, hodnotami parametrov a zapnutými súčasťami.
 * Vypnutý zdroj alebo zdroj bez volieb nemá žiadne práce. Ten istý objekt zdroja s tými istými miestnosťami a
 * konštantami vráti zapamätaný výsledok.
 */
export function praceZdroja(zdroj: ZdrojPrac, miestnosti: readonly Miestnost[], vypocet: VypocetMiestnosti): ReadonlyMap<Id, readonly VyskytPrace[]> {
  const pamat = pamatPrac.get(zdroj)
  if (pamat && pamat.miestnosti === miestnosti && pamat.vypocet === vypocet) return pamat.prace
  const out = new Map<Id, VyskytPrace[]>()
  const zapamataj = () => {
    pamatPrac.set(zdroj, { miestnosti, vypocet, prace: out })
    return out
  }
  const { definicia, konfig } = zdroj
  if (!zdroj.zapnuty || konfig === null || definicia === null) return zapamataj()
  const g = generujModul({ definicia, konfig, miestnosti, vypocet, zdroje: {} })
  const videne = new Set<string>()
  for (const x of dlazdiceModulu(definicia, konfig)) {
    for (const v of konfig.dlazdice[x.dlazdica.id]?.vyskyty ?? []) {
      const r = g.vyskyty[v.id]
      if (!r || r.dlazdica !== x.dlazdica.id || videne.has(v.id)) continue
      videne.add(v.id)
      const prace = out.get(x.dlazdica.id) ?? []
      const hodnoty = hodnotyVyskytu(konfig, x.dlazdica, v)
      const vp: VyskytPrace = {
        vyskyt: v.id,
        mnozstvo: r.mnozstvo,
        mj: r.mj,
        kratko: r.kratko,
        dlzka: r.rozmer?.dlzka ?? null,
        miestnosti: r.miestnosti.map((m) => m.kod),
        vlastne: r.vlastne,
        hodnoty,
        sucasti: new Set(r.sucasti.filter((s) => s.zapnuta).map((s) => s.id)),
      }
      // číslo pri práci mimo rozsahu (kolo k25) – pole iba keď nejaké je
      const mimo = cislaMimoRozsahu(x.dlazdica, hodnoty).map((c) => c.parameter)
      if (mimo.length > 0) vp.mimoRozsahu = mimo
      prace.push(vp)
      out.set(x.dlazdica.id, prace)
    }
  }
  // do pamäte až hotový výsledok – výnimka generátora nesmie nechať zapamätaný neúplný zoznam prác
  return zapamataj()
}

/**
 * Práce všetkých zdrojov definície. Chýbajúci stav zdroja = chyba `chybaZdroj` (zdroj v mape nie je – jeho skupiny sa
 * nevyrobia); zdroj, ktorý sám závisí od iného (hĺbka 1), = chyba `zavislyZdroj` a žiadne práce.
 */
export function praceZdrojov(
  def: DefiniciaKonfiguratora,
  zdroje: Readonly<Record<string, ZdrojPrac>>,
  miestnosti: readonly Miestnost[],
  vypocet: VypocetMiestnosti,
): { prace: PraceZdrojov; chyby: ChybaGenerovania[] } {
  const prace = new Map<string, ReadonlyMap<Id, readonly VyskytPrace[]>>()
  const chyby: ChybaGenerovania[] = []
  for (const kod of zdrojeDefinicie(def)) {
    const skupina = dlazdiceDefinicie(def).find((dl) => (dl.mnozstvo.druh === 'zPrace' || dl.mnozstvo.druh === 'plochyPrace') && dl.mnozstvo.modul === kod) as Dlazdica
    const co = skupina.mnozstvo.druh === 'zPrace' ? 'materiál z jeho prác sa nevyrobí' : 'plochy z jeho prác sa nevyrátajú'
    if (!Object.hasOwn(zdroje, kod)) {
      chyby.push({ kod: 'chybaZdroj', dlazdica: skupina.id, vyskyt: null, sprava: `Chýba stav konfigurátora „${kod}“ – ${co}.` })
      continue
    }
    const zdroj = zdroje[kod] as ZdrojPrac
    if (zdroj.definicia !== null && zdrojeDefinicie(zdroj.definicia).length > 0) {
      chyby.push({ kod: 'zavislyZdroj', dlazdica: skupina.id, vyskyt: null, sprava: `Konfigurátor „${kod}“ sám počíta z iného konfigurátora – ${co}.` })
      prace.set(kod, new Map())
      continue
    }
    prace.set(kod, praceZdroja(zdroj, miestnosti, vypocet))
  }
  return { prace, chyby }
}

/** Podmienka nad výskytom práce: parametre práce (ako `PodmienkaVyskytu`) alebo zapnutá súčasť práce. */
export function platiPodmienkaPrace(p: PodmienkaPrace, v: Pick<VyskytPrace, 'hodnoty' | 'sucasti'>): boolean {
  if ('nie' in p) return !platiPodmienkaPrace(p.nie, v)
  if ('vsetky' in p) return p.vsetky.every((x) => platiPodmienkaPrace(x, v))
  if ('niektora' in p) return p.niektora.some((x) => platiPodmienkaPrace(x, v))
  if ('sucast' in p) return v.sucasti.has(p.sucast) === p.zapnuta
  return platiPodmienkaVyskytu(p, v.hodnoty)
}

/** Výskyty práce zdroja skupiny, ktoré spĺňajú `zPrace.ak` (chýbajúci zdroj = žiadne). */
export function praceZPrace(z: Pick<ZdrojZPrace, 'modul' | 'dlazdica' | 'ak'>, prace: PraceZdrojov): VyskytPrace[] {
  const vsetky = prace.get(z.modul)?.get(z.dlazdica) ?? []
  return vsetky.filter((v) => z.ak === null || platiPodmienkaPrace(z.ak, v))
}

/** Práce skupiny materiálu (`praceZPrace`); dlaždica, ktorá nie je skupina, null. */
export function praceSkupiny(dl: Dlazdica, prace: PraceZdrojov): VyskytPrace[] | null {
  return dl.mnozstvo.druh === 'zPrace' ? praceZPrace(dl.mnozstvo, prace) : null
}

/**
 * Práca dlaždice v zákazke je (skupina materiálu: aspoň jeden výskyt práce spĺňa `zPrace.ak`, aj s množstvom 0);
 * dlaždica, ktorá nie je skupina, vždy áno. Ponuka dlaždice, paleta, pravidlá agenta.
 */
export function pracaExistuje(dl: Dlazdica, prace: PraceZdrojov): boolean {
  const p = praceSkupiny(dl, prace)
  return p === null || p.length > 0
}

/**
 * Súčet hlavných množstiev výskytov prác na 2 desatinné miesta (pás prác a hlavička skupiny v rozhraní – rovnaký súčet
 * ako hlavné množstvo skupiny v generátore).
 */
export function mnozstvoPrac(prace: readonly Pick<VyskytPrace, 'mnozstvo'>[]): Cislo {
  return cislo(r2(prace.reduce((s, x) => s.plus(d(x.mnozstvo)), NULA)))
}

/** Výskyty spĺňajú podmienku riadku materiálu (`Sucast.ak`; chýba / null = všetky). */
export function vyhovujucePrace(ak: PodmienkaPrace | null | undefined, prace: readonly VyskytPrace[]): VyskytPrace[] {
  return ak == null ? [...prace] : prace.filter((v) => platiPodmienkaPrace(ak, v))
}

/**
 * Odporúčané voľby variantov skupiny podľa prác (`PravidloSpotreby.odporucane`, ktoré spĺňa aspoň jeden výskyt práce),
 * v poradí definície, bez duplicít – text pri čipe („odporúčané pre veľký formát“).
 */
export function odporucaniaSkupiny(dl: Dlazdica, prace: readonly VyskytPrace[]): { parameter: Id; volba: Id; text: string }[] {
  const out: { parameter: Id; volba: Id; text: string }[] = []
  for (const s of dl.sucasti) {
    const m = s.mnozstvo
    if (m.druh !== 'spotreba' || m.variant === null) continue
    const parameter = m.variant
    for (const o of m.odporucane) {
      if (!prace.some((v) => platiPodmienkaPrace(o.ak, v))) continue
      if (!out.some((x) => x.parameter === parameter && x.volba === o.volba && x.text === o.text)) out.push({ parameter, volba: o.volba, text: o.text })
    }
  }
  return out
}

/**
 * Počiatočný variant pri pridaní skupiny (rozhodnutie k bodu 7): za každý parameter variantu prvé odporúčanie, ktorého
 * podmienka nad prácami platí (parameter → voľba). Ostatné parametre ostávajú predvolené; potom sa variant sám nemení.
 */
export function odporucanyVariant(dl: Dlazdica, prace: readonly VyskytPrace[]): Record<Id, Id> {
  const out: Record<Id, Id> = {}
  for (const o of odporucaniaSkupiny(dl, prace)) if (!Object.hasOwn(out, o.parameter)) out[o.parameter] = o.volba
  return out
}

/** Percento rezervy skupiny: zvolená voľba viditeľného parametra typu rezerva („10“), bez parametra „0“. */
export function percentoRezervy(dl: Dlazdica, hodnoty: HodnotyVyskytu): Cislo {
  for (const p of dl.parametre) {
    if (p.typ !== 'rezerva' || (p.podmienka !== null && !platiPodmienkaVyskytu(p.podmienka, hodnoty))) continue
    const v = zvolenaVolba(hodnoty, p.id) as VolbaPriplatku | null
    return v === null ? '0' : cislo(d(v.percento))
  }
  return '0'
}

/** Kľúč „Ako sa to ráta“ (`StavSucasti.ako`): id zvoleného variantu, bez variantu „-“. */
export function klucAko(variant: Pick<VolbaCeny, 'id'> | null): string {
  return variant === null ? BEZ_VARIANTU : variant.id
}

/** Použitá spotreba a balenie: prepis v zákazke → zvolený variant → pravidlo; `upravene` = prepis niečo mení. */
export function parametreSpotreby(
  pravidlo: Pick<PravidloSpotreby, 'spotreba' | 'balenie'>,
  variant: Pick<VolbaCeny, 'spotreba' | 'balenie'> | null,
  prepis: PrepisSpotreby | null,
): { spotreba: Cislo; balenie: Cislo | null; upravene: boolean } {
  return {
    spotreba: prepis?.spotreba ?? variant?.spotreba ?? pravidlo.spotreba,
    balenie: prepis?.balenie ?? variant?.balenie ?? pravidlo.balenie,
    upravene: prepis !== null && (prepis.spotreba !== undefined || prepis.balenie !== undefined),
  }
}

/** Nahor na celé po zaokrúhlení na 6 desatinných miest (10,0000000001 balenia = 10). */
export function ceil6(x: Desatinne): Desatinne {
  return x.toDecimalPlaces(6, D.ROUND_HALF_UP).toDecimalPlaces(0, D.ROUND_CEIL)
}

const r6 = (x: Desatinne) => cislo(x.toDecimalPlaces(6, D.ROUND_HALF_UP))

/** Vstup výpočtu spotreby okrem prác. */
export type KontextSpotreby = {
  /** veličiny miestností zákazky podľa kódu (základ `miestnosti`) */
  veliciny: ReadonlyMap<string, VelicinyMiestnosti>
  vypocet: VypocetMiestnosti
  /** percento rezervy skupiny („10“; `percentoRezervy`) – uplatní sa iba pri pravidle s rezervou */
  rezerva: Cislo
  /** zvolený variant (voľba parametra `pravidlo.variant`), inak null */
  variant: Pick<VolbaCeny, 'spotreba' | 'balenie'> | null
  /** „Ako sa to ráta“ pre zvolený variant (`StavSucasti.ako[klucAko(variant)]`), inak null */
  prepis: PrepisSpotreby | null
  /** MJ riadku (`Sucast.mj` ?? MJ dlaždice) */
  mj: string
  /**
   * miestnosti zákazky s rozmermi podľa kódu (základ `raster`, kolo k25); chýba = raster nemá rozmery (každá miestnosť
   * „bez rozmeru“)
   */
  miestnosti?: ReadonlyMap<string, Pick<Miestnost, 'kod' | 'nazov' | 'dlzka' | 'sirka'>>
}

/** Veličiny miestností podľa kódu (vstup `KontextSpotreby.veliciny`). */
export function velicinyPodlaKodu(miestnosti: readonly Miestnost[], vypocet: VypocetMiestnosti): Map<string, VelicinyMiestnosti> {
  return new Map(miestnosti.map((m) => [m.kod, velicinyMiestnosti(m, vypocet)]))
}

function vyhovujeVyberu(vyber: Extract<ZakladSpotreby, { druh: 'miestnosti' }>['vyber'], znacky: readonly string[]): boolean {
  if (vyber === null) return true
  const ma = znacky.some((z) => vyber.znacky.includes(z))
  // `okrem` (docs/KONFIGURATOR-PODLAHA.md §2.3) – miestnosť nemá žiadnu z týchto značiek
  return vyber.druh === 'soZnackou' ? ma && !znacky.some((z) => vyber.okrem?.includes(z)) : !ma
}

/**
 * Jednotka základu spotreby (výpočet slovami, Správa): množstvo v MJ práce (`mjPrace`), dĺžka a obvod v m, plochy
 * miestností v m², raster (kolo k25) m radov alebo kusy (rady, body).
 */
export function jednotkaZakladuSpotreby(z: ZakladSpotreby, mjPrace: string): string {
  switch (z.druh) {
    case 'mnozstvo':
      return mjPrace
    case 'dlzka':
      return 'm'
    case 'miestnosti':
      return z.velicina === 'obvod' || z.velicina === 'obvodBezDveri' ? 'm' : 'm²'
    case 'raster':
      return z.meria === 'dlzka' ? 'm' : 'ks'
  }
}

/**
 * Raster jednej miestnosti (kolo k25, R6): L = strana pozdĺž radov (`smer` – dlhšia / kratšia), S = druhá strana;
 * rady = max(1, ⌈(S − 2 · odSteny) ÷ rozostup⌉ + 1), dĺžka = rady × L, body = rady × max(1, ⌈(L − 2 · odSteny) ÷
 * rozostupBodov⌉ + 1). Nahor po zaokrúhlení na 6 desatinných miest (`ceil6`). Miestnosť bez rozmeru (aj neznáma) = 0.
 */
export function rasterMiestnosti(z: Extract<ZakladSpotreby, { druh: 'raster' }>, kod: string, k: Pick<KontextSpotreby, 'miestnosti' | 'veliciny'>): RozpisRastra {
  const m = k.miestnosti?.get(kod)
  const nazov = m?.nazov ?? k.veliciny.get(kod)?.nazov ?? kod
  const nula = z.meria === 'body' ? '0' : null
  if (!m || m.dlzka === null || m.sirka === null) return { kod, nazov, bezRozmeru: true, pozdlz: '0', cez: '0', rady: '0', dlzka: '0', naRad: nula, body: nula, hodnota: '0' }
  const a = d(m.dlzka)
  const b = d(m.sirka)
  const pozdlz = z.smer === 'dlhsia' ? D.max(a, b) : D.min(a, b)
  const cez = z.smer === 'dlhsia' ? D.min(a, b) : D.max(a, b)
  const od = d(z.odSteny).times(2)
  const rady = D.max(JEDNA, ceil6(cez.minus(od).div(d(z.rozostup))).plus(JEDNA))
  const dlzka = rady.times(pozdlz)
  const naRad = z.meria === 'body' ? D.max(JEDNA, ceil6(pozdlz.minus(od).div(d(z.rozostupBodov as Cislo))).plus(JEDNA)) : null
  const body = naRad === null ? null : rady.times(naRad)
  const hodnota = z.meria === 'dlzka' ? dlzka : z.meria === 'rady' ? rady : (body as Desatinne)
  const n = (x: Desatinne | null) => (x === null ? null : cislo(x))
  return { kod, nazov, bezRozmeru: false, pozdlz: cislo(pozdlz), cez: cislo(cez), rady: cislo(rady), dlzka: cislo(dlzka), naRad: n(naRad), body: n(body), hodnota: cislo(hodnota) }
}

/** Základ výskytu práce: hodnota, jednotka a poznámka, prečo je 0 (pri rastri aj rozpis po miestnostiach). */
function zakladVyskytu(
  z: ZakladSpotreby,
  v: VyskytPrace,
  k: KontextSpotreby,
): { zaklad: Desatinne; jednotka: string; poznamka: PrispevokSpotreby['poznamka']; raster?: RozpisRastra[] } {
  switch (z.druh) {
    case 'mnozstvo':
      return { zaklad: d(v.mnozstvo), jednotka: v.mj, poznamka: null }
    case 'dlzka':
      return v.dlzka === null ? { zaklad: NULA, jednotka: 'm', poznamka: 'bezRozmeru' } : { zaklad: d(v.dlzka), jednotka: 'm', poznamka: null }
    case 'raster': {
      const jednotka = jednotkaZakladuSpotreby(z, v.mj)
      if (v.vlastne) return { zaklad: NULA, jednotka, poznamka: 'bezMiestnosti', raster: [] }
      const raster = v.miestnosti.map((kod) => rasterMiestnosti(z, kod, k))
      const zaklad = raster.reduce((s, x) => s.plus(d(x.hodnota)), NULA)
      // všetky miestnosti bez rozmeru = príspevok 0 a poznámka (ako práca bez rozmeru)
      const poznamka = raster.length > 0 && raster.every((x) => x.bezRozmeru) ? 'bezRozmeru' : null
      return { zaklad, jednotka, poznamka, raster }
    }
    case 'miestnosti': {
      const jednotka = jednotkaZakladuSpotreby(z, v.mj)
      if (v.vlastne) return { zaklad: NULA, jednotka, poznamka: 'bezMiestnosti' }
      let zaklad = NULA
      for (const kod of v.miestnosti) {
        const m = k.veliciny.get(kod)
        if (m && vyhovujeVyberu(z.vyber, m.znacky)) zaklad = zaklad.plus(hodnotaVeliciny(m, z.velicina, k.vypocet))
      }
      return { zaklad, jednotka, poznamka: null }
    }
  }
}

type Prispevok = { vystup: PrispevokSpotreby; potreba: Desatinne }

function prispevok(pravidlo: PravidloSpotreby, v: VyskytPrace, spotreba: Desatinne, k: KontextSpotreby): Prispevok {
  const z = zakladVyskytu(pravidlo.zaklad, v, k)
  let n = JEDNA
  let bezHodnoty = false
  const nasobky: PrispevokSpotreby['nasobky'] = []
  for (const x of pravidlo.nasobky) {
    let hodnota: Cislo | null
    let popis: string
    if (x.druh === 'cislo') {
      hodnota = x.hodnota
      popis = x.popis
    } else if (x.druh === 'cisloPrace') {
      // číslo pri práci (kolo k25 R5): hodnota číselného parametra výskytu práce; mimo rozsahu sa ráta, ako je zadané
      const h = v.hodnoty[x.parameter]
      hodnota = h?.typ === 'cislo' ? h.hodnota : null
      popis = x.jednotka
      if (hodnota !== null && v.mimoRozsahu?.includes(x.parameter)) {
        n = n.times(d(hodnota))
        nasobky.push({ hodnota: cislo(d(hodnota)), popis, mimoRozsahu: true })
        continue
      }
    } else {
      const volba = zvolenaVolba(v.hodnoty, x.parameter)
      hodnota = volba !== null && Object.hasOwn(x.hodnoty, volba.id) ? (x.hodnoty[volba.id] as Cislo) : x.inak
      popis = x.jednotka
    }
    if (hodnota === null) {
      bezHodnoty = true
      continue
    }
    n = n.times(d(hodnota))
    nasobky.push({ hodnota: cislo(d(hodnota)), popis })
  }
  let potreba = NULA
  if (!bezHodnoty) {
    const zn = z.zaklad.times(n)
    potreba = pravidlo.delit ? (spotreba.isZero() ? NULA : zn.div(spotreba)) : zn.times(spotreba)
    if (z.zaklad.gt(0) && pravidlo.navyse !== null) potreba = potreba.plus(d(pravidlo.navyse))
  }
  const vystup: PrispevokSpotreby = {
    vyskyt: v.vyskyt,
    kde: v.kratko,
    zaklad: r6(z.zaklad),
    jednotkaZakladu: z.jednotka,
    nasobky,
    navyse: pravidlo.navyse,
    potreba: r6(potreba),
    balenia: null,
    poznamka: z.poznamka ?? (bezHodnoty ? 'bezHodnoty' : null),
  }
  if (z.raster) vystup.raster = z.raster
  return { potreba, vystup }
}

/**
 * Výpočet spotreby súčasti skupiny nad vyhovujúcimi výskytmi prác (§3.2 krok 6): za každý výskyt základ × násobky
 * × spotreba (pri `delit` ÷ spotreba) + `navyse` pri kladnom základe; súčet × (1 + rezerva) a nahor na celé balenia
 * (`zaVyskyt`: balenia za každý výskyt zvlášť). Bez balenia množstvo v jednotke pravidla na 2 desatinné miesta.
 * Ručný počet nerieši (generátor ho nahradí a nastaví `rucne`). Aj na náhľad vety v Správe.
 */
export function vypocetSpotreby(pravidlo: PravidloSpotreby, prace: readonly VyskytPrace[], k: KontextSpotreby): VypocetSpotreby {
  const p = parametreSpotreby(pravidlo, k.variant, k.prepis)
  const spotreba = d(p.spotreba)
  const balenie = p.balenie === null || d(p.balenie).lte(0) ? null : d(p.balenie)
  const percento = d(k.rezerva)
  const sRezervou = pravidlo.rezerva ? JEDNA.plus(percento.div(STO)) : JEDNA
  const prispevky = prace.map((v) => prispevok(pravidlo, v, spotreba, k))
  const potreba = prispevky.reduce((s, x) => s.plus(x.potreba), NULA)
  let mnozstvo: Desatinne
  if (pravidlo.zaVyskyt) {
    mnozstvo = NULA
    for (const x of prispevky) {
      const b = ceil6(x.potreba.times(sRezervou).div(balenie ?? JEDNA))
      x.vystup.balenia = cislo(b)
      mnozstvo = mnozstvo.plus(b)
    }
  } else {
    mnozstvo = balenie === null ? r2(potreba.times(sRezervou)) : ceil6(potreba.times(sRezervou).div(balenie))
  }
  // riadok v jednotke spotreby (kolo k25 R4): celé balenia × veľkosť balenia (18 bm = 6 profilov po 3 m)
  const balenia = pravidlo.riadokV === 'jednotke' && balenie !== null ? mnozstvo : null
  if (balenia !== null) mnozstvo = balenia.times(balenie as Desatinne)
  const out: VypocetSpotreby = {
    prispevky: prispevky.map((x) => x.vystup),
    spotreba: cislo(spotreba),
    delit: pravidlo.delit,
    jednotka: pravidlo.jednotka,
    potreba: r6(potreba),
    rezerva: pravidlo.rezerva && percento.gt(0) ? cislo(percento) : null,
    sRezervou: r6(potreba.times(sRezervou)),
    balenie: balenie === null ? null : cislo(balenie),
    mnozstvo: cislo(mnozstvo),
    mj: k.mj,
    rucne: false,
    upravene: p.upravene,
  }
  if (balenia !== null) out.balenia = cislo(balenia)
  return out
}

/**
 * „Spolu · vychádza X € na m²“ skupiny materiálu (kolo k25): súčet presných súm riadkov ÷ množstvo práce; bez riadkov
 * alebo pri množstve 0 null.
 */
export function sumaSkupinyNaJednotku(sumy: readonly Cislo[], zaklad: Cislo): Cislo | null {
  if (sumy.length === 0) return null
  return sumaNaJednotku(cislo(sumy.reduce((s, x) => s.plus(d(x)), NULA)), zaklad)
}

/** Súčet základu výpočtu spotreby (m², m, ks) – menovateľ „vychádza X € na m²“ (kolo k25). */
export function zakladSpotreby(v: Pick<VypocetSpotreby, 'prispevky'>): Cislo {
  return cislo(v.prispevky.reduce((s, x) => s.plus(d(x.zaklad)), NULA))
}

/**
 * „Vychádza X € na m²“ (kolo k25): presná suma riadku alebo skupiny (predaj, s rezervou a celými baleniami) ÷ základ
 * (m² práce, m obvodu …); základ 0 = null (nič sa neukáže).
 */
export function sumaNaJednotku(suma: Cislo, zaklad: Cislo): Cislo | null {
  return d(zaklad).gt(0) ? cislo(d(suma).div(d(zaklad))) : null
}
