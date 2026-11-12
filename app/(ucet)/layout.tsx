import type { ReactNode } from 'react'
import { HlavickaUctu } from '@/components/ucet/HlavickaUctu'

/**
 * Obrazovky prihlásenia mimo shellu aplikácie (/prihlasenie, /zmena-hesla). Môj účet (/ucet) je v shelli
 * (app/(rozpocet)/ucet). Layout sám nič nestráži, lebo /prihlasenie je verejné – každá stránka volá svoju stráž.
 */
export default function LayoutUctu({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-screen w-full max-w-[1400px] flex-col px-4 md:px-6 xl:px-10">
      <HlavickaUctu />
      {children}
    </div>
  )
}
