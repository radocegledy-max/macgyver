/**
 * Kláves Esc – jedna obsluha pre celú aplikáciu s poradím zatvárania (rozbor §5.9):
 * paleta → väčší náhľad obrázka → (rozpracovaná bunka: nič) → panel konfigurátora (zostava) → asistent → detail riadku → modul.
 *
 * Každý prvok, ktorý sa dá zatvoriť Esc, sa zaregistruje s prioritou (`useEsc`). Pri stlačení Esc
 * sa zavolá iba zatvorenie s najvyššou prioritou (pri zhode naposledy zaregistrované).
 * Rozpracovaná bunka (NumberInput) Esc spotrebuje sama: zahodí hodnotu a zavolá `preventDefault()`,
 * takže sa nič iné nezavrie.
 */
import { useEffect, useEffectEvent } from 'react'

/** Priority z §5.9 – vyššia sa zatvára skôr. */
export const PRIORITA_ESC = {
  modul: 10,
  detail: 20,
  asistent: 30,
  /** modálny panel v konfigurátore (zostava, uloženie výberu ako zostavy) – nad asistentom a detailom */
  panel: 40,
  /** väčší náhľad obrázka položky cenníka (modálny dialóg nad konfigurátorom) */
  nahlad: 50,
  paleta: 100,
} as const

type Zaznam = { poradie: number; priorita: number; zavriet: () => void }

/** Udalosť, ako ju potrebuje obsluha (KeyboardEvent alebo náhrada v teste). */
export type UdalostKlavesu = Pick<KeyboardEvent, 'key' | 'defaultPrevented' | 'isComposing' | 'preventDefault'>

const zaznamy: Zaznam[] = []
let pocitadlo = 0
let pocuva = false

/** Záznam s najvyššou prioritou; pri zhode ten, ktorý sa zaregistroval neskôr. */
export function vyberZaznam<T extends Pick<Zaznam, 'priorita' | 'poradie'>>(zoznam: readonly T[]): T | undefined {
  let najlepsi: T | undefined
  for (const z of zoznam) {
    if (!najlepsi || z.priorita > najlepsi.priorita || (z.priorita === najlepsi.priorita && z.poradie > najlepsi.poradie)) najlepsi = z
  }
  return najlepsi
}

/** Spracuje stlačenie klávesu; vráti true, ak Esc niečo zavrel. */
export function spracujEsc(udalost: UdalostKlavesu): boolean {
  if (udalost.key !== 'Escape' || udalost.defaultPrevented || udalost.isComposing) return false
  const zaznam = vyberZaznam(zaznamy)
  if (!zaznam) return false
  udalost.preventDefault()
  zaznam.zavriet()
  return true
}

function naKlaves(udalost: KeyboardEvent) {
  spracujEsc(udalost)
}

/** Zaregistruje zatvorenie; vráti funkciu na odregistrovanie. */
export function registrujEsc(priorita: number, zavriet: () => void): () => void {
  const zaznam: Zaznam = { poradie: ++pocitadlo, priorita, zavriet }
  zaznamy.push(zaznam)
  if (!pocuva && typeof document !== 'undefined') {
    document.addEventListener('keydown', naKlaves)
    pocuva = true
  }
  return () => {
    const i = zaznamy.indexOf(zaznam)
    if (i >= 0) zaznamy.splice(i, 1)
    if (zaznamy.length === 0 && pocuva) {
      document.removeEventListener('keydown', naKlaves)
      pocuva = false
    }
  }
}

/**
 * Kým je `aktivne`, Esc zavolá `zavriet` (ak nie je otvorené nič s vyššou prioritou).
 *
 * ```tsx
 * useEsc(panelOtvoreny, PRIORITA_ESC.asistent, () => setPanelOtvoreny(false))
 * ```
 */
export function useEsc(aktivne: boolean, priorita: number, zavriet: () => void): void {
  const zavri = useEffectEvent(zavriet)
  useEffect(() => {
    if (!aktivne) return
    return registrujEsc(priorita, () => zavri())
  }, [aktivne, priorita])
}
