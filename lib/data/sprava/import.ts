/**
 * Import a export cenníka (XLSX a CSV). Formát stĺpcov je v docs/KONCEPT-2.md, kapitola „Formát importu cenníka“:
 *
 * - prvý riadok s bunkou „Názov“ je hlavička; stĺpce sa spoznajú podľa názvu bez ohľadu na diakritiku, veľkosť písmen
 *   a poradie (Kód, Názov, Konfigurátor, Sekcia, MJ, Nákup / MJ, Cenníková cena, Rabat %, Platí od, Dodávateľ,
 *   Výrobca, Materiál / popis, Typ, Orientácia, Rozmer, Kód produktu, Profesia, Popis, Predvolené množstvo,
 *   Väzba na výmeru, Interná poznámka, Aktívna); neznáme stĺpce sa ignorujú (náhľad ich vypíše);
 * - dodávateľ podľa názvu (bez ohľadu na veľkosť písmen a medzery); neznámy = **nový dodávateľ** – náhľad ho vypíše
 *   (názov, počet riadkov) a použitie importu ho založí v tej istej transakcii;
 * - párovanie s cenníkom: **kód**, inak **názov + konfigurátor** (bez ohľadu na veľkosť písmen; pri viacerých zhodách aj
 *   MJ); nepárovaný riadok = nová položka;
 * - stĺpec, ktorý v súbore je, je záväzný (prázdna bunka textu = prázdna hodnota); výnimky: prázdny kód, konfigurátor
 *   a ceny = bez zmeny; stĺpec, ktorý v súbore nie je, sa nemení;
 * - zmenená cena (nákup, cenníková cena, rabat) = nový záznam histórie cien so zdrojom `import` a platnosťou zo stĺpca
 *   „Platí od“ (prázdne = dnes); história sa neprepisuje. Porovnáva sa s cenou platnou dnes (kolo k23 b-A1): „Platí od“
 *   zhodné s doterajšou platnou cenou (neupravené z exportu, k21 B9) alebo staršie (starý export – „v súbore je staršia
 *   cena – nahradí dnešnú“) pri zmenenej cene = dnes; iný dátum zo súboru platí ako doteraz;
 * - stĺpec „Predaj / MJ“ (a ostatné stĺpce iba z exportu) sa neimportuje – predaj sa počíta z nákupu a prirážky; náhľad
 *   pri zmenenej cene ukáže predaj pred a po (`predaj`) a riadky, v ktorých súbor uvádza iný predaj (`predajZoSuboru`)
 *   (kolo k23 b-B1);
 * - ukážkové riadky vzoru importu (kód „UKAZKA-…“) sa vynechajú (`ukazky`, kolo k23 b-C6);
 * - **premenovanie** (kolo k21 B9): riadok bez zhody (nová položka bez kódu) a existujúca aktívna položka toho istého
 *   konfigurátora, sekcie a MJ, ktorá v súbore chýba, tvoria pár – iba jednoznačný (jediná chýbajúca položka pre riadok
 *   aj jediný riadok pre ňu) a iba v súbore so stĺpcami Sekcia a MJ (tvar exportu). Náhľad ho ponúkne
 *   (`premenovania`), bez voľby ostáva nová položka; pri použití s voľbou (`premenovat` = čísla riadkov) sa existujúca
 *   položka premenuje a zmeny riadku (cena …) sa zapíšu k nej – dlaždice, ktoré ju používajú, ju používajú ďalej;
 * - riadok s cenníkovou cenou bez rabatu (stĺpec chýba alebo je prázdny) dostane **predvolený rabat dodávateľa**
 *   (dodávateľ zo stĺpca, inak dodávateľ položky), ak ho dodávateľ má – náhľad to pri riadku vypíše;
 * - **ceny s DPH** (kolo k25 R1): pri voľbe „Ceny v súbore sú s DPH“ (`moznosti.sDph`) alebo „áno“ v stĺpci „S DPH“
 *   (má prednosť, prázdna bunka = podľa voľby) sa nákup aj cenníková cena riadku prepočítajú sadzbou DPH z Nastavení
 *   na cenu bez DPH (`cenaBezDph`) – cenník je bez DPH; export z aplikácie (stĺpce iba z exportu) bez stĺpca „S DPH“
 *   je bez DPH. Náhľad ukáže obe ceny pri prvých riadkoch (`dph`).
 *
 * Náhľad (nové / zmenené s rozdielom / bez zmeny / chybné s dôvodom) nič neukladá; použitie prepočíta plán, porovná
 * odtlačok s náhľadom a zapíše všetko v jednej transakcii volajúceho. Bez kontroly oprávnení.
 */
import { createHash } from 'node:crypto'
import ExcelJS from 'exceljs'
import { eq } from 'drizzle-orm'
import { aktualnaCena, dnesnyDatum, predajCennika, rovnakaCena, rovnakaMj, type ZakladCeny } from '@/lib/cennik'
import { POLIA_UDAJOV_CENNIKA } from '@/lib/cennik/polozka'
import { klucSekcie } from '@/lib/cennik/sekcie'
import type { DbAleboTransakcia } from '@/lib/db/klient'
import { dodavatel, katalogCena, katalogPolozka, mernaJednotka, nastavenia, sablonaSekcie } from '@/lib/db/schema'
import type { Cislo } from '@/lib/kalkulacia'
import { fcislo, fd, fpr, norm, pct, plural } from '@/lib/kalkulacia/format'
import { cislo, d } from '@/lib/kalkulacia/desatinne'
import { cenaBezDphN } from '@/lib/kalkulacia/dph-cennika'
import { predajPriVlastnejPrirazke } from '@/lib/kalkulacia/konfigurator/ceny'
import { cisloNaDveMiesta, MODULY } from '@/lib/moduly'
import type {
  DphImportu,
  NahladImportuCennika,
  PolozkaCennika,
  PredajZoSuboruImportu,
  RiadokImportuNovy,
  RiadokImportuPremenovany,
  RiadokImportuZmeneny,
  SuborNaStiahnutie,
  VysledokImportuCennika,
  ZmenaPolaImportu,
} from '@/lib/sprava/typy'
import { cisloZTextu, datumZTextu, podielZPercent, type FilterCennika, type ZmenyPolozkyCennika } from '@/lib/sprava/vstupy'
import { ChybaDat } from '../jadro/zakazky'
import { archivujPolozkyCennikaDb, modulySCennikomAkoNakupDb, modulySPredajomZCennikaDb, upravPolozkuCennikaDb, vlozCenuDb, zalozPolozkuCennikaDb, zoznamCennikaDb, type KontextZapisu, type ZadanaSDph, type ZaznamCeny } from './cennik'
import { zalozDodavatelaDb } from './dodavatelia'
import { kanon, prirazkyModulov } from './spolocne'
import { casDavkyDb, rozpracovaneZakazkyDb } from './vratenie'

/** Najviac riadkov súboru (ochrana servera). */
export const MAX_RIADKOV_IMPORTU = 10_000

// ---------------------------------------------------------------------------------------------------------------
// Stĺpce
// ---------------------------------------------------------------------------------------------------------------

type PoleUdaja = (typeof POLIA_UDAJOV_CENNIKA)[number]

export type KlucStlpca =
  | 'kod'
  | 'nazov'
  | 'konfigurator'
  | 'sekcia'
  | 'mj'
  | 'nakupMj'
  | 'cennikovaCena'
  | 'rabat'
  | 'platnostOd'
  | 'dodavatel'
  | PoleUdaja
  | 'popisAi'
  | 'predvoleneMnozstvo'
  | 'predvolenaVazba'
  | 'poznamka'
  | 'aktivna'

