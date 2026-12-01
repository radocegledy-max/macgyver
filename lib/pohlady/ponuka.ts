/**
 * Obrazovka Ponuka (krok 4, Koncept 3 §4.5): čo ponuka obsahuje (konfigurátory s položkami v poradí modulov,
 * predaj a – pod prepínačom interných údajov – náklad, zisk a prirážka), súčty, kontrola pred odoslaním a nastavenie
 * DPH zákazky (presunuté zo Zhrnutia). Čisté funkcie bez Reactu – všetky sumy sú z enginu (`VysledokZakazky`), tu sa
 * iba vyberajú a skladajú texty. Adresy exportov na jednom mieste.
 */
import { d } from '@/lib/kalkulacia/desatinne'
import { fpr, NB, parseNum, plural, prirazkaVPoli } from '@/lib/kalkulacia/format'
import { zaokruhlenieSuctu, type Cislo, type Rozpocet, type VysledokZakazky } from '@/lib/kalkulacia'
import { TERMIN_DOHODOU, textTerminu } from '@/lib/klient/zostav'
import { textDph } from '@/lib/klient/zobrazenie'
import { jeDynamicky, skokNaPolozku, type KonfiguratoryZakazky, type SkokNaPolozku } from '@/lib/konfigurator/ciel'
import type { NacitanieCien } from '@/lib/konfigurator/dynamicky/ceny'
import { chybaNakup as chybaNakupRiadku, vetaChybaNakup } from '@/lib/konfigurator/riadok'
import { cisloNaDveMiesta, TRASY } from '@/lib/moduly'
import type { Operacia } from '@/lib/operacie'
import { upravRozpocet } from '@/lib/operacie/bunka'
import { naPresnost, vRozsahu } from '@/lib/operacie/cisla'
import { formatujCas } from '@/lib/store/texty'
import { trasaKonfiguratora } from './sprava'
import { rozdielEur, type StavIcDphKlienta } from './zakazky'

// ---------------------------------------------------------------------------------------------------------------
// Adresy exportov (app/api/export) a obrazoviek
// ---------------------------------------------------------------------------------------------------------------

/** PDF ponuky aktívnej verzie; s kódom modulu ponuka jedného konfigurátora. */
export function adresaPdf(modul?: string): string {
  return modul ? `/api/export/pdf?modul=${encodeURIComponent(modul)}` : '/api/export/pdf'
}

/** PDF ponuky konkrétnej (odoslanej) verzie – vydané ponuky. */
export function adresaPdfVerzie(verziaId: string): string {
  return `/api/export/pdf?verzia=${encodeURIComponent(verziaId)}`
}

/** Interný rozpočet XLSX aktívnej verzie (s nákupom a prirážkami – iba Admin a Rozpočtár). */
export const ADRESA_XLSX = '/api/export/xlsx'

/** Náhľad ponuky pre klienta (jediný náhľad v aplikácii) – podstránka Ponuky. */
export const ADRESA_NAHLADU = `${TRASY.ponuka}?nahlad=1`

/** Tabuľka konfigurátora (vedľajší pohľad skladania, Koncept 3 §4.4). */
export function adresaTabulky(kod: string): string {
  return `${TRASY.modul(kod)}?pohlad=tabulka`
}

// ---------------------------------------------------------------------------------------------------------------
// Obsah ponuky
// ---------------------------------------------------------------------------------------------------------------

export type RiadokObsahu = {
  kod: string
  cislo: number
  nazov: string
  /** v ponuke = modul je zapnutý (vstupuje do súčtov aj do PDF) */
  vPonuke: boolean
  /** predaj bez DPH modulu z enginu (aj pri vypnutom – vidno, čo by pribudlo) */
  predaj: Cislo
  /** interné údaje (iba pod prepínačom „Zobraziť náklad a zisk“, klient ich nikdy nedostane) */
  naklad: Cislo
  zisk: Cislo
  /** prirážka konfigurátora z enginu (predaj / náklad); null pri nulovom náklade */
  prirazka: Cislo | null
  /** nastavená prirážka modulu (posuvník v dialógu prirážky) */
  prirazkaModulu: Cislo
  pocetPoloziek: number
  /** položky mimo súčtu (ANALYZA E1) */
  mimoSuctu: number
  /** konfigurátor nemá čo ukázať klientovi (žiadna položka) – do PDF nepôjde ani zapnutý; na obrazovke sa nevypisuje */
  prazdny: boolean
}

