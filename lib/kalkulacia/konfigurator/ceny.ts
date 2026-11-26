/**
 * Ceny generovaných riadkov (docs/KONFIGURATOR-DYNAMICKY.md §3.3, §3.6):
 *
 * - cena hlavného riadku: viditeľné cenové parametre od posledného k prvému, vyhrá prvý, ktorého zvolená voľba má
 *   cenu (prepis v zákazke → položka cenníka voľby → pásmo pravidla podľa rozmeru), inak cena dlaždice;
 * - príplatky: koeficient Π(1 + p / 100) viditeľných príplatkov násobí všetky cenové polia hlavného riadku (súčasti nie);
 * - snímka cenníka v režime `list` → `list`, inak `inherit` s nákupom; bez ceny `inherit` bez nákupu (engine: „bez ceny“);
 * - prepis (predaj / MJ pred príplatkom) → `fixed`, pevná cena = predaj × koeficient, nákup = (nákup prepisu ?? nákup
 *   položky cenníka zo snímky) × koeficient;
 * - ceny sa zaokrúhľujú na 4 desatinné miesta ROUND_HALF_UP (ako `cenaZmenenaOPercento`).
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

/** Polia ceny generovaného riadku. */
export type PoliaCeny = {
  rezim: RezimGenerovaneho
  nakupMj: Cislo | null
  pevnaCena: Cislo | null
  cennikovaCena: Cislo | null
  rabat: Cislo | null
}

/** Polia ceny riadku z prepisu alebo snímky cenníka, vynásobené koeficientom príplatkov. */
export function poliaCeny(katalog: Uuid | null, prepis: PrepisCeny | null, konfig: Pick<KonfigModulu, 'ceny'>, koeficient: Desatinne): PoliaCeny {
  const snimka = katalog === null ? undefined : konfig.ceny[katalog]
  const krat = (x: Desatinne | null) => (x === null ? null : cislo(r4(x.times(koeficient))))
  if (prepis) {
    const nakup = prepis.nakupMj !== null ? d(prepis.nakupMj) : nakupZoSnimky(snimka)
    return { rezim: 'fixed', nakupMj: krat(nakup), pevnaCena: krat(d(prepis.predajMj)), cennikovaCena: null, rabat: null }
  }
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
 * Cena hlavného riadku výskytu (bez polí riadku): kľúč prepisu, popis, položka cenníka, prepis, príplatky a koeficient.
 * `vlastnaDlazdica` = „Vlastná práca“ (jej cena je prepis pod id dlaždice).
 */
export function cenaVyskytu(
  dlazdica: Dlazdica,
  hodnoty: HodnotyVyskytu,
  konfig: Pick<KonfigModulu, 'prepisyCien' | 'ceny'>,
  vlastnaDlazdica = false,
): CenaVyskytu {
  let vyhra: Vyhra | null = null
  const cenove = dlazdica.parametre.filter((p) => p.typ === 'cena' && jeViditelny(p, hodnoty))
  for (let i = cenove.length - 1; i >= 0 && vyhra === null; i--) {
    const p = cenove[i] as ParameterCeny
    const h = hodnoty[p.id] as Extract<ZvolenaHodnota, { typ: 'volba' }>
    const volba = h.volba as VolbaCeny | null
    if (volba === null) continue
    const kluc = `${dlazdica.id}.${p.id}.${volba.id}`
    const katalog = volba.katalog ?? null
    const rozmer = volba.rozmer ?? null
    const pasmo = katalog === null && p.pravidlo !== null && rozmer !== null ? pasmoPravidla(p.pravidlo, rozmer) : null
    if (!konfig.prepisyCien[kluc] && katalog === null && pasmo === null) continue
    vyhra = { kluc, popis: pasmo ? pasmo.popis : volba.nazov, katalog: katalog ?? pasmo?.katalog ?? null, vlastna: h.vlastna }
  }
  vyhra ??= { kluc: dlazdica.id, popis: '', katalog: katalogCeny(dlazdica.cena, hodnoty), vlastna: vlastnaDlazdica }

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
