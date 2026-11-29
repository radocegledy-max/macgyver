'use client'

import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import type { PolozkaPalety } from '@/lib/paleta'

/**
 * Doplnkové položky palety (`usePolozkyPalety`) mimo hodnoty kontextu: registrujú sa v efektoch hneď po hydratácii
 * (účet, Agent, položky zákazky v ráme). Keby boli v hodnote kontextu, nová hodnota by prešla celou stránkou pod
 * providerom – React by obsah stránky, ktorý server ešte len dostreamoval (hranica `loading.tsx` ešte neodhalená),
 * nehydratoval, ale vykreslil nanovo na klientovi a serverová kópia by v skrytom `<div hidden id="S:0">` ostala
 * v DOM, kým ju React neodstráni (kolo k21 T – dva filtre „Druh zmeny“ v Histórii zmien po obnovení stránky).
 * Paleta si položky číta sama cez `useSyncExternalStore`.
 */
export type RegisterPalety = {
  registruj: (kluc: symbol, polozky: readonly PolozkaPalety[] | null) => void
  /** všetky doplnkové položky v poradí registrácie (rovnaké pole, kým sa nič nezmení) */
  polozky: () => readonly PolozkaPalety[]
  prihlas: (zmena: () => void) => () => void
}

const ZIADNE: readonly PolozkaPalety[] = []

export function vytvorRegisterPalety(): RegisterPalety {
  let registrovane: ReadonlyMap<symbol, readonly PolozkaPalety[]> = new Map()
  let polozky = ZIADNE
  const odberatelia = new Set<() => void>()
  return {
    registruj(kluc, nove) {
      const dalsie = new Map(registrovane)
      if (nove) dalsie.set(kluc, nove)
      else if (!dalsie.delete(kluc)) return
      registrovane = dalsie
      polozky = [...dalsie.values()].flat()
      for (const zmena of odberatelia) zmena()
    },
    polozky: () => polozky,
    prihlas(zmena) {
      odberatelia.add(zmena)
      return () => {
        odberatelia.delete(zmena)
      }
    },
  }
}

type HodnotaPalety = {
  otvorena: boolean
  /** Zvýši sa pri každom otvorení – okno palety sa podľa neho vytvorí nanovo (prázdny dopyt, focus). */
  otvorenie: number
  otvor: () => void
  zavri: () => void
  /** doplnkové položky obrazoviek – register sa nemení, mení sa iba jeho obsah (nie hodnota kontextu) */
  register: RegisterPalety
}

const KontextPalety = createContext<HodnotaPalety | null>(null)

/**
 * Stav príkazovej palety (Ctrl K) pre celú skupinu (rozpocet).
 * - Ctrl/Cmd + K paletu otvorí kdekoľvek, aj v poli (Main:1185); opakované stlačenie začne nový dopyt.
 * - Zatvorenie vráti focus na prvok, ktorý ho mal pred otvorením.
 * - Obrazovky môžu pridať vlastné položky cez `usePolozkyPalety` (napr. položky Stavby, akcie).
 */
export function PaletaProvider({ children }: { children: ReactNode }) {
  const [otvorena, setOtvorena] = useState(false)
  const [otvorenie, setOtvorenie] = useState(0)
  const [register] = useState(vytvorRegisterPalety)
  const otvorenaRef = useRef(false)
  const predtymFocus = useRef<HTMLElement | null>(null)

  const otvor = useCallback(() => {
    if (!otvorenaRef.current) {
      const aktivny = document.activeElement
      predtymFocus.current = aktivny instanceof HTMLElement && aktivny !== document.body ? aktivny : null
    }
    otvorenaRef.current = true
    setOtvorena(true)
    setOtvorenie((n) => n + 1)
  }, [])

  const zavri = useCallback(() => {
    if (!otvorenaRef.current) return
    otvorenaRef.current = false
    setOtvorena(false)
    const prvok = predtymFocus.current
    predtymFocus.current = null
    if (prvok?.isConnected) prvok.focus({ preventScroll: true })
  }, [])

  useEffect(() => {
    const naKlaves = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.isComposing && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        otvor()
      }
    }
    document.addEventListener('keydown', naKlaves)
    return () => document.removeEventListener('keydown', naKlaves)
  }, [otvor])

  const hodnota = useMemo<HodnotaPalety>(() => ({ otvorena, otvorenie, otvor, zavri, register }), [otvorena, otvorenie, otvor, zavri, register])
  return <KontextPalety value={hodnota}>{children}</KontextPalety>
}

function useKontext(): HodnotaPalety {
  const hodnota = use(KontextPalety)
  if (!hodnota) throw new Error('Paleta: komponent musí byť vnútri <PaletaProvider> (app/(rozpocet)/layout.tsx).')
  return hodnota
}

/** Otvorenie a zatvorenie palety (napr. tlačidlo Hľadať). */
export function usePaleta(): Pick<HodnotaPalety, 'otvorena' | 'otvor' | 'zavri'> {
  const { otvorena, otvor, zavri } = useKontext()
  return { otvorena, otvor, zavri }
}

/** Pre CommandPalette: stav palety a doplnkové položky (z registra – prekreslí sa iba paleta, nie stránka). */
export function useStavPalety(): Pick<HodnotaPalety, 'otvorena' | 'otvorenie' | 'otvor' | 'zavri'> & { doplnkove: readonly PolozkaPalety[] } {
  const { otvorena, otvorenie, otvor, zavri, register } = useKontext()
  // server ani hydratácia nemajú registrácie (prídu v efektoch) – prázdne pole
  const doplnkove = useSyncExternalStore(register.prihlas, register.polozky, () => ZIADNE)
  return { otvorena, otvorenie, otvor, zavri, doplnkove }
}

/**
 * Pridá položky do palety, kým je komponent pripojený. Pole memoizuj (`useMemo`) – nové pole = nová registrácia.
 *
 * ```tsx
 * const polozky = useMemo(() => modul.polozky.map((p) => ({
 *   id: `polozka-${p.id}`, tag: '1', nazov: p.predmet, druh: 'Položka · Stavba – práca',
 *   skupina: 'stavba', odZnakov: 2, ciel: { akcia: () => skocNaRiadok(p.id) },
 * })), [modul.polozky])
 * usePolozkyPalety(polozky)
 * ```
 */
export function usePolozkyPalety(polozky: readonly PolozkaPalety[]): void {
  const { registruj } = useKontext().register
  useEffect(() => {
    const kluc = Symbol('polozky-palety')
    registruj(kluc, polozky)
    return () => registruj(kluc, null)
  }, [registruj, polozky])
}