/**
 * Kam vedie oprava nálezu kontroly:
 * - `upozornenie` – prvá položka bez ceny alebo bez množstva v konfigurátore (skok `upozornenie`, focus do Množstva,
 *   ak chýba, inak do Nákup / MJ – doterajšie „Doplniť“);
 * - `polozka` – prvá položka s iným upozornením enginu (prirážka pod minimom, väzba na výmeru, mimo súčtu);
 * - `splatky` – súčet splátok ≠ 100 % (platobné podmienky sú v Textoch ponuky na tejto obrazovke);
 * - `prirazka` – prirážka konfigurátora pod minimom (dialóg prirážky na tejto obrazovke);
 * - `modul` – iné upozornenie celého konfigurátora (otvorí jeho skladanie).
 */
export type CielBrzdy = 'upozornenie' | 'polozka' | 'splatky' | 'prirazka' | 'modul'

export type Brzda = {
  kod: string
  cislo: number
  nazov: string
  /**
   * „4 položky bez ceny“, „6 položiek bez ceny · 36 bez množstva“; konfigurátor bez nich, no s inými upozorneniami
   * enginu (súčet splátok, prirážka pod minimom, väzba na výmeru, mimo súčtu): text jediného upozornenia alebo
   * „2 upozornenia“
   */
  text: string
  /**
   * prvá položka s problémom v poradí modulu (bez ceny alebo bez množstva; pri iných upozorneniach prvá dotknutá
   * položka); null = otvoriť modul
   */
  polozkaId: string | null
  /** prvá položka je bez ceny (skok dá fokus do Nákup / MJ, inak do Množstva) */
  bezCeny: boolean
  /** jediné, čo konfigurátor brzdí, sú ceny „príklad“ – klient v PDF žiadny chýbajúci údaj neuvidí */
  ibaPriklad: boolean
  /** iné upozornenie než bez ceny / bez množstva – akcia „Skontrolovať“ namiesto „Doplniť“ */
  ine: boolean
  ciel: CielBrzdy
}

export type SuctyPonuky = {
  /**
   * firma zákazky je platiteľ DPH (kolo k10; odoslaná verzia podľa snímky); false = jedna suma „Spolu“ (= `bezDph`),
   * namiesto DPH a „Zmeniť“ veta „<Firma> nie je platiteľ DPH – ponuka je bez DPH.“
   */
  platitelDph: boolean
  bezDph: Cislo
  /**
   * riadok „Zaokrúhlenie“ nad Spolu (kolo k19 B1): súčet z enginu mínus sumy konfigurátorov v ponuke (každá na centy) –
   * zákazka je zaokrúhlený súčet nezaokrúhlených konfigurátorov, môže sa líšiť o cent; null = nula (riadok nie je).
   * Ten istý rozdiel ako riadky „Zaokrúhlenie“ Náhľadu a PDF (tam rozdelený na konfigurátory a réžiu).
   */
  zaokruhlenie: Cislo | null
  dph: Cislo
  sDph: Cislo
  /** „DPH 23 %“ (pri prenesení daňovej povinnosti „DPH 0 %“) */
  textDph: string
  prenesenie: boolean
  /** interné údaje celku */
  zisk: Cislo
  prirazka: Cislo | null
  marza: Cislo | null
}

export type ObsahPonuky = {
  /** všetky konfigurátory zákazky v poradí modulov (aj réžia – skupiny sa už nezobrazujú) */
  riadky: RiadokObsahu[]
  /** zapnuté konfigurátory s položkami – riadky zoznamu ponuky */
  vPonuke: RiadokObsahu[]
  /** vypnuté konfigurátory s položkami – tichý riadok „Vypnuté konfigurátory (N)“ s možnosťou zapnúť (kolo k23 a-C5) */
  vypnute: RiadokObsahu[]
  sucty: SuctyPonuky
  /**
   * upozornenia, ktoré brzdia ponuku – iba moduly v ponuke: bez ceny / bez množstva, inak ostatné upozornenia modulu
   * (kontrola „čo treba doriešiť“, ktorá bola kedysi na rozcestníku – Koncept 2 §7.1)
   */
  brzdy: Brzda[]
}

/**
 * Položka so zadanou predajnou cenou, ktorej chýba nákup (kolo k23 R5 – a-A1): engine ju ráta ako bez ceny (riadok bez
 * nákupu nemá zisk a do súčtu nevstupuje – výpočet sa nemení), predaj / MJ však má. To isté pravidlo a slová ako štítok
 * riadku (`lib/konfigurator/riadok.ts` – jeden zdroj, fáza C k23).
 */
