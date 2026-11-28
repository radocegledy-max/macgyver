/**
 * Interný XLSX export (ExcelJS) v štruktúre pôvodných hárkov ROZPOCET_VZOR_opraveny.xlsx, aby ho firma vedela
 * porovnať so starým Excelom a aby ho importér (`importujExcel`) načítal späť na rovnaký rozpočet.
 *
 * - Hárok modulu: rovnaké názvy hárkov a stĺpcov (konfigurácia importéra), sekcie ako podfarbené riadky so súčtami,
 *   dvojriadkové hlavičky (aj bloky – Svietidlá, Vstavaný nábytok …), riadok „CELKOVÁ SUMA bez DPH“, DPH, s DPH,
 *   pod tabuľkou POZNÁMKA, TERMÍN REALIZÁCIE a PLATOBNÉ PODMIENKY.
 * - Ceny a súčty sú vzorce ako v pôvodnom Exceli (predaj = nákup × (1 + prirážka), celkom = cena × množstvo, SUM)
 *   s uloženými hodnotami z enginu; Excel ich pri otvorení prepočíta (`fullCalcOnLoad`).
 * - Hárok Zhrnutie: moduly 1–17, réžia zvlášť, sadzba DPH v jedinej bunke `Zhrnutie!H3`.
 * - Firma zákazky nie je platiteľ DPH (kolo k10): súčtový riadok „CELKOVÁ SUMA“ (v Zhrnutí aj „SUMA SPOLU“) bez riadkov
 *   DPH a s DPH, bez sadzby; v Zhrnutí veta „Dodávateľ nie je platiteľ DPH.“ Importér taký hárok načíta tiež (sadzbu
 *   vezme z Nastavení).
 * - ANALYZA E1: položka „mimo súčtu“ je v hárku (sivá, s poznámkou), ale súčtové vzorce ju vynechajú – presne ako
 *   pôvodný Excel, takže import ju znova označí „mimo súčtu“ a súčty sedia so zlatými hodnotami.
 * - ANALYZA E2: chybný vzorec pôvodného Excelu sa nekopíruje; položka ide s pevnou predajnou cenou (30,80 €), ktorú
 *   import znova načíta ako pevnú, a jej interná poznámka do stĺpca „interná poznámka“.
 *
 * Obsahuje nákupné ceny a prirážky – smú ho dostať iba roly Admin a Rozpočtár (kontroluje trasa API).
 */
import ExcelJS from 'exceljs'
import type { Modul, Polozka, Rozpocet, VysledokModulu, VysledokPolozky, VysledokZakazky } from '@/lib/kalkulacia'
import { fcislo, vypocitajZakazku } from '@/lib/kalkulacia'
import { cislo, d, JEDNA, STO } from '@/lib/kalkulacia/desatinne'
import type { RolaStlpca } from '@/lib/import'
import { vyhodnotKonstVzorec } from '@/lib/import/vzorce'
import { textTerminu } from '@/lib/klient/zostav'
import { cisloStlpca, pismenoStlpca, rozlozenieModulu, sirkaStlpca, textHlavicky, type RozlozenieHarku } from './rozlozenie'

const PENIAZE = '#,##0.00\\ [$€-41B];[RED]\\-#,##0.00\\ [$€-41B]'
const CENA_MJ = '#,##0.00##\\ [$€-41B];[RED]\\-#,##0.00##\\ [$€-41B]'
/**
 * Riadok bez ceny / bez množstva (vec bez vybraného výrobku – kolo k17, vlastná položka bez množstva): vzorec ostáva
 * (import ho číta), nula sa ukáže ako „—“ – tak ako v PDF ponuky, nie „0,00 €“, čo by vyzeralo ako cena (kolo k18 R6)
 */
const BEZ_HODNOTY = ';"—"'
const PENIAZE_BEZ = `${PENIAZE}${BEZ_HODNOTY}`
const CENA_MJ_BEZ = `${CENA_MJ}${BEZ_HODNOTY}`
const MNOZSTVO = '#,##0.00#'
const PERCENTA = '0.0%'
const SADZBA = '0%'