/** Stĺpce súboru v poradí exportu: kľúč, hlavička a ďalšie názvy, ktoré import spozná. */
export const STLPCE_CENNIKA: readonly { kluc: KlucStlpca; hlavicka: string; aliasy?: string[] }[] = [
  { kluc: 'kod', hlavicka: 'Kód', aliasy: ['Kód tovaru', 'Kód položky'] },
  { kluc: 'nazov', hlavicka: 'Názov', aliasy: ['Predmet', 'Názov položky', 'Názov tovaru', 'Názov produktu'] },
  { kluc: 'konfigurator', hlavicka: 'Konfigurátor', aliasy: ['Modul'] },
  { kluc: 'sekcia', hlavicka: 'Sekcia' },
  { kluc: 'mj', hlavicka: 'MJ', aliasy: ['Merná jednotka', 'Jednotka'] },
  { kluc: 'nakupMj', hlavicka: 'Nákup / MJ', aliasy: ['Nákup', 'Nákupná cena'] },
  { kluc: 'cennikovaCena', hlavicka: 'Cenníková cena', aliasy: ['Cenník'] },
  { kluc: 'rabat', hlavicka: 'Rabat %', aliasy: ['Rabat', 'Zľava', 'Zľava %'] },
  { kluc: 'platnostOd', hlavicka: 'Platí od', aliasy: ['Platnosť od', 'Platnosť'] },
  { kluc: 'dodavatel', hlavicka: 'Dodávateľ' },
  { kluc: 'vyrobca', hlavicka: 'Výrobca' },
  { kluc: 'popis', hlavicka: 'Materiál / popis', aliasy: ['Materiál'] },
  { kluc: 'typ', hlavicka: 'Typ' },
  { kluc: 'orientacia', hlavicka: 'Orientácia' },
  { kluc: 'rozmer', hlavicka: 'Rozmer', aliasy: ['Rozmer (mm)'] },
  { kluc: 'kodProduktu', hlavicka: 'Kód produktu' },
  { kluc: 'profesia', hlavicka: 'Profesia' },
  { kluc: 'popisAi', hlavicka: 'Popis' },
  { kluc: 'predvoleneMnozstvo', hlavicka: 'Predvolené množstvo' },
  { kluc: 'predvolenaVazba', hlavicka: 'Väzba na výmeru', aliasy: ['Väzba'] },
  { kluc: 'poznamka', hlavicka: 'Interná poznámka', aliasy: ['Poznámka'] },
  { kluc: 'aktivna', hlavicka: 'Aktívna' },
]

/** Stĺpce, ktoré dáva iba export (import ich nezapíše; „Predaj / MJ“ náhľad porovná s výsledným predajom – k23 b-B1). */
const STLPCE_IBA_EXPORT = ['Predaj / MJ', 'Prirážka modulu %', 'Použitá v zákazkách']

/** Kód ukážkových riadkov vzoru importu – import ich vynechá (kolo k23 b-C6). */
export const KOD_UKAZKY = 'UKAZKA-'
const jeUkazka = (kod: string | null) => kod !== null && kod.toUpperCase().startsWith(KOD_UKAZKY)

const klucHlavicky = (text: string) => norm(text).replace(/[^a-z0-9]+/g, ' ').trim()

/** Stĺpce, ktoré import spozná: stĺpce exportu a stĺpec „S DPH“ (iba import – cenník aj export sú bez DPH). */
type KlucImportu = KlucStlpca | 'sDph'

/**
 * Stĺpec „S DPH“ (áno / nie) – ceny v riadku sú s DPH a uložia sa bez DPH (kolo k25 R1). Má prednosť pred voľbou
 * „Ceny v súbore sú s DPH“; prázdna bunka = podľa voľby. Export ho nemá (ceny cenníka sú bez DPH).
 */
export const STLPEC_S_DPH = { kluc: 'sDph', hlavicka: 'S DPH', aliasy: ['Cena je s DPH', 'Ceny sú s DPH'] } as const

const HLAVICKY = new Map<string, KlucImportu>(
  [...STLPCE_CENNIKA, STLPEC_S_DPH].flatMap((s) => [s.hlavicka, ...(s.aliasy ?? [])].map((h) => [klucHlavicky(h), s.kluc] as const)),
)
const IBA_EXPORT = new Set(STLPCE_IBA_EXPORT.map(klucHlavicky))

const MODUL_PODLA_TEXTU = new Map<string, string>(MODULY.flatMap((m) => [[klucHlavicky(m.kod), m.kod] as const, [klucHlavicky(m.nazov), m.kod] as const]))

/**
 * Konfigurátor zo súboru (bez diakritiky a veľkosti písmen): kód alebo názov modulu, číslo („09“ aj „9“) a tvar ako vo
 * filtri cenníka „09 Batérie / sanita / obklad / dlažba / radiátory“ – za číslom môže byť názov celý alebo jeho
 * začiatok (aj s „…“); iný názov, ako má číslo, = neznámy (kolo k24 b-B4).
 */
export function modulZTextu(text: string): string | null {
  const presne = MODUL_PODLA_TEXTU.get(klucHlavicky(text))
  if (presne) return presne
  const m = /^\s*0*(\d{1,2})\.?(?:\s+(.*))?$/su.exec(text)
  const modul = m ? MODULY.find((x) => x.cislo === Number(m[1])) : undefined
  if (!modul) return null
  const zvysok = klucHlavicky((m?.[2] ?? '').replace(/(…|\.{3})\s*$/u, ''))
  return zvysok === '' || klucHlavicky(modul.nazov).startsWith(zvysok) ? modul.kod : null
}

/** „Konfigurátor „xx“ nepoznám – napíšte číslo 01 – 18 alebo názov, napríklad „09“.“ (rozsah čísel z MODULY). */
export function chybaKonfiguratora(text: string): string {
  const cisla = MODULY.map((m) => m.cislo)
  return `Konfigurátor „${text}“ nepoznám – napíšte číslo ${cisloNaDveMiesta(Math.min(...cisla))} – ${cisloNaDveMiesta(Math.max(...cisla))} alebo názov, napríklad „09“.`
}

// ---------------------------------------------------------------------------------------------------------------
// Čítanie súborov
// ---------------------------------------------------------------------------------------------------------------

export type RiadokSuboru = { riadok: number; bunky: string[] }
export type TabulkaSuboru = { hlavicka: string[]; riadokHlavicky: number; riadky: RiadokSuboru[] }

/** Text bunky ExcelJS (číslo bez exponentu, dátum `YYYY-MM-DD`, vzorec = výsledok, formátovaný text spojený). */
function textBunky(v: ExcelJS.CellValue): string {
  if (v === null || v === undefined) return ''
  if (typeof v === 'number') return Number.isFinite(v) ? cislo(d(String(v))) : ''
  if (typeof v === 'string') return v
  if (typeof v === 'boolean') return v ? 'áno' : 'nie'
  if (v instanceof Date) return v.toISOString().slice(0, 10)
  if (typeof v === 'object') {
    if ('richText' in v) return v.richText.map((r) => r.text).join('')
    if ('result' in v) return textBunky((v as { result?: ExcelJS.CellValue }).result ?? null)
    if ('text' in v) return String((v as { text: unknown }).text)
    if ('error' in v) return ''
  }
  return String(v)
}

/** Najviac stĺpcov vymenovaných v hláške o chýbajúcej hlavičke (ďalšie počtom). */
const MAX_STLPCOV_V_HLASKE = 8

/**
 * Hláška o chýbajúcej hlavičke (kolo k24 b-C6): stĺpce, ktoré súbor má v prvom riadku s textom – admin vidí, ktorý
 * premenovať („Názov tovaru“ už spozná sám). Súbor bez textu = veta bez zoznamu.
 */
export function chybaHlavicky(riadky: readonly RiadokSuboru[]): string {
  const prvy = riadky.find((r) => r.bunky.some((b) => b.trim() !== ''))
  const stlpce = (prvy?.bunky ?? []).map((b) => b.trim()).filter((b) => b !== '')
  if (stlpce.length === 0) return 'V súbore chýba hlavička so stĺpcom „Názov“ (formát je v nápovede importu).'
  const ukazane = stlpce.slice(0, MAX_STLPCOV_V_HLASKE).map((b) => `„${b.length > 40 ? `${b.slice(0, 39)}…` : b}“`)
  const dalsie = stlpce.length - ukazane.length
  const zoznam = `${ukazane.join(', ')}${dalsie > 0 ? ` a ${plural(dalsie, 'ďalší', 'ďalšie', 'ďalších')}` : ''}`
  return `V súbore chýba stĺpec „Názov“. Prvý riadok má stĺpce ${zoznam} – stĺpec s názvom položky premenujte na „Názov“ (formát je v nápovede importu).`
}

/** Prvý riadok, ktorý má bunku „Názov“ (alebo alias), je hlavička; dáta pod ním. */
function tabulka(riadky: RiadokSuboru[]): TabulkaSuboru {
  const i = riadky.findIndex((r) => r.bunky.some((b) => HLAVICKY.get(klucHlavicky(b)) === 'nazov'))
  if (i < 0) throw new ChybaDat('neplatne', chybaHlavicky(riadky))
  const hlavicka = riadky[i]!.bunky.map((b) => b.trim())
  const data = riadky.slice(i + 1).filter((r) => r.bunky.some((b) => b.trim() !== ''))
  if (data.length > MAX_RIADKOV_IMPORTU) throw new ChybaDat('neplatne', `Súbor má viac ako ${MAX_RIADKOV_IMPORTU} riadkov – rozdeľte ho.`)
  return { hlavicka, riadokHlavicky: riadky[i]!.riadok, riadky: data }
}

