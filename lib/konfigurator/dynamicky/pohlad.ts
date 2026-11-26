/**
 * Texty a stavy obrazovky dynamického konfigurátora (docs/KONFIGURATOR-DYNAMICKY.md §6.2 „pohlad.ts“, §6.3) – čisté
 * funkcie nad voľbami, generovaním a výsledkom enginu. Peniaze a množstvá počíta iba engine (`lib/kalkulacia`):
 * ceny / MJ hypotetických riadkov (`vypocitajPolozku`), sumy výskytov, dlaždíc a krokov nad skutočnými riadkami
 * (`sucetRiadkov`), odhady (`odhadVolieb`). Tu sa iba vyberá, zoskupuje a formátuje (`eur`, `fcislo` – bez `Intl`).
 */
import { sucetRiadkov, vypocitajPolozku } from '@/lib/kalkulacia'
import { cislo, cisloN, d } from '@/lib/kalkulacia/desatinne'
import { eur, fcislo, mjL, NB, plural, tvarBalenia } from '@/lib/kalkulacia/format'
import type { Cislo, Miestnost, Polozka, Suma, VypocetMiestnosti, VysledokModulu, VysledokPolozky } from '@/lib/kalkulacia/typy'
import {
  cenaPodlaVolby,
  dlazdiceModulu,
  hodnotyVyskytu,
  jeParameterSVolbami,
  jeViditelny,
  katalogCeny,
  kdeVyskytu,
  klucAko,
  klucPrepisu,
  kratkyPopis,
  kusyVyskytu,
  mnozstvoPrac,
  nakupZoSnimky,
  najdiDlazdicu,
  navrhMnozstva,
  obsadeneMiestnosti,
  odhadVolieb,
  parametreSpotreby,
  pasmoPravidla,
  platiStav,
  poliaCeny,
  polozkaZRiadku,
  praceSkupiny,
  praceZdrojov,
  pridajZoStartu,
  TEXT_MIESTA_VECI,
  volbyParametra,
  zdrojeDefinicie,
  zvolenaVolba,
  zvysokNavrhu,
  type PraceZdrojov,
  type VstupGenerovania,
} from '@/lib/kalkulacia/konfigurator'
import type {
  CenaVyskytu,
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
} from '@/lib/kalkulacia/konfigurator/typy'
import { modulPodlaKodu } from '@/lib/moduly'
import { adresaSkladania } from '../skladanie'
import { jeZapnuta, zapniDlazdicu } from './akcie'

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
 * nákup / MJ, riadok = množstvo × predaj). Tou istou cestou vzniká generovaný riadok (`poliaCeny`).
 */
export function riadokCeny(
  katalog: Uuid | null,
  prepis: PrepisCeny | null,
  ceny: Readonly<Record<Uuid, SnimkaCeny>>,
  prirazka: Cislo,
  { koeficient = '1', mnozstvo = '1' }: { koeficient?: Cislo; mnozstvo?: Cislo } = {},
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
      ...poliaCeny(katalog, prepis, { ceny }, d(koeficient)),
      katalogPolozkaId: katalog,
      vzorka: null,
    },
    { id: 'odhad', sekciaId: 's', poradie: 0 },
  )
  return vypocitajPolozku(polozka, { prirazkaModulu: prirazka, vymery: null })
}

