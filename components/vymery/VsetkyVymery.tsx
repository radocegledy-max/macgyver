'use client'

import { useMemo, useState } from 'react'
import { useSkokVModule } from '@/components/modul/useSkokVModule'
import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { Tabulka, TabulkaHlavicka, TabulkaStlpec } from '@/components/ui/Tabulka'
import { cipyNaVlozenie, navrhNovejVymery, navrhOdstranenia, navrhPremenovania, navrhVyrazu, pohladVymer, type JednotkaVymery, type KartaVymery, type NavrhZmeny } from '@/lib/pohlady/vymery'
import { useObchod, useRozpocet, useVysledok } from '@/lib/store/react'
import { DialogNazvu, DialogVyrazu } from './DialogyVymery'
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

type Uprava = { druh: 'nazov' | 'vyraz'; kod: string } | null

/**
 * „Viac výmer a úpravy“ (Vzhľad B §4.3): všetky výmery zákazky v tabuľke v boxe – Názov (zadaná / odvodená), Kód,
 * Hodnota, Výraz, Kde sa používa (počet naviazaných položiek – rozbalí ich zoznam pod riadkom, klik na položku otvorí
 * jej konfigurátor) a ⋯ (Premenovať, Upraviť výraz, Odstrániť výmeru). Premenovanie a editor výrazu sú v malom
 * dialógu; pridanie vlastnej výmery v m², m alebo bm je tiché „+ Pridať výmeru“ v pätke boxu, formulár pod boxom. Každá
 * zmena je jedna operácia obchodu (Vrátiť zmenu ju vráti). Pod 1 024 px sa tabuľka posúva vo vlastnom boxe.
 */
export function VsetkyVymery({ id, upravy, mjNovej, onOdstranena }: VsetkyVymeryProps) {
  const obchod = useObchod()
  const { skocNaPolozku } = useSkokVModule()
  const rozpocet = useRozpocet((s) => s.rozpocet)
  const vysledok = useVysledok((v) => v)
  const vymery = useMemo(() => pohladVymer(rozpocet, vysledok), [rozpocet, vysledok])
  const [pridanie, setPridanie] = useState(mjNovej !== undefined)
  const [uprava, setUprava] = useState<Uprava>(null)
  const upravovana: KartaVymery | undefined = uprava ? vymery.find((v) => v.kod === uprava.kod) : undefined

  /** Návrh zmeny z aktuálneho stavu obchodu → vykonanie (chyba obchodu ide k poľu ako chyba výmery). */
  const vykonaj = (navrh: (r: typeof rozpocet) => NavrhZmeny): NavrhZmeny => {
    const z = navrh(obchod.stav().rozpocet)
    if (!z.ok || z.operacie.length === 0) return z
    const v = obchod.vykonaj(z.operacie)
    return v.ok ? z : { ok: false, chyba: v.chyba, pole: 'vymera' }
  }

  return (
    <div id={id} data-rz="vsetky-vymery" className="mt-2">
      <p className="px-2 text-sm font-medium text-ink-2">Po zmene výmery sa množstvá aj sumy naviazaných položiek prepočítajú. Odvodená výmera je výraz z ostatných.</p>
      {vymery.length > 0 ? (
        <Tabulka
          nazov="Výmery zákazky"
          minSirka={760}
          className="mt-3"
          pata={
            upravy &&
            !pridanie && (
              <Button variant="quiet" size="sm" onClick={() => setPridanie(true)}>
                <Icon name="plus" size={16} />
                Pridať výmeru
              </Button>
            )
          }
        >
          <TabulkaHlavicka>
            <TabulkaStlpec>Názov</TabulkaStlpec>
            <TabulkaStlpec>Kód</TabulkaStlpec>
            <TabulkaStlpec cislo>Hodnota</TabulkaStlpec>
            <TabulkaStlpec>Výraz</TabulkaStlpec>
            <TabulkaStlpec>Kde sa používa</TabulkaStlpec>
            <TabulkaStlpec className="w-14">
              <span className="sr-only">Akcie</span>
            </TabulkaStlpec>
          </TabulkaHlavicka>
          {vymery.map((v) => (
            <RiadokVymery
              key={v.kod}
              vymera={v}
              upravy={upravy}
              onPolozka={(p) => skocNaPolozku(p.modul, p.id)}
              onUprav={(druh) => setUprava({ druh, kod: v.kod })}
              onOdstran={() => {
                const z = vykonaj((r) => navrhOdstranenia(r, v.kod))
                if (z.ok) onOdstranena()
                return z
              }}
            />
          ))}
        </Tabulka>
      ) : (
        <div className="mt-3 rounded-card bg-card px-5 py-4 ramik">
          <p className="text-sm font-medium text-ink-2">Ďalšie výmery (mimo miestností) zatiaľ nie sú.</p>
          {upravy && !pridanie && (
            <Button variant="quiet" size="sm" className="-ml-3 mt-1" onClick={() => setPridanie(true)}>
              <Icon name="plus" size={16} />
              Pridať výmeru
            </Button>
          )}
        </div>
      )}
      {upravy && pridanie && (
        <PridanieVymery
          mjNaZaciatku={mjNovej}
          cipy={cipyNaVlozenie(rozpocet, null)}
          onPridaj={(n) => vykonaj((r) => navrhNovejVymery(r, n))}
          onZavri={() => setPridanie(false)}
        />
      )}

      {upravy && uprava?.druh === 'nazov' && upravovana && (
        <DialogNazvu vymera={upravovana} onUloz={(text) => vykonaj((r) => navrhPremenovania(r, upravovana.kod, text))} onZavri={() => setUprava(null)} />
      )}
      {upravy && uprava?.druh === 'vyraz' && upravovana?.odvodena && (
        <DialogVyrazu
          vymera={upravovana}
          cipy={cipyNaVlozenie(rozpocet, upravovana.kod)}
          onUloz={(text) => vykonaj((r) => navrhVyrazu(r, upravovana.kod, text))}
          onZavri={() => setUprava(null)}
        />
      )}
    </div>
  )
}