export async function citajXlsx(data: Uint8Array): Promise<TabulkaSuboru> {
  const zosit = new ExcelJS.Workbook()
  try {
    await zosit.xlsx.load(data as unknown as ArrayBuffer)
  } catch {
    throw new ChybaDat('neplatne', 'Súbor sa nepodarilo prečítať ako zošit Excelu (.xlsx).')
  }
  const harok = zosit.worksheets.find((h) => h.actualRowCount > 0)
  if (!harok) throw new ChybaDat('neplatne', 'Zošit je prázdny.')
  const riadky: RiadokSuboru[] = []
  harok.eachRow({ includeEmpty: false }, (row, cislo) => {
    const bunky: string[] = []
    row.eachCell({ includeEmpty: true }, (cell, stlpec) => {
      bunky[stlpec - 1] = textBunky(cell.value)
    })
    riadky.push({ riadok: cislo, bunky: Array.from(bunky, (b) => b ?? '') })
  })
  return tabulka(riadky)
}

/** Dekódovanie CSV: UTF-8 (aj s BOM), inak Windows-1250 (export z Excelu v slovenských Windows). */
export function dekodujCsv(data: Uint8Array): string {
  const bez = data[0] === 0xef && data[1] === 0xbb && data[2] === 0xbf ? data.subarray(3) : data
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bez)
  } catch {
    return new TextDecoder('windows-1250').decode(bez)
  }
}

/** CSV podľa RFC 4180 (úvodzovky, zdvojené úvodzovky, nové riadky v bunke); oddeľovač `;`, `,` alebo tabulátor. */
export function parsujCsv(text: string): string[][] {
  const prvy = text.split(/\r?\n/, 1)[0] ?? ''
  const pocet = (z: string) => prvy.split(z).length - 1
  const oddelovac = [';', '\t', ','].reduce((naj, z) => (pocet(z) > pocet(naj) ? z : naj), ';')
  const riadky: string[][] = []
  let riadok: string[] = []
  let bunka = ''
  let vUvodzovkach = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i] as string
    if (vUvodzovkach) {
      if (c === '"' && text[i + 1] === '"') {
        bunka += '"'
        i++
      } else if (c === '"') vUvodzovkach = false
      else bunka += c
    } else if (c === '"' && bunka === '') vUvodzovkach = true
    else if (c === oddelovac) {
      riadok.push(bunka)
      bunka = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      riadok.push(bunka)
      riadky.push(riadok)
      riadok = []
      bunka = ''
    } else bunka += c
  }
  if (bunka !== '' || riadok.length > 0) {
    riadok.push(bunka)
    riadky.push(riadok)
  }
  return riadky
}

export function citajCsv(data: Uint8Array): TabulkaSuboru {
  return tabulka(parsujCsv(dekodujCsv(data)).map((bunky, i) => ({ riadok: i + 1, bunky })))
}

/** Súbor podľa prípony (.xlsx / .csv). */
export async function citajSuborCennika(data: Uint8Array, nazov: string): Promise<TabulkaSuboru> {
  if (/\.xlsx$/i.test(nazov)) return citajXlsx(data)
  if (/\.csv$/i.test(nazov)) return citajCsv(data)
  throw new ChybaDat('neplatne', 'Súbor musí byť Excel (.xlsx) alebo CSV (.csv).')
}

// ---------------------------------------------------------------------------------------------------------------
// Plán importu
// ---------------------------------------------------------------------------------------------------------------

type ExistujucaPolozka = {
  id: string
  kod: string | null
  nazov: string
  mj: string
  modulKod: string | null
  sekcia: string
  popis: string
  udaje: Record<string, string>
  predvoleneMnozstvo: Cislo | null
  predvolenaVazba: string | null
  poznamka: string
  dodavatelId: string | null
  aktivna: boolean
  vlastnaPrirazka: Cislo | null
  ceny: { id: string; platnostOd: string; vytvorene: string; nakupMj: Cislo | null; cennikovaCena: Cislo | null; rabat: Cislo | null }[]
}

type NovaZImportu = {
  druh: 'nova'
  riadok: number
  hodnoty: {
    nazov: string
    mj: string
    modulKod: string
    sekcia: string
    kod: string | null
    popis: string
    udaje: Record<string, string>
    predvoleneMnozstvo: Cislo | null
    predvolenaVazba: string | null
    poznamka: string
    dodavatelId: string | null
  }
  aktivna: boolean
  cena: ZaznamCeny | null
  /** kľúč nového dodávateľa (založí sa pri použití) – nahradí `dodavatelId` položky aj ceny */
  novyDodavatel: string | null
}

type ZmenaZImportu = {
  druh: 'zmena'
  riadok: number
  id: string
  zmeny: ZmenyPolozkyCennika
  aktivna: boolean | null
  cena: ZaznamCeny | null
  /** kľúč nového dodávateľa (založí sa pri použití) – zmení dodávateľa položky a ceny */
  novyDodavatel: string | null
}

/** Nový dodávateľ z importu: kľúč (normalizovaný názov) a názov v prvom tvare zo súboru. */
type NovyDodavatelImportu = { kluc: string; nazov: string; pocetRiadkov: number }

/** Ponúknuté premenovanie: riadok novej položky a zmena existujúcej položky, ktorá sa použije namiesto nej. */
type PremenovanieZImportu = { riadok: number; zmena: ZmenaZImportu }

export type PlanImportu = {
  zmeny: (NovaZImportu | ZmenaZImportu)[]
  /** jednoznačné páry „premenovať X na Y“ – použijú sa iba na výslovnú voľbu (`premenovat`) */
  premenovania: PremenovanieZImportu[]
  noviDodavatelia: NovyDodavatelImportu[]
  nahlad: Omit<NahladImportuCennika, 'nazovSuboru' | 'odtlacok'>
  odtlacok: string
}

/** Výsledok riadku nad (prípadnou) položkou cenníka – ešte nezapísaný do plánu; `predaj` = predaj / MJ po importe. */
type VysledokRiadku = (
  | { druh: 'nova'; zmena: NovaZImportu; nahlad: RiadokImportuNovy }
  | { druh: 'zmena'; zmena: ZmenaZImportu; nahlad: RiadokImportuZmeneny }
  | { druh: 'bez'; nahlad: NahladImportuCennika['bezZmeny'][number] }
) & { predaj: Cislo | null }

/** Nová položka bez kódu – kandidát na premenovanie chýbajúcej položky (`vysledok` ju spočíta nad tou položkou). */
type KandidatPremenovania = { riadok: number; modulKod: string; sekcia: string; mj: string; vysledok: (p: ExistujucaPolozka) => VysledokRiadku }

const PRAVDA = new Set(['ano', 'a', 'true', '1', 'x', 'yes', 'aktivna', 'aktivny'])
const NEPRAVDA = new Set(['nie', 'n', 'false', '0', 'no', 'archivovana', 'neaktivna'])
/** Stĺpec „S DPH“: áno / nie, aj „s DPH“ / „bez DPH“ (kolo k25 R1). */
const S_DPH = new Set([...PRAVDA, 's dph'])
const BEZ_DPH = new Set([...NEPRAVDA, 'bez dph'])

/** Koľko riadkov s cenou s DPH ukáže náhľad s oboma cenami (zvyšok počtom). */
const PRIKLADOV_DPH = 3

/** Názov dodávateľa na párovanie: orezaný, jedna medzera, malými písmenami. */
const klucDodavatela = (nazov: string) => nazov.trim().replace(/\s+/g, ' ').toLowerCase()

const nazovModulu = (kod: string | null) => (kod ? (MODULY.find((m) => m.kod === kod)?.nazov ?? kod) : '—')
const textCeny = (x: Cislo | null) => (x === null ? '—' : `${fpr(x)} €`)
const suhrnCenyText = (c: ZakladCeny | null) =>
  c === null || (c.nakupMj === null && c.cennikovaCena === null)
    ? 'bez ceny'
    : c.cennikovaCena !== null
      ? `cenník ${textCeny(c.cennikovaCena)}${c.rabat !== null && !d(c.rabat).isZero() ? `, rabat ${pct(c.rabat)}` : ''}${c.nakupMj !== null ? `, nákup ${textCeny(c.nakupMj)}` : ''}`
      : `nákup ${textCeny(c.nakupMj)}`

const POPIS_POLA: Record<string, string> = Object.fromEntries(STLPCE_CENNIKA.map((s) => [s.kluc, s.hlavicka]))

/**
 * Neplatné číslo v riadku importu ľudskou vetou (kolo k24 b-C7): „Nákup / MJ: „abc“ nie je cena – napíšte číslo,
 * napríklad 12,50.“, množstvo „Predvolené množstvo: „tri“ nie je množstvo – napíšte číslo, napríklad 2.“
 */
export function chybaCisla(stlpec: string, text: string, druh: 'cena' | 'mnozstvo'): string {
  return druh === 'cena' ? `${stlpec}: „${text}“ nie je cena – napíšte číslo, napríklad 12,50.` : `${stlpec}: „${text}“ nie je množstvo – napíšte číslo, napríklad 2.`
}

