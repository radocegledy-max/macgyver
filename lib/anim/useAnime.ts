/**
 * Spoločný hook pre všetky animácie (anime.js v4, rozbor §6.1, Handoff „4 · Animácie“):
 *
 * - animácie bežia v `createScope({ root })`: selektory v `animate('[data-x]', …)` hľadajú iba v koreni
 *   a všetko, čo vznikne v scope (animate, utils.set, createTimeline, createAnimatable, onScroll …),
 *   sa pri odpojení alebo zmene závislostí vráti cez `scope.revert()` (zmažú sa aj inline štýly);
 * - pri `prefers-reduced-motion` sa nespustí nič – ani skrytý počiatočný stav, takže obsah je viditeľný;
 *   zapnutie obmedzeného pohybu za behu bežiace animácie vráti;
 * - skrytý počiatočný stav nastavuje skript cez `utils.set(…)` v `nastav`, nikdy CSS;
 * - `nastav` beží v `useLayoutEffect`, teda pred prvým vykreslením – skrytý stav nebliká.
 *
 * ```tsx
 * const { ref } = useAnime<HTMLDivElement>(() => {
 *   utils.set('[data-hero]', { opacity: 0, y: 18 })
 *   animate('[data-hero]', { opacity: 1, y: 0, delay: stagger(70), duration: 420, ease: 'outCubic' })
 * }, [])
 * return <div ref={ref}>…</div>
 * ```
 *
 * Animácie z obsluhy udalostí (klik, hover) spúšťaj cez `spusti(() => animate(…))` – bežia v tom istom
 * scope, rešpektujú obmedzený pohyb a vrátia sa pri odpojení.
 */
import { createScope, type Scope } from 'animejs'
import { useCallback, useLayoutEffect, useRef, type DependencyList, type RefObject } from 'react'
import { jeObmedzenyPohyb, useObmedzenyPohyb } from './pohyb'

export type KontextAnime<T extends Element> = {
  /** Koreňový prvok (ten, na ktorom je `ref`). */
  koren: T
  /** Scope anime.js – napr. `scope.add('meno', fn)` pre metódy volané zvonka. */
  scope: Scope
}

export type VysledokUseAnime<T extends Element> = {
  /** Pripoj na koreňový prvok animovanej časti. Bez neho sa nič nespustí. */
  ref: RefObject<T | null>
  /** Spustí animáciu v scope (z obsluhy udalosti). Pri obmedzenom pohybe nič neurobí. */
  spusti: (animacia: (kontext: KontextAnime<T>) => void) => void
  /** Obmedzený pohyb (reaguje na zmenu) – napr. pre okamžité prepnutie stavu bez animácie. */
  obmedzeny: boolean
}

/**
 * @param nastav animácie pri pripojení; môže vrátiť upratanie (zavolá sa pred `scope.revert()`)
 * @param zavislosti ako pri `useEffect` – pri zmene sa scope vráti a `nastav` sa spustí znova
 */
export function useAnime<T extends HTMLElement | SVGElement = HTMLElement>(
  nastav: (kontext: KontextAnime<T>) => void | (() => void),
  zavislosti: DependencyList = [],
): VysledokUseAnime<T> {
  const ref = useRef<T | null>(null)
  const scopeRef = useRef<Scope | null>(null)
  const obmedzeny = useObmedzenyPohyb()

  useLayoutEffect(
    () => {
      const koren = ref.current
      // počas hydratácie je `obmedzeny` ešte false (serverová hodnota) – preto aj živá kontrola
      if (!koren || obmedzeny || jeObmedzenyPohyb()) return
      const scope = createScope({ root: ref })
      scope.add(() => nastav({ koren, scope }))
      scopeRef.current = scope
      return () => {
        scope.revert()
        if (scopeRef.current === scope) scopeRef.current = null
      }
    },
    // `nastav` je nová funkcia pri každom vykreslení; o opakovaní rozhodujú závislosti volajúceho
    // (kontroluje ich eslint cez react-hooks.additionalEffectHooks)
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [obmedzeny, ...zavislosti],
  )

  const spusti = useCallback((animacia: (kontext: KontextAnime<T>) => void) => {
    const scope = scopeRef.current
    const koren = ref.current
    if (!scope || !koren || jeObmedzenyPohyb()) return
    // dokončené animácie z udalostí (hover …) netreba držať – zoznam by rástol
    scope.revertibles = scope.revertibles.filter((r) => !('completed' in r && r.completed === true))
    scope.execute(() => animacia({ koren, scope }))
  }, [])

  return { ref, spusti, obmedzeny }
}
