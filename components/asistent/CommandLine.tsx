'use client'

import { animate, utils } from 'animejs'
import type { KeyboardEvent } from 'react'
import { cx } from '@/components/ui/cx'
import { HLASKY } from '@/lib/ai/hlasky'
import { vysledokPrikazu, type StavPrikazu, type TonSpravy } from '@/lib/asistent/pohlad'
import { useAnime } from '@/lib/anim/useAnime'
import { vycisti } from './anim'
import { TEXTY } from '@/lib/store'
import { useRozpocet } from '@/lib/store/react'
import { useAsistent } from './AsistentKontext'

/** Tiché riadky (R28, R42): nerozpoznaný príkaz a odpoveď ako v dizajne (Main:767), ostatné vo farbách warn / error. */
const TON: Record<TonSpravy, string> = {
  tichy: 'mt-2 text-[13px] text-ink-2',
  upozornenie: 'mt-2 rounded-xl bg-warn-soft px-3 py-2 text-[13px] font-medium text-warn-ink',
  chyba: 'mt-2 rounded-xl bg-error-soft px-3 py-2 text-[13px] font-medium text-error',
}

/**
 * Príkaz v prirodzenom jazyku (Main:761–781): pole a „Spustiť“ (aj Enter); prázdne pole spustí ukážkový príkaz –
 * v Stavbe text dizajnu, v ostatných moduloch zo súčtu otvoreného modulu (R56, `ukazkovyPrikaz`).
 * Priebeh (stav a text modelu) je tichý riadok `role="status"` (R28); nerozpoznaný príkaz vetou z R27. Výsledok –
 * návrh v prerušovanom rámčeku so starou → novou hodnotou a rozdielom z enginu, Prijať / Zamietnuť.
 * Bez práva meniť (Len na čítanie, odoslaná alebo staršia verzia) je pole neaktívne a riadok povie prečo.
 */
export function CommandLine() {
  const { upravy, rezim, stavAi, prikaz, ukazka, nastavPrikaz, stavPrikazu, spustiPrikaz, prikazRef } = useAsistent()
  const naKlaves = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
      e.preventDefault()
      spustiPrikaz()
    }
  }
  const bezPrava = upravy ? null : rezim === 'zamknute' ? HLASKY.zamknute : rezim === 'stara' ? TEXTY.stara : HLASKY.pristup
  // pokojná veta, keď AI nebeží – cieľové príkazy fungujú ďalej (pri odpovedi na príkaz ju nesie odpoveď)
  const aiSprava = upravy && stavAi && stavAi.stav !== 'ok' && stavPrikazu.druh !== 'sprava' ? stavAi.sprava : null

  return (
    <section aria-labelledby="rz-a1">
      <h3 id="rz-a1" className="text-[13px] font-semibold text-ink-2">
        Príkaz v prirodzenom jazyku
      </h3>
      <div className="mt-2 flex gap-2">
        <label className="min-w-0 flex-1">
          <span className="sr-only">Príkaz</span>
          <input
            ref={prikazRef}
            data-rz="cmd"
            type="text"
            value={prikaz}
            onChange={(e) => nastavPrikaz(e.target.value)}
            onKeyDown={naKlaves}
            placeholder={ukazka}
            autoComplete="off"
            disabled={!upravy}
            aria-describedby={bezPrava ? 'rz-a1-pravo' : undefined}
            className="h-11 w-full rounded-xl bg-card-2 px-3 text-sm disabled:opacity-60"
          />
        </label>
        <button
          type="button"
          onClick={spustiPrikaz}
          disabled={!upravy}
          className="h-11 shrink-0 rounded-xl bg-ink px-4 text-sm font-semibold text-bg disabled:cursor-default disabled:opacity-50"
        >
          Spustiť
        </button>
      </div>
      <div role="status" data-rz="cmd-stav">
        {bezPrava && (
          <p id="rz-a1-pravo" className={TON.upozornenie}>
            {bezPrava}
          </p>
        )}
        {aiSprava && <p className={TON.upozornenie}>{aiSprava}</p>}
        {stavPrikazu.druh === 'bezi' && (
          <p className={TON.tichy} aria-busy="true">
            <span className="font-medium">{stavPrikazu.stav}</span>
            {stavPrikazu.text && <span className="mt-1 block whitespace-pre-line">{stavPrikazu.text}</span>}
          </p>
        )}
        {stavPrikazu.druh === 'sprava' && <p className={TON[stavPrikazu.ton]}>{stavPrikazu.text}</p>}
      </div>
      {stavPrikazu.druh === 'navrh' && <VysledokPrikazu key={stavPrikazu.navrhId} stav={stavPrikazu} />}
    </section>
  )
}

/** Výsledok príkazu (Main:769–779): nabehne opacity 0 → 1, y 8 → 0 za 220 ms (Main:1699). */
function VysledokPrikazu({ stav }: { stav: Extract<StavPrikazu, { druh: 'navrh' }> }) {
  const { kod, upravy, prijmiPrikaz, zamietniPrikaz } = useAsistent()
  const navrh = useRozpocet((s) => s.navrhy.find((n) => n.id === stav.navrhId))
  const modul = useRozpocet((s) => s.rozpocet.moduly.find((m) => m.kod === kod))
  const { ref } = useAnime<HTMLDivElement>(({ koren }) => {
    utils.set(koren, { opacity: 0, y: 8 })
    animate(koren, { opacity: 1, y: 0, duration: 220, ease: 'outCubic', onComplete: () => vycisti(koren) })
  }, [])
  // návrh medzitým prijatý alebo zamietnutý inde (duchový riadok) – rámček zmizne
  if (!navrh) return null
  const v = vysledokPrikazu({
    riadky: stav.riadky,
    kod,
    navrh,
    nazovSekcie: (id) => modul?.sekcie.find((s) => s.id === id)?.nazov,
    predmet: (id) => modul?.polozky.find((p) => p.id === id)?.predmet,
  })
  return (
    <div ref={ref} data-rz="cmd-res" role="group" aria-label={stav.nazov} className="mt-3 rounded-2xl border-2 border-dashed border-ai p-3">
      <dl className="grid grid-cols-[auto_1fr] items-baseline gap-x-4 gap-y-1 text-sm">
        {v.zmeny.map((z, i) => (
          <div key={`z${i}`} className="contents">
            <dt className="text-ink-2">{z.popis}</dt>
            <dd className="font-semibold">{z.text}</dd>
          </div>
        ))}
        {v.riadky.map((r) => (
          <div key={r.popis} className="contents">
            <dt className="text-ink-2">{r.popis}</dt>
            <dd className="num">
              <span className="text-ink-2">{r.pred}</span> → <span className="font-semibold">{r.po}</span>
            </dd>
          </div>
        ))}
        {v.rozdiel && (
          <div className="contents">
            <dt className="text-ink-2">rozdiel</dt>
            <dd className="num font-semibold">{v.rozdiel}</dd>
          </div>
        )}
      </dl>
      <p className={cx('mt-2 text-[13px]', navrh.chyba ? 'text-error' : 'text-ink-2')}>{navrh.chyba ?? stav.odovodnenie}</p>
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={prijmiPrikaz}
          disabled={!upravy || navrh.chyba !== null}
          className="h-11 rounded-xl bg-ink px-4 text-sm font-semibold text-bg disabled:cursor-default disabled:opacity-50"
        >
          Prijať
        </button>
        <button type="button" onClick={zamietniPrikaz} disabled={!upravy} className="h-11 rounded-xl bg-card-2 px-4 text-sm font-semibold">
          Zamietnuť
        </button>
      </div>
    </div>
  )
}
