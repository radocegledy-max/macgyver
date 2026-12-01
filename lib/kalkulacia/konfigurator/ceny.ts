/**
 * Ceny generovaných riadkov (docs/KONFIGURATOR-DYNAMICKY.md §3.3, §3.6):
 *
 * - cena hlavného riadku: viditeľné cenové parametre od posledného k prvému, vyhrá prvý, ktorého zvolená voľba má
 *   cenu (prepis v zákazke → položka cenníka voľby → pásmo pravidla podľa rozmeru), inak cena dlaždice;
 * - príplatky: koeficient Π(1 + p / 100) viditeľných príplatkov násobí všetky cenové polia hlavného riadku (súčasti nie);
 * - snímka cenníka v režime `list` → `list`, inak `inherit` s nákupom; bez ceny `inherit` bez nákupu (engine: „bez ceny“);
 * - prepis (predaj / MJ pred príplatkom) → `fixed`, pevná cena = predaj × koeficient, nákup = (nákup prepisu ?? nákup
 *   položky cenníka zo snímky) × koeficient;
 * - ceny sa zaokrúhľujú na 4 desatinné miesta ROUND_HALF_UP (ako `cenaZmenenaOPercento`);
 * - kľúč prepisu (docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §3.2 krok 7, §4.6): pri `prepisPodlaPolozky` definície má riadok
 *   s položkou cenníka kľúč `k-<uuid položky>` (cena platí pre položku v celom module), inak kľúč dlaždice / voľby /
 *   súčasti ako doteraz; súčasť dlaždice bez hlavného riadku s cenou podľa cenového parametra (`cenaPodlaVolby`) má
 *   kľúč voľby `<dlazdica>.<parameter>.<voľba>` (vlastný radiátor – cena „cestuje“ s voľbou, nie so súčasťou).
 *
 * - predaj z cenníka (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §3.3): pri `predajZCennika` definície, bez prepisu a so
 *   `SnimkaCeny.predaj` (položka s vlastnou cenou) ide riadok ako `own` – nákup ako inak, prirážka = predaj ÷ nákup − 1
 *   na 10 desatinných miest (stĺpec `vlastna_prirazka`), predaj / MJ v engine = predaj cenníka (± 1e-10).
 *
 * - cenník ako nákup (kolo k25, R3): pri `cennikAkoNakup` definície ide položka s cenníkovou cenou ako `inherit` s nákupom
 *   r4(cenník × (1 − rabat)) – „naša cena“; predaj = nákup × (1 + prirážka modulu). Cenníková cena a rabat ostanú iba
 *   v snímke (zobrazenie `cenaZCennika`). Bez poľa režim `list` ako doteraz.
 *
 * Generátor nečíta cenník živý, iba snímku `konfig.ceny`.
 */
import type { Desatinne } from '../desatinne'
import { cislo, d, D, JEDNA, STO } from '../desatinne'
import type { Cislo } from '../typy'
import type { HodnotyVyskytu, ZvolenaHodnota } from './podmienky'
import { jeViditelny, zvolenaVolba } from './podmienky'
import type {
  Cena,
  CenaVyskytu,
  DefiniciaKonfiguratora,
  Dlazdica,
  Id,
  KonfigModulu,
  ParameterCeny,
  PrepisCeny,
  PravidloRozsahu,
  RezimGenerovaneho,
  SnimkaCeny,
  Sucast,
  Uuid,
  VolbaCeny,
  VolbaPriplatku,
  ZdrojCeny,
} from './typy'

/** Zaokrúhlenie ceny MJ na 4 desatinné miesta ROUND_HALF_UP. */
export function r4(x: Desatinne): Desatinne {
  return x.toDecimalPlaces(4, D.ROUND_HALF_UP)
}

/** Prirážka položky s vlastnou cenou: predaj ÷ nákup − 1 na 10 desatinných miest (ROUND_HALF_UP, stĺpec `podiel`). */
export function prirazkaZPredaja(predajMj: Cislo, nakupMj: Cislo): Cislo {
  return cislo(d(predajMj).div(d(nakupMj)).minus(JEDNA).toDecimalPlaces(10, D.ROUND_HALF_UP))
}

