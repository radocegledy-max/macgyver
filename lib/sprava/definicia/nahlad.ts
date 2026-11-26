/**
 * Náhľady editora definície v Správe – ako to rozpočtár uvidí v zákazke: cena na dlaždici („od 60,00 € / m²“,
 * „bez ceny“) a počet riadkov a suma rýchleho štartu na šablóne miestností. Všetko počíta engine
 * (`odhadVolieb`, `konfigZRychlehoStartu` z lib/kalkulacia/konfigurator) nad tou istou snímkou cien ako zákazka.
 */
import type { Cislo, Miestnost, Suma, VypocetMiestnosti } from '@/lib/kalkulacia'
import { d } from '@/lib/kalkulacia/desatinne'
import { eur, fcislo, mjL, plural, tvarBalenia } from '@/lib/kalkulacia/format'
import { hodnotyVyskytu, konfigZRychlehoStartu, odhadVolieb, percentoRezervy, predvolenaHodnota, VYCHODZI_VYPOCET_MIESTNOSTI, vypocetSpotreby } from '@/lib/kalkulacia/konfigurator'
import type {
  DefiniciaKonfiguratora,
  Dlazdica,
  HodnotaParametra,
  Id,
  KonfigModulu,
  ParameterCeny,
  PravidloSpotreby,
  RychlyStart,
  SablonaMiestnosti,
  SnimkaCeny,
  Sucast,
  TextyDefinicie,
  VelicinyMiestnosti,
  VolbaCeny,
  VypocetSpotreby,
  VyskytPrace,
} from '@/lib/kalkulacia/konfigurator/typy'
import { miestoDlazdice } from './upravy'

const ID_VYSKYTU = 'nahlad'

function prazdnyKonfig(ceny: Record<string, SnimkaCeny>): KonfigModulu {
  return { definiciaId: 'nahlad', dlazdice: {}, vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny }
}

export type CenaNahladu = {
  /** „od 60,00 € / m²“ | „42,00 € / m²“ | „bez ceny“ */
  text: string
  /** cena je príklad (štítok „príklad“) */
  priklad: boolean
  bezCeny: boolean
}

/**
 * Cena dlaždice na karte (ako v zákazke): predaj / MJ hlavného riadku pri predvolených voľbách; ak má cenový parameter
 * viac volieb s rôznou cenou, „od“ najnižšej. Výskyt má vlastné množstvo 1 – na miestnostiach nezáleží.
 */
export function cenaDlazdice(dl: Dlazdica, k: { ceny: Record<string, SnimkaCeny>; prirazka: Cislo; texty: TextyDefinicie }): CenaNahladu {
  // materiál k práci nemá hlavný riadok – cenu majú riadky materiálu, ktoré závisia od práce v zákazke
  if (dl.mnozstvo.druh === 'zPrace') return { text: `Materiál k práci · ${plural(dl.sucasti.length, 'riadok', 'riadky', 'riadkov')}`, priklad: false, bezCeny: false }
  const def: DefiniciaKonfiguratora = {
    format: 1,
    modulKod: 'nahlad',
    texty: k.texty,
    kroky: [{ id: 'k', nazov: 'Náhľad', otazka: 'Náhľad', sekcia: 'Náhľad', dlazdice: [dl], detaily: null, odporucania: [], vlastnaPraca: false }],
    rychleStarty: [],
  }
  const predvolene: Record<Id, HodnotaParametra> = {}
  for (const p of dl.parametre) {
    const h = predvolenaHodnota(p)
    if (h !== null) predvolene[p.id] = h
  }
  const cenove = dl.parametre.filter((p): p is ParameterCeny => p.typ === 'cena' && p.volby.length > 0)
  const hlavny = [...cenove].sort((a, b) => b.volby.length - a.volby.length)[0]
  const varianty: (string | null)[] = hlavny ? hlavny.volby.map((v) => v.id) : [null]
  const ceny: Cislo[] = []
  let priklad = false
  for (const v of varianty) {
    const parametre = hlavny && v !== null ? { ...predvolene, [hlavny.id]: v } : predvolene
    const konfig = prazdnyKonfig(k.ceny)
    konfig.dlazdice[dl.id] = { zapnuta: true, vyskyty: [{ id: ID_VYSKYTU, parametre, miestnosti: [], vlastne: '1', kusy: '1', rozmer: { dlzka: '1', vyska: '1' }, sucasti: {} }] }
    // náhľad ceny dlaždice bez prác zákazky (skupiny materiálu: Správa, fáza B)
    const o = odhadVolieb({ definicia: def, konfig, miestnosti: [], vypocet: VYCHODZI_VYPOCET_MIESTNOSTI, zdroje: {}, prirazka: k.prirazka })
    const r = o.modul.polozky[`${ID_VYSKYTU}:hl`]
    if (r && !r.bezCeny && r.predajMj !== null) {
      ceny.push(r.predajMj)
      if (o.generovanie.vyskyty[ID_VYSKYTU]?.cena.zdroj === 'priklad') priklad = true
    }
  }
  if (ceny.length === 0) return { text: 'bez ceny', priklad: false, bezCeny: true }
  const najnizsia = ceny.reduce((a, b) => (d(b).lt(d(a)) ? b : a))
  const rozne = ceny.some((c) => !d(c).eq(d(najnizsia)))
  return { text: `${rozne ? 'od ' : ''}${eur(najnizsia)} / ${mjL(dl.mj)}`, priklad, bezCeny: false }
}

