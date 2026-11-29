'use client'

import Link from 'next/link'
import { Fragment } from 'react'
import type { Dlazdica, Vyskyt } from '@/lib/kalkulacia/konfigurator/typy'
import { vetyVyskytu } from '@/lib/konfigurator/dynamicky/pohlad'
import { useDynamicky } from './KontextDynamicky'
import { ODKAZ_POLA } from './PoleCeny'

/**
 * Tiché vety bloku výskytu (docs/KONFIGURATOR-PODLAHA.md §5 `PoznamkyVyskytu`, `Dlazdica.poznamky`): „Pod túto podlahu
 * patrí podložka – pridáte ju v ďalšom kroku.“ (kým podložka nie je pridaná) / „Podložka je súčasťou podlahy.“ – texty
 * a podmienky z definície (pohľad `vetyVyskytu`). Veta s odkazom na iný konfigurátor (kolo k17 U15 – „Drez pridáte
 * v konfigurátore Drez, batéria a vybavenie kuchyne.“) má za sebou odkaz s jeho názvom. Kolo k22 (B6): veta, ktorá menuje
 * iný konfigurátor zákazky („… sa ráta v Elektroinštalácii.“), má „Otvoriť konfigurátor Elektroinštalácia“; viac
 * konfigurátorov = viac odkazov za sebou.
 */
export function PoznamkyVyskytu({ dl, vyskyt }: { dl: Dlazdica; vyskyt: Vyskyt }) {
  const { z } = useDynamicky()
  const vety = vetyVyskytu(z, dl, vyskyt)
  if (vety.length === 0) return null
  return (
    <div className="flex flex-col gap-1 border-t border-dashed border-line pt-3" data-rz="poznamky-vyskytu">
      {vety.map((v) => (
        <p key={v.text} className="text-[13px] text-ink-2" data-rz="poznamka-vyskytu">
          {v.text}
          {[...(v.odkaz ? [v.odkaz] : []), ...(v.dalsie ?? [])].map((o, i) => (
            <Fragment key={o.href}>
              {i === 0 ? ' ' : ' · '}
              <Link href={o.href} className={ODKAZ_POLA} data-rz="odkaz-poznamky">
                {o.text}
              </Link>
            </Fragment>
          ))}
        </p>
      ))}
    </div>
  )
}
