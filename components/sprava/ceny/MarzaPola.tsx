import type { Cislo } from '@/lib/kalkulacia'
import { marzaPola } from './marza'

/**
 * Marža z predaja pri poli prirážky (kolo k25, R2) – prvý riadok nápovedy poľa, naživo pri písaní: „marža z predaja
 * 20 %“. Prázdne pole = marža zástupnej (spoločnej) hodnoty; neplatné číslo = nič (chybu povie pole pri uložení).
 */
export function MarzaPola({ text, zastupna = null }: { text: string; zastupna?: Cislo | null }) {
  const veta = marzaPola(text, zastupna)
  if (!veta) return null
  return (
    <span className="block font-bold text-ink num" data-rz="marza-pola">
      {veta}
    </span>
  )
}
