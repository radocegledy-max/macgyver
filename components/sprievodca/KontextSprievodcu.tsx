import { OdkazSpat } from '@/components/ui/OdkazSpat'
import { TRASY } from '@/lib/moduly'

/**
 * Tichý kontext v prvom riadku obsahu sprievodcu (Vzhľad B §3): odkaz „‹ Zákazky“ späť do zoznamu (prístupný názov
 * „Späť na zákazky“ – viditeľné slovo „Zákazky“ je jeho súčasťou, WCAG 2.5.3) a „· Nová zákazka s AI sprievodcom“.
 */
export function KontextSprievodcu() {
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <OdkazSpat href={TRASY.zakazky} text="Zákazky" nazov="Späť na zákazky" rz="spat-na-zakazky" />
      <span aria-hidden="true">·</span>
      <span className="truncate">Nová zákazka s AI sprievodcom</span>
    </span>
  )
}
