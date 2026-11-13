'use client'

import { useRouter } from 'next/navigation'
import { useMemo } from 'react'
import { StavUkladania } from '@/components/modul/StavUkladania'
import { pohladZhrnutia } from '@/lib/pohlady/zhrnutie'
import { useRozpocet, useVysledok } from '@/lib/store/react'
import { GroupDonut } from './GroupDonut'
import { ModuleTable } from './ModuleTable'
import { NastavenieDph } from './NastavenieDph'
import { SummaryStats } from './SummaryStats'

/**
 * Obsah Zhrnutia (DOČASNE – Zhrnutie zaniká, nahradí ho krok 4 Ponuka): štatistiky, podiely skupín, tabuľka modulov,
 * réžia zvlášť a súčty zákazky. Všetko z obchodu rozpočtu a enginu – zmena v Stavbe (alebo DPH tu) sa prejaví hneď.
 *
 * Nad rámec dizajnu: stav ukladania a režim iba na čítanie (`role="status"`, R42) nad štatistikami, sadzba DPH,
 * prenesenie daňovej povinnosti (R21) a odkazy na stiahnutie PDF / XLSX pod súčtami. Bez animácií (Koncept 3 §2).
 */
export function ObsahZhrnutia() {
  const vysledok = useVysledok((v) => v)
  const sadzba = useRozpocet((s) => s.rozpocet.sadzbaDph)
  const pohlad = useMemo(() => pohladZhrnutia(vysledok, sadzba), [vysledok, sadzba])
  const router = useRouter()

  return (
    <div data-rz="zhrnutie">
      <StavUkladania />
      <SummaryStats statistiky={pohlad.statistiky} />
      <div className="mt-4 grid grid-cols-1 gap-4 @lap:grid-cols-[320px_minmax(0,1fr)] @desk:grid-cols-[380px_minmax(0,1fr)]">
        <GroupDonut skupiny={pohlad.skupiny} bezDph={pohlad.sucty.bezDph} />
        <ModuleTable
          pohlad={pohlad}
          onOtvor={(r) => router.push(r.href)}
          doplnok={<NastavenieDph sadzbaVPoli={pohlad.sadzbaVPoli} prenesenie={pohlad.prenesenie} />}
        />
      </div>
    </div>
  )
}
