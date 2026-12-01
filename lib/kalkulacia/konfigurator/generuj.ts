/**
 * Generátor riadkov dynamického konfigurátora (docs/KONFIGURATOR-DYNAMICKY.md §4) – čistá funkcia nad definíciou,
 * voľbami, miestnosťami a konštantami. decimal.js a `fcislo`, bez `Intl`, `Date` a náhody: ten istý vstup dá na
 * klientovi aj na serveri ten istý výstup (strážca v `ulozDavkuDb` porovnáva riadky s generátorom).
 *
 * Pravidlá (§4.2):
 * - poradie: kroky → dlaždice kroku, detaily (pri splnenej podmienke), vlastné dlaždice kroku → výskyty → hlavný
 *   riadok, súčasti v poradí definície;
 * - iba výskyty zapnutých dlaždíc, súčasť iba zapnutá, riadok s množstvom 0 nevznikne;
 * - množstvo: veličiny miestností (2 desatinné miesta po miestnostiach) po odpočtoch, ručné a vlastné množstvo na
 *   2 desatinné miesta, kusy na celé, vždy ≥ 0;
 * - ceny podľa `ceny.ts` (4 desatinné miesta), súčty zaokrúhľuje iba engine;
 * - `konfigKluc` iba z id výskytu a súčasti; id riadkov prideľuje zosúladenie, nie generátor;
 * - miestnosti idú do predmetu („ – Kúpeľňa, WC“), nie do `udaje.miestnost`.
 *
 * Veci 03 (docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §3.2): zdroj `kusyVMiestnostiach` (kusy po miestnostiach, zaniknuté
 * miestnosti pod „Inde“), dlaždica bez hlavného riadku, súčasť iba pri voľbe (`Sucast.podmienka`), počet na kus
 * (`hlavne.krat`), kusy dlaždíc so značkou (`kusyDlazdic` – predpočítajú sa pred výrobou riadkov, poradie krokov
 * nerozhoduje), kľúč prepisu podľa položky cenníka (`prepisPodlaPolozky`) a vlastná položka veci (× kusy výskytu).
 * Dlaždica bez týchto polí dá bajtovo rovnaký výstup ako doteraz.
 *
 * Konfigurátor 04 (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §3.2): deliteľ pri kusoch dlaždíc so značkou (⌈N ÷ d⌉
 * nahor), N z riadkov, ktoré naozaj vznikli (`zRiadkov` – druhý prechod bez cyklov: súčasti so `zRiadkov` sa najprv
 * odložia, potom sa ich výskyty vyrobia znova s N z riadkov prvého prechodu), množstvo na kus a deliteľ upravené
 * v zákazke (`StavSucasti.krat` / `delitel` pri upraviteľnej súčasti), predaj z cenníka (`predajZCennika` – riadok
 * `own`) a zlúčené riadky (`zlucitRiadky` – `zlucenie.ts`). Bez týchto polí sa nič z toho nevykoná.
 *
 * Konfigurátor 05 (docs/KONFIGURATOR-PODLAHA.md §3.2): rezerva výskytu z miestností (parameter typu rezerva mimo
 * skupiny – hlavné množstvo r2(Σ × (1 + r))), vypnutý hlavný riadok (`Vyskyt.hlavnyVypnuty`), kusy dlaždíc so značkou
 * s podmienkou nad voľbami (`kusyDlazdic.ak`, rozpis po výskytoch) a desatinným deliteľom, odvodené množstvo aj ako obvod
 * bez dverí a počet miestností s živým návrhom a vynechanými miestnosťami, rezerva a deliteľ pri pravidle `hlavne`
 * (⌈r2(obvod × 1,05) ÷ 2,4⌉), názov položky cenníka v ľubovoľnom riadku (`{ material: true }`) a údaje položky do
 * riadku (`udajeDoRiadku`). Bez týchto polí je výstup 01 – 04 bajtovo rovnaký (snímky `snimka-0102`, `-03`, `-04`).
 */
import type { Desatinne } from '../desatinne'
import { cislo, d, D, JEDNA, NULA, STO } from '../desatinne'
import type { Cislo, Miestnost, Polozka, VypocetMiestnosti } from '../typy'
import { cenaSucasti, cenaVyskytu, poliaCeny, volbaVyskytu, zdrojCeny } from './ceny'
import type { KusyVyskytu } from './kusy'
import { BEZ_KUSOV, kusyVyskytu } from './kusy'
import { hodnotaVeliciny, kodyOdvodene, najcastejsiaVyska, r2, velicinyMiestnosti } from './miestnosti'
import { kratkyPopis, nazovZoSablony, type KontextNazvu } from './nazov'
import type { HodnotyVyskytu, Volba, ZvolenaHodnota } from './podmienky'
import { hodnotyVyskytu, jeParameterSVolbami, jeViditelny, platiPodmienkaStavu, platiPodmienkaVyskytu, zvolenaVolba } from './podmienky'
import { sucetKusov } from './kusy'
import { zlucRiadky } from './zlucenie'
import type { PraceZdrojov, ZdrojZPrace } from './praca'
import { klucAko, odporucaniaSkupiny, percentoRezervy, praceZdrojov, praceZPrace, vypocetSpotreby, vyhovujucePrace } from './praca'
import { najdiDlazdicu } from './volby'
import type {
  ChybaGenerovania,
  ClenPlochy,
  DefiniciaKonfiguratora,
  Dlazdica,
  GenerovanyRiadok,
  Id,
  KonfigModulu,
  Krok,
  OdpocetVMiestnosti,
  PodmienkaStavu,
  PodmienkaVyskytu,
  PravidloSucasti,
  RozpisMiestnosti,
  Sablona,
  StavSucasti,
  Sucast,
  SucastVyskytu,
  Uuid,
  VelicinyMiestnosti,
  VlastnaDlazdica,
  VolbaCeny,
  VolbaPriplatku,
  VolbaVysky,
  Vyskyt,
  VypocetSpotreby,
  VyskytPrace,
  VysledokGenerovania,
  VysledokVyskytu,
  ZdrojMnozstva,
  ZdrojPrac,
} from './typy'

export type VstupGenerovania = {
  definicia: DefiniciaKonfiguratora
  konfig: KonfigModulu
  miestnosti: readonly Miestnost[]
  vypocet: VypocetMiestnosti
  /**
   * stav zdrojových konfigurátorov (`zdrojeGenerovania`) – povinné, aby každé volanie rozhodlo; definícia bez skupín
   * materiálu (01) a testy 01: `{}`. Chýbajúci zdroj závislej definície = chyba `chybaZdroj` (skupina nevyrobí nič).
   */
  zdroje: Readonly<Record<string, ZdrojPrac>>
}

/** Ikona a názov hlavného riadku „Vlastnej práce“ zo zákazky. */
const IKONA_VLASTNEJ = 'nastroj'
const NAZOV_HLAVNEJ = 'Práca'

/**
 * Dlaždica „Vlastná práca“ zo zákazky ako dlaždica definície (jeden výskyt, cena = položka cenníka alebo prepis).
 * Vlastná položka veci (`kusyVeci`) = kusy po miestnostiach – generátor jej dá rozmiestnenie výskytu `v.vyskyt`.
 */
export function dlazdicaVlastnejPrace(v: VlastnaDlazdica): Dlazdica {
  const zMiestnosti = typeof v.mnozstvo === 'object' || v.mnozstvo === 'kusyVeci'
  return {
    id: v.id,
    nazov: v.nazov,
    ikona: IKONA_VLASTNEJ,
    mj: v.mj,
    sekcia: null,
    nazovHlavnej: NAZOV_HLAVNEJ,
    mnozstvo:
      typeof v.mnozstvo === 'object'
        ? {
            druh: 'miestnosti',
            cleny: [{ id: 'plocha', velicina: v.mnozstvo.velicina, parameter: null, podmienka: null }],
            predvoleneMiestnosti: { druh: 'vsetky' },
            odhadPriVlastnom: null,
          }
        : v.mnozstvo === 'kusy'
          ? { druh: 'kusy', predvolene: '1' }
          : v.mnozstvo === 'kusyVeci'
            ? { druh: 'kusyVMiestnostiach', predvolene: [] }
            : { druh: 'rucne', predvolene: '1' },
    cena: v.katalog === null ? { druh: 'ziadna' } : { druh: 'katalog', katalog: v.katalog },
    parametre: [],
    sucasti: [],
    nazovRiadku: zMiestnosti ? [v.nazov, { miestnosti: true }] : [v.nazov],
    opakovanie: null,
    skupinaMiestnosti: null,
    odpocty: [],
    navrhMnozstva: null,
    novyVyskyt: {},
  }
}

/**
 * Dlaždica v kontexte: krok, či je v detailoch, či je to vlastná práca zákazky; `skupina` = vlastný materiál skupiny
 * alebo dlaždica veci (iba ak ho vlastná dlaždica má); `vyskyt` = vlastná položka veci patrí tomuto výskytu.
 */
export type DlazdicaVKroku = { dlazdica: Dlazdica; krok: Krok; detail: boolean; vlastna: boolean; skupina?: Id; vyskyt?: string }

function vlastnaVKroku(v: VlastnaDlazdica, krok: Krok): DlazdicaVKroku {
  const x: DlazdicaVKroku = { dlazdica: dlazdicaVlastnejPrace(v), krok, detail: false, vlastna: true }
  if (v.skupina !== undefined) x.skupina = v.skupina
  if (v.vyskyt !== undefined) x.vyskyt = v.vyskyt
  return x
}

/**
 * Všetky dlaždice modulu v poradí generovania (vlastné práce s neznámym krokom vynechá). Vlastný materiál skupiny
 * (`VlastnaDlazdica.skupina`) ide hneď za svoju skupinu v tom istom kroku, ostatné vlastné dlaždice na koniec kroku.
 */
