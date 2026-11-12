'use client'

import { useRouter } from 'next/navigation'
import { useMemo } from 'react'
import { StavUkladania } from '@/components/modul/StavUkladania'
import { useKlavesyHistorie } from '@/components/modul/useKlavesyHistorie'
import { useSkokVStavbe } from '@/components/modul/useSkokVStavbe'
import { useUdajeShellu } from '@/components/shell/ShellProvider'
import { useNabehStranky } from '@/lib/anim/useNabehStranky'
import { KOD_STAVBY } from '@/lib/konfigurator/stavba'
import { TRASY } from '@/lib/moduly'
import { zapisBunku, type Operacia } from '@/lib/operacie'
import { popisZakazky } from '@/lib/pohlady/rozcestnik'
import {
  cipyNaVlozenie,
  navrhNovejVymery,
  navrhOdstranenia,
  navrhVyrazu,
  pohladVymer,
  type NavrhZmeny,
  type PolozkaVymery,
} from '@/lib/pohlady/vymery'
import { useObchod, useRozpocet, useVysledok } from '@/lib/store/react'
import { KartaVymery } from './KartaVymery'
import { PridanieVymery } from './PridanieVymery'

/**
 * Výmery zákazky (Main:211–254, rozbor §3.5): karty zadaných a odvodených výmer z obchodu rozpočtu. Zmena hodnoty
 * je tá istá operácia `vymera.uprav` ako čip v Stavbe (Späť Ctrl Z aj tu), naviazané položky otvoria Stavbu
 * na riadku (`jumpTo`). Nad rámec dizajnu (R10, R42): pridanie a odstránenie výmery, úprava výrazu, stav ukladania.
 */
export function VymeryZakazky() {
  const obchod = useObchod()
  const router = useRouter()
  const { skocNaPolozku } = useSkokVStavbe()
  const zakazka = useUdajeShellu().zakazka
  const rozpocet = useRozpocet((s) => s.rozpocet)
  const upravy = useRozpocet((s) => s.rezim === 'uprava')
  const vysledok = useVysledok((v) => v)
  const karty = useMemo(() => pohladVymer(rozpocet, vysledok), [rozpocet, vysledok])
  const { ref } = useNabehStranky<HTMLDivElement>()
  useKlavesyHistorie()

  /** Návrh zmeny z aktuálneho stavu obchodu → vykonanie (chyba obchodu ide k poľu ako chyba výmery). */
  const vykonaj = (navrh: (r: typeof rozpocet) => NavrhZmeny): NavrhZmeny => {
    const z = navrh(obchod.stav().rozpocet)
    if (!z.ok || z.operacie.length === 0) return z
    const v = obchod.vykonaj(z.operacie)
    return v.ok ? z : { ok: false, chyba: v.chyba, pole: 'vymera' }
  }
  const zapis = (operacie: Operacia[]) => {
    if (operacie.length > 0) obchod.vykonaj(operacie)
  }
  const otvorPolozku = (p: PolozkaVymery) => {
    if (p.modul === KOD_STAVBY) skocNaPolozku(p.id)
    else router.push(TRASY.modul(p.modul), { scroll: false })
  }

  return (
    <div ref={ref}>
      <p className="text-sm font-medium text-ink-2">Zákazka {zakazka ? popisZakazky(zakazka) : ''}</p>
      <h1 className="mt-2 font-display text-[32px] font-extrabold leading-tight tracking-tight md:text-[44px]">Výmery zákazky</h1>
      <p className="mt-2 max-w-2xl text-sm text-ink-2">
        Po zmene výmery sa množstvá aj sumy naviazaných položiek prepočítajú. Odvodené výmery sú výraz z ostatných.
      </p>
      <div className="max-w-2xl">
        <StavUkladania />
      </div>
      <div className="mt-8 grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
        {karty.map((k) => (
          <KartaVymery
            key={k.kod}
            karta={k}
            upravy={upravy}
            cipy={k.odvodena ? cipyNaVlozenie(rozpocet, k.kod) : []}
            onHodnota={(text) => zapis(zapisBunku(obchod.stav().rozpocet, KOD_STAVBY, `v:${k.kod}`, text))}
            onPolozka={otvorPolozku}
            onVyraz={(text) => vykonaj((r) => navrhVyrazu(r, k.kod, text))}
            onOdstran={() => vykonaj((r) => navrhOdstranenia(r, k.kod))}
          />
        ))}
      </div>
      {karty.length === 0 && (
        <p role="status" className="mt-4 text-sm text-ink-2">
          Zákazka zatiaľ nemá žiadne výmery.
        </p>
      )}
      {upravy && <PridanieVymery cipy={cipyNaVlozenie(rozpocet, null)} onPridaj={(v) => vykonaj((r) => navrhNovejVymery(r, v))} />}
    </div>
  )
}
