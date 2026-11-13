'use client'

/**
 * Rozcestník = výber konfigurátora (Main:67–209, rozbor §3.1, Koncept 2 §7.1): hlavička s nadpisom „Vyberte
 * konfigurátor“, hľadaním a 3D maketou, štyri skupiny dlaždíc a na konci dlaždice-akcie Zhrnutie a Ponuka pre
 * klienta. Žiadne peniaze – sumy a kontrola „čo treba doriešiť“ sú v konfigurátore, v Zhrnutí a na obrazovke Ponuka.
 *
 * Všetky hodnoty prídu hotové v `pohlad` (lib/pohlady/rozcestnik – z enginu); tu je iba stav UI (dopyt hľadania),
 * animácie (§6.1), klávesnica (§5.9) a otvorenie modulu so zdieľaným prechodom.
 *
 * Nástup: bloky hlavičky sa vysunú, skupiny sa vysúvajú pri scrolle (dlaždice od stredu, ikony dopadnú pružinou)
 * a potom sa ikony vznášajú; raz za 5,2 s jedna viditeľná ikona žmurkne. Spustí sa pri prvom zobrazení rozcestníka
 * (aj keď sa najprv otvorila URL modulu). Pri `prefers-reduced-motion` sa nespustí nič a obsah je hneď viditeľný;
 * bez JavaScriptu tiež.
 */
import { animate, createTimeline, onScroll, spring, stagger, utils, type JSAnimation } from 'animejs'
import { usePathname } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { usePaleta } from '@/components/shell/PaletaProvider'
import { useAnime } from '@/lib/anim/useAnime'
import { useSharedTransition } from '@/lib/anim/useSharedTransition'
import { CAKANIE_NA_CISLICU, dalsiaDlazdica, dokonciCislice, jeSipka, spracujCislicu } from '@/lib/klavesnica/dlazdice'
import { jeTrasaPrekrytia, ZHRNUTIE, type Skupina } from '@/lib/moduly'
import { prejdeHladanim, zobrazitAkciu, type PohladDlazdice, type PohladRozcestnika } from '@/lib/pohlady/rozcestnik'
import { GroupSection } from './GroupSection'
import { Hero } from './Hero'
import type { OvladacMakety } from './MaketaScene'
import { ModuleTile } from './ModuleTile'
import { PonukaTile } from './PonukaTile'
import { SummaryTile } from './SummaryTile'
import { UkladanieRozcestnika } from './UkladanieRozcestnika'
import { ATRIBUT_NABEHU } from './SkriptNabehu'

export type RozcestnikProps = {
  pohlad: PohladRozcestnika
  /** zapnutie vypnutého modulu (R31) – operácia z obchodu; chýba = iba na čítanie (tlačidlo neaktívne) */
  onZapnut?: ((kod: string) => void) | undefined
}

/** Prvý riadok dlaždíc je nad ohybom aj pri 1 440 × 900 – tie sa nenačítavajú lenivo. */
const BEZ_LENIVOSTI = 0