export function dlazdiceModulu(definicia: DefiniciaKonfiguratora, konfig: Pick<KonfigModulu, 'vlastneDlazdice'>): DlazdicaVKroku[] {
  const out: DlazdicaVKroku[] = []
  for (const krok of definicia.kroky) {
    const vlastne = konfig.vlastneDlazdice.filter((v) => v.krok === krok.id)
    const vKroku = [...krok.dlazdice.map((dl) => ({ dl, detail: false })), ...(krok.detaily?.dlazdice ?? []).map((dl) => ({ dl, detail: true }))]
    for (const { dl, detail } of vKroku) {
      out.push({ dlazdica: dl, krok, detail, vlastna: false })
      for (const v of vlastne) if (v.skupina === dl.id) out.push(vlastnaVKroku(v, krok))
    }
    for (const v of vlastne) {
      if (v.skupina === undefined || !vKroku.some((x) => x.dl.id === v.skupina)) out.push(vlastnaVKroku(v, krok))
    }
  }
  return out
}

/** Dlaždica je zapnutá a má aspoň jeden výskyt. */
export function maVyskyt(konfig: Pick<KonfigModulu, 'dlazdice'>, dlazdica: Id): boolean {
  const s = konfig.dlazdice[dlazdica]
  return s !== undefined && s.zapnuta && s.vyskyty.length > 0
}

/** Aktívne dlaždice (výskyty sa generujú): zapnuté s výskytom, detaily iba pri splnenej podmienke kroku. */
export function aktivneDlazdice(definicia: DefiniciaKonfiguratora, konfig: Pick<KonfigModulu, 'dlazdice' | 'vlastneDlazdice'>): Set<Id> {
  const vsetky = dlazdiceModulu(definicia, konfig)
  const ma = (id: Id) => maVyskyt(konfig, id)
  const maKrok = (k: Id) => vsetky.some((x) => x.krok.id === k && ma(x.dlazdica.id))
  const out = new Set<Id>()
  for (const x of vsetky) {
    if (!ma(x.dlazdica.id)) continue
    if (x.detail && !platiPodmienkaStavu((x.krok.detaily as NonNullable<Krok['detaily']>).podmienka, ma, maKrok)) continue
    out.add(x.dlazdica.id)
  }
  return out
}

/**
 * Dlaždica je vec v kroku s mriežkou (`Krok.zobrazenie: 'mriezka'`, docs/KONFIGURATOR-ELEKTROINSTALACIA.md §4.3) –
 * jej výskyt smie mať 0 kusov (prázdny stĺpec) a bez kusu sa neráta ako pridaná. Mimo mriežky (03) nič z toho neplatí.
 */
export function jeVecVMriezke(definicia: DefiniciaKonfiguratora, id: Id): boolean {
  return definicia.kroky.some((k) => k.zobrazenie === 'mriezka' && [...k.dlazdice, ...(k.detaily?.dlazdice ?? [])].some((dl) => dl.id === id && dl.mnozstvo.druh === 'kusyVMiestnostiach'))
}

/**
 * Výskyty dlaždice, ktoré sa rátajú ako „pridané“: pri veci v mriežke iba s aspoň jedným kusom (§4.3 – prázdny stĺpec
 * nie je nič pridané), inak všetky výskyty zapnutej dlaždice. Vypnutá dlaždica = žiadny.
 */
export function pridaneVyskyty(definicia: DefiniciaKonfiguratora, konfig: Pick<KonfigModulu, 'dlazdice'>, id: Id): Vyskyt[] {
  const s = konfig.dlazdice[id]
  if (!s?.zapnuta) return []
  return jeVecVMriezke(definicia, id) ? s.vyskyty.filter((v) => d(sucetKusov(v)).gt(0)) : s.vyskyty
}

/**
 * Dlaždica je pridaná (podmienky stavu, rýchle štarty, odporúčania): zapnutá s výskytom, vec v mriežke s aspoň jedným
 * kusom (§4.3). Generovanie ostáva pri „zapnutá s výskytom“ (`aktivneDlazdice`) – prázdny stĺpec sa pripraví (q = 0).
 */
export function jePridana(definicia: DefiniciaKonfiguratora, konfig: Pick<KonfigModulu, 'dlazdice'>, id: Id): boolean {
  return pridaneVyskyty(definicia, konfig, id).length > 0
}

/** Modul nemá nič pridané (rýchle štarty sa ponúknu): žiadna dlaždica definície ani vlastná práca nie je pridaná. */
export function nicNiePridane(definicia: DefiniciaKonfiguratora, konfig: Pick<KonfigModulu, 'dlazdice'>): boolean {
  return !Object.keys(konfig.dlazdice).some((id) => jePridana(definicia, konfig, id))
}

/**
 * Podmienka stavu nad voľbami modulu (odporúčania, detaily) – dlaždica aktívna (vec v mriežke s kusmi), krok s takou
 * dlaždicou; leaf dlaždice s `ak` = aspoň jeden taký výskyt spĺňa podmienku nad svojimi voľbami („nový vývod“); so
 * `sMiestnostou` (docs/KONFIGURATOR-PODLAHA.md §2.3) má taký výskyt aj miestnosť alebo vlastné množstvo.
 */
export function platiStav(
  definicia: DefiniciaKonfiguratora,
  konfig: Pick<KonfigModulu, 'dlazdice' | 'vlastneDlazdice'> & Partial<Pick<KonfigModulu, 'vlastneVolby'>>,
  podmienka: PodmienkaStavu,
): boolean {
  const aktivne = aktivneDlazdice(definicia, konfig)
  const vsetky = dlazdiceModulu(definicia, konfig)
  const ma = (id: Id) => aktivne.has(id) && jePridana(definicia, konfig, id)
  return platiPodmienkaStavu(
    podmienka,
    (id, ak, sMiestnostou) => {
      if (!ma(id)) return false
      if (ak === undefined && !sMiestnostou) return true
      const dl = vsetky.find((x) => x.dlazdica.id === id)?.dlazdica as Dlazdica
      const volby = { vlastneVolby: konfig.vlastneVolby ?? {} }
      return pridaneVyskyty(definicia, konfig, id).some((v) => (ak === undefined || platiPodmienkaVyskytu(ak, hodnotyVyskytu(volby, dl, v))) && (!sMiestnostou || maMiestnost(v)))
    },
    (k) => vsetky.some((x) => x.krok.id === k && ma(x.dlazdica.id)),
  )
}

/**
 * Výskyt má miestnosť alebo vlastné množstvo (`PodmienkaStavu.sMiestnostou` – odporúčanie podložky a líšt sa bez podlahy
 * s miestnosťou neukáže): kód miestnosti, kus v miestnosti alebo vlastné množstvo.
 */
export function maMiestnost(v: Pick<Vyskyt, 'miestnosti' | 'vlastne' | 'rozmiestnenie'> & Partial<Pick<Vyskyt, 'plochy'>>): boolean {
  return v.vlastne !== null || v.miestnosti.length > 0 || Object.keys(v.rozmiestnenie?.miestnosti ?? {}).length > 0 || (v.plochy?.length ?? 0) > 0
}

// ---------------------------------------------------------------------------------------------------------------
// Výskyty
// ---------------------------------------------------------------------------------------------------------------

/** Kusy dlaždíc so značkou (pravidlo `kusyDlazdic`): počet a rozpis po dlaždiciach. */
type KusyZnacky = NonNullable<SucastVyskytu['zDlazdic']>

type Kontext = {
  vstup: VstupGenerovania
  veliciny: Map<string, VelicinyMiestnosti>
  poradie: Map<string, number>
  /** práce zdrojov (iba závislá definícia; inak prázdne) */
  prace: PraceZdrojov
  /**
   * značka (a podmienka `ak` pravidla – `klucZnacky`) → kusy dlaždíc so značkou (predpočítané z pripravených výskytov
   * pred výrobou riadkov)
   */
  znacky: Map<string, Omit<KusyZnacky, 'tvary'>>
  /**
   * značka → súčet riadkov súčastí so značkou z prvého prechodu (pravidlá `zRiadkov`); null = prvý prechod – súčasti
   * so `zRiadkov` sa odložia (množstvo 0, riadok nevznikne)
   */
  riadkove: Map<string, Omit<KusyZnacky, 'tvary'>> | null
}

/** Pripravený výskyt: hodnoty parametrov, miestnosti a hrubé hodnoty členov po miestnostiach. */
type Pripraveny = {
  x: DlazdicaVKroku
  vyskyt: Vyskyt
  hodnoty: HodnotyVyskytu
  /** kódy existujúcich miestností výskytu v poradí verzie (bez duplicít); kusy po miestnostiach = miestnosti s kusmi */
  miestnosti: string[]
  /** platné členy plochy (podmienka) */
  cleny: ClenPlochy[]
  /** miestnosť → člen → hrubá hodnota */
  hrube: Map<string, Map<Id, Desatinne>>
  /** iba zdroj `kusyVMiestnostiach`: kusy výskytu po miestnostiach a „Inde“ */
  kusy: KusyVyskytu | null
  /** iba zdroj `plochyPrace`: vybrané existujúce plochy (výskyty práce zdroja v jeho poradí) a počet zaniknutých */
  plochy?: { vybrane: VyskytPrace[]; zanikle: number }
}

function miestnostiVyskytu(k: Kontext, vyskyt: Vyskyt): string[] {
  return [...new Set(vyskyt.miestnosti)]
    .filter((kod) => k.poradie.has(kod))
    .sort((a, b) => (k.poradie.get(a) as number) - (k.poradie.get(b) as number))
}

