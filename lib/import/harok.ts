/**
 * Rozbor jedného hárku modulu → `Modul` + problémy (docs/analyza/excel.md kap. 2, 6 a 7).
 *
 * Všeobecné pravidlá (nie čísla riadkov):
 * - súčtový riadok = „CELKOVÁ SUMA bez DPH“ v stĺpci B (interný export firmy, ktorá nie je platiteľ DPH: „CELKOVÁ
 *   SUMA“), texty pod tabuľkou začínajú za „CELKOVÁ SUMA s DPH“ (bez neho dva riadky za súčtovým);
 * - hlavička = riadok s textom „množstvo…“ v stĺpci množstva, má vždy 2 riadky; text v stĺpci predmetu hlavičky
 *   (okrem „predmet“, „popis činnosti“) je názov bloku, v druhom riadku podnázov;
 * - sekcia = riadok s textom v stĺpci predmetu bez číselného množstva, po ktorom nasleduje hlavička;
 * - položka = každý neprázdny riadok medzi prvou hlavičkou a súčtovým riadkom, ktorý nie je hlavička ani sekcia;
 * - režim ceny zo vzorca predaja (kap. 7.1), prirážka modulu = najčastejšia prirážka nacenených položiek;
 * - položka, ktorú súčtový vzorec hárku nezahŕňa, je „mimo súčtu“ (ANALYZA E1);
 * - vzorec „celkom“, ktorý odkazuje na iný riadok a dáva inú hodnotu → pevná cena z uloženej hodnoty (ANALYZA E2).
 */
import type { Cislo, Modul, Platba, Polozka, RezimCeny, Sekcia, Termin, VysledokPolozky } from '@/lib/kalkulacia'
import { eur, parseNum, pct, vypocitajModul } from '@/lib/kalkulacia'
import type { Desatinne } from '@/lib/kalkulacia/desatinne'
import { centy, cislo, d, JEDNA } from '@/lib/kalkulacia/desatinne'
import { naPresnost } from '@/lib/operacie/cisla'

import { jePrazdna, miestnostText, txt, txtViacriadkovy } from './texty'
import type { KodProblemu, KonfiguraciaHarku, ProblemImportu, RolaStlpca, ZdrojPolozky } from './typy'
import { idPolozky, idSekcie } from './typy'
import { jeKonstVzorec, odkazy, pokrytie, vyhodnotKonstVzorec } from './vzorce'
import type { Bunka, Harok, HodnotaBunky } from './zosit'
import { surova } from './zosit'

const HLAVICKA_SLOVA = new Set(['predmet', 'popis činnosti', 'č.', 'č'])
const NADPIS_POZNAMKA = 'POZNÁMKA:'
const NADPISY_TERMINU = ['TERMÍN REALIZÁCIE:', 'TERMÍN DODANIA:']
const NADPIS_PLATBY = 'PLATOBNÉ PODMIENKY:'
const RE_VYKRES = /^\d{2}_\d{2}(\s*,\s*\d{2}_\d{2})*$/
const RE_PLATBA = /^\s*(\d+(?:[.,]\d+)?)\s*%\s*(.*)$/
const POVINNE_ROLY: RolaStlpca[] = ['predmet', 'mnozstvo', 'nakupMj', 'nakupCelkom', 'predajMj', 'predajCelkom']
const POPISNE_ROLY = ['miestnost', 'vyrobca', 'rozmer', 'kodProduktu', 'typ', 'orientacia', 'profesia'] as const
const TOLERANCIA = d('0.000001')

/**
 * Doplnkové stĺpce, ktoré pridáva export (lib/export/xlsx), ak ich hárok v konfigurácii nemá: spoznajú sa podľa
 * textu v prvom riadku hlavičky (pôvodný Excel ich nemá, takže jeho import to nemení).
 */
export const DOPLNKOVE_STLPCE: readonly (readonly [RolaStlpca, string])[] = [
  ['poznamkaInterna', 'interná poznámka'],
  ['poznamka', 'poznámka pre klienta'],
]
const MAX_STLPEC = 52

/** Písmeno stĺpca podľa čísla od 1 (1 → „A“, 27 → „AA“). */
function pismenoStlpca(n: number): string {
  let s = ''
  for (let x = n; x > 0; x = Math.floor((x - 1) / 26)) s = String.fromCharCode(65 + ((x - 1) % 26)) + s
  return s
}

export type VysledokHarku = {
  modul: Modul
  problemy: ProblemImportu[]
  zdroj: Record<string, ZdrojPolozky>
}

