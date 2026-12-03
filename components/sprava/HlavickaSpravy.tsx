import type { ReactNode } from 'react'
import { HlavickaRamu } from '@/components/ram/RiadokRamu'
import type { ObrazovkaSpravy } from '@/lib/pohlady/sprava'

export type HlavickaSpravyProps = {
  /** obrazovka zo zoznamu Správy (nadpis a jedna veta); bez nej `nazov` a `popis` */
  obrazovka?: Pick<ObrazovkaSpravy, 'nazov' | 'popis'>
  nazov?: ReactNode
  popis?: ReactNode
  /** voliteľná ilustrácia vľavo od nadpisu (napr. izometrická ikona konfigurátora) */
  ikona?: ReactNode
  /** tichý kontext v prvom riadku obsahu (napr. odkaz späť na zoznam konfigurátorov); bez neho „Správa · <skupina>“ */
  nadtitul?: ReactNode
  /** tichý riadok pod vetou (napr. „iba na čítanie“, „349 položiek · 67 bez ceny“) – v stĺpci nadpisu */
  pod?: ReactNode
  /** najviac jedno hlavné tlačidlo (a vedľajšie / ponuka) vpravo od nadpisu, na mobile pod ním */
  akcie?: ReactNode
}

/**
 * Hlavička obrazovky Správy (Vzhľad B §3, §4.7) – ten istý rám ako `HlavickaObrazovky`: prvý riadok obsahu (kontext
 * „Správa · Cenník“ vľavo, Hľadať vpravo), pod ním nadpis 30 px / 800, jedna veta a tichý riadok `pod` v jednom
 * stĺpci; vpravo od nich akcie (najviac jedno hlavné tlačidlo). Kde v Správe som, ukazuje bočný panel – nadpis nič
 * neopakuje.
 */
export function HlavickaSpravy({ obrazovka, nazov, popis, ikona, nadtitul, pod, akcie }: HlavickaSpravyProps) {
  const veta = obrazovka?.popis ?? popis
  const obsah = (
    <div className="min-w-0">
      <h1 className="text-[30px] font-extrabold leading-[1.2] tracking-[-0.02em] text-ink">{obrazovka?.nazov ?? nazov}</h1>
      {veta && <p className="mt-1.5 text-base font-medium text-ink-2">{veta}</p>}
      {pod}
    </div>
  )
  return (
    <HlavickaRamu kontext={nadtitul} akcie={akcie}>
      {ikona ? (
        <div className="flex min-w-0 items-start gap-3.5">
          {ikona}
          {obsah}
        </div>
      ) : (
        obsah
      )}
    </HlavickaRamu>
  )
}
