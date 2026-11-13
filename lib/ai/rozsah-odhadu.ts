/**
 * Zúženie úvodných položiek sprievodcu podľa rozsahu a počtu miestností (iba dáta a čisté funkcie, bez AI).
 *
 * Úvodné položky plánu sa kopírujú zo vzorovej zákazky (byt 36,6 m², 2 izby, kúpeľňa s WC, kuchyňa, chodba –
 * `VZOR_POCTY`). Bez zúženia by „samostatná kúpeľňa“ dostala rozvádzač, vstupné dvere, 3 interiérové dvere, okná
 * či radiátory celého bytu. Každá položka vzoru preto dostane **kategóriu** (na čom jej množstvo závisí) podľa
 * pravidiel modulu nižšie a množstvo sa prepočíta koeficientom kategórie = počet v novej zákazke / počet vo vzore:
 *
 * - `kupelne`, `toalety`, `izby`, `dvere`, `okna`, `kuchyna`, `vstup`, `vodneBody` – kusové položky úmerne miestnostiam,
 * - `vymera:<kód>` – materiál bez väzby úmerne odhadu výmery (dlažba, obklad, laminát, farba),
 * - `plocha` – plošné položky bez väzby úmerne podlahovej ploche (doterajšie správanie),
 * - `byt` / `bytPlocha` – rozvody a vybavenie celého bytu (v kúpeľni nie sú), `dispozicia` – priečky (iba kompletná),
 * - `zakazka` – raz na zákazku (čistenie, kontajner, doprava), `modul:<kód>` – réžia iba pri zapnutom konfigurátore,
 * - `nie` – vo vzore navyše (nábytok druhého bytu).
 *
 * Pravidlo s `rozsah` platí iba pri tých rozsahoch (kuchyňa: linka zo vzoru a obklad za linkou, podlahy a maľovanie:
 * bez sádrokartónu a búrania omietok) – výsledky ostatných rozsahov nemení.
 *
 * Koeficient 0 = položka sa do plánu nedostane (sekcia bez položiek tiež nie). Položky naviazané na výmeru ostanú
 * naviazané (množstvo dá výmera), vypadnú iba pri koeficiente 0. Čo sa zo vzoru poctivo odhadnúť nedá, v pláne
 * chýba a je to povedané (`CHYBA_V_ODHADE`).
 */
import type { Cislo, Polozka } from '@/lib/kalkulacia'
import { cislo, d, D, type Desatinne } from '@/lib/kalkulacia/desatinne'

import { normalizuj } from './text'

export type Rozsah = 'kompletna' | 'ciastocna' | 'zariadenie' | 'kupelna' | 'kuchyna' | 'podlahy'

export type Pocty = {
  izby: number
  kupelne: number
  /** misy WC: WC je v kúpeľni alebo samostatne, max(kúpeľne, WC) */
  toalety: number
  /** interiérové dvere: izby + kúpeľne + WC */
  dvere: number
  okna: number
  kuchyna: number
  vstup: number
  /** vodovodné body s batériou: kúpeľne + kuchyňa */
  vodneBody: number
  /** 1 = zákazka je celý byt (rozvody, rozvádzač, vybavenie bytu) */
  byt: number
}

/** Vzorová zákazka (Excel): byt 36,6 m² – izby 1.03 a 1.04, kúpeľňa s WC 1.02, kuchyňa, chodba 1.01, 2 okná, 3 interiérové dvere. */
export const VZOR_POCTY: Readonly<Pocty> = { izby: 2, kupelne: 1, toalety: 1, dvere: 3, okna: 2, kuchyna: 1, vstup: 1, vodneBody: 2, byt: 1 }

type PoctovaKategoria = keyof Pocty
export type Kategoria = PoctovaKategoria | 'bytPlocha' | 'dispozicia' | 'zakazka' | 'plocha' | 'nie' | `vymera:${string}` | `modul:${string}`