type Blok = { riadok: number; nazov: string | null; podnazov: string | null }
type SekciaHarku = { riadok: number | null; nazov: string; zRiadka: boolean; dodavatel: string | null }

type PolozkaHarku = {
  riadok: number
  sekcia: number
  predmet: string
  mnozstvo: Desatinne | null
  mj: string
  vykres: string
  dodavatel: string
  internaPoznamka: string
  poznamka: string
  udaje: Record<string, string>
  nakup: Desatinne | null
  cennik: Desatinne | null
  rabat: Desatinne | null
  /** predaj = nákup × k */
  k: Desatinne | null
  pevna: Desatinne | null
  /** oprava chybného vzorca „celkom“ (E2): pevná cena z uloženej hodnoty Excelu */
  oprava: { pevna: Desatinne; poznamka: string } | null
  mimoSuctu: boolean
  excelNakupCelkom: number | null
  excelPredajCelkom: number | null
}

/** Modul hárku, ktorý sa nepodarilo importovať (chýba hárok, hlavička alebo súčtový riadok): prázdny a vypnutý. */
export function prazdnyModulHarku(konfig: KonfiguraciaHarku, predvolenaPrirazka: Cislo): Modul {
  return {
    kod: konfig.kod,
    poradie: konfig.poradie,
    nazov: konfig.nazov,
    skupina: konfig.skupina,
    zapnuty: false,
    prirazka: konfig.prirazka ?? predvolenaPrirazka,
    sekcie: [],
    polozky: [],
    poznamky: [],
    termin: { rezim: 'dohoda', od: null, do: null, text: '' },
    platby: [],
    konfig: null,
  }
}

/** Mapa rola → písmeno stĺpca; chýbajúca povinná rola je chyba konfigurácie. */
export function rolyStlpcov(konfig: KonfiguraciaHarku): Partial<Record<RolaStlpca, string>> {
  const rola: Partial<Record<RolaStlpca, string>> = {}
  for (const [stlpec, r] of Object.entries(konfig.stlpce)) rola[r] = stlpec
  const chyba = POVINNE_ROLY.filter((r) => !rola[r])
  if (chyba.length > 0) throw new Error(`Konfigurácia hárku „${konfig.harok}“: chýba stĺpec pre ${chyba.join(', ')}.`)
  return rola
}

function kompaktne(riadky: number[]): string {
  const casti: string[] = []
  let i = 0
  while (i < riadky.length) {
    let j = i
    while (j + 1 < riadky.length && (riadky[j + 1] as number) === (riadky[j] as number) + 1) j++
    casti.push(i === j ? String(riadky[i]) : `${riadky[i]}–${riadky[j]}`)
    i = j + 1
  }
  return casti.join(', ')
}

