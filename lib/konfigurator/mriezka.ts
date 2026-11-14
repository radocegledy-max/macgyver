/**
 * Navigácia klávesnicou v mriežke konfigurátora (Main:1602–1618, rozbor §5.9, ANALYZA R24).
 *
 * Bunka mriežky má súradnice `data-r` (poradie riadku v otvorených sekciách) a `data-c` (0 množstvo, 1 nákup / MJ,
 * 2 predaj / MJ). Enter a ↓ = rovnaký stĺpec o riadok nižšie, ↑ = vyššie; ← iba keď je kurzor na začiatku textu,
 * → iba na konci (preskočí skryté stĺpce, najviac 3 pokusy). V režime úpravy (F2) šípky ← → ostávajú v texte.
 * Tab ide natívnym poradím (blur = potvrdenie).
 */

export type Bunka = { riadok: number; stlpec: number }

export type Kurzor = {
  /** výber začína na začiatku textu (selectionStart = 0) */
  naZaciatku: boolean
  /** výber končí na konci textu (selectionEnd = dĺžka) */
  naKonci: boolean
  /** režim úpravy (F2): ← → posúvajú kurzor v texte, nie bunku */
  uprava: boolean
}

export type Posun = Bunka & {
  /** smer pri hľadaní ďalšieho viditeľného stĺpca (0 = iný riadok, stĺpec sa nepreskakuje) */
  smer: -1 | 0 | 1
}

/** Kam sa má presunúť focus po stlačení klávesu; null = kláves mriežka nespracúva. */
export function posunMriezky(kluc: string, z: Bunka, kurzor: Kurzor): Posun | null {
  switch (kluc) {
    case 'Enter':
    case 'ArrowDown':
      return { riadok: z.riadok + 1, stlpec: z.stlpec, smer: 0 }
    case 'ArrowUp':
      return { riadok: z.riadok - 1, stlpec: z.stlpec, smer: 0 }
    case 'ArrowLeft':
      return kurzor.naZaciatku && !kurzor.uprava ? { riadok: z.riadok, stlpec: z.stlpec - 1, smer: -1 } : null
    case 'ArrowRight':
      return kurzor.naKonci && !kurzor.uprava ? { riadok: z.riadok, stlpec: z.stlpec + 1, smer: 1 } : null
    default:
      return null
  }
}

/** Najviac toľko stĺpcov sa skúsi pri preskakovaní skrytých (Main:1612). */
export const POKUSY_STLPCA = 3

/**
 * Cieľová bunka posunu: prvá viditeľná bunka v smere posunu (skryté stĺpce – napr. Nákup / MJ pod 1 280 px – sa
 * preskočia). `existuje(r, c)` povie, či bunka existuje a je viditeľná. Žiadna → null (focus ostáva).
 */
export function cielPosunu(posun: Posun, existuje: (riadok: number, stlpec: number) => boolean): Bunka | null {
  let stlpec = posun.stlpec
  for (let pokus = 0; pokus < POKUSY_STLPCA; pokus++) {
    if (existuje(posun.riadok, stlpec)) return { riadok: posun.riadok, stlpec }
    if (posun.smer === 0) return null
    stlpec += posun.smer
  }
  return null
}

/** Kurzor textového poľa (pole bez výberu, napr. typ number, sa správa ako „celý text“). */
export function kurzorPola(pole: { value: string; selectionStart: number | null; selectionEnd: number | null }, uprava: boolean): Kurzor {
  const zaciatok = pole.selectionStart ?? 0
  const koniec = pole.selectionEnd ?? pole.value.length
  return { naZaciatku: zaciatok === 0, naKonci: koniec === pole.value.length, uprava }
}

/** Najviac toľko riadkov za sebou sa pri posune hore / dole preskočí (generované riadky bez polí). */
export const POKUSY_RIADKA = 400

/**
 * Riadok, kam má ísť focus pri posune hore / dole (Enter, ↓, ↑), keď mriežka obsahuje riadky bez polí (generované
 * riadky dynamického konfigurátora – mení ich voľba, nie bunka): od `riadok` v smere `smer` preskočí riadky, pre
 * ktoré `preskocit` vráti true. `preskocene` = koľko riadkov sa preskočilo (rozhranie potom ukáže tichú hlášku).
 * Riadok mimo mriežky (pod posledným, nad prvým) vráti tak, ako je – `cielPosunu` ho nenájde a focus ostane.
 */
export function preskocRiadky(riadok: number, smer: 1 | -1, preskocit: (riadok: number) => boolean): { riadok: number; preskocene: number } {
  let r = riadok
  let preskocene = 0
  while (r >= 0 && preskocene < POKUSY_RIADKA && preskocit(r)) {
    r += smer
    preskocene++
  }
  return { riadok: r, preskocene }
}
