import Link from 'next/link'
import { Icon } from '@/components/ui/Icon'
import { TRASY } from '@/lib/moduly'

/**
 * Tichý kontext v prvom riadku obsahu sprievodcu (Vzhľad B §3): odkaz „‹ Zákazky“ späť do zoznamu (prístupný názov
 * „Späť na zákazky“ – viditeľné slovo „Zákazky“ je jeho súčasťou, WCAG 2.5.3) a „· Nová zákazka s AI sprievodcom“.
 */
export function KontextSprievodcu() {
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <Link
        href={TRASY.zakazky}
        aria-label="Späť na zákazky"
        data-rz="spat-na-zakazky"
        className="-ml-1 inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-1 font-semibold underline-offset-2 hover:text-ink hover:underline"
      >
        <Icon name="chevron" size={14} strokeWidth={2.4} className="rotate-180" />
        Zákazky
      </Link>
      <span aria-hidden="true">·</span>
      <span className="truncate">Nová zákazka s AI sprievodcom</span>
    </span>
  )
}