export function rozoberHarok(harok: Harok, konfig: KonfiguraciaHarku, predvolenaPrirazka: Cislo): VysledokHarku {
  const rola = rolyStlpcov(konfig)
  const stlpce = Object.keys(konfig.stlpce)
  const sPredmet = rola.predmet as string
  const sMnozstvo = rola.mnozstvo as string
  const stlpceMnozstva = rola.mjAleboMnozstvo ? [sMnozstvo, rola.mjAleboMnozstvo] : [sMnozstvo]
  const sNakup = rola.nakupMj as string
  const sPredaj = rola.predajMj as string
  const sNakupCelkom = rola.nakupCelkom as string
  const sPredajCelkom = rola.predajCelkom as string

  const problemy: ProblemImportu[] = []
  const problem = (zavaznost: ProblemImportu['zavaznost'], kod: KodProblemu, bunka: string | null, text: string, polozkaId?: string) => {
    problemy.push({ harok: harok.nazov, bunka, zavaznost, kod, text, ...(polozkaId ? { polozkaId } : {}) })
  }
  const bunka = (stlpec: string, riadok: number): Bunka => harok.bunka(stlpec, riadok)
  const raw = (stlpec: string, riadok: number): HodnotaBunky => surova(bunka(stlpec, riadok))

  const prazdnyModul = (): VysledokHarku => ({ modul: prazdnyModulHarku(konfig, predvolenaPrirazka), problemy, zdroj: {} })

  // 1) súčtové riadky
  let sucetRiadok: number | null = null
  let sDphRiadok: number | null = null
  for (let r = 2; r <= harok.maxRiadok; r++) {
    const t = txt(raw('B', r))?.toLowerCase()
    if (sucetRiadok === null && (t?.startsWith('celková suma bez dph') || t === 'celková suma')) sucetRiadok = r
    else if (sucetRiadok !== null && t?.startsWith('celková suma s dph')) {
      sDphRiadok = r
      break
    }
  }
  if (sucetRiadok === null) {
    problem('chyba', 'chybaSuctovyRiadok', null, 'Hárok nemá riadok „CELKOVÁ SUMA bez DPH“ – modul sa neimportoval.')
    return prazdnyModul()
  }
  const sucet = sucetRiadok

  // 2) hlavičky
  const hlavicky: number[] = []
  for (let r = 2; r < sucet; r++) {
    const jeHlavicka = stlpceMnozstva.some((c) => {
      const v = raw(c, r)
      return typeof v === 'string' && v.trim().toLowerCase().startsWith('množstvo')
    })
    if (jeHlavicka) hlavicky.push(r)
  }
  if (hlavicky.length === 0) {
    problem('chyba', 'chybaHlavicka', null, 'Hárok nemá hlavičku tabuľky (stĺpec „množstvo“) – modul sa neimportoval.')
    return prazdnyModul()
  }
  const hlavickoveRiadky = new Set(hlavicky.flatMap((h) => [h, h + 1]))

  // doplnkové stĺpce exportu (interná poznámka, poznámka pre klienta) v stĺpcoch mimo konfigurácie
  for (const [r, text] of DOPLNKOVE_STLPCE) {
    if (rola[r]) continue
    for (let n = 1; n <= MAX_STLPEC && !rola[r]; n++) {
      const stlpec = pismenoStlpca(n)
      if (stlpce.includes(stlpec)) continue
      if (hlavicky.some((h) => txt(raw(stlpec, h))?.toLowerCase() === text)) {
        rola[r] = stlpec
        stlpce.push(stlpec)
      }
    }
  }
  const prvaHlavicka = hlavicky[0] as number

  const prazdnyRiadok = (r: number) => stlpce.every((c) => jePrazdna(raw(c, r)))
  const mnozstvoJeCislo = (r: number) =>
    stlpceMnozstva.some((c) => {
      const v = raw(c, r)
      return typeof v === 'number' || (typeof v === 'string' && jeKonstVzorec(v))
    })
  const dalsiNeprazdny = (r: number) => {
    for (let x = r + 1; x < sucet; x++) if (!prazdnyRiadok(x)) return x
    return null
  }

  // 3) triedenie riadkov
  const riadkySekcii: number[] = []
  const riadkyPoloziek: number[] = []
  for (let r = 2; r < sucet; r++) {
    if (hlavickoveRiadky.has(r) || prazdnyRiadok(r)) continue
    const nasleduje = dalsiNeprazdny(r)
    if (txt(raw(sPredmet, r)) && !mnozstvoJeCislo(r) && nasleduje !== null && hlavicky.includes(nasleduje)) {
      riadkySekcii.push(r)
    } else if (r > prvaHlavicka) {
      riadkyPoloziek.push(r)
    }
  }

  // 4) bloky a sekcie
  const bloky: Blok[] = hlavicky.map((h) => {
    const nazov = txt(raw(sPredmet, h))
    return {
      riadok: h,
      nazov: nazov && HLAVICKA_SLOVA.has(nazov.toLowerCase()) ? null : nazov,
      podnazov: txt(raw(sPredmet, h + 1)),
    }
  })
  const sekcie: SekciaHarku[] = konfig.sekcieZBlokov
    ? bloky.map((b) => ({ riadok: b.riadok, nazov: b.nazov ?? konfig.nazov, zRiadka: false, dodavatel: null }))
    : riadkySekcii.map((r) => ({ riadok: r, nazov: txt(raw(sPredmet, r)) as string, zRiadka: true, dodavatel: null }))
  if (sekcie.length === 0) sekcie.push({ riadok: null, nazov: konfig.nazov, zRiadka: false, dodavatel: null })
  const sekciaPreRiadok = (r: number) => {
    let index = 0
    sekcie.forEach((s, i) => {
      if (s.riadok !== null && s.riadok <= r) index = i
    })
    return index
  }
  if (rola.dodavatel) {
    for (const h of hlavicky) {
      const dodavatel = txt(raw(rola.dodavatel, h + 1))
      if (dodavatel) (sekcie[sekciaPreRiadok(h)] as SekciaHarku).dodavatel = dodavatel
    }
  }

  // 5) položky
  const citajCislo = (stlpec: string, r: number, pole: string): { hodnota: Desatinne | null; vyraz: string | null } => {
    const id = idPolozky(konfig.kod, r)
    const b = bunka(stlpec, r)
    const adresa = `${stlpec}${r}`
    if (b.chyba) {
      problem('chyba', 'chybaVBunke', adresa, `${pole}: bunka obsahuje chybu Excelu ${b.chyba} – hodnota sa neimportovala.`, id)
      return { hodnota: null, vyraz: null }
    }
    if (b.vzorec !== null) {
      if (jeKonstVzorec(b.vzorec)) {
        const h = vyhodnotKonstVzorec(b.vzorec)
        if (h !== null) return { hodnota: d(h), vyraz: b.vzorec }
      } else if (typeof b.hodnota === 'number') {
        const h = d(String(b.hodnota))
        problem('varovanie', 'vzorecSOdkazom', adresa, `${pole}: vzorec ${b.vzorec} odkazuje na iné bunky – použitá uložená hodnota ${cislo(h)}.`, id)
        return { hodnota: h, vyraz: b.vzorec }
      }
      problem('varovanie', 'nerozpoznanyVzorec', adresa, `${pole}: vzorec ${b.vzorec} sa nepodarilo vyhodnotiť – hodnota sa neimportovala.`, id)
      return { hodnota: null, vyraz: null }
    }
    const v = b.hodnota
    if (typeof v === 'number') return { hodnota: d(String(v)), vyraz: null }
    if (jePrazdna(v)) return { hodnota: null, vyraz: null }
    const s = String(v)
    const n = parseNum(s)
    if (n !== null) {
      problem('varovanie', 'cisloAkoText', adresa, `${pole}: číslo zapísané ako text „${s}“ – importované ako ${n}.`, id)
      return { hodnota: d(n), vyraz: null }
    }
    problem('chyba', 'textVCiselnomPoli', adresa, `Text v číselnom poli (${pole}): „${s}“ – hodnota sa neimportovala.`, id)
    return { hodnota: null, vyraz: null }
  }
  const ulozene = (stlpec: string, r: number): number | null => {
    const v = bunka(stlpec, r).hodnota
    return typeof v === 'number' ? v : null
  }

  const polozkyHarku: PolozkaHarku[] = riadkyPoloziek.map((r) => {
    const id = idPolozky(konfig.kod, r)
    const sekcia = sekciaPreRiadok(r)
    const blok = bloky.filter((b) => b.riadok < r).at(-1)
    const udaje: Record<string, string> = {}
    const nastav = (kluc: string, hodnota: string | null) => {
      if (hodnota !== null) udaje[kluc] = hodnota
    }
    nastav('cislo', rola.cislo ? txt(raw(rola.cislo, r)) : null)
    nastav('blok', blok?.nazov ?? null)

    // predmet
    let predmet = txt(raw(sPredmet, r))
    if (!predmet) {
      const casti = [blok?.nazov, blok?.podnazov].filter((x): x is string => !!x)
      predmet = casti.length > 0 ? casti.join(' – ') : null
    }
    if (!predmet) problem('varovanie', 'chybaPredmet', `${sPredmet}${r}`, 'Položka nemá predmet.', id)

    // množstvo a MJ
    let mnozstvo: Desatinne | null
    let mj: string | null
    if (rola.mjAleboMnozstvo) {
      const dCast = citajCislo(sMnozstvo, r, 'množstvo')
      const eBunka = raw(rola.mjAleboMnozstvo, r)
      const casti = [dCast.hodnota]
      mj = null
      if (typeof eBunka === 'number') casti.push(d(String(eBunka)))
      else mj = txt(eBunka)
      const cisla = casti.filter((x): x is Desatinne => x !== null)
      mnozstvo = cisla.length > 0 ? cisla.reduce((a, b) => a.plus(b)) : null
      nastav('mnozstvoVyraz', dCast.vyraz)
    } else {
      const q = citajCislo(sMnozstvo, r, 'množstvo')
      mnozstvo = q.hodnota
      nastav('mnozstvoVyraz', q.vyraz)
      mj = rola.mj ? txt(raw(rola.mj, r)) : null
    }
    if (mj === null) problem('info', 'chybaMj', `${rola.mj ?? rola.mjAleboMnozstvo}${r}`, 'Položka nemá mernú jednotku.', id)

    // popisné polia
    for (const pole of POPISNE_ROLY) {
      const s = rola[pole]
      if (s) nastav(pole, pole === 'miestnost' ? miestnostText(raw(s, r)) : txt(raw(s, r)))
    }
    let vykres: string | null = rola.vykres ? txt(raw(rola.vykres, r)) : null
    if (rola.popis) nastav('popis', txtViacriadkovy(raw(rola.popis, r)))
    if (rola.vykresAleboPopis) {
      const t = txt(raw(rola.vykresAleboPopis, r))
      if (t && RE_VYKRES.test(t)) vykres = t
      else nastav('popis', t)
    }
    if (rola.vykresAleboKod) {
      const t = txt(raw(rola.vykresAleboKod, r))
      const hlavickaBloku = blok ? txt(raw(rola.vykresAleboKod, blok.riadok)) : null
      if (hlavickaBloku?.toLowerCase() === 'kód produktu') nastav('kodProduktu', t)
      else if (t) vykres = t
    }
    const dodavatel = (rola.dodavatel ? txt(raw(rola.dodavatel, r)) : null) ?? (sekcie[sekcia] as SekciaHarku).dodavatel
    const internaPoznamka = rola.poznamkaInterna ? txt(raw(rola.poznamkaInterna, r)) : null
    const poznamka = rola.poznamka ? txt(raw(rola.poznamka, r)) : null

    // nákup
    const bNakup = bunka(sNakup, r)
    const bPredaj = bunka(sPredaj, r)
    let nakup: Desatinne | null = null
    let cennik: Desatinne | null = null
    let rabat: Desatinne | null = null
    const listVzor = new RegExp(`^=\\$?${sPredaj}\\$?${r}\\s*-\\s*\\(\\s*\\$?${sPredaj}\\$?${r}\\s*\\*\\s*([0-9.]+)\\s*\\)$`)
    const mList = bNakup.vzorec === null ? null : listVzor.exec(bNakup.vzorec)
    if (mList && typeof bPredaj.hodnota === 'number' && bPredaj.vzorec === null) {
      cennik = d(String(bPredaj.hodnota))
      rabat = d(mList[1] as string)
      nakup = cennik.times(JEDNA.minus(rabat))
    } else {
      const n = citajCislo(sNakup, r, 'nákup za MJ')
      nakup = n.hodnota
      nastav('nakupVyraz', n.vyraz)
      if (nakup?.isZero() && konfig.nulaJeBezCeny) {
        nakup = null
        problem('info', 'nulovaCena', `${sNakup}${r}`, 'Nákup 0 € – importované ako položka bez ceny.', id)
      }
    }

    // predaj
    let k: Desatinne | null = null
    let pevna: Desatinne | null = null
    if (cennik === null && !jePrazdna(surova(bPredaj))) {
      const nasobok = bPredaj.vzorec
        ? new RegExp(`^=\\$?${sNakup}\\$?${r}(?:\\s*\\*\\s*([0-9.]+))?$`).exec(bPredaj.vzorec.replace(/\s+/g, ''))
        : null
      if (nasobok) {
        k = nasobok[1] ? d(nasobok[1]) : JEDNA
      } else {
        const p = citajCislo(sPredaj, r, 'predaj za MJ')
        pevna = p.hodnota
        nastav('predajVyraz', p.vyraz)
      }
    }

    // vzorce „celkom“ s odkazom na iný riadok (Elektro I28, I29, I38)
    let oprava: PolozkaHarku['oprava'] = null
    for (const [stlpec, nazovPola] of [
      [sNakupCelkom, 'Nákup celkom'],
      [sPredajCelkom, 'Predaj celkom'],
    ] as const) {
      const vzorec = bunka(stlpec, r).vzorec
      const iny = vzorec === null ? undefined : odkazy(vzorec).find((o) => o.riadok !== r)
      if (!vzorec || !iny) continue
      const adresa = `${stlpec}${r}`
      const celkom = ulozene(stlpec, r)
      const cenaMj = ulozene(stlpec === sNakupCelkom ? sNakup : sPredaj, r)
      const ocakavane = cenaMj !== null && mnozstvo !== null ? d(String(cenaMj)).times(mnozstvo) : null
      const rozdiel = celkom !== null && ocakavane !== null && d(String(celkom)).minus(ocakavane).abs().gt(TOLERANCIA)
      if (!rozdiel) {
        const dovetok = celkom !== null && ocakavane !== null ? ' (výsledok je rovnaký)' : ''
        problem('info', 'odkazNaInyRiadok', adresa, `${nazovPola}: vzorec ${vzorec} odkazuje na riadok ${iny.riadok}${dovetok}.`, id)
      } else if (stlpec === sPredajCelkom && mnozstvo !== null && !mnozstvo.isZero()) {
        const spravna = ocakavane as Desatinne
        // uložená hodnota Excelu je číslo s plávajúcou čiarkou („30.800000000000004“) – pevná cena na presnosť ceny MJ
        // v databáze (4 desatinné miesta), inak by sa zákazka z náhľadu nedala založiť
        const p = d(naPresnost(cislo(d(String(celkom)).div(mnozstvo)), 'cena'))
        const poznamka =
          `Chyba vzorca v Exceli: ${adresa} ${vzorec} odkazuje na riadok ${iny.riadok}. Excel predáva za ` +
          `${eur(cislo(d(String(celkom))))} namiesto ${eur(cislo(spravna))}; pre zhodu so súčtom Excelu je položka ` +
          `importovaná s pevnou cenou ${eur(cislo(p))}/MJ.`
        oprava = { pevna: p, poznamka }
        problem('varovanie', 'chybnyVzorecRiadka', adresa, poznamka, id)
      } else {
        problem('varovanie', 'rozdielRiadku', adresa, `${nazovPola}: vzorec ${vzorec} odkazuje na riadok ${iny.riadok} a dáva inú hodnotu ako cena × množstvo.`, id)
      }
    }

    return {
      riadok: r,
      sekcia,
      predmet: predmet ?? '',
      mnozstvo,
      mj: mj ?? '',
      vykres: vykres ?? '',
      dodavatel: dodavatel ?? '',
      internaPoznamka: internaPoznamka ?? '',
      poznamka: poznamka ?? '',
      udaje,
      nakup,
      cennik,
      rabat,
      k,
      pevna,
      oprava,
      mimoSuctu: false,
      excelNakupCelkom: ulozene(sNakupCelkom, r),
      excelPredajCelkom: ulozene(sPredajCelkom, r),
    }
  })

  // 6) pokrytie súčtovým vzorcom hárku (položky mimo SUM nevstupujú do súčtu Excelu ani do Zhrnutia – E1)
  const mnozinaPoloziek = new Set(riadkyPoloziek)
  // kontroluje sa iba stĺpec, ktorého súčet je vzorec (ručne zapísaný alebo prázdny súčet nič nevylučuje)
  const pokrytieStlpca = new Map(
    [sNakupCelkom, sPredajCelkom]
      .filter((c) => bunka(c, sucet).vzorec !== null)
      .map((c) => [c, pokrytie(harok, c, sucet, mnozinaPoloziek)] as const),
  )
  const dovodMimo = (p: PolozkaHarku, c: string): string => {
    const vzorecSuctu = bunka(c, sucet).vzorec
    const s = sekcie[p.sekcia] as SekciaHarku
    const vzorecSekcie = s.zRiadka ? bunka(c, s.riadok as number).vzorec : null
    if (vzorecSekcie === null) return `riadok ${p.riadok} nie je v ${c}${sucet} ${vzorecSuctu}`
    if (pokrytie(harok, c, s.riadok as number, mnozinaPoloziek).has(p.riadok)) {
      return `súčet sekcie „${s.nazov}“ ${c}${s.riadok} chýba v ${c}${sucet} ${vzorecSuctu}`
    }
    return `riadok ${p.riadok} nie je v súčte sekcie ${c}${s.riadok} ${vzorecSekcie}`
  }
  for (const p of polozkyHarku) {
    const chybaV = [...pokrytieStlpca].filter(([, pokr]) => !pokr.has(p.riadok)).map(([c]) => c)
    if (chybaV.length === 0) continue
    const id = idPolozky(konfig.kod, p.riadok)
    const dovody = chybaV.map((c) => dovodMimo(p, c)).join('; ')
    if ((p.nakup !== null || p.cennik !== null) && p.mnozstvo !== null) {
      p.mimoSuctu = true
      problem('varovanie', 'mimoSuctu', `${sPredmet}${p.riadok}`, `Položka je v Exceli mimo súčtu (${dovody}) – importovaná ako „mimo súčtu“.`, id)
    } else {
      problem('info', 'mimoSuctuBezCeny', `${sPredmet}${p.riadok}`, `Položka bez ceny je v Exceli mimo súčtu (${dovody}) – po doplnení ceny ju Excel nezapočíta, aplikácia áno.`, id)
    }
  }
  for (const [c, pokr] of pokrytieStlpca) {
    const dvakrat = [...pokr].filter(([, n]) => n > 1).map(([r]) => r)
    if (dvakrat.length === 0) continue
    const nacenene = polozkyHarku.filter((p) => dvakrat.includes(p.riadok) && p.nakup !== null).length
    problem(
      nacenene > 0 ? 'varovanie' : 'info',
      'dvojitySucet',
      `${c}${sucet}`,
      `Súčet ${c}${sucet} počíta riadky ${kompaktne(dvakrat)} dvakrát (priamo aj cez súčet sekcie); aplikácia ich počíta raz.`,
    )
  }

  // 7) prirážka modulu: najčastejšia prirážka (k − 1) nacenených položiek
  const cetnost = new Map<string, number>()
  for (const p of polozkyHarku) {
    if (p.k === null || p.nakup === null || p.oprava) continue
    const kluc = cislo(p.k.minus(JEDNA))
    cetnost.set(kluc, (cetnost.get(kluc) ?? 0) + 1)
  }
  const poradieCetnosti = [...cetnost].sort((a, b) => b[1] - a[1])
  const [prva, druha] = poradieCetnosti
  const zistena = prva && (!druha || prva[1] > druha[1]) ? prva[0] : null
  const prirazkaHarku = konfig.prirazka === undefined ? zistena : cislo(d(konfig.prirazka))
  const prirazkaModulu = prirazkaHarku ?? predvolenaPrirazka
  if (prirazkaHarku === null) {
    problem('info', 'prirazkaZParametra', null, `Hárok nemá jednotnú prirážku – modul dostal predvolenú prirážku ${pct(predvolenaPrirazka)}.`)
  }

  // 8) režim ceny
  const polozky: Polozka[] = polozkyHarku.map((p, index) => {
    const id = idPolozky(konfig.kod, p.riadok)
    let rezim: RezimCeny = 'inherit'
    let vlastnaPrirazka: Cislo | null = null
    let pevnaCena: Cislo | null = null
    if (p.cennik !== null) {
      rezim = 'list'
    } else if (p.pevna !== null) {
      rezim = 'fixed'
      pevnaCena = cislo(p.pevna)
    } else if (p.k !== null) {
      const m = cislo(p.k.minus(JEDNA))
      if (p.nakup === null) {
        if (prirazkaHarku !== null && m !== prirazkaHarku) {
          const text = `Položka bez ceny: Excel by predával s prirážkou ${pct(m)} (modul ${pct(prirazkaHarku)}); po nacenení dostane prirážku modulu.`
          problem('info', 'prirazkaExcelu', `${sPredaj}${p.riadok}`, text, id)
        }
      } else if (m !== prirazkaHarku) {
        rezim = 'own'
        vlastnaPrirazka = m
      }
    } else if (p.nakup !== null) {
      problem('varovanie', 'chybaVzorecPredaja', `${sPredaj}${p.riadok}`, 'Položka má nákup, ale nemá predajnú cenu ani vzorec – dostane prirážku modulu.', id)
    }
    let internaPoznamka = p.internaPoznamka
    if (p.oprava) {
      rezim = 'fixed'
      pevnaCena = cislo(p.oprava.pevna)
      vlastnaPrirazka = null
      internaPoznamka = [internaPoznamka, p.oprava.poznamka].filter((x) => x !== '').join(' ')
    }
    return {
      id,
      sekciaId: idSekcie(konfig.kod, p.sekcia + 1),
      poradie: index + 1,
      predmet: p.predmet,
      mj: p.mj,
      vykres: p.vykres,
      dodavatel: p.dodavatel,
      poznamka: p.poznamka,
      internaPoznamka,
      mnozstvo: p.mnozstvo && cislo(p.mnozstvo),
      vazba: null,
      vazbaPrerusena: false,
      nakupMj: p.nakup && cislo(p.nakup),
      rezim,
      vlastnaPrirazka,
      pevnaCena,
      cennikovaCena: p.cennik && cislo(p.cennik),
      rabat: p.rabat && cislo(p.rabat),
      zapocitana: !p.mimoSuctu,
      udaje: p.udaje,
      katalogPolozkaId: null,
      konfigKluc: null,
    }
  })

  const skryte = riadkyPoloziek.filter((r) => harok.jeSkryty(r))
  if (skryte.length > 0) {
    problem('info', 'skryteRiadky', null, `Riadky ${kompaktne(skryte)} sú v Exceli skryté – položky sa importovali.`)
  }

  // 9) texty pod tabuľkou
  const texty = textyPodTabulkou(harok, (sDphRiadok ?? sucet + 2) + 1, problem)

  const sekcieModulu: Sekcia[] = sekcie.map((s, i) => ({ id: idSekcie(konfig.kod, i + 1), nazov: s.nazov, poradie: i + 1 }))
  const modul: Modul = {
    kod: konfig.kod,
    poradie: konfig.poradie,
    nazov: konfig.nazov,
    skupina: konfig.skupina,
    zapnuty: true,
    prirazka: prirazkaModulu,
    sekcie: sekcieModulu,
    polozky,
    ...texty,
    konfig: null,
  }

  // 10) kontrola riadkov a súčtu hárku proti uloženým hodnotám Excelu
  const vysledok = vypocitajModul(modul, { vymery: null, sadzbaDph: '0' })
  polozkyHarku.forEach((p, i) => {
    const v = vysledok.polozky[(polozky[i] as Polozka).id] as VysledokPolozky
    if (v.nakup === null || v.predaj === null) return
    const rozdiely = [
      [v.nakup, p.excelNakupCelkom, sNakupCelkom],
      [v.predaj, p.excelPredajCelkom, sPredajCelkom],
    ] as const
    for (const [engine, excel, stlpec] of rozdiely) {
      const uzHlasene = problemy.some((x) => x.kod === 'rozdielRiadku' && x.bunka === `${stlpec}${p.riadok}`)
      // pevná cena z opravy vzorca je zaokrúhlená na 4 miesta – riadok sa porovná na centy (inak „30,80 € / 30,80 €“)
      const ine = (a: Desatinne, b: Desatinne) => (p.oprava ? centy(a) !== centy(b) : a.minus(b).abs().gt(TOLERANCIA))
      if (excel !== null && !uzHlasene && ine(d(engine), d(String(excel)))) {
        problem('varovanie', 'rozdielRiadku', `${stlpec}${p.riadok}`, `Riadok sa líši od Excelu: výpočet ${eur(engine)}, Excel ${eur(String(excel))}.`, v.id)
      }
    }
  })
  for (const [stlpec, suma, nazov] of [
    [sNakupCelkom, vysledok.naklad, 'Náklad'],
    [sPredajCelkom, vysledok.predaj, 'Predaj'],
  ] as const) {
    const excel = ulozene(stlpec, sucet)
    if (excel !== null && centy(d(String(excel))) !== suma.zaokruhlene) {
      problem('varovanie', 'rozdielSuctu', `${stlpec}${sucet}`, `${nazov} hárku sa líši od Excelu: výpočet ${eur(suma.zaokruhlene)}, Excel ${eur(String(excel))}.`)
    }
  }

  const zdroj: Record<string, ZdrojPolozky> = {}
  for (const p of polozkyHarku) zdroj[idPolozky(konfig.kod, p.riadok)] = { harok: harok.nazov, riadok: p.riadok }
  return { modul, problemy, zdroj }
}

