/**
 * Texty a stavy obrazovky dynamického konfigurátora (docs/KONFIGURATOR-DYNAMICKY.md §6.2 „pohlad.ts“, §6.3) – čisté
 * funkcie nad voľbami, generovaním a výsledkom enginu. Peniaze a množstvá počíta iba engine (`lib/kalkulacia`):
 * ceny / MJ hypotetických riadkov (`vypocitajPolozku`), sumy výskytov, dlaždíc a krokov nad skutočnými riadkami
 * (`sucetRiadkov`), odhady (`odhadVolieb`). Tu sa iba vyberá, zoskupuje a formátuje (`eur`, `fcislo` – bez `Intl`).
 */
import { sucetRiadkov, vypocitajModul, vypocitajPolozku } from '@/lib/kalkulacia'
import { cislo, cisloN, d } from '@/lib/kalkulacia/desatinne'
import { eur, fcislo, mjL, NB, plural, tvarBalenia } from '@/lib/kalkulacia/format'
import type { Cislo, Miestnost, Polozka, Suma, VypocetMiestnosti, VysledokModulu, VysledokPolozky } from '@/lib/kalkulacia/typy'
import {
  BEZ_KUSOV,
  castiRiadkov,
  cenaPodlaVolby,
  dlazdiceModulu,
  hodnotyVyskytu,
  jeParameterSVolbami,
  jeVecVMriezke,
  jeViditelny,
  katalogCeny,
  kdeVyskytu,
  klucAko,
  klucPrepisu,
  kratkyPopis,
  kratSucasti,
  kusyVyskytu,
  mnozstvoPrac,
  modulZGenerovania,
  nakupZoSnimky,
  najdiDlazdicu,
  navrhMnozstva,
  navrhPrepojenia,
  novyVyskyt,
  obsadeneMiestnosti,
  odhadVolieb,
  parameterKariet,
  parametreSpotreby,
  pasmoPravidla,
  platiPodmienkaVyskytu,
  platiStav,
  prazdneMiestnosti,
  poliaCeny,
  polozkaZRiadku,
  praceSkupiny,
  praceZdrojov,
  pridajZoStartu,
  startZOdporucania,
  suctyMiestnosti,
  TEXT_MIESTA_VECI,
  veciKroku,
  velicinyMiestnosti,
  volbaKarty,
  volbyParametra,
  vyberMiestnosti,
  vyskytySPrepojenia,
  zdrojCeny,
  zdrojeDefinicie,
  zdrojeMaterialu,
  zvolenaVolba,
  zvycajnyPocet,
  zvysokNavrhu,
  type HodnotyVyskytu,
  type PraceZdrojov,
  type VstupGenerovania,
} from '@/lib/kalkulacia/konfigurator'
import type {
  ObsahZakazky,
  CastRiadku,
  CenaVyskytu,
  CisloPravidla,
  DefiniciaKonfiguratora,
  Dlazdica,
  Id,
  KonfigModulu,
  Krok,
  Odporucanie,
  ParameterCeny,
  ParameterRezervy,
  PolozkaDefinicie,
  PravidloSpotreby,
  PrepisCeny,
  RychlyStart,
  SnimkaCeny,
  StavSucasti,
  Sucast,
  SucastVyskytu,
  Uuid,
  VlastnaDlazdica,
  VolbaCeny,
  Vyskyt,
  VyskytStartu,
  VypocetSpotreby,
  VysledokGenerovania,
  VysledokVyskytu,
  ZakladSpotreby,
  ZdrojCeny,
  ZdrojPrac,
  GenerovanyRiadok,
} from '@/lib/kalkulacia/konfigurator/typy'
import { modulPodlaKodu } from '@/lib/moduly'
import { adresaSkladania } from '../skladanie'
import { dlazdicaKonfigu, jeZapnuta, jeZlozita, zapniDlazdicu, type KontextAkcie } from './akcie'

/** Čo pohľad potrebuje zo zákazky a zo servera. */
export type ZakladPohladu = {
  definicia: DefiniciaKonfiguratora
  konfig: KonfigModulu
  miestnosti: readonly Miestnost[]
  vypocet: VypocetMiestnosti
  /** prirážka modulu (predaj z nákupu) */
  prirazka: Cislo
  /** ceny položiek cenníka definície (`nacitajKonfiguratorModulu`); Čitateľ null */
  cenyDefinicie: Readonly<Record<Uuid, SnimkaCeny>> | null
  /**
   * stav zdrojových konfigurátorov (`zdrojeGenerovania`) – iba závislá definícia (materiál 02); vynechané = `{}`
   * (skupiny materiálu sa v odhadoch nevyrobia)
   */
  zdroje?: VstupGenerovania['zdroje']
  /**
   * stav iných konfigurátorov zákazky, na ktoré odkazujú odporúčania definície (`Odporucanie.zKonfiguratora` –
   * `zdrojeGenerovania(r, definicie, def, modulyOdporucani(def))`); iba na čítanie, riadky od nich nezávisia
   */
  ine?: Readonly<Record<string, ZdrojPrac>>
  /**
   * obsah ostatných konfigurátorov zákazky pre väzby dlaždíc (`obsahDefinicie(r, definicia)` – kolo k17 U11); iba na
   * čítanie (štart „Podľa zákazky“, pás doplnenia)
   */
  obsah?: ObsahZakazky
}

// ---------------------------------------------------------------------------------------------------------------
// Formátovanie
// ---------------------------------------------------------------------------------------------------------------

/** Suma zaokrúhlená na celé eurá („1 338 €“) – pás krokov, rýchle štarty. */
export function eur0(x: Cislo): string {
  return `${fcislo(x, 0, 0)}${NB}€`
}

const DLZKOVE = new Set(['m²', 'm2', 'm', 'bm'])

/** Množstvo s MJ ako v ukážke (`mn`): plochy a dĺžky celé bez desatín („13 m²“), inak 2 desatinné; ostatné 0 – 2. */
export function textMnozstva(q: Cislo, mj: string): string {
  const cele = d(q).isInteger()
  const text = DLZKOVE.has(mj) ? (cele ? fcislo(q, 0, 0) : fcislo(q, 2, 2)) : fcislo(q, 0, 2)
  return `${text}${NB}${mjL(mj)}`
}

/** Merné jednotky balení – množstvo sa skloňuje („10 vriec“, „2 kanistre“); ostatné ako `textMnozstva`. */
const BALENIA = new Set(['set', 'sada', 'vrece', 'kanister', 'vedro', 'plechovka', 'kartuša', 'platňa', 'rol'])

/** Množstvo riadku („10 vriec“ pri baleniach, inak „5,67 m²“, „4 ks“) – rozpočet naživo, riadok materiálu. */
export function textMnozstvaRiadku(q: Cislo, mj: string): string {
  return BALENIA.has(mj) ? tvarBalenia(mj, q) : textMnozstva(q, mj)
}

/** Jednotka za počítadlom podľa počtu („vrecia“, „ks“) – bez čísla. */
export function jednotkaPoctu(n: Cislo, mj: string): string {
  if (!BALENIA.has(mj) || !d(n).isInteger()) return mjL(mj)
  return tvarBalenia(mj, n).slice(fcislo(n, 0, 0).length + 1)
}

/** Hodnota do poľa ceny („42,00“, „7,7900“ → „7,79“): 2 desatinné miesta, viac iba ak ich cena má (najviac 4). */
export function doPolaCeny(x: Cislo | null): string {
  if (x === null) return ''
  return fcislo(x, 2, 4)
}

/** Hodnota do poľa množstva / rozmeru („5,20“). */
export function doPolaMnozstva(x: Cislo | null): string {
  return x === null ? '' : fcislo(x, 2, 3)
}

// ---------------------------------------------------------------------------------------------------------------
// Ceny (engine nad hypotetickým riadkom)
// ---------------------------------------------------------------------------------------------------------------

/** Ceny na odhad a hlavičky: snímka volieb má prednosť, ostatné z cenníka definície (nová voľba, vypnutá dlaždica). */
export function cenyOdhadu(konfig: Pick<KonfigModulu, 'ceny'>, cenyDefinicie: ZakladPohladu['cenyDefinicie']): Record<Uuid, SnimkaCeny> {
  return { ...(cenyDefinicie ?? {}), ...konfig.ceny }
}

/**
 * Výsledok enginu pre hypotetický riadok s položkou cenníka `katalog`, prepisom a koeficientom príplatkov (predaj / MJ,
 * nákup / MJ, riadok = množstvo × predaj). Tou istou cestou vzniká generovaný riadok (`poliaCeny`) – aj s predajom
 * z cenníka pri definícii s `predajZCennika` (04: položka s vlastnou prirážkou 38 % – Kryt zásuvky 1,2112, nie 0,9655).
 */
export function riadokCeny(
  katalog: Uuid | null,
  prepis: PrepisCeny | null,
  ceny: Readonly<Record<Uuid, SnimkaCeny>>,
  prirazka: Cislo,
  { koeficient = '1', mnozstvo = '1', predajZCennika = false }: { koeficient?: Cislo; mnozstvo?: Cislo; predajZCennika?: boolean } = {},
): VysledokPolozky {
  const polozka: Polozka = polozkaZRiadku(
    {
      konfigKluc: 'odhad:hl',
      sekcia: '',
      krok: '',
      dlazdica: '',
      vyskyt: '',
      sucast: null,
      predmet: '',
      mj: '',
      mnozstvo,
      ...poliaCeny(katalog, prepis, { ceny }, d(koeficient), predajZCennika),
      katalogPolozkaId: katalog,
      vzorka: null,
    },
    { id: 'odhad', sekciaId: 's', poradie: 0 },
  )
  return vypocitajPolozku(polozka, { prirazkaModulu: prirazka, vymery: null })
}

/**
 * Predaj / MJ položky cenníka (bez prepisu, bez príplatku) pri prirážke modulu; pri `predajZCennika` predaj položky
 * s vlastnou prirážkou; bez ceny null.
 */
export function predajKatalogu(katalog: Uuid | null, ceny: Readonly<Record<Uuid, SnimkaCeny>>, prirazka: Cislo, predajZCennika = false): Cislo | null {
  return katalog === null ? null : riadokCeny(katalog, null, ceny, prirazka, { predajZCennika }).predajMj
}

/** Definícia berie predaj z cenníka (`predajZCennika`, §3.3) – voľba pre `riadokCeny` a `predajKatalogu`. */
const zCennika = (z: Pick<ZakladPohladu, 'definicia'>) => z.definicia.predajZCennika === true

/** Štítok pôvodu ceny (rozhodnutie 1): text a tón štítku. */
export type StitokCeny = { text: string; ton: 'accent' | 'neutral' | 'upozornenie' }

const TEXT_ZDROJA: Record<ZdrojCeny, string> = {
  cennik: 'z cenníka',
  priklad: 'príklad',
  upravene: 'upravené',
  doplnene: 'doplnené',
  vlastna: 'vaša cena',
  chyba: 'bez ceny',
}

export function stitokCeny(zdroj: ZdrojCeny): StitokCeny {
  return { text: TEXT_ZDROJA[zdroj], ton: zdroj === 'chyba' ? 'upozornenie' : zdroj === 'cennik' ? 'accent' : 'neutral' }
}

/** Cena v hlavičke dlaždice: „od 42,00 € / m²“, „4,80 € / m²“, „75,00 €“ alebo štítok „bez ceny“. */
export type CenaHlavicky = { text: string; bezCeny: boolean }

const minimum = (x: readonly Cislo[]): Cislo | null =>
  x.length === 0 ? null : x.reduce((m, c) => (d(c).lt(d(m)) ? c : m))

/**
 * Cena vypnutej dlaždice v hlavičke (ukážka `cenaHlavicky`): s cenovými parametrami „od <najnižšia cena voľby> / MJ“
 * (aj vlastné voľby a prepisy, pásma pravidla), inak cena dlaždice; prepínač bez „/ ks“; vlastná práca z miestností
 * s doplnkom „· z miestností (podlaha)“; bez ceny štítok.
 */
export function cenaHlavicky(z: ZakladPohladu, dl: Dlazdica, vlastna: VlastnaDlazdica | null): CenaHlavicky {
  const ceny = cenyOdhadu(z.konfig, z.cenyDefinicie)
  const mj = mjL(dl.mj)
  const cenoveVolby: Cislo[] = []
  for (const p of dl.parametre) {
    if (p.typ !== 'cena') continue
    for (const v of volbyParametra(z.konfig, dl.id, p) as VolbaCeny[]) {
      const katalog = v.katalog ?? (p.pravidlo && v.rozmer ? (pasmoPravidla(p.pravidlo, v.rozmer)?.katalog ?? null) : null)
      const prepis = z.konfig.prepisyCien[klucPrepisu(z.definicia, `${dl.id}.${p.id}.${v.id}`, katalog)]
      const c = prepis ? prepis.predajMj : predajKatalogu(katalog, ceny, z.prirazka, zCennika(z))
      if (c !== null) cenoveVolby.push(c)
    }
  }
  const od = minimum(cenoveVolby)
  if (od !== null) return { text: `od ${eur(od)} / ${mj}`, bezCeny: false }
  const katalog = katalogCeny(dl.cena, hodnotyVyskytu(z.konfig, dl, { parametre: {} }))
  const prepis = z.konfig.prepisyCien[klucPrepisu(z.definicia, dl.id, katalog, vlastna !== null)]
  const c = prepis ? prepis.predajMj : predajKatalogu(katalog, ceny, z.prirazka, zCennika(z))
  if (c === null) return { text: 'bez ceny', bezCeny: true }
  if (dl.mnozstvo.druh === 'vypinac') return { text: eur(c), bezCeny: false }
  const zMiestnosti = vlastna && typeof vlastna.mnozstvo === 'object' ? ` · z miestností (${NAZOV_VELICINY[vlastna.mnozstvo.velicina]})` : ''
  return { text: `${eur(c)} / ${mj}${zMiestnosti}`, bezCeny: false }
}

const NAZOV_VELICINY = { podlaha: 'podlaha', steny: 'steny', strop: 'strop', obvod: 'obvod' } as const

/**
 * Cena pri čipe voľby (parameter s `ukazCenu` – „Biela 3,64 €“): prepis voľby, inak predaj položky cenníka voľby
 * alebo pásma; voľba bez ceny ostane bez doplnku. Dlaždica bez hlavného riadku (vec – „Doskový typ 21 175,89 €“):
 * cenu voľby nesie mapa súčasti, ktorej cena sa riadi týmto parametrom (`cenyVariantov`).
 */
export function cenyVolieb(z: ZakladPohladu, dl: Dlazdica, p: Extract<Dlazdica['parametre'][number], { typ: 'cena' }>): Record<Id, string> {
  const sucast = dl.bezHlavnehoRiadku === true ? dl.sucasti.find((s) => cenaPodlaVolby(dl, s) && s.cena.druh === 'podlaParametra' && s.cena.parameter === p.id) : undefined
  if (sucast) return cenyVariantov(z, dl, sucast, p)
  const ceny = cenyOdhadu(z.konfig, z.cenyDefinicie)
  const out: Record<Id, string> = {}
  for (const v of volbyParametra(z.konfig, dl.id, p) as VolbaCeny[]) {
    const katalog = v.katalog ?? (p.pravidlo && v.rozmer ? (pasmoPravidla(p.pravidlo, v.rozmer)?.katalog ?? null) : null)
    const prepis = z.konfig.prepisyCien[klucPrepisu(z.definicia, `${dl.id}.${p.id}.${v.id}`, katalog)]
    const c = prepis ? prepis.predajMj : predajKatalogu(katalog, ceny, z.prirazka, zCennika(z))
    if (c !== null) out[v.id] = eur(c)
  }
  return out
}

/** Príplatok pri čipe („+5 %“); neutrálna voľba (0 %) bez doplnku. */
export function textPriplatku(percento: Cislo): string {
  return d(percento).isZero() ? '' : `+${fcislo(percento, 0, 2)}${NB}%`
}

/** Kroky definície ako kroky skladania (adresa `?krok=<n>`, Späť / Ďalej v spodnej lište, „Ďalej: Podlahy“). */
export function krokyDefinicie(definicia: DefiniciaKonfiguratora): { id: string; nazov: string; sekciaId: null; klucCennika: null; cennik: [] }[] {
  return definicia.kroky.map((k) => ({ id: `d:${k.id}`, nazov: k.nazov, sekciaId: null, klucCennika: null, cennik: [] }))
}

/** Hlavička zapnutej dlaždice: „spolu 780,55 € · 2×“ (počet iba pri opakovanej dlaždici s viacerými výskytmi). */
export function textZapnutej(suma: Suma, pocetVyskytov: number, opakuje: boolean): string {
  return `spolu ${eur(suma.zaokruhlene)}${opakuje && pocetVyskytov > 1 ? ` · ${pocetVyskytov}×` : ''}`
}

// ---------------------------------------------------------------------------------------------------------------
// Riadky modulu ↔ generovanie
// ---------------------------------------------------------------------------------------------------------------

/** id položky podľa `konfigKluc` (generované riadky modulu). */
export function idPodlaKluca(polozky: readonly Pick<Polozka, 'id' | 'konfigKluc'>[]): Map<string, string> {
  return new Map(polozky.flatMap((p) => (p.konfigKluc === null ? [] : [[p.konfigKluc, p.id] as const])))
}

/** Suma skutočných riadkov podľa ich `konfigKluc` (engine `sucetRiadkov`). */
export function sumaKlucov(kluce: readonly string[], ids: ReadonlyMap<string, string>, vm: VysledokModulu): Suma {
  return sucetRiadkov(
    kluce.flatMap((k) => ids.get(k) ?? []),
    vm,
  )
}

/** Sumy a počty kroku (pás krokov „3 · 1 338 €“) a dlaždíc (hlavička „spolu …“). */
export type Suhrny = {
  kroky: Record<Id, { pocet: number; suma: Suma; text: string }>
  dlazdice: Record<Id, Suma>
  vyskyty: Record<string, Suma>
}

/**
 * Súhrny kroku, dlaždíc a výskytov. Číslo v páse krokov je počet výskytov kroku; pri materiáli z prác (`riadky`,
 * ukážka 02) počet riadkov kroku – skupina má jeden výskyt a veľa riadkov.
 */
export function suhrny(definicia: DefiniciaKonfiguratora, gen: VysledokGenerovania, ids: ReadonlyMap<string, string>, vm: VysledokModulu, { riadky = false }: { riadky?: boolean } = {}): Suhrny {
  const vyskyty: Record<string, Suma> = {}
  const podlaDlazdice = new Map<Id, string[]>()
  const podlaKroku = new Map<Id, { kluce: string[]; pocet: number }>()
  for (const v of Object.values(gen.vyskyty)) {
    vyskyty[v.vyskyt] = sumaKlucov(v.riadky, ids, vm)
    podlaDlazdice.set(v.dlazdica, [...(podlaDlazdice.get(v.dlazdica) ?? []), ...v.riadky])
    const k = podlaKroku.get(v.krok) ?? { kluce: [], pocet: 0 }
    // prázdny stĺpec mriežky (vec bez kusu, docs/KONFIGURATOR-ELEKTROINSTALACIA.md §4.3) nie je nič pridané
    const prazdnyStlpec = d(v.mnozstvo).isZero() && jeVecVMriezke(definicia, v.dlazdica)
    podlaKroku.set(v.krok, { kluce: [...k.kluce, ...v.riadky], pocet: k.pocet + (prazdnyStlpec ? 0 : riadky ? v.riadky.length : 1) })
  }
  const kroky: Suhrny['kroky'] = {}
  for (const k of definicia.kroky) {
    const x = podlaKroku.get(k.id) ?? { kluce: [], pocet: 0 }
    const suma = sumaKlucov(x.kluce, ids, vm)
    kroky[k.id] = { pocet: x.pocet, suma, text: x.pocet > 0 ? `${x.pocet} · ${eur0(suma.zaokruhlene)}` : '' }
  }
  return { kroky, dlazdice: Object.fromEntries([...podlaDlazdice].map(([id, k]) => [id, sumaKlucov(k, ids, vm)])), vyskyty }
}

// ---------------------------------------------------------------------------------------------------------------
// Výskyt: rozpis množstva, cena, súčasti
// ---------------------------------------------------------------------------------------------------------------

export type CastRozpisu = { kod: string; nazov: string; hodnota: string; odpocty: string | null; chybaRozmer: boolean }

/** Rozpis množstva výskytu: „Kúpeľňa **4,32** + WC **1,35** = **5,67 m²**“, odpočty „(− 13,52 farebná)“. */
export type Rozpis = {
  /** úvod pred časťami (odvodené množstvo: „obvod miestností – Obklad stien:“) */
  uvod: string | null
  casti: CastRozpisu[]
  /** jedna časť: jednotka za číslom („m²“); viac častí: súčet „5,67 m²“ */
  jednotka: string
  spolu: string | null
  /** bez miestností: „Vyberte aspoň jednu miestnosť.“ */
  prazdne: string | null
}