const FARBA_SEKCIE = 'FFEEF0F6'
const FARBA_HLAVICKY = 'FF5E657B'
const FARBA_MIMO = 'FF8A90A3'

export const HAROK_ZHRNUTIA = 'Zhrnutie'
const BUNKA_SADZBY = `${HAROK_ZHRNUTIA}!$H$3`

type Hodnota = ExcelJS.CellValue

const cisloN = (x: string | null | undefined): number | undefined => (x === null || x === undefined ? undefined : Number(x))

function vzorec(text: string, vysledok?: string | null): Hodnota {
  const r = cisloN(vysledok)
  return r === undefined ? { formula: text } : { formula: text, result: r }
}

/** „=3.426+2.934“ ako vzorec, ak dáva presne `hodnota` (zachová výraz z importu), inak číslo. */
function cisloAleboVyraz(hodnota: string | null, vyraz: string | undefined): Hodnota {
  if (hodnota === null) return null
  if (vyraz && vyraz.startsWith('=')) {
    const v = vyhodnotKonstVzorec(vyraz)
    if (v !== null && d(v).eq(d(hodnota))) return { formula: vyraz.slice(1), result: Number(hodnota) }
  }
  return Number(hodnota)
}

/** Výška riadku hárku na jeden riadok textu (pt, písmo 11) a predvolená výška riadku. */
const VYSKA_RIADKU_TEXTU = 15
const VYSKA_RIADKU = 17

/**
 * Koľko riadkov zaberie zalomený text v stĺpci šírky `sirka` (znaky): riadky textu (`\n` – popisy svietidiel) a každý
 * po ~1,1 znaku na jednotku šírky. Hárok má pevnú predvolenú výšku riadkov – riadok s dlhým názvom alebo popisom
 * dostane výšku sám, inak by zalomený text prekryl riadok pod ním (kolo k18 R6).
 */
export function riadkyTextu(text: string, sirka: number): number {
  const naRiadok = Math.max(1, Math.floor(sirka * 1.1))
  return text.split('\n').reduce((s, r) => s + Math.max(1, Math.ceil(r.trimEnd().length / naRiadok)), 0)
}

/** Rozsahy riadkov pre SUM: [7, 8, 9, 12] → „G7:G9,G12“. */
export function rozsahy(stlpec: string, riadky: readonly number[]): string {
  const casti: string[] = []
  const zoradene = [...riadky].sort((a, b) => a - b)
  let i = 0
  while (i < zoradene.length) {
    let j = i
    while (j + 1 < zoradene.length && zoradene[j + 1] === (zoradene[j] as number) + 1) j++
    casti.push(i === j ? `${stlpec}${zoradene[i]}` : `${stlpec}${zoradene[i]}:${stlpec}${zoradene[j]}`)
    i = j + 1
  }
  return casti.join(',')
}

/** Odkaz na bunku iného hárku: 'Vstavaný nábytok'!K57. */
export function odkaz(harok: string, bunka: string): string {
  return `'${harok.replace(/'/g, "''")}'!${bunka}`
}

type BunkySuctu = { harok: string; naklad: string; predaj: string }

type StlpceHarku = {
  lay: RozlozenieHarku
  r: Partial<Record<RolaStlpca, string>>
  /** všetky stĺpce s rolou (vrátane doplnkových) v poradí */
  stlpce: [string, RolaStlpca][]
}

function stlpceHarku(modul: Modul): StlpceHarku {
  const lay = rozlozenieModulu(modul)
  const r = { ...lay.rola }
  let volny = cisloStlpca(lay.volny)
  // doplnkové stĺpce iba ak sú potrebné – export Stavby má presne stĺpce pôvodného hárku
  if (!r.poznamkaInterna && modul.polozky.some((p) => p.internaPoznamka.trim() !== '')) r.poznamkaInterna = pismenoStlpca(volny++)
  if (!r.poznamka && modul.polozky.some((p) => p.poznamka.trim() !== '')) r.poznamka = pismenoStlpca(volny++)
  const stlpce = (Object.entries(r) as [RolaStlpca, string][])
    .map(([rola, stlpec]) => [stlpec, rola] as [string, RolaStlpca])
    .sort((a, b) => cisloStlpca(a[0]) - cisloStlpca(b[0]))
  return { lay, r, stlpce }
}

