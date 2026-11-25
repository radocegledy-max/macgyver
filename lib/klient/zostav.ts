/**
 * Zostavenie objektu pre klienta z rozpočtu a výsledku enginu (ANALYZA R22, R40).
 *
 * Do objektu sa kopírujú iba vymenované polia (predmet, množstvo, MJ, predajná cena, súčty z enginu, texty pre
 * klienta) – nákup, náklad, prirážka, marža, zisk, režim ceny, cenník, rabat, dodávateľ ani interná poznámka
 * nemajú v typoch `typy.ts` kam ísť. Z `polozka.udaje` idú iba ďalšie údaje položky z `udajePolozky` (R54:
 * miestnosť, výrobca, popis …); interné kľúče (`cislo`, `blok`, výrazy) a neznáme kľúče sa nekopírujú.
 *
 * Pravidlá zobrazenia (rozhodnutie pre klienta, náhľad = PDF):
 * - položka **bez ceny** sa zobrazí s „—“ v cene aj v sume (nie 0 €), náhľad na ňu interne upozorní;
 * - položka **bez množstva** má množstvo „—“ a sumu „—“ (cena MJ ostane), náhľad upozorní;
 * - položka **mimo súčtu** (ANALYZA E1) sa klientovi nezobrazí vôbec – nie je v cene ponuky; náhľad upozorní;
 *   sekcia, v ktorej po tom nič neostane, sa vynechá;
 * - sumy riadkov sú rozpočítané na centy tak, aby dali súčet sekcie a súčty sekcií súčet modulu z enginu
 *   (`zaokruhlenie.ts`); súčty modulov, základ, DPH, suma s DPH a splátky sú vždy z enginu;
 * - v Zhrnutí sa moduly zobrazia so sumami z enginu; ak ich súčet nesedí so súčtom z enginu (zákazka = zaokrúhlený
 *   súčet nezaokrúhlených modulov), doklad dorovná riadok „Zaokrúhlenie“.
 */
import type { Modul, Polozka, Rozpocet, Termin, VysledokModulu, VysledokZakazky } from '@/lib/kalkulacia'
import { fd, plural, vypocitajZakazku } from '@/lib/kalkulacia'
import { centy, cislo, d, D } from '@/lib/kalkulacia/desatinne'
import { udajePolozky } from '@/lib/konfigurator/udaje'
import type {
  HlavickaPonuky,
  LogoFirmy,
  ModulPreKlienta,
  ObsahModulu,
  PolozkaPreKlienta,
  PonukaPreKlienta,
  RiadokZhrnutia,
  SekciaPreKlienta,
  SumyPreKlienta,
  TextyPonukyPreKlienta,
  UdajPreKlienta,
  ZhrnutiePonuky,
} from './typy'
import { rozpocitajCenty } from './zaokruhlenie'
import { ZASTUPNE } from './zobrazenie'

export { ZASTUPNE }


/** Predvolená platnosť ponuky v dňoch od vystavenia (firma ju mení – `firma.ponuka_platnost_dni`). */
export const PLATNOST_PONUKY_DNI = 30

/** Číslo ponuky = `<číslo zákazky>/<číslo verzie>`, napr. „2026-014/2“ (pri odoslaní sa uloží do verzie). */
export function cisloPonukyZakazky(cisloZakazky: string, cisloVerzie: number): string {
  return `${cisloZakazky}/${cisloVerzie}`
}

/** Bez textov ponuky (prázdne – nič sa nekreslí). */
export const BEZ_TEXTOV: TextyPonukyPreKlienta = { uvod: '', zaver: '' }

/** Text termínu podľa dizajnu (Main:1858) a ANALYZA E4 (voľný text má prednosť). */
export const TERMIN_DOHODOU = 'Termín bude určený vzájomnou dohodou.'