export function chybaNakup(v: Pick<VysledokZakazky['moduly'][string]['polozky'][string], 'bezCeny' | 'predajMj' | 'nakupMj'> | undefined): boolean {
  return v !== undefined && chybaNakupRiadku(v)
}

export { vetaChybaNakup }

/** Kam vedie oprava iných upozornení modulu: dotknutá položka, inak miesto, kde sa ten údaj mení. */
function cielInych(ine: VysledokZakazky['moduly'][string]['upozornenia'], polozkaId: string | null): CielBrzdy {
  if (polozkaId) return 'polozka'
  if (ine.some((u) => u.kod === 'sucetSplatok')) return 'splatky'
  if (ine.some((u) => u.kod === 'prirazkaModuluPodMinimom')) return 'prirazka'
  return 'modul'
}

/** Najviac názvov nových položiek bez ceny v bode Kontroly (ďalšie „a ďalšie N“). */
const NAJVIAC_NOVYCH = 3

/**
 * Položky bez ceny pridané v tejto zákazke v module s pôvodnými položkami (kolo k24 a-B2): riadky konfigurátora
 * (`konfigKluc` – dlaždice aj vlastné položky) bez ceny – „2 nové bez ceny – Kurenársky materiál, Zrkadlo Float s
 * opracovaním“ a počet pôvodných bez ceny. Riadok so zadaným predajom bez nákupu
 * (`chybaNakup`) sa ráta zvlášť ako doteraz. Modul bez pôvodných položiek alebo bez nových bez ceny = null (text ostáva
 * „N položiek bez ceny“).
 */
function novePolozkyBezCeny(
  m: Pick<Rozpocet['moduly'][number], 'polozky'>,
  r: Pick<VysledokZakazky['moduly'][string], 'polozky' | 'poradiePoloziek'>,
): { text: string; povodnych: number } | null {
  const podlaId = new Map(m.polozky.map((p) => [p.id, p]))
  if (!m.polozky.some((p) => p.konfigKluc === null)) return null
  const bez = r.poradiePoloziek.filter((id) => r.polozky[id]?.bezCeny === true && !chybaNakup(r.polozky[id]))
  const nove = bez.filter((id) => (podlaId.get(id)?.konfigKluc ?? null) !== null)
  if (nove.length === 0) return null
  const nazvy = [...new Set(nove.map((id) => podlaId.get(id)?.predmet.trim() || '(bez názvu)'))]
  const zoznam = nazvy.length <= NAJVIAC_NOVYCH ? nazvy.join(', ') : `${nazvy.slice(0, NAJVIAC_NOVYCH).join(', ')} a ${plural(nazvy.length - NAJVIAC_NOVYCH, 'ďalšia', 'ďalšie', 'ďalších')}`
  return { text: `${plural(nove.length, 'nová', 'nové', 'nových')} bez ceny – ${zoznam}`, povodnych: bez.length - nove.length }
}

