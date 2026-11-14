'use client'

import { useState } from 'react'
import { PonukaAkcii, type PolozkaPonuky } from '@/components/ui/PonukaAkcii'
import { RiadokZoznamu } from '@/components/ui/RiadokZoznamu'
import type { Hlasenie } from '@/components/ui/RiadokStavu'
import { eur } from '@/lib/kalkulacia/format'
import { TRASY } from '@/lib/moduly'
import { nazovStavu } from '@/lib/pohlady/evidencia'
import type { KartaZakazky } from '@/lib/pohlady/zakazky'
import { DialogZmenyStavu } from './StavZakazky'

/** „2026-003 · Jana Nováková · rozpracovaná“ – číslo, klient (ak je) a stav slovom (predloha Zákaziek). */
export function popisRiadkuZakazky(k: Pick<KartaZakazky, 'cislo' | 'klient' | 'stav'>): string {
  return [k.cislo, k.klient.meno?.trim() || null, nazovStavu(k.stav).toLowerCase()].filter(Boolean).join(' · ')
}

export type RiadokZakazkyProps = {
  karta: KartaZakazky
  /** rola smie meniť stav a archivovať (Admin, Rozpočtár) */
  upravy: boolean
  /** klik na riadok: aktivuje zákazku a otvorí ju tam, kde pokračovať (`cielOtvorenia`) */
  onOtvor: () => void
  zaneprazdnena: boolean
  onHlasenie: (h: Hlasenie | null) => void
  /** archivovať (doterajšia akcia so „Vrátiť“ v hláške) */
  onArchivuj: () => void
}

/**
 * Riadok zoznamu Zákaziek (Koncept 3 §4.1, predloha `.zr`): názov, pod ním číslo · klient · stav slovom, vpravo suma
 * bez DPH a šípka. Klik otvorí zákazku (aktivuje ju; s ocenenými položkami Ponuka, inak krok 1). Akcie v ponuke ⋯: Údaje a verzie
 * (detail zákazky), Zmeniť stav (dialóg s doterajšími potvrdeniami – odoslanie verzie, nová verzia) a Archivovať.
 * Rola Len na čítanie má v ponuke iba Údaje a verzie.
 */
export function RiadokZakazky({ karta: k, upravy, onOtvor, zaneprazdnena, onHlasenie, onArchivuj }: RiadokZakazkyProps) {
  const [stav, setStav] = useState(false)
  const polozky: PolozkaPonuky[] = [
    { druh: 'odkaz', text: 'Údaje a verzie', href: TRASY.zakazka(k.id), rz: 'udaje-zakazky' },
    ...(upravy
      ? ([
          { text: 'Zmeniť stav', onClick: () => setStav(true), rz: 'zmenit-stav' },
          // archivácia sa dá vrátiť („Vrátiť“ v hláške, „Obnoviť“ v archíve) – nie je nebezpečná, bez červenej
          { text: 'Archivovať', onClick: onArchivuj, rz: 'archivovat' },
        ] satisfies PolozkaPonuky[])
      : []),
  ]
  return (
    <>
      <RiadokZoznamu
        nazov={k.nazov}
        popis={<span data-rz="popis-zakazky">{popisRiadkuZakazky(k)}</span>}
        vpravo={k.bezDph === null ? '—' : eur(k.bezDph)}
        onClick={onOtvor}
        disabled={zaneprazdnena}
        aktualny={k.aktivna}
        liProps={{ 'data-zakazka': k.id, 'data-stav': k.stav }}
        akcie={<PonukaAkcii nazov={`Ďalšie akcie – ${k.nazov}`} polozky={polozky} rz="akcie-zakazky" />}
      />
      {stav && <DialogZmenyStavu karta={k} onZavri={() => setStav(false)} onHlasenie={onHlasenie} />}
    </>
  )
}