/** Miestnosti náhľadu rýchlych štartov: šablóny „v novej zákazke“, inak všetky s rozmermi (v poradí šablóny). */
export function miestnostiNahladu(sablona: readonly SablonaMiestnosti[]): Miestnost[] {
  const sRozmerom = sablona.filter((s) => s.dlzka !== null && s.sirka !== null)
  const vNovej = sRozmerom.filter((s) => s.vNovejZakazke)
  return (vNovej.length > 0 ? vNovej : sRozmerom).map((s, i) => ({
    kod: s.kod,
    nazov: s.nazov,
    poradie: i + 1,
    dlzka: s.dlzka,
    sirka: s.sirka,
    vyska: null,
    dvere: s.dvere,
    okna: s.okna,
    znacky: [...s.znacky],
  }))
}

export type NahladStartu = { pocetRiadkov: number; bezCeny: number; predaj: Suma }

/** Počet riadkov a suma bez DPH rýchleho štartu na miestnostiach náhľadu (engine). */
export function nahladStartu(
  def: DefiniciaKonfiguratora,
  start: RychlyStart,
  k: { ceny: Record<string, SnimkaCeny>; prirazka: Cislo; miestnosti: readonly Miestnost[]; vypocet: VypocetMiestnosti },
): NahladStartu {
  let i = 0
  const konfig = konfigZRychlehoStartu(def, start, prazdnyKonfig(k.ceny), k.miestnosti, k.vypocet, () => `n${++i}`)
  const o = odhadVolieb({ definicia: def, konfig, miestnosti: k.miestnosti, vypocet: k.vypocet, zdroje: {}, prirazka: k.prirazka })
  return { pocetRiadkov: o.pocetRiadkov, bezCeny: o.bezCeny, predaj: o.predaj }
}

/**
 * Rýchly štart závisí od prác v zákazke („Materiál ku všetkým prácam“ alebo výskyt materiálu k práci) – počet a sumu
 * v Správe nevieme ukázať, karta povie „Závisí od prác v zákazke“.
 */
export function zavisiOdPrac(def: DefiniciaKonfiguratora, start: RychlyStart): boolean {
  return start.vsetkyZPrace !== undefined || start.vyskyty.some((v) => miestoDlazdice(def, v.dlazdica)?.dlazdica.mnozstvo.druh === 'zPrace')
}

// ---------------------------------------------------------------------------------------------------------------
// Náhľad vety výpočtu spotreby (docs/KONFIGURATOR-MATERIAL.md §7 bod 2)
// ---------------------------------------------------------------------------------------------------------------

/** Časť vety výpočtu (tučná = výsledok – počet balení). */
export type CastVety = { text: string; tucne: boolean }

/** Riadok náhľadu: variant (pri spotrebe podľa variantu) a veta „Pri 10 m²: … → 3 vrecia po 25 kg“. */
export type RiadokNahladuSpotreby = { variant: string | null; casti: CastVety[] }

/** Vzorové množstvo náhľadu: 10 jednotiek práce (m², bm, ks) alebo plochy / obvodu miestností, dĺžka 4 m. */
const VZOR = '10'
const VZOR_DLZKA = '4'

/** Vzorová práca a veličiny jej miestnosti pre `vypocetSpotreby` (násobok podľa voľby = prvá voľba s číslom). */
function vzorPrace(p: PravidloSpotreby, praca: Dlazdica | null): { vyskyt: VyskytPrace; veliciny: Map<string, VelicinyMiestnosti> } {
  const parametre: Record<Id, HodnotaParametra> = {}
  for (const n of p.nasobky) {
    if (n.druh !== 'volbaPrace' || !praca) continue
    const par = praca.parametre.find((x) => x.id === n.parameter)
    const volby = par && 'volby' in par ? par.volby : []
    const s = volby.find((v) => Object.hasOwn(n.hodnoty, v.id)) ?? volby[0]
    if (s) parametre[n.parameter] = s.id
  }
  const z = p.zaklad
  const miestnosti = z.druh === 'miestnosti'
  const znacky = z.druh === 'miestnosti' && z.vyber?.druh === 'soZnackou' ? z.vyber.znacky.slice(0, 1) : []
  const veliciny = new Map<string, VelicinyMiestnosti>()
  if (miestnosti) {
    veliciny.set('vzor', { kod: 'vzor', nazov: 'Vzor', chybaRozmer: false, vyska: '2.6', podlaha: VZOR, strop: VZOR, obvod: VZOR, steny: VZOR, obvodBezDveri: VZOR, dvere: 1, okna: 0, znacky })
  }
  return {
    veliciny,
    vyskyt: {
      vyskyt: 'vzor',
      mnozstvo: VZOR,
      mj: praca?.mj ?? 'm²',
      kratko: '',
      dlzka: p.zaklad.druh === 'dlzka' ? VZOR_DLZKA : null,
      miestnosti: miestnosti ? ['vzor'] : [],
      vlastne: false,
      hodnoty: praca ? hodnotyVyskytu({ vlastneVolby: {} }, praca, { parametre }) : {},
      sucasti: new Set(),
    },
  }
}

