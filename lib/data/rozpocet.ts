/**
 * Aktívny rozpočet pre serverové komponenty, route handlery a server actions.
 *
 * Aktívna zákazka a verzia sú v cookie `rozpocet.zakazka` (R12; podrobnosti v lib/data/jadro/aktivna.ts). Cookie
 * sa pri každom načítaní overí; neplatná alebo archivovaná zákazka → naposledy zmenená zákazka; žiadna zákazka →
 * presmerovanie na /zakazky. Celá verzia sa načíta 5 dotazmi z jedného snímku DB a raz za požiadavku (React `cache`).
 *
 * Iba server. Typ `AktivnyRozpocet` je zmluva pre obrazovky, obchod na klientovi a AI.
 */
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { cache } from 'react'
import { smieUpravovat, vyzadujPouzivatela } from '@/lib/auth/straz'
import { db } from '@/lib/db/klient'
import type { StavVerzie, StavZakazky } from '@/lib/db/typy'
import type { MinimalnaPrirazka, Rozpocet } from '@/lib/kalkulacia'
import type { DefiniciaKonfiguratora } from '@/lib/kalkulacia/konfigurator/typy'
import { TRASY } from '@/lib/moduly'
import { citajVolbu, COOKIE_AKTIVNEJ, zistiAktivnu } from './jadro/aktivna'
import { aktivneDefinicieDb, nacitajDefinicie } from './jadro/definicie'
import { minimalnaPrirazkaDb } from './jadro/nastavenia'
import { nacitajVerziu } from './jadro/riadky'
import { platitelDphFirmyDb, platitelDphVerzie } from './jadro/snimka-ponuky'

export type AktivnyRozpocet = {
  zakazka: {
    id: string
    /** číslo zákazky „RRRR-NNN“, s predponou firmy „AB-RRRR-NNN“ (kolo k10) */
    cislo: string
    nazov: string
    /** Osobné údaje klienta – nikdy sa neposielajú AI. `null` = zástupný text [KLIENT] / [ADRESA]. */
    klient: string | null
    adresa: string | null
    stav: StavZakazky
    /** AI pre túto zákazku (admin ju vie vypnúť aj globálne v Nastaveniach) */
    aiPovolene: boolean
    /** verzia riadku zákazky (súbežná úprava údajov zákazky, `upravZakazku`) */
    verziaRiadku: number
  }
  verzia: {
    id: string
    cislo: number
    /** Odoslaná verzia je uzamknutá – iba na čítanie. */
    uzamknuta: boolean
    stav: StavVerzie
    /** ISO 8601; null = neodoslaná */
    uzamknutaKedy: string | null
    /** je to najnovšia verzia zákazky (inak si používateľ prezerá staršiu) */
    posledna: boolean
    /**
     * najnovšia verzia zákazky, keď je otvorená staršia (pás staršej verzie s odkazom „Otvoriť verziu 2 (rozpracovaná)“
     * – kolo k22 A2); pri najnovšej null
     */
    najnovsia: { cislo: number; stav: StavVerzie } | null
  }
  rozpocet: Rozpocet
  /** Verzie riadkov pre kontrolu súbežnej úpravy; kľúče `polozka:<id>`, `sekcia:<id>`, `vymera:<kod>`, `modul:<kod>`, `rozpocet`. */
  verzieRiadkov: Record<string, number>
  /** Rola a stav verzie dovoľujú úpravy (neodoslaná a zároveň posledná verzia zákazky). */
  smieUpravovat: boolean
  /**
   * Minimálna prirážka z Nastavení a Správy (kontrola enginu „prirážka pod minimom“): spoločná, alebo spoločná
   * a vlastná podľa konfigurátora; null = bez kontroly. Obrazovky ju podajú enginu:
   * `vypocitajZakazku(rozpocet, { minimalnaPrirazka })`, obchod `vytvorObchod(…, { minimalnaPrirazka })`.
   */
  minimalnaPrirazka: MinimalnaPrirazka
  /**
   * Firma, ktorá ponuku verzie vystavuje, je platiteľ DPH (kolo k10): rozpracovaná verzia podľa aktuálnej firmy
   * zákazky, odoslaná podľa snímky ponuky (bez údaja = platiteľ). Obrazovky ho podajú enginu spolu s minimálnou
   * prirážkou: `vypocitajZakazku(rozpocet, { minimalnaPrirazka, platitelDph })`, obchod `vytvorObchod(…, { platitelDph })`.
   */
  platitelDph: boolean
  /**
   * Definície dynamických konfigurátorov podľa id revízie: revízie pripnuté v moduloch verzie a aktívne revízie zo
   * Správy. Potrebuje ich zosúladenie na klientovi (`operacieKonfiguratora`) pri zmene volieb aj miestností.
   */
  definicie: Record<string, DefiniciaKonfiguratora>
  /** Aktívna revízia definície podľa kódu modulu (`nastavenie_modulu.definicia_id`); modul bez definície tu nie je. */
  aktivneDefinicie: Record<string, string>
}

