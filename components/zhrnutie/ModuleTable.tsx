import type { ReactNode } from 'react'
import { cx } from '@/components/ui/cx'
import { eur, pct } from '@/lib/kalkulacia/format'
import type { PohladZhrnutia, RiadokZhrnutia } from '@/lib/pohlady/zhrnutie'
import { ShareBar } from './ShareBar'

/** Stĺpce tabuľky (Main:1453): 2 → @tab 5 → @desk 7. */
const STLPCE = '@tab:grid-cols-[28px_minmax(0,1fr)_116px_104px_150px] @desk:grid-cols-[28px_minmax(0,1fr)_104px_116px_104px_72px_170px]'
/** hlavička stĺpcov (`zHead`, Main:1454) */
export const HLAVICKA_TABULKY = `mt-3 hidden items-center gap-x-3 px-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-ink-3 @tab:grid ${STLPCE}`
/** riadok (`zRow`, Main:1455) */
export const RIADOK_TABULKY = `grid min-h-11 w-full grid-cols-2 items-center gap-x-3 gap-y-1 rounded-xl px-2 py-1.5 text-left hover:bg-card-2 ${STLPCE}`

export type ModuleTableProps = {
  pohlad: PohladZhrnutia
  /** prepnutie modulu priamo v prekrytí (`swapModul`) */
  onOtvor: (riadok: RiadokZhrnutia) => void
  /** nastavenie DPH zákazky a odkazy na stiahnutie pod súčtami (nad rámec dizajnu – R21, export) */
  doplnok?: ReactNode
}

/**
 * Tabuľka modulov (Main:704–737): moduly 1 – 17 s nákladom, predajom, ziskom, prirážkou a pruhom podielu, súčet
 * modulov, réžia (18) zvlášť a súčty zákazky. Riadok je tlačidlo – otvorí modul v tom istom prekrytí. Jeho prístupný
 * názov je viditeľný text riadku v poradí stĺpcov (pri užšom kontajneri bez skrytých stĺpcov), nie `aria-label`
 * z dizajnu, ktorý viditeľný text neobsahoval (R44, WCAG 2.5.3).
 */
export function ModuleTable({ pohlad, onOtvor, doplnok }: ModuleTableProps) {
  return (
    <section data-rise className="rounded-3xl bg-card p-3 elev-card @tab:p-5" aria-labelledby="rz-z2">
      <h2 id="rz-z2" className="px-2 font-display text-lg font-bold tracking-tight">
        Moduly 1 – 17
      </h2>
      <div aria-hidden="true" className={HLAVICKA_TABULKY}>
        <span>#</span>
        <span>Modul</span>
        <span className="hidden text-right @desk:block">Náklad</span>
        <span className="text-right">Predaj bez DPH</span>
        <span className="text-right">Zisk</span>
        <span className="hidden text-right @desk:block">Prirážka</span>
        <span>Podiel</span>
      </div>
      {pohlad.moduly.map((r) => (
        <Riadok key={r.kod} riadok={r} onOtvor={onOtvor} />
      ))}
      <dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-6 gap-y-1 rounded-2xl bg-card-2 px-4 py-3 text-sm">
        <dt className="text-ink-2">Moduly 1 – 17 spolu bez DPH</dt>
        <dd className="text-right font-semibold num">{eur(pohlad.modulySpolu)}</dd>
      </dl>
      {pohlad.rezia && (
        <>
          <h2 className="mt-6 px-2 font-display text-lg font-bold tracking-tight">Režijné náklady</h2>
          <Riadok riadok={pohlad.rezia} onOtvor={onOtvor} rezia />
        </>
      )}
      <dl data-rz="sucty-zhrnutia" className="mt-4 grid grid-cols-[1fr_auto] gap-x-6 gap-y-1.5 rounded-2xl bg-card-2 px-4 py-4 text-sm">
        <dt className="text-ink-2">Spolu bez DPH</dt>
        <dd className="text-right font-semibold num">{eur(pohlad.sucty.bezDph)}</dd>
        <dt className="text-ink-2">DPH {pohlad.sadzbaDph}</dt>
        <dd className="text-right font-semibold num">{eur(pohlad.sucty.dph)}</dd>
        <dt className="font-display text-lg font-bold">Spolu s DPH</dt>
        <dd className="text-right font-display text-lg font-bold num">{eur(pohlad.sucty.sDph)}</dd>
        <dt className="text-ink-2">Zisk</dt>
        <dd className="text-right font-semibold text-profit num">{eur(pohlad.sucty.zisk)}</dd>
      </dl>
      {doplnok}
    </section>
  )
}

function Riadok({ riadok: r, onOtvor, rezia = false }: { riadok: RiadokZhrnutia; onOtvor: (r: RiadokZhrnutia) => void; rezia?: boolean }) {
  return (
    <button
      type="button"
      data-g={r.skupina}
      data-modul={r.cislo}
      onClick={() => onOtvor(r)}
      className={cx(RIADOK_TABULKY, !r.zapnuty && 'opacity-60')}
    >
      <span className="hidden text-[13px] text-ink-3 num @tab:block">{r.cislo}</span>
      {/* réžia má v dizajne `truncate`, moduly 1 – 17 `leading-5` (Main:710, Main:724) */}
      <span className={cx('col-span-2 min-w-0 text-sm font-medium @tab:col-span-1', rezia ? 'truncate' : 'leading-5')}>
        {r.nazov}
        {r.poznamka && <span className="block text-xs font-normal text-ink-3">{r.poznamka}</span>}
      </span>
      <span className="hidden text-right text-sm text-ink-2 num @desk:block">{eur(r.naklad)}</span>
      <span className="text-sm font-semibold num @tab:text-right">{eur(r.predaj)}</span>
      <span className="hidden text-right text-sm text-profit num @tab:block">{eur(r.zisk)}</span>
      <span className="hidden text-right text-sm text-ink-2 num @desk:block">{pct(r.prirazka)}</span>
      <ShareBar sirka={r.sirka} podiel={r.podiel} />
    </button>
  )
}
