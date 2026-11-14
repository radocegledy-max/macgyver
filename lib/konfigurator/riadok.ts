/**
 * Stav riadku mriežky a detailu položky – čisté mapovanie položky a výsledku enginu na štítky, triedy a texty
 * (Main:1754–1809, rozbor §3.3.4 a §3.3.6). Komponenty nič nepočítajú: hodnoty sú z enginu, tu sa iba formátujú.
 *
 * Stavy riadku (Handoff:187): naviazaný ↔, ručne prepísaný s „vrátiť väzbu“, vlastná prirážka, pevná cena,
 * cenník − rabat, bez ceny s „Doplniť cenu“, mimo súčtu (ANALYZA E1), zvýraznený čipom výmery.
 */
import type { Cislo, Polozka, VysledokPolozky } from '@/lib/kalkulacia'
import { eur, fpr, fq, mjL, NB, pct, plural, prirazkaVPoli } from '@/lib/kalkulacia'
import { udajePolozky, type UdajPolozky } from './udaje'

export type DruhStitku =
  | 'vazba'
  | 'prepisane'
  | 'vratitVazbu'
  | 'vlastnaPrirazka'
  | 'pevnaCena'
  | 'cennik'
  | 'mimoSuctu'
  | 'zapocitat'
  | 'bezCeny'
  | 'doplnitCenu'

export type Stitok = {
  druh: DruhStitku
  text: string
  /** tlačidlo (akcia), inak štítok */
  tlacidlo: boolean
  trieda: string
}

/** Štítok pod názvom položky (Vzhľad B – `Chip`: 24 px, polomer 8 px, 12 px / 800). */
const CHIP = 'inline-flex min-h-6 items-center rounded-lg px-2 py-0.5 text-xs font-extrabold '
const CHIP_AKCENT = CHIP + 'bg-accent-soft text-accent-ink'
const CHIP_NEUTRALNY = CHIP + 'bg-card-2 text-ink-2'
/** „vrátiť väzbu ↔ …“; rovnaký tvar má „započítať do súčtu“ – tiché tlačidlo akcentom */
const TLACIDLO_VAZBY = 'inline-flex min-h-11 items-center rounded-xl px-2 text-[13px] font-bold text-accent-ink transition-colors duration-150 hover:bg-card-2'
/** „Doplniť cenu“ – vedľajšie tlačidlo (hlavné je na obrazovke iba jedno) */
const TLACIDLO_CENY = 'inline-flex min-h-11 items-center rounded-xl bg-card px-3.5 text-[13px] font-bold text-ink ramik-pola transition-colors duration-150 hover:bg-card-2'

/**
 * Štítky a akcie pod názvom položky v poradí dizajnu. `upravy` = false (iba na čítanie) → bez tlačidiel.
 * `nazovVymery(kod)` = názov výmery na obrazovke („Plocha stien“).
 */
export function stitkyRiadku(
  p: Polozka,
  v: VysledokPolozky,
  nazovVymery: (kod: string) => string,
  upravy: boolean,
): Stitok[] {
  const out: Stitok[] = []
  const stitok = (druh: DruhStitku, text: string, trieda: string) => out.push({ druh, text, tlacidlo: false, trieda })
  const tlacidlo = (druh: DruhStitku, text: string, trieda: string) => {
    if (upravy) out.push({ druh, text, tlacidlo: true, trieda })
  }
  if (p.vazba !== null && v.naviazana) stitok('vazba', '↔ ' + nazovVymery(p.vazba), CHIP_AKCENT)
  if (p.vazba !== null && p.vazbaPrerusena) {
    stitok('prepisane', 'ručne prepísané', CHIP_NEUTRALNY)
    tlacidlo('vratitVazbu', 'vrátiť väzbu ↔ ' + nazovVymery(p.vazba), TLACIDLO_VAZBY)
  }
  if (p.rezim === 'own') stitok('vlastnaPrirazka', 'vlastná prirážka ' + pct(p.vlastnaPrirazka), CHIP_NEUTRALNY)
  if (p.rezim === 'fixed') stitok('pevnaCena', 'pevná predajná cena', CHIP_NEUTRALNY)
  if (p.rezim === 'list') stitok('cennik', 'cenník − rabat ' + pct(p.rabat ?? '0'), CHIP_NEUTRALNY)
  if (!p.zapocitana) {
    // ANALYZA E1 – dizajn stav nemá; poskladané z neutrálneho štítku a tlačidla v tvare „vrátiť väzbu“
    stitok('mimoSuctu', 'mimo súčtu', CHIP_NEUTRALNY)
    tlacidlo('zapocitat', 'započítať do súčtu', TLACIDLO_VAZBY)
  }
  if (v.bezCeny) {
    stitok('bezCeny', 'bez ceny', CHIP + 'bg-warn-soft text-warn-ink')
    tlacidlo('doplnitCenu', 'Doplniť cenu', TLACIDLO_CENY)
  }
  return out
}