/** Druh stĺpca „výkres / kód produktu“ (Vstavaný nábytok G) podľa položky. */
function rezimKodu(p: Polozka): 'vykres' | 'kod' {
  return p.vykres.trim() === '' && (p.udaje.kodProduktu ?? '').trim() !== '' ? 'kod' : 'vykres'
}

function hodnotaPopisu(p: Polozka, rola: RolaStlpca): string | null {
  const u = (k: string) => p.udaje[k]?.trim() || null
  switch (rola) {
    case 'cislo':
    case 'miestnost':
    case 'vyrobca':
    case 'rozmer':
    case 'kodProduktu':
    case 'typ':
    case 'orientacia':
    case 'profesia':
    case 'popis':
      return u(rola)
    case 'vykres':
      return p.vykres.trim() || null
    case 'vykresAleboPopis':
      return p.vykres.trim() || u('popis')
    case 'vykresAleboKod':
      return rezimKodu(p) === 'kod' ? u('kodProduktu') : p.vykres.trim() || null
    case 'dodavatel':
      return p.dodavatel.trim() || null
    case 'poznamkaInterna':
      return p.internaPoznamka.trim() || null
    case 'poznamka':
      return p.poznamka.trim() || null
    case 'mj':
    case 'mjAleboMnozstvo':
      return p.mj.trim() || null
    default:
      return null
  }
}

/** k = 1 + prirážka v tvare, ktorý importér prečíta zo vzorca predaja (`=F7*1.2`). */
function nasobok(prirazka: string): string {
  return cislo(JEDNA.plus(d(prirazka)))
}

const NULOVA_SUMA = { presne: '0', zaokruhlene: '0.00' }

function prazdnaSekcia(nazov: string): VysledokModulu['sekcie'][number] {
  return {
    sekciaId: '',
    nazov,
    poradie: 1,
    polozky: [],
    naklad: NULOVA_SUMA,
    predaj: NULOVA_SUMA,
    zisk: NULOVA_SUMA,
    prirazka: null,
    marza: null,
    podiel: null,
    pocetPoloziek: 0,
    bezCeny: 0,
    bezMnozstva: 0,
    mimoSuctu: 0,
  }
}