/**
 * Predaj / MJ položky s vlastnou prirážkou (`katalog_polozka.vlastna_prirazka`, §3.3 a rozhodnutie koordinátora k15):
 * round4(nákup × (1 + vlastná prirážka)) – iba pri cene bez cenníkovej ceny a s nákupom > 0, inak null (položka sa
 * ráta prirážkou konfigurátora). Snímka cien ho nesie ako `SnimkaCeny.predaj`.
 */
export function predajPriVlastnejPrirazke(c: { nakupMj: Cislo | null; cennikovaCena: Cislo | null }, vlastnaPrirazka: Cislo | null): Cislo | null {
  if (vlastnaPrirazka === null || c.cennikovaCena !== null || c.nakupMj === null || !d(c.nakupMj).gt(0)) return null
  return cislo(r4(d(c.nakupMj).times(JEDNA.plus(d(vlastnaPrirazka)))))
}

/**
 * Najkratšia prirážka, ktorá z nákupu dá presne predaj / MJ na 4 desatinné miesta (seed 04 – vlastná prirážka položky
 * z histórie cien): najprv na 2, potom na 4 desatinné miesta, inak round10(predaj ÷ nákup − 1). Nákup > 0.
 */
export function najkratsiaPrirazka(nakupMj: Cislo, predajMj: Cislo): Cislo {
  const nakup = d(nakupMj)
  const presna = d(predajMj).div(nakup).minus(JEDNA)
  for (const miesta of [2, 4]) {
    const p = presna.toDecimalPlaces(miesta, D.ROUND_HALF_UP)
    if (r4(nakup.times(JEDNA.plus(p))).eq(d(predajMj))) return cislo(p)
  }
  return prirazkaZPredaja(predajMj, nakupMj)
}

/**
 * Nákup / MJ z predaja / MJ pri prirážke modulu: predaj / (1 + prirážka), 4 desatinné miesta. Rozhranie ho pri zadaní
 * predaja uloží do prepisu, keď nákup nepozná ani cenník (§3.6) – riadok potom nie je „bez ceny“.
 */
export function nakupZPredaja(predajMj: Cislo, prirazkaModulu: Cislo): Cislo {
  return cislo(r4(d(predajMj).div(JEDNA.plus(d(prirazkaModulu)))))
}

/** Efektívny nákup / MJ položky cenníka zo snímky (`list` = cenník × (1 − rabat)); bez ceny null. */
export function nakupZoSnimky(s: SnimkaCeny | undefined): Desatinne | null {
  if (!s) return null
  if (s.cennikovaCena !== null) return d(s.cennikovaCena).times(JEDNA.minus(d(s.rabat ?? '0')))
  return s.nakupMj === null ? null : d(s.nakupMj)
}

/** Snímka má cenu (nákup alebo cenníkovú cenu). */
export function maCenu(s: SnimkaCeny | undefined): s is SnimkaCeny {
  return s !== undefined && (s.nakupMj !== null || s.cennikovaCena !== null)
}

/** Rozhodujúci rozmer voľby (cm) podľa pravidla. */
function rozmerVolby(pravidlo: PravidloRozsahu, rozmer: { a: Cislo; b: Cislo }): Desatinne {
  const a = d(rozmer.a)
  const b = d(rozmer.b)
  if (pravidlo.podla === 'dlhsiaStrana') return D.max(a, b)
  if (pravidlo.podla === 'kratsiaStrana') return D.min(a, b)
  return a.times(b)
}

/** Pásmo pravidla pre rozmer voľby (prvé s `do` ≥ rozmer, inak posledné „nad“); bez pásma null. */
export function pasmoPravidla(pravidlo: PravidloRozsahu, rozmer: { a: Cislo; b: Cislo }): PravidloRozsahu['pasma'][number] | null {
  const x = rozmerVolby(pravidlo, rozmer)
  return pravidlo.pasma.find((p) => p.do === null || x.lte(d(p.do))) ?? null
}

