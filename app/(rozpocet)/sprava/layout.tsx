import type { ReactNode } from 'react'
import { Stranka } from '@/components/ram/Stranka'
import { NavigaciaSpravy } from '@/components/sprava/NavigaciaSpravy'
import { vyzadujPouzivatela } from '@/lib/auth/straz'
import { skupinySpravy } from '@/lib/pohlady/sprava'

/**
 * Rám časti Správa (Koncept 3 §4.7): šírka do 1 200 px, menu v troch tichých skupinách (lib/pohlady/sprava.ts) – od
 * 1 024 px stĺpec vľavo, pod tým jedno tlačidlo s rozbaľovacím menu nad obsahom – a obsah obrazovky v jednom stĺpci
 * (nadpis kreslí stránka cez `HlavickaSpravy`). Horná lišta je v stave „mimo zákazky“ – v Správe nie je názov ani suma
 * zákazky. Menu ukazuje iba obrazovky, ktoré rola vidí; rola bez nich (Len na čítanie) dostane iba obsah stránky
 * („Nemáte oprávnenie“). Oprávnenie overuje každá stránka sama (a dátová vrstva pri každom čítaní aj zápise).
 */
export default async function SpravaLayout({ children }: { children: ReactNode }) {
  const pouzivatel = await vyzadujPouzivatela()
  const skupiny = skupinySpravy(pouzivatel.rola).map((s) => ({ kluc: s.kluc, nazov: s.nazov, obrazovky: s.obrazovky.map(({ kluc, nazov }) => ({ kluc, nazov })) }))
  return (
    <Stranka sirka="siroky" data-rz="sprava">
      {skupiny.length > 0 ? (
        <div className="lg:grid lg:grid-cols-[208px_minmax(0,1fr)] lg:gap-12">
          <NavigaciaSpravy skupiny={skupiny} />
          <div className="min-w-0">{children}</div>
        </div>
      ) : (
        children
      )}
    </Stranka>
  )
}
