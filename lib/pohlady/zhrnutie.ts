/**
 * Pohľad Zhrnutia (Main:670–739, `pageVals` Main:1443–1456, rozbor §3.4): výsledok enginu → hodnoty pre
 * SummaryStats, GroupDonut, ModuleTable a ShareBar.
 *
 * Čistá funkcia bez Reactu (beží v klientovi z obchodu rozpočtu – zmena v Stavbe sa v Zhrnutí prejaví hneď).
 * Sumy a podiely sú z enginu ako desatinné reťazce; komponenty ich iba formátujú (`eur`, `pct`). Geometria grafu
 * (dĺžky oblúkov, šírky pruhov) je zobrazenie, nie peniaze – počíta sa tu, aby komponent nepočítal nič.
 */
import { d } from '@/lib/kalkulacia/desatinne'
import { eur, NB, parseNum, pct, plural, prirazkaVPoli } from '@/lib/kalkulacia/format'
import type { Cislo, Rozpocet, VysledokModulu, VysledokZakazky } from '@/lib/kalkulacia/typy'
import { MODULY, SKUPINY, TRASY, type ModulKatalog, type Skupina } from '@/lib/moduly'
import type { Operacia } from '@/lib/operacie'
import { upravRozpocet } from '@/lib/operacie/bunka'
import { naPresnost, vRozsahu } from '@/lib/operacie/cisla'
import { textSadzbyDph } from './rozcestnik'

/** Kód modulu réžie (číslo 18) – v Zhrnutí je zvlášť pod nadpisom „Režijné náklady“. */
export const CISLO_REZIE = 18

/** Polomer a obvod prstenca (Main:686: `r=46`, Main:1415: `2πr`), medzera medzi segmentmi 1,6 jednotky. */
export const POLOMER_PRSTENCA = 46
export const OBVOD_PRSTENCA = 2 * Math.PI * POLOMER_PRSTENCA
export const MEDZERA_PRSTENCA = 1.6

export type StatistikaZhrnutia = {
  popis: string
  hodnota: Cislo
  /** riadok pod sumou („17 modulov + režijné náklady“, „prirážka 19,2 % · marža 16,1 %“); prázdny = nič */
  pod: string
  zisk: boolean
}

export type SegmentPrstenca = {
  kluc: Skupina
  nazov: string
  predaj: Cislo
  podiel: Cislo | null
  /** dĺžka oblúka (atribút `data-donut`, cieľ animácie) */
  dlzka: string
  /** `stroke-dasharray` = „dĺžka zvyšok obvodu“ */
  dash: string
  /** `stroke-dashoffset` = −súčet predchádzajúcich podielov × obvod */
  posun: string
}

export type RiadokZhrnutia = {
  cislo: number
  kod: string
  nazov: string
  skupina: Skupina
  href: string
  naklad: Cislo
  predaj: Cislo
  zisk: Cislo
  /** prirážka modulu z enginu; null pri nulovom náklade („—“) */
  prirazka: Cislo | null
  /** podiel na predaji zákazky; vypnutý modul null */
  podiel: Cislo | null
  /** šírka výplne pruhu (ShareBar): „27.35%“ */
  sirka: string
  zapnuty: boolean
  /** „6 položiek mimo súčtu“ (ANALYZA E1) alebo „Vypnutý“; prázdne = nič */
  poznamka: string
  /** aria-label riadku: „3 Zdravotechnika, predaj 2 522,74 € bez DPH“ (Main:1444), prípadne s poznámkou */
  popis: string
}

export type PohladZhrnutia = {
  /** „23 %“; pri prenesení daňovej povinnosti „0 %“ (R21) */
  sadzbaDph: string
  /** sadzba zákazky v poli (bez prenesenia): „23“ */
  sadzbaVPoli: string
  prenesenie: boolean
  statistiky: StatistikaZhrnutia[]
  /** segmenty prstenca aj legenda (poradie skupín) */
  skupiny: SegmentPrstenca[]
  /** moduly 1–17 */
  moduly: RiadokZhrnutia[]
  /** réžia (18); null, ak ju rozpočet nemá */
  rezia: RiadokZhrnutia | null
  /** „Moduly 1 – 17 spolu bez DPH“ = zapnuté moduly bez réžie */
  modulySpolu: Cislo
  sucty: { bezDph: Cislo; dph: Cislo; sDph: Cislo; zisk: Cislo }
}