export type PravidloPolozky = {
  /** časti predmetu bez diakritiky – stačí jedna */
  predmet?: readonly string[]
  /** časti názvu sekcie vzoru – stačí jedna */
  sekcia?: readonly string[]
  /** voľný údaj položky vzoru (`udaje[kluc]`) zodpovedá výrazu */
  udaj?: { kluc: string; vyraz: RegExp }
  /** pravidlo platí iba pri týchto rozsahoch (bez rozsahu vždy) */
  rozsah?: readonly Rozsah[]
  /** na čom množstvo závisí; viac kategórií = súčin (réžia: zapnutý modul a zároveň vstupné dvere) */
  na: Kategoria | readonly Kategoria[]
  /**
   * Sekcie zhodné s pravidlom sú opakované výskyty toho istého (vzor: 3 sekcie „Interiérové dvere“ po jedných dverách) –
   * namiesto násobenia každej sa ich vezme toľko, koľko treba (5 dverí = 2 + 2 + 1, kúpeľňa = 1 + 0 + 0).
   */
  vyskyty?: boolean
}

export type PravidlaModulu = {
  /** v poradí, prvé zhodné vyhrá */
  pravidla: readonly PravidloPolozky[]
  /** kusové položky bez pravidla */
  kusy: Kategoria
  /** plošné položky (m², bm, m) bez väzby a bez pravidla; predvolene `plocha` */
  plosne?: Kategoria
}

// ---------------------------------------------------------------------------------------------------------------
// Pravidlá modulov vzoru (kľúčové slová bez diakritiky, ako ich vráti `normalizuj`)
// ---------------------------------------------------------------------------------------------------------------