/** Položka cenníka podľa parametra (súčasť, cena dlaždice): voľba → pásmo pravidla → `inak`. */
function katalogPodlaParametra(c: Extract<Cena, { druh: 'podlaParametra' }>, hodnoty: HodnotyVyskytu): Uuid | null {
  const volba = zvolenaVolba(hodnoty, c.parameter)
  if (volba && Object.hasOwn(c.volby, volba.id)) return c.volby[volba.id] as Uuid
  const rozmer = volba && 'rozmer' in volba ? volba.rozmer : null
  if (c.pravidlo && rozmer) {
    const pasmo = pasmoPravidla(c.pravidlo, rozmer)
    if (pasmo) return pasmo.katalog
  }
  return c.inak
}

/** Položka cenníka podľa pevnej ceny (dlaždica, súčasť). */
export function katalogCeny(c: Cena, hodnoty: HodnotyVyskytu): Uuid | null {
  if (c.druh === 'katalog') return c.katalog
  if (c.druh === 'podlaParametra') return katalogPodlaParametra(c, hodnoty)
  return null
}

/**
 * Ako definícia ráta cenu položky cenníka: predaj z cenníka (`predajZCennika`) a cenník ako nákup (`cennikAkoNakup`,
 * kolo k25). `boolean` = iba `predajZCennika` (staršie volania – Správa); objekt býva celá definícia.
 */
export type RezimCenyDefinicie = boolean | Pick<DefiniciaKonfiguratora, 'predajZCennika' | 'cennikAkoNakup'>

/** Naša cena z cenníka dodávateľa: r4(cenník × (1 − rabat)) – nákup pri `cennikAkoNakup` (kolo k25, R3). */
export function nasaCena(cennikovaCena: Cislo, rabat: Cislo | null): Cislo {
  return cislo(r4(d(cennikovaCena).times(JEDNA.minus(d(rabat ?? '0')))))
}

/**
 * Cena z cenníka dodávateľa pri riadku s `cennikAkoNakup` (zobrazenie „cenník 4,10 € · rabat 10 % → naša 3,69 €“):
 * cenníková cena a rabat zo snímky a naša cena; položka bez cenníkovej ceny, prepis alebo definícia bez poľa = null.
 */
export function cenaZCennika(s: SnimkaCeny | undefined, prepis: PrepisCeny | null, rezim: RezimCenyDefinicie): { cennik: Cislo; rabat: Cislo; nasa: Cislo } | null {
  if (typeof rezim === 'boolean' || rezim.cennikAkoNakup !== true || prepis !== null || s?.cennikovaCena == null) return null
  return { cennik: s.cennikovaCena, rabat: s.rabat ?? '0', nasa: nasaCena(s.cennikovaCena, s.rabat) }
}

/** Polia ceny generovaného riadku. */
export type PoliaCeny = {
  rezim: RezimGenerovaneho
  nakupMj: Cislo | null
  pevnaCena: Cislo | null
  cennikovaCena: Cislo | null
  rabat: Cislo | null
  /** iba režim `own` (predaj z cenníka) */
  vlastnaPrirazka?: Cislo
}

/**
 * Polia ceny riadku z prepisu alebo snímky cenníka, vynásobené koeficientom príplatkov. `predajZCennika` (voľba
 * definície) = položka s vlastnou cenou (`SnimkaCeny.predaj`) ide ako `own` s jej prirážkou (§3.3); `cennikAkoNakup`
 * (kolo k25) = položka s cenníkovou cenou ide ako `inherit` s nákupom = naša cena.
 */