function popisModulu(m: ModulKatalog, v: VysledokModulu): string {
  const poznamka = poznamkaModulu(v)
  return `${m.cislo} ${m.nazov}, predaj ${eur(v.predaj.zaokruhlene)} bez DPH${poznamka ? `, ${poznamka}` : ''}`
}

function poznamkaModulu(v: VysledokModulu): string {
  if (!v.zapnuty) return 'Vypnutý'
  return v.mimoSuctu > 0 ? `${plural(v.mimoSuctu, 'položka', 'položky', 'položiek')} mimo súčtu` : ''
}

/** Šírka pruhu: predaj / najväčší predaj × 100 %, najmenej 1,5 % pri nenulovej sume (Main:1447). */
export function sirkaPruhu(predaj: Cislo, najviac: Cislo): string {
  const max = d(najviac)
  if (max.lte(0)) return '0.00%'
  const x = d(predaj)
  const sirka = x.div(max).times(100)
  return (x.gt(0) && sirka.lt(1.5) ? d('1.5') : sirka).toFixed(2) + '%'
}

/** Segmenty prstenca (Main:1452): dĺžka = podiel × obvod − medzera, posun = −súčet predchádzajúcich. */
export function segmentyPrstenca(podiely: readonly (Cislo | null)[]): { dlzka: string; dash: string; posun: string }[] {
  let doteraz = 0
  return podiely.map((p) => {
    const podiel = p === null ? 0 : Number(p)
    const dlzka = Math.max(0, podiel * OBVOD_PRSTENCA - MEDZERA_PRSTENCA)
    const segment = { dlzka: dlzka.toFixed(3), dash: `${dlzka.toFixed(3)} ${(OBVOD_PRSTENCA - dlzka).toFixed(3)}`, posun: (-doteraz).toFixed(3) }
    doteraz += podiel * OBVOD_PRSTENCA
    return segment
  })
}

/** „17 modulov + režijné náklady“ (Main:1450) – počet zapnutých modulov bez réžie, réžia iba ak je zapnutá. */
export function textPoctuModulov(pocetBezRezie: number, reziaZapnuta: boolean): string {
  return plural(pocetBezRezie, 'modul', 'moduly', 'modulov') + (reziaZapnuta ? ' + režijné náklady' : '')
}

/**
 * @param vysledok výsledok enginu pre celú zákazku
 * @param sadzbaZakazky sadzba DPH zákazky z rozpočtu („0.23“) – pri prenesení daňovej povinnosti engine počíta s 0,
 *   pole sadzby však ukazuje sadzbu zákazky
 */