/** Obsah ponuky z rozpočtu a výsledku enginu (živý obchod na klientovi alebo server). */
export function obsahPonuky(rozpocet: Pick<Rozpocet, 'moduly'>, v: VysledokZakazky): ObsahPonuky {
  const poradie = [...rozpocet.moduly].sort((a, b) => a.poradie - b.poradie)
  const riadky: RiadokObsahu[] = poradie.map((m) => {
    const r = v.moduly[m.kod]
    return {
      kod: m.kod,
      cislo: m.poradie,
      nazov: m.nazov,
      vPonuke: m.zapnuty,
      predaj: r?.predaj.zaokruhlene ?? '0',
      naklad: r?.naklad.zaokruhlene ?? '0',
      zisk: r?.zisk.zaokruhlene ?? '0',
      prirazka: r ? r.prirazka : null,
      prirazkaModulu: m.prirazka,
      pocetPoloziek: r?.pocetPoloziek ?? 0,
      mimoSuctu: r?.mimoSuctu ?? 0,
      prazdny: (r?.pocetPoloziek ?? 0) === 0,
    }
  })
  const brzdy: Brzda[] = []
  for (const m of poradie) {
    const r = v.moduly[m.kod]
    if (!m.zapnuty || !r) continue
    if (r.bezCeny === 0 && r.bezMnozstva === 0) {
      // iné upozornenia enginu (súčet splátok, prirážka pod minimom, väzba na výmeru, mimo súčtu) – skok na prvú
      // dotknutú položku; upozornenie celého modulu sa opraví tam, kde sa ten údaj mení
      const ine = r.upozornenia
      if (ine.length === 0) continue
      const text = ine.length === 1 ? (ine[0] as (typeof ine)[number]).sprava : plural(ine.length, 'upozornenie', 'upozornenia', 'upozornení')
      const polozkaId = ine.find((u) => u.polozkaId)?.polozkaId ?? null
      const ibaPriklad = ine.every((u) => u.kod === 'cenaPriklad')
      brzdy.push({ kod: m.kod, cislo: m.poradie, nazov: m.nazov, text, polozkaId, bezCeny: false, ibaPriklad, ine: true, ciel: cielInych(ine, polozkaId) })
      continue
    }
    // položka so zadanou predajnou cenou bez nákupu (kolo k23 R5 – a-A1): engine ju ráta ako bez ceny a do súčtu ju nedá
    // (výpočet sa nemení) – Kontrola nepovie „bez ceny“ pri zadanej cene, povie, čo chýba
    const bezNakupu = Object.values(r.polozky).filter(chybaNakup).length
    const bezCeny = r.bezCeny - bezNakupu
    // kolo k24 (a-B2): v module s pôvodnými položkami sa bez ceny pridané v tejto zákazke (dlaždice, vlastné – riadky
    // konfigurátora) povedia zvlášť a menom – dve nové sa inak stratia medzi 46 pôvodnými
    const nove = novePolozkyBezCeny(m, r)
    const casti = [
      ...(nove ? [nove.text, nove.povodnych > 0 && `${plural(nove.povodnych, 'pôvodná', 'pôvodné', 'pôvodných')} bez ceny`] : [bezCeny > 0 && `${plural(bezCeny, 'položka', 'položky', 'položiek')} bez ceny`]),
      bezNakupu > 0 && vetaChybaNakup(bezNakupu),
      r.bezMnozstva > 0 && (r.bezCeny > 0 ? `${r.bezMnozstva} bez množstva` : `${plural(r.bezMnozstva, 'položka', 'položky', 'položiek')} bez množstva`),
    ].filter(Boolean)
    // skok na prvú položku bez ceny alebo bez množstva v poradí modulu (ako „Zostáva doriešiť“ na rozcestníku kedysi)
    const prva = r.poradiePoloziek.find((id) => r.polozky[id]?.bezCeny || r.polozky[id]?.bezMnozstva) ?? null
    brzdy.push({
      kod: m.kod,
      cislo: m.poradie,
      nazov: m.nazov,
      text: casti.join(' · '),
      polozkaId: prva,
      bezCeny: prva !== null && r.polozky[prva]?.bezCeny === true,
      ibaPriklad: false,
      ine: false,
      ciel: 'upozornenie',
    })
  }
  const neprazdne = riadky.filter((r) => !r.prazdny)
  const vPonuke = neprazdne.filter((r) => r.vPonuke)
  return {
    riadky,
    vPonuke,
    vypnute: neprazdne.filter((r) => !r.vPonuke),
    sucty: {
      platitelDph: v.platitelDph,
      bezDph: v.dph.zaklad,
      zaokruhlenie: zaokruhlenieSuctu(v.dph.zaklad, vPonuke.map((r) => r.predaj)),
      dph: v.dph.dph,
      sDph: v.dph.sDph,
      textDph: textDph(v.sadzbaDph),
      prenesenie: v.prenesenieDanovejPovinnosti,
      zisk: v.zisk.zaokruhlene,
      prirazka: v.prirazka,
      marza: v.marza,
    },
    brzdy,
  }
}

/**
 * Skok opravy nálezu kontroly na položku v **dynamickom konfigurátore** (docs/KONFIGURATOR-DYNAMICKY.md §6.5, cez
 * `cielPolozky`): prvá položka s problémom je
 * - generovaný riadok → konfigurátor na kroku výskytu, výskyt rozbalený, pri „bez ceny“ focus do poľa ceny;
 * - pôvodná položka → tabuľkový pohľad; pri „bez ceny / bez množstva“ ďalšia položka s upozornením od začiatku (focus
 *   do Množstva, ak chýba, inak do Nákup / MJ – prvá je práve táto položka), pri inom upozornení skok na riadok.
 * null = klasický konfigurátor alebo nález bez položky – ostáva doterajší skok obrazovky Ponuka.
 */
