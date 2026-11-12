'use client'

import { useId, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { RiadokStavu, type Hlasenie } from '@/components/zakazky/spolocne'
import { ulozNastaveniaRozpoctov } from '@/lib/data/nastavenia'
import { poliaRozpoctov, type NastaveniaAplikacie, type PoliaRozpoctov } from '@/lib/nastavenia/vstupy'
import { KARTA_SPRAVY, NADPIS_KARTY, Pole } from './spolocne'

/**
 * Rozpočty (R20, E3): predvolená sadzba DPH a predvolená prirážka modulu pre nové zákazky a minimálna prirážka –
 * engine pod ňou hlási „prirážka pod minimom“ v Stavbe, na rozcestníku aj v Prehľade zákaziek. Polia v percentách
 * ako „Prirážka modulu“ v Stavbe (desatinná čiarka aj bodka).
 */
export function KartaRozpoctov({ nastavenia: n, onUlozene }: { nastavenia: NastaveniaAplikacie; onUlozene: (n: NastaveniaAplikacie) => void }) {
  const id = useId()
  const [polia, setPolia] = useState<PoliaRozpoctov>(() => poliaRozpoctov(n))
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const zmen = (k: keyof PoliaRozpoctov) => (e: { currentTarget: { value: string } }) => {
    const hodnota = e.currentTarget.value
    setPolia((p) => ({ ...p, [k]: hodnota }))
  }

  return (
    <section data-pcard aria-labelledby={`${id}-nadpis`} className={KARTA_SPRAVY}>
      <h2 id={`${id}-nadpis`} className={NADPIS_KARTY}>
        Rozpočty
      </h2>
      <p className="mt-1 text-sm text-ink-2">
        Predvolené hodnoty platia pre nové zákazky. Existujúce zákazky si sadzbu DPH aj prirážky modulov nechajú.
      </p>
      <form
        noValidate
        aria-label="Rozpočty"
        className="mt-4"
        onSubmit={async (e) => {
          e.preventDefault()
          setHlasenie({ druh: 'pracuje', text: 'Ukladá sa…' })
          const v = await ulozNastaveniaRozpoctov(polia, n.verziaRiadku)
          if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.sprava })
          setPolia(poliaRozpoctov(v.nastavenia))
          onUlozene(v.nastavenia)
          setHlasenie({ druh: 'ok', text: 'Nastavenia rozpočtov sú uložené.' })
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Pole popis="Predvolená sadzba DPH" jednotka="%" inputMode="decimal" value={polia.sadzbaDph} onChange={zmen('sadzbaDph')} />
          <Pole
            popis="Predvolená prirážka modulu"
            jednotka="%"
            inputMode="decimal"
            value={polia.predvolenaPrirazka}
            onChange={zmen('predvolenaPrirazka')}
          />
          <Pole
            popis="Minimálna prirážka"
            jednotka="%"
            inputMode="decimal"
            placeholder="bez kontroly"
            value={polia.minimalnaPrirazka}
            onChange={zmen('minimalnaPrirazka')}
            napoveda="Prirážka modulu alebo položky pod touto hodnotou je upozornenie „prirážka pod minimom“. Prázdne pole = bez kontroly."
            className="sm:col-span-2"
          />
        </div>
        <RiadokStavu hlasenie={hlasenie} />
        <div className="mt-3">
          <Button type="submit" size="md" disabled={hlasenie?.druh === 'pracuje'}>
            Uložiť rozpočty
          </Button>
        </div>
      </form>
    </section>
  )
}
