/**
 * Kroky zákazky (Koncept 3 §3): `1 Konfigurátory · 2 Výmery · 3 Skladanie · 4 Ponuka`. Čisté funkcie pre pás krokov,
 * hornú lištu a spodnú lištu – ktorá trasa patrí do zákazky, ktorý krok je aktívny a kam vedie „Skladanie“.
 */
import { TRASY } from '@/lib/moduly'

export type CisloKroku = 1 | 2 | 3 | 4

export type Krok = { cislo: CisloKroku; nazov: string }

export const KROKY: readonly Krok[] = [
  { cislo: 1, nazov: 'Konfigurátory' },
  { cislo: 2, nazov: 'Výmery' },
  { cislo: 3, nazov: 'Skladanie' },
  { cislo: 4, nazov: 'Ponuka' },
]

/**
 * Aktívny krok podľa trasy: `/` → 1, `/vymery` → 2, `/modul/[kod]` → 3, `/ponuka` → 4 (`/zhrnutie` presmeruje na `/ponuka`); iná trasa
 * (Zákazky, údaje zákazky, Správa, účet, sprievodca) nie je v zákazke → `null`.
 */
export function krokPodlaTrasy(cesta: string): CisloKroku | null {
  if (cesta === TRASY.konfiguratory) return 1
  if (cesta === TRASY.vymery) return 2
  if (cesta.startsWith('/modul/')) return 3
  if (cesta === TRASY.ponuka || cesta.startsWith(`${TRASY.ponuka}/`)) return 4
  return null
}

/** Trasa je obrazovkou zákazky (horná lišta „v zákazke“, pás krokov). */
export function jeTrasaZakazky(cesta: string): boolean {
  return krokPodlaTrasy(cesta) !== null
}

/** Čo „Skladanie“ potrebuje vedieť o module (časť `Modul` z obchodu rozpočtu). */
export type ModulPreKroky = { kod: string; zapnuty: boolean }

/**
 * Kód prvého zapnutého konfigurátora v poradí modulov (výsledok enginu `poradieModulov`); žiadny zapnutý → `null`.
 */
export function prvyZapnutyKonfigurator(moduly: readonly ModulPreKroky[], poradie: readonly string[]): string | null {
  const zapnute = new Set(moduly.filter((m) => m.zapnuty).map((m) => m.kod))
  return poradie.find((kod) => zapnute.has(kod)) ?? moduly.find((m) => m.zapnuty)?.kod ?? null
}

/** Adresa kroku: „Skladanie“ = prvý zapnutý konfigurátor, bez neho krok 1. */
export function adresaKroku(cislo: CisloKroku, prvyKonfigurator: string | null): string {
  switch (cislo) {
    case 1:
      return TRASY.konfiguratory
    case 2:
      return TRASY.vymery
    case 3:
      return prvyKonfigurator ? TRASY.modul(prvyKonfigurator) : TRASY.konfiguratory
    case 4:
      return TRASY.ponuka
  }
}
