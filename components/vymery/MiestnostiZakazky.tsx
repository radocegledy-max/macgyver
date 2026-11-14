'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { EditorMiestnosti, SuhrnMiestnosti } from '@/components/miestnosti/EditorMiestnosti'
import { oznamMiestnosti, oznamPlati, type OznamMiestnosti } from '@/components/miestnosti/miestnosti'
import { NADPIS_BLOKU } from '@/components/ui/Nadpisy'
import type { Hlasenie } from '@/components/ui/RiadokStavu'
import type { SablonaMiestnosti } from '@/lib/kalkulacia/konfigurator'
import { ChybaZosuladenia, operacieKonfiguratora, type Definicie } from '@/lib/konfigurator/dynamicky/zosuladenie'
import type { Operacia } from '@/lib/operacie'
import { useObchod, useRozpocet } from '@/lib/store/react'

const HLASKA_ZOSULADENIA = 'Miestnosti sa nepodarilo prepočítať v konfigurátoroch – načítajte stránku znova.'

/**
 * Zmena miestností zákazky v kroku 2: každá zmena z editora = jedna dávka `operacieKonfiguratora({ miestnosti })`
 * (miestnosť + zosúladené riadky všetkých konfigurátorov s voľbami) cez obchod rozpočtu – Vrátiť zmenu, Ctrl Z,
 * ukladanie a audit ako pri iných zmenách. Pridanie a odobratie má oznam s **Vrátiť** pre spodnú lištu (nová operácia,
 * nie krok histórie); oznam zmizne, keď ho Vrátiť zmenu / Ctrl Z vráti, alebo ho nahradí ďalší. Po Vrátiť ide focus
 * späť na ✕ obnoveného riadku, resp. na „Pridať miestnosť“.
 */
export function useMiestnostiZakazky(definicie: Definicie): { zmen: (ops: Operacia[], znacka?: string) => void; oznam: Hlasenie | null } {
  const obchod = useObchod()
  const miestnosti = useRozpocet((s) => s.rozpocet.miestnosti)
  const [oznam, setOznam] = useState<OznamMiestnosti | null>(null)
  const [chyba, setChyba] = useState<string | null>(null)
  const fokusPo = useRef<string | null>(null)
  useEffect(() => {
    const selektor = fokusPo.current
    if (!selektor) return
    const prvok = document.querySelector<HTMLElement>(selektor)
    if (!prvok) return
    fokusPo.current = null
    prvok.focus()
  })

  /** Vykoná operácie miestností so zosúladením konfigurátorov; vráti, či prešli. */
  const vykonaj = (ops: Operacia[], znacka?: string): boolean => {
    const r = obchod.stav().rozpocet
    let davka: Operacia[]
    try {
      davka = operacieKonfiguratora(r, definicie, { miestnosti: ops }, () => crypto.randomUUID())
    } catch (e) {
      if (!(e instanceof ChybaZosuladenia)) throw e
      setChyba(HLASKA_ZOSULADENIA)
      return false
    }
    const v = obchod.vykonaj(davka, znacka ? { znacka } : undefined)
    setChyba(v.ok ? null : v.chyba)
    return v.ok
  }

  const zmen = (ops: Operacia[], znacka?: string) => {
    const o = oznamMiestnosti(ops, obchod.stav().rozpocet.miestnosti)
    if (vykonaj(ops, znacka) && o) setOznam(o)
  }

  const vrat = (o: OznamMiestnosti) => {
    if (!vykonaj(o.vratit)) return
    setOznam(null)
    // Vrátiť zanikne – focus na ✕ obnovenej miestnosti, po vrátení pridania na „Pridať miestnosť“
    fokusPo.current = o.druh === 'odobrata' ? `[data-miestnost="${o.kod}"] [data-rz="odobrat-miestnost"]` : '[data-rz="pridat-miestnost"], [data-rz="cipy-miestnosti"] button'
  }

  const hlasenie: Hlasenie | null =
    chyba !== null
      ? { druh: 'chyba', text: chyba }
      : oznam && oznamPlati(oznam, miestnosti)
        ? { druh: 'ok', text: oznam.text, akcia: { text: 'Vrátiť', onClick: () => vrat(oznam) } }
        : null
  return { zmen, oznam: hlasenie }
}

/**
 * Box **Miestnosti** v kroku 2 nad výmerami (docs/KONFIGURATOR-DYNAMICKY.md §6.4): hlavička „Miestnosti“ so súhrnom
 * („7 miestností · **68,4 m²** podlahy · **195 m²** stien“) a zdieľaný `EditorMiestnosti` rozbalený. Miestnosti
 * zákazky sa zadávajú raz a počítajú z nich všetky konfigurátory s definíciou.
 */
export function MiestnostiZakazky({ sablona, upravy, onZmena }: { sablona: SablonaMiestnosti[]; upravy: boolean; onZmena: (ops: Operacia[], znacka?: string) => void }) {
  const id = useId()
  const miestnosti = useRozpocet((s) => s.rozpocet.miestnosti)
  const vypocet = useRozpocet((s) => s.rozpocet.vypocetMiestnosti)
  return (
    <section aria-labelledby={`${id}-n`} data-rz="miestnosti-zakazky" className="mt-6 rounded-card bg-card px-4 py-4 ramik md:px-5">
      <div className="flex flex-wrap items-baseline gap-x-3.5 gap-y-1">
        <h2 id={`${id}-n`} className={NADPIS_BLOKU}>
          Miestnosti
        </h2>
        <SuhrnMiestnosti miestnosti={miestnosti} vypocet={vypocet} />
      </div>
      <div className="mt-3">
        <EditorMiestnosti miestnosti={miestnosti} vypocet={vypocet} sablona={sablona} upravy={upravy} onZmena={onZmena} />
      </div>
    </section>
  )
}
