'use client'

import { useMemo } from 'react'
import { useSkokVModule } from '@/components/modul/useSkokVModule'
import { cipyNaVlozenie, navrhNovejVymery, navrhOdstranenia, navrhPremenovania, navrhVyrazu, pohladVymer, type JednotkaVymery, type NavrhZmeny } from '@/lib/pohlady/vymery'
import { useObchod, useRozpocet, useVysledok } from '@/lib/store/react'
import { PridanieVymery } from './PridanieVymery'
import { RiadokVymery } from './RiadokVymery'

export type VsetkyVymeryProps = {
  id: string
  upravy: boolean
  /** jednotka novej výmery z konfigurátora („Pridať výmeru“ pri položke) – formulár je hneď otvorený */
  mjNovej?: JednotkaVymery | undefined
  /** po odstránení výmery (jej riadok zmizne) – kam vrátiť focus */
  onOdstranena: () => void
}

/**
 * „Viac výmer a úpravy“ – doterajšia obrazovka Výmery v novom vzhľade (Koncept 3 §4.3): všetky výmery zákazky
 * (zadané aj odvodené s výrazom) ako riadky s naviazanými položkami, úpravy (premenovanie, výraz, odstránenie) a
 * pridanie vlastnej výmery v m², m alebo bm. Každá zmena je jedna operácia obchodu (Vrátiť zmenu ju vráti).
 */
export function VsetkyVymery({ id, upravy, mjNovej, onOdstranena }: VsetkyVymeryProps) {
  const obchod = useObchod()
  const { skocNaPolozku } = useSkokVModule()
  const rozpocet = useRozpocet((s) => s.rozpocet)
  const vysledok = useVysledok((v) => v)
  const vymery = useMemo(() => pohladVymer(rozpocet, vysledok), [rozpocet, vysledok])

  /** Návrh zmeny z aktuálneho stavu obchodu → vykonanie (chyba obchodu ide k poľu ako chyba výmery). */
  const vykonaj = (navrh: (r: typeof rozpocet) => NavrhZmeny): NavrhZmeny => {
    const z = navrh(obchod.stav().rozpocet)
    if (!z.ok || z.operacie.length === 0) return z
    const v = obchod.vykonaj(z.operacie)
    return v.ok ? z : { ok: false, chyba: v.chyba, pole: 'vymera' }
  }

  return (
    <div id={id} data-rz="vsetky-vymery" className="mt-2 max-w-[760px]">
      <p className="text-sm text-ink-2">Po zmene výmery sa množstvá aj sumy naviazaných položiek prepočítajú. Odvodená výmera je výraz z ostatných.</p>
      {vymery.length > 0 ? (
        <ul aria-label="Výmery zákazky" className="mt-3 border-b border-line">
          {vymery.map((v) => (
            <RiadokVymery
              key={v.kod}
              vymera={v}
              upravy={upravy}
              cipy={v.odvodena ? cipyNaVlozenie(rozpocet, v.kod) : []}
              onPolozka={(p) => skocNaPolozku(p.modul, p.id)}
              onNazov={(text) => vykonaj((r) => navrhPremenovania(r, v.kod, text))}
              onVyraz={(text) => vykonaj((r) => navrhVyrazu(r, v.kod, text))}
              onOdstran={() => {
                const z = vykonaj((r) => navrhOdstranenia(r, v.kod))
                if (z.ok) onOdstranena()
                return z
              }}
            />
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-ink-2">Zákazka zatiaľ nemá žiadne výmery.</p>
      )}
      {upravy && <PridanieVymery mjNaZaciatku={mjNovej} cipy={cipyNaVlozenie(rozpocet, null)} onPridaj={(v) => vykonaj((r) => navrhNovejVymery(r, v))} />}
    </div>
  )
}