function harokModulu(wb: ExcelJS.Workbook, modul: Modul, v: VysledokModulu, platitelDph: boolean): BunkySuctu {
  const { lay, r, stlpce } = stlpceHarku(modul)
  const k = lay.konfig
  const ws = wb.addWorksheet(k.harok, {
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    properties: { defaultRowHeight: VYSKA_RIADKU },
  })
  const P = r.predmet as string
  const Q = r.mnozstvo as string
  const NM = r.nakupMj as string
  const NC = r.nakupCelkom as string
  const PM = r.predajMj as string
  const PC = r.predajCelkom as string
  for (const [stlpec, rola] of stlpce) ws.getColumn(stlpec).width = sirkaStlpca(rola)
  ws.getColumn(lay.zisk).width = Math.max(ws.getColumn(lay.zisk).width ?? 0, 12)
  ws.getColumn(lay.prirazka).width = Math.max(ws.getColumn(lay.prirazka).width ?? 0, 10)

  const bunka = (stlpec: string, riadok: number) => ws.getCell(`${stlpec}${riadok}`)
  const nastav = (stlpec: string, riadok: number, hodnota: Hodnota, format?: string) => {
    const c = bunka(stlpec, riadok)
    c.value = hodnota
    if (format) c.numFmt = format
    return c
  }

  // 1. riadok: číslo a názov modulu, štítok stĺpca prirážky
  nastav('A', 1, `${modul.poradie}.`).font = { bold: true, size: 13 }
  nastav(P, 1, modul.nazov).font = { bold: true, size: 13 }
  nastav(lay.prirazka, 1, 'Obch. prirážka').font = { bold: true }

  const podlaId = new Map(modul.polozky.map((p) => [p.id, p]))
  const sekcie = v.sekcie.map((s) => ({ s, ids: [...s.polozky] }))
  // položky bez platnej sekcie (nemali by byť) idú do poslednej sekcie, aby sa nestratili
  const vSekciach = new Set(sekcie.flatMap((x) => x.ids))
  const bezSekcie = v.poradiePoloziek.filter((id) => !vSekciach.has(id))
  if (bezSekcie.length > 0) {
    if (sekcie.length === 0) sekcie.push({ s: prazdnaSekcia(k.nazov), ids: [] })
    sekcie.at(-1)?.ids.push(...bezSekcie)
  }
  const riadkySekcii = !k.sekcieZBlokov && !(sekcie.length === 1 && sekcie[0]?.s.nazov === k.nazov)

  const hlavicka = (riadok: number, nazov: string, kod: 'vykres' | 'kod' | null) => {
    for (const [stlpec, rola] of stlpce) {
      const [t1, t2] = textHlavicky(rola, k)
      const prvy = rola === 'predmet' ? nazov : rola === 'vykresAleboKod' && kod === 'kod' ? 'kód produktu' : t1
      if (prvy) nastav(stlpec, riadok, prvy)
      if (t2) nastav(stlpec, riadok + 1, t2)
      for (const rr of [riadok, riadok + 1]) {
        const c = bunka(stlpec, rr)
        c.font = { size: 9, color: { argb: FARBA_HLAVICKY }, bold: rola === 'predmet' && rr === riadok && nazov !== textHlavicky('predmet', k)[0] }
      }
    }
    bunka(P, riadok).alignment = { wrapText: true }
    for (const stlpec of stlpce.map((x) => x[0])) bunka(stlpec, riadok + 1).border = { bottom: { style: 'thin', color: { argb: 'FFE1E4EE' } } }
  }

  let riadok = 3
  // modul bez sekcií: aspoň hlavička, aby ho import spoznal (inak by ho vypol)
  if (sekcie.length === 0) {
    hlavicka(riadok, textHlavicky('predmet', k)[0], null)
    riadok += 4
  }
  const riadkySekciiVHarku: number[] = []
  const vSucteVsetky: number[] = []

  for (const { s, ids } of sekcie) {
    let riadokSekcie: number | null = null
    if (riadkySekcii) {
      riadokSekcie = riadok++
      riadkySekciiVHarku.push(riadokSekcie)
      const c = nastav(P, riadokSekcie, s.nazov)
      for (const [stlpec] of stlpce) {
        bunka(stlpec, riadokSekcie).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: FARBA_SEKCIE } }
        bunka(stlpec, riadokSekcie).font = { bold: true }
      }
      c.font = { bold: true, size: 12 }
    }
    const vSucte: number[] = []
    let klucHlavicky: string | null = null
    const zacniBlok = (p: Polozka | null) => {
      const blok = k.sekcieZBlokov ? s.nazov : (p?.udaje.blok ?? textHlavicky('predmet', k)[0])
      const kod = r.vykresAleboKod && p ? rezimKodu(p) : null
      const kluc = `${blok}|${kod}`
      if (kluc === klucHlavicky) return
      if (klucHlavicky !== null) riadok++ // prázdny riadok pred ďalším blokom
      klucHlavicky = kluc
      hlavicka(riadok, blok, kod)
      riadok += 3 // dva riadky hlavičky a prázdny riadok
    }
    if (ids.length === 0) zacniBlok(null)
    for (const id of ids) {
      const p = podlaId.get(id) as Polozka
      const vp = v.polozky[id] as VysledokPolozky
      zacniBlok(p)
      const rr = riadok++
      // zarovnanie riadku najprv – nastavenie riadku prepíše zarovnanie už zapísaných buniek (zalomenie dlhých názvov
      // a popisov by sa stratilo – kolo k18 R6)
      ws.getRow(rr).alignment = { vertical: 'top' }
      // bez ceny: ceny za MJ aj sumy riadku „—“; bez množstva (alebo ceny): sumy riadku „—“
      const cenaMj = vp.bezCeny ? CENA_MJ_BEZ : CENA_MJ
      const suma = vp.predaj === null ? PENIAZE_BEZ : PENIAZE
      let riadkov = riadkyTextu(p.predmet, ws.getColumn(P).width ?? sirkaStlpca('predmet'))
      for (const [stlpec, rola] of stlpce) {
        const t = hodnotaPopisu(p, rola)
        if (t !== null) {
          const c = nastav(stlpec, rr, t)
          if (rola === 'popis' || rola === 'poznamkaInterna' || rola === 'poznamka') {
            c.alignment = { wrapText: true, vertical: 'top' }
            riadkov = Math.max(riadkov, riadkyTextu(t, ws.getColumn(stlpec).width ?? sirkaStlpca(rola)))
          }
        }
      }
      nastav(P, rr, p.predmet).alignment = { wrapText: true, vertical: 'top' }
      if (riadkov > 1) ws.getRow(rr).height = Math.max(VYSKA_RIADKU, riadkov * VYSKA_RIADKU_TEXTU)
      nastav(Q, rr, cisloAleboVyraz(vp.mnozstvo, p.udaje.mnozstvoVyraz), MNOZSTVO)
      // nákup a predaj za MJ podľa režimu ceny (importér z nich režim spozná – docs/analyza/excel.md kap. 6)
      if (p.rezim === 'list') {
        nastav(PM, rr, cisloN(p.cennikovaCena) ?? null, cenaMj)
        nastav(NM, rr, vzorec(`${PM}${rr}-(${PM}${rr}*${cislo(d(p.rabat ?? '0'))})`, vp.nakupMj), cenaMj)
      } else {
        nastav(NM, rr, cisloAleboVyraz(p.nakupMj, p.udaje.nakupVyraz), cenaMj)
        if (p.rezim === 'fixed') {
          nastav(PM, rr, cisloAleboVyraz(p.pevnaCena, p.udaje.predajVyraz), cenaMj)
        } else {
          const prirazka = p.rezim === 'own' ? (p.vlastnaPrirazka ?? '0') : modul.prirazka
          const kk = nasobok(prirazka)
          nastav(PM, rr, vzorec(kk === '1' ? `${NM}${rr}` : `${NM}${rr}*${kk}`, vp.predajMj), cenaMj)
        }
      }
      nastav(NC, rr, vzorec(`${NM}${rr}*${Q}${rr}`, vp.nakup), suma)
      nastav(PC, rr, vzorec(`${PM}${rr}*${Q}${rr}`, vp.predaj), suma)
      if (r.ziskRiadku) nastav(r.ziskRiadku, rr, vzorec(`${PC}${rr}-${NC}${rr}`, vp.zisk), suma)
      if (r.prirazkaRiadku && r.ziskRiadku) {
        nastav(r.prirazkaRiadku, rr, vzorec(`IF(${NC}${rr}=0,"",${r.ziskRiadku}${rr}/${NC}${rr})`, vp.prirazka), PERCENTA)
      }
      if (vp.mimoSuctu) {
        for (const [stlpec] of stlpce) bunka(stlpec, rr).font = { italic: true, color: { argb: FARBA_MIMO } }
        bunka(P, rr).note = 'Mimo súčtu: položka sa nezapočítava do súčtov hárku ani zákazky (rozhodnutie E1).'
      } else {
        vSucte.push(rr)
      }
    }
    riadok++ // prázdny riadok za sekciou
    vSucteVsetky.push(...vSucte)
    if (riadokSekcie !== null) {
      for (const [stlpec, suma] of [
        [NC, s.naklad.presne],
        [PC, s.predaj.presne],
      ] as const) {
        nastav(stlpec, riadokSekcie, vSucte.length > 0 ? vzorec(`SUM(${rozsahy(stlpec, vSucte)})`, suma) : 0, PENIAZE)
      }
      nastav(lay.zisk, riadokSekcie, vzorec(`${PC}${riadokSekcie}-${NC}${riadokSekcie}`, s.zisk.presne), PENIAZE)
      nastav(lay.prirazka, riadokSekcie, vzorec(`IF(${NC}${riadokSekcie}=0,"",${lay.zisk}${riadokSekcie}/${NC}${riadokSekcie})`, s.prirazka), PERCENTA)
    }
  }

  // súčty
  const sucet = riadok
  const tucne = (c: ExcelJS.Cell) => {
    c.font = { bold: true }
    return c
  }
  tucne(nastav(P, sucet, platitelDph ? 'CELKOVÁ SUMA bez DPH' : 'CELKOVÁ SUMA'))
  for (const [stlpec, suma] of [
    [NC, v.naklad.presne],
    [PC, v.predaj.presne],
  ] as const) {
    const text = riadkySekcii
      ? riadkySekciiVHarku.map((x) => `${stlpec}${x}`).join('+')
      : vSucteVsetky.length > 0
        ? `SUM(${rozsahy(stlpec, vSucteVsetky)})`
        : null
    tucne(nastav(stlpec, sucet, text ? vzorec(text, suma) : 0, PENIAZE))
  }
  tucne(nastav(lay.zisk, sucet, vzorec(`${PC}${sucet}-${NC}${sucet}`, v.zisk.presne), PENIAZE))
  tucne(nastav(lay.prirazka, sucet, vzorec(`IF(${NC}${sucet}=0,"",${lay.zisk}${sucet}/${NC}${sucet})`, v.prirazka), PERCENTA))
  const sadzba = d(v.dph.sadzba)
  // neplatiteľ DPH: jediný súčet „CELKOVÁ SUMA“ (texty pod tabuľkou ostávajú na rovnakom mieste)
  if (platitelDph) {
    for (const [stlpecSumy, stlpecPopisu, suma] of [
      [NC, NM, v.naklad.presne],
      [PC, PM, v.predaj.presne],
    ] as const) {
      tucne(nastav(stlpecPopisu, sucet + 1, ' DPH'))
      tucne(nastav(stlpecSumy, sucet + 1, vzorec(`${stlpecSumy}${sucet}*${BUNKA_SADZBY}`, cislo(d(suma).times(sadzba))), PENIAZE))
      tucne(nastav(stlpecSumy, sucet + 2, vzorec(`SUM(${stlpecSumy}${sucet}:${stlpecSumy}${sucet + 1})`, cislo(d(suma).times(sadzba.plus(1)))), PENIAZE))
    }
    tucne(nastav(P, sucet + 2, 'CELKOVÁ SUMA s DPH'))
  }
  for (const x of platitelDph ? [sucet, sucet + 2] : [sucet]) ws.getRow(x).height = 24

  // texty pod tabuľkou (importér: nadpis + riadky; medzera najviac jeden prázdny riadok)
  let t = sucet + 4
  const nadpis = (text: string) => (tucne(nastav('B', t++, text)), undefined)
  nadpis('POZNÁMKA:')
  for (const p of modul.poznamky.filter((x) => x.trim() !== '')) nastav('B', t++, p.trim())
  t++
  nadpis('TERMÍN REALIZÁCIE:')
  nastav('B', t++, textTerminu(modul.termin))
  t++
  nadpis('PLATOBNÉ PODMIENKY:')
  for (const pl of modul.platby) nastav('B', t++, `${fcislo(d(pl.podiel).times(STO), 0, 10)} % ${pl.udalost}`)

  return { harok: k.harok, naklad: `${NC}${sucet}`, predaj: `${PC}${sucet}` }
}

