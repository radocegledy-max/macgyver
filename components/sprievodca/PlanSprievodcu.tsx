'use client'

import { animate, stagger } from 'animejs'
import { Badge } from '@/components/ui/Badge'
import { cx } from '@/components/ui/cx'
import { useAnime } from '@/lib/anim/useAnime'
import type { PohladPlanu } from '@/lib/sprievodca/plan'
import { RiadokStavu } from './RiadokStavu'

export type PlanSprievodcuProps = {
  pohlad: PohladPlanu
  /** zapnúť / vypnúť konfigurátor pred použitím plánu */
  onPrepni: (kod: string) => void
  nazov: string
  chybaNazvu: string | null
  onNazov: (text: string) => void
  zaklada: boolean
  chybaZalozenia: string | null
  onZalozit: () => void
}

const H3 = 'mt-6 text-[13px] font-semibold text-ink-2'

/**
 * Obsah karty „AI plán – kontrolný zoznam“ po vytvorení plánu (Main:322–354): konfigurátory na zapnutie (zaškrtávacie
 * políčka vo farbe skupiny) s dôvodom, odôvodnenie výberu, odhad zadaných výmer so štítkom „odhad, overiť zameraním“,
 * odhad sumy s rozptylom z enginu a rozpočet klienta, otázky na obhliadku a „Založiť rozpočet“.
 *
 * Čo dizajn nemá a zadanie chce, je poskladané z jeho prvkov: dôvod pri každom konfigurátore a výmere (12 px pod
 * názvom), porovnanie s rozpočtom klienta (štítok), poradie krokov (rovnaký zoznam ako otázky), upozornenia plánu
 * (tichý riadok) a názov zákazky pred založením (pole v štýle vstupov; AI sa neposiela).
 *
 * Keyovaný podľa id plánu – nový plán sa nanovo pripojí a jeho časti nabehnú (Main:1407).
 */
