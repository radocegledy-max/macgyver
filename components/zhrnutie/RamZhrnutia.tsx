'use client'

import { useMemo, type ReactNode } from 'react'
import { RamKonfiguratora } from '@/components/modul/RamKonfiguratora'
import { useUdajeShellu } from '@/components/shell/ShellProvider'
import { pohladHlavickyZhrnutia, type PohladHlavicky } from '@/lib/pohlady/rozcestnik'
import { useVysledok } from '@/lib/store/react'

/**
 * Rám Zhrnutia („modul 19“) so živou hlavičkou: nadtitul „Súhrn zákazky · {zákazka} · verzia N“ z údajov shellu,
 * výsledok enginu z obchodu rozpočtu. Hlavička zo servera ostáva zálohou, keby shell zákazku nemal.
 */
export function RamZhrnutia({ hlavicka, children }: { hlavicka: PohladHlavicky; children: ReactNode }) {
  const zakazka = useUdajeShellu().zakazka
  const vysledok = useVysledok((v) => v)
  const ziva = useMemo(() => (zakazka ? pohladHlavickyZhrnutia({ zakazka, vysledok }) : hlavicka), [zakazka, vysledok, hlavicka])
  return <RamKonfiguratora hlavicka={ziva}>{children}</RamKonfiguratora>
}