export function rozpisVyskytu(definicia: DefiniciaKonfiguratora, dl: Dlazdica, v: VysledokVyskytu): Rozpis {
  const odvodene = dl.mnozstvo.druh === 'odvodene'
  const zdroj = dl.mnozstvo.druh === 'odvodene' ? dl.mnozstvo.zDlazdice : null
  const nazovZdroja = zdroj ? (dlazdiceModulu(definicia, { vlastneDlazdice: [] }).find((x) => x.dlazdica.id === zdroj)?.dlazdica.nazov ?? zdroj) : ''
  const casti = v.miestnosti.map((m) => ({
    kod: m.kod,
    nazov: m.nazov,
    hodnota: fcislo(m.hodnota, 2, 2),
    odpocty: m.odpocty.length > 0 ? m.odpocty.map((o) => `− ${fcislo(o.hodnota, 2, 2)} ${o.popis}`).join(', ') : null,
    chybaRozmer: m.chybaRozmer,
  }))
  return {
    uvod: odvodene ? `obvod miestností – ${nazovZdroja}:` : null,
    casti,
    jednotka: odvodene ? 'm' : mjL(v.mj),
    spolu: casti.length > 1 ? textMnozstva(v.mnozstvo, odvodene ? 'm' : v.mj) : null,
    prazdne: casti.length > 0 ? null : odvodene ? `Zatiaľ žiadna miestnosť v dlaždici „${nazovZdroja}“.` : 'Vyberte aspoň jednu miestnosť.',
  }
}

/** Cena výskytu pre editor (pole Cena, štítok pôvodu, príplatky) – rozhodnutie 1: pole = predaj / MJ pred príplatkom. */
export type CenaPohladu = {
  /** kľúč prepisu */
  kluc: string
  zdroj: ZdrojCeny
  stitok: StitokCeny
  /** „formát do 60 cm“, „Farebná“ (prázdne = cena dlaždice) */
  popis: string
  /** „pôvodne 42,00 €“ pri upravenej cene */
  povodne: string | null
  /** hodnota poľa (predaj / MJ pred príplatkom); null = bez ceny */
  predajMj: Cislo | null
  /** predaj / MJ z cenníka (bez prepisu) – „pôvodná“ */
  predajKatalogu: Cislo | null
  /** nákup / MJ (interné údaje): prepis, inak cenník */
  nakupMj: Cislo | null
  /** snímka položky cenníka (nákup pri prepise) */
  snimka: SnimkaCeny | undefined
  /** „+ 15 % diagonálne“ */
  priplatky: string[]
  /** „57,50 € / m²“ – cena po príplatkoch; null bez príplatkov alebo bez ceny */
  poPriplatku: string | null
  mj: string
}

export function cenaPohladu(z: ZakladPohladu, cena: CenaVyskytu, mj: string): CenaPohladu {
  const ceny = cenyOdhadu(z.konfig, z.cenyDefinicie)
  const snimka = cena.katalog === null ? undefined : ceny[cena.katalog]
  const predajK = predajKatalogu(cena.katalog, ceny, z.prirazka, zCennika(z))
  const predajMj = cena.prepis?.predajMj ?? predajK
  const nakup = cena.prepis?.nakupMj ?? cisloN(nakupZoSnimky(snimka))
  const priplatky = cena.priplatky.map((p) => `+ ${fcislo(p.percento, 0, 2)}${NB}% ${p.nazov.toLowerCase()}`)
  const po = priplatky.length > 0 && predajMj !== null ? riadokCeny(cena.katalog, cena.prepis, ceny, z.prirazka, { koeficient: cena.koeficient, predajZCennika: zCennika(z) }).predajMj : null
  return {
    kluc: cena.kluc,
    zdroj: cena.zdroj,
    stitok: stitokCeny(cena.zdroj),
    popis: cena.popis,
    povodne: cena.zdroj === 'upravene' && predajK !== null ? `pôvodne ${eur(predajK)}` : null,
    predajMj,
    predajKatalogu: predajK,
    nakupMj: nakup,
    snimka,
    priplatky,
    poPriplatku: po === null ? null : `${eur(po)} / ${mjL(mj)}`,
    mj: mjL(mj),
  }
}

/** Súčasť výskytu v editore (prepínač, množstvo × cena, suma alebo „+ 139,20 €“ pri vypnutej). */
export type SucastPohladu = {
  id: Id
  nazov: string
  zapnuta: boolean
  mnozstvo: Cislo
  mnozstvoText: string
  mj: string
  upravitelna: boolean
  rucne: boolean
  klucCeny: string
  /** cena súčasti sa dá doplniť / prepísať v poli (cenník ju nemá) */
  poleCeny: boolean
  /** hodnota poľa ceny (prepis) */
  predajPola: Cislo | null
  snimka: SnimkaCeny | undefined
  bezCeny: boolean
  /** „3,60 €“; bez ceny null */
  cena: string | null
  /** zapnutá: „34,27 €“; vypnutá s cenou: „+ 139,20 €“; inak '' */
  suma: string
}

export function sucastiPohladu(z: ZakladPohladu, sucasti: readonly SucastVyskytu[]): SucastPohladu[] {
  const ceny = cenyOdhadu(z.konfig, z.cenyDefinicie)
  return sucasti
    .filter((s) => d(s.mnozstvo).gt(0) || s.upravitelna)
    .map((s) => {
      const prepis = z.konfig.prepisyCien[s.klucCeny] ?? null
      const r = riadokCeny(s.katalog, prepis, ceny, z.prirazka, { mnozstvo: s.mnozstvo, predajZCennika: zCennika(z) })
      const poleCeny = s.zdrojCeny === 'chyba' || s.zdrojCeny === 'doplnene'
      return {
        id: s.id,
        nazov: s.nazov,
        zapnuta: s.zapnuta,
        mnozstvo: s.mnozstvo,
        mnozstvoText: textMnozstva(s.mnozstvo, s.mj),
        mj: mjL(s.mj),
        upravitelna: s.upravitelna,
        rucne: s.rucne,
        klucCeny: s.klucCeny,
        poleCeny,
        predajPola: prepis?.predajMj ?? null,
        snimka: s.katalog === null ? undefined : ceny[s.katalog],
        bezCeny: r.bezCeny,
        cena: r.predajMj === null ? null : eur(r.predajMj),
        suma: r.predaj === null ? '' : s.zapnuta ? eur(r.predaj) : `+${NB}${eur(r.predaj)}`,
      }
    })
}

/** Text riadku súčtu výskytu („Spolu so súčasťami“ pri viac ako jednom zapnutom riadku, inak „Spolu“). */
export function textSpolu(v: VysledokVyskytu): string {
  return v.riadky.length > 1 ? 'Spolu so súčasťami' : 'Spolu'
}

// ---------------------------------------------------------------------------------------------------------------
// Miestnosti
// ---------------------------------------------------------------------------------------------------------------

/** Čip miestnosti v „Kde“: vybraná, alebo teraz v inom výskyte tej istej skupiny (podlaha – klik ju presunie). */
export type CipMiestnosti = { kod: string; nazov: string; vybrana: boolean; inde: boolean }

export function cipyMiestnosti(definicia: DefiniciaKonfiguratora, konfig: KonfigModulu, dl: Dlazdica, vyskyt: { id: string; miestnosti: readonly string[]; vlastne: Cislo | null }, miestnosti: readonly Miestnost[]): { cipy: CipMiestnosti[]; vsetky: boolean } {
  const obsadene = dl.skupinaMiestnosti === null ? new Set<string>() : obsadeneMiestnosti(definicia, konfig, dl.skupinaMiestnosti, vyskyt.id)
  const zoradene = [...miestnosti].sort((a, b) => a.poradie - b.poradie)
  const cipy = zoradene.map((m) => {
    const vybrana = vyskyt.vlastne === null && vyskyt.miestnosti.includes(m.kod)
    return { kod: m.kod, nazov: m.nazov, vybrana, inde: !vybrana && obsadene.has(m.kod) }
  })
  return { cipy, vsetky: cipy.length > 0 && cipy.every((c) => c.vybrana) }
}

// ---------------------------------------------------------------------------------------------------------------
// Kroky: detaily, odporúčania, rýchle štarty
// ---------------------------------------------------------------------------------------------------------------

/** Detaily kroku sú viditeľné (podmienka stavu, napr. obklad má výskyt). */
export function detailyViditelne(z: Pick<ZakladPohladu, 'definicia' | 'konfig'>, krok: Krok): boolean {
  return krok.detaily !== null && platiStav(z.definicia, z.konfig, krok.detaily.podmienka)
}

/** Zoznam „A, B a C“. */
const zoznam = (casti: readonly string[]) => (casti.length <= 1 ? (casti[0] ?? '') : `${casti.slice(0, -1).join(', ')} a ${casti.at(-1)}`)

/** Deterministické id pre odhady (výskyty hypotetických volieb sa neukladajú). */
function idOdhadu(): () => string {
  let n = 0
  return () => `odhad-${++n}`
}

/** Dlaždica skrytá v Správe (nová zákazka ju neponúka – ani odporúčaním). */
function jeSkryta(definicia: DefiniciaKonfiguratora, id: Id): boolean {
  return dlazdiceModulu(definicia, { vlastneDlazdice: [] }).some((x) => x.dlazdica.id === id && x.dlazdica.skryta === true)
}

/**
 * Ponúka sa dlaždica v kroku? Zapnutá vždy (zákazka si ju nechá, aj keď ju Správa skryla – skupina materiálu aj keď jej
 * práca zanikla), inak iba pri úpravách, ak nie je skrytá a skupina materiálu má prácu v zákazke (`prace` = práce
 * zdrojov, `praceZakladu`; bez nich sa práca nevyhodnocuje – 01).
 */
export function ponukaDlazdicu(
  konfig: Pick<KonfigModulu, 'dlazdice'>,
  dl: Pick<Dlazdica, 'id' | 'skryta'> & Partial<Pick<Dlazdica, 'mnozstvo'>>,
  upravy: boolean,
  prace: PraceZdrojov | null = null,
): boolean {
  if (jeZapnuta(konfig, dl.id)) return true
  if (!upravy || dl.skryta === true) return false
  return prace === null || dl.mnozstvo?.druh !== 'zPrace' || (praceSkupiny(dl as Dlazdica, prace)?.length ?? 0) > 0
}

/**
 * Odporúčanie kroku s odhadom ceny: „K búraniu sa hodí kontajner na odpad · 230,40 €“. S výskytom (`Odporucanie.vyskyt`)
 * klik pridá výskyt ako rýchly štart (`pridajZoStartu`) – `start`, text tlačidla („Zložiť a vrátiť · 374,00 €“), kusy
 * a oznam („Pridané: Radiátor – zložiť a vrátiť späť (4 ks)“); bez neho klik zapne dlaždicu.
 */
export type OdporucaniePohladu = {
  dlazdica: Id
  text: string
  odhad: string
  /** text tlačidla (definícia); null = „Pridať“ */
  tlacidlo: string | null
  /** čo klik pridá (výskyt odporúčania ako rýchly štart); null = zapnutie dlaždice */
  start: RychlyStart | null
  /** oznam po pridaní výskytu; null = dnešný oznam „Pridané: <dlaždica>“ */
  oznam: string | null
}

/** Výskyt odporúčania ako rýchly štart s jediným výskytom (`pridajZoStartu` – rozhranie aj odhad). */
export function startOdporucania(o: Pick<Odporucanie, 'dlazdica'> & { vyskyt: VyskytStartu }): RychlyStart {
  return { id: `odporucanie-${o.dlazdica}`, nazov: '', ikona: '', vyskyty: [o.vyskyt] }
}

/** Odporúčanie z iného konfigurátora platí: modul je zapnutý, má voľby a podmienka platí nad jeho pripnutou revíziou. */
function platiZInehoModulu(z: Pick<ZakladPohladu, 'ine'>, o: Odporucanie): boolean {
  if (!o.zKonfiguratora) return true
  const ine = z.ine?.[o.zKonfiguratora.modul]
  return !!ine && ine.zapnuty && ine.definicia !== null && ine.konfig !== null && platiStav(ine.definicia, ine.konfig, o.zKonfiguratora.podmienka)
}

export function odporucaniaKroku(z: ZakladPohladu, krok: Krok): OdporucaniePohladu[] {
  const ceny = cenyOdhadu(z.konfig, z.cenyDefinicie)
  const out: OdporucaniePohladu[] = []
  for (const o of krok.odporucania) {
    if (!platiStav(z.definicia, z.konfig, o.podmienka) || jeZapnuta(z.konfig, o.dlazdica) || jeSkryta(z.definicia, o.dlazdica) || !platiZInehoModulu(z, o)) continue
    const k = { definicia: z.definicia, miestnosti: z.miestnosti, vypocet: z.vypocet, noveId: idOdhadu(), ...(z.zdroje ? { zdroje: z.zdroje } : {}) }
    // „Pridať oboje“ (`aj`): výskyt odporúčania aj ďalšie dlaždice jedným štartom jadra (jedno Vrátiť)
    const aj = o.aj ?? []
    const start = aj.length > 0 ? startZOdporucania(o) : o.vyskyt ? startOdporucania({ dlazdica: o.dlazdica, vyskyt: o.vyskyt }) : null
    let hypoteza: KonfigModulu
    if (start) {
      const p = pridajZoStartu(z.definicia, start, { ...z.konfig, ceny }, z.miestnosti, z.vypocet, k.noveId, z.zdroje, z.ine)
      // nič by sa nepridalo (návrh bez miestnosti s oknom) – odporúčanie sa neponúkne
      if (p.pridane.length === 0) continue
      hypoteza = p.konfig
    } else hypoteza = zapniDlazdicu(k, { ...z.konfig, ceny }, o.dlazdica).konfig
    const odhad = odhadVolieb({ definicia: z.definicia, konfig: hypoteza, miestnosti: z.miestnosti, vypocet: z.vypocet, zdroje: z.zdroje ?? {}, prirazka: z.prirazka })
    const ciele = new Set([o.dlazdica, ...aj.map((x) => x.dlazdica)])
    const suma = eur(aj.length > 0 ? sumaDlazdicOdhadu(odhad, z.prirazka, ciele).zaokruhlene : (odhad.dlazdice[o.dlazdica] ?? { zaokruhlene: '0' }).zaokruhlene)
    let oznam: string | null = null
    if (start && aj.length > 0) {
      const nazvy = [...ciele].flatMap((id) => najdiDlazdicu(z.definicia, id)?.nazov ?? [])
      oznam = `Pridané: ${zoznam(nazvy)}`
    } else if (start) {
      const dl = najdiDlazdicu(z.definicia, o.dlazdica)
      const vyskyty = Object.values(odhad.generovanie.vyskyty).filter((v) => v.dlazdica === o.dlazdica)
      if (dl) {
        const v = hypoteza.dlazdice[o.dlazdica]?.vyskyty.at(-1)
        const volby = v ? textVolieb(z, dl, v) : ''
        const kusy = jeVec(dl) ? ` (${textMnozstva(cislo(vyskyty.reduce((s, x) => s.plus(d(x.mnozstvo)), d('0'))), 'ks')})` : ''
        oznam = `Pridané: ${dl.nazov}${volby ? ` – ${volby}` : ''}${kusy}`
      }
    }
    out.push({ dlazdica: o.dlazdica, text: o.text, odhad: suma, tlacidlo: o.tlacidlo ?? null, start, oznam })
  }
  return out
}


/**
 * Rýchly štart s odhadom: „30 položiek · 11 479 €“. Vec, ktorú štart nemá kam dať (`pridajZoStartu` – dôvod
 * `bezMiesta`): `nepridane` = čo vypadne a prečo („Radiátor sa nepridá – zákazka nemá miestnosť s oknom“); štart, ktorý
 * by nepridal nič, má `nedostupny` = čo treba urobiť („Najprv pridajte miestnosť s oknom.“) – karta je stíšená.
 */
export type RychlyStartPohladu = { id: Id; nazov: string; ikona: string; popis: string; pocet: number; predaj: Cislo; nepridane: string | null; nedostupny: string | null }

/**
 * Rýchle štarty s odhadom z enginu – tým istým `pridajZoStartu` ako klik (modul je bez výskytu, štart iba pridáva).
 * Materiál z prác (so zdrojmi): skupiny iba k prácam zákazky s odporúčaným variantom; štart „ku všetkým prácam“, ktorý by
 * nepridal nič (zákazka nemá práce), sa neponúkne.
 */
export function rychleStarty(z: ZakladPohladu): RychlyStartPohladu[] {
  const ceny = cenyOdhadu(z.konfig, z.cenyDefinicie)
  return z.definicia.rychleStarty.flatMap((s) => {
    // stav iných konfigurátorov (`ine`): štart „ako pokládka v Stavbe – práca“ (`VyskytStartu.podlaPrepojenia`, 05)
    const p = pridajZoStartu(z.definicia, s, { ...z.konfig, ceny }, z.miestnosti, z.vypocet, idOdhadu(), z.zdroje, z.ine)
    const o = odhadVolieb({ definicia: z.definicia, konfig: p.konfig, miestnosti: z.miestnosti, vypocet: z.vypocet, zdroje: z.zdroje ?? {}, prirazka: z.prirazka })
    if (s.vsetkyZPrace && z.zdroje && o.pocetRiadkov === 0) return []
    const bezMiesta = p.preskocene.flatMap((x) => (x.dovod === 'bezMiesta' ? [{ nazov: x.dlazdica.nazov, miesto: TEXT_MIESTA_VECI[x.miesto] }] : []))
    const miesta = [...new Set(bezMiesta.map((x) => x.miesto))]
    // štart, ktorý nemá kam (Kuchyňa bez kuchyne), má vetu z definície (`RychlyStart.bezMiesta`)
    const nedostupny = p.pridane.length === 0 && bezMiesta.length > 0 ? (s.bezMiesta ?? `Najprv pridajte ${zoznam(miesta)}.`) : null
    const nepridane =
      nedostupny === null && bezMiesta.length > 0
        ? miesta
            .map((m) => {
              const nazvy = bezMiesta.filter((x) => x.miesto === m).map((x) => x.nazov)
              return `${zoznam(nazvy)} sa ${nazvy.length === 1 ? 'nepridá' : 'nepridajú'} – zákazka nemá ${m}`
            })
            .join('; ')
        : null
    return [
      {
        id: s.id,
        nazov: s.nazov,
        ikona: s.ikona,
        popis: `${plural(o.pocetRiadkov, 'položka', 'položky', 'položiek')} · ${eur0(o.predaj.zaokruhlene)}`,
        pocet: o.pocetRiadkov,
        predaj: o.predaj.zaokruhlene,
        nepridane,
        nedostupny,
      },
    ]
  })
}

/**
 * Modul nemá žiadny výskyt (pôvodné položky sa nerátajú). Rýchle štarty obrazovka ukazuje podľa `nicNiePridane` jadra
 * (prázdny stĺpec mriežky nie je nič pridané – docs/KONFIGURATOR-ELEKTROINSTALACIA.md §4.3); mimo mriežky je to to isté.
 */
export function bezVyskytu(konfig: Pick<KonfigModulu, 'dlazdice'>): boolean {
  return !Object.values(konfig.dlazdice).some((s) => s.zapnuta && s.vyskyty.length > 0)
}

// ---------------------------------------------------------------------------------------------------------------
// Rozpočet naživo (§6.3)
// ---------------------------------------------------------------------------------------------------------------

/** Riadok rozpočtu naživo (generovaný aj pôvodný). */
export type RiadokRozpoctu = {
  /** id položky */
  id: string
  konfigKluc: string | null
  predmet: string
  /** „5,67 m²“ */
  mnozstvo: string
  /** „57,50 €“; bez ceny null */
  cena: string | null
  /** „326,03 €“; bez ceny „—“ */
  suma: string
  bezCeny: boolean
  vzorka: string | null
  /** súčasť – ✕ ju vypne („Odobrať súčasť“); hlavný riadok – ✕ odoberie výskyt („Odobrať celú voľbu“) */
  sucast: boolean
  /** zlúčený riadok (`zlucitRiadky`): tlmene odkiaľ sa vzal („zásuvky 25 × 4 m“, „1 na 4 zásuvky“); inak chýba */
  odkial?: string
  /** zlúčený riadok: časti – ✕ ich vypne všetky jednou zmenou (`odoberRiadok`) */
  zlozenie?: CastRiadku[]
}

/** Skupina riadkov rozpočtu naživo: krok (01 – 03) alebo sekcia cenníka (`zlucitRiadky` – 04); `krok` = id skupiny. */
export type KrokRozpoctu = { krok: Id; nazov: string; suma: string; riadky: RiadokRozpoctu[] }

