import type { ReactNode } from 'react'
import { HlavickaObrazovky } from '@/components/ui/HlavickaObrazovky'
import type { ObrazovkaSpravy } from '@/lib/pohlady/sprava'

export type HlavickaSpravyProps = {
  /** obrazovka zo zoznamu Správy (nadpis a jedna veta); bez nej `nazov` a `popis` */
  obrazovka?: Pick<ObrazovkaSpravy, 'nazov' | 'popis'>
  nazov?: ReactNode
  popis?: ReactNode
  /** tichý riadok nad nadpisom (napr. odkaz späť na zoznam konfigurátorov) */
  nadtitul?: ReactNode
  /** tichý riadok pod hlavičkou (napr. „iba na čítanie“, počet položiek) */
  pod?: ReactNode
  /** najviac jedno hlavné tlačidlo (a vedľajšie / ponuka) vpravo od nadpisu, na mobile pod ním */
  akcie?: ReactNode
}

/**
 * Hlavička obrazovky Správy (Koncept 3 §4.7): `HlavickaObrazovky` – nadpis 30 px, jedna veta pod ním, najviac jedno
 * hlavné tlačidlo. Kde v Správe som, ukazuje menu vľavo (na mobile výber hore), nadpis nič neopakuje.
 */
export function HlavickaSpravy({ obrazovka, nazov, popis, nadtitul, pod, akcie }: HlavickaSpravyProps) {
  return (
    <div>
      <HlavickaObrazovky nadtitul={nadtitul} nadpis={obrazovka?.nazov ?? nazov} popis={obrazovka?.popis ?? popis} akcie={akcie} />
      {pod}
    </div>
  )
}