export const PRAVIDLA_MODULOV: Readonly<Record<string, PravidlaModulu>> = {
  'stavba-praca': {
    kusy: 'byt',
    pravidla: [
      // kuchyňa ani podlahy s maľovaním nerobia sádrokartónové stropy; pri maľovaní sa nebúra omietka ani nedrážkuje
      { rozsah: ['kuchyna', 'podlahy'], predmet: ['sadrokartonovych stropov'], na: 'nie' },
      { rozsah: ['podlahy'], predmet: ['odstranenie starej omietky', 'podomietkovej sietky', 'drazkovania', 'murarske', 'stierkovanie'], na: 'nie' },
      // podlahy a maľovanie: dlažba sa nemení (výmera 0 – naviazané položky dlažby vypadnú)
      { rozsah: ['podlahy'], predmet: ['dlazby'], na: 'vymera:dlazba' },
      // kuchyňa: obklad za linkou (120 × 60) úmerne jeho výmere – v kúpeľni ho drží počet kúpeľní
      { rozsah: ['kuchyna'], predmet: ['obkladu s rozmerom 120', 'jolly', 'silikon'], na: 'vymera:obklad_120x60' },
      { predmet: ['vchodov', 'bezpecnostn', 'zarubne 150', 'prahu'], na: 'vstup' },
      { predmet: ['parapet', 'spalet'], na: 'okna' },
      { predmet: ['stupack'], na: 'kupelne' },
      { predmet: ['ocelovej zarubne', 'dverneho otvoru', 'interierovych dveri', 'kovania', 'skratenie'], na: 'dvere' },
      { predmet: ['stavebneho puzdra', 'vzduchotechnik', 'garniz'], na: 'byt' },
      { predmet: ['nenosnych', 'murovanie', 'sadrokartonovych stien'], na: 'dispozicia' },
      { predmet: ['soklov', 'prechodov', 'plavajucej'], na: 'vymera:podlaha_laminat' },
      { predmet: ['obklad', 'jolly', 'silikon', 'vykruzovanie', 'policiek', 'ukoncova', 'vesiaka'], na: 'kupelne' },
      { predmet: ['cistenie', 'zakryvanie', 'vynaska', 'kontajner', 'presun', 'odvoz', 'drazkovania'], na: 'zakazka' },
    ],
  },
  'stavba-material': {
    kusy: 'byt',
    pravidla: [
      { rozsah: ['kuchyna', 'podlahy'], predmet: ['lepidlo ytong', 'sadrokartonove profily'], na: 'nie' },
      { rozsah: ['kuchyna'], predmet: ['prackov'], na: 'nie' },
      { rozsah: ['kuchyna'], predmet: ['lepidlo s line'], na: 'vymera:obklad_120x60' },
      { predmet: ['lepidlo ytong'], na: 'plocha' },
      { predmet: ['ytong', 'tvarnica'], na: 'dispozicia' },
      { predmet: ['dulux gn', 'biela'], na: 'vymera:malba_biela' },
      { predmet: ['dulux k', 'zelena', 'seda'], na: 'vymera:malba_zelena' },
      { predmet: ['nivelizac'], na: 'vymera:podlahy_spolu' },
      { predmet: ['sadrokartonove profily'], na: 'vymera:stropy' },
      { predmet: ['lepidlo s line', 'hydroizol', 'sanitarny'], na: 'kupelne' },
      { sekcia: ['vodoinstal'], na: 'vodneBody' },
      { sekcia: ['ostatny'], na: 'zakazka' },
    ],
  },
  zdravotechnika: {
    kusy: 'kupelne',
    pravidla: [
      { predmet: ['izolacie tepelne'], na: 'vodneBody' },
      { predmet: ['splachovac', 'zachodov'], na: 'toalety' },
      { predmet: ['termostatick', 'spiatockov'], na: 'izby' },
      { predmet: ['rurkoveho'], na: 'kupelne' },
      { predmet: ['vykurovac', 'radiator'], na: 'izby' },
      { predmet: ['baterie umyvadlovej', 'ventilu rohov', 'ventil rohov'], na: 'vodneBody' },
      { predmet: ['kuchynsk', 'umyvacky'], na: 'kuchyna' },
      { predmet: ['pracky'], na: 'byt' },
      { predmet: ['pomocny material', 'doprava'], na: 'zakazka' },
    ],
  },
  elektroinstalacia: {
    kusy: 'bytPlocha',
    plosne: 'bytPlocha',
    pravidla: [
      { predmet: ['ventilator', 'led pasu', 'nastenneho'], na: 'kupelne' },
      { predmet: ['varnej dosky'], na: 'kuchyna' },
      { predmet: ['stropneho', 'zavesneho'], na: 'izby' },
      { predmet: ['cestovne', 'likvidacia'], na: 'zakazka' },
      { sekcia: ['rozvadzac'], na: 'byt' },
      { predmet: ['rozvadzac', 'pripojk', 'trojfaz'], na: 'byt' },
    ],
  },
  podlaha: { kusy: 'vymera:podlaha_laminat', plosne: 'vymera:podlaha_laminat', pravidla: [] },
  kamenarstvo: { kusy: 'kupelne', pravidla: [] },
  okna: { kusy: 'okna', pravidla: [] },
  kovovyroba: { kusy: 'byt', pravidla: [] },
  'baterie-sanita-obklad-dlazba-radiatory': {
    kusy: 'kupelne',
    plosne: 'kupelne',
    pravidla: [
      // kuchyňa: z obkladu a dlažby nič do sprchy
      { rozsah: ['kuchyna'], predmet: ['sprch'], na: 'nie' },
      { predmet: ['dlazba'], na: 'vymera:dlazba' },
      { predmet: ['obklad'], udaj: { kluc: 'rozmer', vyraz: /30\s*x\s*30/i }, na: 'vymera:mozaika' },
      { predmet: ['obklad'], na: 'vymera:obklad_120x60' },
      { sekcia: ['wc'], na: 'toalety' },
    ],
  },
  svietidla: { kusy: 'izby', pravidla: [{ predmet: ['kupeln'], na: 'kupelne' }] },
  dvere: {
    kusy: 'byt',
    pravidla: [
      { sekcia: ['vstupne'], na: 'vstup' },
      { sekcia: ['puzdro'], na: 'byt' },
      { sekcia: ['interierove dvere'], na: 'dvere', vyskyty: true },
      { predmet: ['doprava'], na: 'zakazka' },
      { sekcia: ['kovanie'], na: 'dvere' },
    ],
  },
  'drez-bateria-a-vybavenie-kuchyne': { kusy: 'kuchyna', pravidla: [] },
  'vstavany-nabytok': {
    kusy: 'byt',
    pravidla: [
      // vzor má nábytok dvoch bytov (miestnosti 1.xx a 2.xx) – berie sa jeden
      { udaj: { kluc: 'miestnost', vyraz: /^\s*2\./ }, na: 'nie' },
      { predmet: ['montaz vynaska'], na: 'zakazka' },
      // kuchyňa: iba kuchynská linka s vybavením (drez, batéria a kôš sú v bloku linky); montáž ostáva (pravidlo vyššie)
      { rozsah: ['kuchyna'], predmet: ['kuchynsk'], na: 'kuchyna' },
      { rozsah: ['kuchyna'], udaj: { kluc: 'blok', vyraz: /kuchynsk/i }, na: 'kuchyna' },
    ],
  },
  elektrospotrebice: { kusy: 'kuchyna', pravidla: [{ predmet: ['pracka'], na: 'byt' }, { predmet: ['vynaska'], na: 'zakazka' }] },
  calunenie: { kusy: 'byt', pravidla: [{ predmet: ['doprava'], na: 'zakazka' }] },
  mobiliar: { kusy: 'byt', pravidla: [] },
  klimatizacie: { kusy: 'zakazka', pravidla: [] },
  'rezijne-naklady': {
    kusy: 'zakazka',
    pravidla: [
      // podlahy a maľovanie: bez búrania, murovania a dlažby
      { rozsah: ['podlahy'], predmet: ['buracich', 'murarske', 'dlazby'], na: 'nie' },
      { predmet: ['spotrebic'], na: 'modul:elektrospotrebice' },
      { predmet: ['elektr', 'vypinace'], na: 'modul:elektroinstalacia' },
      { predmet: ['vodoinstal', 'vody'], na: 'modul:zdravotechnika' },
      { predmet: ['okien'], na: 'modul:okna' },
      { predmet: ['kladeni podlahy'], na: 'modul:podlaha' },
      { predmet: ['nabytku'], na: 'modul:vstavany-nabytok' },
      { predmet: ['bezpecnostnych dveri'], na: ['modul:dvere', 'vstup'] },
      { predmet: ['stavebneho puzdra'], na: ['modul:dvere', 'byt'] },
      { predmet: ['tieniac', 'mobiliar'], na: 'modul:mobiliar' },
      { predmet: ['buracich', 'murarske', 'povrchy', 'nivel', 'dlazby', 'finalizovani stavby'], na: 'modul:stavba-praca' },
    ],
  },
}

