'use client'

import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { CastSpravy, FormularSpravy, PataFormulara } from '@/components/sprava/prvky'
import { Pole } from '@/components/ui/Pole'
import type { Hlasenie } from '@/components/ui/RiadokStavu'
import { useFocusNaChybu } from '@/components/ui/useFocusNaChybu'
import { NB } from '@/lib/kalkulacia/format'
import { ulozVypocetMiestnosti } from '@/lib/sprava/akcie-miestnosti'
import type { VypocetMiestnostiSpravy } from '@/lib/sprava/typy'
import { POLIA_VYPOCTU, poliaVypoctu, vypocetMiestnostiFormularSchema, type PoliaVypoctuMiestnosti } from '@/lib/sprava/vstupy-miestnosti'
import { chybyPoli } from './spolocne'

/**
 * Box **Výpočet plôch** (Správa → Jednotky a miestnosti → Miestnosti, docs/KONFIGURATOR-DYNAMICKY.md §7.3):
 * konštanty `nastavenia.vypocet_miestnosti` – plocha dverí a okna (odpočet zo stien), šírka a výška dverí (sokel,
 * obklad) a predvolená výška miestnosti. Platí pre nové zákazky: pri založení sa skopírujú do verzie, existujúce
 * zákazky si nechajú svoje (zmena nezmení ich riadky). Pod poľami vzorec stien s práve zadanými hodnotami. Admin
 * ukladá (verzia riadku nastavení – súbežná úprava s „Načítať znova“), Rozpočtár číta.
 */
export function VypocetPloch({ vypocet: pociatocny, upravy }: { vypocet: VypocetMiestnostiSpravy; upravy: boolean }) {
  const router = useRouter()
  const [vypocet, setVypocet] = useState(pociatocny)
  const [polia, setPolia] = useState<PoliaVypoctuMiestnosti>(() => poliaVypoctu(pociatocny.vypocet))
  const [chyby, setChyby] = useState<Record<string, string>>({})
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const { obal, poOdoslani } = useFocusNaChybu<HTMLDivElement>()
  const ulozene = poliaVypoctu(vypocet.vypocet)
  const zmenene = POLIA_VYPOCTU.some((p) => polia[p.pole].trim() !== ulozene[p.pole])

  const odosli = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!upravy || hlasenie?.druh === 'pracuje') return
    if (!zmenene) return setHlasenie({ druh: 'ok', text: 'Nič sa nezmenilo.' })
    const v = vypocetMiestnostiFormularSchema.safeParse(polia)
    if (!v.success) {
      setChyby(chybyPoli(v.error))
      setHlasenie(null)
      poOdoslani()
      return
    }
    setChyby({})
    setHlasenie({ druh: 'pracuje', text: 'Ukladá sa…' })
    const o = await ulozVypocetMiestnosti(polia, vypocet.verziaRiadku)
    if (!o.ok) {
      if (o.pole) {
        setHlasenie(null)
        setChyby({ [o.pole]: o.sprava })
        poOdoslani()
        return
      }
      setHlasenie({ druh: 'chyba', text: o.sprava, akcia: o.dovod === 'konflikt' ? { text: 'Načítať znova', onClick: () => router.refresh() } : undefined })
      return
    }
    setVypocet(o.vypocet)
    setPolia(poliaVypoctu(o.vypocet.vypocet))
    setHlasenie({ druh: 'ok', text: 'Výpočet plôch je uložený. Platí pre nové zákazky.' })
  }

  const k = (pole: keyof PoliaVypoctuMiestnosti) => polia[pole].trim() || '…'
  return (
    <CastSpravy
      id="vypocet-ploch"
      nadpis="Výpočet plôch"
      popis="Platí pre nové zákazky; existujúce si nechajú svoje."
      data-rz="vypocet-ploch"
    >
      <FormularSpravy aria-label="Výpočet plôch" onSubmit={odosli}>
        <div ref={obal} className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {POLIA_VYPOCTU.map((p) => (
            <Pole
              key={p.pole}
              popis={p.popis}
              jednotka={p.jednotka}
              inputMode="decimal"
              readOnly={!upravy}
              value={polia[p.pole]}
              onChange={(e) => {
                const x = e.currentTarget.value
                setPolia((s) => ({ ...s, [p.pole]: x }))
                setChyby((c) => Object.fromEntries(Object.entries(c).filter(([pole]) => pole !== p.pole)))
              }}
              chyba={chyby[p.pole]}
              napoveda={p.napoveda}
              data-pole={p.pole}
            />
          ))}
        </div>
        <p data-rz="vzorec-vypoctu" className="mt-5 text-[13px] font-medium text-ink-2">
          Steny = obvod × výška − dvere × {k('plochaDveri')}
          {NB}m² − okná × {k('plochaOkna')}
          {NB}m². Miestnosť bez vlastnej výšky má {k('vyskaMiestnosti')}
          {NB}m.
        </p>
        {upravy && <PataFormulara tlacidlo="Uložiť výpočet plôch" hlasenie={hlasenie} zmenene={zmenene} />}
      </FormularSpravy>
    </CastSpravy>
  )
}
