'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { Dialog } from '@/components/ui/Dialog'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { eur, fcislo } from '@/lib/kalkulacia/format'
import type { VstupUlozeniaDoSpravy } from '@/lib/konfigurator/dynamicky/ulozenie'
import type { VysledokUlozeniaDoSpravy } from '@/lib/data/sprava/definicie'
import { ulozVolbuDoSpravy } from '@/lib/sprava/akcie-definicie'

/** Veta v dialógu: čo sa do Správy uloží (bez id, ľudsky). */
export function vetaUlozenia(v: VstupUlozeniaDoSpravy): string {
  switch (v.druh) {
    case 'cena':
      return `Cena ${eur(v.predajMj)} za jednotku sa uloží do cenníka ako nová cena – ďalšie zákazky ju dostanú.`
    case 'volba': {
      const detail = v.rozmer ? ` (${fcislo(v.rozmer.a, 0, 2)} × ${fcislo(v.rozmer.b, 0, 2)} cm)` : v.percento !== null ? ` (+${fcislo(v.percento, 0, 2)} %)` : v.vyska !== null ? ` (${fcislo(v.vyska, 2, 2)} m)` : ''
      const cena = v.predajMj !== null ? ` S cenou ${eur(v.predajMj)} za jednotku sa založí položka cenníka.` : ''
      return `Voľba „${v.nazov}“${detail} pribudne v Správe – ďalšie zákazky ju ponúknu.${cena}`
    }
    case 'dlazdica': {
      const cena = v.predajMj !== null ? ` s cenou ${eur(v.predajMj)} za jednotku` : ''
      // vlastná položka veci (× počet kusov) – pribudne ako riadok veci, ponúkne sa v „Ešte sa hodí“
      if (v.zdroj === 'kusyVeci') return `Položka „${v.nazov}“${cena} pribudne v Správe pri tejto veci – ďalšie zákazky ju ponúknu v „Ešte sa hodí“.`
      return `Práca „${v.nazov}“${cena} pribudne v Správe ako dlaždica kroku – ďalšie zákazky ju ponúknu.`
    }
    case 'spotreba': {
      const co = [v.spotreba !== null ? `spotreba ${fcislo(v.spotreba, 0, 3)}` : null, v.balenie !== null ? `balenie ${fcislo(v.balenie, 0, 3)}` : null].filter(Boolean).join(' a ')
      const obe = v.spotreba !== null && v.balenie !== null
      return `${co.charAt(0).toUpperCase()}${co.slice(1)} sa ${obe ? 'uložia' : 'uloží'} do Správy ako predvolené – platí pre nové zákazky.`
    }
    // k15 fáza A (najmenšia vetva, aby sa typ zostavil; text a rozhranie dorobí Správa – B2)
    case 'pravidlo':
      return v.krat !== null
        ? `${fcislo(v.krat, 0, 3)} na kus sa uloží do Správy – nové zákazky to budú rátať takto.`
        : `Jeden na každých ${v.delitel ?? ''} sa uloží do Správy – nové zákazky to budú rátať takto.`
  }
}

export type UlozitDoSpravyProps = {
  /** čo sa uloží (vlastná voľba, vlastná práca alebo prepis ceny zo zákazky) */
  vstup: VstupUlozeniaDoSpravy
  /** po uložení (napr. obnovenie cenníka v konfigurátore) */
  onUlozene?: (v: VysledokUlozeniaDoSpravy) => void
  className?: string
}

/**
 * „Uložiť do Správy“ v editore výskytu zákazky (docs/KONFIGURATOR-DYNAMICKY.md §7.4) – **iba Admin** (volajúci ho
 * Rozpočtárovi neukáže, server ho aj tak odmietne): tichý odkaz a malý dialóg s vetou, čo sa uloží, Zrušiť a Uložiť do
 * Správy. Po uložení oznam „Uložené do Správy – ponúkne sa v ďalších zákazkách.“ namiesto odkazu. Zákazka sa nemení –
 * jej voľba ostane vlastná.
 *
 * Zapojenie (slot B1 `ulozitDoSpravy?: (vstup) => ReactNode` v editore výskytu):
 * ```tsx
 * ulozitDoSpravy={jeAdmin ? (vstup) => <UlozitDoSpravy vstup={vstup} /> : undefined}
 * ```
 * Pri `druh: 'cena'` je `nakupMj` nákup prepisu; null = server ho dopočíta z predaja pri prirážke konfigurátora zákazky.
 */
export function UlozitDoSpravy({ vstup, onUlozene, className }: UlozitDoSpravyProps) {
  const [otvoreny, setOtvoreny] = useState(false)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const [ulozene, setUlozene] = useState<string | null>(null)
  const pracuje = hlasenie?.druh === 'pracuje'

  const uloz = async () => {
    if (pracuje) return
    setHlasenie({ druh: 'pracuje', text: 'Ukladá sa do Správy…' })
    const v = await ulozVolbuDoSpravy(vstup)
    if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.sprava })
    setHlasenie(null)
    setOtvoreny(false)
    setUlozene(v.sprava)
    onUlozene?.(v)
  }

  return (
    <span className={cx('inline-flex flex-wrap items-center gap-x-2', className)} data-rz="ulozit-do-spravy">
      {ulozene ? (
        <span role="status" className="text-[13px] font-semibold text-ink-2" data-rz="ulozene-do-spravy">
          {ulozene}
        </span>
      ) : (
        <Button variant="link" size="tight" aria-haspopup="dialog" onClick={() => setOtvoreny(true)} className="text-[13px]">
          Uložiť do Správy
        </Button>
      )}
      <Dialog
        otvoreny={otvoreny}
        onZavri={() => !pracuje && setOtvoreny(false)}
        nadpis="Uložiť do Správy"
        popis={vetaUlozenia(vstup)}
        rz="dialog-ulozit-do-spravy"
        paticka={
          <>
            <Button variant="quiet" size="md" onClick={() => setOtvoreny(false)}>
              Zrušiť
            </Button>
            <Button size="md" onClick={() => void uloz()} aria-disabled={pracuje || undefined} data-autofocus="" data-rz="potvrdit-ulozit-do-spravy">
              Uložiť do Správy
            </Button>
          </>
        }
      >
        <p className="text-sm font-medium text-ink-2">
          {vstup.druh === 'spotreba'
            ? 'Táto zákazka sa nemení – ráta ďalej tak, ako ste nastavili.'
            : vstup.druh === 'dlazdica' && vstup.zdroj === 'kusyVeci'
              ? 'Táto zákazka sa nemení – položka v nej ostane ako vlastná.'
              : vstup.druh === 'cena'
                ? 'Táto zákazka sa nemení – cena v nej ostane ako upravená.'
                : 'Táto zákazka sa nemení – voľba v nej ostane ako vlastná.'}
        </p>
        <RiadokStavu hlasenie={hlasenie} />
      </Dialog>
    </span>
  )
}