/** Predaj / MJ položky cenníka (bez prepisu, bez príplatku) pri prirážke modulu; bez ceny null. */
export function predajKatalogu(katalog: Uuid | null, ceny: Readonly<Record<Uuid, SnimkaCeny>>, prirazka: Cislo): Cislo | null {
  return katalog === null ? null : riadokCeny(katalog, null, ceny, prirazka).predajMj
}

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
      const c = prepis ? prepis.predajMj : predajKatalogu(katalog, ceny, z.prirazka)
      if (c !== null) cenoveVolby.push(c)
    }
  }
  const od = minimum(cenoveVolby)
  if (od !== null) return { text: `od ${eur(od)} / ${mj}`, bezCeny: false }
  const katalog = katalogCeny(dl.cena, hodnotyVyskytu(z.konfig, dl, { parametre: {} }))
  const prepis = z.konfig.prepisyCien[klucPrepisu(z.definicia, dl.id, katalog, vlastna !== null)]
  const c = prepis ? prepis.predajMj : predajKatalogu(katalog, ceny, z.prirazka)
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
    const c = prepis ? prepis.predajMj : predajKatalogu(katalog, ceny, z.prirazka)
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
    podlaKroku.set(v.krok, { kluce: [...k.kluce, ...v.riadky], pocet: k.pocet + (riadky ? v.riadky.length : 1) })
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
  const predajK = predajKatalogu(cena.katalog, ceny, z.prirazka)
  const predajMj = cena.prepis?.predajMj ?? predajK
  const nakup = cena.prepis?.nakupMj ?? cisloN(nakupZoSnimky(snimka))
  const priplatky = cena.priplatky.map((p) => `+ ${fcislo(p.percento, 0, 2)}${NB}% ${p.nazov.toLowerCase()}`)
  const po = priplatky.length > 0 && predajMj !== null ? riadokCeny(cena.katalog, cena.prepis, ceny, z.prirazka, { koeficient: cena.koeficient }).predajMj : null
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
      const r = riadokCeny(s.katalog, prepis, ceny, z.prirazka, { mnozstvo: s.mnozstvo })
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
    const start = o.vyskyt ? startOdporucania({ dlazdica: o.dlazdica, vyskyt: o.vyskyt }) : null
    let hypoteza: KonfigModulu
    if (start) {
      const p = pridajZoStartu(z.definicia, start, { ...z.konfig, ceny }, z.miestnosti, z.vypocet, k.noveId, z.zdroje)
      // nič by sa nepridalo (návrh bez miestnosti s oknom) – odporúčanie sa neponúkne
      if (p.pridane.length === 0) continue
      hypoteza = p.konfig
    } else hypoteza = zapniDlazdicu(k, { ...z.konfig, ceny }, o.dlazdica).konfig
    const odhad = odhadVolieb({ definicia: z.definicia, konfig: hypoteza, miestnosti: z.miestnosti, vypocet: z.vypocet, zdroje: z.zdroje ?? {}, prirazka: z.prirazka })
    const suma = eur((odhad.dlazdice[o.dlazdica] ?? { zaokruhlene: '0' }).zaokruhlene)
    let oznam: string | null = null
    if (start) {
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

/** Zoznam „A, B a C“. */
const zoznam = (casti: readonly string[]) => (casti.length <= 1 ? (casti[0] ?? '') : `${casti.slice(0, -1).join(', ')} a ${casti.at(-1)}`)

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
    const p = pridajZoStartu(z.definicia, s, { ...z.konfig, ceny }, z.miestnosti, z.vypocet, idOdhadu(), z.zdroje)
    const o = odhadVolieb({ definicia: z.definicia, konfig: p.konfig, miestnosti: z.miestnosti, vypocet: z.vypocet, zdroje: z.zdroje ?? {}, prirazka: z.prirazka })
    if (s.vsetkyZPrace && z.zdroje && o.pocetRiadkov === 0) return []
    const bezMiesta = p.preskocene.flatMap((x) => (x.dovod === 'bezMiesta' ? [{ nazov: x.dlazdica.nazov, miesto: TEXT_MIESTA_VECI[x.miesto] }] : []))
    const miesta = [...new Set(bezMiesta.map((x) => x.miesto))]
    const nedostupny = p.pridane.length === 0 && bezMiesta.length > 0 ? `Najprv pridajte ${zoznam(miesta)}.` : null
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

/** Modul nemá žiadny výskyt (rýchle štarty sa ukážu; pôvodné položky sa nerátajú). */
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
}

export type KrokRozpoctu = { krok: Id; nazov: string; suma: string; riadky: RiadokRozpoctu[] }

/** Cieľ skoku „bez ceny – doplňte“: výskyt (pole ceny) alebo pôvodná položka (tabuľkový pohľad). */
export type CielBezCeny = { druh: 'vyskyt'; vyskyt: string; dlazdica: Id; krok: Id; sucast: Id | null } | { druh: 'polozka'; id: string }

