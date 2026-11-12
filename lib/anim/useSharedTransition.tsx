'use client'

/**
 * Zdieľaný prechod dlaždica ↔ konfigurátor (Main:1121–1178, rozbor §6.2).
 *
 * `PrechodProvider` je v app/(rozpocet)/(hub)/layout.tsx a obaľuje rozcestník aj stránku v prekrytí.
 *
 * Otvorenie: dlaždica zavolá `otvor({ cislo, href, ikona, zdroj })` – pred navigáciou sa zmeria dlaždica
 * a jej ikona. Keď sa po navigácii pripojí prekrytie (`Prekrytie` → `usePrekrytiePrechodu`), jeho
 * `clip-path: inset(... round 24px)` sa z obdĺžnika dlaždice roztiahne na celé prekrytie (430 ms `inOutCubic`),
 * ikona doletí z dlaždice do hlavičky a obsah `[data-rise]` nabehne so staggerom. Bez zdroja (paleta, odkaz,
 * Dopredu v prehliadači) alebo keď dlaždica nie je viditeľná, sa prekrytie iba prelína (200 ms). Pri prvom
 * načítaní stránky (priama URL) sa nič neanimuje – obsah je už vykreslený zo servera.
 *
 * Zatvorenie: tlačidlo „Rozcestník“ a Esc volajú `zatvor()` – prekrytie sa hneď zbalí do dlaždice (400 ms)
 * a zároveň sa naviguje späť (ak sa modul otvoril z rozcestníka, `router.back()`, inak `/`). Ak prekrytie
 * zmizne samo (Späť v prehliadači, logo, „Rozcestník“ v navigácii), jeho posledný stav sa naklonuje
 * a zbalí sa klon. Po zatvorení dostane focus dlaždica. Pri `prefers-reduced-motion` sa nič neanimuje.
 *
 * Animácie tu nejdú cez `useAnime`: animujú prvky iných komponentov (prekrytie, jeho klon po odpojení)
 * a musia dobehnúť aj po odpojení prekrytia. Obmedzený pohyb kontroluje provider sám (`jeObmedzenyPohyb`)
 * a pri odpojení providera bežiace animácie zruší a klony odstráni.
 */
import { animate, stagger, type JSAnimation } from 'animejs'
import { usePathname, useRouter } from 'next/navigation'
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  type ReactNode,
  type RefCallback,
} from 'react'
import { jeTrasaPrekrytia, TRASY } from '@/lib/moduly'
import { PRECHOD, clipPath, insetOtvorenia, insetZatvorenia, jeViditelna, type Inset, type Obdlznik } from './prechod'
import { jeObmedzenyPohyb } from './pohyb'

export type OtvorenieModulu = {
  /** číslo modulu 1–18, Zhrnutie 19 */
  cislo: number
  href: string
  /** ikona modulu (letiaca ikona) */
  ikona: string
  /** dlaždica, z ktorej sa otvára (null = iba prelínanie) */
  zdroj?: HTMLElement | null
}

export type HodnotaPrechodu = {
  /** Otvorí modul v prekrytí; z viditeľnej dlaždice so zdieľaným prechodom. */
  otvor: (moznosti: OtvorenieModulu) => void
  /**
   * Prepne modul priamo v prekrytí, bez návratu na rozcestník (`swapModul` zo Zhrnutia, Main:1459–1462):
   * nové prekrytie sa iba prelína z 0,2 (220 ms), odroluje navrch a focus dostane „Rozcestník“.
   */
  prepni: (moznosti: { cislo: number; href: string }) => void
  /** Zatvorí prekrytie a vráti sa na rozcestník (tlačidlo „Rozcestník“, Esc). */
  zatvor: () => void
}

type Prekrytie = { el: HTMLDivElement; posun: HTMLElement | null; cislo: number }

type Zdroj = { cislo: number; dlazdica: Obdlznik; ikona: Obdlznik | null; ikonaEl: HTMLElement | null; src: string; cas: number }

type Zatvaranie = { cislo: number; ciel: HTMLElement; hotovo: boolean; animacie: JSAnimation[] }