function harokZhrnutia(
  wb: ExcelJS.Workbook,
  vysledok: VysledokZakazky,
  moduly: { modul: Modul; bunky: BunkySuctu }[],
) {
  const ws = wb.addWorksheet(HAROK_ZHRNUTIA, { pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0 } })
  ws.getColumn('A').width = 8
  ws.getColumn('B').width = 60
  for (const c of ['C', 'D', 'E']) ws.getColumn(c).width = 18
  ws.getColumn('G').width = 12
  ws.getColumn('H').width = 10
  const nastav = (adresa: string, hodnota: Hodnota, format?: string) => {
    const c = ws.getCell(adresa)
    c.value = hodnota
    if (format) c.numFmt = format
    return c
  }
  const tucne = (c: ExcelJS.Cell) => {
    c.font = { bold: true }
    return c
  }
  const sadzba = d(vysledok.sadzbaDph)
  tucne(nastav('B1', 'Zhrnutie')).font = { bold: true, size: 13 }
  const hlavicka = (r: number) => {
    for (const [s, text] of [
      ['A', 'č.'],
      ['B', 'Popis častí'],
      ['C', 'Suma'],
      ['D', 'Cena'],
      ['E', 'Zisk'],
    ] as const) {
      const c = nastav(`${s}${r}`, text)
      c.font = { size: 9, color: { argb: FARBA_HLAVICKY } }
      c.border = { bottom: { style: 'thin', color: { argb: 'FFE1E4EE' } } }
    }
  }
  hlavicka(3)
  const platitel = vysledok.platitelDph
  if (platitel) {
    tucne(nastav('G3', 'Sadzba DPH'))
    const h3 = nastav('H3', Number(vysledok.sadzbaDph), SADZBA)
    h3.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF1CF' } }
    h3.note = 'Jediná sadzba DPH zošita – na ňu odkazujú riadky DPH všetkých hárkov.'
  } else {
    nastav('G3', 'Dodávateľ nie je platiteľ DPH.').font = { italic: true }
  }
  if (vysledok.prenesenieDanovejPovinnosti) {
    nastav('G4', 'Prenesenie daňovej povinnosti (§ 69 ods. 12 písm. j) zákona č. 222/2004 Z. z.) – DPH 0 %').font = { italic: true }
  }

  const riadokModulu = (r: number, m: Modul, b: BunkySuctu) => {
    nastav(`A${r}`, m.poradie)
    const v = vysledok.moduly[m.kod] as VysledokModulu
    if (!m.zapnuty) {
      nastav(`B${r}`, `${m.nazov} – vypnutý, nezapočítava sa`).font = { italic: true, color: { argb: FARBA_MIMO } }
      for (const s of ['C', 'D', 'E']) nastav(`${s}${r}`, 0, PENIAZE)
      return
    }
    nastav(`B${r}`, m.nazov)
    nastav(`C${r}`, vzorec(odkaz(b.harok, b.predaj), v.predaj.presne), PENIAZE)
    nastav(`D${r}`, vzorec(odkaz(b.harok, b.naklad), v.naklad.presne), PENIAZE)
    nastav(`E${r}`, vzorec(`C${r}-D${r}`, v.zisk.presne), PENIAZE)
  }
  const bezRezie = moduly.filter((x) => x.modul.skupina !== 'rezia')
  const rezia = moduly.filter((x) => x.modul.skupina === 'rezia')

  // moduly 1–17 od riadka 6, súčet bez réžie, DPH, s DPH
  let r = 6
  for (const x of bezRezie) riadokModulu(r++, x.modul, x.bunky)
  const prvy = 6
  const posledny = r - 1
  const sucetBezRezie = r
  const sumaBR = (s: string) => (bezRezie.length > 0 ? `SUM(${s}${prvy}:${s}${posledny})` : '0')
  tucne(nastav(`B${sucetBezRezie}`, platitel ? 'SUMA SPOLU bez DPH' : 'SUMA SPOLU'))
  tucne(nastav(`C${sucetBezRezie}`, vzorec(sumaBR('C'), vysledok.bezRezie.predaj.presne), PENIAZE))
  tucne(nastav(`D${sucetBezRezie}`, vzorec(sumaBR('D'), vysledok.bezRezie.naklad.presne), PENIAZE))
  tucne(nastav(`E${sucetBezRezie}`, vzorec(sumaBR('E'), vysledok.bezRezie.zisk.presne), PENIAZE))
  if (platitel) {
    nastav(`B${sucetBezRezie + 1}`, 'DPH')
    nastav(`C${sucetBezRezie + 1}`, vzorec(`C${sucetBezRezie}*${BUNKA_SADZBY}`, cislo(d(vysledok.bezRezie.predaj.presne).times(sadzba))), PENIAZE)
    nastav(`B${sucetBezRezie + 2}`, 'SUMA SPOLU s DPH')
    nastav(
      `C${sucetBezRezie + 2}`,
      vzorec(`SUM(C${sucetBezRezie}:C${sucetBezRezie + 1})`, cislo(d(vysledok.bezRezie.predaj.presne).times(sadzba.plus(1)))),
      PENIAZE,
    )
  }

  // réžia zvlášť
  r = sucetBezRezie + 4
  hlavicka(r++)
  const prvaRezia = r
  for (const x of rezia) riadokModulu(r++, x.modul, x.bunky)
  const sumaRezie = (s: string) => (rezia.length > 0 ? `+SUM(${s}${prvaRezia}:${s}${r - 1})` : '')
  const celok = r + 1
  tucne(nastav(`B${celok}`, platitel ? 'CELKOVÁ SUMA bez DPH' : 'CELKOVÁ SUMA'))
  tucne(nastav(`C${celok}`, vzorec(`C${sucetBezRezie}${sumaRezie('C')}`, vysledok.predaj.presne), PENIAZE))
  tucne(nastav(`D${celok}`, vzorec(`D${sucetBezRezie}${sumaRezie('D')}`, vysledok.naklad.presne), PENIAZE))
  tucne(nastav(`E${celok}`, vzorec(`C${celok}-D${celok}`, vysledok.zisk.presne), PENIAZE))
  if (platitel) {
    nastav(`B${celok + 1}`, 'DPH')
    nastav(`C${celok + 1}`, vzorec(`C${celok}*${BUNKA_SADZBY}`, cislo(d(vysledok.dph.sDphPresne).minus(d(vysledok.predaj.presne)))), PENIAZE)
    tucne(nastav(`B${celok + 2}`, 'CELKOVÁ SUMA s DPH'))
    tucne(nastav(`C${celok + 2}`, vzorec(`SUM(C${celok}:C${celok + 1})`, vysledok.dph.sDphPresne), PENIAZE))
  }
  nastav('E1', vzorec(`IF(D${celok}=0,"",E${celok}/D${celok})`, vysledok.prirazka), PERCENTA)
  nastav('D1', 'Prirážka').font = { size: 9, color: { argb: FARBA_HLAVICKY } }
}