export type ZoznamRozpoctu = {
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

/**
 * Zoznam rozpočtu naživo: generované riadky po krokoch (poradie generátora) so sumou kroku, skupina „Pôvodné položky
 * (N) · suma“ (riadky bez `konfigKluc`, rozhodnutie 3) a prvý cieľ „bez ceny“ (generovaný, potom pôvodný).
 */
export function zoznamRozpoctu(definicia: DefiniciaKonfiguratora, gen: VysledokGenerovania, polozky: readonly Polozka[], vm: VysledokModulu): ZoznamRozpoctu {
  const podlaKluca = new Map(polozky.flatMap((p) => (p.konfigKluc === null ? [] : [[p.konfigKluc, p] as const])))
  const podlaKroku = new Map<Id, { riadky: RiadokRozpoctu[]; ids: string[] }>()
  let prvaBezCeny: CielBezCeny | null = null
  for (const r of gen.riadky) {
    const p = podlaKluca.get(r.konfigKluc)
    if (!p) continue
    const vp = vm.polozky[p.id]
    const riadok = riadokRozpoctu(p, vp, r.vzorka, r.sucast !== null)
    const k = podlaKroku.get(r.krok) ?? { riadky: [], ids: [] }
    podlaKroku.set(r.krok, { riadky: [...k.riadky, riadok], ids: [...k.ids, p.id] })
    if (riadok.bezCeny && prvaBezCeny === null) prvaBezCeny = { druh: 'vyskyt', vyskyt: r.vyskyt, dlazdica: r.dlazdica, krok: r.krok, sucast: r.sucast }
  }
  const kroky = definicia.kroky.flatMap((k) => {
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
  return zdrojeDefinicie(z.definicia).map((kod) => {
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
  const kod = zdrojeDefinicie(definicia)[0]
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
    const c = prepis ? prepis.predajMj : predajKatalogu(katalog, ceny, z.prirazka)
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
    if (riadkyVeci && d(s.mnozstvo).isZero()) continue
    const prepis = z.konfig.prepisyCien[s.klucCeny] ?? null
    const r = riadokCeny(s.katalog, prepis, ceny, z.prirazka, { mnozstvo: s.mnozstvo })
    if (!def.zapnuta && !s.zapnuta) {
      const skupina = def.cip === undefined ? undefined : esteSaHodi.find((e) => e.nazov === def.cip && e.sucasti.length > 0 && dl.sucasti.find((x) => x.id === e.id)?.cip === def.cip)
      if (skupina) {
        skupina.sucasti.push(s.id)
        continue
      }
      const c = riadokCeny(s.katalog, prepis, ceny, z.prirazka)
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
    riadky.push({
      ...(cip ? { cip } : {}),
      ...(parameterCeny !== null ? { parameterCeny } : {}),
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
export function pasMiestnosti(definicia: DefiniciaKonfiguratora): { ukaz: boolean; plochy: boolean } {
  const zdroje = dlazdiceModulu(definicia, { vlastneDlazdice: [] }).map((x) => x.dlazdica.mnozstvo.druh)
  const plochy = zdroje.some((z) => z === 'miestnosti' || z === 'odvodene')
  return { ukaz: plochy || zdroje.includes('kusyVMiestnostiach'), plochy }
}

/** Súhrn miestností bez plôch: „7 miestností · 4 s oknom“ (žiadna s oknom: „· bez okna“); bez miestností prázdne. */
export function suhrnMiestnostiBezPloch(miestnosti: readonly Pick<Miestnost, 'okna'>[]): string {
  if (miestnosti.length === 0) return ''
  const sOknom = miestnosti.filter((m) => m.okna > 0).length
  return `${plural(miestnosti.length, 'miestnosť', 'miestnosti', 'miestností')} · ${sOknom > 0 ? `${sOknom} s oknom` : 'bez okna'}`
}

/** Prázdny rozpočet naživo: „Kliknite na vec …“ pri definícii s vecami, „… na prácu …“ inak, materiál z prác vlastný text. */
export function textPrazdnehoRozpoctu(definicia: DefiniciaKonfiguratora, material: boolean): string {
  if (material) return 'Pridajte materiál k práci a hneď uvidíte cenu.'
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