/** Čo v odhade chýba (zo vzoru sa to poctivo odhadnúť nedá) – ide do upozornení plánu. */
export const CHYBA_V_ODHADE: Readonly<Record<Rozsah, readonly string[]>> = {
  kompletna: [
    'Vstavaný nábytok je odhadnutý podľa jedného bytu zo vzoru – presnú cenu dá návrh stolára.',
    'Priečky (búranie a murovanie) sú úmerné ploche vzoru – dispozíciu overte na obhliadke.',
  ],
  ciastocna: [
    'Odhad počíta s celým bytom v zapnutých konfigurátoroch – zúžte ho na miestnosti z obhliadky.',
    'Búranie a murovanie priečok v odhade nie je – doplňte podľa obhliadky.',
  ],
  zariadenie: [
    'Vstavaný nábytok je odhadnutý podľa jedného bytu zo vzoru – presnú cenu dá návrh stolára.',
    'Elektroinštalácia a stavebné úpravy pre nábytok a spotrebiče v odhade nie sú.',
  ],
  kupelna: [
    'V odhade chýba búranie pôvodného obkladu a dlažby a demontáž zariaďovacích predmetov – vzorová zákazka ich nemá, doplňte podľa obhliadky.',
    'Hydroizolácia sprchového kúta v odhade nie je – doplňte ju (kontrola súvislostí ju pripomenie).',
    'Elektroinštalácia kúpeľne (rozvody, vývody, zásuvky) v odhade nie je – vzor ju má iba pre celý byt; sú tu len svietidlá a ventilátor.',
    'Rozvody vody a kanalizácie sú odhadnuté ako polovica rozvodov vzorového bytu (kúpeľňa bez kuchyne).',
  ],
  kuchyna: [
    'V odhade chýba demontáž pôvodnej kuchynskej linky a obkladu – vzorová zákazka ju nemá, doplňte podľa obhliadky.',
    'Kuchynská linka je odhadnutá podľa linky zo vzoru – presnú cenu dá návrh stolára.',
    'Elektroinštalácia kuchyne je v odhade iba prívodom varnej dosky – zásuvky a rozvody má vzor pre celý byt, doplňte ich podľa návrhu kuchyne.',
    'Svietidlá kuchyne v odhade nie sú – vzorová zákazka ich pre kuchyňu nemá, vyberte ich v konfigurátore Svietidlá.',
  ],
  podlahy: [
    'V odhade chýba demontáž pôvodnej podlahy (koberec, PVC, parkety) – vzorová zákazka ju nemá, doplňte podľa obhliadky.',
    'Stierkovanie a opravy omietok v odhade nie sú – doplňte ich podľa stavu stien z obhliadky.',
    'Dlažba a obklad sa v odhade nemenia (kúpeľňa, WC, chodba) – ak sa mení aj dlažba, zapnite Batérie / sanita / obklad / dlažba a doplňte jej výmeru.',
  ],
}

