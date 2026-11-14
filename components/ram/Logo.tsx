import Link from 'next/link'
import { cx } from '@/components/ui/cx'
import { TRASY } from '@/lib/moduly'

/**
 * Znak loga: štyri štvorčeky 9 px (polomer 3 px, medzera 3 px) – na tmavom paneli tri biele a štvrtý `#7C7CFF`
 * (predloha Vzhľadu B), na svetlej ploche tri tmavé a štvrtý akcentom. Dekorácia.
 */
export function ZnakLoga({ tmave = false, className }: { tmave?: boolean; className?: string }) {
  const zaklad = tmave ? 'bg-white' : 'bg-ink'
  return (
    <span aria-hidden="true" className={cx('grid shrink-0 grid-cols-[9px_9px] gap-[3px]', className)}>
      <span className={cx('size-[9px] rounded-[3px]', zaklad)} />
      <span className={cx('size-[9px] rounded-[3px]', zaklad)} />
      <span className={cx('size-[9px] rounded-[3px]', zaklad)} />
      <span className={cx('size-[9px] rounded-[3px]', tmave ? 'bg-logo' : 'bg-accent')} />
    </span>
  )
}

/** Logo ako text (prihlásenie – nie je odkaz): znak a slovo „macguyver“ 18 px / 800. */
export function TextLoga({ tmave = false, className }: { tmave?: boolean; className?: string }) {
  return (
    <span className={cx('flex items-center gap-2.5 text-lg font-extrabold tracking-[-0.01em]', tmave ? 'text-white' : 'text-ink', className)}>
      <ZnakLoga tmave={tmave} />
      macguyver
    </span>
  )
}

/**
 * Logo MacGuyver v bočnom paneli a hornej lište na mobile (Vzhľad B §3): štyri štvorčeky a slovo „macguyver“ (18 px /
 * 800, biele na tmavom paneli), vedie na Zákazky. Prístupný názov začína viditeľným textom („macguyver – Zákazky“,
 * WCAG 2.5.3).
 */
export function Logo({ href = TRASY.zakazky, ciel = 'Zákazky', tmave = true, className }: { href?: string; ciel?: string; tmave?: boolean; className?: string }) {
  return (
    <Link href={href} aria-label={`macguyver – ${ciel}`} className={cx('flex min-h-11 shrink-0 items-center rounded-xl pr-1', tmave && 'focus-visible:outline-panel-accent', className)}>
      <TextLoga tmave={tmave} />
    </Link>
  )
}