export function pohladZhrnutia(vysledok: VysledokZakazky, sadzbaZakazky: Cislo): PohladZhrnutia {
  const riadky: { m: ModulKatalog; v: VysledokModulu }[] = []
  for (const m of MODULY) {
    const v = vysledok.moduly[m.kod]
    if (v) riadky.push({ m, v })
  }
  const najviac = riadky.reduce((max, { v }) => (v.zapnuty && d(v.predaj.zaokruhlene).gt(max) ? d(v.predaj.zaokruhlene) : max), d('0'))
  const riadok = ({ m, v }: { m: ModulKatalog; v: VysledokModulu }): RiadokZhrnutia => ({
    cislo: m.cislo,
    kod: m.kod,
    nazov: m.nazov,
    skupina: m.skupina,
    href: TRASY.modul(m.kod),
    naklad: v.naklad.zaokruhlene,
    predaj: v.predaj.zaokruhlene,
    zisk: v.zisk.zaokruhlene,
    prirazka: v.prirazka,
    podiel: vysledok.podielyModulov[m.kod] ?? null,
    sirka: v.zapnuty ? sirkaPruhu(v.predaj.zaokruhlene, najviac.toFixed()) : '0.00%',
    zapnuty: v.zapnuty,
    poznamka: poznamkaModulu(v),
    popis: popisModulu(m, v),
  })
  const moduly = riadky.filter((r) => r.m.cislo !== CISLO_REZIE).map(riadok)
  const rezia = riadky.find((r) => r.m.cislo === CISLO_REZIE)
  const pocetBezRezie = moduly.filter((r) => r.zapnuty).length

  const sadzbaDph = textSadzbyDph(vysledok.sadzbaDph)
  const statistiky: StatistikaZhrnutia[] = [
    { popis: 'Spolu bez DPH', hodnota: vysledok.dph.zaklad, pod: textPoctuModulov(pocetBezRezie, rezia?.v.zapnuty ?? false), zisk: false },
    {
      popis: `DPH ${sadzbaDph}`,
      hodnota: vysledok.dph.dph,
      pod: vysledok.prenesenieDanovejPovinnosti ? 'prenesenie daňovej povinnosti' : '',
      zisk: false,
    },
    { popis: 'Spolu s DPH', hodnota: vysledok.dph.sDph, pod: '', zisk: false },
    { popis: 'Zisk', hodnota: vysledok.zisk.zaokruhlene, pod: `prirážka ${pct(vysledok.prirazka)} · marža ${pct(vysledok.marza)}`, zisk: true },
  ]

  const geometria = segmentyPrstenca(SKUPINY.map((s) => vysledok.skupiny[s.kluc].podiel))
  const skupiny = SKUPINY.map((s, i): SegmentPrstenca => {
    const g = geometria[i] as (typeof geometria)[number]
    return { kluc: s.kluc, nazov: s.nazov, predaj: vysledok.skupiny[s.kluc].predaj.zaokruhlene, podiel: vysledok.skupiny[s.kluc].podiel, ...g }
  })

  return {
    sadzbaDph,
    sadzbaVPoli: prirazkaVPoli(sadzbaZakazky),
    prenesenie: vysledok.prenesenieDanovejPovinnosti,
    statistiky,
    skupiny,
    moduly,
    rezia: rezia ? riadok(rezia) : null,
    modulySpolu: vysledok.bezRezie.predaj.zaokruhlene,
    sucty: { bezDph: vysledok.dph.zaklad, dph: vysledok.dph.dph, sDph: vysledok.dph.sDph, zisk: vysledok.zisk.zaokruhlene },
  }
}

/** Text poznámky pri prenesení daňovej povinnosti (R21). */
export const POZNAMKA_PRENESENIA = `Prenesenie daňovej povinnosti podľa §${NB}69 ods.${NB}12 písm.${NB}j) zákona č.${NB}222/2004 Z.${NB}z. o${NB}DPH – daň odvedie odberateľ.`

// ---------------------------------------------------------------------------------------------------------------
// Nastavenie DPH zákazky (R21) – pole sadzby v % a prepínač prenesenia → operácia `rozpocet.uprav`
// ---------------------------------------------------------------------------------------------------------------

export type ZmenaSadzby = { ok: true; operacie: Operacia[] } | { ok: false; chyba: string }

/**
 * Text poľa „Sadzba DPH“ v percentách („23“, „20 %“, „19,5“) → operácie. Prázdne alebo neplatné číslo, zápor
 * a viac ako 100 % je chyba so slovenskou hláškou; rovnaká sadzba = žiadna operácia.
 */
export function zmenaSadzby(rozpocet: Rozpocet, text: string): ZmenaSadzby {
  const num = parseNum(text)
  if (num === null) return { ok: false, chyba: 'Sadzba DPH musí byť číslo v percentách, napr. „23“.' }
  const sadzba = naPresnost(d(num).div(100).toFixed(), 'sadzbaDph')
  if (d(num).isNeg() || !vRozsahu(sadzba, 'sadzbaDph')) return { ok: false, chyba: 'Sadzba DPH musí byť od 0 do 100 %.' }
  return { ok: true, operacie: upravRozpocet(rozpocet, { sadzbaDph: sadzba }) }
}

/** Prepínač „Prenesenie daňovej povinnosti“ → operácie (rovnaký stav = žiadna operácia). */
export function zmenaPrenesenia(rozpocet: Rozpocet, zapnute: boolean): Operacia[] {
  return upravRozpocet(rozpocet, { prenesenieDanovejPovinnosti: zapnute })
}