/** Cieľ skoku „bez ceny – doplňte“: výskyt (pole ceny) alebo pôvodná položka (tabuľkový pohľad). */
export type CielBezCeny = { druh: 'vyskyt'; vyskyt: string; dlazdica: Id; krok: Id; sucast: Id | null } | { druh: 'polozka'; id: string }

export type ZoznamRozpoctu = {
  /** skupiny riadkov – kroky, pri `zlucitRiadky` sekcie modulu v ich poradí a „Vlastné položky“ na konci */
  kroky: KrokRozpoctu[]
  povodne: { pocet: number; nazov: string; suma: string; riadky: RiadokRozpoctu[] } | null
  /** počet položiek modulu bez ceny (engine) */
  bezCeny: number
  prvaBezCeny: CielBezCeny | null
}

function riadokRozpoctu(p: Polozka, vp: VysledokPolozky | undefined, vzorka: string | null, sucast: boolean): RiadokRozpoctu {
  return {
    id: p.id,
    konfigKluc: p.konfigKluc,
    predmet: p.predmet,
    mnozstvo: textMnozstvaRiadku(vp?.mnozstvo ?? p.mnozstvo ?? '0', p.mj),
    cena: vp?.predajMj == null ? null : eur(vp.predajMj),
    suma: vp?.predaj == null ? '—' : eur(vp.predaj),
    bezCeny: vp?.bezCeny ?? true,
    vzorka,
    sucast,
  }
}

/** Čo zoznam rozpočtu po sekciách potrebuje navyše (`zlucitRiadky`): sekcie modulu a voľby (vlastné položky, názvy stĺpcov). */
export type KontextRozpoctu = { sekcie: readonly { id: string; nazov: string; poradie: number }[]; konfig: KonfigModulu }

/** Id skupiny „Vlastné položky“ v rozpočte po sekciách. */
export const SKUPINA_VLASTNYCH = 'vlastne'

/**
 * Zoznam rozpočtu naživo: generované riadky po krokoch (poradie generátora) so sumou kroku, skupina „Pôvodné položky
 * (N) · suma“ (riadky bez `konfigKluc`, rozhodnutie 3) a prvý cieľ „bez ceny“ (generovaný, potom pôvodný). Definícia so
 * zlučovaním riadkov (`zlucitRiadky`, docs/KONFIGURATOR-ELEKTROINSTALACIA.md §5) a s `kontext`: skupiny sú sekcie modulu
 * v ich poradí (sekcia položky v zákazke), riadky vlastných položiek v „Vlastné položky“ na konci; zlúčený riadok má
 * „odkiaľ“ (`rozpisOdkial`) a časti pre ✕.
 */
export function zoznamRozpoctu(definicia: DefiniciaKonfiguratora, gen: VysledokGenerovania, polozky: readonly Polozka[], vm: VysledokModulu, kontext?: KontextRozpoctu): ZoznamRozpoctu {
  const podlaKluca = new Map(polozky.flatMap((p) => (p.konfigKluc === null ? [] : [[p.konfigKluc, p] as const])))
  // po sekciách: zlúčené riadky (04) aj definícia s `rozpocetPoSekciach` bez zlučovania (05 – jedna sekcia „Materiál“)
  const poSekciach = (definicia.zlucitRiadky === true || definicia.rozpocetPoSekciach === true) && kontext !== undefined
  const vlastne = new Set(kontext?.konfig.vlastneDlazdice.map((v) => v.id) ?? [])
  const nazvySekcii = new Map((kontext?.sekcie ?? []).map((x) => [x.id, x.nazov]))
  const popisy = poSekciach && kontext ? popisyStlpcov(definicia, kontext.konfig) : new Map<string, string>()
  const podlaKroku = new Map<Id, { riadky: RiadokRozpoctu[]; ids: string[] }>()
  let prvaBezCeny: CielBezCeny | null = null
  for (const r of gen.riadky) {
    const p = podlaKluca.get(r.konfigKluc)
    if (!p) continue
    const vp = vm.polozky[p.id]
    // riadok hlavnej súčasti (`Sucast.hlavna` – podložka, lišty) nesie dlaždicu: ✕ odoberie celý výskyt
    const riadok = riadokRozpoctu(p, vp, r.vzorka, r.sucast !== null && !jeHlavnaSucast(definicia, r.dlazdica, r.sucast))
    if (poSekciach && r.zlozenie) {
      riadok.zlozenie = r.zlozenie
      const odkial = rozpisOdkial(definicia, gen, r.zlozenie, popisy)
      if (odkial) riadok.odkial = odkial
    } else {
      // odkiaľ dopočítaného riadku z polí výsledku 05 (rezerva výskytu, deliteľ plochy, dĺžka s rezervou, návrh) – riadky
      // 01 – 04 také polia nemajú, ostávajú bez „odkiaľ“
      const odkial = odkialRiadku(definicia, gen, r)
      if (odkial) riadok.odkial = odkial
    }
    const skupina = !poSekciach ? r.krok : vlastne.has(r.dlazdica) ? SKUPINA_VLASTNYCH : p.sekciaId
    const k = podlaKroku.get(skupina) ?? { riadky: [], ids: [] }
    podlaKroku.set(skupina, { riadky: [...k.riadky, riadok], ids: [...k.ids, p.id] })
    if (riadok.bezCeny && prvaBezCeny === null) prvaBezCeny = { druh: 'vyskyt', vyskyt: r.vyskyt, dlazdica: r.dlazdica, krok: r.krok, sucast: r.sucast }
  }
  const skupiny: { id: Id; nazov: string }[] = poSekciach
    ? [...[...(kontext?.sekcie ?? [])].sort((a, b) => a.poradie - b.poradie).map((x) => ({ id: x.id, nazov: nazvySekcii.get(x.id) ?? x.nazov })), { id: SKUPINA_VLASTNYCH, nazov: 'Vlastné položky' }]
    : definicia.kroky.map((k) => ({ id: k.id, nazov: k.nazov }))
  // sekcia položky, ktorá v module nie je (nemalo by nastať), ide na koniec – riadok sa nestratí
  for (const id of podlaKroku.keys()) if (!skupiny.some((x) => x.id === id)) skupiny.push({ id, nazov: id })
  const kroky = skupiny.flatMap((k) => {
    const x = podlaKroku.get(k.id)
    return x ? [{ krok: k.id, nazov: k.nazov, suma: eur(sucetRiadkov(x.ids, vm).zaokruhlene), riadky: x.riadky }] : []
  })
  const poradie = new Map(vm.poradiePoloziek.map((id, i) => [id, i]))
  const povodne = polozky.filter((p) => p.konfigKluc === null).sort((a, b) => (poradie.get(a.id) ?? 0) - (poradie.get(b.id) ?? 0))
  const riadkyPovodne = povodne.map((p) => riadokRozpoctu(p, vm.polozky[p.id], null, false))
  const prvaPovodna = riadkyPovodne.find((r) => r.bezCeny)
  if (prvaBezCeny === null && prvaPovodna) prvaBezCeny = { druh: 'polozka', id: prvaPovodna.id }
  return {
    kroky,
    povodne:
      povodne.length === 0
        ? null
        : {
            pocet: povodne.length,
            nazov: `Pôvodné položky (${povodne.length})`,
            suma: eur(sucetRiadkov(povodne.map((p) => p.id), vm).zaokruhlene),
            riadky: riadkyPovodne,
          },
    bezCeny: vm.bezCeny,
    prvaBezCeny,
  }
}

/** „2 položky bez ceny – doplňte ich“ / „1 položka bez ceny – doplňte ju“. */
export function textBezCeny(n: number): string {
  return `${plural(n, 'položka', 'položky', 'položiek')} bez ceny – doplňte ${n === 1 ? 'ju' : 'ich'}`
}

/** Hlavička rozpočtu: „4 položky · DPH 23 % 179,53 €“ a „spolu s DPH 960,08 €“. */
export function metaRozpoctu(vm: VysledokModulu, sadzbaDph: Cislo): { polozky: string; dph: string; sDph: string } {
  return {
    polozky: plural(vm.pocetPoloziek, 'položka', 'položky', 'položiek'),
    dph: `DPH ${fcislo(d(sadzbaDph).times(100), 0, 2)}${NB}% ${eur(vm.dph.dph)}`,
    sDph: eur(vm.dph.sDph),
  }
}

/** Prvý výskyt dlaždice v kroku podľa poradia generovania – pre skok na pole ceny. */
export function krokDlazdice(definicia: DefiniciaKonfiguratora, konfig: Pick<KonfigModulu, 'vlastneDlazdice'>, dlazdica: Id): Id | null {
  return dlazdiceModulu(definicia, konfig).find((x) => x.dlazdica.id === dlazdica)?.krok.id ?? null
}

/** Celé číslo kusov (počítadlo) z množstva výskytu. */
export function kusy(v: VysledokVyskytu): string {
  return cislo(d(v.mnozstvo).toDecimalPlaces(0))
}

// ---------------------------------------------------------------------------------------------------------------
// Materiál z prác (konfigurátor 02 – docs/KONFIGURATOR-MATERIAL.md §6)
// ---------------------------------------------------------------------------------------------------------------

/** Časť vety s voliteľne tučným textom (výpočet slovami, súhrn pásu prác). */
export type CastTextu = { text: string; tucne: boolean }

const t = (text: string, tucne = false): CastTextu => ({ text, tucne })

/** Práce zdrojov závislej definície (materiál 02) – null pri definícii bez zdrojov (01) alebo bez stavu zdrojov. */
export function praceZakladu(z: Pick<ZakladPohladu, 'definicia' | 'zdroje' | 'miestnosti' | 'vypocet'>): PraceZdrojov | null {
  if (z.zdroje === undefined || zdrojeDefinicie(z.definicia).length === 0) return null
  return praceZdrojov(z.definicia, z.zdroje, z.miestnosti, z.vypocet).prace
}

/** Všetky dlaždice kroku (aj detaily). */
const dlazdiceKroku = (k: Krok) => [...k.dlazdice, ...(k.detaily?.dlazdice ?? [])]

/**
 * Viditeľné kroky (indexy, R6 „kroky iba s prácami“): krok bez skupín materiálu vždy, krok so skupinami iba keď niečo
 * ponúka alebo má zapnutú skupinu, a vždy otvorený krok. Adresy krokov (`?krok=n`) ostávajú pre všetky kroky.
 */
export function viditelneKroky(definicia: DefiniciaKonfiguratora, konfig: Pick<KonfigModulu, 'dlazdice'>, upravy: boolean, index: number, prace: PraceZdrojov | null): number[] {
  return definicia.kroky.flatMap((k, i) => {
    const vsetky = dlazdiceKroku(k)
    if (i === index || prace === null || !vsetky.some((d) => d.mnozstvo.druh === 'zPrace')) return [i]
    return vsetky.some((d) => ponukaDlazdicu(konfig, d, upravy, prace)) ? [i] : []
  })
}

/** Pády názvu zdrojového konfigurátora pre vety (gramatika názvov z katalógu modulov, nie dáta firmy). */
const PADY_ZDROJA: Readonly<Record<string, { genitiv: string; lokal: string }>> = {
  'stavba-praca': { genitiv: 'zo Stavby – práca', lokal: 'v Stavbe – práca' },
}

/** „zo Stavby – práca“ / „v Stavbe – práca“ (iný konfigurátor: „z konfigurátora …“ / „v konfigurátore …“). */
export function padyZdroja(kod: string): { nazov: string; genitiv: string; lokal: string } {
  const nazov = modulPodlaKodu(kod)?.nazov ?? kod
  return { nazov, ...(PADY_ZDROJA[kod] ?? { genitiv: `z konfigurátora ${nazov}`, lokal: `v konfigurátore ${nazov}` }) }
}

const velkym = (x: string) => x.charAt(0).toUpperCase() + x.slice(1)

/** Množstvo práce ako v ukážke („38,2 m²“, „1 ks“). */
export function textPrace(q: Cislo, mj: string): string {
  return `${fcislo(q, 0, 2)}${NB}${mjL(mj)}`
}

/** Čip práce v páse („Obklad stien 38,2 m²“); `material` = k práci je pridaný materiál (zapnutá skupina). */
export type CipPrace = { kluc: Id; nazov: string; mnozstvo: string; material: boolean }

/** Pás „Práce zo Stavby – práca“ jedného zdroja. */
export type PasPracPohladu = {
  kod: string
  /** „Práce zo Stavby – práca“ */
  nadpis: string
  cipy: CipPrace[]
  /** „10 prác · materiál pri **2** z 9“; bez prác null */
  suhrn: CastTextu[] | null
  /** veta bez prác (zdroj vypnutý alebo bez práce) */
  prazdne: string | null
  /** „Upraviť práce“ – krok prvej práce v zdrojovom konfigurátore */
  upravit: string
}

/**
 * Pás prác (§6 `PasPrac`): čip za zdrojovú dlaždicu, ku ktorej definícia má skupinu a ktorá má v zákazke výskyt
 * (Maľba biela + farebná = jeden čip „Maľba“ so súčtom), v poradí zdrojovej definície; súhrn „N prác · materiál pri M
 * z N“ a odkaz „Upraviť práce“ na krok prvej práce.
 */
export function pasPrac(z: ZakladPohladu, prace: PraceZdrojov | null): PasPracPohladu[] {
  if (prace === null) return []
  const skupiny = dlazdiceModulu(z.definicia, { vlastneDlazdice: [] }).map((x) => x.dlazdica)
  return zdrojeMaterialu(z.definicia).map((kod) => {
    const zdroj = z.zdroje?.[kod]
    const pady = padyZdroja(kod)
    const praceZdroja = prace.get(kod) ?? new Map()
    const def = zdroj?.definicia ?? null
    const poradie = def ? dlazdiceModulu(def, zdroj?.konfig ?? { vlastneDlazdice: [] }).map((x) => x.dlazdica) : []
    const cipy: CipPrace[] = []
    let prva: Id | null = null
    for (const dl of poradie) {
      const vyskyty = praceZdroja.get(dl.id) ?? []
      const svoje = skupiny.filter((s) => s.mnozstvo.druh === 'zPrace' && s.mnozstvo.modul === kod && s.mnozstvo.dlazdica === dl.id)
      if (vyskyty.length === 0 || svoje.length === 0 || cipy.some((c) => c.kluc === dl.id)) continue
      prva ??= dl.id
      cipy.push({
        kluc: dl.id,
        nazov: dl.nazov,
        mnozstvo: textPrace(mnozstvoPrac(vyskyty), vyskyty[0]?.mj ?? dl.mj),
        material: svoje.some((s) => jeZapnuta(z.konfig, s.id) && (praceSkupiny(s, prace)?.length ?? 0) > 0),
      })
    }
    const n = cipy.length
    const m = cipy.filter((c) => c.material).length
    const pocet = plural(n, 'práca', 'práce', 'prác')
    const suhrn: CastTextu[] | null =
      n === 0 ? null : m === 0 ? [t(`${pocet} · materiál zatiaľ nepridaný`)] : m === n ? [t(`${pocet} · materiál pri všetkých`)] : [t(`${pocet} · materiál pri `), t(String(m), true), t(` z ${n}`)]
    const krok = def && prva !== null ? Math.max(0, def.kroky.findIndex((k) => dlazdiceKroku(k).some((d) => d.id === prva))) : 0
    return {
      kod,
      nadpis: `Práce ${pady.genitiv}`,
      cipy,
      suhrn,
      prazdne: n > 0 ? null : zdroj && !zdroj.zapnuty ? `Konfigurátor ${pady.nazov} je v tejto zákazke vypnutý – materiál z prác sa neráta.` : `${velkym(pady.lokal)} zatiaľ nie je zvolená žiadna práca. Materiál sa poskladá z prác, ktoré tam zvolíte – ručne pridané položky sa nerátajú.`,
      upravit: adresaSkladania(kod, { krok }),
    }
  })
}

/**
 * Veta stíšenej skupiny: práca zo zákazky zmizla („Táto práca už v zákazke nie je – materiál sa neráta.“), alebo je
 * zdrojový konfigurátor vypnutý (krok 1, Ponuka, agent) – práca v ňom ostala, iba sa neráta.
 */
export function vetaStisenejSkupiny(z: Pick<ZakladPohladu, 'zdroje'>, dl: Dlazdica): string {
  const kod = dl.mnozstvo.druh === 'zPrace' ? dl.mnozstvo.modul : null
  const zdroj = kod === null ? undefined : z.zdroje?.[kod]
  if (kod !== null && zdroj && !zdroj.zapnuty) return `Konfigurátor ${padyZdroja(kod).nazov} je v tejto zákazke vypnutý – materiál sa neráta.`
  return 'Táto práca už v zákazke nie je – materiál sa neráta.'
}

/** Veta prázdneho kroku materiálu („V Stavbe – práca nie sú práce, ku ktorým by sem patril materiál.“) a odkaz na 01. */
export function prazdnyKrokMaterialu(definicia: DefiniciaKonfiguratora): { text: string; upravit: string } | null {
  const kod = zdrojeMaterialu(definicia)[0]
  if (kod === undefined) return null
  return { text: `${velkym(padyZdroja(kod).lokal)} nie sú práce, ku ktorým by sem patril materiál.`, upravit: adresaSkladania(kod) }
}

/** Hlavička skupiny materiálu: „38,2 m² · 120 × 60 · asi 412 €“ / „… · spolu 144,20 €“, stíšená „neráta sa“. */
export type HlavickaSkupiny = { text: string; stisena: boolean }

/**
 * Hlavička dlaždice skupiny (ukážka `htmlSk`): množstvo práce, krátky popis práce (jeden výskyt) alebo počet výskytov,
 * zapnutá „spolu …“ (suma riadkov), vypnutá „asi …“ (odhad enginu nad hypotetickým pridaním s odporúčaným variantom);
 * zapnutá skupina, ktorej práca zanikla, je stíšená („neráta sa“).
 */
export function hlavickaSkupiny(z: ZakladPohladu, dl: Dlazdica, prace: PraceZdrojov, suma: Suma | null): HlavickaSkupiny {
  const p = praceSkupiny(dl, prace) ?? []
  if (p.length === 0) return { text: 'neráta sa', stisena: true }
  const casti = [textPrace(mnozstvoPrac(p), p[0]?.mj ?? dl.mj)]
  const kratko = p.length === 1 ? (p[0]?.kratko ?? '') : `${p.length}×`
  if (kratko && kratko !== (najdiDlazdicuZdroja(z, dl)?.nazov ?? '')) casti.push(kratko)
  if (suma !== null) casti.push(`spolu ${eur(suma.zaokruhlene)}`)
  else {
    const ceny = cenyOdhadu(z.konfig, z.cenyDefinicie)
    const k = { definicia: z.definicia, miestnosti: z.miestnosti, vypocet: z.vypocet, noveId: idOdhadu(), ...(z.zdroje ? { zdroje: z.zdroje } : {}) }
    const hypoteza = zapniDlazdicu(k, { ...z.konfig, ceny }, dl.id).konfig
    const o = odhadVolieb({ definicia: z.definicia, konfig: hypoteza, miestnosti: z.miestnosti, vypocet: z.vypocet, zdroje: z.zdroje ?? {}, prirazka: z.prirazka })
    casti.push(`asi ${eur0((o.dlazdice[dl.id] ?? { zaokruhlene: '0' }).zaokruhlene)}`)
  }
  return { text: casti.join(' · '), stisena: false }
}

/** „Upraviť práce“ pri skupine: krok zdrojovej práce v zdrojovom konfigurátore (stíšená skupina, prázdny krok). */
export function adresaPrace(z: Pick<ZakladPohladu, 'zdroje'>, dl: Dlazdica): string | null {
  if (dl.mnozstvo.druh !== 'zPrace') return null
  const zdroj = dl.mnozstvo
  const def = z.zdroje?.[zdroj.modul]?.definicia ?? null
  const krok = def ? def.kroky.findIndex((k) => dlazdiceKroku(k).some((d) => d.id === zdroj.dlazdica)) : -1
  return adresaSkladania(zdroj.modul, { krok: Math.max(0, krok) })
}

/** Zdrojová dlaždica skupiny (pripnutá revízia zdroja v zákazke). */
function najdiDlazdicuZdroja(z: Pick<ZakladPohladu, 'zdroje'>, dl: Dlazdica): Dlazdica | null {
  if (dl.mnozstvo.druh !== 'zPrace') return null
  const def = z.zdroje?.[dl.mnozstvo.modul]?.definicia ?? null
  return def === null ? null : najdiDlazdicu(def, dl.mnozstvo.dlazdica)
}

/**
 * Cena pri čipe variantu („Flexibilné 13,90 €“): prepis pod kľúčom variantu (`<dlaždica>.<variant>.<voľba>`), inak
 * predaj položky cenníka z mapy ceny súčasti podľa parametra; vlastný variant iba z prepisu.
 */