const c2 = (x: Cislo) => fcislo(x, 0, 2)

/**
 * Veta výpočtu z výsledku jadra: „10 m² × 5,5 kg = 55 kg + 10 % rezerva → **3 vrecia** po 25 kg“; pri delení
 * „10 m² × 2 vrstvy ÷ 10 m² = 2 l“, navyše „4 m ÷ 0,6 m + 1 = 7,67 ks → **8 ks**“. Nič nepočíta – iba skladá text.
 */
export function vetaVypoctu(v: VypocetSpotreby): CastVety[] {
  const casti: string[] = []
  for (const p of v.prispevky) {
    let t = `${c2(p.zaklad)} ${mjL(p.jednotkaZakladu)}`
    for (const n of p.nasobky) t += ` × ${c2(n.hodnota)}${n.popis ? ` ${n.popis}` : ''}`
    t += v.delit ? ` ÷ ${fcislo(v.spotreba, 0, 3)} ${mjL(p.jednotkaZakladu)}` : ` × ${fcislo(v.spotreba, 0, 3)} ${mjL(v.jednotka)}`
    if (p.navyse !== null && d(p.zaklad).gt(0)) t += ` + ${c2(p.navyse)}`
    if (p.poznamka === 'bezHodnoty') t += ' (voľba práce nemá číslo – 0)'
    casti.push(t)
  }
  const out: CastVety[] = [{ text: `${casti.join(' + ')} = ${c2(v.potreba)} ${mjL(v.jednotka)}${v.rezerva !== null ? ` + ${c2(v.rezerva)} % rezerva` : ''} → `, tucne: false }]
  if (v.balenie === null) return [...out, { text: `${c2(v.mnozstvo)} ${mjL(v.mj)}`, tucne: true }]
  out.push({ text: tvarBalenia(v.mj, v.mnozstvo), tucne: true })
  if (!(v.mj === v.jednotka && d(v.balenie).eq(1))) out.push({ text: ` po ${fcislo(v.balenie, 0, 3)} ${mjL(v.jednotka)}`, tucne: false })
  return out
}

/**
 * Náhľad vety výpočtu riadku materiálu na vzorovom množstve („Pri 10 m²: 10 m² × 5,5 kg = 55 kg + 10 % rezerva →
 * 3 vrecia po 25 kg“) – jadro `vypocetSpotreby` s predvolenou rezervou skupiny; pri spotrebe podľa variantu jeden
 * riadok za každý variant. `praca` = dlaždica zdroja (MJ, voľby násobkov); null = práca už nie je.
 */
export function nahladSpotreby(dl: Dlazdica, s: Sucast, praca: Dlazdica | null, vypocet: VypocetMiestnosti = VYCHODZI_VYPOCET_MIESTNOSTI): RiadokNahladuSpotreby[] {
  if (s.mnozstvo.druh !== 'spotreba') return []
  const p = s.mnozstvo
  const predvolene: Record<Id, HodnotaParametra> = {}
  for (const x of dl.parametre) {
    const h = predvolenaHodnota(x)
    if (h !== null) predvolene[x.id] = h
  }
  const rezerva = percentoRezervy(dl, hodnotyVyskytu({ vlastneVolby: {} }, dl, { parametre: predvolene }))
  const { vyskyt, veliciny } = vzorPrace(p, praca)
  const variant = p.variant === null ? undefined : dl.parametre.find((x): x is ParameterCeny => x.id === p.variant && x.typ === 'cena')
  const varianty: (VolbaCeny | null)[] = variant && variant.volby.length > 0 ? variant.volby : [null]
  return varianty.map((volba) => {
    const v = vypocetSpotreby(p, [vyskyt], { veliciny, vypocet, rezerva, variant: volba, prepis: null, mj: s.mj ?? dl.mj })
    const prvy = v.prispevky[0]
    const uvod = prvy ? `Pri ${c2(prvy.zaklad)} ${mjL(prvy.jednotkaZakladu)}: ` : ''
    return { variant: volba?.nazov ?? null, casti: [{ text: uvod, tucne: false }, ...vetaVypoctu(v)] }
  })
}