export function poliaCeny(katalog: Uuid | null, prepis: PrepisCeny | null, konfig: Pick<KonfigModulu, 'ceny'>, koeficient: Desatinne, rezim: RezimCenyDefinicie = false): PoliaCeny {
  const predajZCennika = typeof rezim === 'boolean' ? rezim : rezim.predajZCennika === true
  const snimka = katalog === null ? undefined : konfig.ceny[katalog]
  const krat = (x: Desatinne | null) => (x === null ? null : cislo(r4(x.times(koeficient))))
  if (prepis) {
    const nakup = prepis.nakupMj !== null ? d(prepis.nakupMj) : nakupZoSnimky(snimka)
    return { rezim: 'fixed', nakupMj: krat(nakup), pevnaCena: krat(d(prepis.predajMj)), cennikovaCena: null, rabat: null }
  }
  if (predajZCennika && snimka?.predaj !== undefined && snimka.cennikovaCena === null && snimka.nakupMj !== null && d(snimka.nakupMj).gt(0)) {
    return { rezim: 'own', nakupMj: krat(d(snimka.nakupMj)), pevnaCena: null, cennikovaCena: null, rabat: null, vlastnaPrirazka: prirazkaZPredaja(snimka.predaj, snimka.nakupMj) }
  }
  const zCennika = cenaZCennika(snimka, null, rezim)
  if (zCennika) return { rezim: 'inherit', nakupMj: krat(d(zCennika.nasa)), pevnaCena: null, cennikovaCena: null, rabat: null }
  if (snimka?.cennikovaCena != null) {
    return {
      rezim: 'list',
      nakupMj: krat(snimka.nakupMj === null ? null : d(snimka.nakupMj)),
      pevnaCena: null,
      cennikovaCena: krat(d(snimka.cennikovaCena)),
      rabat: snimka.rabat,
    }
  }
  return { rezim: 'inherit', nakupMj: krat(snimka?.nakupMj == null ? null : d(snimka.nakupMj)), pevnaCena: null, cennikovaCena: null, rabat: null }
}

/** Zdroj ceny pre štítok v rozhraní. */
export function zdrojCeny(katalog: Uuid | null, prepis: PrepisCeny | null, vlastna: boolean, konfig: Pick<KonfigModulu, 'ceny'>): ZdrojCeny {
  const snimka = katalog === null ? undefined : konfig.ceny[katalog]
  if (prepis) return vlastna ? 'vlastna' : maCenu(snimka) ? 'upravene' : 'doplnene'
  if (maCenu(snimka)) return snimka.priklad ? 'priklad' : 'cennik'
  return 'chyba'
}

type Vyhra = { kluc: string; popis: string; katalog: Uuid | null; vlastna: boolean }

/**
 * Víťazná voľba ceny hlavného riadku (viditeľné cenové parametre od posledného k prvému, prvá s cenou – prepis, položka
 * alebo pásmo) a zvolená voľba posledného viditeľného cenového parametra (aj bez ceny – vlastná voľba bez zadanej ceny).
 */
function vitazCeny(dlazdica: Dlazdica, hodnoty: HodnotyVyskytu, konfig: Pick<KonfigModulu, 'prepisyCien'>): { vyhra: Vyhra | null; volba: VolbaCeny | null; prva: VolbaCeny | null } {
  const cenove = dlazdica.parametre.filter((p) => p.typ === 'cena' && jeViditelny(p, hodnoty))
  let prva: VolbaCeny | null = null
  for (let i = cenove.length - 1; i >= 0; i--) {
    const p = cenove[i] as ParameterCeny
    const h = hodnoty[p.id] as Extract<ZvolenaHodnota, { typ: 'volba' }>
    const volba = h.volba as VolbaCeny | null
    if (volba === null) continue
    prva ??= volba
    const kluc = `${dlazdica.id}.${p.id}.${volba.id}`
    const katalog = volba.katalog ?? null
    const rozmer = volba.rozmer ?? null
    const pasmo = katalog === null && p.pravidlo !== null && rozmer !== null ? pasmoPravidla(p.pravidlo, rozmer) : null
    if (!konfig.prepisyCien[kluc] && katalog === null && pasmo === null) continue
    return { vyhra: { kluc, popis: pasmo ? pasmo.popis : volba.nazov, katalog: katalog ?? pasmo?.katalog ?? null, vlastna: h.vlastna }, volba, prva }
  }
  return { vyhra: null, volba: null, prva }
}

