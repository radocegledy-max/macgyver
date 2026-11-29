'use client'

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react'
import {
  ATRIBUT_TEMY,
  DOTAZ_TMAVY_SYSTEM,
  cookieTemy,
  vyriesTemu,
  type Tema,
  type VolbaTemy,
} from '@/lib/tema'
import { ATRIBUT_HYDRATACIE, NEODHALENE_HRANICE } from '@/lib/hydratacia'

export type HodnotaTemy = {
  /** Aktuálna téma na <html> (light | dark). */
  tema: Tema
  /** Voľba používateľa; „system“ = bez cookie, riadi sa prefers-color-scheme. */
  volba: VolbaTemy
  /** Uloží voľbu do cookie a hneď prepne data-theme. */
  nastav: (volba: VolbaTemy) => void
  /** Prepne svetlý ↔ tmavý (pre ThemeToggle v TopBar). Voľba sa uloží. */
  prepni: () => void
}

/**
 * Hodnota kontextu bez aktuálnej témy: pri voľbe „podľa systému“ ju server nepozná a hneď po hydratácii sa opraví –
 * keby bola v hodnote kontextu, nová hodnota by prešla celou aplikáciou a React by obsah stránky, ktorý server ešte len
 * dostreamoval, vykreslil nanovo na klientovi (kolo k21 T). Tému si preto zistí až `useTema()` v komponente.
 */
type HodnotaKontextuTemy = Omit<HodnotaTemy, 'tema'> & { volbaZoServera: VolbaTemy }

const KontextTemy = createContext<HodnotaKontextuTemy | null>(null)

function temaZDom(): Tema {
  return document.documentElement.getAttribute(ATRIBUT_TEMY) === 'dark' ? 'dark' : 'light'
}

function nastavAtribut(tema: Tema) {
  document.documentElement.setAttribute(ATRIBUT_TEMY, tema)
}

function systemJeTmavy(): boolean {
  return window.matchMedia(DOTAZ_TMAVY_SYSTEM).matches
}

/** Sleduje zmeny data-theme na <html> (aj z iného miesta než z tohto providera). */
function odoberajTemu(zmena: () => void) {
  const pozorovatel = new MutationObserver(zmena)
  pozorovatel.observe(document.documentElement, { attributes: true, attributeFilter: [ATRIBUT_TEMY] })
  return () => pozorovatel.disconnect()
}

/**
 * Poskytuje tému celej aplikácii (vkladá ho app/layout.tsx).
 *
 * `volba` je voľba, ktorú server prečítal z cookie. Ak je „system“, server tému nepozná:
 * počas hydratácie je `tema` (z `useTema()`) = „light“ a hneď po nej sa opraví podľa <html> (atribút už predtým
 * nastavil inline skript, takže farby nebliknú; zmení sa iba to, čo komponenty vykresľujú z `tema`).
 */
export function ThemeProvider({ volba: volbaZoServera, children }: { volba: VolbaTemy; children: ReactNode }) {
  const [volba, setVolba] = useState<VolbaTemy>(volbaZoServera)

  // Znak dokončenej hydratácie pre E2E testy (lib/hydratacia.ts) – beží po efektoch celého rámu; obsah stránky, ktorý
  // server dostreamoval, React odhalí až na najbližší snímok – znak až potom (klik do kostry načítania by React zahodil)
  useEffect(() => {
    const html = document.documentElement
    if (!document.querySelector(NEODHALENE_HRANICE)) {
      html.setAttribute(ATRIBUT_HYDRATACIE, '')
      return
    }
    const pozorovatel = new MutationObserver(() => {
      if (document.querySelector(NEODHALENE_HRANICE)) return
      pozorovatel.disconnect()
      html.setAttribute(ATRIBUT_HYDRATACIE, '')
    })
    pozorovatel.observe(document.body, { childList: true, subtree: true })
    return () => pozorovatel.disconnect()
  }, [])

  // Pri voľbe „podľa systému“ sleduj zmenu prefers-color-scheme za behu.
  useEffect(() => {
    if (volba !== 'system') return
    const dotaz = window.matchMedia(DOTAZ_TMAVY_SYSTEM)
    const zmena = () => nastavAtribut(dotaz.matches ? 'dark' : 'light')
    dotaz.addEventListener('change', zmena)
    return () => dotaz.removeEventListener('change', zmena)
  }, [volba])

  const nastav = useCallback((nova: VolbaTemy) => {
    document.cookie = cookieTemy(nova, window.location.protocol === 'https:')
    nastavAtribut(vyriesTemu(nova, systemJeTmavy()))
    setVolba(nova)
  }, [])

  const prepni = useCallback(() => {
    nastav(temaZDom() === 'dark' ? 'light' : 'dark')
  }, [nastav])

  const hodnota = useMemo<HodnotaKontextuTemy>(() => ({ volba, volbaZoServera, nastav, prepni }), [volba, volbaZoServera, nastav, prepni])

  return <KontextTemy value={hodnota}>{children}</KontextTemy>
}

/** Téma a jej prepínanie. Volať iba vnútri ThemeProvider (teda kdekoľvek v aplikácii). */
export function useTema(): HodnotaTemy {
  const hodnota = use(KontextTemy)
  if (!hodnota) throw new Error('useTema() musí byť vnútri <ThemeProvider>.')
  const { volba, volbaZoServera, nastav, prepni } = hodnota
  const tema = useSyncExternalStore(odoberajTemu, temaZDom, () => (volbaZoServera === 'system' ? 'light' : volbaZoServera))
  return useMemo(() => ({ tema, volba, nastav, prepni }), [tema, volba, nastav, prepni])
}