export function skokBrzdy(rozpocet: Rozpocet, b: Pick<Brzda, 'kod' | 'polozkaId' | 'bezCeny' | 'ciel'>, k: KonfiguratoryZakazky): SkokNaPolozku | null {
  if ((b.ciel !== 'upozornenie' && b.ciel !== 'polozka') || b.polozkaId === null) return null
  const m = rozpocet.moduly.find((x) => x.kod === b.kod)
  if (!m || !jeDynamicky(m, k)) return null
  const s = skokNaPolozku(rozpocet, b.kod, b.polozkaId, k, b.bezCeny ? { pole: 'cena' } : {})
  if (s?.druh === 'tabulka' && b.ciel === 'upozornenie') return { ...s, ziadost: { druh: 'upozornenie', odZaciatku: true } }
  return s
}

/** Prepínač „v ponuke“ = operácia `modul.uprav { zapnuty }` (Vrátiť zmenu, AuditLog, ukladanie ako v kroku 1). */
export function zmenaVPonuke(kod: string, vPonuke: boolean): Operacia[] {
  return [{ typ: 'modul.uprav', modul: kod, zmeny: { zapnuty: vPonuke } }]
}

/** „01 Stavba – práca“ – číslo a názov konfigurátora v riadkoch a hláškach. */
export function oznacenieKonfiguratora(r: Pick<RiadokObsahu, 'cislo' | 'nazov'>): string {
  return `${cisloNaDveMiesta(r.cislo)} ${r.nazov}`
}

/** Tichý riadok pod názvom konfigurátora: „8 položiek“, „12 položiek · 6 mimo súčtu“. */
export function popisRiadku(r: Pick<RiadokObsahu, 'pocetPoloziek' | 'mimoSuctu'>): string {
  const pocet = plural(r.pocetPoloziek, 'položka', 'položky', 'položiek')
  return r.mimoSuctu > 0 ? `${pocet} · ${r.mimoSuctu}${NB}mimo súčtu` : pocet
}

/**
 * Riadok súčtu modulov v zhrnutí náhľadu (ako PDF): „Moduly 1 – 17 spolu bez DPH“, „Modul 3 spolu bez DPH“; firma,
 * ktorá nie je platiteľ DPH (kolo k10), bez „bez DPH“ – „Moduly 1 – 17 spolu“.
 */
export function popisModulovPonuky(cisla: readonly number[], platitelDph = true): string {
  const dph = platitelDph ? ' bez DPH' : ''
  if (cisla.length === 1) return `Modul ${cisla[0]} spolu${dph}`
  return `Moduly ${Math.min(...cisla)} – ${Math.max(...cisla)} spolu${dph}`
}

// ---------------------------------------------------------------------------------------------------------------
// Ceny v zákazke (kolo k23 R7 – b-B2, b-C1): bod Kontroly a oznam po načítaní dnešných cien
// ---------------------------------------------------------------------------------------------------------------

/**
 * Bod Kontroly pred odoslaním (rozpracovaná verzia): „3 položky majú v cenníku inú cenu (+548,18 €).“ · Načítať všetky
 * (`nacitanieCien` – jedna zmena s Vrátiť); bez zmeny predaja, no s cenou „príklad“, ktorú cenník potvrdil, „… má
 * v cenníku už skutočnú cenu namiesto „príklad“.“. Nič = null.
 */
export function nalezCien(n: Pick<NacitanieCien, 'operacie' | 'pocet' | 'rozdiel' | 'priklady'> | null): NalezHlavicky | null {
  if (!n || n.operacie.length === 0) return null
  if (n.pocet > 0) return { kluc: 'ceny', text: `${plural(n.pocet, 'položka má', 'položky majú', 'položiek má')} v cenníku inú cenu (${rozdielEur(n.rozdiel)}).`, cin: 'Načítať všetky' }
  if (n.priklady > 0) return { kluc: 'ceny', text: `${plural(n.priklady, 'položka má', 'položky majú', 'položiek má')} v cenníku už skutočnú cenu namiesto „príklad“.`, cin: 'Načítať všetky' }
  return null
}

/** Najviac položiek cenníka menovaných v ozname po načítaní cien (ďalšie „a 2 ďalšie“). */
const NAJVIAC_ZMIEN_CIEN = 3