/** Vstupy veličiny člena: výška obkladu (parameter typu výška), dĺžka steny (parameter typu číslo). */
function vstupClena(c: ClenPlochy, hodnoty: HodnotyVyskytu): { vyskaObkladu?: Cislo | null; dlzkaSteny?: Cislo | null } {
  if (c.parameter === null) return {}
  const h = hodnoty[c.parameter]
  if (h?.typ === 'volba') return { vyskaObkladu: (h.volba as VolbaVysky | null)?.vyska ?? null }
  if (h?.typ === 'cislo') return { dlzkaSteny: h.hodnota }
  return {}
}

function priprav(k: Kontext, x: DlazdicaVKroku, vyskyt: Vyskyt): Pripraveny | ChybaGenerovania {
  const dl = x.dlazdica
  const hodnoty = hodnotyVyskytu(k.vstup.konfig, dl, vyskyt)
  for (const p of dl.parametre) {
    if (!jeParameterSVolbami(p) || !jeViditelny(p, hodnoty)) continue
    // nezvolená voľba parametra bez predvolenej (nič predoznačené): výskyt sa ráta, cena podľa voľby je bez položky
    if (p.typ === 'cena' && p.bezPredvolenej === true && !Object.hasOwn(vyskyt.parametre, p.id)) continue
    if ((hodnoty[p.id] as { volba: Volba | null }).volba === null) {
      return {
        kod: 'neznamaVolba',
        dlazdica: dl.id,
        vyskyt: vyskyt.id,
        sprava: `Výskyt dlaždice „${dl.nazov}“ má neznámu voľbu parametra „${p.nazov}“ – riadok sa nevyrobí.`,
      }
    }
  }
  const kusy = dl.mnozstvo.druh === 'kusyVMiestnostiach' ? kusyVyskytu(vyskyt, k.vstup.miestnosti) : null
  // plochy práce (U1): vybrané výskyty práce zdroja, ktoré spĺňajú `ak`; miestnosti = zjednotenie ich miestností
  const plochy = dl.mnozstvo.druh === 'plochyPrace' ? plochyVyskytu(k, dl.mnozstvo, vyskyt) : undefined
  const miestnosti = kusy
    ? kusy.podla.map(([kod]) => kod)
    : dl.mnozstvo.druh === 'miestnosti' && vyskyt.vlastne === null
      ? miestnostiVyskytu(k, vyskyt)
      : plochy && vyskyt.vlastne === null
        ? miestnostiVyskytu(k, { ...vyskyt, miestnosti: plochy.vybrane.flatMap((p) => p.miestnosti) })
        : []
  const cleny = dl.mnozstvo.druh === 'miestnosti' ? dl.mnozstvo.cleny.filter((c) => c.podmienka === null || platiPodmienkaVyskytu(c.podmienka, hodnoty)) : []
  const hrube = new Map<string, Map<Id, Desatinne>>()
  for (const kod of miestnosti) {
    const v = k.veliciny.get(kod) as VelicinyMiestnosti
    hrube.set(kod, new Map(cleny.map((c) => [c.id, hodnotaVeliciny(v, c.velicina, k.vstup.vypocet, vstupClena(c, hodnoty))])))
  }
  return plochy ? { x, vyskyt, hodnoty, miestnosti, cleny, hrube, kusy, plochy } : { x, vyskyt, hodnoty, miestnosti, cleny, hrube, kusy }
}

/** Vybrané plochy výskytu (`Vyskyt.plochy`) medzi prácami zdroja, ktoré spĺňajú `ak` (poradie zdroja), a zaniknuté id. */
function plochyVyskytu(k: Kontext, z: Extract<ZdrojMnozstva, { druh: 'plochyPrace' }>, vyskyt: Vyskyt): NonNullable<Pripraveny['plochy']> {
  const prace = praceZPrace(z, k.prace)
  const ids = new Set(vyskyt.plochy ?? [])
  const vybrane = prace.filter((p) => ids.has(p.vyskyt))
  return { vybrane, zanikle: ids.size - vybrane.length }
}

/** Hrubá plocha výskytu v miestnosti cez vybrané členy (na odpočet). */
function hrubaPlocha(y: Pripraveny, kod: string, cleny: readonly Id[]): Desatinne {
  const m = y.hrube.get(kod)
  if (!m) return NULA
  return cleny.reduce((s, c) => s.plus(m.get(c) ?? NULA), NULA)
}

type Mnozstva = {
  q: Desatinne
  /** člen → čistá hodnota (po odpočtoch) */
  cleny: Map<Id, Desatinne>
  rozpis: RozpisMiestnosti[]
  /** počet miestností výskytu (pre pravidlo `pocetMiestnosti`) */
  pocet: number
  /** rezerva výskytu (zdroj miestnosti s parametrom typu rezerva): percento a súčet miestností pred rezervou */
  rezerva?: { percento: Cislo; zaklad: Cislo }
  /** odvodené `pocetMiestnosti`: návrh podľa miestností (aj pri vlastnom množstve) */
  navrh?: Desatinne
  /** odvodené množstvo s `Vyskyt.vynechane`: vynechané existujúce miestnosti zjednotenia */
  vynechane?: RozpisMiestnosti[]
  /** balenie víťaznej voľby ceny (J-N1-2): veľkosť, počet balení a množstvo pred zaokrúhlením */
  balenie?: NonNullable<VysledokVyskytu['balenie']>
}

function mnozstvoZMiestnosti(k: Kontext, p: Pripraveny, vsetky: readonly Pripraveny[]): Mnozstva {
  const dl = p.x.dlazdica
  const cleny = new Map<Id, Desatinne>(p.cleny.map((c) => [c.id, NULA]))
  const rozpis: RozpisMiestnosti[] = []
  let q = NULA
  for (const kod of p.miestnosti) {
    const hrube = p.hrube.get(kod) as Map<Id, Desatinne>
    const odpocty: OdpocetVMiestnosti[] = []
    let hruba = NULA
    let cista = NULA
    for (const c of p.cleny) {
      let zvysok = hrube.get(c.id) as Desatinne
      hruba = hruba.plus(zvysok)
      for (const o of dl.odpocty) {
        if (o.clen !== c.id || (o.ak !== null && !platiPodmienkaVyskytu(o.ak, p.hodnoty))) continue
        let suma = NULA
        for (const y of vsetky) {
          if (y === p || y.x.dlazdica.id !== o.odcitaj.dlazdica || y.vyskyt.vlastne !== null) continue
          if (o.odcitaj.ak !== null && !platiPodmienkaVyskytu(o.odcitaj.ak, y.hodnoty)) continue
          suma = suma.plus(hrubaPlocha(y, kod, o.odcitaj.cleny))
        }
        const odpocet = D.min(zvysok, suma)
        if (odpocet.gt(0)) {
          odpocty.push({ popis: o.popis, hodnota: cislo(odpocet) })
          zvysok = zvysok.minus(odpocet)
        }
      }
      cleny.set(c.id, (cleny.get(c.id) as Desatinne).plus(zvysok))
      cista = cista.plus(zvysok)
    }
    q = q.plus(cista)
    const v = k.veliciny.get(kod) as VelicinyMiestnosti
    rozpis.push({ kod, nazov: v.nazov, hodnota: cislo(cista), hruba: cislo(hruba), odpocty, chybaRozmer: v.chybaRozmer })
  }
  return { q, cleny, rozpis, pocet: p.miestnosti.length }
}

/**
 * Odvodené množstvo z miestností aktívnych výskytov zdrojovej dlaždice (a dlaždíc `aj` – J-N1-3) bez vlastného
 * množstva (zjednotenie bez vynechaných miestností výskytu): obvod (silikón 01), obvod bez dverí (soklové lišty 05),
 * počet dverí (lišta pri dverách 09) alebo počet miestností − `menej` (prechodové lišty – `navrh`, aj pri vlastnom
 * množstve výskytu). Pri zdroji z plôch práce sú miestnosti výskytu miestnosti jeho plôch. Vlastné množstvo výskytu
 * nahradí výpočet.
 */
function mnozstvoOdvodene(k: Kontext, zdroj: Extract<ZdrojMnozstva, { druh: 'odvodene' }>, p: Pripraveny, vsetky: readonly Pripraveny[]): Mnozstva {
  const zdrojove = new Set([zdroj.zDlazdice, ...(zdroj.aj ?? [])])
  const vyskyty = vsetky.filter((y) => zdrojove.has(y.x.dlazdica.id) && !y.x.vlastna && y.vyskyt.vlastne === null).map((y) => ({ kody: y.miestnosti }))
  const pocetMiestnosti = zdroj.velicina === 'pocetMiestnosti'
  const riadok = (kod: string): RozpisMiestnosti => {
    const v = k.veliciny.get(kod) as VelicinyMiestnosti
    const h = pocetMiestnosti ? '1' : zdroj.velicina === 'dvere' ? String(v.dvere) : v[zdroj.velicina as 'obvod' | 'obvodBezDveri']
    return { kod, nazov: v.nazov, hodnota: h, hruba: h, odpocty: [], chybaRozmer: v.chybaRozmer }
  }
  const kody = kodyOdvodene(vyskyty, k.poradie, p.vyskyt.vynechane)
  let q = NULA
  const rozpis = kody.map((kod) => {
    const r = riadok(kod)
    q = q.plus(r.hodnota)
    return r
  })
  const out: Mnozstva = { q, cleny: new Map(), rozpis, pocet: kody.length }
  if (pocetMiestnosti) {
    out.navrh = D.max(q.minus(d(zdroj.menej ?? '0')), NULA)
    out.q = out.navrh
  }
  if (p.vyskyt.vlastne !== null) Object.assign(out, { q: r2(d(p.vyskyt.vlastne)), rozpis: [], pocet: 0 })
  const vynechane = p.vyskyt.vynechane
  // prázdne pole = bez vynechania (kanonický tvar ho zahodí – výsledok musí byť ten istý)
  if (vynechane !== undefined && vynechane.length > 0) out.vynechane = kodyOdvodene(vyskyty, k.poradie).filter((kod) => vynechane.includes(kod)).map(riadok)
  return out
}