/**
 * Plán importu nad aktuálnym stavom cenníka (nič nezapisuje). `moznosti.sDph` = voľba „Ceny v súbore sú s DPH“ (kolo
 * k25 R1): ceny riadkov (nákup aj cenníková) sa prepočítajú sadzbou DPH z Nastavení na ceny bez DPH; stĺpec „S DPH“
 * má prednosť, export z aplikácie bez neho je bez DPH.
 */
export async function naplanujImport(tx: DbAleboTransakcia, t: TabulkaSuboru, datum: string = dnesnyDatum(), moznosti: { sDph?: boolean } = {}): Promise<PlanImportu> {
  // stĺpce
  const indexy = new Map<KlucImportu, number>()
  const rozpoznane: string[] = []
  const ignorovane: string[] = []
  t.hlavicka.forEach((h, i) => {
    if (h === '') return
    const kluc = HLAVICKY.get(klucHlavicky(h))
    if (kluc && !indexy.has(kluc)) {
      indexy.set(kluc, i)
      rozpoznane.push(h)
    } else if (!IBA_EXPORT.has(klucHlavicky(h))) ignorovane.push(h)
  })
  const ma = (k: KlucImportu) => indexy.has(k)
  const bunka = (r: RiadokSuboru, k: KlucImportu) => (indexy.has(k) ? (r.bunky[indexy.get(k) as number] ?? '').trim() : '')
  // ceny s DPH (k25 R1): stĺpec „S DPH“ má prednosť pred voľbou; export z aplikácie (má stĺpce iba z exportu, napr.
  // „Predaj / MJ“) bez neho je bez DPH – opätovný import exportu ceny neprepočíta
  const zExportu = !ma('sDph') && t.hlavicka.some((h) => IBA_EXPORT.has(klucHlavicky(h)))
  const sDphVolba = moznosti.sDph === true && !zExportu
  const sadzbaDph = moznosti.sDph === true || ma('sDph') ? await sadzbaDphDb(tx) : null
  const prikladyDph: DphImportu['priklady'] = []
  let pocetSDph = 0
  // „Predaj / MJ“ zo súboru sa neimportuje – náhľad ho iba porovná s predajom, ktorý vznikne (k23 b-B1)
  const iPredaja = t.hlavicka.findIndex((h) => klucHlavicky(h) === klucHlavicky('Predaj / MJ'))
  const predajZoSuboru = (r: RiadokSuboru): Cislo | null => {
    if (iPredaja < 0) return null
    const v = cisloZTextu((r.bunky[iPredaja] ?? '').trim(), 'cena')
    return v.ok ? v.hodnota : null
  }

  // stav cenníka
  const polozky = await tx.select().from(katalogPolozka)
  const ceny = await tx
    .select({ id: katalogCena.id, kp: katalogCena.katalogPolozkaId, platnostOd: katalogCena.platnostOd, vytvorene: katalogCena.vytvorene, nakupMj: katalogCena.nakupMj, cennikovaCena: katalogCena.cennikovaCena, rabat: katalogCena.rabat })
    .from(katalogCena)
  const cenyPodla = new Map<string, ExistujucaPolozka['ceny']>()
  for (const c of ceny) {
    const z = cenyPodla.get(c.kp) ?? []
    z.push({ id: c.id, platnostOd: c.platnostOd, vytvorene: c.vytvorene.toISOString(), nakupMj: kanon(c.nakupMj), cennikovaCena: kanon(c.cennikovaCena), rabat: kanon(c.rabat) })
    cenyPodla.set(c.kp, z)
  }
  const existujuce: ExistujucaPolozka[] = polozky.map((p) => ({
    id: p.id,
    kod: p.kod,
    nazov: p.nazov,
    mj: p.mj,
    modulKod: p.modulKod,
    sekcia: p.sekcia,
    popis: p.popis,
    udaje: { ...p.udaje },
    predvoleneMnozstvo: kanon(p.predvoleneMnozstvo),
    predvolenaVazba: p.predvolenaVazba,
    poznamka: p.poznamka,
    dodavatelId: p.dodavatelId,
    aktivna: p.aktivna,
    vlastnaPrirazka: kanon(p.vlastnaPrirazka),
    ceny: cenyPodla.get(p.id) ?? [],
  }))
  const podlaKodu = new Map(existujuce.filter((p) => p.kod).map((p) => [(p.kod as string).toLowerCase(), p]))
  const klucNazvu = (modulKod: string | null, nazov: string) => `${modulKod ?? ''}\u0000${nazov.trim().replace(/\s+/g, ' ').toLowerCase()}`
  const podlaNazvu = new Map<string, ExistujucaPolozka[]>()
  for (const p of existujuce) podlaNazvu.set(klucNazvu(p.modulKod, p.nazov), [...(podlaNazvu.get(klucNazvu(p.modulKod, p.nazov)) ?? []), p])
  const dodavatelia = await tx.select({ id: dodavatel.id, nazov: dodavatel.nazov, rabat: dodavatel.predvolenyRabat }).from(dodavatel)
  const dodavatelPodla = new Map(dodavatelia.map((x) => [klucDodavatela(x.nazov), x]))
  const noviDodavatelia = new Map<string, NovyDodavatelImportu>()
  const menoDodavatela = new Map(dodavatelia.map((x) => [x.id, x.nazov]))
  const rabatDodavatela = new Map(dodavatelia.flatMap((x) => (x.rabat === null ? [] : [[x.id, kanon(x.rabat) as Cislo] as const])))
  const mj = (await tx.select({ znacka: mernaJednotka.znacka }).from(mernaJednotka).where(eq(mernaJednotka.aktivna, true))).map((r) => r.znacka)
  const sablony = await tx.select({ modulKod: sablonaSekcie.modulKod, nazov: sablonaSekcie.nazov }).from(sablonaSekcie).where(eq(sablonaSekcie.aktivna, true))
  const sablonaPodla = new Set(sablony.map((s) => `${s.modulKod}\u0000${klucSekcie(s.nazov)}`))
  // predaj / MJ ako cenník (prirážka konfigurátora, v konfigurátore s predajom z cenníka vlastná prirážka položky)
  const { globalna, moduly: prirazky } = await prirazkyModulov(tx)
  const sPredajomZCennika = await modulySPredajomZCennikaDb(tx)
  // cena z cenníka dodávateľa ako nákup (k25 R3): predaj ako v zákazke – (cenník − rabat) × (1 + prirážka)
  const sCennikomAkoNakup = await modulySCennikomAkoNakupDb(tx)
  const predajPolozky = (cena: ZakladCeny | null, modulKod: string | null, vlastnaPrirazka: Cislo | null): Cislo | null => {
    const vlastna = modulKod !== null && sPredajomZCennika.has(modulKod) ? vlastnaPrirazka : null
    const vlastny = vlastna !== null && cena ? predajPriVlastnejPrirazke(cena, vlastna) : null
    return vlastny ?? predajCennika(cena, (modulKod ? prirazky.get(modulKod) : undefined) ?? globalna, modulKod !== null && sCennikomAkoNakup.has(modulKod)).predajMj
  }

  const zmeny: PlanImportu['zmeny'] = []
  const nove: RiadokImportuNovy[] = []
  const zmenene: RiadokImportuZmeneny[] = []
  const bezZmeny: NahladImportuCennika['bezZmeny'] = []
  const chybne: NahladImportuCennika['chybne'] = []
  const ukazky: { riadok: number; nazov: string }[] = []
  const predajeZoSuboru: PredajZoSuboruImportu[] = []
  const videneKody = new Map<string, number>()
  const videnePolozky = new Map<string, number>()
  // položky, o ktorých súbor hovorí (aj riadok s chybou alebo viacerými zhodami) – nechýbajú, nepremenúvajú sa
  const zmienene = new Set<string>()
  const naPremenovanie: KandidatPremenovania[] = []

  for (const r of t.riadky) {
    const nazov = bunka(r, 'nazov').replace(/\s+/g, ' ')
    const chyba = (dovod: string) => chybne.push({ riadok: r.riadok, nazov, dovod })
    if (nazov === '') {
      chyba('Chýba názov.')
      continue
    }
    if (nazov.length > 500) {
      chyba('Názov má viac ako 500 znakov.')
      continue
    }
    // konfigurátor
    const textModulu = bunka(r, 'konfigurator')
    const modulKod = textModulu === '' ? null : modulZTextu(textModulu)
    if (textModulu !== '' && modulKod === null) {
      chyba(chybaKonfiguratora(textModulu))
      continue
    }
    // párovanie
    const kod = bunka(r, 'kod') || null
    // ukážkový riadok vzoru importu sa nepridá (k23 b-C6)
    if (jeUkazka(kod)) {
      ukazky.push({ riadok: r.riadok, nazov })
      continue
    }
    let polozka: ExistujucaPolozka | null = null
    if (kod) {
      if (kod.length > 100) {
        chyba('Kód má viac ako 100 znakov.')
        continue
      }
      polozka = podlaKodu.get(kod.toLowerCase()) ?? null
    } else {
      if (modulKod === null) {
        chyba('Zadajte konfigurátor (bez kódu sa položka páruje podľa názvu a konfigurátora).')
        continue
      }
      let kandidati = podlaNazvu.get(klucNazvu(modulKod, nazov)) ?? []
      for (const p of kandidati) zmienene.add(p.id)
      if (kandidati.length > 1 && ma('mj')) kandidati = kandidati.filter((p) => rovnakaMj(p.mj, bunka(r, 'mj')))
      if (kandidati.length > 1) {
        chyba('V cenníku je viac položiek s týmto názvom v konfigurátore – doplňte kód.')
        continue
      }
      polozka = kandidati[0] ?? null
    }
    // položka, o ktorej riadok hovorí, nechýba (ani pri chybe) – nepremenúva sa
    if (polozka) zmienene.add(polozka.id)
    if (!polozka && modulKod === null) {
      chyba('Nová položka potrebuje konfigurátor.')
      continue
    }

    // hodnoty
    const upozornenia: string[] = []
    const problemy: string[] = []
    const cislo = (k: 'nakupMj' | 'cennikovaCena' | 'predvoleneMnozstvo') => {
      const v = cisloZTextu(bunka(r, k), k === 'predvoleneMnozstvo' ? 'mnozstvo' : 'cena')
      if (!v.ok) problemy.push(chybaCisla(POPIS_POLA[k] ?? k, bunka(r, k), k === 'predvoleneMnozstvo' ? 'mnozstvo' : 'cena'))
      return v.ok ? v.hodnota : null
    }
    // ceny tak, ako sú v súbore (pri „s DPH“ sa nižšie prepočítajú na ceny bez DPH)
    const nakupZoSuboru = cislo('nakupMj')
    const cennikZoSuboru = cislo('cennikovaCena')
    const textSDph = norm(bunka(r, 'sDph')).trim()
    const sDph = !ma('sDph') || textSDph === '' ? sDphVolba : S_DPH.has(textSDph) ? true : BEZ_DPH.has(textSDph) ? false : undefined
    if (sDph === undefined) problemy.push(`S DPH „${bunka(r, 'sDph')}“ – napíšte áno alebo nie (či sú ceny v riadku s DPH).`)
    const predvoleneMnozstvo = cislo('predvoleneMnozstvo')
    if (predvoleneMnozstvo !== null && d(predvoleneMnozstvo).isZero()) problemy.push('Predvolené množstvo musí byť väčšie ako 0 (prázdne = 1).')
    const rabatV = podielZPercent(bunka(r, 'rabat'), 100)
    if (!rabatV.ok) problemy.push(`Rabat „${bunka(r, 'rabat')}“ musí byť od 0 do 100 %.`)
    const rabat = rabatV.ok ? rabatV.hodnota : null
    // rabat v riadku chýba (stĺpec nie je alebo je prázdny)
    const bezRabatu = !ma('rabat') || bunka(r, 'rabat') === ''
    const platnostText = bunka(r, 'platnostOd')
    const platnostOd = platnostText === '' ? datum : datumZTextu(platnostText)
    if (platnostOd === null) problemy.push(`Dátum „${platnostText}“ nie je platný (D. M. RRRR alebo RRRR-MM-DD).`)
    const textDodavatela = bunka(r, 'dodavatel').replace(/\s+/g, ' ')
    const dodavatelZ = textDodavatela === '' ? null : (dodavatelPodla.get(klucDodavatela(textDodavatela)) ?? null)
    // neznámy dodávateľ sa pri použití založí (náhľad ho vypíše); neplatný je iba príliš dlhý názov
    const novyDodavatel = textDodavatela !== '' && !dodavatelZ ? klucDodavatela(textDodavatela) : null
    if (novyDodavatel && textDodavatela.length > 200) problemy.push('Názov dodávateľa má viac ako 200 znakov.')
    const vazba = bunka(r, 'predvolenaVazba') || null
    if (vazba !== null && !/^[a-z_][a-z0-9_]{0,59}$/.test(vazba)) problemy.push(`Väzba „${vazba}“ nie je kód výmery (napr. „steny“).`)
    const textAktivna = norm(bunka(r, 'aktivna'))
    const aktivna = !ma('aktivna') || textAktivna === '' ? null : PRAVDA.has(textAktivna) ? true : NEPRAVDA.has(textAktivna) ? false : undefined
    if (aktivna === undefined) problemy.push(`Aktívna „${bunka(r, 'aktivna')}“ – napíšte áno alebo nie.`)
    const mjText = bunka(r, 'mj')
    if (mjText.length > 20) problemy.push('MJ má viac ako 20 znakov.')
    const sekcia = bunka(r, 'sekcia')
    if (sekcia.length > 200) problemy.push('Sekcia má viac ako 200 znakov.')
    if (problemy.length > 0) {
      chyba(problemy.join(' '))
      continue
    }
    // zdvojenie iba medzi platnými riadkami (kolo k24 b-C7) – chybný riadok sa aj tak preskočí, platný nezhodí
    if (kod) {
      const skor = videneKody.get(kod.toLowerCase())
      if (skor !== undefined) {
        chyba(`Kód „${kod}“ je v súbore aj v riadku ${skor}.`)
        continue
      }
      videneKody.set(kod.toLowerCase(), r.riadok)
    }
    if (polozka) {
      const skor = videnePolozky.get(polozka.id)
      if (skor !== undefined) {
        chyba(`Tú istú položku cenníka mení aj riadok ${skor}.`)
        continue
      }
      videnePolozky.set(polozka.id, r.riadok)
    }
    if (novyDodavatel) {
      const nd = noviDodavatelia.get(novyDodavatel) ?? { kluc: novyDodavatel, nazov: textDodavatela, pocetRiadkov: 0 }
      nd.pocetRiadkov += 1
      noviDodavatelia.set(novyDodavatel, nd)
    }
    // ceny s DPH → bez DPH sadzbou z Nastavení (k25 R1); do auditu ide aj cena zo súboru a sadzba
    const zadanaSDph: ZadanaSDph | undefined =
      sDph === true && sadzbaDph !== null && (nakupZoSuboru !== null || cennikZoSuboru !== null) ? { sadzba: sadzbaDph, nakupMj: nakupZoSuboru, cennikovaCena: cennikZoSuboru } : undefined
    const nakupMj = zadanaSDph ? cenaBezDphN(nakupZoSuboru, zadanaSDph.sadzba) : nakupZoSuboru
    const cennikovaCena = zadanaSDph ? cenaBezDphN(cennikZoSuboru, zadanaSDph.sadzba) : cennikZoSuboru
    if (zadanaSDph) {
      pocetSDph += 1
      if (prikladyDph.length < PRIKLADOV_DPH) {
        prikladyDph.push({ riadok: r.riadok, nazov, sDph: (cennikZoSuboru ?? nakupZoSuboru) as Cislo, bezDph: (cennikovaCena ?? nakupMj) as Cislo })
      }
    }
    if (ma('mj') && mjText !== '' && !mj.some((x) => rovnakaMj(x, mjText))) upozornenia.push(`MJ „${mjText}“ nie je v číselníku merných jednotiek.`)
    const cielModul = modulKod ?? polozka?.modulKod ?? null
    if (ma('sekcia') && sekcia !== '' && cielModul && !sablonaPodla.has(`${cielModul}\u0000${klucSekcie(sekcia)}`)) {
      upozornenia.push(`Sekcia „${sekcia}“ nie je v šablóne konfigurátora.`)
    }
    const udaje = (zaklad: Record<string, string>) => {
      const u = { ...zaklad }
      for (const pole of POLIA_UDAJOV_CENNIKA) {
        if (!ma(pole)) continue
        const h = bunka(r, pole)
        if (h === '') delete u[pole]
        else u[pole] = h.slice(0, 4000)
      }
      return u
    }

    /**
     * Výsledok riadku nad položkou cenníka (null = nová položka) – nič nezapisuje do plánu; premenovanie ho spočíta aj
     * nad chýbajúcou položkou (kolo k21 B9).
     */
    const vysledok = (polozka: ExistujucaPolozka | null): VysledokRiadku => {
      // predvolený rabat dodávateľa riadku (zo stĺpca, inak dodávateľ položky) pri cenníkovej cene bez rabatu
      const idDodavatelaRiadku = ma('dodavatel') ? (dodavatelZ?.id ?? null) : (polozka?.dodavatelId ?? null)
      const rabatZDodavatela = cennikovaCena !== null && bezRabatu && idDodavatelaRiadku ? (rabatDodavatela.get(idDodavatelaRiadku) ?? null) : null
      const zDodavatela = rabatZDodavatela === null ? null : { dodavatel: menoDodavatela.get(idDodavatelaRiadku as string) ?? '', rabat: rabatZDodavatela }
      const rabatRiadku = rabatZDodavatela ?? rabat
      const pouzitRabat = ma('rabat') || rabatZDodavatela !== null
      const maCenu = ma('nakupMj') || ma('cennikovaCena') || ma('rabat')
      const cenaZoSuboru = (aktualna: ZakladCeny | null): ZakladCeny | null => {
        if (!maCenu || (nakupMj === null && cennikovaCena === null && (!ma('rabat') || rabatRiadku === null))) return null
        return {
          nakupMj: ma('nakupMj') ? nakupMj : (aktualna?.nakupMj ?? null),
          cennikovaCena: ma('cennikovaCena') ? cennikovaCena : (aktualna?.cennikovaCena ?? null),
          rabat: pouzitRabat ? rabatRiadku : (aktualna?.rabat ?? null),
        }
      }
      // porovnáva sa s cenou platnou dnes (k23 b-A1): „Platí od“ zhodné s doterajšou platnou cenou (neupravené
      // z exportu – k21 B9) alebo staršie (starý export) = zmenená cena platí od dnes, história sa neprepisuje; iný
      // dátum zo súboru (novší, budúci) platí, ako je
      const platnaDnes = polozka ? aktualnaCena(polozka.ceny, datum) : null
      const starsiAkoDnesna = polozka !== null && platnostText !== '' && platnaDnes !== null && (platnostOd as string) < platnaDnes.platnostOd
      const platiOd = polozka && platnostText !== '' && platnaDnes !== null && (platnostOd as string) <= platnaDnes.platnostOd ? datum : (platnostOd as string)
      const zaznamCeny = (c: ZakladCeny, dodavatelId: string | null): ZaznamCeny => ({
        ...c,
        rabat: c.cennikovaCena === null ? null : c.rabat,
        platnostOd: platiOd,
        zdrojPopis: '',
        dodavatelId,
        ...(zadanaSDph ? { sDph: zadanaSDph } : {}),
      })

      if (!polozka) {
        const cena = cenaZoSuboru(null)
        const platna = cena && (cena.nakupMj !== null || cena.cennikovaCena !== null) ? cena : null
        const hodnoty: NovaZImportu['hodnoty'] = {
          nazov,
          mj: mjText,
          modulKod: modulKod as string,
          sekcia,
          kod,
          popis: bunka(r, 'popisAi').slice(0, 4000),
          udaje: udaje({}),
          predvoleneMnozstvo,
          predvolenaVazba: vazba,
          poznamka: bunka(r, 'poznamka').slice(0, 4000),
          dodavatelId: dodavatelZ?.id ?? null,
        }
        return {
          druh: 'nova',
          predaj: predajPolozky(platna, hodnoty.modulKod, null),
          zmena: { druh: 'nova', riadok: r.riadok, hodnoty, aktivna: aktivna ?? true, cena: platna ? zaznamCeny(platna, hodnoty.dodavatelId) : null, novyDodavatel },
          nahlad: {
            riadok: r.riadok,
            nazov,
            modulKod: hodnoty.modulKod,
            kod,
            sekcia,
            mj: mjText,
            cena: platna ? { ...platna, platnostOd: platiOd } : null,
            upozornenia,
            rabatDodavatela: platna ? zDodavatela : null,
            // budúci „Platí od“ – nová položka je dovtedy bez ceny; nákup po rabate a predaj ráta lib/kalkulacia (k24 b-B5)
            ...(platna && platiOd > datum ? { buduca: { platnostOd: platiOd, nakupMj: predajCennika(platna, globalna).nakupMj, predajMj: predajPolozky(platna, hodnoty.modulKod, null) } } : {}),
          },
        }
      }

      // zmeny existujúcej položky (iba stĺpce, ktoré v súbore sú)
      const z: ZmenyPolozkyCennika = {}
      const rozdiel: ZmenaPolaImportu[] = []
      const porovnaj = <K extends keyof ZmenyPolozkyCennika>(pole: K, stara: ZmenyPolozkyCennika[K], nova: ZmenyPolozkyCennika[K], text: (x: ZmenyPolozkyCennika[K]) => string, popis: string) => {
        const rovne = typeof stara === 'object' && stara !== null ? JSON.stringify(Object.entries(stara).sort()) === JSON.stringify(Object.entries(nova ?? {}).sort()) : pole === 'predvoleneMnozstvo' && stara && nova ? d(stara as string).eq(d(nova as string)) : stara === nova
        if (rovne) return
        z[pole] = nova
        rozdiel.push({ pole, popis, stara: text(stara), nova: text(nova) })
      }
      const t2 = (x: unknown) => (x === null || x === undefined || x === '' ? '—' : String(x))
      if (nazov !== polozka.nazov) porovnaj('nazov', polozka.nazov, nazov, t2, 'Názov')
      if (modulKod && modulKod !== polozka.modulKod) porovnaj('modulKod', polozka.modulKod ?? '', modulKod, (x) => nazovModulu(x as string), 'Konfigurátor')
      if (ma('sekcia')) porovnaj('sekcia', polozka.sekcia, sekcia, t2, 'Sekcia')
      if (ma('mj')) porovnaj('mj', polozka.mj, mjText, t2, 'MJ')
      if (ma('popisAi')) porovnaj('popis', polozka.popis, bunka(r, 'popisAi').slice(0, 4000), t2, 'Popis')
      if (POLIA_UDAJOV_CENNIKA.some((p) => ma(p))) {
        const nove = udaje(polozka.udaje)
        for (const pole of POLIA_UDAJOV_CENNIKA) {
          if (ma(pole) && (polozka.udaje[pole] ?? '') !== (nove[pole] ?? '')) rozdiel.push({ pole: `udaje.${pole}`, popis: POPIS_POLA[pole] ?? pole, stara: t2(polozka.udaje[pole]), nova: t2(nove[pole]) })
        }
        if (rozdiel.some((x) => x.pole.startsWith('udaje.'))) z.udaje = nove
      }
      if (ma('predvoleneMnozstvo')) porovnaj('predvoleneMnozstvo', polozka.predvoleneMnozstvo, predvoleneMnozstvo, (x) => (x === null || x === undefined ? '1 (predvolené)' : fcislo(x as string, 0, 3)), 'Predvolené množstvo')
      if (ma('predvolenaVazba')) porovnaj('predvolenaVazba', polozka.predvolenaVazba, vazba, t2, 'Väzba na výmeru')
      if (ma('poznamka')) porovnaj('poznamka', polozka.poznamka, bunka(r, 'poznamka').slice(0, 4000), t2, 'Interná poznámka')
      if (ma('dodavatel') && novyDodavatel) {
        rozdiel.push({ pole: 'dodavatelId', popis: 'Dodávateľ', stara: polozka.dodavatelId ? (menoDodavatela.get(polozka.dodavatelId) ?? '?') : '—', nova: `${textDodavatela} (nový)` })
      } else if (ma('dodavatel')) {
        porovnaj('dodavatelId', polozka.dodavatelId, dodavatelZ?.id ?? null, (x) => (x ? (menoDodavatela.get(x as string) ?? '?') : '—'), 'Dodávateľ')
      }
      const zmenaAktivnej = aktivna !== null && aktivna !== undefined && aktivna !== polozka.aktivna ? aktivna : null
      if (zmenaAktivnej !== null) rozdiel.push({ pole: 'aktivna', popis: 'Aktívna', stara: polozka.aktivna ? 'áno' : 'nie', nova: zmenaAktivnej ? 'áno' : 'nie' })
      const aktualna = aktualnaCena(polozka.ceny, platiOd)
      const zakladAktualnej = aktualna ? { nakupMj: aktualna.nakupMj, cennikovaCena: aktualna.cennikovaCena, rabat: aktualna.rabat } : null
      const novaCena = cenaZoSuboru(zakladAktualnej)
      const modulPolozky = modulKod ?? polozka.modulKod
      const predajTeraz = predajPolozky(zakladAktualnej, modulPolozky, polozka.vlastnaPrirazka)
      let cena: ZaznamCeny | null = null
      let predaj: RiadokImportuZmeneny['predaj']
      if (novaCena && (novaCena.nakupMj !== null || novaCena.cennikovaCena !== null) && !rovnakaCena(zakladAktualnej, novaCena)) {
        cena = zaznamCeny(novaCena, (z.dodavatelId === undefined ? polozka.dodavatelId : z.dodavatelId) ?? null)
        rozdiel.push({ pole: 'cena', popis: `Cena (od ${fd(platiOd)})`, stara: suhrnCenyText(zakladAktualnej), nova: suhrnCenyText(novaCena) })
        predaj = { stary: predajTeraz, novy: predajPolozky(novaCena, modulPolozky, polozka.vlastnaPrirazka) }
        if (starsiAkoDnesna) upozornenia.push(`V súbore je staršia cena (platí od ${fd(platnostOd as string)}) – nahradí dnešnú.`)
      }
      if (rozdiel.length === 0) return { druh: 'bez', predaj: predajTeraz, nahlad: { riadok: r.riadok, katalogPolozkaId: polozka.id, nazov } }
      return {
        druh: 'zmena',
        predaj: predaj ? predaj.novy : predajTeraz,
        zmena: { druh: 'zmena', riadok: r.riadok, id: polozka.id, zmeny: z, aktivna: zmenaAktivnej, cena, novyDodavatel },
        nahlad: { riadok: r.riadok, katalogPolozkaId: polozka.id, nazov, modulKod: modulPolozky, rozdiel, upozornenia, rabatDodavatela: cena ? zDodavatela : null, ...(predaj ? { predaj } : {}) },
      }
    }

    const v = vysledok(polozka)
    // „Predaj / MJ“ v súbore iný, než aký vznikne – stĺpec sa neimportuje (k23 b-B1)
    const vSubore = predajZoSuboru(r)
    if (vSubore !== null && (v.predaj === null || !d(v.predaj).toDecimalPlaces(2).eq(d(vSubore).toDecimalPlaces(2)))) {
      predajeZoSuboru.push({ riadok: r.riadok, nazov, vSubore, bude: v.predaj })
    }
    if (v.druh === 'nova') {
      zmeny.push(v.zmena)
      nove.push(v.nahlad)
      // bez kódu sa dá spárovať s položkou, ktorá v súbore chýba (premenovanie v Exceli)
      if (kod === null) naPremenovanie.push({ riadok: r.riadok, modulKod: v.zmena.hodnoty.modulKod, sekcia, mj: mjText, vysledok })
    } else if (v.druh === 'zmena') {
      zmeny.push(v.zmena)
      zmenene.push(v.nahlad)
    } else bezZmeny.push(v.nahlad)
  }

  // premenovanie (kolo k21 B9): nová položka bez kódu a aktívna položka toho istého konfigurátora, sekcie a MJ, ktorá
  // v súbore chýba – iba jednoznačný pár (jediná chýbajúca pre riadok a jediný riadok pre ňu) a iba súbor so stĺpcami
  // Sekcia a MJ (tvar exportu; súbor dodávateľa bez nich pár neponúkne)
  for (const id of videnePolozky.keys()) zmienene.add(id)
  const chybajuce = ma('sekcia') && ma('mj') ? existujuce.filter((p) => p.aktivna && p.modulKod !== null && !zmienene.has(p.id) && !(ma('kod') && p.kod)) : []
  const zhodne = (k: KandidatPremenovania, p: ExistujucaPolozka) => p.modulKod === k.modulKod && klucSekcie(p.sekcia) === klucSekcie(k.sekcia) && rovnakaMj(p.mj, k.mj)
  const premenovania: PremenovanieZImportu[] = []
  const nahladPremenovani: RiadokImportuPremenovany[] = []
  for (const k of naPremenovanie) {
    const [p, ...dalsie] = chybajuce.filter((x) => zhodne(k, x))
    if (!p || dalsie.length > 0 || naPremenovanie.filter((x) => zhodne(x, p)).length !== 1) continue
    const v = k.vysledok(p)
    if (v.druh !== 'zmena') continue
    premenovania.push({ riadok: k.riadok, zmena: v.zmena })
    nahladPremenovani.push({ ...v.nahlad, staryNazov: p.nazov })
  }

  const novi = [...noviDodavatelia.values()]
  const odtlacok = createHash('sha256').update(JSON.stringify({ zmeny, novi, datum, premenovania })).digest('hex')
  return {
    zmeny,
    premenovania,
    noviDodavatelia: novi,
    nahlad: {
      stlpce: { rozpoznane, ignorovane },
      nove,
      zmenene,
      premenovania: nahladPremenovani,
      bezZmeny,
      chybne,
      noviDodavatelia: novi.map((d) => ({ nazov: d.nazov, pocetRiadkov: d.pocetRiadkov })).sort((a, b) => a.nazov.localeCompare(b.nazov, 'sk')),
      ukazky,
      predajZoSuboru: predajeZoSuboru,
      ...(sadzbaDph !== null ? { dph: { sadzba: sadzbaDph, pocet: pocetSDph, priklady: prikladyDph, zExportu: zExportu && moznosti.sDph === true } } : {}),
    },
    odtlacok,
  }
}

