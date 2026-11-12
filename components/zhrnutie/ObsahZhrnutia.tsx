'use client'

import { animate, stagger } from 'animejs'
import { useMemo } from 'react'
import { StavUkladania } from '@/components/modul/StavUkladania'
import { useAnime } from '@/lib/anim/useAnime'
import { useSharedTransition } from '@/lib/anim/useSharedTransition'
import { ATRIBUT_HYDRATACIE } from '@/lib/hydratacia'
import { OBVOD_PRSTENCA, pohladZhrnutia } from '@/lib/pohlady/zhrnutie'
import { useRozpocet, useVysledok } from '@/lib/store/react'
import { GroupDonut } from './GroupDonut'
import { ModuleTable } from './ModuleTable'
import { NastavenieDph } from './NastavenieDph'
import { SummaryStats } from './SummaryStats'

/**
 * Obsah Zhrnutia (Main:670–739) v ráme konfigurátora („modul 19“): štatistiky, podiely skupín, tabuľka modulov,
 * réžia zvlášť a súčty zákazky. Všetko z obchodu rozpočtu a enginu – zmena v Stavbe (alebo DPH tu) sa prejaví hneď.
 *
 * Nad rámec dizajnu: stav ukladania a režim iba na čítanie (`role="status"`, R42) nad štatistikami, sadzba DPH,
 * prenesenie daňovej povinnosti (R21) a odkazy na stiahnutie PDF / XLSX pod súčtami.
 *
 * Animácia (`animZhrnutie`, Main:1413–1418): segmenty prstenca narastú (700 ms, oneskorenie 200 + i × 110 ms)
 * a pruhy podielov sa roztiahnu zľava (420 ms, stagger 28 od 260 ms). Iba po otvorení v aplikácii – pri priamom
 * načítaní URL je obsah zo servera hneď celý (ako zdieľaný prechod); pri obmedzenom pohybe nič.
 */
export function ObsahZhrnutia() {
  const vysledok = useVysledok((v) => v)
  const sadzba = useRozpocet((s) => s.rozpocet.sadzbaDph)
  const pohlad = useMemo(() => pohladZhrnutia(vysledok, sadzba), [vysledok, sadzba])
  const { prepni } = useSharedTransition()

  const { ref } = useAnime<HTMLDivElement>(({ koren }) => {
    // počas prvej hydratácie atribút ešte nie je (nastaví ho ThemeProvider až po efektoch potomkov)
    if (!document.documentElement.hasAttribute(ATRIBUT_HYDRATACIE)) return
    const C = OBVOD_PRSTENCA
    koren.querySelectorAll<SVGCircleElement>('[data-donut]').forEach((c, i) => {
      const dlzka = Number.parseFloat(c.dataset.donut ?? '') || 0
      const o = { l: 0 }
      c.setAttribute('stroke-dasharray', `0 ${C}`)
      animate(o, {
        l: dlzka,
        duration: 700,
        delay: 200 + i * 110,
        ease: 'outCubic',
        onUpdate: () => c.setAttribute('stroke-dasharray', `${o.l} ${C - o.l}`),
        // na konci hodnota z dát (React ju medzitým mohol zmeniť)
        onComplete: () => c.setAttribute('stroke-dasharray', `${c.dataset.donut ?? '0'} ${C - (Number.parseFloat(c.dataset.donut ?? '') || 0)}`),
      })
    })
    const pruhy = koren.querySelectorAll<HTMLElement>('[data-zbar]')
    if (pruhy.length) animate(pruhy, { scaleX: [0, 1], delay: stagger(28, { start: 260 }), duration: 420, ease: 'outCubic' })
  }, [])

  return (
    <div ref={ref} data-rz="zhrnutie">
      <StavUkladania />
      <SummaryStats statistiky={pohlad.statistiky} />
      <div className="mt-4 grid grid-cols-1 gap-4 @lap:grid-cols-[320px_minmax(0,1fr)] @desk:grid-cols-[380px_minmax(0,1fr)]">
        <GroupDonut skupiny={pohlad.skupiny} bezDph={pohlad.sucty.bezDph} />
        <ModuleTable
          pohlad={pohlad}
          onOtvor={(r) => prepni({ cislo: r.cislo, href: r.href })}
          doplnok={<NastavenieDph sadzbaVPoli={pohlad.sadzbaVPoli} prenesenie={pohlad.prenesenie} />}
        />
      </div>
    </div>
  )
}
