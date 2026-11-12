import type { ReactNode } from 'react'
import { NavigaciaSpravy } from '@/components/sprava/NavigaciaSpravy'
import { vyzadujPouzivatela } from '@/lib/auth/straz'
import { obrazovkySpravy } from '@/lib/pohlady/sprava'

/**
 * Rám časti Správa (Koncept 2 §4): bočná navigácia z jediného zoznamu obrazoviek (lib/pohlady/sprava.ts) – od
 * 1 024 px stĺpec vľavo, pod tým vodorovný pás – a obsah obrazovky (nadpis kreslí stránka cez `HlavickaSpravy`).
 * Navigácia ukazuje iba obrazovky, ktoré rola vidí; rola bez nich (Len na čítanie) dostane iba obsah stránky
 * („Nemáte oprávnenie“). Oprávnenie overuje každá stránka sama (a dátová vrstva pri každom čítaní aj zápise).
 */
export default async function SpravaLayout({ children }: { children: ReactNode }) {
  const pouzivatel = await vyzadujPouzivatela()
  const obrazovky = obrazovkySpravy(pouzivatel.rola).map(({ kluc, nazov }) => ({ kluc, nazov }))
  return (
    <main data-g="rezia" data-rz="sprava" className="mx-auto max-w-[1400px] px-4 pb-20 pt-4 md:px-6 xl:px-10 xl:pt-6">
      {obrazovky.length > 0 ? (
        <div className="lg:grid lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-8">
          <NavigaciaSpravy obrazovky={obrazovky} />
          <div className="min-w-0">{children}</div>
        </div>
      ) : (
        children
      )}
    </main>
  )
}
