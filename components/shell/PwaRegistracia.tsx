'use client'

import { useEffect, useSyncExternalStore } from 'react'

/** Rozšírenie udalosti `beforeinstallprompt` (Chromium / Android / macOS Chrome & Edge). */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

type StavPwa = {
  nainstalovana: boolean
  mozeInstalovat: boolean
  iosNavod: boolean
}

const VYCHODZI_STAV: StavPwa = {
  nainstalovana: false,
  mozeInstalovat: false,
  iosNavod: false,
}

let odlozenaVyzva: BeforeInstallPromptEvent | null = null
let aktualnyStav: StavPwa = VYCHODZI_STAV
const posluchaci = new Set<() => void>()

function oznamZmenu() {
  for (const fn of posluchaci) fn()
}

function jeSamostatnaPwa(): boolean {
  if (typeof window === 'undefined') return false
  const iosStandalone = (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  return iosStandalone || window.matchMedia('(display-mode: standalone)').matches
}

function jeIosSafari(): boolean {
  if (typeof window === 'undefined') return false
  const ua = window.navigator.userAgent
  const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const safari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua)
  return ios && safari
}

function aktualizujStav() {
  const nainstalovana = jeSamostatnaPwa()
  const dalsi: StavPwa = {
    nainstalovana,
    mozeInstalovat: !nainstalovana && odlozenaVyzva !== null,
    iosNavod: !nainstalovana && odlozenaVyzva === null && jeIosSafari(),
  }
  if (
    dalsi.nainstalovana !== aktualnyStav.nainstalovana ||
    dalsi.mozeInstalovat !== aktualnyStav.mozeInstalovat ||
    dalsi.iosNavod !== aktualnyStav.iosNavod
  ) {
    aktualnyStav = dalsi
    oznamZmenu()
  }
}

/** Spustí natívnu inštaláciu PWA (Chrome / Edge / Android). Vráti `true`, ak používateľ inštaláciu potvrdil. */
export async function spustitInstalaciuPwa(): Promise<boolean> {
  const vyzva = odlozenaVyzva
  if (!vyzva) return false
  await vyzva.prompt()
  const volba = await vyzva.userChoice
  if (volba.outcome === 'accepted') {
    odlozenaVyzva = null
    aktualizujStav()
    return true
  }
  return false
}

function prihlasit(fn: () => void) {
  posluchaci.add(fn)
  return () => posluchaci.delete(fn)
}

/** Reaktívny stav inštalovateľnosti PWA (pre Ponuku účtu a inštalačnú akciu). */
export function useStavPwa(): StavPwa {
  return useSyncExternalStore(prihlasit, () => aktualnyStav, () => VYCHODZI_STAV)
}

/**
 * Registruje Service Worker (`/sw.js`) a zachytáva `beforeinstallprompt` bez narušenia obsahu stránky.
 * Namontovaný raz v `app/layout.tsx`.
 */
export function PwaRegistracia() {
  useEffect(() => {
    aktualizujStav()

    const naVyzvu = (e: Event) => {
      e.preventDefault()
      odlozenaVyzva = e as BeforeInstallPromptEvent
      aktualizujStav()
    }
    const naInstalaciu = () => {
      odlozenaVyzva = null
      aktualizujStav()
    }
    const media = window.matchMedia('(display-mode: standalone)')
    const naZmenuDispleja = () => aktualizujStav()

    window.addEventListener('beforeinstallprompt', naVyzvu)
    window.addEventListener('appinstalled', naInstalaciu)
    media.addEventListener('change', naZmenuDispleja)

    if ('serviceWorker' in navigator && (window.isSecureContext || window.location.hostname === 'localhost')) {
      void navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
        // tiché zlyhanie napr. v anonymnom režime Firefoxu – aplikácia funguje ďalej bez SW
      })
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', naVyzvu)
      window.removeEventListener('appinstalled', naInstalaciu)
      media.removeEventListener('change', naZmenuDispleja)
    }
  }, [])

  return null
}
