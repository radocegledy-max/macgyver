'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useMemo, useState } from 'react'
import { cx } from '@/components/ui/cx'
import { NAZVY_ROL, type Rola } from '@/lib/auth/role'
import { odhlasitSa } from '@/lib/auth/klient'
import { jeTrasaPrekrytia, TRASY } from '@/lib/moduly'
import { polozkyUctu } from '@/lib/paleta'
import { polozkySpravyVPalete } from '@/lib/pohlady/sprava'
import { usePolozkyPalety } from './PaletaProvider'

export type PouzivatelShellu = { meno: string; rola: Rola }

/** Odkaz / tlačidlo pätičky: malé písmo `text-ink-2`, cieľ dotyku 44 px (min-h-11), focus z globálneho obrysu. */
const POLOZKA = 'inline-flex min-h-11 items-center rounded-xl px-1.5 hover:text-ink hover:underline underline-offset-2 disabled:opacity-50'

/**
 * Pätička shellu pod obsahom každej obrazovky (R20, nad rámec dizajnu – horná lišta je pri 1 440 px plná):
 * „Prihlásený: {meno} · Môj účet · Odhlásiť sa“. Rola Len na čítanie je pri mene (nenápadne, farbou upozornenia).
 * Tie isté ciele pridá aj do palety Ctrl K (po napísaní dopytu) spolu s obrazovkami Správy, ktoré rola vidí –
 * Nastavenia a Používatelia sú od Konceptu 2 v Správe (hlavná navigácia), v pätičke už nie sú.
 *
 * Pod prekrytím konfigurátora a Zhrnutia ostáva vykreslená (rozcestník pod ním nesmie zmeniť výšku), ale je `inert`
 * – klávesnica ani čítačka sa k nej nedostanú a prekrytie ju zakrýva.
 */
export function PataShellu({ pouzivatel }: { pouzivatel: PouzivatelShellu }) {
  const cesta = usePathname()
  const prekryte = jeTrasaPrekrytia(cesta)
  const [odhlasuje, setOdhlasuje] = useState(false)

  const odhlasit = () => {
    setOdhlasuje(true)
    void odhlasitSa()
  }

  const polozky = useMemo(
    () => [...polozkyUctu({ meno: pouzivatel.meno, odhlasit: () => void odhlasitSa() }), ...polozkySpravyVPalete(pouzivatel.rola)],
    [pouzivatel.meno, pouzivatel.rola],
  )
  usePolozkyPalety(polozky)

  const odkaz = (href: string, text: string) => {
    const aktivny = cesta === href
    return (
      <Link href={href} aria-current={aktivny ? 'page' : undefined} className={cx(POLOZKA, aktivny && 'font-semibold text-ink')}>
        {text}
      </Link>
    )
  }

  return (
    <footer data-rz="pata" aria-label="Účet" inert={prekryte} className="mx-auto max-w-[1400px] px-4 pb-6 md:px-6 xl:px-10">
      <div className="flex flex-wrap items-center gap-x-1 border-t border-line pt-2 text-[13px] text-ink-2">
        <p className="mr-1 px-1.5 py-3 leading-5">
          Prihlásený: <span className="font-semibold text-ink">{pouzivatel.meno}</span>
          {pouzivatel.rola === 'citatel' && (
            <>
              {' · '}
              <span className="font-semibold text-warn-ink">{NAZVY_ROL.citatel}</span>
            </>
          )}
        </p>
        <span aria-hidden="true">·</span>
        {odkaz(TRASY.ucet, 'Môj účet')}
        <span aria-hidden="true">·</span>
        <button type="button" onClick={odhlasit} disabled={odhlasuje} className={POLOZKA}>
          {odhlasuje ? 'Odhlasujem…' : 'Odhlásiť sa'}
        </button>
      </div>
    </footer>
  )
}