/** Percento rezervy výskytu: prvý viditeľný parameter typu rezerva dlaždice (jeho voľba je známa – `priprav`), inak null. */
function rezervaVyskytu(dl: Dlazdica, hodnoty: HodnotyVyskytu): Cislo | null {
  const p = dl.parametre.find((x) => x.typ === 'rezerva' && jeViditelny(x, hodnoty))
  return p === undefined ? null : cislo(d((zvolenaVolba(hodnoty, p.id) as VolbaPriplatku).percento))
}

const kladne = (x: Desatinne) => (x.isNeg() ? NULA : x)

/**
 * Celé balenia (J-N1-2): pri víťaznej voľbe ceny (aj vlastnej) s `balenie > 0` q = ⌈q ÷ b⌉ × b (q už s rezervou, na
 * 2 desatinné miesta); bez balenia q bez zmeny. Iba zdroj z miestností a z plôch práce bez vlastného množstva.
 */
function sBalenim(m: Mnozstva, p: Pripraveny, konfig: KonfigModulu): Mnozstva {
  const b = volbaVyskytu(p.x.dlazdica, p.hodnoty, konfig)?.balenie
  if (b === undefined || !d(b).gt(0)) return m
  const pred = r2(kladne(m.q))
  const pocet = pred.div(d(b)).toDecimalPlaces(0, D.ROUND_CEIL)
  return { ...m, q: pocet.times(d(b)), balenie: { balenie: cislo(d(b)), pocet: cislo(pocet), pred: cislo(pred) } }
}

function rozmerVyskytu(k: Kontext, dl: Dlazdica, vyskyt: Vyskyt): { dlzka: Cislo; vyska: Cislo } {
  if (vyskyt.rozmer) return { dlzka: cislo(d(vyskyt.rozmer.dlzka)), vyska: cislo(d(vyskyt.rozmer.vyska)) }
  const zdroj = dl.mnozstvo as Extract<Dlazdica['mnozstvo'], { druh: 'rozmer' }>
  return { dlzka: cislo(d(zdroj.dlzka)), vyska: najcastejsiaVyska(k.vstup.miestnosti, k.vstup.vypocet) }
}

/** Hlavné množstvo výskytu a rozpis. */
function mnozstvoVyskytu(k: Kontext, p: Pripraveny, vsetky: readonly Pripraveny[]): Mnozstva & { rozmer: { dlzka: Cislo; vyska: Cislo } | null } {
  const zdroj = p.x.dlazdica.mnozstvo
  const v = p.vyskyt
  const bez = (q: Desatinne): Mnozstva => ({ q, cleny: new Map(), rozpis: [], pocet: 0 })
  switch (zdroj.druh) {
    case 'kusy':
      return { ...bez(d(v.kusy ?? zdroj.predvolene).toDecimalPlaces(0, D.ROUND_HALF_UP)), rozmer: null }
    case 'vypinac':
      return { ...bez(JEDNA), rozmer: null }
    case 'rucne':
      return { ...bez(r2(d(v.vlastne ?? zdroj.predvolene))), rozmer: null }
    case 'rozmer': {
      const rozmer = rozmerVyskytu(k, p.x.dlazdica, v)
      return { ...bez(r2(d(rozmer.dlzka).times(rozmer.vyska))), rozmer }
    }
    case 'odvodene':
      return { ...mnozstvoOdvodene(k, zdroj, p, vsetky), rozmer: null }
    case 'plochyPrace': {
      // plochy práce (J-N1-1): vlastné množstvo = presne zadané; inak r2(Σ m² plôch) → rezerva výskytu → celé balenia
      if (v.vlastne !== null) return { ...bez(r2(d(v.vlastne))), rozmer: null }
      const sucet = r2((p.plochy as NonNullable<Pripraveny['plochy']>).vybrane.reduce((s, x) => s.plus(d(x.mnozstvo)), NULA))
      const m: Mnozstva = { q: sucet, cleny: new Map(), rozpis: [], pocet: p.miestnosti.length }
      const r = rezervaVyskytu(p.x.dlazdica, p.hodnoty)
      if (r === null) return { ...sBalenim(m, p, k.vstup.konfig), rozmer: null }
      return { ...sBalenim({ ...m, q: r2(sucet.times(JEDNA.plus(d(r).div(STO)))), rezerva: { percento: r, zaklad: cislo(sucet) } }, p, k.vstup.konfig), rozmer: null }
    }
    case 'miestnosti': {
      if (v.vlastne === null) {
        // rezerva výskytu (05): hlavné množstvo r2(Σ × (1 + r)); rozpis po miestnostiach ostáva bez rezervy
        const m = mnozstvoZMiestnosti(k, p, vsetky)
        const r = rezervaVyskytu(p.x.dlazdica, p.hodnoty)
        if (r === null) return { ...sBalenim(m, p, k.vstup.konfig), rozmer: null }
        return { ...sBalenim({ ...m, q: r2(m.q.times(JEDNA.plus(d(r).div(STO)))), rezerva: { percento: r, zaklad: cislo(m.q) } }, p, k.vstup.konfig), rozmer: null }
      }
      const q = r2(d(v.vlastne))
      const prvy = zdroj.cleny[0]
      return { q, cleny: new Map(prvy ? [[prvy.id, q]] : []), rozpis: [], pocet: 0, rozmer: null }
    }
    case 'zPrace':
      // skupina materiálu: súčet množstiev prác (iba na zobrazenie a odhad, hlavný riadok nevznikne)
      return { ...bez(r2(praceZPrace(zdroj, k.prace).reduce((s, x) => s.plus(x.mnozstvo), NULA))), rozmer: null }
    case 'kusyVMiestnostiach': {
      // všetky kusy (aj zo zaniknutých miestností – nič sa nestratí); rozpis za existujúce miestnosti
      const kusy = p.kusy as KusyVyskytu
      const rozpis: RozpisMiestnosti[] = kusy.podla.map(([kod, n]) => ({ kod, nazov: (k.veliciny.get(kod) as VelicinyMiestnosti).nazov, hodnota: n, hruba: n, odpocty: [], chybaRozmer: false }))
      return { q: d(kusy.spolu), cleny: new Map(), rozpis, pocet: kusy.podla.length, rozmer: null }
    }
  }
}

/** Množstvo súčasti podľa pravidla (bez ručného prepisu). */
function mnozstvoSucasti(k: Kontext, p: Pripraveny, s: Dlazdica['sucasti'][number], m: Mnozstva): Desatinne {
  const vlastne = p.vyskyt.vlastne !== null
  const pravidlo = s.mnozstvo
  const stav = p.vyskyt.sucasti[s.id]
  switch (pravidlo.druh) {
    case 'hlavne': {
      const q = zakladHlavneho(s, stav, m.q, p.hodnoty)
      return pravidlo.rezerva === undefined && pravidlo.delitel === undefined ? q : vypocetZHlavneho(s, stav, q).q
    }
    case 'kusyDlazdic': {
      const n = d(znackaPravidla(k, pravidlo).pocet)
      // deliteľ: počet ⌈N ÷ d⌉ nahor na celé (jeden istič na každé 4 zásuvky)
      return pravidlo.delitel === undefined ? n : n.div(d(delitelSucasti(s, stav) as Cislo)).toDecimalPlaces(0, D.ROUND_CEIL)
    }
    case 'cleny':
      return pravidlo.cleny.reduce((sum, c) => sum.plus(m.cleny.get(c) ?? NULA), NULA)
    case 'miestnosti': {
      const zdroj = p.x.dlazdica.mnozstvo
      if (vlastne) {
        return zdroj.druh === 'miestnosti' && zdroj.odhadPriVlastnom === 'stvorec' ? m.q.sqrt().times(4).toDecimalPlaces(0, D.ROUND_HALF_UP) : NULA
      }
      return p.miestnosti.reduce((sum, kod) => sum.plus(hodnotaVeliciny(k.veliciny.get(kod) as VelicinyMiestnosti, pravidlo.velicina, k.vstup.vypocet)), NULA)
    }
    case 'pocetMiestnosti':
      return d(pravidlo.koeficient).times(vlastne ? 1 : m.pocet)
    case 'pevne':
      return d(pravidlo.mnozstvo)
    case 'spotreba':
      // spotreba patrí iba do skupiny materiálu (overDefiniciu) – mimo skupiny nič
      return NULA
  }
}

/** Kľúč predpočítaných kusov pravidla `kusyDlazdic`: značka, pri podmienke `ak` aj podmienka (dve pravidlá sa neprepíšu). */
function klucZnacky(pravidlo: { znacka: string; ak?: PodmienkaVyskytu }): string {
  return pravidlo.ak === undefined ? pravidlo.znacka : `${pravidlo.znacka}\u0000${JSON.stringify(pravidlo.ak)}`
}

/** N pravidla `kusyDlazdic`: kusy dlaždíc so značkou, pri `zRiadkov` súčet riadkov so značkou (prvý prechod = 0). */
function znackaPravidla(k: Kontext, pravidlo: Extract<PravidloSucasti, { druh: 'kusyDlazdic' }>): Omit<KusyZnacky, 'tvary'> {
  if (pravidlo.zRiadkov) return k.riadkove?.get(pravidlo.znacka) ?? { pocet: '0', dlazdice: [] }
  return k.znacky.get(klucZnacky(pravidlo)) as Omit<KusyZnacky, 'tvary'>
}