export type MoznostiXlsx = {
  /** výsledok enginu pre `rozpocet` (ak chýba, vypočíta sa) */
  vysledok?: VysledokZakazky
  /** iba tieto moduly (kódy); predvolene všetky */
  moduly?: readonly string[]
  /** autor v metadátach zošita */
  autor?: string
}

/** Interný zošit XLSX (Buffer). */
export async function vytvorXlsx(rozpocet: Rozpocet, moznosti: MoznostiXlsx = {}): Promise<Buffer> {
  const vysledok = moznosti.vysledok ?? vypocitajZakazku(rozpocet)
  const wb = new ExcelJS.Workbook()
  wb.creator = moznosti.autor ?? 'MacGuyver'
  wb.created = new Date()
  wb.calcProperties.fullCalcOnLoad = true
  const moduly = [...rozpocet.moduly]
    .sort((a, b) => a.poradie - b.poradie)
    .filter((m) => !moznosti.moduly || moznosti.moduly.includes(m.kod))
  const hotove = moduly.map((m) => ({ modul: m, bunky: harokModulu(wb, m, vysledok.moduly[m.kod] as VysledokModulu, vysledok.platitelDph) }))
  harokZhrnutia(wb, vysledok, hotove)
  const data = await wb.xlsx.writeBuffer()
  return Buffer.from(data as ArrayBuffer)
}