const nacitaj = cache(async (): Promise<AktivnyRozpocet | null> => {
  const pouzivatel = await vyzadujPouzivatela()
  const volba = citajVolbu((await cookies()).get(COOKIE_AKTIVNEJ)?.value)
  const aktivna = await zistiAktivnu(db(), volba)
  if (!aktivna) return null
  const [nacitana, minimalnaPrirazka, aktivneDefinicie, platitelFirmy] = await Promise.all([
    nacitajVerziu(db(), aktivna.verzia.id),
    minimalnaPrirazkaDb(db()),
    aktivneDefinicieDb(db()),
    platitelDphFirmyDb(db(), aktivna.zakazka.firmaId),
  ])
  if (!nacitana) return null
  const idDefinicii = [...new Set([...nacitana.rozpocet.moduly.flatMap((m) => (m.konfig ? [m.konfig.definiciaId] : [])), ...Object.values(aktivneDefinicie)])]
  const definicie = await nacitajDefinicie(db(), idDefinicii)
  const { verzia } = nacitana
  const uzamknuta = verzia.uzamknutaKedy !== null
  const posledna = verzia.cislo >= aktivna.cisloPoslednej
  return {
    zakazka: {
      id: aktivna.zakazka.id,
      cislo: aktivna.zakazka.cislo,
      nazov: aktivna.zakazka.nazov,
      klient: aktivna.klient?.meno || null,
      adresa: aktivna.klient?.adresa || null,
      stav: aktivna.zakazka.stav,
      aiPovolene: aktivna.zakazka.aiPovolene,
      verziaRiadku: aktivna.zakazka.verziaRiadku,
    },
    verzia: {
      id: verzia.id,
      cislo: verzia.cislo,
      uzamknuta,
      stav: verzia.stav,
      uzamknutaKedy: verzia.uzamknutaKedy?.toISOString() ?? null,
      posledna,
      najnovsia: posledna ? null : { cislo: aktivna.cisloPoslednej, stav: aktivna.stavPoslednej },
    },
    rozpocet: nacitana.rozpocet,
    verzieRiadkov: nacitana.verzieRiadkov,
    // staršia verzia je iba na prezretie – zmeny sa robia v poslednej (ukladanie ju odmietne tiež)
    smieUpravovat: !uzamknuta && posledna && (await smieUpravovat(pouzivatel)),
    minimalnaPrirazka,
    platitelDph: platitelDphVerzie(verzia, platitelFirmy),
    definicie,
    aktivneDefinicie,
  }
})

/**
 * Aktívna zákazka a verzia prihláseného používateľa spolu s celým rozpočtom.
 * Neprihlásený → /prihlasenie; žiadna zákazka v databáze → /zakazky. Každé volanie vráti vlastnú kópiu.
 */
export async function nacitajAktivnyRozpocet(): Promise<AktivnyRozpocet> {
  const aktivny = await nacitaj()
  if (!aktivny) redirect(TRASY.zakazky)
  return structuredClone(aktivny)
}

/** Ako {@link nacitajAktivnyRozpocet}, ale bez presmerovania: `null` = žiadna zákazka (shell na /zakazky). */
export async function nacitajAktivnyRozpocetAkJe(): Promise<AktivnyRozpocet | null> {
  const aktivny = await nacitaj()
  return aktivny && structuredClone(aktivny)
}
