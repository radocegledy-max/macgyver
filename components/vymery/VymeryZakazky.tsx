'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useMemo } from 'react'
import { StavUkladania } from '@/components/modul/StavUkladania'
import { useKlavesyHistorie } from '@/components/modul/useKlavesyHistorie'
import { useSkokVModule } from '@/components/modul/useSkokVModule'
import { useUdajeShellu } from '@/components/shell/ShellProvider'
import { Icon } from '@/components/ui/Icon'
import { poziadajModul } from '@/lib/konfigurator/skoky'
import { cisloNaDveMiesta, modulPodlaKodu, TRASY } from '@/lib/moduly'
import { useNabehStranky } from '@/lib/anim/useNabehStranky'
import { zapisBunku, type Operacia } from '@/lib/operacie'
import { popisZakazky } from '@/lib/pohlady/rozcestnik'
import {
  cipyNaVlozenie,
  navrhNovejVymery,
  navrhOdstranenia,
  navrhVyrazu,
  pohladVymer,
  type NavrhZmeny,
  type JednotkaVymery,
  type PolozkaVymery,
} from '@/lib/pohlady/vymery'
import { useObchod, useRozpocet, useVysledok } from '@/lib/store/react'
import { KartaVymery } from './KartaVymery'
import { PridanieVymery } from './PridanieVymery'

/** Výmera je na zákazke, nie na module – `zapisBunku` kód modulu pri kľúči `v:` nepoužije. */
const VYMERA_ZAKAZKY = ''

const JEDNOTKY_VYMERY: readonly string[] = ['m2', 'm', 'bm']

/**
 * Návrat do konfigurátora z adresy (`TRASY.vymeryZKonfiguratora`): modul, položka a jednotka novej výmery. Neznámy
 * modul = bez návratu (stránka sa správa ako z navigácie).
 */
function navratZAdresy(
  p: URLSearchParams | null,
): { kod: string; nazov: string; cislo: number; polozka: string | null; zostava: string | null; mj: JednotkaVymery | undefined } | null {
  const m = modulPodlaKodu(p?.get('z') ?? '')
  if (!m) return null
  const mj = p?.get('mj') ?? ''
  return {
    kod: m.kod,
    nazov: m.nazov,
    cislo: m.cislo,
    polozka: p?.get('polozka') || null,
    zostava: p?.get('zostava') || null,
    mj: JEDNOTKY_VYMERY.includes(mj) ? (mj as JednotkaVymery) : undefined,
  }
}

/**
 * Výmery zákazky (Main:211–254, rozbor §3.5): karty zadaných a odvodených výmer z obchodu rozpočtu. Zmena hodnoty
 * je tá istá operácia `vymera.uprav` ako čip v konfigurátore (Späť Ctrl Z aj tu), naviazaná položka otvorí svoj modul
 * na riadku (`jumpTo`, R52). Nad rámec dizajnu (R10, R42): pridanie a odstránenie výmery, úprava výrazu, stav ukladania.
 * Z konfigurátora („Výmery zákazky“ / „Pridať výmeru“ pri položke) má stránka tlačidlo späť na tú istú položku
 * s otvoreným výberom „z výmery“ a formulár novej výmery je hneď otvorený s jednotkou položky.
 */
export function VymeryZakazky() {
  const obchod = useObchod()
  const { skocNaPolozku } = useSkokVModule()
  const router = useRouter()
  const zakazka = useUdajeShellu().zakazka
  const rozpocet = useRozpocet((s) => s.rozpocet)
  const upravy = useRozpocet((s) => s.rezim === 'uprava')
  const vysledok = useVysledok((v) => v)
  const karty = useMemo(() => pohladVymer(rozpocet, vysledok), [rozpocet, vysledok])
  const { ref } = useNabehStranky<HTMLDivElement>()
  useKlavesyHistorie()
  const navrat = navratZAdresy(useSearchParams())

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
  const otvorPolozku = (p: PolozkaVymery) => skocNaPolozku(p.modul, p.id)

  return (
    <div ref={ref}>
      {navrat && (
        <div className="mb-5">
          {navrat.zostava ? (
            <button
              type="button"
              data-rz="spat-do-konfiguratora"
              onClick={() => {
                // panel zostavy sa otvorí znova (žiadosť prevezme konfigurátor po otvorení)
                if (!poziadajModul(navrat.kod, { druh: 'zostava', id: navrat.zostava as string })) router.push(TRASY.modul(navrat.kod), { scroll: false })
              }}
              className="flex h-11 items-center gap-2 rounded-2xl bg-card px-3.5 text-sm font-medium elev-card"
            >
              <Icon name="spat" />
              Späť do konfigurátora {cisloNaDveMiesta(navrat.cislo)} {navrat.nazov}
            </button>
          ) : navrat.polozka ? (
            <button
              type="button"
              data-rz="spat-do-konfiguratora"
              onClick={() => skocNaPolozku(navrat.kod, navrat.polozka as string, { vymery: true })}
              className="flex h-11 items-center gap-2 rounded-2xl bg-card px-3.5 text-sm font-medium elev-card"
            >
              <Icon name="spat" />
              Späť do konfigurátora {cisloNaDveMiesta(navrat.cislo)} {navrat.nazov}
            </button>
          ) : (
            <Link
              href={TRASY.modul(navrat.kod)}
              scroll={false}
              data-rz="spat-do-konfiguratora"
              className="inline-flex h-11 items-center gap-2 rounded-2xl bg-card px-3.5 text-sm font-medium elev-card"
            >
              <Icon name="spat" />
              Späť do konfigurátora {cisloNaDveMiesta(navrat.cislo)} {navrat.nazov}
            </Link>
          )}
        </div>
      )}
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
            onHodnota={(text) => zapis(zapisBunku(obchod.stav().rozpocet, VYMERA_ZAKAZKY, `v:${k.kod}`, text))}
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
      {upravy && (
        <PridanieVymery mjNaZaciatku={navrat?.mj} cipy={cipyNaVlozenie(rozpocet, null)} onPridaj={(v) => vykonaj((r) => navrhNovejVymery(r, v))} />
      )}
    </div>
  )
}
