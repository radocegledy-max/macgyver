'use client'

import { useId, useMemo, useState } from 'react'
import { plural } from '@/lib/kalkulacia/format'
import { cisloNaDveMiesta, MODULY, modulPodlaKodu } from '@/lib/moduly'
import type { SablonaSekcie } from '@/lib/sprava/typy'
import { KartaCiselnika } from './KartaCiselnika'
import { SekcieModulu } from './SekcieModulu'
import { VYBER_V_KARTE } from './spolocne'

/** Šablóny jedného modulu nahradia tie v celom zozname (ostatné moduly ostanú, poradie v module podľa `noveModulu`). */
function nahradModul(vsetky: readonly SablonaSekcie[], modulKod: string, noveModulu: readonly SablonaSekcie[]): SablonaSekcie[] {
  return [...vsetky.filter((s) => s.modulKod !== modulKod), ...noveModulu]
}

/**
 * Číselník sekcií konfigurátorov: výber konfigurátora (18) a jeho šablóna sekcií v poradí – sekcie sú kroky
 * konfigurátora v nových zákazkách. Admin pridáva, premenúva (premenuje aj sekciu položiek cenníka), mení poradie a
 * deaktivuje; Rozpočtár číta. Zvolený konfigurátor je v adrese (`onModul`).
 */
export function SekcieKonfiguratorov({
  sablony: pociatocne,
  modulKod,
  onModul,
  upravy,
}: {
  sablony: SablonaSekcie[]
  modulKod: string
  onModul: (kod: string) => void
  upravy: boolean
}) {
  const id = useId()
  const [sablony, setSablony] = useState(pociatocne)
  const pocty = useMemo(() => {
    const m = new Map<string, number>()
    for (const s of sablony) if (s.aktivna) m.set(s.modulKod, (m.get(s.modulKod) ?? 0) + 1)
    return m
  }, [sablony])
  const modul = modulPodlaKodu(modulKod) ?? MODULY[0]!

  return (
    <KartaCiselnika
      nadpis="Sekcie konfigurátorov"
      popis="Sekcie sú kroky konfigurátora: nová zákazka ich dostane v tomto poradí. Existujúce zákazky sa nezmenia."
      idNadpisu={`${id}-nadpis`}
      ovladac={
        <span className="flex min-w-0 max-w-full flex-col gap-1">
          <label htmlFor={`${id}-modul`} className="text-xs text-ink-2">
            Konfigurátor
          </label>
          <select id={`${id}-modul`} value={modul.kod} onChange={(e) => onModul(e.currentTarget.value)} className={`${VYBER_V_KARTE} w-full md:w-80`}>
            {MODULY.map((m) => (
              <option key={m.kod} value={m.kod}>
                {cisloNaDveMiesta(m.cislo)} {m.nazov} ({plural(pocty.get(m.kod) ?? 0, 'sekcia', 'sekcie', 'sekcií')})
              </option>
            ))}
          </select>
        </span>
      }
    >
      <SekcieModulu
        key={modul.kod}
        modulKod={modul.kod}
        nazovModulu={modul.nazov}
        sablony={sablony}
        nastavModul={(noveModulu) => setSablony((vsetky) => nahradModul(vsetky, modul.kod, noveModulu))}
        upravy={upravy}
      />
    </KartaCiselnika>
  )
}