type PridajProblem = (zavaznost: ProblemImportu['zavaznost'], kod: KodProblemu, bunka: string | null, text: string) => void

/** Texty pod tabuľkou: „POZNÁMKA:“, „TERMÍN REALIZÁCIE:“ / „TERMÍN DODANIA:“, „PLATOBNÉ PODMIENKY:“. */
function textyPodTabulkou(
  harok: Harok,
  odRiadka: number,
  problem: PridajProblem,
): { poznamky: string[]; termin: Termin; platby: Platba[] } {
  const poznamky: string[] = []
  const platby: Platba[] = []
  const termin: Termin = { rezim: 'dohoda', od: null, do: null, text: '' }
  let terminNadpis: string | null = null
  let terminText: string | null = null
  let aktualne: 'poznamky' | 'termin' | 'platby' | null = null
  let posledny: number | null = null
  for (let r = odRiadka; r <= harok.maxRiadok; r++) {
    const t = txt(surova(harok.bunka('B', r)))
    if (!t) continue
    if (posledny !== null && r - posledny > 2) aktualne = null
    posledny = r
    if (t === NADPIS_POZNAMKA) {
      aktualne = 'poznamky'
    } else if (NADPISY_TERMINU.includes(t)) {
      aktualne = 'termin'
      terminNadpis = `B${r}`
    } else if (t === NADPIS_PLATBY) {
      aktualne = 'platby'
    } else {
      const platba = RE_PLATBA.exec(t)
      if (aktualne === 'poznamky') {
        poznamky.push(t)
      } else if (aktualne === 'termin' && terminText === null) {
        terminText = t
      } else if (aktualne === 'platby' && platba) {
        platby.push({ podiel: cislo(d((platba[1] as string).replace(',', '.')).div(100)), udalost: (platba[2] as string).trim() })
      } else {
        problem('varovanie', 'nezaradenyText', `B${r}`, `Text pod tabuľkou sa nepodarilo zaradiť: „${t}“.`)
      }
    }
  }
  if (terminText !== null) {
    // „Termín bude určený vzájomnou dohodou“ = režim dohoda; iný text (napr. „cca. 5 týždňov“) ostane ako voľný text (E4)
    termin.text = terminText.toLowerCase().includes('dohod') ? '' : terminText
  } else if (terminNadpis !== null) {
    problem('info', 'bezTerminu', terminNadpis, 'Termín je v Exceli bez textu.')
  }
  return { poznamky, termin, platby }
}