export function PlanSprievodcu({ pohlad, onPrepni, nazov, chybaNazvu, onNazov, zaklada, chybaZalozenia, onZalozit }: PlanSprievodcuProps) {
  const { ref } = useAnime<HTMLDivElement>(({ koren }) => {
    const casti = [...koren.children] as HTMLElement[]
    animate(casti, {
      opacity: [0, 1],
      y: [12, 0],
      delay: stagger(25),
      duration: 240,
      ease: 'outCubic',
      onComplete: () => casti.forEach((c) => {
          c.style.opacity = ''
          c.style.transform = ''
        }),
    })
  }, [])

  return (
    <div ref={ref} data-rz="plan">
      {pohlad.upozornenia.map((u) => (
        <RiadokStavu key={u} ton="warn">
          {u}
        </RiadokStavu>
      ))}
      <h3 className="mt-5 text-[13px] font-semibold text-ink-2">Konfigurátory na zapnutie</h3>
      <ul className="mt-2 grid grid-cols-1 gap-x-4 md:grid-cols-2">
        {pohlad.moduly.map((m) => (
          <li key={m.kod}>
            <label data-g={m.skupina} className="flex min-h-11 items-center gap-3 rounded-xl px-2 text-sm hover:bg-card-2">
              <input
                type="checkbox"
                checked={m.zapnuty}
                onChange={() => onPrepni(m.kod)}
                disabled={zaklada}
                aria-describedby={m.dovod ? `rz-w-dovod-${m.kod}` : undefined}
                className="size-5 shrink-0 accent-(--g-ink)"
              />
              <span className="w-6 shrink-0 text-right text-[13px] text-ink-3 num">{m.cislo}</span>
              <span className="min-w-0 flex-1 py-1">
                <span className="block truncate">{m.nazov}</span>
                {m.dovod && (
                  <span id={`rz-w-dovod-${m.kod}`} aria-hidden="true" className="block text-xs text-ink-2">
                    {m.dovod}
                  </span>
                )}
              </span>
            </label>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[13px] text-ink-2">{pohlad.dovodVyberu}</p>
      <h3 className={H3}>Odhad výmer</h3>
      <ul className="mt-2 flex flex-col">
        {pohlad.vymery.map((v) => (
          <li key={v.kod} data-vymera={v.kod} className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 border-b border-line py-1.5 text-sm last:border-0">
            <span className="min-w-0 flex-1">{v.nazov}</span>
            <span className="font-semibold num">{v.hodnota}</span>
            <span className="inline-flex h-6 items-center rounded-md bg-warn-soft px-1.5 text-xs font-medium text-warn-ink">odhad, overiť zameraním</span>
            {/* dôvod odhadu na vlastnom riadku pod výmerou (dizajn ho nemá) */}
            {v.dovod && <span className="-mt-0.5 basis-full text-xs text-ink-2">{v.dovod}</span>}
          </li>
        ))}
      </ul>
      <h3 className={H3}>Odhad sumy s rozptylom</h3>
      <p data-rz="odhad-sumy" className="mt-2 font-display text-[26px] font-extrabold tracking-tight num">
        {pohlad.odhad.suma} <span className="text-base font-semibold text-ink-2">± {pohlad.odhad.rozptyl}&nbsp;%</span>
      </p>
      <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-2">
        <span>
          Rozpočet klienta: <span className="font-semibold text-ink num">{pohlad.rozpocetKlienta}</span>
        </span>
        {pohlad.porovnanie && <Badge tone={pohlad.porovnanie.ton}>{pohlad.porovnanie.text}</Badge>}
      </p>
      {pohlad.odhad.popis && <p className="mt-1 text-[13px] text-ink-2">{pohlad.odhad.popis}</p>}
      {pohlad.kroky.length > 0 && (
        <>
          <h3 className={H3}>Poradie krokov</h3>
          <ol className="mt-2 flex list-decimal flex-col gap-1.5 pl-5 text-sm">
            {pohlad.kroky.map((k, i) => (
              <li key={i}>{k}</li>
            ))}
          </ol>
        </>
      )}
      <h3 className={H3}>Otázky na obhliadku</h3>
      <ol className="mt-2 flex list-decimal flex-col gap-1.5 pl-5 text-sm">
        {pohlad.otazky.map((o, i) => (
          <li key={i}>{o}</li>
        ))}
      </ol>
      <div className="mt-6">
        <label className="block">
          <span className="block text-xs text-ink-2">Názov zákazky</span>
          <span className={cx('mt-1 flex h-11 items-center gap-1.5 rounded-xl bg-card-2 px-3', chybaNazvu && 'ring-2 ring-inset ring-error')}>
            <input
              id="rz-w-nazov"
              type="text"
              value={nazov}
              onChange={(e) => onNazov(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  onZalozit()
                }
              }}
              disabled={zaklada}
              autoComplete="off"
              aria-required
              aria-invalid={chybaNazvu ? true : undefined}
              aria-describedby={chybaNazvu ? 'rz-w-nazov-chyba' : undefined}
              className="w-full min-w-0 bg-transparent text-sm"
            />
          </span>
        </label>
        {chybaNazvu && (
          <p id="rz-w-nazov-chyba" className="mt-1 text-xs font-medium text-error">
            {chybaNazvu}
          </p>
        )}
      </div>
      <button
        type="button"
        onClick={onZalozit}
        disabled={zaklada}
        aria-busy={zaklada}
        className="mt-6 flex h-12 w-full items-center justify-center rounded-2xl bg-ink px-5 text-sm font-semibold text-bg disabled:cursor-default disabled:opacity-50"
      >
        Založiť rozpočet
      </button>
      <div role="status" data-rz="stav-zalozenia">
        {zaklada && <RiadokStavu ton="ai">Zakladám rozpočet…</RiadokStavu>}
        {chybaZalozenia && <RiadokStavu ton="error">{chybaZalozenia}</RiadokStavu>}
      </div>
    </div>
  )
}
