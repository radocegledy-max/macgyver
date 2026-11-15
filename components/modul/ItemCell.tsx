'use client'

import { HODNOTA_BUNKY } from '@/lib/konfigurator/riadok'
import { Pole } from './Pole'

export type ItemCellProps = {
  /** kľúč bunky: `q:<id>` množstvo, `c:<id>` nákup / MJ, `s:<id>` predaj / MJ */
  kluc: string
  /** poradie riadku v otvorených sekciách (`data-r`) */
  riadok: number
  /** 0 množstvo, 1 nákup / MJ, 2 predaj / MJ (`data-c`) */
  stlpec: 0 | 1 | 2
  hodnota: string
  /** „Množstvo – {predmet}“, „Nákup za MJ – …“, „Predaj za MJ – …“ */
  popis: string
  /** triedy bunky podľa stavu riadku (lib/konfigurator/riadok.ts `vzhladRiadku`) */
  className: string
  readOnly: boolean
  placeholder?: string
  onPotvrd: (text: string) => void
}

/**
 * Bunka mriežky (Main:504, 509, 513): `data-k`, súradnice `data-r` / `data-c` pre navigáciu klávesnicou a vloženie
 * zo schránky (obsluha je na kontajneri sekcií), `inputMode="decimal"`, desatinná čiarka aj bodka.
 */
export function ItemCell({ kluc, riadok, stlpec, hodnota, popis, className, readOnly, placeholder, onPotvrd }: ItemCellProps) {
  return (
    <Pole
      kluc={kluc}
      data-r={riadok}
      data-c={stlpec}
      aria-label={popis}
      hodnota={hodnota}
      readOnly={readOnly}
      placeholder={placeholder}
      onPotvrd={onPotvrd}
      className={className}
    />
  )
}

/**
 * Hodnota bunky generovaného riadku dynamického konfigurátora: rovnaké miesto, písmo a zarovnanie ako pole bunky, ale
 * iba text – nie je to pole (mení ho voľba v konfigurátore), klávesnica mriežky ho preskočí. Popis (napr. „Množstvo
 * (m²)“) dáva obal riadku ako pri poli.
 */
export function HodnotaBunky({ hodnota, placeholder = '—' }: { hodnota: string; placeholder?: string }) {
  return (
    <span data-bunka="generovana" className={HODNOTA_BUNKY}>
      {hodnota || placeholder}
    </span>
  )
}