/** Sadzba DPH z Nastavení (podiel) – prepočet cien s DPH v importe (k25 R1). */
async function sadzbaDphDb(tx: DbAleboTransakcia): Promise<Cislo> {
  const [n] = await tx.select({ sadzba: nastavenia.predvolenaSadzbaDph }).from(nastavenia).where(eq(nastavenia.id, 1))
  if (!n) throw new ChybaDat('neexistuje', 'Nastavenia chýbajú. Spustite migrácie databázy.')
  return kanon(n.sadzba) as Cislo
}

/**
 * Zapíše plán importu (v transakcii volajúceho): najprv nových dodávateľov, potom nové položky, zmeny polí, archiváciu
 * a nové ceny (zdroj `import`). Vráti aj dávku na „Vrátiť import“ a rozpracované zákazky s položkami so zmenenou cenou
 * (kolo k23 b-B4). `premenovat` = riadky, pri ktorých Admin v náhľade zvolil premenovanie – namiesto novej
 * položky sa premenuje existujúca (kolo k21 B9); riadok, ktorý pár nemá, sa ignoruje (overí ho volajúci).
 */
export async function pouziPlanImportu(tx: DbAleboTransakcia, plan: PlanImportu, nazovSuboru: string, ktoId: string, premenovat: ReadonlySet<number> = new Set()): Promise<VysledokImportuCennika> {
  const k: KontextZapisu = { ktoId, zdroj: 'import', operacia: 'cennik.import' }
  const zdrojPopis = `import ${nazovSuboru}`.slice(0, 300)
  const idDodavatela = new Map<string, string>()
  for (const d of plan.noviDodavatelia) {
    idDodavatela.set(d.kluc, await zalozDodavatelaDb(tx, { nazov: d.nazov, ico: '', kontakt: '', email: '', telefon: '', web: '', poznamka: '' }, k))
  }
  const dodavatel = (kluc: string | null, inak: string | null) => (kluc ? (idDodavatela.get(kluc) as string) : inak)
  let noveCeny = 0
  // položky so zmenenou cenou – „koho sa týka“ (rozpracované zákazky, k23 b-B4)
  const sNovouCenou: string[] = []
  const premenovane = new Map(plan.premenovania.filter((x) => premenovat.has(x.riadok)).map((x) => [x.riadok, x.zmena]))
  for (const zPlanu of plan.zmeny) {
    const z = zPlanu.druh === 'nova' ? (premenovane.get(zPlanu.riadok) ?? zPlanu) : zPlanu
    if (z.druh === 'nova') {
      const dodavatelId = dodavatel(z.novyDodavatel, z.hodnoty.dodavatelId)
      const id = await zalozPolozkuCennikaDb(tx, { ...z.hodnoty, dodavatelId, poradie: undefined, cena: undefined }, k)
      if (!z.aktivna) await archivujPolozkyCennikaDb(tx, [id], true, k)
      if (z.cena) {
        await vlozCenuDb(tx, id, { ...z.cena, dodavatelId: dodavatel(z.novyDodavatel, z.cena.dodavatelId), zdrojPopis }, k, 'import')
        noveCeny += 1
      }
    } else {
      const zmeny = z.novyDodavatel ? { ...z.zmeny, dodavatelId: dodavatel(z.novyDodavatel, null) } : z.zmeny
      if (Object.keys(zmeny).length > 0) await upravPolozkuCennikaDb(tx, z.id, zmeny, k)
      if (z.aktivna !== null) await archivujPolozkyCennikaDb(tx, [z.id], !z.aktivna, k)
      if (z.cena) {
        await vlozCenuDb(tx, z.id, { ...z.cena, dodavatelId: dodavatel(z.novyDodavatel, z.cena.dodavatelId), zdrojPopis }, k, 'import')
        noveCeny += 1
        sNovouCenou.push(z.id)
      }
    }
  }
  const zapisane = plan.zmeny.length > 0 || idDodavatela.size > 0
  return {
    nove: plan.nahlad.nove.length - premenovane.size,
    zmenene: plan.nahlad.zmenene.length,
    premenovane: premenovane.size,
    bezZmeny: plan.nahlad.bezZmeny.length,
    chybne: plan.nahlad.chybne.length,
    noveCeny,
    noviDodavatelia: idDodavatela.size,
    davka: zapisane ? await casDavkyDb(tx) : null,
    zakazky: await rozpracovaneZakazkyDb(tx, sNovouCenou),
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Export
// ---------------------------------------------------------------------------------------------------------------

/** Hodnoty riadku exportu v poradí `STLPCE_CENNIKA` + stĺpce iba na čítanie. */
function riadokExportu(p: PolozkaCennika): (string | number | null)[] {
  const c = p.cena
  const cisloN = (x: Cislo | null) => (x === null ? null : Number(x))
  const hodnoty: Record<KlucStlpca, string | number | null> = {
    kod: p.kod ?? '',
    nazov: p.nazov,
    konfigurator: nazovModulu(p.modulKod),
    sekcia: p.sekcia,
    mj: p.mj,
    nakupMj: cisloN(c?.nakupMj ?? null),
    cennikovaCena: cisloN(c?.cennikovaCena ?? null),
    rabat: c?.rabat == null ? null : Number(cislo(d(c.rabat).times(100))),
    platnostOd: c?.platnostOd ?? '',
    dodavatel: p.dodavatel?.nazov ?? '',
    vyrobca: p.udaje.vyrobca ?? '',
    popis: p.udaje.popis ?? '',
    typ: p.udaje.typ ?? '',
    orientacia: p.udaje.orientacia ?? '',
    rozmer: p.udaje.rozmer ?? '',
    kodProduktu: p.udaje.kodProduktu ?? '',
    profesia: p.udaje.profesia ?? '',
    popisAi: p.popis,
    predvoleneMnozstvo: cisloN(p.predvoleneMnozstvo),
    predvolenaVazba: p.predvolenaVazba ?? '',
    poznamka: p.poznamka,
    aktivna: p.aktivna ? 'áno' : 'nie',
  }
  return [
    ...STLPCE_CENNIKA.map((s) => hodnoty[s.kluc]),
    cisloN(p.predajMj),
    Number(cislo(d(p.prirazka).times(100))),
    p.pouzitaVZakazkach,
  ]
}

const HLAVICKA_EXPORTU = [...STLPCE_CENNIKA.map((s) => s.hlavicka), ...STLPCE_IBA_EXPORT]

/** CSV bunka (oddeľovač „;“, desatinná čiarka ako v slovenskom Exceli). */
function bunkaCsv(x: string | number | null): string {
  const t = x === null ? '' : typeof x === 'number' ? String(x).replace('.', ',') : x
  return /[";\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t
}

/** Šírky stĺpcov v XLSX (export aj vzor); ostatné podľa dĺžky hlavičky. */
const SIRKY_STLPCOV: Record<string, number> = { Názov: 48, Konfigurátor: 26, Sekcia: 28, 'Materiál / popis': 32, Popis: 32, Dodávateľ: 22, 'Interná poznámka': 28 }

/** Ukážkový riadok vzoru importu (kľúče `STLPCE_CENNIKA`; chýbajúci = prázdna bunka). */
type RiadokVzoru = Partial<Record<KlucStlpca, string | number>>

/**
 * Vzor importu cenníka (Správa → Cenník → Import → „Stiahnuť vzor“): XLSX s vetou nad hlavičkou (import ju preskočí),
 * hlavičkou podľa formátu importu (`STLPCE_CENNIKA`, KONCEPT-2 „Formát importu cenníka“, bez stĺpcov iba pre export)
 * a dvoma ukážkovými riadkami – nákup / MJ a cenníková cena s rabatom. Konfigurátor, sekcia a MJ sú z číselníkov
 * firmy, dodávateľ prázdny (import by ho založil), takže riadok prepísaný vlastnou položkou sa dá hneď naimportovať bez
 * chyby a upozornenia. Ukážkové riadky (kód „UKAZKA-…“) import vynechá (kolo k23 b-C6).
 */
export async function vzorImportuCennikaDb(tx: DbAleboTransakcia): Promise<SuborNaStiahnutie> {
  const jednotky = await tx.select({ znacka: mernaJednotka.znacka }).from(mernaJednotka).where(eq(mernaJednotka.aktivna, true))
  const sekcie = await tx
    .select({ modulKod: sablonaSekcie.modulKod, nazov: sablonaSekcie.nazov, poradie: sablonaSekcie.poradie })
    .from(sablonaSekcie)
    .where(eq(sablonaSekcie.aktivna, true))
  const mj = (chcena: string) => jednotky.find((j) => rovnakaMj(j.znacka, chcena))?.znacka ?? chcena
  const prvaSekcia = (modulKod: string) => sekcie.filter((x) => x.modulKod === modulKod).sort((a, b) => a.poradie - b.poradie)[0]?.nazov ?? ''
  const dnes = fd(dnesnyDatum())
  const riadky: RiadokVzoru[] = [
    {
      kod: `${KOD_UKAZKY}001`,
      nazov: 'Penetračný náter (ukážka)',
      konfigurator: nazovModulu('stavba-material'),
      sekcia: prvaSekcia('stavba-material'),
      mj: mj('m2'),
      nakupMj: 1.85,
      platnostOd: dnes,
      vyrobca: 'Baumit',
      popisAi: 'Ukážkový riadok – pred importom ho prepíšte vlastnou položkou alebo zmažte.',
      predvoleneMnozstvo: 1,
      predvolenaVazba: 'steny',
      aktivna: 'áno',
    },
    {
      kod: `${KOD_UKAZKY}002`,
      nazov: 'Zásuvka jednonásobná (ukážka)',
      konfigurator: nazovModulu('elektroinstalacia'),
      sekcia: prvaSekcia('elektroinstalacia'),
      mj: mj('ks'),
      cennikovaCena: 6.9,
      rabat: 15,
      platnostOd: dnes,
      vyrobca: 'ABB',
      typ: 'biela',
      kodProduktu: '5518-2929 B',
      popisAi: 'Cenníková cena s rabatom dodávateľa – nákup = cenník × (1 − rabat).',
      poznamka: 'Interná poznámka klient nevidí.',
      aktivna: 'áno',
    },
  ]
  const hlavicka = STLPCE_CENNIKA.map((x) => x.hlavicka)
  const zosit = new ExcelJS.Workbook()
  zosit.creator = 'MacGuyver'
  const harok = zosit.addWorksheet('Cenník', { views: [{ state: 'frozen', ySplit: 2 }] })
  harok.addRow(['Vzor importu cenníka: vyplňte riadky pod hlavičkou (povinný je Názov, pri novej položke aj Konfigurátor). Ukážkové riadky prepíšte alebo zmažte.'])
  harok.getRow(1).font = { italic: true }
  harok.addRow(hlavicka)
  harok.getRow(2).font = { bold: true }
  for (const r of riadky) harok.addRow(STLPCE_CENNIKA.map((x) => r[x.kluc] ?? null))
  hlavicka.forEach((h, i) => {
    const stlpec = harok.getColumn(i + 1)
    stlpec.width = SIRKY_STLPCOV[h] ?? Math.max(10, h.length + 2)
    if (['Nákup / MJ', 'Cenníková cena'].includes(h)) stlpec.numFmt = '#,##0.00##'
  })
  const data = Buffer.from(await zosit.xlsx.writeBuffer())
  return { nazov: 'cennik-vzor-importu.xlsx', typ: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', base64: data.toString('base64') }
}

/** Export cenníka (podľa filtra, všetky strany) do XLSX alebo CSV (UTF-8 s BOM, „;“). */
export async function exportCennikaDb(tx: DbAleboTransakcia, format: 'xlsx' | 'csv', filter: FilterCennika): Promise<SuborNaStiahnutie> {
  const vsetky = await zoznamCennikaDb(tx, { ...filter, strana: 1, naStranu: Number.MAX_SAFE_INTEGER })
  const riadky = vsetky.polozky.map(riadokExportu)
  const datum = dnesnyDatum()
  if (format === 'csv') {
    const text = [HLAVICKA_EXPORTU, ...riadky].map((r) => r.map(bunkaCsv).join(';')).join('\r\n')
    return { nazov: `cennik-${datum}.csv`, typ: 'text/csv; charset=utf-8', base64: Buffer.from(`﻿${text}\r\n`, 'utf8').toString('base64') }
  }
  const zosit = new ExcelJS.Workbook()
  zosit.creator = 'MacGuyver'
  const harok = zosit.addWorksheet('Cenník', { views: [{ state: 'frozen', ySplit: 1 }] })
  harok.addRow(HLAVICKA_EXPORTU)
  harok.getRow(1).font = { bold: true }
  for (const r of riadky) harok.addRow(r)
  HLAVICKA_EXPORTU.forEach((h, i) => {
    const stlpec = harok.getColumn(i + 1)
    stlpec.width = SIRKY_STLPCOV[h] ?? Math.max(10, h.length + 2)
    if (['Nákup / MJ', 'Cenníková cena', 'Predaj / MJ'].includes(h)) stlpec.numFmt = '#,##0.00##'
  })
  const data = Buffer.from(await zosit.xlsx.writeBuffer())
  return { nazov: `cennik-${datum}.xlsx`, typ: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', base64: data.toString('base64') }
}