// ---------------------------------------------------------------------------------------------------------------
// Výpočet
// ---------------------------------------------------------------------------------------------------------------

/** Počty miestností zákazky podľa rozsahu (izby 0 pri byte = odhad z plochy, ≈ 22 m² na izbu). */
export function poctyOdhadu(v: { izby: number; kupelne: number; wc: number; plocha: string }, rozsah: Rozsah): Pocty {
  if (rozsah === 'kupelna') {
    const kupelne = Math.max(1, v.kupelne)
    return { izby: 0, kupelne, toalety: Math.max(kupelne, v.wc), dvere: kupelne, okna: 0, kuchyna: 0, vstup: 0, vodneBody: kupelne, byt: 0 }
  }
  // kuchyňa: jedna kuchyňa s drezom, bez izieb, kúpeľní, dverí a rozvodov celého bytu
  if (rozsah === 'kuchyna') return { izby: 0, kupelne: 0, toalety: 0, dvere: 0, okna: 0, kuchyna: 1, vstup: 0, vodneBody: 1, byt: 0 }
  const izby = v.izby > 0 ? v.izby : Math.max(1, Math.round(Number(v.plocha) / 22))
  // podlahy a maľovanie: povrchy izieb – kusové položky miestností (kúpeľne, dvere, okná, rozvody bytu) sa nerobia
  if (rozsah === 'podlahy') return { izby, kupelne: 0, toalety: 0, dvere: 0, okna: 0, kuchyna: 0, vstup: 0, vodneBody: 0, byt: 0 }
  return {
    izby,
    kupelne: v.kupelne,
    toalety: Math.max(v.kupelne, v.wc),
    dvere: izby + v.kupelne + v.wc,
    okna: izby,
    kuchyna: 1,
    vstup: 1,
    vodneBody: v.kupelne + 1,
    byt: 1,
  }
}

export type KontextOdhadu = {
  rozsah: Rozsah
  pocty: Pocty
  /** podlahová plocha zákazky / plocha vzoru */
  pomerPlochy: string
  /** odhad výmer zákazky a výmery vzoru (aj odvodené) */
  vymery: Readonly<Record<string, Cislo | null>>
  vymeryVzoru: Readonly<Record<string, Cislo | null>>
  /** konfigurátory zapnuté v pláne */
  zapnute: ReadonlySet<string>
}

const PLOSNE_MJ = new Set(['m2', 'bm', 'm'])
/** MJ, v ktorých je množstvo celé číslo (zaokrúhli sa, kladný koeficient dá aspoň 1) */
const CELE_MJ = new Set(['ks', 'bal', 'rol'])

function pomer(a: number, b: number): Desatinne {
  return b > 0 ? d(String(a)).div(String(b)) : d(a > 0 ? '1' : '0')
}

/** Koeficient jednej kategórie. */
export function koeficient(k: Kategoria, x: KontextOdhadu): Desatinne {
  if (k === 'nie') return d('0')
  if (k === 'zakazka') return d('1')
  if (k === 'plocha') return d(x.pomerPlochy)
  if (k === 'bytPlocha') return x.pocty.byt > 0 ? d(x.pomerPlochy) : d('0')
  if (k === 'dispozicia') return x.rozsah === 'kompletna' ? d(x.pomerPlochy) : d('0')
  if (k.startsWith('modul:')) return d(x.zapnute.has(k.slice(6)) ? '1' : '0')
  if (k.startsWith('vymera:')) {
    const kod = k.slice(7)
    const vzor = d(x.vymeryVzoru[kod] ?? '0')
    const nova = d(x.vymery[kod] ?? '0')
    return vzor.gt(0) ? nova.div(vzor) : d(nova.gt(0) ? '1' : '0')
  }
  const p = k as PoctovaKategoria
  return pomer(x.pocty[p], VZOR_POCTY[p])
}

function zhoda(p: PravidloPolozky, predmet: string, sekcia: string, udaje: Readonly<Record<string, string>>): boolean {
  if (p.predmet && !p.predmet.some((s) => predmet.includes(s))) return false
  if (p.sekcia && !p.sekcia.some((s) => sekcia.includes(s))) return false
  if (p.udaj && !p.udaj.vyraz.test(udaje[p.udaj.kluc] ?? '')) return false
  return true
}