/**
 * Voľba, ktorá dáva hlavnému riadku názov (`{ material: true }` mimo skupiny – docs/KONFIGURATOR-PODLAHA.md §2.3):
 * víťazná voľba ceny (`cenaVyskytu`), inak zvolená voľba posledného viditeľného cenového parametra (vlastná podlaha
 * bez ceny), inak null.
 */
export function volbaVyskytu(dlazdica: Dlazdica, hodnoty: HodnotyVyskytu, konfig: Pick<KonfigModulu, 'prepisyCien'>): VolbaCeny | null {
  const v = vitazCeny(dlazdica, hodnoty, konfig)
  return v.volba ?? v.prva
}

/** Kľúč prepisu ceny položky cenníka (`prepisPodlaPolozky`): `k-<uuid>`. */
export function klucPolozky(katalog: Uuid): string {
  return `k-${katalog}`
}

/**
 * Kľúč prepisu ceny (spoločný pre generátor aj pohľad): pri `prepisPodlaPolozky` definície a položke cenníka
 * `k-<uuid položky>`, inak `zaklad` (dnešný kľúč dlaždice, voľby alebo súčasti). Vlastná voľba a vlastná dlaždica
 * (`vlastna`) majú cenu vždy pod svojím kľúčom.
 */
export function klucPrepisu(definicia: Pick<DefiniciaKonfiguratora, 'prepisPodlaPolozky'>, zaklad: string, katalog: Uuid | null, vlastna = false): string {
  return definicia.prepisPodlaPolozky === true && katalog !== null && !vlastna ? klucPolozky(katalog) : zaklad
}

/**
 * Cena súčasti sa viaže na voľbu (nie na súčasť): dlaždica bez hlavného riadku a cena súčasti podľa cenového parametra
 * dlaždice (vlastný radiátor). Predikát pre kľúč ceny aj Správu („Uložiť do Správy“ – nová voľba s cenou).
 */
export function cenaPodlaVolby(dl: Pick<Dlazdica, 'bezHlavnehoRiadku' | 'parametre'>, s: Pick<Sucast, 'cena'>): boolean {
  const c = s.cena
  return dl.bezHlavnehoRiadku === true && c.druh === 'podlaParametra' && dl.parametre.some((p) => p.typ === 'cena' && p.id === c.parameter)
}

/** Cena riadku súčasti: položka cenníka, kľúč prepisu a či je to cena vlastnej voľby (štítok „vaša cena“). */
export type CenaSucasti = { katalog: Uuid | null; kluc: string; vlastna: boolean }

/**
 * Položka cenníka a kľúč prepisu súčasti (generátor, pohľad, Správa): `k-<uuid>` pri `prepisPodlaPolozky` a položke,
 * inak kľúč voľby pri spotrebe s variantom (02) a pri `cenaPodlaVolby`, inak `<dlazdica>/<sucast>` (01 bez zmeny).
 * `vlastna` = cena je prepis vlastnej voľby pod kľúčom voľby.
 */
export function cenaSucasti(
  definicia: Pick<DefiniciaKonfiguratora, 'prepisPodlaPolozky'>,
  dl: Pick<Dlazdica, 'id' | 'bezHlavnehoRiadku' | 'parametre'>,
  s: Pick<Sucast, 'id' | 'cena' | 'mnozstvo'>,
  hodnoty: HodnotyVyskytu,
): CenaSucasti {
  const katalog = katalogCeny(s.cena, hodnoty)
  if (definicia.prepisPodlaPolozky === true && katalog !== null) return { katalog, kluc: klucPolozky(katalog), vlastna: false }
  const kluc = klucCenyRiadku(dl.id, s, hodnoty)
  if (kluc !== klucCenySucasti(dl.id, s.id)) return { katalog, kluc, vlastna: (hodnoty[(s.mnozstvo as { variant: Id }).variant] as Extract<ZvolenaHodnota, { typ: 'volba' }>).vlastna }
  if (cenaPodlaVolby(dl, s)) {
    const parameter = (s.cena as Extract<Cena, { druh: 'podlaParametra' }>).parameter
    // hodnoty sú zo všetkých parametrov dlaždice (`hodnotyVyskytu`); neznáma voľba skrytého parametra = kľúč súčasti
    const h = hodnoty[parameter] as Extract<ZvolenaHodnota, { typ: 'volba' }>
    if (h.volba) return { katalog, kluc: `${dl.id}.${parameter}.${h.volba.id}`, vlastna: h.vlastna }
  }
  return { katalog, kluc, vlastna: false }
}