/**
 * Číslo pravidla súčasti (docs/KONFIGURATOR-PODLAHA.md §2.3): `krat`, `rezerva` alebo `delitel` pravidla `hlavne`
 * a `delitel` pravidla `kusyDlazdic` – prepis v zákazke (`StavSucasti`, iba upraviteľná súčasť) → definícia; pravidlo bez
 * toho čísla = null.
 */
export function cisloSucasti(s: Pick<Sucast, 'mnozstvo' | 'upravitelna'>, stav: StavSucasti | undefined, pole: 'krat' | 'rezerva' | 'delitel'): Cislo | null {
  const m = s.mnozstvo
  const povodne = m.druh === 'hlavne' ? m[pole] : m.druh === 'kusyDlazdic' && pole === 'delitel' ? m.delitel : undefined
  if (povodne === undefined) return null
  return (s.upravitelna ? stav?.[pole] : undefined) ?? povodne
}

/**
 * Pravidlo `hlavne` s rezervou alebo deliteľom (soklové lišty): základ (hlavné × krat) → r2(× (1 + rezerva ÷ 100)) →
 * ⌈÷ deliteľ⌉ (celé, nahor); poradie zaokrúhlení je záväzné (docs/KONFIGURATOR-PODLAHA.md §2.3). Vráti množstvo a výpočet.
 */
function vypocetZHlavneho(s: Sucast, stav: StavSucasti | undefined, zaklad: Desatinne): { q: Desatinne; vypocet: NonNullable<SucastVyskytu['zHlavneho']> } {
  const pravidlo = s.mnozstvo as Extract<PravidloSucasti, { druh: 'hlavne' }>
  const vypocet: NonNullable<SucastVyskytu['zHlavneho']> = { zaklad: cislo(zaklad), sRezervou: cislo(zaklad) }
  let q = zaklad
  if (pravidlo.rezerva !== undefined) {
    const r = cisloSucasti(s, stav, 'rezerva') as Cislo
    q = r2(q.times(JEDNA.plus(d(r).div(STO))))
    vypocet.sRezervou = cislo(q)
    vypocet.rezerva = cisloPravidla(r, pravidlo.rezerva, 'hodnota')
  }
  if (pravidlo.delitel !== undefined) {
    const delitel = cisloSucasti(s, stav, 'delitel') as Cislo
    q = q.div(d(delitel)).toDecimalPlaces(0, D.ROUND_CEIL)
    vypocet.delitel = cisloPravidla(delitel, pravidlo.delitel, 'hodnota')
  }
  return { q, vypocet }
}

/**
 * Číselný parameter násobku súčasti (`hlavne.zParametra`, J-N2-1 = J-N5-3): hodnota parametra typu číslo výskytu (aj
 * skrytého – súčasť skryje jej podmienka); súčasť bez neho alebo parameter, ktorý nie je číslo, = null.
 */
export function parameterNasobku(s: Pick<Sucast, 'mnozstvo'>, dl: Pick<Dlazdica, 'parametre'>, hodnoty: HodnotyVyskytu): NonNullable<SucastVyskytu['zParametra']> | null {
  if (s.mnozstvo.druh !== 'hlavne' || s.mnozstvo.zParametra === undefined) return null
  const id = s.mnozstvo.zParametra
  const p = dl.parametre.find((x) => x.id === id)
  const h = hodnoty[id]
  if (p?.typ !== 'cislo' || h?.typ !== 'cislo') return null
  return { parameter: id, nazov: p.nazov, hodnota: cislo(d(h.hodnota)), jednotka: p.jednotka }
}

/**
 * Základ pravidla `hlavne`: hlavné množstvo × množstvo na kus (`krat`, prepis v zákazke) × číselný parameter
 * (`zParametra`); bez nich hlavné množstvo (výstup 01 – 05 bez zmeny).
 */
function zakladHlavneho(s: Sucast, stav: StavSucasti | undefined, q: Desatinne, hodnoty: HodnotyVyskytu): Desatinne {
  const pravidlo = s.mnozstvo as Extract<PravidloSucasti, { druh: 'hlavne' }>
  let out = pravidlo.krat === undefined ? q : q.times(d(kratSucasti(s, stav) as Cislo))
  if (pravidlo.zParametra !== undefined) {
    const h = hodnoty[pravidlo.zParametra]
    out = out.times(h?.typ === 'cislo' ? d(h.hodnota) : NULA)
  }
  return out
}

/**
 * Množstvo na kus súčasti s `hlavne.krat` (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §2.3): prepis v zákazke
 * (`StavSucasti.krat`, iba upraviteľná súčasť) → definícia; súčasť bez `krat` = null.
 */
export function kratSucasti(s: Pick<Sucast, 'mnozstvo' | 'upravitelna'>, stav: StavSucasti | undefined): Cislo | null {
  if (s.mnozstvo.druh !== 'hlavne' || s.mnozstvo.krat === undefined) return null
  return s.upravitelna && stav?.krat !== undefined ? stav.krat : s.mnozstvo.krat
}

/** Deliteľ súčasti s `kusyDlazdic.delitel`: prepis v zákazke (`StavSucasti.delitel`, iba upraviteľná) → definícia; inak null. */
export function delitelSucasti(s: Pick<Sucast, 'mnozstvo' | 'upravitelna'>, stav: StavSucasti | undefined): Cislo | null {
  if (s.mnozstvo.druh !== 'kusyDlazdic' || s.mnozstvo.delitel === undefined) return null
  return s.upravitelna && stav?.delitel !== undefined ? stav.delitel : s.mnozstvo.delitel
}

/**
 * Súčasť má číslo pravidla upraviteľné v zákazke (`krat`, `rezerva` alebo `delitel`) – „upraviteľná“ potom neprepisuje
 * celé množstvo.
 */
function maCisloPravidla(s: Pick<Sucast, 'mnozstvo'>): boolean {
  const m = s.mnozstvo
  return (m.druh === 'hlavne' && (m.krat !== undefined || m.rezerva !== undefined || m.delitel !== undefined)) || (m.druh === 'kusyDlazdic' && m.delitel !== undefined)
}

/** Šablóna názvu má názov položky cenníka (`{ material: true }`). */
const maMaterial = (s: Sablona) => s.some((c) => typeof c === 'object' && 'material' in c)

/**
 * Údaje riadku: údaje položky cenníka (`udajeDoRiadku` definície) zo snímky a texty výskytu do údajov
 * (`ParameterText.udaj` – J-N5-1: neprázdny orezaný text viditeľného parametra prepíše pole, pri `sucasti` iba riadkom
 * týchto súčastí; `sucast` null = hlavný riadok); bez nich nič.
 */
function udajeRiadku(k: Kontext, katalog: Uuid | null, p?: Pripraveny, sucast: Id | null = null): { udaje?: Record<string, string> } {
  const u = k.vstup.definicia.udajeDoRiadku === true && katalog !== null ? k.vstup.konfig.ceny[katalog]?.udaje : undefined
  const out: Record<string, string> = u === undefined ? {} : { ...u }
  for (const par of p?.x.dlazdica.parametre ?? []) {
    if (par.typ !== 'text' || !par.udaj || !jeViditelny(par, (p as Pripraveny).hodnoty)) continue
    if (par.udaj.sucasti !== undefined && (sucast === null || !par.udaj.sucasti.includes(sucast))) continue
    const text = ((p as Pripraveny).hodnoty[par.id] as Extract<ZvolenaHodnota, { typ: 'text' }>).hodnota.trim()
    if (text !== '') out[par.udaj.pole] = text
  }
  return Object.keys(out).length > 0 ? { udaje: out } : {}
}

function sekciaRiadku(x: DlazdicaVKroku, sekciaSucasti: string | null = null): string {
  return sekciaSucasti ?? x.dlazdica.sekcia ?? x.krok.sekcia
}

/** Farba vzorky výskytu: prvý viditeľný parameter typu farba. */
function vzorkaVyskytu(p: Pripraveny): string | null {
  for (const par of p.x.dlazdica.parametre) {
    const h = p.hodnoty[par.id]
    if (h?.typ === 'farba' && jeViditelny(par, p.hodnoty)) return h.hodnota
  }
  return null
}

const MAX_PREDMET = 500

