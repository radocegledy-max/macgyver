'use client'

import Link from 'next/link'
import { buttonClass } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { eur } from '@/lib/kalkulacia/format'
import { TRASY } from '@/lib/moduly'
import { formatujCas } from '@/lib/store/texty'
import type { KartaZakazky } from '@/lib/pohlady/zakazky'
import { Stitok, type Hlasenie } from './spolocne'
import { PotvrdenieStavuZakazky, StitokStavu, useZmenaStavu, VyberStavu } from './StavZakazky'

/**
 * Stĺpce evidencie od 1 280 px (ako tabuľka modulov Zhrnutia, Main:1453): Zákazka · Stav · Verzia · Predaj bez DPH ·
 * Zisk · Posledná zmena · akcie.
 */
export const STLPCE_EVIDENCIE = 'xl:grid-cols-[minmax(0,2.2fr)_156px_64px_128px_116px_minmax(0,1.2fr)_76px]'
export const HLAVICKA_EVIDENCIE = `hidden items-end gap-x-3 px-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-ink-3 xl:grid ${STLPCE_EVIDENCIE}`

export type RiadokZakazkyProps = {
  karta: KartaZakazky
  /** rola smie meniť stav (Admin, Rozpočtár) */
  upravy: boolean
  /** klik na názov: aktivuje zákazku a otvorí rozcestník */
  onOtvor: () => void
  zaneprazdnena: boolean
  onHlasenie: (h: Hlasenie | null) => void
}

/**
 * Riadok evidencie zákaziek (Koncept 2 §5). Od 1 280 px riadok tabuľky, pod tým karta: názov, pod ním číslo zákazky,
 * klient a adresa,
 * pod ním stav, verzia, sumy a posledná zmena. Názov je tlačidlo „otvoriť do práce“ (aktivuje zákazku a otvorí
 * rozcestník – jeden klik ako doteraz), „Detail“ vedie na detail zákazky. Stav mení výber stavu (s potvrdením,
 * kde je zmena nevratná vo vzťahu k verzii); Len na čítanie vidí iba štítok.
 */
export function RiadokZakazky({ karta: k, upravy, onOtvor, zaneprazdnena, onHlasenie }: RiadokZakazkyProps) {
  const zmena = useZmenaStavu(k, onHlasenie)
  const klient = k.klient.meno ?? '[KLIENT]'
  const adresa = k.klient.adresa ?? '[ADRESA]'
  const kedy = formatujCas(k.zmeneneKedy)

  return (
    <li data-zakazka={k.id} data-stav={k.stav} className="border-b border-line last:border-b-0">
      <div className={cx('grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 rounded-xl px-2 py-3 xl:py-2', STLPCE_EVIDENCIE)}>
        <span className="min-w-0">
          <button
            type="button"
            onClick={onOtvor}
            disabled={zaneprazdnena}
            aria-current={k.aktivna ? 'true' : undefined}
            aria-describedby={`zakazka-${k.id}-klient`}
            className="flex min-h-11 max-w-full items-center gap-2 rounded-lg text-left disabled:cursor-progress xl:min-h-0"
          >
            <span className="min-w-0 font-display text-[17px] font-bold leading-6 tracking-tight underline-offset-2 hover:underline">{k.nazov}</span>
            {k.aktivna && <Stitok ton="skupina">otvorená</Stitok>}
          </button>
          <span id={`zakazka-${k.id}-klient`} className="block truncate text-sm text-ink-2">
            <span data-rz="cislo-zakazky" className="font-semibold num">
              {k.cislo}
            </span>{' '}
            · {klient} · {adresa}
          </span>
        </span>

        <Link
          href={TRASY.zakazka(k.id)}
          aria-label={`Detail – ${k.nazov}`}
          className={buttonClass({ variant: 'link', size: 'tight', className: 'col-start-2 row-start-1 self-start xl:col-start-7 xl:justify-self-end xl:self-center' })}
        >
          Detail
        </Link>

        {/* pod 1 280 px riadok údajov pod názvom; od 1 280 px bunky tabuľky (contents) */}
        <span className="col-span-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-ink-2 xl:col-span-1 xl:contents">
          <span className="xl:col-start-2 xl:row-start-1">
            {upravy ? <VyberStavu z={k} zmena={zmena} /> : <StitokStavu stav={k.stav} />}
          </span>
          <span className="flex items-center gap-1.5 xl:col-start-3 xl:row-start-1 xl:text-sm xl:text-ink">
            <span className="xl:sr-only">Verzia</span>
            <span className="font-semibold num">{k.cisloVerzie ?? '—'}</span>
            {k.odoslana && <span className="sr-only">(odoslaná)</span>}
            {k.odoslana && (
              <span aria-hidden="true" title="Posledná verzia je odoslaná" className="size-1.5 rounded-full bg-profit" />
            )}
          </span>
          <span className="xl:col-start-4 xl:row-start-1 xl:text-right">
            <span className="xl:sr-only">Bez DPH </span>
            <span className="text-sm font-semibold text-ink num">{eur(k.bezDph)}</span>
          </span>
          <span className="xl:col-start-5 xl:row-start-1 xl:text-right">
            <span className="xl:sr-only">Zisk </span>
            <span className="text-sm font-semibold text-profit num">{eur(k.zisk)}</span>
          </span>
          <span className="min-w-0 xl:col-start-6 xl:row-start-1">
            <span className="xl:sr-only">Zmenené </span>
            <span className="num xl:block xl:text-ink">{kedy}</span>
            {k.zmeneneKto && (
              <>
                <span className="xl:hidden"> · </span>
                <span className="xl:block xl:truncate xl:text-xs">{k.zmeneneKto}</span>
              </>
            )}
          </span>
        </span>
      </div>
      {upravy && (
        <div className="px-2 pb-2 empty:hidden">
          <PotvrdenieStavuZakazky z={k} zmena={zmena} />
        </div>
      )}
    </li>
  )
}
