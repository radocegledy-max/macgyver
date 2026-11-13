'use client'

import { animate, utils } from 'animejs'
import { useId, useLayoutEffect, useRef } from 'react'
import { useAnime } from '@/lib/anim/useAnime'
import { adresaObrazka, type ObrazokPolozky } from '@/lib/cennik/obrazok'
import { PRIORITA_ESC, useEsc } from '@/lib/klavesnica/esc'
import { cx } from './cx'
import { Icon } from './Icon'

/**
 * Plocha obrázka položky cenníka: obrázok **vpísaný** (`object-contain`) – dlhá doska, vysoké dvere či batéria sa
 * neorežú – na bielej ploche s jemným rámom. Biela aj v tmavom režime: fotky dodávateľov majú biele pozadie a PNG
 * s priehľadným pozadím je kreslené na svetlé (čierna kresba by na tmavej ploche zmizla); rovnako ako QR kód
 * v Dvojstupňovom overení. Pevné rozmery z `className` (žiadny posun rozloženia), `loading="lazy"`.
 */
const PLOCHA = 'shrink-0 overflow-hidden bg-white ring-1 ring-line'

export type NahladObrazkaProps = {
  obrazok: ObrazokPolozky
  /** rozmer a zaoblenie (napr. `size-14 rounded-xl`) */
  className?: string
  /** alternatívny text; predvolene prázdny – názov položky je hneď vedľa (WCAG H67) */
  alt?: string
}

/** Malý náhľad obrázka (zoznam cenníka, karta konfigurátora, panel položky). */
export function NahladObrazka({ obrazok, className, alt = '' }: NahladObrazkaProps) {
  return (
    <span className={cx(PLOCHA, 'block', className)} data-rz="nahlad-obrazka">
      {/* obrázok cenníka zo servera aplikácie (trasa /api/cennik/obrazok) – next/image by ho len znova zmenšoval */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={adresaObrazka(obrazok.id)}
        alt={alt}
        width={obrazok.sirka}
        height={obrazok.vyska}
        loading="lazy"
        decoding="async"
        draggable={false}
        className="size-full object-contain"
      />
    </span>
  )
}

/** Tichý zástupný štvorec položky bez obrázka (keď iné karty kroku obrázok majú) – dekorácia, čítačka ho preskočí. */
export function ZastupnyNahlad({ className }: { className?: string }) {
  return (
    <span aria-hidden="true" data-rz="nahlad-zastupny" className={cx('grid shrink-0 place-items-center bg-card text-ink-3', className)}>
      <Icon name="obrazok" />
    </span>
  )
}

export type VacsiNahladProps = {
  obrazok: ObrazokPolozky
  /** názov položky – nadpis dialógu (obrázok má prázdny alternatívny text, názov je hneď nad ním) */
  nazov: string
  onZavri: () => void
}

/**
 * Väčší náhľad obrázka ako modálny `<dialog>` (rovnako ako panel Cenníka): focus ostáva v dialógu (obsah pod ním je
 * `inert`), po otvorení je na tlačidle Zavrieť, Esc, krížik aj klik vedľa zavrú a focus sa vráti na náhľad, ktorý
 * dialóg otvoril. Esc ide cez spoločnú obsluhu aplikácie s prioritou nad konfigurátorom (inak by Esc zavrel aj
 * konfigurátor). Karta sa prispôsobí obrázku (najviac 960 px a výška okna, malý obrázok sa nezväčšuje – nerozmaže sa).
 * Nábeh 180 ms (opacity, mierne zväčšenie); pri obmedzenom pohybe bez animácie.
 */
export function VacsiNahlad({ obrazok, nazov, onZavri }: VacsiNahladProps) {
  const dialog = useRef<HTMLDialogElement | null>(null)
  const nadpisId = useId()
  useEsc(true, PRIORITA_ESC.nahlad, onZavri)

  const { ref } = useAnime<HTMLDivElement>(({ koren }) => {
    utils.set(koren, { opacity: 0, scale: 0.98 })
    animate(koren, {
      opacity: 1,
      scale: 1,
      duration: 180,
      ease: 'outCubic',
      onComplete: () => {
        koren.style.opacity = ''
        koren.style.transform = ''
      },
    })
  }, [])

  useLayoutEffect(() => {
    const d = dialog.current
    if (!d) return
    const predtym = document.activeElement instanceof HTMLElement ? document.activeElement : null
    if (!d.open) d.showModal()
    d.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    return () => {
      if (d.open) d.close()
      if (predtym?.isConnected) predtym.focus({ preventScroll: true })
    }
  }, [])

  return (
    <dialog
      ref={dialog}
      aria-labelledby={nadpisId}
      data-rz="vacsi-nahlad"
      onCancel={(e) => {
        e.preventDefault()
        onZavri()
      }}
      onClick={(e) => {
        // klik na podklad (mimo karty dialógu)
        if (e.target === e.currentTarget) onZavri()
      }}
      className="m-auto max-h-none max-w-none overflow-visible bg-transparent p-4 text-ink backdrop:bg-black/50"
    >
      <div ref={ref} className="flex max-h-[calc(100dvh-32px)] w-fit max-w-[min(calc(100vw-32px),960px)] min-w-[min(calc(100vw-32px),360px)] flex-col rounded-3xl bg-card p-4 elev-pop md:p-5">
        <header className="flex items-start gap-3">
          <h2 id={nadpisId} className="min-w-0 flex-1 py-2 font-display text-lg font-bold leading-6 tracking-tight wrap-break-word md:text-xl">
            {nazov}
          </h2>
          <button
            type="button"
            data-autofocus=""
            onClick={onZavri}
            aria-label="Zavrieť náhľad"
            className="-mr-1 grid size-11 shrink-0 place-items-center rounded-xl text-ink-2 hover:bg-card-2"
          >
            <Icon name="zavriet" />
          </button>
        </header>
        <div className="mt-3 flex min-h-0 flex-1 items-center justify-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={adresaObrazka(obrazok.id)}
            // názov položky je nadpis dialógu hneď nad obrázkom – rovnaký alternatívny text by čítačka čítala dvakrát
            alt=""
            width={obrazok.sirka}
            height={obrazok.vyska}
            decoding="async"
            className="block h-auto max-h-[calc(100dvh-136px)] w-auto max-w-full rounded-2xl bg-white object-contain ring-1 ring-line"
          />
        </div>
      </div>
    </dialog>
  )
}