function vyrobVyskyt(k: Kontext, p: Pripraveny, vsetky: readonly Pripraveny[]): { riadky: GenerovanyRiadok[]; vysledok: VysledokVyskytu } {
  const { x, vyskyt, hodnoty } = p
  const dl = x.dlazdica
  const konfig = k.vstup.konfig
  const m = mnozstvoVyskytu(k, p, vsetky)
  if (dl.mnozstvo.druh === 'zPrace') return vyrobSkupinu(k, p, m, dl.mnozstvo)
  const q0 = r2(kladne(m.q))
  const nazvyMiestnosti = p.miestnosti.map((kod) => (k.veliciny.get(kod) as VelicinyMiestnosti).nazov)
  const kontextNazvu: KontextNazvu = {
    dlazdica: dl,
    hodnoty,
    texty: k.vstup.definicia.texty,
    miestnosti: p.kusy
      ? { nazvy: nazvyMiestnosti, pocetVsetkych: k.vstup.miestnosti.length, vlastne: false, pocty: p.kusy.podla.map(([, n]) => Number(n)), inde: Number(p.kusy.inde) }
      : dl.mnozstvo.druh === 'miestnosti' || dl.mnozstvo.druh === 'plochyPrace'
        ? { nazvy: nazvyMiestnosti, pocetVsetkych: k.vstup.miestnosti.length, vlastne: vyskyt.vlastne !== null }
        : null,
    rozmer: m.rozmer,
  }
  const cena = cenaVyskytu(dl, hodnoty, konfig, x.vlastna, k.vstup.definicia.prepisPodlaPolozky === true)
  // predaj z cenníka (04 – 18) a cenník ako nákup (kolo k25) – rozhoduje definícia
  const rezimCeny = k.vstup.definicia
  const vzorka = vzorkaVyskytu(p)
  const riadky: GenerovanyRiadok[] = []
  const zaklad = { krok: x.krok.id, dlazdica: dl.id, vyskyt: vyskyt.id }
  // hlavný riadok sa neráta („podlahu kupuje klient“) – výskyt a všetko, čo sa z neho ráta, ostáva (05)
  const hlavnyVypnuty = vyskyt.hlavnyVypnuty === true && !dl.bezHlavnehoRiadku
  // dlaždica bez hlavného riadku (vec 03, Rozvody): všetky riadky sú súčasti
  if (!dl.bezHlavnehoRiadku && q0.gt(0) && !hlavnyVypnuty) {
    // názov položky cenníka v riadku (`{ material: true }`, 05): snímka → víťazná voľba ceny → názov dlaždice
    const nazovHl = maMaterial(dl.nazovRiadku)
      ? { ...kontextNazvu, material: (cena.katalog === null ? undefined : konfig.ceny[cena.katalog]?.nazov) ?? volbaVyskytu(dl, hodnoty, konfig)?.nazov ?? dl.nazov }
      : kontextNazvu
    riadky.push({
      konfigKluc: `${vyskyt.id}:hl`,
      sekcia: sekciaRiadku(x),
      ...zaklad,
      sucast: null,
      predmet: nazovZoSablony(dl.nazovRiadku, nazovHl).slice(0, MAX_PREDMET),
      mj: dl.mj,
      mnozstvo: cislo(q0),
      ...poliaCeny(cena.katalog, cena.prepis, konfig, d(cena.koeficient), rezimCeny),
      katalogPolozkaId: cena.katalog,
      vzorka,
      ...udajeRiadku(k, cena.katalog, p),
    })
  }
  const sucasti: SucastVyskytu[] = []
  for (const s of dl.sucasti) {
    const stav = vyskyt.sucasti[s.id] ?? {}
    const zapnuta = stav.zapnuta ?? s.zapnuta
    // súčasť iba pri voľbe (podmienka nad vlastným výskytom); neuplatnená ostane v zozname, riadok nevznikne
    const uplatnena = s.podmienka == null || platiPodmienkaVyskytu(s.podmienka, hodnoty)
    // pri čísle pravidla (`krat`, `delitel`) sa v zákazke mení to číslo, nie celé množstvo (§2.3 R4)
    const rucne = s.upravitelna && stav.mnozstvo !== undefined && !maCisloPravidla(s)
    const q = r2(kladne(rucne ? d(stav.mnozstvo as Cislo) : mnozstvoSucasti(k, p, s, m)))
    const { katalog, kluc: klucCeny, vlastna } = cenaSucasti(k.vstup.definicia, dl, s, hodnoty)
    const prepis = konfig.prepisyCien[klucCeny] ?? null
    const konfigKluc = `${vyskyt.id}:${s.id}`
    const mj = s.mj ?? dl.mj
    const sucast: SucastVyskytu = {
      id: s.id,
      nazov: s.nazov,
      konfigKluc,
      zapnuta,
      mnozstvo: cislo(q),
      mj,
      upravitelna: s.upravitelna,
      rucne,
      klucCeny,
      zdrojCeny: zdrojCeny(katalog, prepis, vlastna, konfig),
      katalog,
    }
    if (s.podmienka != null) sucast.uplatnena = uplatnena
    if (s.mnozstvo.druh === 'kusyDlazdic') sucast.zDlazdic = kusyZnacky(k, s.mnozstvo, s, stav)
    // „4 m na kus“ – upraviteľné množstvo na kus (štítok „upravené · pôvodne 4“)
    const krat = s.upravitelna ? kratSucasti(s, stav) : null
    if (krat !== null) sucast.naKus = cisloPravidla(krat, (s.mnozstvo as { krat: Cislo }).krat, 'krat')
    // „20 ks – obvod 43,60 m + [5] % · lišta má [2,4] m“ (05)
    if (s.mnozstvo.druh === 'hlavne' && (s.mnozstvo.rezerva !== undefined || s.mnozstvo.delitel !== undefined)) {
      sucast.zHlavneho = vypocetZHlavneho(s, stav, zakladHlavneho(s, stav, m.q, hodnoty)).vypocet
    }
    // „5 m trasy na kus“ (J-N2-1 = J-N5-3)
    const nasobok = parameterNasobku(s, dl, hodnoty)
    if (nasobok !== null) sucast.zParametra = nasobok
    sucasti.push(sucast)
    if (!uplatnena || !zapnuta || !q.gt(0)) continue
    // názov položky cenníka (05): snímka → voľba parametra ceny súčasti → názov súčasti
    const nazovSucasti = maMaterial(s.nazovRiadku)
      ? { ...kontextNazvu, material: (katalog === null ? undefined : konfig.ceny[katalog]?.nazov) ?? (s.cena.druh === 'podlaParametra' ? zvolenaVolba(hodnoty, s.cena.parameter)?.nazov : undefined) ?? s.nazov }
      : kontextNazvu
    riadky.push({
      konfigKluc,
      sekcia: sekciaRiadku(x, s.sekcia),
      ...zaklad,
      sucast: s.id,
      predmet: nazovZoSablony(s.nazovRiadku, nazovSucasti).slice(0, MAX_PREDMET),
      mj,
      mnozstvo: cislo(q),
      ...poliaCeny(katalog, prepis, konfig, JEDNA, rezimCeny),
      katalogPolozkaId: katalog,
      vzorka: null,
      ...udajeRiadku(k, katalog, p, s.id),
    })
  }
  const vysledok: VysledokVyskytu = {
    vyskyt: vyskyt.id,
    dlazdica: dl.id,
    krok: x.krok.id,
    mnozstvo: cislo(q0),
    mj: dl.mj,
    vlastne: vyskyt.vlastne !== null && (dl.mnozstvo.druh === 'miestnosti' || dl.mnozstvo.druh === 'odvodene' || dl.mnozstvo.druh === 'plochyPrace'),
    miestnosti: m.rozpis,
    rozmer: m.rozmer,
    cena,
    sucasti,
    kratko: kratkyPopis(kontextNazvu),
    vzorka,
    riadky: riadky.map((r) => r.konfigKluc),
  }
  if (p.kusy) vysledok.inde = { kusy: p.kusy.inde, zOdobratych: p.kusy.zOdobratych }
  // 05: rezerva výskytu, živý návrh, vynechané miestnosti, vypnutý hlavný riadok
  if (m.rezerva) vysledok.rezerva = m.rezerva
  if (m.navrh !== undefined) vysledok.navrh = cislo(m.navrh)
  if (m.vynechane) vysledok.vynechane = m.vynechane
  if (hlavnyVypnuty) vysledok.hlavnyVypnuty = true
  // 09: celé balenia (J-N1-2), vybrané a zaniknuté plochy práce (J-N1-1)
  if (m.balenie) vysledok.balenie = m.balenie
  if (p.plochy) {
    vysledok.plochy = p.plochy.vybrane.map((x) => ({ vyskyt: x.vyskyt, kratko: x.kratko, mnozstvo: x.mnozstvo, mj: x.mj, miestnosti: [...x.miestnosti] }))
    if (p.plochy.zanikle > 0) vysledok.zanikle = p.plochy.zanikle
  }
  return { riadky, vysledok }
}

/** Číslo pravidla v zákazke: použité, z definície a či je upravené (iná hodnota než definícia). */
function cisloPravidla<K extends 'krat' | 'hodnota'>(hodnota: Cislo, povodne: Cislo, kluc: K): { [P in K]: Cislo } & { povodne: Cislo; upravene: boolean } {
  return { [kluc]: cislo(d(hodnota)), povodne: cislo(d(povodne)), upravene: !d(hodnota).eq(d(povodne)) } as { [P in K]: Cislo } & { povodne: Cislo; upravene: boolean }
}

/**
 * Kusy dlaždíc so značkou pre súčasť s pravidlom `kusyDlazdic` (veta „4 pripojenia – WC závesné 1 · Umývadlo 2“); pri
 * deliteli aj použitý deliteľ („7 ks – 1 na každé 4 zásuvky“), pri `zRiadkov` súčty riadkov so značkou po dlaždiciach.
 */
function kusyZnacky(k: Kontext, pravidlo: Extract<PravidloSucasti, { druh: 'kusyDlazdic' }>, s: Sucast, stav: StavSucasti): KusyZnacky {
  const z = znackaPravidla(k, pravidlo)
  const out: KusyZnacky = { pocet: z.pocet, tvary: [...pravidlo.tvary], dlazdice: z.dlazdice.map((x) => ({ ...x })) }
  if (pravidlo.delitel !== undefined) out.delitel = cisloPravidla(delitelSucasti(s, stav) as Cislo, pravidlo.delitel, 'hodnota')
  if (pravidlo.zRiadkov) out.zRiadkov = true
  // pravidlo s podmienkou (05): rozpis po výskytoch – aj tých, ktoré podmienku nespĺňajú
  if (z.vyskyty) out.vyskyty = z.vyskyty.map((x) => ({ ...x }))
  return out
}

/**
 * Skupina materiálu (docs/KONFIGURATOR-MATERIAL.md §3.2): riadky súčastí z vyhovujúcich výskytov práce zdroja, bez
 * hlavného riadku. Práca, ktorá v zákazke nie je, = stíšená skupina (všetky súčasti neuplatnené, žiadny riadok).
 */
