'use client'

import { useId, useLayoutEffect, useRef, useState } from 'react'
import { plural } from '@/lib/kalkulacia/format'
import type { Zostava } from '@/lib/sprava/typy'
import type { ZostavaPasu } from '@/lib/zostavy'
import { kartyVDvochRiadkoch, vetaPasu } from './pasZostav'

/** Tiché tlačidlo v tvare odkazu farbou skupiny (ako „Pridať ďalšiu“). */
const AKCIA = 'inline-flex min-h-11 items-center rounded-xl px-2.5 text-[13px] font-semibold text-(--g-ink) hover:bg-card-2'

/**
 * Pás „Zostavy“ nad kartami cenníka: všetky zostavy, ktoré cenník konfigurátora ponúka (`zostavyPasu` – najprv tie
 * s položkou v otvorenom kroku, potom ostatné); karta (názov, popis, počet položiek) otvorí panel zostavy. Pod 768 px
 * vodorovný pás s posúvaním (stránka nepreteká), širšie karty v riadkoch – pri viacerých zostavách iba prvé dva riadky
 * a tiché „Zobraziť všetky zostavy (N)“, aby pás nezatlačil cenník. Veta pri nadpise povie, čo je zostava.
 */
export function PasZostav({ zostavy, prazdny, onOtvor }: { zostavy: readonly ZostavaPasu<Zostava>[]; prazdny: boolean; onOtvor: (id: string) => void }) {
  const id = useId()
  const zoznam = useRef<HTMLUListElement>(null)
  // koľko kariet sú dva riadky (null = vodorovný pás bez zalamovania – všetky)
  const [limit, setLimit] = useState<number | null>(null)
  const [vsetky, setVsetky] = useState(false)
  useLayoutEffect(() => {
    const ul = zoznam.current
    if (!ul) return
    const prepocitaj = () => setLimit(getComputedStyle(ul).flexWrap === 'wrap' ? kartyVDvochRiadkoch(ul.clientWidth) : null)
    prepocitaj()
    const pozor = new ResizeObserver(prepocitaj)
    pozor.observe(ul)
    return () => pozor.disconnect()
  }, [])
  const prebytok = limit !== null && zostavy.length > limit
  const zobrazene = prebytok && !vsetky ? zostavy.slice(0, limit) : zostavy
  const vKroku = zostavy.filter((z) => z.vKroku).length

  return (
    <section aria-labelledby={id} data-rz="pas-zostav" className="mt-4">
      <div className="flex flex-wrap items-baseline gap-x-2 px-1">
        <h3 id={id} className="text-[13px] font-semibold text-ink-2">
          Zostavy
        </h3>
        <p className="text-[13px] text-ink-2">{vetaPasu(prazdny, vKroku, zostavy.length - vKroku)}</p>
      </div>
      <ul ref={zoznam} id={`${id}-zoznam`} className="mt-2 flex snap-x gap-2 overflow-x-auto pb-1 @tab:flex-wrap @tab:overflow-visible @tab:pb-0">
        {zobrazene.map(({ zostava: z, pocet, vKroku: vTomtoKroku }) => (
          <li key={z.id} data-v-kroku={vTomtoKroku || undefined} className="flex w-60 shrink-0 snap-start @tab:w-auto @tab:max-w-[18rem] @tab:min-w-[12rem] @tab:flex-1 @tab:basis-56">
            <button
              type="button"
              aria-haspopup="dialog"
              data-zostava={z.id}
              onClick={() => onOtvor(z.id)}
              className="flex w-full flex-col items-start gap-1 rounded-2xl bg-(--g-soft) p-3 text-left ring-(--g) hover:ring-2"
            >
              <span className="text-sm font-semibold leading-5 wrap-break-word">{z.nazov}</span>
              {z.popis && <span className="line-clamp-2 text-[13px] leading-5 text-ink-2">{z.popis}</span>}
              <span className="mt-auto pt-0.5 text-xs font-semibold text-(--g-ink) num">{plural(pocet, 'položka', 'položky', 'položiek')}</span>
            </button>
          </li>
        ))}
      </ul>
      {prebytok && (
        <button type="button" aria-expanded={vsetky} aria-controls={`${id}-zoznam`} onClick={() => setVsetky((v) => !v)} className={`${AKCIA} mt-1`} data-rz="vsetky-zostavy">
          {vsetky ? 'Zobraziť menej zostáv' : `Zobraziť všetky zostavy (${zostavy.length})`}
        </button>
      )}
    </section>
  )
}