/**
 * Cena hlavného riadku výskytu (bez polí riadku): kľúč prepisu, popis, položka cenníka, prepis, príplatky a koeficient.
 * `vlastnaDlazdica` = „Vlastná práca“ (jej cena je prepis pod id dlaždice); `prepisPodlaPolozky` = definícia viaže
 * prepis na položku cenníka (kľúč `k-<uuid>`, nie pri vlastnej voľbe ani vlastnej dlaždici).
 */
export function cenaVyskytu(
  dlazdica: Dlazdica,
  hodnoty: HodnotyVyskytu,
  konfig: Pick<KonfigModulu, 'prepisyCien' | 'ceny'>,
  vlastnaDlazdica = false,
  prepisPodlaPolozky = false,
): CenaVyskytu {
  const vyhra: Vyhra = vitazCeny(dlazdica, hodnoty, konfig).vyhra ?? { kluc: dlazdica.id, popis: '', katalog: katalogCeny(dlazdica.cena, hodnoty), vlastna: vlastnaDlazdica }
  vyhra.kluc = klucPrepisu({ prepisPodlaPolozky }, vyhra.kluc, vyhra.katalog, vyhra.vlastna)

  const priplatky: CenaVyskytu['priplatky'] = []
  let koeficient = JEDNA
  for (const p of dlazdica.parametre) {
    if (p.typ !== 'priplatok' || !jeViditelny(p, hodnoty)) continue
    const volba = zvolenaVolba(hodnoty, p.id) as VolbaPriplatku | null
    if (volba === null || d(volba.percento ?? '0').isZero()) continue
    priplatky.push({ parameter: p.id, volba: volba.id, nazov: volba.nazov, percento: volba.percento })
    koeficient = koeficient.times(JEDNA.plus(d(volba.percento).div(STO)))
  }
  const prepis = konfig.prepisyCien[vyhra.kluc] ?? null
  return {
    kluc: vyhra.kluc,
    zdroj: zdrojCeny(vyhra.katalog, prepis, vyhra.vlastna, konfig),
    popis: vyhra.popis,
    katalog: vyhra.katalog,
    prepis,
    priplatky,
    koeficient: cislo(koeficient),
  }
}

/** Kľúč prepisu ceny súčasti. */
export function klucCenySucasti(dlazdica: Id, sucast: Id): string {
  return `${dlazdica}/${sucast}`
}

/**
 * Kľúč prepisu ceny riadku súčasti (docs/KONFIGURATOR-MATERIAL.md §3.2 krok 6.4): spotreba s variantom a cenou podľa
 * toho istého parametra → kľúč variantu `<dlazdica>.<variant>.<voľba>` (cena sa viaže na výrobok, nie na riadok –
 * ten istý kľúč dostane cena vlastného variantu); inak `<dlazdica>/<sucast>` (01 – bez zmeny).
 */
export function klucCenyRiadku(dlazdica: Id, s: Pick<Sucast, 'id' | 'cena' | 'mnozstvo'>, hodnoty: HodnotyVyskytu): string {
  const m = s.mnozstvo
  if (m.druh === 'spotreba' && m.variant !== null && s.cena.druh === 'podlaParametra' && s.cena.parameter === m.variant) {
    const volba = zvolenaVolba(hodnoty, m.variant)
    if (volba) return `${dlazdica}.${m.variant}.${volba.id}`
  }
  return klucCenySucasti(dlazdica, s.id)
}