/** Bunka mriežky Tabuľky (Vzhľad B: pole 44 px, polomer 10 px, číslo vpravo tabulárnymi číslicami). */
const BUNKA = 'h-11 w-full min-w-0 rounded-xl px-2.5 text-right text-[14px] font-semibold num '
/** pole, ktoré sa píše (biela plocha, rámik poľa) */
const POLE = 'bg-card ramik-pola'

export type VzhladRiadku = {
  /** plocha riadku: bez ceny `bg-warn-soft`, zvýraznený čipom výmery `bg-accent-soft`, inak žiadna */
  riadok: string
  mnozstvo: string
  nakup: string
  predaj: string
  /** v režime cenník − rabat je nákup vypočítaný (iba na čítanie) */
  nakupVypocitany: boolean
  /** hodnota „Spolu“ sa nezapočítava (mimo súčtu) */
  spoluMimoSuctu: boolean
}

/**
 * Triedy riadku Tabuľky a jeho buniek (Vzhľad B): polia na písanie biele s rámikom; naviazané množstvo akcentovou
 * plochou; nákup bez ceny s jantárovým obrysom, vypočítaný (cenník − rabat) bez rámika; predaj zdedený z prirážky
 * jemným rámikom (prepísanie z neho spraví pevnú cenu), pevný predaj tučne. `zvyrazneny` = riadok zvýraznený čipom výmery.
 */
export function vzhladRiadku(p: Polozka, v: VysledokPolozky, zvyrazneny: boolean): VzhladRiadku {
  return {
    riadok: v.bezCeny ? 'bg-warn-soft' : zvyrazneny ? 'bg-accent-soft' : '',
    mnozstvo: BUNKA + (v.naviazana ? 'bg-accent-soft font-bold text-accent-ink' : POLE),
    nakup: BUNKA + (p.rezim === 'list' ? 'bg-transparent text-ink-2' : p.nakupMj === null ? 'bg-card ring-2 ring-inset ring-warn' : POLE),
    predaj: BUNKA + (p.rezim === 'inherit' ? 'bg-transparent ring-1 ring-inset ring-line' : POLE + ' font-bold'),
    nakupVypocitany: p.rezim === 'list',
    spoluMimoSuctu: !p.zapocitana,
  }
}

export type HodnotyRiadku = { mnozstvo: string; mj: string; nakup: string; predaj: string; spolu: string }

/** Zobrazené hodnoty riadku (Main:1762–1783). */
export function hodnotyRiadku(p: Polozka, v: VysledokPolozky): HodnotyRiadku {
  return {
    mnozstvo: fq(v.mnozstvo, p.mj),
    mj: mjL(p.mj),
    nakup: fpr(v.nakupMj),
    predaj: fpr(v.predajMj),
    spolu: v.bezCeny ? '—' : eur(v.predaj),
  }
}

export type UdajeRiadku = {
  /** krátke polia v poradí hárku („Miestnosť 1.02 · Výrobca RAKO · Rozmer (mm) 600 x 600“) */
  kratke: UdajPolozky[]
  /** materiál / popis na vlastnom riadku (orezaný na 2 riadky, celý v detaile); null = bez popisu */
  popis: string | null
}

/**
 * Ďalšie údaje položky pod názvom v riadku (R54): vyplnené polia modulu (`udajePolozky`) – krátke v jednom tichom
 * riadku, popis zvlášť. Položka bez údajov → prázdne (riadok ostane ako bez nich).
 */
export function udajeRiadku(kod: string, udaje: Readonly<Record<string, string>>): UdajeRiadku {
  const vsetky = udajePolozky(kod, udaje)
  return { kratke: vsetky.filter((u) => u.pole !== 'popis'), popis: vsetky.find((u) => u.pole === 'popis')?.hodnota ?? null }
}

