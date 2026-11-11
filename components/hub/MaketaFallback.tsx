import type { Ref } from 'react'
import { MAKETA } from '@/lib/assety'

/**
 * Obrázok makety bytu (Main:103): záloha za 3D – kým sa scéna načíta, na mobile, pri chybe WebGL
 * a pri `prefers-reduced-motion`. Je pod plátnom od začiatku, po načítaní 3D sa prelínajú.
 */
export function MaketaFallback({ ref }: { ref?: Ref<HTMLImageElement> }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- pôvodný WebP 1168 × 880 z dizajnu, bez prepočtu
    <img
      ref={ref}
      data-rz="stage-img"
      src={MAKETA.obrazok}
      alt="Izometrická maketa bytu"
      width={1168}
      height={880}
      fetchPriority="high"
      decoding="async"
      className="absolute inset-0 size-full object-contain"
    />
  )
}