function vyrobSkupinu(k: Kontext, p: Pripraveny, m: Mnozstva, z: ZdrojZPrace): { riadky: GenerovanyRiadok[]; vysledok: VysledokVyskytu } {
  const { x, vyskyt, hodnoty } = p
  const dl = x.dlazdica
  const konfig = k.vstup.konfig
  const prace = praceZPrace(z, k.prace)
  const existuje = prace.length > 0
  const zdrojovaDefinicia = (k.vstup.zdroje[z.modul] as ZdrojPrac).definicia
  const zdrojova = zdrojovaDefinicia === null ? null : najdiDlazdicu(zdrojovaDefinicia, z.dlazdica)
  const mj = zdrojova?.mj ?? dl.mj
  const rezerva = percentoRezervy(dl, hodnoty)
  const kontextNazvu: KontextNazvu = { dlazdica: dl, hodnoty, texty: k.vstup.definicia.texty, miestnosti: null, rozmer: null }
  const cena = cenaVyskytu(dl, hodnoty, konfig, x.vlastna, k.vstup.definicia.prepisPodlaPolozky === true)
  const riadky: GenerovanyRiadok[] = []
  const zaklad = { krok: x.krok.id, dlazdica: dl.id, vyskyt: vyskyt.id }
  const sucasti: SucastVyskytu[] = []
  for (const s of dl.sucasti) {
    const stav = vyskyt.sucasti[s.id] ?? {}
    const zapnuta = stav.zapnuta ?? s.zapnuta
    const vyhovujuce = vyhovujucePrace(s.ak, prace)
    // práca spĺňa `ak` a voľba skupiny spĺňa `podmienka` (variant)
    const uplatnena = vyhovujuce.length > 0 && (s.podmienka == null || platiPodmienkaVyskytu(s.podmienka, hodnoty))
    const rucne = s.upravitelna && stav.mnozstvo !== undefined
    const mjRiadku = s.mj ?? dl.mj
    const pravidlo = s.mnozstvo
    // zvolený variant spotreby (parameter typu cena tej istej dlaždice; hodnoty sú aj zo skrytých parametrov)
    const variantId = pravidlo.druh === 'spotreba' ? pravidlo.variant : null
    const hodnotaVariantu = variantId === null ? null : (hodnoty[variantId] as Extract<ZvolenaHodnota, { typ: 'volba' }>)
    const variant = (hodnotaVariantu?.volba ?? null) as VolbaCeny | null
    let vypocet: VypocetSpotreby | null = null
    let q: Desatinne
    if (pravidlo.druh === 'spotreba') {
      // neuplatnená súčasť (práca jej podmienku nespĺňa) sa nepočíta
      const prepis = stav.ako?.[klucAko(variant)] ?? null
      // miestnosti s rozmermi pre raster (kolo k25 R6)
      const miestnosti = pravidlo.zaklad.druh === 'raster' ? new Map(k.vstup.miestnosti.map((x) => [x.kod, x])) : undefined
      if (uplatnena) vypocet = vypocetSpotreby(pravidlo, vyhovujuce, { veliciny: k.veliciny, vypocet: k.vstup.vypocet, rezerva, variant, prepis, mj: mjRiadku, ...(miestnosti ? { miestnosti } : {}) })
      q = vypocet === null ? NULA : d(vypocet.mnozstvo)
    } else if (pravidlo.druh === 'hlavne') {
      q = vyhovujuce.reduce((sum, v) => sum.plus(v.mnozstvo), NULA)
      if (pravidlo.krat !== undefined) q = q.times(d(pravidlo.krat))
    } else {
      q = mnozstvoSucasti(k, p, s, m)
    }
    if (rucne) q = d(stav.mnozstvo as Cislo)
    q = r2(kladne(q))
    // ručný počet (počítadlo) nahradí výsledok výpočtu
    if (rucne && vypocet) vypocet = { ...vypocet, mnozstvo: cislo(q), rucne: true }
    // vlastný variant zákazky má cenu iba z prepisu pod kľúčom variantu (`vlastna`)
    const { katalog, kluc: klucCeny, vlastna: vlastnyVariant } = cenaSucasti(k.vstup.definicia, dl, s, hodnoty)
    const prepis = konfig.prepisyCien[klucCeny] ?? null
    const konfigKluc = `${vyskyt.id}:${s.id}`
    sucasti.push({
      id: s.id,
      nazov: s.nazov,
      konfigKluc,
      zapnuta,
      mnozstvo: cislo(q),
      mj: mjRiadku,
      upravitelna: s.upravitelna,
      rucne,
      klucCeny,
      zdrojCeny: zdrojCeny(katalog, prepis, vlastnyVariant, konfig),
      katalog,
      uplatnena,
      vypocet,
    })
    if (!uplatnena || !zapnuta || !q.gt(0)) continue
    const material = (katalog === null ? undefined : konfig.ceny[katalog]?.nazov) ?? variant?.nazov ?? s.nazov
    riadky.push({
      konfigKluc,
      sekcia: sekciaRiadku(x, s.sekcia),
      ...zaklad,
      sucast: s.id,
      predmet: nazovZoSablony(s.nazovRiadku, { ...kontextNazvu, material }).slice(0, MAX_PREDMET),
      mj: mjRiadku,
      mnozstvo: cislo(q),
      ...poliaCeny(katalog, prepis, konfig, JEDNA, k.vstup.definicia),
      katalogPolozkaId: katalog,
      vzorka: null,
      ...udajeRiadku(k, katalog),
    })
  }
  const q0 = cislo(m.q)
  return {
    riadky,
    vysledok: {
      vyskyt: vyskyt.id,
      dlazdica: dl.id,
      krok: x.krok.id,
      mnozstvo: q0,
      mj,
      vlastne: false,
      miestnosti: [],
      rozmer: null,
      cena,
      sucasti,
      kratko: kratkyPopis(kontextNazvu),
      vzorka: null,
      riadky: riadky.map((r) => r.konfigKluc),
      praca: { existuje, dlazdica: z.dlazdica, nazov: zdrojova?.nazov ?? dl.nazov, mnozstvo: q0, mj, vyskyty: prace.length },
      odporucane: odporucaniaSkupiny(dl, prace),
    },
  }
}

/**
 * Vygeneruje riadky modulu z volieb. Výskyt s chybou (neznáma voľba, duplicitné id) sa vynechá a chyba ide do `chyby`;
 * výskyt odkazujúci na miestnosť, ktorá už nie je, ju ticho vynechá (ako ukážka).
 */
export function generujModul(vstup: VstupGenerovania): VysledokGenerovania {
  const zdrojov = praceZdrojov(vstup.definicia, vstup.zdroje, vstup.miestnosti, vstup.vypocet)
  const k: Kontext = {
    vstup,
    veliciny: new Map(vstup.miestnosti.map((m) => [m.kod, velicinyMiestnosti(m, vstup.vypocet)])),
    poradie: new Map([...vstup.miestnosti].sort((a, b) => a.poradie - b.poradie).map((m, i) => [m.kod, i])),
    prace: zdrojov.prace,
    znacky: new Map(),
    riadkove: null,
  }
  const { definicia, konfig } = vstup
  const chyby: ChybaGenerovania[] = []
  const vsetky = dlazdiceModulu(definicia, konfig)
  const zname = new Set([...vsetky.map((x) => x.dlazdica.id), ...konfig.vlastneDlazdice.map((v) => v.id)])
  for (const v of konfig.vlastneDlazdice) {
    if (!definicia.kroky.some((kr) => kr.id === v.krok)) {
      chyby.push({ kod: 'neznamyKrok', dlazdica: v.id, vyskyt: null, sprava: `Vlastná práca „${v.nazov}“ patrí kroku, ktorý definícia nemá.` })
    }
  }
  for (const id of Object.keys(konfig.dlazdice).sort()) {
    if (!zname.has(id) && maVyskyt(konfig, id)) {
      chyby.push({ kod: 'neznamaDlazdica', dlazdica: id, vyskyt: null, sprava: `Dlaždica „${id}“ v definícii nie je – jej riadky sa nevyrobia.` })
    }
  }

  chyby.push(...zdrojov.chyby)

  const aktivne = aktivneDlazdice(definicia, konfig)
  // skupiny materiálu s existujúcou prácou a ostatné aktívne dlaždice definície – vlastný materiál skupiny a vlastná
  // položka veci sa generujú iba pri nich
  const existujuce = new Set(
    vsetky
      .filter((x) => aktivne.has(x.dlazdica.id) && !x.vlastna && (x.dlazdica.mnozstvo.druh !== 'zPrace' || praceZPrace(x.dlazdica.mnozstvo, k.prace).length > 0))
      .map((x) => x.dlazdica.id),
  )
  const pripravene: Pripraveny[] = []
  const videne = new Set<string>()
  const pripravVyskyty = (x: DlazdicaVKroku, ciel: Pripraveny[], rozmiestnenie?: Vyskyt['rozmiestnenie']) => {
    const zdroj = x.dlazdica.mnozstvo
    let poradie = 0
    for (const vyskyt of (konfig.dlazdice[x.dlazdica.id] as KonfigModulu['dlazdice'][string]).vyskyty) {
      if (videne.has(vyskyt.id)) {
        chyby.push({ kod: 'duplicitnyVyskyt', dlazdica: x.dlazdica.id, vyskyt: vyskyt.id, sprava: `Výskyt „${vyskyt.id}“ je v module dvakrát.` })
        continue
      }
      videne.add(vyskyt.id)
      // skupina má jeden výskyt (rozhranie viac nevytvorí) – ráta sa prvý
      if (zdroj.druh === 'zPrace' && poradie++ > 0) {
        chyby.push({ kod: 'duplicitnyVyskyt', dlazdica: x.dlazdica.id, vyskyt: vyskyt.id, sprava: `Skupina „${x.dlazdica.nazov}“ má viac výskytov – ráta sa iba prvý.` })
        continue
      }
      const p = priprav(k, x, rozmiestnenie ? { ...vyskyt, rozmiestnenie } : vyskyt)
      if ('kod' in p) chyby.push(p)
      else ciel.push(p)
    }
  }
  // vlastné položky veci čakajú, kým sú pripravené všetky výskyty (výskyt veci môže byť v ďalšom kroku)
  const polozkyVeci: { index: number; x: DlazdicaVKroku }[] = []
  for (const x of vsetky) {
    if (!aktivne.has(x.dlazdica.id)) continue
    const zdroj = x.dlazdica.mnozstvo
    // skupina a plochy bez stavu zdroja (chyba `chybaZdroj`) a vlastný materiál skupiny bez práce nevyrobia nič
    if ((zdroj.druh === 'zPrace' || zdroj.druh === 'plochyPrace') && !k.prace.has(zdroj.modul)) continue
    if (x.skupina !== undefined && !existujuce.has(x.skupina)) continue
    if (x.vyskyt !== undefined) polozkyVeci.push({ index: pripravene.length, x })
    else pripravVyskyty(x, pripravene)
  }
  // od konca, aby indexy vloženia ostali platné; výskyt veci, ktorý nie je pripravený (vypnutý, odobratý), = nič
  for (const { index, x } of polozkyVeci.reverse()) {
    const vec = pripravene.find((p) => p.vyskyt.id === x.vyskyt && !p.x.vlastna)
    if (!vec) continue
    const ciel: Pripraveny[] = []
    // „× počet kusov“: vlastná položka veci dostane kusy a miestnosti svojho výskytu
    pripravVyskyty(x, ciel, x.dlazdica.mnozstvo.druh === 'kusyVMiestnostiach' ? (vec.vyskyt.rozmiestnenie ?? BEZ_KUSOV) : undefined)
    pripravene.splice(index, 0, ...ciel)
  }
  k.znacky = kusyZnaciek(k, vsetky, pripravene)

  const vyrobene = pripravene.map((p) => vyrobVyskyt(k, p, pripravene))
  // druhý prechod (`zRiadkov`, §3.2 kroky 4 – 5): N z riadkov prvého prechodu, výskyty s takou súčasťou sa vyrobia
  // znova a ich riadky nahradia tie z prvého prechodu na tom istom mieste
  const zRiadkov = (dl: Dlazdica) => dl.sucasti.some((s) => s.mnozstvo.druh === 'kusyDlazdic' && s.mnozstvo.zRiadkov === true)
  if (pripravene.some((p) => zRiadkov(p.x.dlazdica))) {
    k.riadkove = riadkyZnaciek(vsetky, pripravene, vyrobene.map((v) => v.riadky))
    pripravene.forEach((p, i) => {
      if (zRiadkov(p.x.dlazdica)) vyrobene[i] = vyrobVyskyt(k, p, pripravene)
    })
  }
  let riadky: GenerovanyRiadok[] = vyrobene.flatMap((v) => v.riadky)
  const vyskyty: Record<string, VysledokVyskytu> = {}
  pripravene.forEach((p, i) => {
    vyskyty[p.vyskyt.id] = (vyrobene[i] as (typeof vyrobene)[number]).vysledok
  })
  if (definicia.zlucitRiadky === true) riadky = zlucRiadky(riadky, konfig)
  return { riadky, vyskyty, chyby }
}