/** Veta o väzbe v detaile (Main:1808). */
export function infoVazby(p: Polozka, v: VysledokPolozky, nazovVymery: (kod: string) => string): string {
  if (p.vazba !== null && v.naviazana) {
    return `Množstvo je naviazané na výmeru „${nazovVymery(p.vazba)}“. Prepísaním množstva sa väzba preruší.`
  }
  if (p.vazba !== null) return `Množstvo je ručne prepísané. Pôvodná väzba: „${nazovVymery(p.vazba)}“.`
  return 'Množstvo nie je naviazané na výmeru.'
}

// ---------------------------------------------------------------------------------------------------------------
// Editor režimu ceny (Main:1795–1805)
// ---------------------------------------------------------------------------------------------------------------

export type RezimEditora = 'prirazka' | 'fixed' | 'list'

export function rezimEditora(p: Polozka): RezimEditora {
  return p.rezim === 'fixed' || p.rezim === 'list' ? p.rezim : 'prirazka'
}

export type PoleEditora = {
  popis: string
  /** kľúč bunky (`zapisBunku`); vypočítané polia `x1`–`x3` sa nezapisujú */
  kluc: string
  hodnota: string
  jednotka: '€' | '%'
  vypocitane: boolean
}

/** Tri polia editora podľa režimu: nákup + prirážka, pevná predajná, cenník − rabat. */
export function poliaEditora(p: Polozka, v: VysledokPolozky, prirazkaModulu: Cislo): PoleEditora[] {
  const pole = (popis: string, kluc: string, hodnota: string, jednotka: '€' | '%', vypocitane = false): PoleEditora => ({
    popis,
    kluc: `${kluc}:${p.id}`,
    hodnota,
    jednotka,
    vypocitane,
  })
  switch (rezimEditora(p)) {
    case 'prirazka': {
      const vlastna = p.rezim === 'own'
      const prirazka = vlastna ? p.vlastnaPrirazka : prirazkaModulu
      return [
        pole('Nákup / MJ', 'c', fpr(v.nakupMj), '€'),
        pole(vlastna ? 'Vlastná prirážka' : 'Prirážka (zdedená z modulu)', 'om', prirazka === null ? '' : prirazkaVPoli(prirazka), '%'),
        pole('Predaj / MJ', 'x1', fpr(v.predajMj), '€', true),
      ]
    }
    case 'fixed':
      return [
        pole('Nákup / MJ', 'c', fpr(v.nakupMj), '€'),
        pole('Pevná predajná cena / MJ', 'fp', fpr(p.pevnaCena), '€'),
        pole('Prirážka', 'x2', v.prirazka === null ? '' : prirazkaVPoli(v.prirazka), '%', true),
      ]
    case 'list':
      return [
        pole('Cenníková cena / MJ', 'lp', fpr(p.cennikovaCena), '€'),
        pole('Rabat', 'rb', prirazkaVPoli(p.rabat ?? '0'), '%'),
        pole('Nákup / MJ', 'x3', fpr(v.nakupMj), '€', true),
      ]
  }
}

/** „Prirážka = zisk / náklad“, „Marža = zisk / predaj“, „Zisk na položke“ (Main:1804–1805); „—“ bez ceny. */
export function ukazovateleDetailu(v: VysledokPolozky): { prirazka: string; marza: string; zisk: string } {
  const ok = !v.bezCeny && v.prirazka !== null && v.marza !== null
  return { prirazka: ok ? pct(v.prirazka) : '—', marza: ok ? pct(v.marza) : '—', zisk: v.bezCeny ? '—' : eur(v.zisk) }
}

// ---------------------------------------------------------------------------------------------------------------
// Počty
// ---------------------------------------------------------------------------------------------------------------

/** „4 položky bez ceny“ (Main:1731). */
export function textBezCeny(pocet: number): string {
  return plural(pocet, 'položka', 'položky', 'položiek') + ' bez ceny'
}

/** „3 bez ceny“ – štítok hlavičky sekcie (Main:1813). */
export function stitokBezCeny(pocet: number): string {
  return pocet + NB + 'bez ceny'
}

/** Ďalšia položka bez ceny v poradí modulu (`nextMiss`, Main:1671): index cyklicky. */
export function dalsiaBezCeny(idsBezCeny: readonly string[], index: number): { id: string; dalsiIndex: number } | null {
  if (idsBezCeny.length === 0) return null
  const i = ((index % idsBezCeny.length) + idsBezCeny.length) % idsBezCeny.length
  return { id: idsBezCeny[i] as string, dalsiIndex: i + 1 }
}