export function cenyVariantov(z: ZakladPohladu, dl: Dlazdica, s: Sucast, p: ParameterCeny): Record<Id, string> {
  const ceny = cenyOdhadu(z.konfig, z.cenyDefinicie)
  const out: Record<Id, string> = {}
  for (const v of volbyParametra(z.konfig, dl.id, p)) {
    const katalog = s.cena.druh === 'podlaParametra' && s.cena.parameter === p.id ? (s.cena.volby[v.id] ?? null) : null
    const prepis = z.konfig.prepisyCien[klucPrepisu(z.definicia, `${dl.id}.${p.id}.${v.id}`, katalog)]
    const c = prepis ? prepis.predajMj : predajKatalogu(katalog, ceny, z.prirazka, zCennika(z))
    if (c !== null) out[v.id] = eur(c)
  }
  return out
}

/** Miestny pád MJ balenia pre „Ako sa to ráta“ („kg vo vreci“, „l v kanistri“). */
const V_BALENI: Readonly<Record<string, string>> = {
  vrece: 'vo vreci',
  kanister: 'v kanistri',
  vedro: 'vo vedre',
  plechovka: 'v plechovke',
  kartuša: 'v kartuši',
  platňa: 'v platni',
  rol: 'v rolke',
  ks: 'v kuse',
  set: 'v sete',
  sada: 'v sade',
}

/** Jednotka základu spotreby (množstvo práce, dĺžka, veličina miestností). */
function jednotkaZakladu(z: ZakladSpotreby, mjPrace: string): string {
  if (z.druh === 'mnozstvo') return mjL(mjPrace)
  if (z.druh === 'dlzka') return 'm'
  return z.velicina === 'obvod' || z.velicina === 'obvodBezDveri' ? 'm' : 'm²'
}

/** „Ako sa to ráta“ riadku: použité a predvolené hodnoty, jednotky polí, kľúč prepisu (zvolený variant). */
export type AkoPohladu = {
  kluc: string
  /** zvolený variant (vstup „Uložiť aj do Správy“), bez variantu null */
  variant: Id | null
  spotreba: Cislo
  balenie: Cislo | null
  predvolene: { spotreba: Cislo; balenie: Cislo | null }
  /** jednotka potreby pravidla („kg“, „l“) – aj balenie vlastného variantu */
  jednotka: string
  /** „kg na m²“, „m² na l“ */
  jednotkaSpotreby: string
  /** „kg vo vreci“; null = pole balenia sa neukáže (balenie 1 ks alebo bez balenia) */
  jednotkaBalenia: string | null
  upravene: boolean
}

/** Variant riadku materiálu: parameter, voľby s cenou, zvolená a odporúčanie pri čipe. */
export type VariantPohladu = { parameter: ParameterCeny; ceny: Record<Id, string>; odporucane: { volba: Id; text: string }[] }

/** Riadok materiálu v skupine (ukážka `htmlMr`). */
export type RiadokMaterialuPohladu = {
  id: Id
  nazov: string
  /** položka cenníka (snímka) alebo zvolený variant; prázdne = bez položky */
  polozka: string
  zapnuta: boolean
  /** „Ešte sa hodí“ (definícia ho nepridáva sama) – odobrať = späť medzi čipy */
  navyse: boolean
  mnozstvo: Cislo
  /** „10 vriec“ */
  mnozstvoText: string
  mj: string
  upravitelna: boolean
  rucne: boolean
  cena: CenaPohladu
  /** zapnutý: „55,20 €“; vypnutý s cenou: „+ 32,00 €“; inak '' */
  suma: string
  bezCeny: boolean
  /** výpočet slovami (spotreba), inak null */
  vypocet: CastTextu[] | null
  variant: VariantPohladu | null
  ako: AkoPohladu | null
  /** súčasti toho istého čipu „Ešte sa hodí“ (`Sucast.cip`) – „odobrať“ vráti medzi čipy všetky; inak chýba */
  cip?: Id[]
  /** cena súčasti sa riadi cenovým parametrom (`cenaPodlaVolby` – vlastný radiátor: „Uložiť do Správy“ celú voľbu) */
  parameterCeny?: Id
  /** množstvo na kus upraviteľné v zákazke („4 m na kus“, RCD „2 ks“ – `SucastVyskytu.naKus`); inak chýba */
  naKus?: NaKusPohladu
  /** dopočítaný počet s deliteľom („7 ks – 1 na každé [4] zásuvky · máte 25“); inak chýba */
  delitel?: VetaDelitela
}

/**
 * Čip „Ešte sa hodí“ (súčasť, ktorú skupina nepridáva sama): názov a cena („PUR pena 6,90 €“); súčasti s rovnakým
 * `Sucast.cip` tvoria jeden čip („Rohový ventil s montážou 12,87 €“ – klik zapne `sucasti`).
 */
export type EsteSaHodiPohladu = { id: Id; nazov: string; cena: string | null; sucasti: Id[] }

/** Voľby pohľadu riadkov pri veci (dlaždica bez hlavného riadku – `RiadkyVeci`). */
export type MoznostiRiadkov = {
  /** názvy položiek cenníka definície (pod ľudským názvom riadku – snímka názov nenesie) */
  polozky?: Readonly<Record<Uuid, PolozkaDefinicie>>
}

/** Skupina materiálu v zákazke: riadky, čipy „Ešte sa hodí“, rezerva (iba ak ju niektorý riadok ráta). */
export type SkupinaPohladu = { riadky: RiadokMaterialuPohladu[]; esteSaHodi: EsteSaHodiPohladu[]; rezerva: ParameterRezervy | null }

/**
 * Skupina materiálu (§6 `SkupinaMaterialu`): uplatnené súčasti (neuplatnené sa nekreslia) – riadky (súčasť, ktorú
 * definícia pridáva, alebo zapnutá „navyše“) a čipy „Ešte sa hodí“ (súčasť, ktorú definícia nepridáva, a je vypnutá).
 * Čísla sú z generátora a enginu (`riadokCeny`), tu sa iba vyberajú a formátujú.
 */
export function skupinaPohladu(z: ZakladPohladu, dl: Dlazdica, vyskyt: Vyskyt, vysledok: VysledokVyskytu, moznosti: MoznostiRiadkov | null = null): SkupinaPohladu {
  // vec a dlaždica bez hlavného riadku (03): riadok, ktorý nevznikol (0 pripojení), sa nekreslí; čipy podľa `cip`
  const riadkyVeci = skladaSaZRiadkov(dl)
  const mriezka = jeVecVMriezke(z.definicia, dl.id)
  const ceny = cenyOdhadu(z.konfig, z.cenyDefinicie)
  const hodnoty = hodnotyVyskytu(z.konfig, dl, vyskyt)
  const rezervaParam = (dl.parametre.find((p) => p.typ === 'rezerva' && jeViditelny(p, hodnoty)) as ParameterRezervy | undefined) ?? null
  const rezervaPct = rezervaParam ? ((zvolenaVolba(hodnoty, rezervaParam.id) as { percento?: Cislo } | null)?.percento ?? '0') : '0'
  const mjPrace = vysledok.praca?.mj ?? dl.mj
  const nazovPrace = vysledok.praca?.nazov ?? dl.nazov
  const riadky: RiadokMaterialuPohladu[] = []
  const esteSaHodi: EsteSaHodiPohladu[] = []
  let rezervaSaRata = false
  const variantUz = new Set<Id>()
  for (const s of vysledok.sucasti) {
    const def = dl.sucasti.find((x) => x.id === s.id)
    if (!def || s.uplatnena === false) continue
    // vec v mriežke ukáže riadky aj pri 0 kusoch (prázdny stĺpec); dopočítaný riadok s deliteľom vetu „Zatiaľ žiadne …“
    if (riadkyVeci && d(s.mnozstvo).isZero() && !mriezka && !s.zDlazdic?.delitel) continue
    const prepis = z.konfig.prepisyCien[s.klucCeny] ?? null
    const r = riadokCeny(s.katalog, prepis, ceny, z.prirazka, { mnozstvo: s.mnozstvo, predajZCennika: zCennika(z) })
    if (!def.zapnuta && !s.zapnuta) {
      const skupina = def.cip === undefined ? undefined : esteSaHodi.find((e) => e.nazov === def.cip && e.sucasti.length > 0 && dl.sucasti.find((x) => x.id === e.id)?.cip === def.cip)
      if (skupina) {
        skupina.sucasti.push(s.id)
        continue
      }
      const c = riadokCeny(s.katalog, prepis, ceny, z.prirazka, { predajZCennika: zCennika(z) })
      esteSaHodi.push({ id: s.id, nazov: def.cip ?? s.nazov, cena: c.predajMj === null ? null : eur(c.predajMj), sucasti: [s.id] })
      continue
    }
    const pravidlo = def.mnozstvo.druh === 'spotreba' ? (def.mnozstvo as PravidloSpotreby) : null
    if (pravidlo?.rezerva) rezervaSaRata = true
    const parameter = pravidlo?.variant ? ((dl.parametre.find((p) => p.id === pravidlo.variant && p.typ === 'cena') as ParameterCeny | undefined) ?? null) : null
    const volbaVariantu = parameter ? (zvolenaVolba(hodnoty, parameter.id) as VolbaCeny | null) : null
    let variant: VariantPohladu | null = null
    if (parameter && !variantUz.has(parameter.id)) {
      variantUz.add(parameter.id)
      variant = { parameter, ceny: cenyVariantov(z, dl, def, parameter), odporucane: (vysledok.odporucane ?? []).filter((o) => o.parameter === parameter.id).map((o) => ({ volba: o.volba, text: o.text })) }
    }
    const snimkaNazov = s.katalog === null ? undefined : (ceny[s.katalog]?.nazov ?? moznosti?.polozky?.[s.katalog]?.nazov)
    const parameterCeny = def.cena.druh === 'podlaParametra' && cenaPodlaVolby(dl, def) ? def.cena.parameter : null
    const volbaCeny = parameterCeny === null ? null : zvolenaVolba(hodnoty, parameterCeny)
    const cenaV: CenaVyskytu = { kluc: s.klucCeny, zdroj: s.zdrojCeny, popis: '', katalog: s.katalog, prepis, priplatky: [], koeficient: '1' }
    let ako: AkoPohladu | null = null
    if (pravidlo) {
      const kluc = klucAko(volbaVariantu)
      const stav = vyskyt.sucasti[s.id]?.ako?.[kluc] ?? null
      const predvolene = parametreSpotreby(pravidlo, volbaVariantu, null)
      const pouzite = parametreSpotreby(pravidlo, volbaVariantu, stav)
      const jz = jednotkaZakladu(pravidlo.zaklad, mjPrace)
      const zPrace = pravidlo.nasobky.filter((x) => x.druh === 'volbaPrace').map((x) => ` a ${x.druh === 'volbaPrace' ? x.jednotka : ''}`)
      ako = {
        kluc,
        variant: volbaVariantu?.id ?? null,
        spotreba: pouzite.spotreba,
        balenie: pouzite.balenie,
        predvolene: { spotreba: predvolene.spotreba, balenie: predvolene.balenie },
        jednotka: pravidlo.jednotka,
        jednotkaSpotreby: pravidlo.delit ? `${jz} na ${pravidlo.jednotka}` : `${pravidlo.jednotka} na ${jz}${zPrace.join('')}`,
        jednotkaBalenia: predvolene.balenie === null || d(predvolene.balenie).eq(1) ? null : `${pravidlo.jednotka} ${V_BALENI[s.mj] ?? 'v balení'}`,
        upravene: pouzite.upravene,
      }
    }
    const cip = def.cip === undefined ? null : dl.sucasti.filter((x) => x.cip === def.cip).map((x) => x.id)
    const naKus = naKusRiadku(dl, s)
    const delitel = vetaDelitela(s, def.mnozstvo)
    riadky.push({
      ...(cip ? { cip } : {}),
      ...(parameterCeny !== null ? { parameterCeny } : {}),
      ...(naKus ? { naKus } : {}),
      ...(delitel ? { delitel } : {}),
      id: s.id,
      nazov: s.nazov,
      polozka: snimkaNazov ?? volbaVariantu?.nazov ?? volbaCeny?.nazov ?? '',
      zapnuta: s.zapnuta,
      navyse: !def.zapnuta,
      mnozstvo: s.mnozstvo,
      mnozstvoText: textMnozstvaRiadku(s.mnozstvo, s.mj),
      mj: mjL(s.mj),
      upravitelna: s.upravitelna,
      rucne: s.rucne,
      cena: cenaPohladu(z, cenaV, s.mj),
      suma: r.predaj === null ? '' : s.zapnuta ? eur(r.predaj) : `+${NB}${eur(r.predaj)}`,
      bezCeny: r.bezCeny,
      vypocet: s.vypocet ? textVypoctu(s.vypocet, { bezRezervy: !!pravidlo && !pravidlo.rezerva && rezervaParam !== null && d(rezervaPct).gt(0), praca: nazovPrace, zaklad: pravidlo?.zaklad ?? null }) : null,
      variant,
      ako,
    })
  }
  // čip veci: cena jedného kusu so súčasťami čipu (engine nad hypotetickým kusom – „2 ventily na kus“, dva riadky)
  if (riadkyVeci) {
    for (const e of esteSaHodi) {
      const len = new Set(e.sucasti)
      const stav = Object.fromEntries(dl.sucasti.map((x) => [x.id, { zapnuta: len.has(x.id) }]))
      const c = cenaJednehoKusu(z, dl, { id: vyskyt.id, parametre: vyskyt.parametre, sucasti: stav })
      e.cena = c === null ? null : eur(c.zaokruhlene)
    }
  }
  return { riadky, esteSaHodi, rezerva: rezervaSaRata ? rezervaParam : null }
}

const VELICINY_TEXT: Readonly<Record<string, string>> = { podlaha: 'podlahu', strop: 'strop', obvod: 'obvod', steny: 'steny', obvodBezDveri: 'obvod' }

/**
 * Výpočet slovami (§3.4) zo štruktúry generátora: „38,2 m² × 5,5 kg = 210,1 kg + 10 % rezerva → **10 vriec** po
 * 25 kg“, delenie a navyše „3,5 m ÷ 0,6 m + 1 = 6,83 ks → **7 ks**“, viac výskytov s popisom („Kúpeľňa, WC 5,67 m² ×
 * 1,6 kg × 3 mm + Obývačka …“), „· bez rezervy“ pri riadku bez rezervy v skupine s rezervou, poznámka pri výskyte,
 * ktorý sa nedá zrátať, a ručne upravený počet. Komponent iba vykreslí časti. Tú istú vetu skladá aj náhľad v Správe
 * (`nahladSpotreby` – vzorové množstvo); spotreba a balenie na 3 desatinné miesta (presnosť definície).
 */
export function textVypoctu(v: VypocetSpotreby, o: { bezRezervy: boolean; praca: string; zaklad: ZakladSpotreby | null }): CastTextu[] {
  const c = (x: Cislo) => fcislo(x, 0, 2)
  const c3 = (x: Cislo) => fcislo(x, 0, 3)
  const j = mjL(v.jednotka)
  const viac = v.prispevky.length > 1
  const casti = v.prispevky.map((p) => {
    const nasobky = p.nasobky.map((n) => ` × ${c(n.hodnota)}${n.popis ? `${NB}${n.popis}` : ''}`).join('')
    const spotreba = v.delit ? ` ÷ ${c3(v.spotreba)}${NB}${mjL(p.jednotkaZakladu)}` : ` × ${c3(v.spotreba)}${NB}${j}`
    const navyse = p.navyse !== null && d(p.zaklad).gt(0) ? ` + ${c(p.navyse)}` : ''
    return `${viac ? `${p.kde} ` : ''}${c(p.zaklad)}${NB}${mjL(p.jednotkaZakladu)}${v.delit ? `${nasobky}${spotreba}` : `${spotreba}${nasobky}`}${navyse}`
  })
  const vzorec = casti.join(' + ')
  const vysledok = textMnozstvaRiadku(v.mnozstvo, v.mj)
  const out: CastTextu[] = []
  if (v.rucne) {
    out.push(t(`Upravené ručne na `), t(vysledok, true), t(` · podľa práce ${vzorec} = ${c(v.potreba)}${NB}${j}`))
  } else {
    const rovnake = v.rezerva === null && (v.balenie === null || d(v.balenie).eq(1)) && d(v.potreba).eq(d(v.mnozstvo))
    const rezerva = v.rezerva !== null ? ` + ${c(v.rezerva)}${NB}% rezerva` : ''
    if (rovnake) out.push(t(`${vzorec} = `), t(vysledok, true))
    else out.push(t(`${vzorec} = ${c(v.potreba)}${NB}${j}${rezerva} → `), t(vysledok, true))
    if (v.balenie !== null && !d(v.balenie).eq(1)) out.push(t(` po ${c3(v.balenie)}${NB}${j}`))
    if (o.bezRezervy) out.push(t(' · bez rezervy'))
  }
  for (const p of v.prispevky) {
    if (p.poznamka === 'bezMiestnosti') {
      const velicina = o.zaklad?.druh === 'miestnosti' ? `${VELICINY_TEXT[o.zaklad.velicina] ?? 'plochu'} ${o.zaklad.vyber?.druh === 'soZnackou' ? 'vybraných ' : ''}miestností` : 'plochu miestností'
      out.push(t(` · ${viac ? `${p.kde}: ` : ''}${o.praca} má zadané vlastné množstvo – ${velicina} nevieme zistiť.`))
    } else if (p.poznamka === 'bezRozmeru') out.push(t(` · ${viac ? `${p.kde}: ` : ''}${o.praca} nemá rozmer – dĺžku nevieme zistiť.`))
    else if (p.poznamka === 'bezHodnoty') out.push(t(` · ${p.kde ? `„${p.kde}“` : 'Voľba práce'} nemá v Správe spotrebu – materiál sa zaň neráta.`))
  }
  return out
}

// ---------------------------------------------------------------------------------------------------------------
// Veci – kusy po miestnostiach a dlaždice bez hlavného riadku (docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §5)
// ---------------------------------------------------------------------------------------------------------------

/** Dlaždica je vec – kusy po miestnostiach („Kde a koľko“). */
export function jeVec(dl: Pick<Dlazdica, 'mnozstvo'>): boolean {
  return dl.mnozstvo.druh === 'kusyVMiestnostiach'
}

/** Dlaždica sa skladá z riadkov s prepínačom (vec, Rozvody – bez hlavného riadku): editor „Z čoho sa to skladá“. */
export function skladaSaZRiadkov(dl: Pick<Dlazdica, 'mnozstvo' | 'bezHlavnehoRiadku'>): boolean {
  return jeVec(dl) || dl.bezHlavnehoRiadku === true
}

/** Definícia má veci (texty rozpočtu „Kliknite na vec …“, pás miestností bez plôch). */
export function maVeci(definicia: DefiniciaKonfiguratora): boolean {
  return dlazdiceModulu(definicia, { vlastneDlazdice: [] }).some((x) => jeVec(x.dlazdica))
}

/**
 * Pás miestností: ukáže sa pri definícii, ktorá počíta z miestností (plochy) alebo má veci (kusy po miestnostiach);
 * `plochy` = definícia ráta plochy (01 – súhrn „68,4 m² podlahy“, štítky s plochou), inak štítky s oknom (03).
 */
export function pasMiestnosti(definicia: DefiniciaKonfiguratora): { ukaz: boolean; plochy: boolean; okna: boolean } {
  const dlazdice = dlazdiceModulu(definicia, { vlastneDlazdice: [] }).map((x) => x.dlazdica)
  const zdroje = dlazdice.map((dl) => dl.mnozstvo.druh)
  const plochy = zdroje.some((z) => z === 'miestnosti' || z === 'odvodene')
  // okná miestností sú v páse, iba keď ich definícia používa (návrh „do každej miestnosti s oknom“, miesto prvého kusu)
  const okna = dlazdice.some(
    (dl) =>
      dl.navrhMnozstva?.velicina === 'okna' ||
      dl.navrhMnozstva?.velicina === 'miestnostiSOknom' ||
      (dl.mnozstvo.druh === 'kusyVMiestnostiach' && dl.mnozstvo.predvolene.some((m) => 'okno' in m)),
  )
  return { ukaz: plochy || zdroje.includes('kusyVMiestnostiach'), plochy, okna }
}

/**
 * Súhrn miestností bez plôch: „7 miestností · 4 s oknom“ (žiadna s oknom: „· bez okna“); definícia, ktorá okná
 * nepoužíva (`okna: false` – 04), iba „7 miestností“; bez miestností prázdne.
 */
export function suhrnMiestnostiBezPloch(miestnosti: readonly Pick<Miestnost, 'okna'>[], okna = true): string {
  if (miestnosti.length === 0) return ''
  if (!okna) return plural(miestnosti.length, 'miestnosť', 'miestnosti', 'miestností')
  const sOknom = miestnosti.filter((m) => m.okna > 0).length
  return `${plural(miestnosti.length, 'miestnosť', 'miestnosti', 'miestností')} · ${sOknom > 0 ? `${sOknom} s oknom` : 'bez okna'}`
}