export type VstupHlavicky = {
  firma: {
    nazov?: string | null
    adresa?: string | null
    ico?: string | null
    dic?: string | null
    icDph?: string | null
    logo?: LogoFirmy | null
  }
  zakazka: string
  verzia: number
  klient?: string | null
  adresa?: string | null
  /** IČO, DIČ a IČ DPH firemného odberateľa; vynechané alebo prázdne = nevypíše sa */
  odberatel?: { ico?: string | null; dic?: string | null; icDph?: string | null } | null
  cisloPonuky?: string | null
  /** dátum vystavenia „YYYY-MM-DD“ */
  datum: string
  /** platnosť ponuky v dňoch (predvolene {@link PLATNOST_PONUKY_DNI}) */
  platnostDni?: number
  /**
   * firma je platiteľ DPH (kolo k10; predvolene áno) – neplatiteľ bez IČ DPH nedostane zástupný text `[IČ DPH]`
   * (riadok IČ DPH sa vynechá; IČ DPH nemusí mať)
   */
  platitelDph?: boolean
}

const alebo = (hodnota: string | null | undefined, zastupny: string) => hodnota?.trim() || zastupny

/** Pripočíta dni k dátumu „YYYY-MM-DD“ (kalendárne, bez časového pásma). */
export function pridajDni(datum: string, dni: number): string {
  const [r, m, dd] = datum.split('-').map(Number) as [number, number, number]
  return new Date(Date.UTC(r, m - 1, dd + dni)).toISOString().slice(0, 10)
}

/** Dnešný dátum v Europe/Bratislava („YYYY-MM-DD“). */
export function dnesVBratislave(teraz: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Bratislava', year: 'numeric', month: '2-digit', day: '2-digit' }).format(teraz)
}

/** Hlavička ponuky so zástupnými textmi namiesto chýbajúcich údajov. */
export function zostavHlavicku(v: VstupHlavicky): HlavickaPonuky {
  return {
    firma: {
      nazov: alebo(v.firma.nazov, ZASTUPNE.nazovFirmy),
      adresa: alebo(v.firma.adresa, ZASTUPNE.adresaFirmy),
      ico: alebo(v.firma.ico, ZASTUPNE.ico),
      dic: alebo(v.firma.dic, ZASTUPNE.dic),
      icDph: v.platitelDph === false ? (v.firma.icDph?.trim() ?? '') : alebo(v.firma.icDph, ZASTUPNE.icDph),
      logo: v.firma.logo && v.firma.logo.base64 ? { typ: v.firma.logo.typ, base64: v.firma.logo.base64 } : null,
    },
    klient: alebo(v.klient, ZASTUPNE.klient),
    adresa: alebo(v.adresa, ZASTUPNE.adresa),
    odberatel: { ico: v.odberatel?.ico?.trim() ?? '', dic: v.odberatel?.dic?.trim() ?? '', icDph: v.odberatel?.icDph?.trim() ?? '' },
    cisloPonuky: alebo(v.cisloPonuky, ZASTUPNE.cisloPonuky),
    datum: v.datum,
    platnostDo: pridajDni(v.datum, v.platnostDni ?? PLATNOST_PONUKY_DNI),
    platnostDni: v.platnostDni ?? PLATNOST_PONUKY_DNI,
    zakazka: v.zakazka,
    verzia: v.verzia,
  }
}

export function textTerminu(t: Termin): string {
  if (t.text.trim()) return t.text.trim()
  if (t.rezim === 'dohoda') return TERMIN_DOHODOU
  return `${fd(t.od) || ZASTUPNE.zaciatok} – ${fd(t.do) || ZASTUPNE.ukoncenie}`
}

type Zostavene = { obsah: ObsahModulu; upozornenia: string[] }

/** Ďalšie údaje položky pre klienta: iba vyplnené polia z `udajePolozky`, každý údaj skopírovaný po poliach. */
function udajePreKlienta(kod: string, p: Polozka): UdajPreKlienta[] {
  return udajePolozky(kod, p.udaje).map(({ pole, popis, hodnota }) => ({ pole, popis, hodnota }))
}

function sumy(v: VysledokModulu | VysledokZakazky, sadzba: string): SumyPreKlienta {
  return { zaklad: v.dph.zaklad, sadzbaDph: sadzba, dph: v.dph.dph, sDph: v.dph.sDph }
}

