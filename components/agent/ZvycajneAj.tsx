'use client'

import { useEffect, useMemo, useState } from 'react'
import { useSkokNaCiel } from '@/components/modul/useSkokNaCiel'
import { useDataVyberu } from '@/components/modul/vyber/DataVyberu'
import { Button } from '@/components/ui/Button'
import { pravidlaZvycajne, zapisUlohu } from '@/lib/agent/akcie'
import { pridanieZvycajne, vyhodnotZvycajne, type PravidloZvycajne } from '@/lib/agent/zvycajne'
import { useObchod, useRozpocet } from '@/lib/store/react'

/**
 * „Zvyčajne aj“ v Skladaní (docs/AGENT.md §5) – riadky prijatých pravidiel zo zvyklostí v časti Súvislosti panela
 * agenta: „K ‚Obklad stien‘ zvyčajne pridávate ‚Silikónovanie‘ (v 5 zo 6 ponúk).“ + „Pridať“ (bez AI, jedna dávka,
 * jedno Vrátiť zmenu; položka z cenníka s pravidlom množstva ako krok skriptu). Riadok zmizne, keď položka v
 * konfigurátore je. Pravidlá sa načítajú raz pri otvorení konfigurátora. `onPocet` = počet riadkov pre tlačidlo Agent.
 */
export type ZvycajneAjProps = { kod: string; onPocet?: (pocet: number) => void }

export function ZvycajneAj({ kod, onPocet }: ZvycajneAjProps) {
  const obchod = useObchod()
  const data = useDataVyberu()
  const skocNaCiel = useSkokNaCiel()
  const modul = useRozpocet((s) => s.rozpocet.moduly.find((m) => m.kod === kod))
  const upravy = useRozpocet((s) => s.rezim === 'uprava')
  const [pravidla, setPravidla] = useState<readonly PravidloZvycajne[]>([])
  const [chyba, setChyba] = useState<string | null>(null)

  useEffect(() => {
    let zruseny = false
    void pravidlaZvycajne(kod)
      .then((v) => {
        if (!zruseny && v.ok) setPravidla(v.pravidla)
      })
      .catch(() => {})
    return () => {
      zruseny = true
    }
  }, [kod])

  const riadky = useMemo(() => (modul ? vyhodnotZvycajne(modul, pravidla) : []), [modul, pravidla])
  useEffect(() => onPocet?.(riadky.length), [onPocet, riadky.length])
  if (riadky.length === 0 && !chyba) return null

  const pridaj = (pravidloId: string) => {
    const p = pravidla.find((x) => x.id === pravidloId)
    if (!p || !data.cennik) return
    const v = pridanieZvycajne(obchod.stav().rozpocet, p, { sekcie: data.cennik.sekcie, podlaId: data.cennikPodlaId }, { bezneVymery: data.bezneVymery, noveId: () => globalThis.crypto.randomUUID() })
    if (v.operacie.length === 0) {
      setChyba(`„${p.pridatNazov}“ sa nedá pridať – položka už nie je v cenníku tohto konfigurátora.`)
      return
    }
    const r = obchod.vykonaj(v.operacie)
    if (!r.ok) {
      setChyba(r.chyba)
      return
    }
    setChyba(null)
    void zapisUlohu({ obrazovka: 'skladanie', druh: 'pravidlo', vysledok: 'hotovo', text: `zvyčajne aj: ${p.pridatNazov}`.slice(0, 2000), vZakazke: true }).catch(() => {})
    const nova = v.operacie.find((o) => o.typ === 'polozka.pridaj')
    if (nova?.typ === 'polozka.pridaj') skocNaCiel(nova.polozka.id, { nova: true })
  }

  return (
    <section className="mt-6" aria-labelledby="rz-zvycajne" data-rz="zvycajne-aj">
      <h3 id="rz-zvycajne" className="stitok-stlpca text-ink-2">
        Zvyčajne pridávate
      </h3>
      {riadky.length > 0 && (
        <ul className="mt-1.5 overflow-hidden rounded-card border border-line">
          {riadky.map((r) => (
            <li key={r.pravidloId} data-pravidlo-zvyklosti={r.pravidloId} className="flex min-h-12 items-center gap-3 border-t border-line-2 px-3.5 py-1.5 text-[14px] first:border-t-0">
              <span aria-hidden="true" className="grid size-6 shrink-0 place-items-center rounded-full bg-accent-soft text-xs font-extrabold text-accent-ink">
                +
              </span>
              <span className="min-w-0 flex-1">{r.text}</span>
              {upravy && data.cennik && (
                <Button variant="secondary" size="sm" onClick={() => pridaj(r.pravidloId)} className="shrink-0" aria-label={`Pridať ${r.pridatNazov}`}>
                  Pridať
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      <div role="status">{chyba && <p className="mt-1 rounded-xl bg-warn-soft px-3 py-2 text-[13px] font-semibold text-warn-ink">{chyba}</p>}</div>
    </section>
  )
}