/** Prázdny rozpočet naživo: „Kliknite na vec …“ pri definícii s vecami, „… na prácu …“ inak, materiál z prác vlastný text. */
export function textPrazdnehoRozpoctu(definicia: DefiniciaKonfiguratora, material: boolean): string {
  if (material) return 'Pridajte materiál k práci a hneď uvidíte cenu.'
  if (definicia.kroky.some((k) => k.zobrazenie === 'mriezka')) return 'Zadajte kusy v miestnostiach alebo kliknite na vec a hneď uvidíte cenu.'
  // karty volieb (05): „Vyberte z kariet a ťuknite na miestnosti – hneď uvidíte cenu.“
  if (dlazdiceModulu(definicia, { vlastneDlazdice: [] }).some((x) => x.dlazdica.kartyVolieb !== undefined)) return 'Vyberte z kariet a ťuknite na miestnosti – hneď uvidíte cenu.'
  return maVeci(definicia) ? 'Kliknite na vec a hneď uvidíte cenu.' : 'Kliknite na prácu a hneď uvidíte cenu.'
}

/** Najviac kombinácií volieb, cez ktoré sa hľadá najnižšia cena kusu (inak predvolené voľby). */
export const NAJVIAC_KOMBINACII = 64

/** Id hypotetického výskytu v odhade ceny kusu. */
const ODHAD_KUSU = 'odhad-kus'

/**
 * Suma jedného kusu výskytu z enginu (`odhadVolieb` nad hypotetickým výskytom s jedným kusom bez miestnosti): voľby
 * a stav súčastí výskytu; riadky `kusyDlazdic` (počet z iných vecí) sa nerátajú; s `vlastne` aj vlastné položky
 * výskytu (× 1 kus). null = žiadny riadok alebo niektorý riadok bez ceny.
 */
export function cenaJednehoKusu(z: ZakladPohladu, dl: Dlazdica, vyskyt: Pick<Vyskyt, 'id' | 'parametre' | 'sucasti'>, { vlastne = false }: { vlastne?: boolean } = {}): Suma | null {
  const sucasti: Record<Id, StavSucasti> = { ...vyskyt.sucasti }
  for (const s of dl.sucasti) if (s.mnozstvo.druh === 'kusyDlazdic') sucasti[s.id] = { ...sucasti[s.id], zapnuta: false }
  const v: Vyskyt = { id: vyskyt.id, parametre: vyskyt.parametre, miestnosti: [], vlastne: null, kusy: null, rozmer: null, sucasti, ...(jeVec(dl) ? { rozmiestnenie: { miestnosti: {}, inde: '1' } } : {}) }
  const vlastneVeci = vlastne ? z.konfig.vlastneDlazdice.filter((x) => x.vyskyt === vyskyt.id) : []
  const dlazdice: KonfigModulu['dlazdice'] = { [dl.id]: { zapnuta: true, vyskyty: [v] } }
  for (const x of vlastneVeci) {
    const stav = z.konfig.dlazdice[x.id]
    if (stav) dlazdice[x.id] = stav
  }
  const konfig: KonfigModulu = { ...z.konfig, ceny: cenyOdhadu(z.konfig, z.cenyDefinicie), dlazdice, vlastneDlazdice: vlastneVeci }
  const o = odhadVolieb({ definicia: z.definicia, konfig, miestnosti: [], vypocet: z.vypocet, zdroje: z.zdroje ?? {}, prirazka: z.prirazka })
  return o.pocetRiadkov === 0 || o.bezCeny > 0 ? null : o.predaj
}

/** Kombinácie volieb parametrov dlaždice (aj vlastné voľby zákazky); viac ako `NAJVIAC_KOMBINACII` = iba predvolené. */
function kombinacieVolieb(z: Pick<ZakladPohladu, 'konfig'>, dl: Dlazdica): Record<Id, Id>[] {
  let out: Record<Id, Id>[] = [{}]
  for (const p of dl.parametre) {
    if (!jeParameterSVolbami(p)) continue
    const volby = volbyParametra(z.konfig, dl.id, p)
    if (volby.length === 0) continue
    out = out.flatMap((k) => volby.map((v) => ({ ...k, [p.id]: v.id })))
    if (out.length > NAJVIAC_KOMBINACII) return [{}]
  }
  return out
}

/**
 * Hlavička vypnutej veci (§5 `cenaZaKus`): „od 141,57 € za kus“ = najnižšia suma jedného kusu cez kombinácie volieb
 * (engine; bez riadkov `kusyDlazdic`, bez „Ešte sa hodí“). Dlaždica bez hlavného riadku s prepínačom (Rozvody): suma
 * pri predvolených voľbách („880,00 €“), inak najnižšia („od …“). Bez ceny štítok.
 */
export function cenaZaKus(z: ZakladPohladu, dl: Dlazdica): CenaHlavicky {
  const kus = (parametre: Record<Id, Id>) => cenaJednehoKusu(z, dl, { id: ODHAD_KUSU, parametre, sucasti: {} })
  if (!jeVec(dl)) {
    const predvolene = kus({})
    if (predvolene !== null) return { text: eur(predvolene.zaokruhlene), bezCeny: false }
  }
  const sumy = kombinacieVolieb(z, dl).flatMap((k) => kus(k) ?? [])
  if (sumy.length === 0) return { text: 'bez ceny', bezCeny: true }
  const min = sumy.reduce((m, x) => (d(x.presne).lt(d(m.presne)) ? x : m))
  return { text: `od ${eur(min.zaokruhlene)}${jeVec(dl) ? ' za kus' : ''}`, bezCeny: false }
}

/** Kusy zapnutej veci spolu (všetky výskyty – hlavné množstvá z generovania). */
export function kusyDlazdice(gen: VysledokGenerovania, konfig: Pick<KonfigModulu, 'dlazdice'>, dl: Id): Cislo {
  return cislo((konfig.dlazdice[dl]?.vyskyty ?? []).reduce((s, v) => s.plus(d(gen.vyskyty[v.id]?.mnozstvo ?? '0')), d('0')))
}

/** Hlavička zapnutej veci: „2 ks · spolu 283,14 €“. */
export function textZapnutejVeci(suma: Suma, kusy: Cislo): string {
  return `${textMnozstva(kusy, 'ks')} · spolu ${eur(suma.zaokruhlene)}`
}

/** Voľby výskytu krátko („podomietková batéria“) – bez miestností; bez volieb prázdne. */
function textVolieb(z: Pick<ZakladPohladu, 'konfig' | 'definicia'>, dl: Dlazdica, v: Pick<Vyskyt, 'parametre'>): string {
  const t = kratkyPopis({ dlazdica: dl, hodnoty: hodnotyVyskytu(z.konfig, dl, v), texty: z.definicia.texty, miestnosti: null, rozmer: null })
  return t === dl.nazov ? '' : t
}

/** „4 pripojenia“ – počet kusov dlaždíc so značkou s tvarom z definície. */
export function textPoctuZnacky(z: NonNullable<SucastVyskytu['zDlazdic']>): string {
  return plural(Number(z.pocet), ...z.tvary)
}

/** Riadok výskytu veci: „Kúpeľňa · podomietková batéria“ a „1 ks“; Rozvody „Podľa počtu pripojení“ a „4 pripojenia“. */
export type RiadokVeciPohladu = { kratko: string; mnozstvo: string }

export function riadokVeci(z: ZakladPohladu, dl: Dlazdica, vyskyt: Vyskyt, vysledok: VysledokVyskytu): RiadokVeciPohladu {
  if (jeVec(dl)) {
    const kde = kdeVyskytu(
      { nazvy: vysledok.miestnosti.map((m) => m.nazov), pocetVsetkych: z.miestnosti.length, vlastne: false, pocty: vysledok.miestnosti.map((m) => Number(m.hodnota)), inde: Number(vysledok.inde?.kusy ?? '0') },
      z.definicia.texty,
    )
    return { kratko: velkym([kde, textVolieb(z, dl, vyskyt)].filter((x) => x !== '').join(' · ')), mnozstvo: textMnozstva(vysledok.mnozstvo, vysledok.mj) }
  }
  // bez hlavného riadku: zvolené voľby celými názvami (aj neutrálne – „Paušálom za byt“), počet podľa súčasti so značkou
  const hodnoty = hodnotyVyskytu(z.konfig, dl, vyskyt)
  const volby = dl.parametre.filter((p) => jeViditelny(p, hodnoty)).flatMap((p) => {
    const h = hodnoty[p.id]
    return h?.typ === 'volba' && h.volba ? [h.volba.nazov] : []
  })
  const zDlazdic = vysledok.sucasti.find((s) => s.zDlazdic && s.uplatnena !== false)?.zDlazdic
  return { kratko: volby.join(' · ') || vysledok.kratko, mnozstvo: zDlazdic ? textPoctuZnacky(zDlazdic) : textMnozstvaRiadku(vysledok.mnozstvo, vysledok.mj) }
}

/** Parameter, od ktorého podmienka súčasti závisí – iba ak je jediný („Ako počítať“); inak null. */
export function parameterPodmienky(p: Sucast['podmienka']): Id | null {
  const ids = new Set<Id>()
  const zber = (x: NonNullable<Sucast['podmienka']>): void => {
    if ('nie' in x) zber(x.nie)
    else if ('vsetky' in x) x.vsetky.forEach(zber)
    else if ('niektora' in x) x.niektora.forEach(zber)
    else ids.add(x.parameter)
  }
  if (p) zber(p)
  return ids.size === 1 ? ([...ids][0] as Id) : null
}

/** Veta odvodeného počtu (Rozvody): „**4 pripojenia** – podľa toho, čo ste vybrali v ďalších krokoch.“ a rozpis. */
export type VetaOdvodenehoPoctu = { casti: CastTextu[]; rozpis: string | null; pocet: string }

/**
 * Veta pri súčasti s počtom kusov dlaždíc so značkou (`zDlazdic`): počet tučne, „podľa toho, čo ste vybrali v ďalších
 * krokoch“ (iba keď sú všetky také dlaždice v neskorších krokoch), rozpis „WC závesné 1 · Umývadlo 2 · Drez 1“; pri
 * nule „Zatiaľ 0 pripojení – rátajú sa: WC závesné, Umývadlo, …“ (riadok nevznikne). Bez `zDlazdic` null.
 */
export function vetaOdvodenehoPoctu(definicia: DefiniciaKonfiguratora, dl: Pick<Dlazdica, 'id'>, s: Pick<SucastVyskytu, 'zDlazdic'>): VetaOdvodenehoPoctu | null {
  const zd = s.zDlazdic
  if (!zd) return null
  const pocet = textPoctuZnacky(zd)
  if (d(zd.pocet).isZero()) return { casti: [t(`Zatiaľ ${pocet} – rátajú sa: ${zd.dlazdice.map((x) => x.nazov).join(', ')}.`)], rozpis: null, pocet }
  const kroky = definicia.kroky.map((k) => dlazdiceKroku(k).map((x) => x.id))
  const krokDl = kroky.findIndex((ids) => ids.includes(dl.id))
  const dalsie = zd.dlazdice.every((x) => kroky.findIndex((ids) => ids.includes(x.id)) > krokDl)
  return {
    casti: [t(pocet, true), t(` – podľa toho, čo ste vybrali${dalsie ? ' v ďalších krokoch' : ''}.`)],
    rozpis: zd.dlazdice.filter((x) => d(x.pocet).gt(0)).map((x) => `${x.nazov} ${fcislo(x.pocet, 0, 0)}`).join(' · '),
    pocet,
  }
}

/** Čip „Kde a koľko“: miestnosť (alebo „Inde“ – `kod` null) a počet kusov výskytu v nej. */
export type CipKusov = { kod: string | null; nazov: string; pocet: number; inde: boolean }

/** Návrh na jeden klik („Do každej miestnosti s oknom · 4“); `hotovo` = každá miestnosť návrhu už kus má. */
export type NavrhVyskytuPohladu = { text: string; pocet: number; hotovo: boolean }

export type KdeAKolkoPohladu = {
  cipy: CipKusov[]
  /** „2 ks“ */
  spolu: string
  /** tichá veta o kusoch z odobratých miestností („1 kus pod „Inde“ je z odobratej miestnosti.“), inak null */
  zOdobratych: string | null
  navrh: NavrhVyskytuPohladu | null
}

/** Návrh veci nad miestnosťami zákazky (`navrhMnozstva`, `zvysokNavrhu`); bez návrhu alebo bez takej miestnosti null. */
export function navrhVyskytu(z: Pick<ZakladPohladu, 'konfig' | 'miestnosti'>, dl: Dlazdica): NavrhVyskytuPohladu | null {
  if (dl.navrhMnozstva === null || !jeVec(dl)) return null
  const pocet = navrhMnozstva(dl.navrhMnozstva, z.miestnosti)
  if (pocet === 0) return null
  return { text: dl.navrhMnozstva.text, pocet, hotovo: Object.keys(zvysokNavrhu(dl, z.konfig, z.miestnosti)).length === 0 }
}

/**
 * „Kde a koľko“ (§5 `KdeAKolko`): čip za každú miestnosť zákazky v poradí a „Inde“ s počtom kusov výskytu (kusy
 * zaniknutých miestností sú pod „Inde“ – `kusyVyskytu`), súčet „2 ks“, veta o kusoch z odobratých miestností a návrh.
 */
export function kdeAKolko(z: Pick<ZakladPohladu, 'konfig' | 'miestnosti' | 'definicia'>, dl: Dlazdica, vyskyt: Pick<Vyskyt, 'rozmiestnenie'>): KdeAKolkoPohladu {
  const k = kusyVyskytu(vyskyt, z.miestnosti)
  const podla = new Map(k.podla)
  const cipy: CipKusov[] = [...z.miestnosti]
    .sort((a, b) => a.poradie - b.poradie)
    .map((m) => ({ kod: m.kod, nazov: m.nazov, pocet: Number(podla.get(m.kod) ?? '0'), inde: false }))
  cipy.push({ kod: null, nazov: z.definicia.texty.inde ?? 'Inde', pocet: Number(k.inde), inde: true })
  const n = Number(k.zOdobratych)
  const inde = z.definicia.texty.inde ?? 'Inde'
  return {
    cipy,
    spolu: textMnozstva(k.spolu, 'ks'),
    zOdobratych: n > 0 ? `${plural(n, 'kus', 'kusy', 'kusov')} pod „${inde}“ ${n === 1 ? 'je' : 'sú'} z odobratej miestnosti.` : null,
    navrh: navrhVyskytu(z, dl),
  }
}

/**
 * Päta editora veci: „Spolu za 2 ks · 141,57 € za kus“ (cena kusu z enginu – `cenaJednehoKusu` s vlastnými položkami
 * výskytu); kus bez ceny „Spolu za 2 ks“; dlaždica bez kusov (Rozvody) „Spolu“.
 */
export function textSpoluVeci(z: ZakladPohladu, dl: Dlazdica, vyskyt: Vyskyt, vysledok: VysledokVyskytu): string {
  if (!jeVec(dl)) return 'Spolu'
  const kus = cenaJednehoKusu(z, dl, vyskyt, { vlastne: true })
  return `Spolu za ${textMnozstva(vysledok.mnozstvo, 'ks')}${kus ? ` · ${eur(kus.zaokruhlene)} za kus` : ''}`
}

/** Pole ručného množstva bez hodnoty (Doprava s predvolenými 0 km): veta v dlaždici – v rozpočte sa riadok neráta. */
export function vetaBezMnozstva(mj: string): string {
  return mj === 'km' ? 'Doplňte kilometre – kým nie sú, v rozpočte sa neráta.' : 'Doplňte množstvo – kým nie je, v rozpočte sa neráta.'
}

// ---------------------------------------------------------------------------------------------------------------
// Mriežka miestností, zvyčajné počty, zlúčené riadky (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §5)
// ---------------------------------------------------------------------------------------------------------------

/** Základ súm výskytov, dlaždíc a krokov: id položky podľa kľúča a výsledok enginu, z ktorého sa sčítava. */
export type ZakladSum = { ids: ReadonlyMap<string, string>; vm: VysledokModulu }

/** Kontext enginu pre odhady a časti (generované riadky nemajú výmery ani DPH). */
const KONTEXT_CASTI = { vymery: null, sadzbaDph: '0' } as const

/** Engine nad časťami zlúčených riadkov (id položky = kľúč časti) – riadky sa nezaokrúhľujú, súčet častí = riadok. */
function vysledokCasti(gen: Pick<VysledokGenerovania, 'riadky'>, prirazka: Cislo): { casti: GenerovanyRiadok[]; vm: VysledokModulu } {
  const casti = castiRiadkov(gen)
  return { casti, vm: vypocitajModul(modulZGenerovania({ riadky: casti, vyskyty: {}, chyby: [] }, prirazka), KONTEXT_CASTI) }
}

/**
 * Sumy vecí, krokov a výskytov (§3.4): bez zlúčených riadkov riadky modulu (`ids`, `vm` – 01 – 03 bez zmeny), so
 * zlúčenými riadkami ich časti (`castiRiadkov` + engine) – zlúčený riadok `k-…` patrí viacerým veciam naraz, súčet
 * podľa kľúča výskytu by dal 0 €.
 */
export function zakladSum(gen: Pick<VysledokGenerovania, 'riadky'>, ids: ReadonlyMap<string, string>, vm: VysledokModulu, prirazka: Cislo): ZakladSum {
  if (!gen.riadky.some((r) => r.zlozenie !== undefined)) return { ids, vm }
  const c = vysledokCasti(gen, prirazka)
  return { ids: new Map(c.casti.map((r) => [r.konfigKluc, r.konfigKluc])), vm: c.vm }
}

/** Suma dlaždíc v odhade (odporúčanie „Pridať oboje · 711,70 €“) – engine nad časťami riadkov tých dlaždíc. */
function sumaDlazdicOdhadu(odhad: ReturnType<typeof odhadVolieb>, prirazka: Cislo, dlazdice: ReadonlySet<Id>): Suma {
  const c = vysledokCasti(odhad.generovanie, prirazka)
  return sucetRiadkov(
    c.casti.filter((r) => dlazdice.has(r.dlazdica)).map((r) => r.konfigKluc),
    c.vm,
  )
}

/** Prvé písmeno malým („Zásuvky“ → „zásuvky“); skratka ostane („TV zásuvka“, „LED pás“). */
export function malym(x: string): string {
  const [a = '', b = ''] = x
  return b !== '' && b === b.toUpperCase() && b !== b.toLowerCase() ? x : a.toLowerCase() + x.slice(1)
}

/** Názov stĺpca mriežky / výskytu veci: „Zásuvky · sadrokartón“ a tichý popis do „odkiaľ“ („zásuvky – sadrokartón“). */
export type NazovStlpca = { nazov: string; popis: string }

/** Id voľby parametra (pre porovnanie stĺpcov); parameter bez volieb = text hodnoty. */
function idHodnoty(h: HodnotyVyskytu[string] | undefined): string {
  if (!h) return ''
  if (h.typ === 'volba') return h.volba?.id ?? ''
  return JSON.stringify(h)
}

/**
 * Názvy stĺpcov veci (UKS 5): prvý výskyt ukáže voľby odlišné od predvolených („Vypínače · sériový“), ďalší voľby odlišné
 * od prvého („Zásuvky · sadrokartón“) – krátky text voľby, inak jej názov malým; rovnaké názvy sa rozlíšia „(2)“.
 * Viditeľný parameter, ktorý základ nemá (nový vývod pri výmene), sa ráta ako odlišný. Iba parametre s voľbami.
 */
export function nazvyStlpcov(konfig: Pick<KonfigModulu, 'vlastneVolby'>, dl: Dlazdica, vyskyty: readonly Pick<Vyskyt, 'parametre'>[]): NazovStlpca[] {
  const predvolene = hodnotyVyskytu(konfig, dl, { parametre: {} })
  const prvy = vyskyty[0] ? hodnotyVyskytu(konfig, dl, vyskyty[0]) : predvolene
  const zaklad = vyskyty.map((v, i) => {
    const h = hodnotyVyskytu(konfig, dl, v)
    const baza = i === 0 ? predvolene : prvy
    const ine = dl.parametre.flatMap((p) => {
      if (!jeParameterSVolbami(p) || !jeViditelny(p, h)) return []
      const volba = zvolenaVolba(h, p.id)
      if (!volba || (jeViditelny(p, baza) && idHodnoty(h[p.id]) === idHodnoty(baza[p.id]))) return []
      return [volba.kratko ?? malym(volba.nazov)]
    })
    return ine.length > 0 ? { nazov: `${dl.nazov} · ${ine.join(', ')}`, popis: `${malym(dl.nazov)} – ${ine.join(', ')}` } : { nazov: dl.nazov, popis: malym(dl.nazov) }
  })
  return zaklad.map((x, i) => {
    const rovnake = zaklad.slice(0, i).filter((y) => y.nazov === x.nazov).length
    return rovnake === 0 ? x : { nazov: `${x.nazov} (${rovnake + 1})`, popis: `${x.popis} (${rovnake + 1})` }
  })
}