function zostavObsah(modul: Modul, v: VysledokModulu, sadzba: string): Zostavene {
  const podlaId = new Map<string, Polozka>(modul.polozky.map((p) => [p.id, p]))
  const viditelna = (id: string) => !(v.polozky[id]?.mimoSuctu ?? true)

  // súčty sekcií: rozpočítaný súčet modulu z enginu (iba sekcie s položkami, ktoré klient vidí)
  const sekcie = v.sekcie.filter((s) => s.polozky.some(viditelna))
  const sumySekcii = rozpocitajCenty(
    sekcie.map((s) => s.predaj.presne),
    v.predaj.zaokruhlene,
  )

  let poradove = 0
  let bezCeny = 0
  let bezMnozstva = 0
  const vystup: SekciaPreKlienta[] = sekcie.map((s, i) => {
    const ids = s.polozky.filter(viditelna)
    const vSucte = ids.filter((id) => v.polozky[id]?.vSucte)
    const sumyRiadkov = new Map(
      rozpocitajCenty(
        vSucte.map((id) => v.polozky[id]?.predaj as string),
        sumySekcii[i] as string,
      ).map((suma, j) => [vSucte[j] as string, suma]),
    )
    const polozky: PolozkaPreKlienta[] = ids.map((id) => {
      const p = podlaId.get(id) as Polozka
      const r = v.polozky[id] as VysledokModulu['polozky'][string]
      if (r.bezCeny) bezCeny++
      if (r.bezMnozstva) bezMnozstva++
      poradove++
      return {
        cislo: poradove,
        predmet: p.predmet,
        mnozstvo: r.mnozstvo,
        mj: p.mj,
        // na zobrazenú presnosť (najviac 4 desatinné miesta, ako `fpr`) – súčty sú z enginu, nie z tejto ceny
        cenaMj: r.bezCeny || r.predajMj === null ? null : cislo(d(r.predajMj).toDecimalPlaces(4, D.ROUND_HALF_UP)),
        spolu: sumyRiadkov.get(id) ?? null,
        vykres: p.vykres,
        poznamka: p.poznamka,
        udaje: udajePreKlienta(modul.kod, p),
      }
    })
    return { nazov: s.nazov, spolu: sumySekcii[i] as string, polozky }
  })

  const upozornenia: string[] = []
  if (bezCeny > 0) upozornenia.push(`${plural(bezCeny, 'položka', 'položky', 'položiek')} bez ceny`)
  if (bezMnozstva > 0) upozornenia.push(`${plural(bezMnozstva, 'položka', 'položky', 'položiek')} bez množstva`)
  if (v.mimoSuctu > 0) upozornenia.push(`${plural(v.mimoSuctu, 'položka', 'položky', 'položiek')} mimo súčtu – klient ich neuvidí`)
  if (v.splatky.chyba) upozornenia.push(v.splatky.chyba.replace(/\.$/, ''))

  return {
    obsah: {
      kod: modul.kod,
      cislo: modul.poradie,
      nazov: modul.nazov,
      skupina: modul.skupina,
      sekcie: vystup,
      sumy: sumy(v, sadzba),
      poznamky: modul.poznamky.map((t) => t.trim()).filter((t) => t !== ''),
      termin: textTerminu(modul.termin),
      splatky: v.splatky.splatky.map((s) => ({ podiel: s.podiel, udalost: s.udalost, suma: s.suma })),
    },
    upozornenia,
  }
}

export type VstupPonuky = {
  rozpocet: Rozpocet
  /** výsledok enginu pre `rozpocet` (ak chýba, vypočíta sa s `platitelDph`) */
  vysledok?: VysledokZakazky
  /** firma, ktorá ponuku vystavuje, je platiteľ DPH (kolo k10; predvolene áno) – iba keď `vysledok` chýba */
  platitelDph?: boolean
  hlavicka: HlavickaPonuky
  /** texty ponuky z Nastavení (úvod, záver); vynechané = bez textov */
  texty?: TextyPonukyPreKlienta
}