/**
 * Riadky so značkou (pravidlá `kusyDlazdic` so `zRiadkov`): súčet množstiev riadkov prvého prechodu, ktorých súčasť má
 * značku (`Sucast.znacky`), a rozpis po dlaždiciach definície so značkovanou súčasťou v poradí definície (skrytá iba
 * s kusmi). Riadok súčasti so `zRiadkov` v prvom prechode nevznikol – do N nevstupuje.
 */
function riadkyZnaciek(vsetky: readonly DlazdicaVKroku[], pripravene: readonly Pripraveny[], riadky: readonly (readonly GenerovanyRiadok[])[]): NonNullable<Kontext['riadkove']> {
  const out: NonNullable<Kontext['riadkove']> = new Map()
  for (const x of vsetky) {
    for (const s of x.dlazdica.sucasti) {
      if (s.mnozstvo.druh !== 'kusyDlazdic' || s.mnozstvo.zRiadkov !== true || out.has(s.mnozstvo.znacka)) continue
      const znacka = s.mnozstvo.znacka
      let pocet = NULA
      const dlazdice: Omit<KusyZnacky, 'tvary'>['dlazdice'] = []
      for (const y of vsetky) {
        if (y.vlastna) continue
        const oznacene = new Set(y.dlazdica.sucasti.filter((c) => c.znacky?.includes(znacka)).map((c) => c.id))
        if (oznacene.size === 0) continue
        let n = NULA
        pripravene.forEach((p, i) => {
          if (p.x !== y) return
          for (const r of riadky[i] as readonly GenerovanyRiadok[]) if (r.sucast !== null && oznacene.has(r.sucast)) n = n.plus(d(r.mnozstvo))
        })
        if (y.dlazdica.skryta && n.isZero()) continue
        dlazdice.push({ id: y.dlazdica.id, nazov: y.dlazdica.nazov, pocet: cislo(n) })
        pocet = pocet.plus(n)
      }
      out.set(znacka, { pocet: cislo(pocet), dlazdice })
    }
  }
  return out
}

/**
 * Kusy dlaždíc so značkou pre všetky značky pravidiel `kusyDlazdic` definície: súčet hlavných množstiev pripravených
 * výskytov (zapnuté aktívne dlaždice) dlaždíc so značkou a rozpis po dlaždiciach v poradí definície (skrytá dlaždica
 * iba s kusmi). Pravidlo s podmienkou `ak` (05) ráta iba výskyty, ktorých voľby ju spĺňajú (hlavné množstvo s rezervou,
 * vypnutý hlavný riadok nerozhoduje), a pridá rozpis po výskytoch (`rata`).
 */
function kusyZnaciek(k: Kontext, vsetky: readonly DlazdicaVKroku[], pripravene: readonly Pripraveny[]): Kontext['znacky'] {
  const out: Kontext['znacky'] = new Map()
  for (const x of vsetky) {
    for (const s of x.dlazdica.sucasti) {
      // pravidlá „z riadkov“ rátajú riadky súčastí (`riadkyZnaciek`), nie kusy dlaždíc
      if (s.mnozstvo.druh !== 'kusyDlazdic' || s.mnozstvo.zRiadkov === true || out.has(klucZnacky(s.mnozstvo))) continue
      const { znacka, ak } = s.mnozstvo
      let pocet = NULA
      const dlazdice: Omit<KusyZnacky, 'tvary'>['dlazdice'] = []
      const vyskyty: NonNullable<KusyZnacky['vyskyty']> = []
      for (const y of vsetky) {
        if (!(y.dlazdica.znacky ?? []).includes(znacka)) continue
        let n = NULA
        const tieto: typeof vyskyty = []
        for (const p of pripravene) {
          if (p.x !== y) continue
          const q = r2(kladne(mnozstvoVyskytu(k, p, pripravene).q))
          const rata = ak === undefined || platiPodmienkaVyskytu(ak, p.hodnoty)
          if (rata) n = n.plus(q)
          tieto.push({ vyskyt: p.vyskyt.id, dlazdica: y.dlazdica.id, pocet: cislo(q), rata })
        }
        if (y.dlazdica.skryta && n.isZero()) continue
        dlazdice.push({ id: y.dlazdica.id, nazov: y.dlazdica.nazov, pocet: cislo(n) })
        vyskyty.push(...tieto)
        pocet = pocet.plus(n)
      }
      out.set(klucZnacky(s.mnozstvo), ak === undefined ? { pocet: cislo(pocet), dlazdice } : { pocet: cislo(pocet), dlazdice, vyskyty })
    }
  }
  return out
}

// ---------------------------------------------------------------------------------------------------------------
// Generovaný riadok ako položka rozpočtu
// ---------------------------------------------------------------------------------------------------------------

/**
 * Polia položky, ktoré určuje generátor (zosúladenie ich nastaví, strážca ich porovná). Poznámka pre klienta,
 * interná poznámka, výkres, sekcia a poradie existujúceho riadku sa nemenia (rozhodnutie 8).
 */
export const POLIA_GENEROVANE = [
  'predmet',
  'mj',
  'dodavatel',
  'mnozstvo',
  'vazba',
  'vazbaPrerusena',
  'nakupMj',
  'rezim',
  'vlastnaPrirazka',
  'pevnaCena',
  'cennikovaCena',
  'rabat',
  'zapocitana',
  'udaje',
  'katalogPolozkaId',
] as const satisfies readonly (keyof Polozka)[]

/** Generovaný riadok → položka (pevné hodnoty: bez dodávateľa, väzby, poznámok; započítaná; údaje iba pri `udajeDoRiadku`). */
export function polozkaZRiadku(r: GenerovanyRiadok, umiestnenie: { id: string; sekciaId: string; poradie: number }): Polozka {
  return {
    id: umiestnenie.id,
    sekciaId: umiestnenie.sekciaId,
    poradie: umiestnenie.poradie,
    predmet: r.predmet,
    mj: r.mj,
    vykres: '',
    dodavatel: '',
    poznamka: '',
    internaPoznamka: '',
    mnozstvo: r.mnozstvo,
    vazba: null,
    vazbaPrerusena: false,
    nakupMj: r.nakupMj,
    rezim: r.rezim,
    vlastnaPrirazka: r.vlastnaPrirazka ?? null,
    pevnaCena: r.pevnaCena,
    cennikovaCena: r.cennikovaCena,
    rabat: r.rabat,
    zapocitana: true,
    // údaje položky cenníka iba pri definícii s `udajeDoRiadku` (05), inak prázdne ako doteraz
    udaje: r.udaje === undefined ? {} : { ...r.udaje },
    katalogPolozkaId: r.katalogPolozkaId,
    konfigKluc: r.konfigKluc,
  }
}