/** Popisy všetkých výskytov vecí (id výskytu → „zásuvky – sadrokartón“) – „odkiaľ“ v rozpočte a v súhrne riadkov. */
function popisyStlpcov(definicia: DefiniciaKonfiguratora, konfig: KonfigModulu): Map<string, string> {
  const out = new Map<string, string>()
  for (const { dlazdica } of dlazdiceModulu(definicia, { vlastneDlazdice: [] })) {
    if (!jeVec(dlazdica)) continue
    const vyskyty = konfig.dlazdice[dlazdica.id]?.vyskyty ?? []
    nazvyStlpcov(konfig, dlazdica, vyskyty).forEach((n, i) => out.set((vyskyty[i] as Vyskyt).id, n.popis))
  }
  return out
}

/** „4 zásuvky“ bez čísla (tvar podľa počtu). */
const tvarPodla = (n: number, tvary: readonly [string, string, string]) => plural(n, ...tvary).slice(String(n).length + 1)

/**
 * Rozpis „odkiaľ“ zlúčeného riadku (UKS 14) – skladá ho pohľad z častí: vec „zásuvky 25“ (s množstvom na kus iným ako 1
 * „zásuvky 25 × 4 m“), dopočítaný riadok „1 na 4 zásuvky“, súčasť dlaždice bez kusov „nový rozvádzač“; hlavný riadok
 * (Drážkovanie) nič. Rovnaké časti sa neopakujú.
 */
export function rozpisOdkial(definicia: DefiniciaKonfiguratora, gen: Pick<VysledokGenerovania, 'vyskyty'>, zlozenie: readonly CastRiadku[], popisy: ReadonlyMap<string, string>): string {
  const casti: string[] = []
  for (const c of zlozenie) {
    const dl = najdiDlazdicu(definicia, c.dlazdica)
    const v = gen.vyskyty[c.vyskyt]
    if (!dl || !v || c.sucast === null) continue
    const s = v.sucasti.find((x) => x.id === c.sucast)
    const del = s?.zDlazdic?.delitel
    let text: string
    if (s?.zDlazdic && del) {
      const n = Number(del.hodnota)
      text = n === 1 ? `rovnako ako ${s.zDlazdic.tvary[1]}` : `1${NB}na${NB}${plural(n, ...s.zDlazdic.tvary)}`
    } else if (jeVec(dl)) {
      const def = dl.sucasti.find((x) => x.id === c.sucast)
      const krat = s?.naKus?.krat ?? (def ? kratSucasti(def, undefined) : null)
      const naKus = krat !== null && (s?.naKus !== undefined || !d(krat).eq(1)) ? `${NB}×${NB}${textMnozstva(krat, s?.mj ?? 'ks')}` : ''
      text = `${popisy.get(c.vyskyt) ?? malym(dl.nazov)}${NB}${fcislo(v.mnozstvo, 0, 0)}${naKus}`
    } else text = malym(dl.nazov)
    if (!casti.includes(text)) casti.push(text)
  }
  return casti.join(' · ')
}

/** Box „Káble sa rátajú samy“ (`Krok.suhrnRiadkov`): zlúčené riadky so súčasťou so značkou a rozpisom. */
export type SuhrnRiadkovPohlad = { nadpis: string; veta: string; riadky: { kluc: string; nazov: string; mnozstvo: string; odkial: string }[] }

/**
 * Súhrn riadkov kroku (§5 `SuhrnRiadkov`): riadky modulu, ktorých niektorá časť je súčasť so značkou súhrnu
 * („kabel“) – „CYKY 3Cx2,5 · 100 m – zásuvky 25 × 4 m“; rozpis iba z častí so značkou. Žiadny taký riadok = null.
 */
export function suhrnRiadkovKroku(z: Pick<ZakladPohladu, 'definicia' | 'konfig'>, krok: Krok, gen: VysledokGenerovania): SuhrnRiadkovPohlad | null {
  const s = krok.suhrnRiadkov
  if (!s) return null
  const popisy = popisyStlpcov(z.definicia, z.konfig)
  const maZnacku = (c: Pick<CastRiadku, 'dlazdica' | 'sucast'>) => c.sucast !== null && (najdiDlazdicu(z.definicia, c.dlazdica)?.sucasti.find((x) => x.id === c.sucast)?.znacky ?? []).includes(s.znacka)
  const riadky = gen.riadky.flatMap((r) => {
    const casti = (r.zlozenie ?? [{ kluc: r.konfigKluc, vyskyt: r.vyskyt, dlazdica: r.dlazdica, krok: r.krok, sucast: r.sucast, mnozstvo: r.mnozstvo }]).filter(maZnacku)
    if (casti.length === 0) return []
    return [{ kluc: r.konfigKluc, nazov: r.predmet, mnozstvo: textMnozstvaRiadku(r.mnozstvo, r.mj), odkial: rozpisOdkial(z.definicia, gen, casti, popisy) }]
  })
  return riadky.length === 0 ? null : { nadpis: s.nadpis, veta: s.veta, riadky }
}

/** Pole „4 m na kus“ v riadku: použité číslo, definícia, štítok „upravené“; jednotka a výsledok pri veci („→ 100 m“). */
export type NaKusPohladu = {
  hodnota: Cislo
  povodne: Cislo
  upravene: boolean
  /** „m na kus“ pri veci (kusy), „ks“ / „m“ pri dlaždici s jedným kusom (RCD, prívod) */
  jednotka: string
  /** „100 m“ pri veci (množstvo riadku), inak null – pole je samo množstvom */
  vysledok: string | null
  /** „pôvodne 4 m na kus“ */
  textPovodne: string
}

/** Pole „na kus“ súčasti s `SucastVyskytu.naKus` (upraviteľná súčasť s `hlavne.krat`); inak null. */
export function naKusRiadku(dl: Pick<Dlazdica, 'mnozstvo'>, s: Pick<SucastVyskytu, 'naKus' | 'mnozstvo' | 'mj'>): NaKusPohladu | null {
  if (!s.naKus) return null
  const vec = jeVec(dl)
  const mj = mjL(s.mj)
  const jednotka = vec ? `${mj} na kus` : mj
  return {
    hodnota: s.naKus.krat,
    povodne: s.naKus.povodne,
    upravene: s.naKus.upravene,
    jednotka,
    vysledok: vec ? textMnozstva(s.mnozstvo, s.mj) : null,
    textPovodne: `pôvodne ${fcislo(s.naKus.povodne, 0, 3)}${NB}${jednotka}`,
  }
}

/**
 * Veta dopočítaného riadku s deliteľom (§5): „**7 ks** – 1 na každé [4] zásuvky · máte 25“ – „každé“ pri 2 – 4,
 * „každých“ pri 5 a viac, pri 1 „1 na [1] – rovnako ako zásuvky“ (rod výrobku nepoznáme, preto číslica); pri nule
 * „Zatiaľ žiadne zásuvky – dopočítajú sa, keď ich pridáte.“ Tvary sú z pravidla súčasti.
 */
export type VetaDelitela = {
  /** „7 ks“; pri nule null */
  pocet: string | null
  /** „1 na každé“ */
  pred: string
  /** hodnota poľa deliteľa */
  delitel: Cislo
  /** „zásuvky“, „zásuviek“, „– rovnako ako zásuvky“ */
  po: string
  /** „máte 25“ */
  mate: string
  /** veta pri nule (riadok nevznikne), inak null */
  nula: string | null
  upravene: boolean
  /** „pôvodne 1 na 4“ */
  povodne: string
  /** prístupný názov poľa („Koľko zásuviek na jeden kus – Ističe zásuvkových okruhov“ dá komponent) */
  nazovPola: string
  /** deliteľ smie byť desatinný (plocha – „jedno vystačí na [12,5] m²“); inak celé kusy */
  desatinne?: true
}

/**
 * S pravidlom, ktoré má vlastný text deliteľa (`kusyDlazdic.textDelitela` – 05 podložka): „**4 bal** – jedno vystačí na
 * [15] m² · podlaha 48,55 m²“ (súčet po dlaždiciach so značkou, ktoré sa rátajú), pôvodne „15“, desatinný deliteľ; pri
 * nule „Zatiaľ nie je z čoho rátať – dopočíta sa samo.“ (rozpis výskytov, ktoré sa nerátajú, je pod vetou –
 * `rozpisZDlazdic`). Bez textu deliteľa veta 04.
 */
export function vetaDelitela(s: Pick<SucastVyskytu, 'zDlazdic' | 'mnozstvo' | 'mj'>, pravidlo?: Sucast['mnozstvo']): VetaDelitela | null {
  const zd = s.zDlazdic
  const del = zd?.delitel
  if (!zd || !del) return null
  const text = pravidlo?.druh === 'kusyDlazdic' ? pravidlo.textDelitela : undefined
  if (text !== undefined) {
    const nula = d(zd.pocet).isZero()
    return {
      pocet: nula ? null : textMnozstvaRiadku(s.mnozstvo, s.mj),
      pred: text,
      delitel: del.hodnota,
      po: zd.tvary[2],
      mate: zd.dlazdice.filter((x) => d(x.pocet).gt(0)).map((x) => `${malym(x.nazov)} ${fcislo(x.pocet, 0, 2)}${NB}${zd.tvary[2]}`).join(' · '),
      nula: nula ? 'Zatiaľ nie je z čoho rátať – dopočíta sa samo.' : null,
      upravene: del.upravene,
      povodne: `pôvodne ${fcislo(del.povodne, 0, 3)}`,
      nazovPola: `${velkym(text)} (${zd.tvary[2]})`,
      desatinne: true,
    }
  }
  const n = Number(del.hodnota)
  const nula = d(zd.pocet).isZero()
  return {
    pocet: nula ? null : textMnozstva(s.mnozstvo, s.mj),
    pred: n === 1 ? '1 na' : `1 na ${n >= 5 ? 'každých' : 'každé'}`,
    delitel: del.hodnota,
    po: n === 1 ? `– rovnako ako ${zd.tvary[1]}` : tvarPodla(n, zd.tvary),
    mate: `máte ${fcislo(zd.pocet, 0, 0)}`,
    nula: nula ? `Zatiaľ žiadne ${zd.tvary[1]} – dopočítajú sa, keď ich pridáte.` : null,
    upravene: del.upravene,
    povodne: `pôvodne 1 na ${fcislo(del.povodne, 0, 0)}`,
    nazovPola: `Koľko ${zd.tvary[2]} na jeden kus`,
  }
}

/** Pás návrhu nad mriežkou: veta a miestnosti, ktoré „Vyplniť zvyčajné počty“ vyplní; nič na vyplnenie = null. */
export type PasZvycajnychPohlad = { veta: string; kody: string[] }

/** Veci mriežky kroku, ktoré majú zvyčajné počty a ponúkajú sa (skrytá iba zapnutá). */
function veciSoZvycajnymi(z: Pick<ZakladPohladu, 'konfig'>, krok: Krok): Dlazdica[] {
  return veciKroku(krok).filter((dl) => dl.zvycajne && (dl.skryta !== true || jeZapnuta(z.konfig, dl.id)))
}

/**
 * Pás „Zvyčajné počty“ (UKS 3) nad mriežkou: prázdne riadky (`prazdneMiestnosti` jadra), ktorým zvyčajné počty dajú aspoň
 * jeden kus, a súčty po veciach s tvarmi z definície – „Zvyčajne býva v takomto byte 25 zásuviek, 12 vypínačov, 16 svetiel
 * a 3 internetové zásuvky.“ (všetky miestnosti), „V miestnosti Pracovňa …“, „V miestnostiach A, B a C …“, „V 4 prázdnych
 * miestnostiach …“. Krok bez zvyčajných počtov alebo nič na vyplnenie = null (pás zmizne).
 */
export function pasZvycajnych(z: Pick<ZakladPohladu, 'definicia' | 'konfig' | 'miestnosti'>, krok: Krok): PasZvycajnychPohlad | null {
  const veci = veciSoZvycajnymi(z, krok)
  if (veci.length === 0 || krok.zobrazenie !== 'mriezka') return null
  const prazdne = new Set(prazdneMiestnosti(z.definicia, z.konfig, krok.id, z.miestnosti))
  const miestnosti = [...z.miestnosti].sort((a, b) => a.poradie - b.poradie)
  const ciele = miestnosti.filter((m) => prazdne.has(m.kod) && veci.some((dl) => zvycajnyPocet(dl.zvycajne as NonNullable<Dlazdica['zvycajne']>, m) > 0))
  if (ciele.length === 0) return null
  const pocty = veci.flatMap((dl) => {
    const n = ciele.reduce((s, m) => s + zvycajnyPocet(dl.zvycajne as NonNullable<Dlazdica['zvycajne']>, m), 0)
    return n > 0 ? [plural(n, ...(dl.tvary ?? ['kus', 'kusy', 'kusov']))] : []
  })
  const nazvy = ciele.map((m) => m.nazov)
  const kde =
    ciele.length === miestnosti.length
      ? 'Zvyčajne býva v takomto byte'
      : ciele.length === 1
        ? `V miestnosti ${nazvy[0]} zvyčajne býva`
        : ciele.length <= 3
          ? `V miestnostiach ${zoznam(nazvy)} zvyčajne býva`
          : `V ${ciele.length} prázdnych miestnostiach zvyčajne býva`
  return { veta: `${kde} ${zoznam(pocty)}.`, kody: ciele.map((m) => m.kod) }
}

/** Bunka mriežky: miestnosť (null = „Inde“) a počet kusov stĺpca v nej. */
export type BunkaMriezky = { kod: string | null; pocet: number }

/** Stĺpec mriežky = výskyt veci (skutočný, alebo virtuálny prázdny, kým vec výskyt nemá). */
export type StlpecMriezky = {
  /** kľúč stĺpca v rozhraní (`<vec>:<poradie>`) – nezávisí od id výskytu (písanie prvého čísla nestratí focus) */
  kluc: string
  dlazdica: Dlazdica
  vyskyt: Vyskyt
  /** vec ešte nemá výskyt – stĺpec je prázdny výskyt s predvolenými voľbami (`virtualnyKonfig`) */
  virtualny: boolean
  /** poradie stĺpca v rámci veci (0 = prvý; ďalšie majú ✕) */
  poradie: number
  nazov: string
  popis: string
  kusy: number
  /** „25 ks · 743,57 €“, prázdny „od 29,74 € za kus“, kus bez ceny „bez ceny“ */
  hlavicka: string
  /** súčet so sumou („25 ks · spolu 743,57 €“) – hlavička editora */
  spolu: string
  bunky: BunkaMriezky[]
}

/** Riadok mriežky: miestnosť (alebo „Inde“), prázdny riadok s „Navrhnúť“ a súhrn do karty („6 zásuviek · 2 vypínače“). */
export type RiadokMriezky = { kod: string | null; nazov: string; inde: boolean; navrhnut: boolean; suhrn: string }

export type MriezkaPohlad = { stlpce: StlpecMriezky[]; riadky: RiadokMriezky[]; spolu: number[] }

/**
 * Voľby s prázdnym výskytom vecí `veci` (stĺpec bez výskytu): vec sa zapne s jediným výskytom bez kusu s predvolenými
 * voľbami (ako `nastavKusyVMiestnosti` / `zvolParameterStlpca` jadra – zapamätané výskyty vypnutej veci nahradí). Akcie
 * nad týmito voľbami výskyt „zhmotnia“ s tým istým id – editor stĺpca ostane otvorený.
 */
export function virtualnyKonfig(k: Pick<KontextAkcie, 'definicia' | 'miestnosti' | 'vypocet'>, konfig: KonfigModulu, veci: ReadonlyMap<Id, string>): KonfigModulu {
  let dlazdice = konfig.dlazdice
  for (const [id, vyskyt] of veci) {
    const dl = najdiDlazdicu(k.definicia, id)
    if (!dl || jeZapnuta(konfig, id)) continue
    const v: Vyskyt = { ...novyVyskyt(k.definicia, dl, konfig, k.miestnosti, k.vypocet, { id: vyskyt, prvy: true }), rozmiestnenie: { miestnosti: {}, inde: BEZ_KUSOV.inde } }
    dlazdice = { ...dlazdice, [id]: { zapnuta: true, vyskyty: [v] } }
  }
  return dlazdice === konfig.dlazdice ? konfig : { ...konfig, dlazdice }
}

/** Cache cien kusu podľa definície – kľúč: vec, voľby a súčasti výskytu, prepisy, vlastné voľby, ceny (nie kusy). */
const CENY_KUSU = new WeakMap<DefiniciaKonfiguratora, Map<string, Suma | null>>()
const ODTLACKY = new WeakMap<object, string>()