type InternaHodnota = HodnotaPrechodu & {
  registruj: (p: Prekrytie) => () => void
}

const KontextPrechodu = createContext<InternaHodnota | null>(null)

/** Zdroj starší než toto sa ignoruje (napr. navigácia zlyhala a prekrytie sa otvorilo inak). */
const PLATNOST_ZDROJA = 4000

const rect = (el: Element): Obdlznik => {
  const r = el.getBoundingClientRect()
  return { left: r.left, top: r.top, right: r.right, bottom: r.bottom }
}

const dlazdicaModulu = (cislo: number) => document.querySelector<HTMLElement>(`[data-rz="hub"] [data-tile="${cislo}"]`)

function oknoPodListou() {
  const lista = document.querySelector('header')
  return { sirka: window.innerWidth, vyska: window.innerHeight, hore: lista ? lista.getBoundingClientRect().bottom : 0 }
}

function vycisti(el: HTMLElement, ...vlastnosti: ('opacity' | 'transform' | 'clipPath' | 'visibility')[]) {
  for (const v of vlastnosti) el.style[v] = ''
}

export function PrechodProvider({ children }: { children: ReactNode }) {
  const router = useRouter()
  const cesta = usePathname()
  const letiaca = useRef<HTMLImageElement>(null)
  const zdroj = useRef<Zdroj | null>(null)
  /** prepnutie modulu zo Zhrnutia (číslo cieľa a čas) – nové prekrytie sa iba prelína */
  const prepnutie = useRef<{ cislo: number; cas: number } | null>(null)
  const aktivne = useRef<Prekrytie | null>(null)
  const zatvaranie = useRef<Zatvaranie | null>(null)
  const pushZHubu = useRef<string | null>(null)
  const fokusPoZatvoreni = useRef<number | null>(null)
  const pripojeny = useRef(false)
  const bezace = useRef(new Set<JSAnimation>())
  /** prekrytia, ktorých zatváranie už dobehlo (pri odpojení sa neklonujú) */
  const zatvorene = useRef(new WeakSet<HTMLElement>())

  const sleduj = useCallback((a: JSAnimation) => {
    bezace.current.add(a)
    return a
  }, [])

  const fokusNaDlazdicu = useCallback((cislo: number) => {
    const d = dlazdicaModulu(cislo)
    if (!d || d.closest('[inert]')) {
      fokusPoZatvoreni.current = cislo
      return
    }
    fokusPoZatvoreni.current = null
    d.focus({ preventScroll: jeViditelna(rect(d), oknoPodListou()) })
  }, [])

  /** Letiaca ikona z `od` do `na` (Main:1145–1151, 1170–1176). */
  const letIkony = useCallback(
    (src: string, od: Obdlznik, na: Obdlznik, trvanie: number, skryt: HTMLElement[], hotovo?: () => void) => {
      const fly = letiaca.current
      if (!fly) return
      fly.src = src
      for (const el of skryt) el.style.opacity = '0'
      Object.assign(fly.style, {
        left: `${od.left}px`,
        top: `${od.top}px`,
        width: `${od.right - od.left}px`,
        height: `${od.bottom - od.top}px`,
        opacity: '1',
      })
      sleduj(
        animate(fly, {
          left: na.left,
          top: na.top,
          width: na.right - na.left,
          height: na.bottom - na.top,
          duration: trvanie,
          ease: PRECHOD.ease,
          onComplete: () => {
            fly.style.opacity = '0'
            for (const el of skryt) el.style.opacity = ''
            hotovo?.()
          },
        }),
      )
    },
    [sleduj],
  )

  // ------------------------------------------------------------------ otvorenie

  const priOtvoreni = useCallback(
    (p: Prekrytie) => {
      const { el, posun, cislo } = p
      if (posun) posun.scrollTop = 0
      const z = zdroj.current
      zdroj.current = null
      const prepnute = prepnutie.current
      prepnutie.current = null
      // prvé načítanie stránky (priama URL): obsah je zo servera, nič sa neanimuje ani nepresúva focus
      if (!pripojeny.current) return
      el.querySelector<HTMLElement>('[data-rz="back"]')?.focus({ preventScroll: true })
      if (jeObmedzenyPohyb()) return

      if (prepnute && prepnute.cislo === cislo && performance.now() - prepnute.cas < PLATNOST_ZDROJA) {
        const { od, trvanie } = PRECHOD.prepnutie
        sleduj(animate(el, { opacity: [od, 1], duration: trvanie, ease: 'outCubic', onComplete: () => vycisti(el, 'opacity') }))
        return
      }

      const platny = z && z.cislo === cislo && performance.now() - z.cas < PLATNOST_ZDROJA
      if (!platny) {
        sleduj(animate(el, { opacity: [0, 1], duration: PRECHOD.prelinanie, ease: 'outCubic', onComplete: () => vycisti(el, 'opacity') }))
        return
      }
      const ins: Inset = insetOtvorenia(rect(el), z.dlazdica)
      const zapis = () => {
        el.style.clipPath = clipPath(ins)
      }
      zapis()
      sleduj(
        animate(ins, {
          t: 0,
          r: 0,
          b: 0,
          l: 0,
          rad: 0,
          duration: PRECHOD.otvorenie,
          ease: PRECHOD.ease,
          onUpdate: zapis,
          onComplete: () => vycisti(el, 'clipPath'),
        }),
      )
      const ciel = el.querySelector<HTMLElement>('[data-rz="hdr-icon"]')
      if (ciel && z.ikona) letIkony(z.src, z.ikona, rect(ciel), PRECHOD.otvorenie, [ciel, ...(z.ikonaEl ? [z.ikonaEl] : [])])
      const nabeh = [...el.querySelectorAll<HTMLElement>('[data-rise]')]
      if (nabeh.length) {
        const n = PRECHOD.nabeh
        sleduj(
          animate(nabeh, {
            opacity: [0, 1],
            y: [n.posun, 0],
            delay: stagger(n.stagger, { start: n.zaciatok }),
            duration: n.trvanie,
            ease: 'outCubic',
            onComplete: () => nabeh.forEach((x) => vycisti(x, 'opacity', 'transform')),
          }),
        )
      }
    },
    [letIkony, sleduj],
  )

  // ------------------------------------------------------------------ zatvorenie

  /** Zbalí prvok prekrytia (živý alebo klon) do dlaždice; ak dlaždica nie je viditeľná, prekrytie zmizne prelínaním. */
  const zbal = useCallback(
    (z: Zatvaranie, koniec: () => void) => {
      const dlazdica = dlazdicaModulu(z.cislo)
      const r = dlazdica ? rect(dlazdica) : null
      if (!dlazdica || !r || !jeViditelna(r, oknoPodListou())) {
        // cez pomocný objekt: cieľ sa môže počas animácie vymeniť za klon
        const o = { v: 1 }
        z.animacie.push(
          sleduj(
            animate(o, {
              v: 0,
              duration: PRECHOD.prelinanie,
              ease: 'outCubic',
              onUpdate: () => {
                z.ciel.style.opacity = String(o.v)
              },
              onComplete: koniec,
            }),
          ),
        )
        return
      }
      const o = rect(z.ciel)
      const ins: Inset = { t: 0, r: 0, b: 0, l: 0, rad: 0 }
      const ciel = insetZatvorenia(o, r)
      z.animacie.push(
        sleduj(
          animate(ins, {
            ...ciel,
            duration: PRECHOD.zatvorenie,
            ease: PRECHOD.ease,
            onUpdate: () => {
              z.ciel.style.clipPath = clipPath(ins)
            },
            onComplete: koniec,
          }),
        ),
      )
      const hi = z.ciel.querySelector<HTMLElement>('[data-rz="hdr-icon"]')
      const ikona = dlazdica.querySelector<HTMLElement>('[data-icon]')
      if (hi && ikona && hi instanceof HTMLImageElement) letIkony(hi.currentSrc || hi.src, rect(hi), rect(ikona), PRECHOD.zatvorenie, [hi, ikona])
    },
    [letIkony, sleduj],
  )

  const dokonciZatvorenie = useCallback(
    (z: Zatvaranie) => {
      z.hotovo = true
      if (z.ciel.dataset.rzKlon !== undefined) z.ciel.remove()
      else {
        // živé prekrytie ešte čaká na dokončenie navigácie: skryť a pri odpojení už neklonovať
        zatvorene.current.add(z.ciel)
        z.ciel.style.visibility = 'hidden'
      }
      if (zatvaranie.current === z) zatvaranie.current = null
      fokusNaDlazdicu(z.cislo)
    },
    [fokusNaDlazdicu],
  )

  const zatvor = useCallback(() => {
    const p = aktivne.current
    if (zatvaranie.current && !zatvaranie.current.hotovo) return
    const naspat = pushZHubu.current !== null && pushZHubu.current === window.location.pathname
    pushZHubu.current = null
    if (p && !jeObmedzenyPohyb()) {
      const z: Zatvaranie = { cislo: p.cislo, ciel: p.el, hotovo: false, animacie: [] }
      zatvaranie.current = z
      zbal(z, () => dokonciZatvorenie(z))
    } else if (p) {
      fokusPoZatvoreni.current = p.cislo
    }
    if (naspat) router.back()
    else router.push(TRASY.rozcestnik, { scroll: false })
  }, [dokonciZatvorenie, router, zbal])

  /** Prekrytie zmizlo z DOM (navigácia): jeho posledný stav ostane ako klon, kým sa nezbalí do dlaždice. */
  const priOdpojeni = useCallback(
    (p: Prekrytie) => {
      const z = zatvaranie.current
      if (zatvorene.current.has(p.el) || !p.el.isConnected) return
      const klon = p.el.cloneNode(true) as HTMLDivElement
      klon.dataset.rzKlon = ''
      klon.dataset.rz = 'ovl-klon' // nie je to prekrytie, iba jeho obraz počas zbalenia
      klon.removeAttribute('role') // druhý landmark `main` vedľa rozcestníka nesmie vzniknúť ani na chvíľu
      klon.removeAttribute('aria-labelledby')
      klon.querySelectorAll('[id]').forEach((x) => x.removeAttribute('id'))
      klon.setAttribute('aria-hidden', 'true')
      klon.setAttribute('inert', '')
      klon.style.pointerEvents = 'none'
      const scroll = p.posun?.scrollTop ?? 0
      document.body.appendChild(klon)
      const posunKlonu = klon.querySelector<HTMLElement>('[data-rz="ovl-scroll"]')
      if (posunKlonu) posunKlonu.scrollTop = scroll

      if (z && !z.hotovo && z.ciel === p.el) {
        // zatváranie už beží (tlačidlo, Esc) – animácie pokračujú na klone
        z.ciel = klon
        return
      }
      // Späť v prehliadači, logo, navigácia: rozhodne sa po vykreslení novej trasy
      requestAnimationFrame(() => {
        if (p.el.isConnected || jeTrasaPrekrytia(window.location.pathname) || window.location.pathname !== TRASY.rozcestnik) {
          klon.remove() // StrictMode, prepnutie modulu, iná obrazovka
          return
        }
        if (jeObmedzenyPohyb()) {
          klon.remove()
          fokusNaDlazdicu(p.cislo)
          return
        }
        const zn: Zatvaranie = { cislo: p.cislo, ciel: klon, hotovo: false, animacie: [] }
        zatvaranie.current = zn
        zbal(zn, () => dokonciZatvorenie(zn))
      })
    },
    [dokonciZatvorenie, fokusNaDlazdicu, zbal],
  )

  const registruj = useCallback(
    (p: Prekrytie) => {
      aktivne.current = p
      priOtvoreni(p)
      return () => {
        if (aktivne.current === p) aktivne.current = null
        priOdpojeni(p)
      }
    },
    [priOdpojeni, priOtvoreni],
  )

  const otvor = useCallback(
    ({ cislo, href, ikona, zdroj: el }: OtvorenieModulu) => {
      zdroj.current = null
      const naRozcestniku = !jeTrasaPrekrytia(window.location.pathname)
      if (el && naRozcestniku && !jeObmedzenyPohyb()) {
        const r = rect(el)
        if (jeViditelna(r, oknoPodListou())) {
          const ikonaEl = el.querySelector<HTMLElement>('[data-icon]')
          zdroj.current = { cislo, dlazdica: r, ikona: ikonaEl ? rect(ikonaEl) : null, ikonaEl, src: ikona, cas: performance.now() }
        }
      }
      pushZHubu.current = naRozcestniku ? href : null
      router.push(href, { scroll: false })
    },
    [router],
  )

  const prepni = useCallback(
    ({ cislo, href }: { cislo: number; href: string }) => {
      zdroj.current = null
      prepnutie.current = { cislo, cas: performance.now() }
      // „Rozcestník“ potom vedie na rozcestník (nie Späť do Zhrnutia), ako `closeModul` v prototype
      pushZHubu.current = null
      router.push(href, { scroll: false })
    },
    [router],
  )

  // po návrate na rozcestník: focus na dlaždicu, ak zatváranie skončilo skôr než navigácia
  useEffect(() => {
    if (jeTrasaPrekrytia(cesta)) return
    pushZHubu.current = null
    const cislo = fokusPoZatvoreni.current
    if (cislo !== null && !(zatvaranie.current && !zatvaranie.current.hotovo)) fokusNaDlazdicu(cislo)
  }, [cesta, fokusNaDlazdicu])

  useEffect(() => {
    pripojeny.current = true
    const animacie = bezace.current
    return () => {
      pripojeny.current = false
      for (const a of animacie) a.cancel()
      animacie.clear()
      document.querySelectorAll('[data-rz-klon]').forEach((k) => k.remove())
    }
  }, [])

  // dokončené animácie netreba držať
  useEffect(() => {
    const t = window.setInterval(() => {
      for (const a of bezace.current) if (a.completed || a.cancelled) bezace.current.delete(a)
    }, 5000)
    return () => window.clearInterval(t)
  }, [])

  const hodnota = useMemo<InternaHodnota>(() => ({ otvor, prepni, zatvor, registruj }), [otvor, prepni, zatvor, registruj])

  return (
    <KontextPrechodu value={hodnota}>
      {children}
      {/* letiaca ikona pri prechode dlaždica ↔ hlavička (Main:836–837) */}
      {/* eslint-disable-next-line @next/next/no-img-element -- src sa mení za behu, optimalizácia netreba */}
      <img
        ref={letiaca}
        data-rz="fly"
        src={undefined}
        alt=""
        aria-hidden="true"
        className="pointer-events-none fixed left-0 top-0 z-[60] size-0 object-contain opacity-0"
      />
    </KontextPrechodu>
  )
}