/**
 * Oznam po „Načítať aktuálne ceny“ (konfigurátor aj „Načítať všetky“ z Kontroly): „Nové ceny: Plastové okno 592,80 →
 * 638,40 €, Montáž okna 138,51 → 150,00 € (+125,67 €).“; bez zmeny „Ceny sú aktuálne – nič sa nezmenilo.“
 */
export function oznamNacitaniaCien(n: Pick<NacitanieCien, 'operacie' | 'zmeny' | 'rozdiel' | 'priklady'>): string {
  if (n.operacie.length === 0) return 'Ceny sú aktuálne – nič sa nezmenilo.'
  const zmeny = n.zmeny.filter((z, i) => n.zmeny.findIndex((x) => x.katalog === z.katalog) === i)
  if (zmeny.length === 0) return n.priklady > 0 ? 'Ceny „príklad“ potvrdil cenník – suma sa nezmenila.' : 'Načítané z cenníka – ceny sa nezmenili.'
  const casti = zmeny.slice(0, NAJVIAC_ZMIEN_CIEN).map((z) => `${z.nazov || 'Položka'} ${fpr(z.stara)} → ${fpr(z.nova)}${NB}€`)
  const dalsie = zmeny.length > NAJVIAC_ZMIEN_CIEN ? ` a ${plural(zmeny.length - NAJVIAC_ZMIEN_CIEN, 'ďalšia', 'ďalšie', 'ďalších')}` : ''
  return `Nové ceny: ${casti.join(', ')}${dalsie} (${rozdielEur(n.rozdiel)}).`
}

// ---------------------------------------------------------------------------------------------------------------
// Hlavička a stav verzie
// ---------------------------------------------------------------------------------------------------------------

/** Dátum z času ISO 8601 („13. 11. 2026“, v Europe/Bratislava ako `formatujCas`). */
export function datumZCasu(iso: string): string {
  return formatujCas(iso).split(' o ')[0] ?? ''
}

/**
 * Jedna veta o verzii, ktorá sa už nedá odoslať; null = verzia sa dá odoslať (najnovšia, neodoslaná).
 * „Verzia 1 je uzamknutá ako odoslaná (13. 11. 2026). PDF pošlite klientovi – stiahnete ho tlačidlom Stiahnuť ponuku
 * (PDF).“ – „Odoslať klientovi“ verziu iba uzamkne, nič neposiela (kolo k20 B3); „Prezeráte staršiu verziu 1 – …“
 */
export function vetaStavuVerzie(verzia: { cislo: number; uzamknuta: boolean; uzamknutaKedy: string | null; posledna: boolean }): string | null {
  if (verzia.uzamknuta) {
    const kedy = verzia.uzamknutaKedy ? ` (${datumZCasu(verzia.uzamknutaKedy)})` : ''
    const dalej = verzia.posledna ? ' PDF pošlite klientovi – stiahnete ho tlačidlom Stiahnuť ponuku (PDF).' : ' Zmeny sa robia v najnovšej verzii zákazky.'
    return `Verzia ${verzia.cislo} je uzamknutá ako odoslaná${kedy}.${dalej}`
  }
  if (!verzia.posledna) return `Prezeráte staršiu verziu ${verzia.cislo} – je iba na čítanie. Odoslať sa dá iba najnovšia verzia zákazky.`
  return null
}

/**
 * Čo v hlavičke ponuky chýba (kontrola pred odoslaním): meno a adresa klienta zákazky, údaje firmy zákazky zo Správy
 * (zástupné texty `[NÁZOV FIRMY]` …, ktoré by klient v PDF dostal) a stav IČ DPH klienta pre prenesenie daňovej
 * povinnosti (kolo k9: `stavIcDphKlienta` – platné iba s overením vo VIES pre číslo v zákazke; vynechané = nekontroluje
 * sa).
 */
export type ChybaHlavicky = {
  klient: boolean
  adresa: boolean
  firma: readonly string[]
  icDphKlienta?: StavIcDphKlienta
  /** IČ DPH klienta je slovenské („SK…“) – prenesenie pri stavebných prácach sa ponúkne iba pri ňom (kolo k23 a-B9) */
  icDphKlientaSk?: boolean
}

/**
 * Nález Kontroly pred odoslaním mimo konfigurátorov; `cin` = text činu, kde nie je „Doplniť“ (IČ DPH klienta: „Overiť
 * vo VIES“ …). Kolo k23: `prenesenie` – tichý bod „Zapnúť“ (jedna zmena s Vrátiť, `tichy` – nebrzdí „Ponuka je
 * pripravená“), `ceny` – „N položiek má v cenníku inú cenu · Načítať všetky“ (`nalezCien`).
 */