/** Krátky odtlačok objektu (FNV-1a nad JSON) – raz na objekt (snímka cien sa nemení pri písaní čísla). */
function odtlacok(o: object | null): string {
  if (o === null) return '-'
  const ulozeny = ODTLACKY.get(o)
  if (ulozeny !== undefined) return ulozeny
  const json = JSON.stringify(o)
  let h = 0x811c9dc5
  for (let i = 0; i < json.length; i++) {
    h ^= json.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  const out = `${h.toString(36)}.${json.length}`
  ODTLACKY.set(o, out)
  return out
}

/**
 * Cena jedného kusu stĺpca (`cenaJednehoKusu`) s pamäťou: od kusov nezávisí, preto sa pri písaní čísla do bunky
 * nepočíta znova (kľúč = revízia definície, voľby a súčasti výskytu, prepisy cien, vlastné voľby, snímka cien).
 */
export function cenaKusuStlpca(z: ZakladPohladu, dl: Dlazdica, vyskyt: Pick<Vyskyt, 'id' | 'parametre' | 'sucasti'>): Suma | null {
  let pamat = CENY_KUSU.get(z.definicia)
  if (!pamat) {
    pamat = new Map()
    CENY_KUSU.set(z.definicia, pamat)
  }
  const kluc = JSON.stringify([dl.id, vyskyt.parametre, vyskyt.sucasti, z.konfig.prepisyCien, z.konfig.vlastneVolby, z.prirazka, odtlacok(z.konfig.ceny), odtlacok(z.cenyDefinicie)])
  if (pamat.has(kluc)) return pamat.get(kluc) as Suma | null
  const c = cenaJednehoKusu(z, dl, { id: ODHAD_KUSU, parametre: vyskyt.parametre, sucasti: vyskyt.sucasti })
  if (pamat.size > 400) pamat.clear()
  pamat.set(kluc, c)
  return c
}

/** Kľúče riadkov výskytu veci a jeho vlastných položiek („+ Vlastná položka“). */
export function kluceVyskytuVeci(konfig: Pick<KonfigModulu, 'vlastneDlazdice' | 'dlazdice'>, gen: Pick<VysledokGenerovania, 'vyskyty'>, vyskyt: string): string[] {
  const vlastne = konfig.vlastneDlazdice.filter((x) => x.vyskyt === vyskyt).flatMap((x) => konfig.dlazdice[x.id]?.vyskyty.flatMap((y) => gen.vyskyty[y.id]?.riadky ?? []) ?? [])
  return [...(gen.vyskyty[vyskyt]?.riadky ?? []), ...vlastne]
}

/**
 * Mriežka kroku (§5 `MriezkaVeci`): stĺpce = výskyty vecí kroku v poradí definície (vec bez výskytu má prázdny stĺpec
 * `virtualne`), riadky = miestnosti zákazky + „Inde“ (kusy zaniknutých miestností), pätka = kusy stĺpca. Hlavička stĺpca
 * „25 ks · 743,57 €“ (suma z častí – `sumy`) alebo „od 29,74 € za kus“ (`cenaKusuStlpca`). Prázdny riadok miestnosti,
 * ktorej zvyčajné počty dajú aspoň kus, má „Navrhnúť“. Čitateľ vidí iba zapnuté veci.
 */
export function mriezka(
  z: ZakladPohladu,
  krok: Krok,
  gen: Pick<VysledokGenerovania, 'vyskyty'>,
  sumy: ZakladSum,
  { upravy, virtualne }: { upravy: boolean; virtualne: ReadonlyMap<Id, string> },
): MriezkaPohlad {
  const miestnosti = [...z.miestnosti].sort((a, b) => a.poradie - b.poradie)
  const virt = virtualnyKonfig(z, z.konfig, virtualne)
  const stlpce: StlpecMriezky[] = []
  for (const dl of veciKroku(krok)) {
    if (!ponukaDlazdicu(z.konfig, dl, upravy)) continue
    const zapnuta = jeZapnuta(z.konfig, dl.id)
    if (!zapnuta && !upravy) continue
    const vyskyty = (zapnuta ? z.konfig : virt).dlazdice[dl.id]?.vyskyty ?? []
    const nazvy = nazvyStlpcov(z.konfig, dl, vyskyty)
    vyskyty.forEach((v, i) => {
      const k = kusyVyskytu(v, miestnosti)
      const podla = new Map(k.podla)
      const kusy = Number(k.spolu)
      const suma = sumaKlucov(kluceVyskytuVeci(z.konfig, gen, v.id), sumy.ids, sumy.vm)
      const kus = kusy > 0 ? null : cenaKusuStlpca(z, dl, v)
      const n = nazvy[i] as NazovStlpca
      stlpce.push({
        kluc: `${dl.id}:${i}`,
        dlazdica: dl,
        vyskyt: v,
        virtualny: !zapnuta,
        poradie: i,
        nazov: n.nazov,
        popis: n.popis,
        kusy,
        hlavicka: kusy > 0 ? `${kusy}${NB}ks · ${eur(suma.zaokruhlene)}` : kus ? `od ${eur(kus.zaokruhlene)} za kus` : 'bez ceny',
        spolu: `${kusy}${NB}ks · spolu ${eur(suma.zaokruhlene)}`,
        bunky: [...miestnosti.map((m) => ({ kod: m.kod, pocet: Number(podla.get(m.kod) ?? '0') })), { kod: null, pocet: Number(k.inde) }],
      })
    })
  }
  const zvycajne = veciSoZvycajnymi(z, krok)
  const riadky: RiadokMriezky[] = [...miestnosti.map((m) => ({ kod: m.kod as string | null, nazov: m.nazov })), { kod: null, nazov: z.definicia.texty.inde ?? 'Inde' }].map((m, r) => {
    const inde = m.kod === null
    const prazdny = stlpce.every((s) => (s.bunky[r]?.pocet ?? 0) === 0)
    const miestnost = inde ? null : (miestnosti[r] as Miestnost)
    const navrhnut = upravy && prazdny && miestnost !== null && zvycajne.some((dl) => zvycajnyPocet(dl.zvycajne as NonNullable<Dlazdica['zvycajne']>, miestnost) > 0)
    // súhrn do karty: kusy po veciach (všetky stĺpce veci spolu) s tvarmi z definície
    const poVeciach = new Map<Id, { dl: Dlazdica; n: number }>()
    for (const s of stlpce) {
      const n = s.bunky[r]?.pocet ?? 0
      const x = poVeciach.get(s.dlazdica.id) ?? { dl: s.dlazdica, n: 0 }
      poVeciach.set(s.dlazdica.id, { dl: x.dl, n: x.n + n })
    }
    const casti = [...poVeciach.values()].flatMap((x) => (x.n > 0 ? [plural(x.n, ...(x.dl.tvary ?? ['kus', 'kusy', 'kusov']))] : []))
    return { kod: m.kod, nazov: m.nazov, inde, navrhnut, suhrn: casti.length > 0 ? casti.join(' · ') : 'zatiaľ nič' }
  })
  return { stlpce, riadky, spolu: stlpce.map((s) => s.kusy) }
}

/** Čo obrazovka urobí po zmene od agenta (`ObsluhaDlazdic.uprav` – `ukaz`). */
export type UkazanieZmeny = {
  /** index kroku dlaždice (-1 = neznámy) */
  krok: number
  /** výskyt, ktorého editor sa otvorí; null = žiadny (zavrie), undefined = otvorený editor sa nemení */
  otvorit: string | null | undefined
  /** vec v mriežke: mriežku posunúť do pohľadu */
  mriezka: boolean
  /** dlaždica s kartami volieb (05): blok tohto výskytu posunúť do pohľadu (otvorí sa tým istým `otvor` ako klik) */
  blok?: string
}

/**
 * Kam ukázať zmenu od agenta (B3): krok dlaždice; vec v mriežke (04) – mriežku do pohľadu a editor stĺpca výskytu, pri
 * `rozbalit: false` („vyplň zvyčajné počty“) editor neotvárať; mimo mriežky (01 – 03) ako doteraz – zložitá dlaždica
 * rozbalí výskyt.
 */
export function ukazanieZmeny(definicia: DefiniciaKonfiguratora, konfig: Pick<KonfigModulu, 'vlastneDlazdice'>, ukaz: { dlazdica: string; vyskyt: string; rozbalit?: false }): UkazanieZmeny {
  const krok = definicia.kroky.findIndex((k) => k.id === krokDlazdice(definicia, konfig, ukaz.dlazdica))
  if (jeVecVMriezke(definicia, ukaz.dlazdica)) return { krok, otvorit: ukaz.rozbalit === false ? undefined : ukaz.vyskyt, mriezka: true }
  const dl = dlazdicaKonfigu(definicia, konfig, ukaz.dlazdica)?.dlazdica
  // karty volieb (05 – „pridaj laminát do obývačky“): blok výskytu sa otvorí ako po kliku na kartu a posunie do pohľadu
  if (dl?.kartyVolieb) return { krok, otvorit: ukaz.rozbalit === false ? undefined : ukaz.vyskyt, mriezka: false, blok: ukaz.vyskyt }
  return { krok, otvorit: dl && jeZlozita(dl) ? ukaz.vyskyt : undefined, mriezka: false }
}

// ---------------------------------------------------------------------------------------------------------------
// Karty volieb, blok výskytu, prepojenie a doplnky (docs/KONFIGURATOR-PODLAHA.md §5) – podľa tvaru definície
// (`kartyVolieb`, `navrhyMiestnosti`, `prepojenie`, `poznamky`, rezerva výskytu, `Sucast.hlavna`, `odvodene`)
// ---------------------------------------------------------------------------------------------------------------

/** Rozmer z cenníka „1292x193x10“ → „1292 × 193 × 10 mm“ (iba čísla oddelené „x“; iný text ostane). */
export function textRozmeruPolozky(rozmer: string): string {
  const casti = rozmer.split(/\s*[x×]\s*/i)
  return casti.length >= 2 && casti.every((c) => /^\d+(?:[.,]\d+)?$/.test(c)) ? `${casti.map((c) => c.replace('.', ',')).join(`${NB}×${NB}`)}${NB}mm` : rozmer
}

/** Druhý riadok karty a riadku položky: „EGGER · Dub Lausanne svetlý · 1292 × 193 × 10 mm“ (iba vyplnené časti). */
export function udajePolozky(p: PolozkaDefinicie | undefined): string {
  const u = p?.udaje
  if (!u) return ''
  return [u.vyrobca, u.popis, u.rozmer ? textRozmeruPolozky(u.rozmer) : undefined].filter((x): x is string => !!x && x.trim() !== '').join(' · ')
}

/** Názov voľby karty výskytu (aj vlastnej voľby zákazky); dlaždica bez kariet = názov dlaždice. */
export function nazovVolbyKarty(konfig: Pick<KonfigModulu, 'vlastneVolby'>, dl: Dlazdica, vyskyt: Pick<Vyskyt, 'parametre'>): string {
  const p = parameterKariet(dl)
  const id = volbaKarty(konfig, dl, vyskyt)
  return (p && id !== null ? volbyParametra(konfig, dl.id, p).find((v) => v.id === id)?.nazov : undefined) ?? dl.nazov
}

/** Krátky názov voľby karty („vinyl“; vlastná „korok“) – čip miestnosti inej podlahy, tlačidlo pásu návrhu. */
function kratkoVolbyKarty(konfig: Pick<KonfigModulu, 'vlastneVolby'>, dl: Dlazdica, vyskyt: Pick<Vyskyt, 'parametre'>): string {
  const p = parameterKariet(dl)
  const id = volbaKarty(konfig, dl, vyskyt)
  const v = p && id !== null ? volbyParametra(konfig, dl.id, p).find((x) => x.id === id) : undefined
  return v ? (v.kratko ?? malym(v.nazov)) : malym(dl.nazov)
}

/** Položka cenníka voľby karty (katalóg voľby); vlastná voľba null. */
function katalogVolby(v: { katalog?: Uuid | null }): Uuid | null {
  return v.katalog ?? null
}

/** Veličina miestnosti, z ktorej dlaždica ráta (plocha podlahy pri 05): hodnota a jednotka čipu. */
function velicinaDlazdice(dl: Pick<Dlazdica, 'mnozstvo'>): 'podlaha' | 'strop' | 'steny' | 'obvod' | 'obvodBezDveri' {
  const v = dl.mnozstvo.druh === 'miestnosti' ? dl.mnozstvo.cleny[0]?.velicina : undefined
  return v === 'strop' || v === 'steny' || v === 'obvod' || v === 'obvodBezDveri' ? v : 'podlaha'
}

const jednotkaVeliciny = (v: string) => (v === 'obvod' || v === 'obvodBezDveri' ? 'm' : 'm²')

/** Karta voľby (`KartyVolieb`): voľba parametra kariet, cena za MJ so štítkom, obrázok položky a výskyt, ak je pridaná. */
export type KartaPohladu = {
  volba: Id
  nazov: string
  /** „EGGER · Dub Lausanne svetlý · 1292 × 193 × 10 mm“; vlastná voľba „vlastná podlaha · zadaná v tejto zákazke“ */
  popis: string
  /** „21,71 € / m²“; bez ceny „— / m²“ */
  cena: string
  /** bublinka presnej ceny („Presne 21,708 € / m²“) – iba keď má viac ako 2 desatinné miesta */
  presne: string | null
  stitok: StitokCeny
  /** id obrázka položky cenníka (`/api/cennik/obrazok/<id>`); null = pokojná plôška s ikonou */
  obrazok: string | null
  vlastna: boolean
  /** výskyt s touto voľbou (karta je pridaná) */
  vyskyt: string | null
  /** pridaná: „48,55 m² · 1 053,92 €“, „pridaná · zatiaľ bez miestností“, „48,55 m² · neráta sa“; inak null */
  suma: string | null
}

/**
 * Karty dlaždice s `kartyVolieb` (§5 `KartyVolieb`): každá voľba parametra kariet (definícia, potom vlastné voľby zákazky)
 * – názov, druhý riadok z údajov položky cenníka, cena za MJ ako v poli ceny (prepis podľa položky, predaj z cenníka),
 * štítok pôvodu (vlastná voľba „vlastná“), obrázok položky a pri pridanej voľbe jej m² a suma (engine – `sumy`).
 * Čitateľ (`cenyDefinicie` null) má ceny zo snímky volieb.
 */
export function kartyVolieb(z: ZakladPohladu, dl: Dlazdica, gen: Pick<VysledokGenerovania, 'vyskyty'>, sumy: Readonly<Record<string, Suma>>, polozky: Readonly<Record<Uuid, PolozkaDefinicie>> = {}): KartaPohladu[] {
  const p = parameterKariet(dl)
  if (!p) return []
  const ceny = cenyOdhadu(z.konfig, z.cenyDefinicie)
  const stav = z.konfig.dlazdice[dl.id]
  const vyskyty = stav?.zapnuta ? stav.vyskyty : []
  const mj = mjL(dl.mj)
  return volbyParametra(z.konfig, dl.id, p).map((v) => {
    const vlastna = !p.volby.some((x) => x.id === v.id)
    const katalog = katalogVolby(v as { katalog?: Uuid | null })
    const prepis = z.konfig.prepisyCien[klucPrepisu(z.definicia, `${dl.id}.${p.id}.${v.id}`, katalog, vlastna)] ?? null
    const c = prepis ? prepis.predajMj : predajKatalogu(katalog, ceny, z.prirazka, zCennika(z))
    const zdroj = zdrojCeny(katalog, prepis, vlastna, { ceny })
    const vyskyt = vyskyty.find((x) => volbaKarty(z.konfig, dl, x) === v.id) ?? null
    const r = vyskyt ? gen.vyskyty[vyskyt.id] : undefined
    let suma: string | null = null
    if (vyskyt && r) {
      if (r.miestnosti.length === 0 && !r.vlastne) suma = 'pridaná · zatiaľ bez miestností'
      else suma = `${textMnozstva(r.mnozstvo, r.mj)} · ${r.hlavnyVypnuty ? 'neráta sa' : eur((sumy[vyskyt.id] ?? { zaokruhlene: '0' }).zaokruhlene)}`
    }
    const polozka = katalog === null ? undefined : polozky[katalog]
    return {
      volba: v.id,
      nazov: v.nazov,
      popis: vlastna ? `vlastná ${malym(p.nazov)} · zadaná v tejto zákazke` : udajePolozky(polozka),
      cena: `${c === null ? '—' : eur(c)} / ${mj}`,
      presne: c !== null && d(c).decimalPlaces() > 2 ? `Presne ${fcislo(c, 2, 4)}${NB}€ / ${mj}` : null,
      stitok: vlastna ? { text: 'vlastná', ton: 'neutral' } : stitokCeny(zdroj),
      obrazok: polozka?.obrazok ?? null,
      vlastna,
      vyskyt: vyskyt?.id ?? null,
      suma,
    }
  })
}

/** Blok výskytu karty (`EditorKarty`): hlavička otvoreného a zbalený riadok. */
export type BlokPohladu = {
  volba: Id | null
  nazov: string
  /** miestnosti výskytu („Obývačka, Spálňa, Detská izba“); bez miestností prázdne */
  kde: string
  /** „48,55 m²“; bez miestností null */
  mnozstvo: string | null
  /** zbalený riadok: „1 053,92 €“, „neráta sa“, bez miestností '' */
  suma: string
  /** hlavička otvoreného: „48,55 m² · spolu 1 053,92 €“, „48,55 m² · neráta sa“, „zatiaľ bez miestností“ */
  meta: string
  obrazok: string | null
  vlastna: boolean
  /** výskyt má miestnosť alebo vlastné množstvo (rezerva a „Z čoho sa to skladá“ sa ukážu) */
  maMiestnost: boolean
}

export function blokKarty(z: ZakladPohladu, dl: Dlazdica, vyskyt: Vyskyt, vysledok: VysledokVyskytu, suma: Suma | undefined, polozky: Readonly<Record<Uuid, PolozkaDefinicie>> = {}): BlokPohladu {
  const p = parameterKariet(dl)
  const volba = volbaKarty(z.konfig, dl, vyskyt)
  const v = p && volba !== null ? volbyParametra(z.konfig, dl.id, p).find((x) => x.id === volba) : undefined
  const vlastna = !!p && !!v && !p.volby.some((x) => x.id === v.id)
  const katalog = v ? katalogVolby(v as { katalog?: Uuid | null }) : null
  const ma = vysledok.miestnosti.length > 0 || vysledok.vlastne
  const q = textMnozstva(vysledok.mnozstvo, vysledok.mj)
  const s = eur((suma ?? { zaokruhlene: '0' }).zaokruhlene)
  const kde = vysledok.vlastne
    ? z.definicia.texty.vlastneMnozstvo
    : vysledok.miestnosti.length === 0
      ? ''
      : kdeVyskytu({ nazvy: vysledok.miestnosti.map((m) => m.nazov), pocetVsetkych: z.miestnosti.length, vlastne: false }, z.definicia.texty)
  return {
    volba,
    nazov: v?.nazov ?? dl.nazov,
    kde,
    mnozstvo: ma ? q : null,
    suma: !ma ? '' : vysledok.hlavnyVypnuty ? 'neráta sa' : s,
    meta: !ma ? 'zatiaľ bez miestností' : `${q} · ${vysledok.hlavnyVypnuty ? 'neráta sa' : `spolu ${s}`}`,
    obrazok: katalog === null ? null : (polozky[katalog]?.obrazok ?? null),
    vlastna,
    maMiestnost: ma,
  }
}

/** Čip „Kam pôjde“: miestnosť s plochou; v inej podlahe (skupina miestností) tlmená s jej menom – ťuk ju presunie. */
export type CipKamPojde = {
  kod: string
  nazov: string
  /** „21,84 m²“, „bez rozmeru“, v inej podlahe „· vinyl“ */
  doplnok: string
  vybrana: boolean
  /** výskyt inej podlahy, v ktorej miestnosť teraz je (presun) a jej názov („Vinyl SPC, klik“) */
  inde: { dlazdica: Id; vyskyt: string; nazov: string } | null
  /** prístupný názov („Kuchyňa, 9,52 m², teraz vinyl – presunúť sem“) */
  nazovPristupny: string
}

/** Kde je miestnosť v skupine miestností (iný výskyt bez vlastného množstva) – dlaždica, výskyt, názov a krátky názov. */
function vlastnikMiestnosti(z: Pick<ZakladPohladu, 'definicia' | 'konfig'>, skupina: Id, kod: string, okrem: string): { dlazdica: Id; vyskyt: string; nazov: string; kratko: string } | null {
  for (const { dlazdica } of dlazdiceModulu(z.definicia, { vlastneDlazdice: [] })) {
    const stav = z.konfig.dlazdice[dlazdica.id]
    if (dlazdica.skupinaMiestnosti !== skupina || !stav?.zapnuta) continue
    const v = stav.vyskyty.find((x) => x.id !== okrem && x.vlastne === null && x.miestnosti.includes(kod))
    if (v) return { dlazdica: dlazdica.id, vyskyt: v.id, nazov: nazovVolbyKarty(z.konfig, dlazdica, v), kratko: kratkoVolbyKarty(z.konfig, dlazdica, v) }
  }
  return null
}

/**
 * Čipy „Kam pôjde“ (§5 `KamPojde`): všetky miestnosti zákazky v poradí s plochou (veličina dlaždice, engine
 * `velicinyMiestnosti`); vybraná = v tomto výskyte; miestnosť inej podlahy tej istej skupiny je tlmená s krátkym menom
 * jej voľby („Kuchyňa · vinyl“) – klik ju presunie (`prepniMiestnost`).
 */
export function cipyKamPojde(z: Pick<ZakladPohladu, 'definicia' | 'konfig' | 'miestnosti' | 'vypocet'>, dl: Dlazdica, vyskyt: Pick<Vyskyt, 'id' | 'miestnosti' | 'vlastne'>): CipKamPojde[] {
  const velicina = velicinaDlazdice(dl)
  const jednotka = jednotkaVeliciny(velicina)
  return [...z.miestnosti]
    .sort((a, b) => a.poradie - b.poradie)
    .map((m) => {
      const vybrana = vyskyt.vlastne === null && vyskyt.miestnosti.includes(m.kod)
      const v = velicinyMiestnosti(m, z.vypocet)
      const plocha = v.chybaRozmer ? 'bez rozmeru' : `${fcislo(v[velicina], 2, 2)}${NB}${jednotka}`
      const vlastnik = vybrana || dl.skupinaMiestnosti === null ? null : vlastnikMiestnosti(z, dl.skupinaMiestnosti, m.kod, vyskyt.id)
      return {
        kod: m.kod,
        nazov: m.nazov,
        doplnok: vlastnik ? `·${NB}${vlastnik.kratko}` : plocha,
        vybrana,
        inde: vlastnik ? { dlazdica: vlastnik.dlazdica, vyskyt: vlastnik.vyskyt, nazov: vlastnik.nazov } : null,
        nazovPristupny: vlastnik ? `${m.nazov}, ${plocha}, teraz ${vlastnik.kratko} – presunúť sem` : `${m.nazov}, ${plocha}`,
      }
    })
}

/** Návrh „Naraz:“ v bloku výskytu: text s počtom miestností, kódy a či ich výskyt už má všetky. */
export type NavrhKarty = { id: Id; text: string; pocet: number; kody: string[]; zapnuty: boolean }

/**
 * „Naraz:“ (§5): návrhy dlaždice (`navrhyMiestnosti`) nad miestnosťami zákazky – výber miestností (`vyberMiestnosti`)
 * alebo miestnosti prepojenia (`vyskytySPrepojenia` nad `ine`); návrh bez miestnosti sa nekreslí. `zapnuty` = výskyt má
 * všetky (`aria-pressed`).
 */
export function navrhyKarty(z: Pick<ZakladPohladu, 'miestnosti' | 'ine'>, dl: Dlazdica, vyskyt: Pick<Vyskyt, 'miestnosti' | 'vlastne'>): NavrhKarty[] {
  return (dl.navrhyMiestnosti ?? []).flatMap((n) => {
    const kody =
      n.vyber.druh === 'podlaPrepojenia'
        ? (() => {
            const vsetky = new Set(vyskytySPrepojenia(dl, z.ine, z.miestnosti).flatMap((g) => g.kody))
            return [...z.miestnosti].sort((a, b) => a.poradie - b.poradie).flatMap((m) => (vsetky.has(m.kod) ? [m.kod] : []))
          })()
        : vyberMiestnosti(n.vyber, z.miestnosti)
    if (kody.length === 0) return []
    return [{ id: n.id, text: `${n.text} · ${kody.length}`, pocet: kody.length, kody, zapnuty: vyskyt.vlastne === null && kody.every((k) => vyskyt.miestnosti.includes(k)) }]
  })
}

/** Pás návrhu z iného konfigurátora: dlaždica, veta a text tlačidla. */
export type PasPrepojeniaPohlad = { dlazdica: Id; veta: string; tlacidlo: string }

/**
 * Pás návrhu (§5 `PasPrepojenia`) nad kartami kroku: dlaždica kroku s `prepojenie`, ktorej návrh (`navrhPrepojenia` –
 * miestnosti iného konfigurátora, ktoré ešte nemajú výskyt skupiny) nie je prázdny. Veta „V Stavbe – práca sa kladie
 * plávajúca podlaha v miestnostiach Obývačka, Spálňa, Detská izba a Chodba (53,24 m²).“ („aj v miestnosti …“, keď
 * niektoré už podlahu majú; plocha z engine `suctyMiestnosti`), tlačidlo z definície („{volby}“ = krátke mená volieb
 * s veľkým písmenom – „Laminát“, „Laminát a vinyl“). Nič na návrh = null (pás zmizne).
 */
export function pasPrepojenia(z: Pick<ZakladPohladu, 'definicia' | 'konfig' | 'miestnosti' | 'vypocet' | 'ine'>, krok: Krok): PasPrepojeniaPohlad | null {
  for (const dl of krok.dlazdice) {
    const p = dl.prepojenie
    if (!p) continue
    const navrh = navrhPrepojenia(z.definicia, z.konfig, dl, z.ine, z.miestnosti)
    if (navrh.length === 0) continue
    const vsetky = vyskytySPrepojenia(dl, z.ine, z.miestnosti).reduce((s, g) => s + g.kody.length, 0)
    const kody = new Set(navrh.flatMap((g) => g.kody))
    const miestnosti = [...z.miestnosti].sort((a, b) => a.poradie - b.poradie).filter((m) => kody.has(m.kod))
    const velicina = velicinaDlazdice(dl)
    const s = suctyMiestnosti(miestnosti, z.vypocet)
    const hodnota = velicina === 'obvod' || velicina === 'obvodBezDveri' ? s.obvod : velicina === 'steny' ? s.steny : s.podlaha
    const aj = vsetky > kody.size ? 'aj ' : ''
    const kde = `${miestnosti.length === 1 ? 'v miestnosti' : 'v miestnostiach'} ${zoznam(miestnosti.map((m) => m.nazov))}`
    const par = parameterKariet(dl) ?? (dl.parametre.find((x) => x.id === p.parameter && 'volby' in x) as ParameterSVolbamiPohladu | undefined) ?? null
    const volby = navrh.map((g) => {
      const v = par ? volbyParametra(z.konfig, dl.id, par).find((x) => x.id === g.volba) : undefined
      return v ? (v.kratko ?? malym(v.nazov)) : g.volba
    })
    return {
      dlazdica: dl.id,
      veta: `${p.veta} ${aj}${kde} (${fcislo(hodnota, 2, 2)}${NB}${jednotkaVeliciny(velicina)}).`,
      tlacidlo: p.tlacidlo.replace('{volby}', velkym(zoznam([...new Set(volby)]))),
    }
  }
  return null
}

type ParameterSVolbamiPohladu = Extract<Dlazdica['parametre'][number], { volby: unknown }>

/** Veta rezervy výskytu: „46,24 m² + 5 % = **48,55 m²**“ (súčet miestností pred rezervou, percento, výsledok). */
export function vetaRezervy(v: Pick<VysledokVyskytu, 'rezerva' | 'mnozstvo' | 'mj'>): CastTextu[] | null {
  if (!v.rezerva) return null
  const j = mjL(v.mj)
  return [t(`${fcislo(v.rezerva.zaklad, 2, 2)}${NB}${j} + ${fcislo(v.rezerva.percento, 0, 2)}${NB}% = `), t(`${fcislo(v.mnozstvo, 2, 2)}${NB}${j}`, true)]
}

/** Dlaždice, ktoré sa rátajú z tejto (súčasť `kusyDlazdic` nad jej značkou, odvodené množstvo z nej) – v poradí definície. */
function zavisleDlazdice(definicia: DefiniciaKonfiguratora, dl: Dlazdica): Dlazdica[] {
  const znacky = dl.znacky ?? []
  return dlazdiceModulu(definicia, { vlastneDlazdice: [] })
    .map((x) => x.dlazdica)
    .filter((x) => x.id !== dl.id && ((x.mnozstvo.druh === 'odvodene' && x.mnozstvo.zDlazdice === dl.id) || x.sucasti.some((s) => s.mnozstvo.druh === 'kusyDlazdic' && znacky.includes(s.mnozstvo.znacka))))
}

/** Hlavný riadok výskytu v bloku karty („Z čoho sa to skladá“): prepínač, položka, veta rezervy, pole ceny, suma. */
export type HlavnyRiadokPohlad = {
  /** „Podlaha“ (`nazovHlavnej`) */
  nazov: string
  /** položka cenníka („Podlaha laminátová HOME Classic, klik sys.“), vlastná voľba jej názov */
  polozka: string
  zapnuty: boolean
  veta: CastTextu[] | null
  cena: CenaPohladu
  /** zapnutý „1 053,92 €“; vypnutý „+ 1 053,92 €“ (koľko by pridal); bez ceny '' */
  suma: string
  /** vypnutý: „Neráta sa – napríklad keď to kupuje klient sám. Podložka pod podlahu, … sa rátajú ďalej.“ */
  nerata: string | null
}

export function hlavnyRiadok(z: ZakladPohladu, dl: Dlazdica, vyskyt: Vyskyt, vysledok: VysledokVyskytu, suma: Suma | undefined, polozky: Readonly<Record<Uuid, PolozkaDefinicie>> = {}): HlavnyRiadokPohlad {
  const ceny = cenyOdhadu(z.konfig, z.cenyDefinicie)
  const katalog = vysledok.cena.katalog
  const cena = cenaPohladu(z, vysledok.cena, vysledok.mj)
  const vypnuty = vysledok.hlavnyVypnuty === true
  let s = ''
  if (!vypnuty) s = eur((suma ?? { zaokruhlene: '0' }).zaokruhlene)
  else {
    const r = riadokCeny(katalog, vysledok.cena.prepis, ceny, z.prirazka, { mnozstvo: vysledok.mnozstvo, predajZCennika: zCennika(z) })
    s = r.predaj === null ? '' : `+${NB}${eur(r.predaj)}`
  }
  const zavisle = zavisleDlazdice(z.definicia, dl).map((x) => malym(x.nazov))
  return {
    nazov: dl.nazovHlavnej,
    polozka: (katalog === null ? undefined : (ceny[katalog]?.nazov ?? polozky[katalog]?.nazov)) ?? nazovVolbyKarty(z.konfig, dl, vyskyt),
    zapnuty: !vypnuty,
    veta: vetaRezervy(vysledok),
    // názov voľby je v hlavičke bloku – pri poli ceny sa neopakuje; vlastná voľba (karta „+ Iná …“) má štítok „vlastná“
    cena: { ...cena, popis: '', ...(cena.zdroj === 'vlastna' ? { stitok: { text: 'vlastná', ton: 'neutral' as const } } : {}) },
    suma: s,
    nerata: vypnuty ? `Neráta sa – napríklad keď to kupuje klient sám.${zavisle.length > 0 ? ` ${velkym(zoznam(zavisle))} sa rátajú ďalej.` : ''}` : null,
  }
}

/** Tiché vety bloku výskytu (`Dlazdica.poznamky`): podmienka nad voľbami výskytu a voliteľne stavom modulu („kým …“). */
export function poznamkyVyskytu(z: Pick<ZakladPohladu, 'definicia' | 'konfig'>, dl: Dlazdica, vyskyt: Pick<Vyskyt, 'parametre'>): string[] {
  const hodnoty = hodnotyVyskytu(z.konfig, dl, vyskyt)
  return (dl.poznamky ?? []).filter((p) => (p.ak === undefined || platiPodmienkaVyskytu(p.ak, hodnoty)) && (p.kym === undefined || platiStav(z.definicia, z.konfig, p.kym))).map((p) => p.text)
}

/**
 * Rozpis pravidla `kusyDlazdic` s podmienkou (`zDlazdic.vyskyty`): „Laminát HOME Classic 48,55 m² · Vinyl SPC, klik má
 * podložku v sebe“ – výskyt, ktorý sa ráta, s množstvom; ktorý nie, s `textMimo`. Bez rozpisu výskytov null.
 */
export function rozpisZDlazdic(z: Pick<ZakladPohladu, 'definicia' | 'konfig'>, s: Pick<SucastVyskytu, 'zDlazdic'>, pravidlo: Sucast['mnozstvo']): string | null {
  const vyskyty = s.zDlazdic?.vyskyty
  if (!vyskyty || vyskyty.length === 0) return null
  const tvar = s.zDlazdic?.tvary[2] ?? ''
  const mimo = pravidlo.druh === 'kusyDlazdic' ? pravidlo.textMimo : undefined
  const casti = vyskyty.flatMap((x) => {
    const dl = najdiDlazdicu(z.definicia, x.dlazdica)
    const v = z.konfig.dlazdice[x.dlazdica]?.vyskyty.find((y) => y.id === x.vyskyt)
    const nazov = dl && v ? nazovVolbyKarty(z.konfig, dl, v) : (dl?.nazov ?? x.dlazdica)
    if (x.rata) return d(x.pocet).gt(0) ? [`${nazov} ${fcislo(x.pocet, 0, 2)}${NB}${tvar}`] : []
    return mimo ? [`${nazov} ${mimo}`] : []
  })
  return casti.length > 0 ? casti.join(' · ') : null
}

/** Pole čísla pravidla `hlavne` vo vete: hodnota, pôvodná, upravené, jednotka a prístupný názov. */
export type PoleVety = CisloPravidla & { pole: 'rezerva' | 'delitel'; pred: string; jednotka: string; nazovPola: string; povodneText: string }

/** Veta dopočítaného počtu z hlavného množstva (§5): „**20 ks** – obvod miestností bez dverí 43,60 m + [5] % · lišta má [2,4] m“. */
export type VetaHlavneho = { pocet: string; zaklad: string; rezerva: PoleVety | null; delitel: PoleVety | null }

const TEXT_ZAKLADU: Readonly<Record<string, string>> = { obvod: 'obvod miestností', obvodBezDveri: 'obvod miestností bez dverí', pocetMiestnosti: 'počet miestností' }

/**
 * Veta pravidla `hlavne` s rezervou alebo deliteľom (`SucastVyskytu.zHlavneho`): počet, základ (veličina odvodeného
 * množstva dlaždice – „obvod miestností bez dverí 43,60 m“), pole rezervy („+ [5] %“) a pole deliteľa („lišta má [2,4] m“
 * – text z pravidla); každé pole má vlastné „upravené · pôvodne …“. Bez `zHlavneho` null.
 */
export function vetaHlavneho(dl: Pick<Dlazdica, 'mnozstvo' | 'mj'>, s: Pick<SucastVyskytu, 'zHlavneho' | 'mnozstvo' | 'mj'>, pravidlo: Sucast['mnozstvo']): VetaHlavneho | null {
  const zh = s.zHlavneho
  if (!zh) return null
  const velicina = dl.mnozstvo.druh === 'odvodene' ? dl.mnozstvo.velicina : null
  const jz = velicina === 'obvod' || velicina === 'obvodBezDveri' ? 'm' : mjL(dl.mj)
  const textD = pravidlo.druh === 'hlavne' ? (pravidlo.textDelitela ?? 'jeden kus na') : 'jeden kus na'
  return {
    pocet: textMnozstvaRiadku(s.mnozstvo, s.mj),
    zaklad: `${velicina ? TEXT_ZAKLADU[velicina] : 'množstvo'} ${fcislo(zh.zaklad, 2, 2)}${NB}${jz}`,
    rezerva: zh.rezerva
      ? { ...zh.rezerva, pole: 'rezerva', pred: '+', jednotka: '%', nazovPola: 'Rezerva v percentách', povodneText: `pôvodne ${fcislo(zh.rezerva.povodne, 0, 3)}${NB}%` }
      : null,
    delitel: zh.delitel
      ? { ...zh.delitel, pole: 'delitel', pred: textD, jednotka: jz, nazovPola: `${velkym(textD)} (${jz})`, povodneText: `pôvodne ${fcislo(zh.delitel.povodne, 0, 3)}${NB}${jz}` }
      : null,
  }
}

/** Čip „Kde“ pri dlaždici s vynechanými miestnosťami (lišty): miestnosť s hodnotou („Obývačka 17,20 m“), zapnutá / vypnutá. */
export type CipVynechania = { kod: string; nazov: string; hodnota: string; zapnuta: boolean }

/**
 * Čipy „Kde“ (§5 `CipyVynechania`): miestnosti odvodeného množstva v poradí zákazky – zapnuté (`VysledokVyskytu.miestnosti`
 * s hodnotou veličiny) a vynechané (`vynechane`); ťuk vypne / zapne (`prepniVynechanu`).
 */
export function cipyVynechania(z: Pick<ZakladPohladu, 'miestnosti'>, dl: Pick<Dlazdica, 'mnozstvo' | 'mj'>, v: Pick<VysledokVyskytu, 'miestnosti' | 'vynechane'>): CipVynechania[] {
  const velicina = dl.mnozstvo.druh === 'odvodene' ? dl.mnozstvo.velicina : null
  const j = velicina === 'obvod' || velicina === 'obvodBezDveri' ? 'm' : mjL(dl.mj)
  const poradie = new Map(z.miestnosti.map((m) => [m.kod, m.poradie]))
  const vsetky = [...v.miestnosti.map((m) => ({ m, zapnuta: true })), ...(v.vynechane ?? []).map((m) => ({ m, zapnuta: false }))]
  return vsetky
    .sort((a, b) => (poradie.get(a.m.kod) ?? 0) - (poradie.get(b.m.kod) ?? 0))
    .map(({ m, zapnuta }) => ({ kod: m.kod, nazov: m.nazov, hodnota: m.chybaRozmer ? 'bez rozmeru' : `${fcislo(m.hodnota, 2, 2)}${NB}${j}`, zapnuta }))
}

/** Dlaždica s počtom miestností ako návrhom (`odvodene.pocetMiestnosti` – prechodové lišty): počítadlo nad vlastným množstvom. */
export function jePocetSNavrhom(dl: Pick<Dlazdica, 'mnozstvo'>): boolean {
  return dl.mnozstvo.druh === 'odvodene' && dl.mnozstvo.velicina === 'pocetMiestnosti'
}

/** Veta pri počítadle s návrhom: „Návrh: 2 – o jednu menej než …“ / veta pri jednej miestnosti / „upravené · návrh 4“. */
export type VetaNavrhu = { upravene: boolean; text: string }

export function vetaNavrhu(definicia: DefiniciaKonfiguratora, dl: Dlazdica, v: VysledokVyskytu): VetaNavrhu | null {
  if (dl.mnozstvo.druh !== 'odvodene' || v.navrh === undefined) return null
  const navrh = fcislo(v.navrh, 0, 0)
  if (v.vlastne) return { upravene: true, text: `návrh ${navrh}` }
  if (v.miestnosti.length === 0) return { upravene: false, text: rozpisVyskytu(definicia, dl, v).prazdne ?? '' }
  if (v.miestnosti.length === 1 && dl.mnozstvo.popisJedna) return { upravene: false, text: dl.mnozstvo.popisJedna }
  return { upravene: false, text: `Návrh: ${navrh}${dl.mnozstvo.popis ? ` – ${dl.mnozstvo.popis}` : ''}` }
}

/** Hlavná súčasť dlaždice (`Sucast.hlavna`) – nesie dlaždicu bez hlavného riadku (podložka, lišty). */
export function hlavnaSucast(dl: Pick<Dlazdica, 'sucasti'>): Sucast | null {
  return dl.sucasti.find((s) => s.hlavna === true) ?? null
}

function jeHlavnaSucast(definicia: DefiniciaKonfiguratora, dlazdica: Id, sucast: Id): boolean {
  return najdiDlazdicu(definicia, dlazdica)?.sucasti.find((s) => s.id === sucast)?.hlavna === true
}

/** Dlaždica kreslí telo hneď (bez riadku výskytu): bez opakovania a s hlavnou súčasťou (podložka, lišty). */
export function teloHned(dl: Pick<Dlazdica, 'opakovanie' | 'sucasti'>): boolean {
  return dl.opakovanie === null && hlavnaSucast(dl) !== null
}

/**
 * Hlavička dlaždice s hlavnou súčasťou alebo s počtom s návrhom (§5): zapnutá „4 bal · 197,78 €“ (množstvo hlavnej súčasti
 * alebo výskytu a suma), pri nule „zatiaľ 0 bal“; vypnutá s hlavnou súčasťou cena jej položky „49,45 € / bal“. Inak null
 * (hlavička ako doteraz).
 */
export function hlavickaDoplnku(z: ZakladPohladu, dl: Dlazdica, vysledok: VysledokVyskytu | undefined, suma: Suma | undefined): CenaHlavicky | null {
  const s = hlavnaSucast(dl)
  if (!s && !jePocetSNavrhom(dl)) return null
  if (vysledok) {
    const sv = s ? vysledok.sucasti.find((x) => x.id === s.id) : undefined
    const q = sv ? sv.mnozstvo : vysledok.mnozstvo
    const mj = sv ? sv.mj : vysledok.mj
    if (d(q).isZero()) return { text: `zatiaľ ${textMnozstvaRiadku('0', mj)}`, bezCeny: false }
    return { text: `${textMnozstvaRiadku(q, mj)} · ${eur((suma ?? { zaokruhlene: '0' }).zaokruhlene)}`, bezCeny: false }
  }
  if (!s) return null
  const katalog = s.cena.druh === 'katalog' ? s.cena.katalog : null
  const ceny = cenyOdhadu(z.konfig, z.cenyDefinicie)
  const prepis = z.konfig.prepisyCien[klucPrepisu(z.definicia, `${dl.id}/${s.id}`, katalog)]
  const c = prepis ? prepis.predajMj : predajKatalogu(katalog, ceny, z.prirazka, zCennika(z))
  if (c === null) return { text: 'bez ceny', bezCeny: true }
  return { text: `${eur(c)} / ${mjL(s.mj ?? dl.mj)}`, bezCeny: false }
}

/**
 * „Odkiaľ“ riadku rozpočtu (§5) z polí výsledku 05: hlavný riadok s rezervou „46,24 m² + 5 %“, počet s návrhom „návrh“ /
 * „zadané“, súčasť s deliteľom plochy „1 bal na 15 m²“, súčasť z hlavného množstva „obvod 43,60 m + 5 %, lišta má 2,4 m“.
 * Riadky 01 – 04 také polia nemajú – null.
 */
export function odkialRiadku(definicia: DefiniciaKonfiguratora, gen: Pick<VysledokGenerovania, 'vyskyty'>, r: Pick<GenerovanyRiadok, 'vyskyt' | 'dlazdica' | 'sucast'>): string | null {
  const v = gen.vyskyty[r.vyskyt]
  if (!v) return null
  if (r.sucast === null) {
    if (v.rezerva) return `${fcislo(v.rezerva.zaklad, 2, 2)}${NB}${mjL(v.mj)} + ${fcislo(v.rezerva.percento, 0, 2)}${NB}%`
    if (v.navrh !== undefined) return v.vlastne ? 'zadané' : 'návrh'
    return null
  }
  const s = v.sucasti.find((x) => x.id === r.sucast)
  const dl = najdiDlazdicu(definicia, r.dlazdica)
  const pravidlo = dl?.sucasti.find((x) => x.id === r.sucast)?.mnozstvo
  if (!s || !dl || !pravidlo) return null
  if (s.zHlavneho) {
    const velicina = dl.mnozstvo.druh === 'odvodene' ? dl.mnozstvo.velicina : null
    const jz = velicina === 'obvod' || velicina === 'obvodBezDveri' ? 'm' : mjL(dl.mj)
    const zaklad = `${velicina === 'obvod' || velicina === 'obvodBezDveri' ? 'obvod ' : ''}${fcislo(s.zHlavneho.zaklad, 2, 2)}${NB}${jz}`
    const rez = s.zHlavneho.rezerva ? ` + ${fcislo(s.zHlavneho.rezerva.hodnota, 0, 3)}${NB}%` : ''
    const textD = pravidlo.druh === 'hlavne' ? (pravidlo.textDelitela ?? 'jeden kus na') : 'jeden kus na'
    const del = s.zHlavneho.delitel ? `, ${textD} ${fcislo(s.zHlavneho.delitel.hodnota, 0, 3)}${NB}${jz}` : ''
    return `${zaklad}${rez}${del}`
  }
  if (s.zDlazdic?.delitel && pravidlo.druh === 'kusyDlazdic' && pravidlo.textDelitela !== undefined) return `1${NB}${mjL(s.mj)} na ${fcislo(s.zDlazdic.delitel.hodnota, 0, 3)}${NB}${s.zDlazdic.tvary[2]}`
  return null
}