const BEZ_PREKRYTIA: HodnotaPrechodu = {
  otvor: () => {},
  prepni: () => {},
  zatvor: () => {},
}

/** Otvorenie a zatvorenie modulu so zdieľaným prechodom (dlaždica, číslice, Zostáva doriešiť, tlačidlo „Rozcestník“). */
export function useSharedTransition(): HodnotaPrechodu {
  const h = use(KontextPrechodu)
  return h ?? BEZ_PREKRYTIA
}

/**
 * Pre `Prekrytie`: prihlási prvok prekrytia do prechodu, kým je pripojený. Vráti ref pre prvok prekrytia
 * a pre jeho posúvanú časť. Mimo `PrechodProvider` nerobí nič.
 */
export function usePrekrytiePrechodu(cislo: number | undefined): {
  prekrytie: RefCallback<HTMLDivElement>
  posun: RefCallback<HTMLDivElement>
} {
  const h = use(KontextPrechodu)
  const el = useRef<HTMLDivElement | null>(null)
  const posun = useRef<HTMLDivElement | null>(null)

  useLayoutEffect(() => {
    if (!h || cislo === undefined || !el.current) return
    return h.registruj({ el: el.current, posun: posun.current, cislo })
    // registruje sa raz pri pripojení prekrytia (h je stabilné)
  }, [h, cislo])

  return useMemo(
    () => ({
      prekrytie: (x: HTMLDivElement | null) => {
        el.current = x
      },
      posun: (x: HTMLDivElement | null) => {
        posun.current = x
      },
    }),
    [],
  )
}