export type NalezHlavicky = { kluc: 'klient' | 'adresa' | 'firma' | 'icDph' | 'prenesenie' | 'ceny'; text: string; cin?: string; tichy?: true }

/** Tichý bod Kontroly (kolo k23 a-B9, R2): klient s platným slovenským IČ DPH a ponuka bez prenesenia daňovej povinnosti. */
export const NALEZ_ZAPNUT_PRENESENIE = {
  text: 'Klient má platné IČ DPH – pri stavebných prácach sa zvyčajne uplatní prenesenie daňovej povinnosti.',
  cin: 'Zapnúť',
} as const

/** Oznam po „Zapnúť“ z Kontroly (s Vrátiť). */
export const OZNAM_PRENESENIA = 'Prenesenie daňovej povinnosti je zapnuté – daň odvedie odberateľ.'

/** Veta kontroly, keď má verzia prenesenie daňovej povinnosti a klient nemá platne overené IČ DPH (neblokuje). */
export const NALEZ_PRENESENIA: Record<Exclude<StavIcDphKlienta, 'platne'>, { text: string; cin: string }> = {
  chyba: { text: 'Prenesenie daňovej povinnosti – IČ DPH klienta chýba.', cin: 'Doplniť IČ DPH' },
  neoverene: { text: 'Prenesenie daňovej povinnosti – IČ DPH klienta nie je overené vo VIES.', cin: 'Overiť vo VIES' },
  neplatne: { text: 'Prenesenie daňovej povinnosti – IČ DPH klienta nie je vo VIES platné.', cin: 'Skontrolovať IČ DPH' },
}

/**
 * Nálezy hlavičky: čo chýba a čo by klient namiesto toho v PDF dostal. `prenesenie` = na verzii je zapnuté prenesenie
 * daňovej povinnosti (mení sa naživo v dialógu DPH) – vtedy aj jedna veta, ak IČ DPH klienta nie je platne overené.
 * Bez prenesenia u firmy, ktorá je platiteľ DPH (`platitelDph`), a klienta s platným slovenským IČ DPH tichý bod
 * „… zvyčajne uplatní prenesenie daňovej povinnosti · Zapnúť“ (kolo k23 a-B9; texty PDF a XLSX sa nemenia – R2).
 */
export function nalezyHlavicky(c: ChybaHlavicky, prenesenie = false, platitelDph = true): NalezHlavicky[] {
  const out: NalezHlavicky[] = []
  if (c.klient) out.push({ kluc: 'klient', text: 'Chýba meno klienta – v PDF bude [KLIENT].' })
  if (c.adresa) out.push({ kluc: 'adresa', text: 'Chýba adresa klienta – v PDF bude [ADRESA].' })
  if (c.firma.length > 0) {
    // krátko – rozpočtár to opraviť nemôže, Admin má odkaz do Správy (zástupné texty v PDF ukáže náhľad)
    const logo = c.firma.includes('[LOGO FIRMY]')
    const udaje = c.firma.some((x) => x !== '[LOGO FIRMY]')
    out.push({ kluc: 'firma', text: udaje && logo ? 'Chýbajú údaje firmy a logo' : udaje ? 'Chýbajú údaje firmy' : 'Chýba logo firmy' })
  }
  if (prenesenie && c.icDphKlienta && c.icDphKlienta !== 'platne') out.push({ kluc: 'icDph', ...NALEZ_PRENESENIA[c.icDphKlienta] })
  if (!prenesenie && platitelDph && c.icDphKlienta === 'platne' && c.icDphKlientaSk) out.push({ kluc: 'prenesenie', ...NALEZ_ZAPNUT_PRENESENIE, tichy: true })
  return out
}

// ---------------------------------------------------------------------------------------------------------------
// DPH zákazky (R21) – pole sadzby v % a prepínač prenesenia → operácia `rozpocet.uprav` (doteraz na Zhrnutí)
// ---------------------------------------------------------------------------------------------------------------

/** Veta pri súčtoch Ponuky, keď firma zákazky nie je platiteľ DPH (namiesto DPH a „Zmeniť“): „ABC s. r. o. nie je …“. */
export function vetaNeplatitela(nazovFirmy: string): string {
  return `${nazovFirmy} nie je platiteľ DPH – ponuka je bez DPH.`
}

