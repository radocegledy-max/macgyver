/**
 * Prístup k aktívnemu rozpočtu pre serverové komponenty a akcie.
 *
 * DOČASNÁ IMPLEMENTÁCIA: kým nie je hotová dátová vrstva nad databázou, vracia vzorovú zákazku
 * načítanú importérom zo `docs/zdroj/ROZPOCET_VZOR_opraveny.xlsx` (súčty = zlaté hodnoty). Typ
 * `AktivnyRozpocet` a funkcia `nacitajAktivnyRozpocet()` ostanú – dátová vrstva vymení iba vnútro
 * (aktívna zákazka a verzia z cookie, dáta a verzie riadkov z DB, oprávnenie z roly).
 *
 * Iba server: číta súbor z disku a používa ExcelJS. Neimportuj z klientskych komponentov.
 */
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { vzorovaZakazkaZExcelu } from '@/lib/import'
import type { Rozpocet } from '@/lib/kalkulacia'

export type AktivnyRozpocet = {
  zakazka: {
    id: string
    nazov: string
    /** Osobné údaje klienta – nikdy sa neposielajú AI. `null` = zástupný text [KLIENT] / [ADRESA]. */
    klient: string | null
    adresa: string | null
  }
  verzia: {
    id: string
    cislo: number
    /** Odoslaná verzia je uzamknutá – iba na čítanie. */
    uzamknuta: boolean
  }
  rozpocet: Rozpocet
  /** Verzie riadkov pre kontrolu súbežnej úpravy; kľúče `polozka:<id>`, `vymera:<kod>`, `modul:<kod>`, `rozpocet`. */
  verzieRiadkov: Record<string, number>
  /** Rola a stav verzie dovoľujú úpravy. */
  smieUpravovat: boolean
}

const SUBOR_VZORU = path.join(process.cwd(), 'docs', 'zdroj', 'ROZPOCET_VZOR_opraveny.xlsx')

type Pamat = { vzor?: Promise<Rozpocet> }
const pamat = globalThis as typeof globalThis & { __rozpocetVzor?: Pamat }

async function nacitajVzor(): Promise<Rozpocet> {
  const p = (pamat.__rozpocetVzor ??= {})
  p.vzor ??= readFile(SUBOR_VZORU).then(async (data) => (await vzorovaZakazkaZExcelu(data)).rozpocet)
  return p.vzor
}

/** Aktívna zákazka a verzia prihláseného používateľa spolu s celým rozpočtom. */
export async function nacitajAktivnyRozpocet(): Promise<AktivnyRozpocet> {
  const rozpocet = structuredClone(await nacitajVzor())
  return {
    zakazka: { id: 'vzor', nazov: 'VZOR – s klimatizáciami', klient: null, adresa: null },
    verzia: { id: 'vzor-1', cislo: 1, uzamknuta: false },
    rozpocet,
    verzieRiadkov: {},
    smieUpravovat: true,
  }
}
