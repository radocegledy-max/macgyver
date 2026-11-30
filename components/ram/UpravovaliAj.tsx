'use client'

import { cx } from '@/components/ui/cx'
import { vetaUpravovali } from '@/lib/store'
import { useStavZoServera } from './stavZoServera'

/**
 * Tichý riadok v hlavičke zákazky (kolo k23 a-A3): „Zákazku pred chvíľou upravoval aj používateľ Kópia Admin
 * (Elektroinštalácia)“ – z histórie zmien (iný používateľ, tá istá zákazka, posledných ~15 minút), ktorú rám načíta
 * pri prechode a návrate do karty (`SynchronizaciaZakazky`). Nikto iný = prázdny riadok bez miesta (živá oblasť ostáva).
 */
export function UpravovaliAj({ zakazkaId, className }: { zakazkaId: string | null; className?: string }) {
  const s = useStavZoServera()
  const veta = zakazkaId !== null && s.zakazkaId === zakazkaId ? vetaUpravovali(s.upravovali) : null
  return (
    <p role="status" data-rz="upravoval-aj" className={cx('[&:empty]:hidden', className)}>
      {veta ?? ''}
    </p>
  )
}
