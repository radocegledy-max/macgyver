/**
 * Obrazovka Ponuka (Koncept 2 §5): čo ponuka obsahuje (konfigurátory s predajom a prepínačom „v ponuke“ =
 * `modul.zapnuty`), réžia zvlášť, súčty a upozornenia, ktoré ponuku brzdia. Čisté funkcie bez Reactu – všetky
 * sumy sú z enginu (`VysledokZakazky`), tu sa iba vyberajú a skladajú texty. Adresy exportov na jednom mieste.
 */
import type { Operacia } from '@/lib/operacie'
import { plural } from '@/lib/kalkulacia/format'
import type { Cislo, Rozpocet, Skupina, VysledokZakazky } from '@/lib/kalkulacia'
import { textDph } from '@/lib/klient/zobrazenie'

// ---------------------------------------------------------------------------------------------------------------
// Adresy exportov (app/api/export)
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

// ---------------------------------------------------------------------------------------------------------------
// Obsah ponuky
// ---------------------------------------------------------------------------------------------------------------

export type RiadokObsahu = {
  kod: string
  cislo: number
  nazov: string
  skupina: Skupina
  /** v ponuke = modul je zapnutý (vstupuje do súčtov aj do PDF) */
  vPonuke: boolean
  /** predaj bez DPH modulu z enginu (aj pri vypnutom – vidno, čo by pribudlo) */
  predaj: Cislo
  pocetPoloziek: number
  /** „4 bez ceny · 2 bez množstva“; prázdne = bez upozornení */
  upozornenie: string
  /** modul nemá čo ukázať klientovi (žiadna položka) – do PDF nepôjde ani zapnutý */
  prazdny: boolean
}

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
  /** iné upozornenie než bez ceny / bez množstva – akcia „Skontrolovať“ namiesto „Doplniť“ */
  ine: boolean
}

export type ObsahPonuky = {
  /** konfigurátory 1–17 v poradí */
  moduly: RiadokObsahu[]
  /** réžia (skupina `rezia`) zvlášť */
  rezia: RiadokObsahu[]
  /** počet konfigurátorov v ponuke (bez prázdnych) */
  vPonuke: number
  sucty: { bezDph: Cislo; dph: Cislo; sDph: Cislo; textDph: string }
  /**
   * upozornenia, ktoré brzdia ponuku – iba moduly v ponuke: bez ceny / bez množstva, inak ostatné upozornenia modulu
   * (kontrola „čo treba doriešiť“, ktorá bola kedysi na rozcestníku – Koncept 2 §7.1)
   */
  brzdy: Brzda[]
}

function textUpozornenia(bezCeny: number, bezMnozstva: number): string {
  return [bezCeny > 0 && `${bezCeny} bez ceny`, bezMnozstva > 0 && `${bezMnozstva} bez množstva`].filter(Boolean).join(' · ')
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
      skupina: m.skupina,
      vPonuke: m.zapnuty,
      predaj: r?.predaj.zaokruhlene ?? '0',
      pocetPoloziek: r?.pocetPoloziek ?? 0,
      upozornenie: r ? textUpozornenia(r.bezCeny, r.bezMnozstva) : '',
      prazdny: (r?.pocetPoloziek ?? 0) === 0,
    }
  })
  const brzdy: Brzda[] = []
  for (const m of poradie) {
    const r = v.moduly[m.kod]
    if (!m.zapnuty || !r) continue
    if (r.bezCeny === 0 && r.bezMnozstva === 0) {
      // iné upozornenia enginu (súčet splátok, prirážka pod minimom, väzba na výmeru, mimo súčtu) – skok na prvú
      // dotknutú položku, upozornenie celého modulu otvorí modul
      const ine = r.upozornenia
      if (ine.length === 0) continue
      const text = ine.length === 1 ? (ine[0] as (typeof ine)[number]).sprava : plural(ine.length, 'upozornenie', 'upozornenia', 'upozornení')
      brzdy.push({ kod: m.kod, cislo: m.poradie, nazov: m.nazov, text, polozkaId: ine.find((u) => u.polozkaId)?.polozkaId ?? null, bezCeny: false, ine: true })
      continue
    }
    const casti = [
      r.bezCeny > 0 && `${plural(r.bezCeny, 'položka', 'položky', 'položiek')} bez ceny`,
      r.bezMnozstva > 0 && (r.bezCeny > 0 ? `${r.bezMnozstva} bez množstva` : `${plural(r.bezMnozstva, 'položka', 'položky', 'položiek')} bez množstva`),
    ].filter(Boolean)
    // skok na prvú položku bez ceny alebo bez množstva v poradí modulu (ako „Zostáva doriešiť“ na rozcestníku kedysi)
    const prva = r.poradiePoloziek.find((id) => r.polozky[id]?.bezCeny || r.polozky[id]?.bezMnozstva) ?? null
    brzdy.push({ kod: m.kod, cislo: m.poradie, nazov: m.nazov, text: casti.join(' · '), polozkaId: prva, bezCeny: prva !== null && r.polozky[prva]?.bezCeny === true, ine: false })
  }
  return {
    moduly: riadky.filter((r) => r.skupina !== 'rezia'),
    rezia: riadky.filter((r) => r.skupina === 'rezia'),
    vPonuke: riadky.filter((r) => r.vPonuke && !r.prazdny).length,
    sucty: { bezDph: v.dph.zaklad, dph: v.dph.dph, sDph: v.dph.sDph, textDph: textDph(v.sadzbaDph) },
    brzdy,
  }
}

/** Prepínač „v ponuke“ = operácia `modul.uprav { zapnuty }` (Späť, AuditLog, ukladanie ako v rozcestníku). */
export function zmenaVPonuke(kod: string, vPonuke: boolean): Operacia[] {
  return [{ typ: 'modul.uprav', modul: kod, zmeny: { zapnuty: vPonuke } }]
}

/** „Ponuka obsahuje 12 konfigurátorov“. */
export function textPoctuVPonuke(n: number): string {
  return n === 0 ? 'Ponuka zatiaľ neobsahuje žiadny konfigurátor s položkami' : `Ponuka obsahuje ${plural(n, 'konfigurátor', 'konfigurátory', 'konfigurátorov')}`
}

/** Riadok súčtu modulov v zhrnutí náhľadu (ako PDF): „Moduly 1 – 17 spolu bez DPH“, „Modul 3 spolu bez DPH“. */
export function popisModulovPonuky(cisla: readonly number[]): string {
  if (cisla.length === 1) return `Modul ${cisla[0]} spolu bez DPH`
  return `Moduly ${Math.min(...cisla)} – ${Math.max(...cisla)} spolu bez DPH`
}
