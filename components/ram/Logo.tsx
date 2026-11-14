import Link from 'next/link'
import { cx } from '@/components/ui/cx'
import { TRASY } from '@/lib/moduly'

/** Znak loga: štyri štvorčeky 8 px (tri čierne, jeden modrý) – dekorácia. */
export function ZnakLoga({ className }: { className?: string }) {
  return (
    <span aria-hidden="true" className={cx('grid grid-cols-[8px_8px] gap-[3px]', className)}>
      <span className="size-2 rounded-[2px] bg-ink" />
      <span className="size-2 rounded-[2px] bg-ink" />
      <span className="size-2 rounded-[2px] bg-ink" />
      <span className="size-2 rounded-[2px] bg-accent" />
    </span>
  )
}

/**
 * Logo MacGuyver (Koncept 3 §3): štyri štvorčeky a slovo „macguyver“ (18 px / 700), vedie na Zákazky. Prístupný názov
 * začína viditeľným textom („macguyver – Zákazky“, WCAG 2.5.3). `href` inde (prihlásenie) môže viesť inam.
 */
export function Logo({ href = TRASY.zakazky, ciel = 'Zákazky' }: { href?: string; ciel?: string }) {
  return (
    <Link href={href} aria-label={`macguyver – ${ciel}`} className="flex min-h-11 shrink-0 items-center gap-2.5 rounded-xl pr-1 text-lg font-bold text-ink">
      <ZnakLoga />
      macguyver
    </Link>
  )
}