export function Rozcestnik({ pohlad, onZapnut }: RozcestnikProps) {
  const cesta = usePathname()
  const navrchu = !jeTrasaPrekrytia(cesta)
  const [dopyt, setDopyt] = useState('')
  // nástup sa spustí pri prvom zobrazení rozcestníka navrchu
  const [nabeh, setNabeh] = useState(navrchu)
  if (navrchu && !nabeh) setNabeh(true)

  const prechod = useSharedTransition()
  const { otvorena: paletaOtvorena } = usePaleta()
  const maketa = useRef<OvladacMakety | null>(null)
  const vznasanie = useRef<JSAnimation[]>([])

  const zvyrazni = useCallback((s: Skupina | null) => {
    if (s) maketa.current?.zvyrazni(s)
    else maketa.current?.zrus()
  }, [])

  const otvorModul = useCallback(
    (d: Pick<PohladDlazdice, 'cislo' | 'href' | 'ikona'>, zdroj: HTMLElement | null) => {
      maketa.current?.zrus()
      prechod.otvor({ cislo: d.cislo, href: d.href, ikona: d.ikona, zdroj })
    },
    [prechod],
  )

  const dlazdicaPodlaCisla = useCallback((cislo: number) => document.querySelector<HTMLElement>(`[data-rz="hub"] [data-tile="${cislo}"]`), [])

  // ------------------------------------------------------------------ nástup (§6.1)

  const { ref } = useAnime<HTMLElement>(
    ({ koren, scope }) => {
      if (!nabeh) return
      const casovace: number[] = []
      const odkryte = new WeakSet<Element>()

      const hero = [...koren.querySelectorAll<HTMLElement>('[data-hero]')]
      const sekcie = [...koren.querySelectorAll<HTMLElement>('[data-group]')]

      createTimeline({
        defaults: { ease: 'outCubic' },
        onComplete: () => {
          for (const el of hero) {
            el.style.opacity = ''
            el.style.transform = ''
          }
        },
      }).add(hero, { opacity: [0, 1], y: [18, 0], delay: stagger(70), duration: 420 }, 0)

      const spustiVznasanie = (sekcia: HTMLElement) => {
        const vsetky = [...koren.querySelectorAll<HTMLElement>('[data-float]')]
        for (const el of sekcia.querySelectorAll<HTMLElement>('[data-float]')) {
          const i = vsetky.indexOf(el)
          const a = animate(el, { y: [-3, 4], duration: 2600 + (i % 5) * 260, delay: (i * 137) % 900, ease: 'inOutSine', alternate: true, loop: true })
          vznasanie.current.push(a)
        }
      }

      const odkry = (sekcia: HTMLElement) => {
        if (odkryte.has(sekcia)) return
        odkryte.add(sekcia)
        scope.execute(() => {
          const hlavicka = sekcia.querySelector<HTMLElement>('[data-ghead]')
          // celá bunka (dlaždica aj skratky „Nastaviť“ / „Zapnúť“ nad ňou)
          const bunky = [...sekcia.querySelectorAll<HTMLElement>('[data-bunka]')]
          const ikony = [...sekcia.querySelectorAll<HTMLElement>('[data-icon]')]
          utils.set(sekcia, { opacity: 1 })
          if (hlavicka) {
            animate(hlavicka, {
              opacity: [0, 1],
              x: [-24, 0],
              duration: 380,
              ease: 'outCubic',
              onComplete: () => {
                hlavicka.style.opacity = ''
                hlavicka.style.transform = ''
              },
            })
          }
          animate(bunky, {
            opacity: [0, 1],
            y: [34, 0],
            scale: [0.94, 1],
            delay: stagger(55, { from: 'center', start: 80 }),
            duration: 460,
            ease: 'outCubic',
            onComplete: () =>
              bunky.forEach((el) => {
                el.style.opacity = ''
                el.style.transform = ''
              }),
          })
          animate(ikony, {
            y: [-54, 0],
            opacity: [0, 1],
            delay: stagger(55, { from: 'center', start: 240 }),
            ease: spring({ bounce: 0.58, duration: 620 }),
            onComplete: () => scope.execute(() => spustiVznasanie(sekcia)),
          })
        })
      }

      // skupiny sa vysúvajú postupne pri scrolle; tie vo výreze hneď; poistka po 1,2 s (Main:1264–1272)
      for (const sekcia of sekcie) {
        utils.set(sekcia, { opacity: 0 })
        onScroll({ target: sekcia, enter: 'bottom-=40 top', onEnter: () => odkry(sekcia) })
        if (sekcia.getBoundingClientRect().top < window.innerHeight - 40) odkry(sekcia)
      }
      casovace.push(
        window.setTimeout(() => {
          for (const sekcia of sekcie) if (sekcia.getBoundingClientRect().top < window.innerHeight) odkry(sekcia)
        }, 1200),
      )

      // skrytý stav prevzal skript – predbežné skrytie z SkriptNabehu už netreba
      document.documentElement.removeAttribute(ATRIBUT_NABEHU)

      // občas jedna viditeľná dlaždica „zažmurká“ (Main:1277–1283)
      casovace.push(
        window.setInterval(() => {
          if (document.hidden || jeTrasaPrekrytia(window.location.pathname)) return
          const ikony = [...koren.querySelectorAll<HTMLElement>('[data-tile] [data-icon]')].filter((el) => {
            const r = el.getBoundingClientRect()
            return r.bottom > 0 && r.top < window.innerHeight
          })
          const el = ikony[Math.floor(Math.random() * ikony.length)]
          if (el && !el.matches(':hover')) scope.execute(() => animate(el, { scaleY: [1, 0.86, 1], scaleX: [1, 1.05, 1], duration: 280, ease: 'inOutSine' }))
        }, 5200),
      )

      return () => {
        for (const t of casovace) window.clearTimeout(t)
        vznasanie.current = []
      }
    },
    [nabeh],
  )

  // vznášanie stojí, kým je rozcestník pod prekrytím (šetrí výkon)
  useEffect(() => {
    for (const a of vznasanie.current) {
      if (navrchu) a.play()
      else a.pause()
    }
  }, [navrchu])

  // ------------------------------------------------------------------ klávesnica (§5.9)

  const cislice = useRef<{ zasobnik: string; casovac: number }>({ zasobnik: '', casovac: 0 })
  const otvorCislo = useCallback(
    (cislo: number | null) => {
      if (cislo === null) return
      const d = pohlad.dlazdice.find((x) => x.cislo === cislo)
      if (d) otvorModul(d, dlazdicaPodlaCisla(cislo))
    },
    [dlazdicaPodlaCisla, otvorModul, pohlad.dlazdice],
  )

  useEffect(() => {
    if (!navrchu || paletaOtvorena) return
    const stav = cislice.current
    const naKlaves = (e: globalThis.KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.isComposing || !/^[0-9]$/.test(e.key)) return
      const t = e.target as HTMLElement | null
      if (t && (t.closest('input, textarea, select, [contenteditable="true"]') || t.isContentEditable)) return
      window.clearTimeout(stav.casovac)
      const v = spracujCislicu(stav.zasobnik, e.key)
      stav.zasobnik = v.zasobnik
      if (v.cakaj) {
        stav.casovac = window.setTimeout(() => {
          const z = stav.zasobnik
          stav.zasobnik = ''
          otvorCislo(dokonciCislice(z))
        }, CAKANIE_NA_CISLICU)
      } else otvorCislo(v.otvor)
    }
    document.addEventListener('keydown', naKlaves)
    return () => {
      document.removeEventListener('keydown', naKlaves)
      window.clearTimeout(stav.casovac)
      stav.zasobnik = ''
    }
  }, [navrchu, paletaOtvorena, otvorCislo])

  const sipky = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!jeSipka(e.key)) return
    const aktualna = (e.target as HTMLElement).closest<HTMLElement>('[data-tile]')
    if (!aktualna) return
    const vsetky = [...e.currentTarget.querySelectorAll<HTMLElement>('[data-tile]')]
    const i = dalsiaDlazdica(
      e.key,
      vsetky.indexOf(aktualna),
      vsetky.map((el) => el.getBoundingClientRect()),
    )
    const dalsia = i === null ? undefined : vsetky[i]
    if (dalsia) {
      e.preventDefault()
      dalsia.focus()
    }
  }

  // ------------------------------------------------------------------ dáta pre vykreslenie

  const skupiny = useMemo(() => {
    const podlaCisla = new Map(pohlad.dlazdice.map((d) => [d.cislo, d]))
    const akcie = { zhrnutie: zobrazitAkciu('zhrnutie', dopyt), ponuka: zobrazitAkciu('ponuka', dopyt) }
    return pohlad.skupiny
      .map((s) => {
        // dlaždice-akcie sú na konci poslednej skupiny (Réžia a súhrn, Main:182)
        const naKonci = s.kluc === ZHRNUTIE.skupina
        return {
          skupina: s,
          dlazdice: s.moduly.map((c) => podlaCisla.get(c)).filter((d): d is PohladDlazdice => !!d && prejdeHladanim(d, dopyt)),
          zhrnutie: naKonci && akcie.zhrnutie,
          ponuka: naKonci && akcie.ponuka,
        }
      })
      .filter((s) => s.dlazdice.length > 0 || s.zhrnutie || s.ponuka)
  }, [pohlad.dlazdice, pohlad.skupiny, dopyt])

  // odkazy skupín v hlavičke: iba skupiny, ktoré majú na rozcestníku dlaždicu (bez ohľadu na hľadanie)
  const skupinyVHlavicke = useMemo(() => pohlad.skupiny.filter((s) => s.moduly.length > 0 || s.kluc === ZHRNUTIE.skupina), [pohlad.skupiny])

  return (
    <main ref={ref} data-rz="hub">
      <Hero
        zakazka={pohlad.zakazka}
        skupiny={skupinyVHlavicke}
        dopyt={dopyt}
        onDopyt={setDopyt}
        navrchu={navrchu}
        ovladacMakety={maketa}
        onZvyrazniSkupinu={zvyrazni}
      />
      {/* pod prekrytím nie – konfigurátor má vlastný stav ukladania (jeden status na obrazovke) */}
      {navrchu && <UkladanieRozcestnika />}
      <div data-rz="groups" onKeyDown={sipky} className="pb-16">
        {skupiny.map(({ skupina, dlazdice, zhrnutie, ponuka }, iSkupiny) => (
          <GroupSection key={skupina.kluc} skupina={skupina}>
            {dlazdice.map((d) => (
              <ModuleTile
                key={d.cislo}
                dlazdica={d}
                onOtvor={otvorModul}
                onZvyrazni={zvyrazni}
                onZapnut={onZapnut}
                lenivo={iSkupiny > BEZ_LENIVOSTI}
              />
            ))}
            {zhrnutie && (
              <SummaryTile
                href={pohlad.zhrnutie.href}
                ikona={pohlad.zhrnutie.ikona}
                onZvyrazni={zvyrazni}
                onOtvor={(zdroj) => otvorModul({ cislo: ZHRNUTIE.cislo, href: pohlad.zhrnutie.href, ikona: pohlad.zhrnutie.ikona }, zdroj)}
              />
            )}
            {ponuka && <PonukaTile href={pohlad.ponuka.href} stav={pohlad.ponuka.stav} prazdna={pohlad.ponuka.prazdna} onZrusZvyraznenie={() => zvyrazni(null)} />}
          </GroupSection>
        ))}
        {skupiny.length === 0 && (
          <p role="status" className="mx-auto mt-10 max-w-[1400px] px-4 text-ink-2 md:px-6 xl:px-10">
            Hľadaniu nezodpovedá žiadny konfigurátor.
          </p>
        )}
      </div>
    </main>
  )
}