/** Texty do ponuky: orezané, zjednotené konce riadkov. */
function textyPonuky(t: TextyPonukyPreKlienta | undefined): TextyPonukyPreKlienta {
  const cisty = (x: string | undefined) => (x ?? '').replace(/\r\n?/g, '\n').trim()
  return { uvod: cisty(t?.uvod), zaver: cisty(t?.zaver) }
}

function vysledokPre(vstup: VstupPonuky): VysledokZakazky {
  return vstup.vysledok ?? vypocitajZakazku(vstup.rozpocet, { platitelDph: vstup.platitelDph ?? true })
}

const poradeneModuly = (r: Rozpocet) => [...r.moduly].sort((a, b) => a.poradie - b.poradie)

/** Náhľad pre klienta jedného modulu (aj vypnutého); null = modul v rozpočte nie je. */
export function zostavModulPreKlienta(vstup: VstupPonuky, kod: string): ModulPreKlienta | null {
  const modul = vstup.rozpocet.moduly.find((m) => m.kod === kod)
  const vysledok = vysledokPre(vstup)
  const v = vysledok.moduly[kod]
  if (!modul || !v) return null
  const { obsah, upozornenia } = zostavObsah(modul, v, vysledok.sadzbaDph)
  return {
    ...obsah,
    hlavicka: vstup.hlavicka,
    platitelDph: vysledok.platitelDph,
    prenesenieDanovejPovinnosti: vysledok.prenesenieDanovejPovinnosti,
    upozornenia,
  }
}

const rozdiel = (ciel: string, casti: string[]): string | null => {
  const r = casti.reduce((s, x) => s.minus(d(x)), d(ciel))
  return r.isZero() ? null : centy(r)
}

/**
 * Ponuka pre klienta (PDF): celá zákazka (zhrnutie + zapnuté moduly, ktoré majú čo ukázať) alebo jeden modul
 * (`moznosti.modul`, bez zhrnutia). Neznámy modul → null.
 */
export function zostavPonuku(vstup: VstupPonuky, moznosti: { modul?: string } = {}): PonukaPreKlienta | null {
  const vysledok = vysledokPre(vstup)
  const sadzba = vysledok.sadzbaDph
  const zaklad = {
    hlavicka: vstup.hlavicka,
    texty: textyPonuky(vstup.texty),
    platitelDph: vysledok.platitelDph,
    prenesenieDanovejPovinnosti: vysledok.prenesenieDanovejPovinnosti,
  }

  if (moznosti.modul !== undefined) {
    const modul = vstup.rozpocet.moduly.find((m) => m.kod === moznosti.modul)
    const v = vysledok.moduly[moznosti.modul]
    if (!modul || !v) return null
    return { ...zaklad, zhrnutie: null, moduly: [zostavObsah(modul, v, sadzba).obsah] }
  }

  const moduly = poradeneModuly(vstup.rozpocet)
    .filter((m) => m.zapnuty)
    .map((m) => zostavObsah(m, vysledok.moduly[m.kod] as VysledokModulu, sadzba).obsah)
    .filter((m) => m.sekcie.length > 0)
  const riadok = (m: ObsahModulu): RiadokZhrnutia => ({
    cislo: m.cislo,
    kod: m.kod,
    nazov: m.nazov,
    skupina: m.skupina,
    suma: m.sumy.zaklad,
  })
  const bezRezie = moduly.filter((m) => m.skupina !== 'rezia').map(riadok)
  const rezia = moduly.filter((m) => m.skupina === 'rezia').map(riadok)
  const spoluBezRezie = vysledok.bezRezie.predaj.zaokruhlene
  const zhrnutie: ZhrnutiePonuky = {
    moduly: bezRezie,
    spoluBezRezie,
    zaokruhlenieModulov: rozdiel(
      spoluBezRezie,
      bezRezie.map((r) => r.suma),
    ),
    rezia,
    zaokruhlenieCelku: rozdiel(vysledok.dph.zaklad, [spoluBezRezie, ...rezia.map((r) => r.suma)]),
    sumy: sumy(vysledok, sadzba),
  }
  return { ...zaklad, zhrnutie, moduly }
}