/** Pravidlo položky vzoru (prvé zhodné, pravidlá s `rozsah` iba pri tom rozsahu) alebo predvolená kategória modulu. */
export function pravidloPolozky(
  modulKod: string,
  sekcia: string,
  p: Pick<Polozka, 'predmet' | 'mj' | 'vazba' | 'vazbaPrerusena' | 'udaje'>,
  rozsah?: Rozsah,
): PravidloPolozky {
  const m = PRAVIDLA_MODULOV[modulKod]
  if (!m) return { na: 'zakazka' }
  const predmet = normalizuj(p.predmet)
  const nazovSekcie = normalizuj(sekcia)
  const pravidlo = m.pravidla.find((x) => (!x.rozsah || (rozsah !== undefined && x.rozsah.includes(rozsah))) && zhoda(x, predmet, nazovSekcie, p.udaje ?? {}))
  if (pravidlo) return pravidlo
  if (p.vazba !== null && !p.vazbaPrerusena) return { na: 'zakazka' }
  return { na: PLOSNE_MJ.has(p.mj) ? (m.plosne ?? 'plocha') : m.kusy }
}

/** Koeficient pravidla (súčin kategórií). */
export function koeficientPravidla(p: PravidloPolozky, x: KontextOdhadu): Desatinne {
  const kategorie: readonly Kategoria[] = typeof p.na === 'string' ? [p.na] : p.na
  return kategorie.reduce((s, k) => s.times(koeficient(k, x)), d('1'))
}

/** Násobok sekcie pri opakovaných výskytoch: `n` sekcií vzoru, treba `n × koeficient` (zaokrúhlene) – rozdelí sa od prvej. */
export function nasobokVyskytu(poradie: number, n: number, k: Desatinne): number {
  const treba = k.times(n).toDecimalPlaces(0, D.ROUND_HALF_UP).toNumber()
  return Math.floor(treba / n) + (poradie < treba % n ? 1 : 0)
}

/**
 * Nové množstvo položky vzoru: koeficient × množstvo (celé MJ zaokrúhlené, aspoň 1; ostatné na 1 desatinné miesto).
 * null = položka sa do plánu nedostane.
 */
export function noveMnozstvo(mnozstvo: Cislo | null, mj: string, k: Desatinne): { mnozstvo: Cislo | null } | null {
  if (k.lte(0)) return null
  if (mnozstvo === null) return { mnozstvo: null }
  const x = d(mnozstvo).times(k)
  if (CELE_MJ.has(mj.trim().toLowerCase())) {
    const cele = x.toDecimalPlaces(0, D.ROUND_HALF_UP)
    return { mnozstvo: cislo(cele.lt(1) && d(mnozstvo).gt(0) ? d('1') : cele) }
  }
  const r = x.toDecimalPlaces(1, D.ROUND_HALF_UP)
  return { mnozstvo: cislo(r.isZero() && d(mnozstvo).gt(0) ? d('0.1') : r) }
}

/** Veta do metódy odhadu: s čím počítajú kusové položky. */
export function popisPoctov(p: Pocty, rozsah: Rozsah): string {
  const n = (x: number, jeden: string, dva: string, pat: string) => `${x} ${x === 1 ? jeden : x >= 2 && x <= 4 ? dva : pat}`
  const casti =
    rozsah === 'kupelna'
      ? [n(p.kupelne, 'kúpeľňa', 'kúpeľne', 'kúpeľní')]
      : rozsah === 'kuchyna'
        ? [n(p.kuchyna, 'kuchyňa', 'kuchyne', 'kuchýň')]
        : rozsah === 'podlahy'
          ? [n(p.izby, 'izba', 'izby', 'izieb'), 'bez kúpeľne, WC a dverí']
          : [n(p.izby, 'izba', 'izby', 'izieb'), n(p.kupelne, 'kúpeľňa', 'kúpeľne', 'kúpeľní'), n(p.toalety, 'WC', 'WC', 'WC'), n(p.dvere, 'interiérové dvere', 'interiérové dvere', 'interiérových dverí')]
  return `Kusové položky vzoru (2 izby, kúpeľňa s WC) sú prepočítané na ${casti.join(', ')}.`
}
