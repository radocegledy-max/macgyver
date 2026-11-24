import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { overenePre } from '@/lib/vies/normalizuj'
import { textNeplatneho, textPlatneho } from '@/lib/vies/texty'
import type { ViesJson } from '@/lib/vies/typy'

/**
 * Uložené overenie IČ DPH vo VIES **na čítanie** (kolo k9) – jeden tichý riadok pod IČ DPH tam, kde sa nedá overovať
 * (Rozpočtár v Správe → Dodávatelia, prípadne iné údaje na čítanie): „Platné IČ DPH · NÁZOV, adresa · overené
 * 24. 11. 2026“ s fajkou, „IČ DPH nie je vo VIES platné · overené …“ výstražne, inak „Neoverené vo VIES“. Výsledok sa
 * ukáže, iba ak patrí k zobrazenému číslu. Bez IČ DPH nič. Ten istý text ako `PoleIcDph`.
 */
export function StavVies({ vies, icDph, className }: { vies: ViesJson | null; icDph: string; className?: string }) {
  if (!icDph.trim()) return null
  const v = vies && overenePre(vies, icDph) ? vies : null
  if (v?.stav === 'platne') {
    return (
      <span className={cx('flex items-start gap-1.5 text-[13px] font-semibold text-ink-2 [overflow-wrap:anywhere]', className)} data-vies="platne">
        <Icon name="fajka" size={14} strokeWidth={2.4} className="mt-0.5 shrink-0 text-profit" />
        <span>{textPlatneho(v)}</span>
      </span>
    )
  }
  if (v?.stav === 'neplatne') {
    return (
      <span className={cx('block text-[13px] font-semibold text-warn-ink', className)} data-vies="neplatne">
        {textNeplatneho(v)}
      </span>
    )
  }
  return (
    <span className={cx('block text-[13px] font-medium text-ink-2', className)} data-vies="neoverene">
      Neoverené vo VIES
    </span>
  )
}