/** Text poznámky pri prenesení daňovej povinnosti (R21). */
export const POZNAMKA_PRENESENIA = `Prenesenie daňovej povinnosti podľa §${NB}69 ods.${NB}12 písm.${NB}j) zákona č.${NB}222/2004 Z.${NB}z. o${NB}DPH – daň odvedie odberateľ.`

/** Sadzba DPH zákazky v poli („23“) – bez prenesenia (pole ukazuje sadzbu zákazky, nie 0 %). */
export function sadzbaVPoli(sadzbaZakazky: Cislo): string {
  return prirazkaVPoli(sadzbaZakazky)
}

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

// ---------------------------------------------------------------------------------------------------------------
// Texty ponuky – súhrn v zbalenom riadku konfigurátora
// ---------------------------------------------------------------------------------------------------------------

/** Najdlhší text termínu v súhrne (dlhší sa skráti „…“ – celý je po rozbalení konfigurátora). */
const MAX_TERMINU_V_SUHRNE = 60

/**
 * Termín v súhrne Textov ponuky tak, ako pôjde do PDF (`textTerminu` – tá istá funkcia ako PDF a XLSX, kolo k22 B3):
 * voľný text má prednosť („termín cca. 5 týždňov“, aj pri voľbe Dátumy), dátumy so zástupným textom chýbajúceho
 * („termín 1. 12. 2026 – [UKONČENIE]“), dohoda bez textu krátko „termín dohodou“.
 */
export function terminVSuhrne(t: Rozpocet['moduly'][number]['termin']): string {
  const doPdf = textTerminu(t)
  if (doPdf === TERMIN_DOHODOU) return 'termín dohodou'
  return `termín ${doPdf.length > MAX_TERMINU_V_SUHRNE ? `${doPdf.slice(0, MAX_TERMINU_V_SUHRNE - 1).trimEnd()}…` : doPdf}`
}

/**
 * Čo z termínu pôjde do PDF – veta pod voľbou Dohodou / Dátumy v rozbalenom konfigurátore (kolo k22 B3, z `textTerminu`):
 * - Dohodou: „V ponuke bude: „Termín bude určený vzájomnou dohodou.““, s textom termínu „V ponuke bude: „cca. 5 týždňov““;
 * - Dátumy s textom termínu: „V ponuke bude text termínu „cca. 5 týždňov“, nie dátumy.“ (text má v PDF prednosť);
 * - Dátumy bez textu: null – do PDF idú dátumy z polí.
 */
export function vetaTerminuVPonuke(t: Rozpocet['moduly'][number]['termin']): string | null {
  const text = t.text.trim()
  if (t.rezim === 'datumy') return text ? `V ponuke bude text termínu „${text}“, nie dátumy.` : null
  return `V ponuke bude: „${textTerminu(t)}“`
}

/**
 * Pravda o texte termínu (kolo k22 B3): obrazovka zákazky ho nemení – prišiel s konfigurátorom pri založení zákazky
 * (predvolené texty v Správe) alebo z importu; veta je pod `vetaTerminuVPonuke`, iba keď termín text má.
 */
export const VETA_TEXTU_TERMINU = 'Text termínu sa v zákazke nedá zmeniť.'
/** Kde sa mení predvolený text termínu – rozpočtár (Admin má namiesto vety odkaz do Správy). */
export const VETA_TEXTU_TERMINU_SPRAVA = 'Predvolený text pre nové zákazky nastavuje administrátor v Správe.'

/** Správa → Konfigurátory → <konfigurátor> → Texty ponuky (predvolené poznámky, termín a splátky novej zákazky). */
export function adresaTextovKonfiguratora(kod: string): string {
  return `${trasaKonfiguratora(kod)}?zalozka=texty`
}

/** „2 poznámky · termín dohodou · 2 splátky“ – čo konfigurátor v textoch ponuky má (tichý riadok pri názve). */
export function suhrnTextov(m: Pick<Rozpocet['moduly'][number], 'poznamky' | 'termin' | 'platby'>): string {
  const poznamky = m.poznamky.length === 0 ? 'bez poznámok' : plural(m.poznamky.length, 'poznámka', 'poznámky', 'poznámok')
  const platby = m.platby.length === 0 ? 'bez splátok' : plural(m.platby.length, 'splátka', 'splátky', 'splátok')
  return [poznamky, terminVSuhrne(m.termin), platby].join(' · ')
}
