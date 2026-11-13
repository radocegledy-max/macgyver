'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useId, useMemo, useRef } from 'react'
import { useKlavesyHistorie } from '@/components/modul/useKlavesyHistorie'
import { useSkokVModule } from '@/components/modul/useSkokVModule'
import { Stranka } from '@/components/ram/Stranka'
import { cx } from '@/components/ui/cx'
import { HlavickaObrazovky } from '@/components/ui/HlavickaObrazovky'
import { Icon } from '@/components/ui/Icon'
import { HlaskyUkladania } from '@/components/vyber-konfiguratorov/HlaskyUkladania'
import { poziadajModul } from '@/lib/konfigurator/skoky'
import { TRASY } from '@/lib/moduly'
import { zapisBunku } from '@/lib/operacie'
import { navratZAdresy, navrhBeznejVymery, poliaVymer, textNavratu, vetaIbaNaCitanieVymer, type NavratDoKonfiguratora, type PoleVymery } from '@/lib/pohlady/vymery'
import { useObchod, useRozpocet, useVysledok } from '@/lib/store/react'
import type { BeznaVymera } from '@/lib/zostavy/typy'
import { MriezkaVymer } from './MriezkaVymer'
import { SpodnaListaVymer } from './SpodnaListaVymer'
import { VsetkyVymery } from './VsetkyVymery'

/** Výmera je na zákazke, nie na module – `zapisBunku` kód modulu pri kľúči `v:` nepoužije. */
const VYMERA_ZAKAZKY = ''

/** Parameter adresy rozbaleného „Viac výmer a úpravy“ (dá sa naň odkázať, ostane po obnovení stránky). */
const PARAMETER_VSETKY = 'vsetky'

/** Návrat do konfigurátora: na položku s výberom „z výmery“, do znova otvoreného panela zostavy, inak do konfigurátora. */
export function useNavratDoKonfiguratora(navrat: NavratDoKonfiguratora | null): (() => void) | null {
  const { skocNaPolozku } = useSkokVModule()
  const router = useRouter()
  if (!navrat) return null
  return () => {
    if (navrat.zostava) {
      // panel zostavy sa otvorí znova (žiadosť prevezme konfigurátor po otvorení)
      if (!poziadajModul(navrat.kod, { druh: 'zostava', id: navrat.zostava })) router.push(TRASY.modul(navrat.kod), { scroll: false })
    } else if (navrat.polozka) {
      skocNaPolozku(navrat.kod, navrat.polozka, { vymery: true })
    } else {
      router.push(TRASY.modul(navrat.kod), { scroll: false })
    }
  }
}

/**
 * Krok 2 zákazky – Výmery (Koncept 3 §4.3, predloha `jeVymery`) na dvoch úrovniach:
 * - predvolene otázka „Aké sú výmery bytu?“, jedna veta a jednoduchá mriežka polí zadaných výmer zákazky; zákazka,
 *   ktorá má iba bežné výmery firmy (aj prázdna), dostane polia všetkých bežných výmer – výmera vznikne až vyplnením
 *   hodnoty, s kódom bežnej výmery (sadnú na ňu väzby cenníka a zostáv);
 * - pod poľami tichý rozbaľovač „Viac výmer a úpravy“ (stav v adrese `?vsetky=1`): odvodené výmery, naviazané položky,
 *   pridanie, premenovanie a odstránenie výmery.
 * Z konfigurátora (`TRASY.vymeryZKonfiguratora`) je hore jeden tichý blok „Späť do konfigurátora … – k položke …“ a Späť
 * v spodnej lište vedie tam isto. Zmena hodnoty je operácia `vymera.uprav` / `vymera.pridaj` (Vrátiť zmenu, Ctrl Z).
 * Čitateľ, odoslaná a staršia verzia: iba na čítanie s jednou vetou prečo.
 */
export function VymeryZakazky({ bezne }: { bezne: readonly BeznaVymera[] }) {
  const obchod = useObchod()
  const rozpocet = useRozpocet((s) => s.rozpocet)
  const rezim = useRozpocet((s) => s.rezim)
  const upravy = rezim === 'uprava'
  const veta = vetaIbaNaCitanieVymer(rezim)
  const vysledok = useVysledok((v) => v)
  const polia = useMemo(() => poliaVymer(rozpocet, vysledok, upravy ? bezne : []), [rozpocet, vysledok, bezne, upravy])
  const parametre = useSearchParams()
  const cesta = usePathname()
  const navrat = navratZAdresy(parametre)
  const spatDoKonfiguratora = useNavratDoKonfiguratora(navrat)
  const vsetky = parametre.get(PARAMETER_VSETKY) === '1'
  const id = useId()
  const prepinac = useRef<HTMLButtonElement>(null)
  useKlavesyHistorie()

  const zapisHodnotu = (p: PoleVymery, text: string) => {
    const r = obchod.stav().rozpocet
    if (p.bezna) {
      const z = navrhBeznejVymery(r, p.bezna, text, bezne)
      if (z.ok && z.operacie.length > 0) obchod.vykonaj(z.operacie)
      return
    }
    const operacie = zapisBunku(r, VYMERA_ZAKAZKY, `v:${p.kod}`, text)
    if (operacie.length > 0) obchod.vykonaj(operacie)
  }

  const prepniVsetky = () => {
    const p = new URLSearchParams(window.location.search)
    if (vsetky) p.delete(PARAMETER_VSETKY)
    else p.set(PARAMETER_VSETKY, '1')
    const q = p.toString()
    window.history.replaceState(null, '', `${cesta}${q ? `?${q}` : ''}`)
  }

  return (
    <>
      <Stranka data-rz="vymery" data-rezim={rezim}>
        {navrat && spatDoKonfiguratora && (
          <button
            type="button"
            data-rz="spat-do-konfiguratora"
            onClick={spatDoKonfiguratora}
            className="mb-6 flex min-h-11 w-full items-center gap-2 rounded-card bg-card-2 px-[18px] py-3 text-left text-[15px] font-semibold text-ink transition-colors duration-150 hover:bg-card-3"
          >
            <Icon name="spat" size={18} className="shrink-0 text-ink-2" />
            <span className="min-w-0">{textNavratu(navrat, rozpocet)}</span>
          </button>
        )}
        <HlavickaObrazovky nadpis="Aké sú výmery bytu?" popis="Nepovinné. Množstvá sa z nich predvyplnia a doplniť ich môžete aj neskôr." />
        {veta && (
          <p data-rz="iba-na-citanie" className="mt-3 text-sm font-medium text-ink-2">
            {veta}
          </p>
        )}
        <HlaskyUkladania />
        {polia.length > 0 ? (
          <MriezkaVymer polia={polia} upravy={upravy} onHodnota={zapisHodnotu} />
        ) : (
          <p className="mt-7 text-ink-2">{rozpocet.vymery.length === 0 ? 'Zákazka zatiaľ nemá žiadne výmery.' : 'Zákazka má iba odvodené výmery – sú vo „Viac výmer a úpravy“.'}</p>
        )}
        {/* rozbaľovač ako nadpis časti (vzor „disclosure“) – riadky výmer pod ním majú nadpisy h3 */}
        <h2 className="-ml-2 mt-8">
          <button
            ref={prepinac}
            type="button"
            data-rz="viac-vymer"
            onClick={prepniVsetky}
            aria-expanded={vsetky}
            aria-controls={`${id}-vsetky`}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-[15px] font-semibold text-ink-2 transition-colors duration-150 hover:bg-card-2 hover:text-ink"
          >
            Viac výmer a úpravy
            <Icon name="dole" size={18} className={cx('transition-transform duration-200 motion-reduce:transition-none', vsetky && 'rotate-180')} />
          </button>
        </h2>
        {vsetky && (
          <VsetkyVymery
            id={`${id}-vsetky`}
            upravy={upravy}
            mjNovej={navrat?.mj}
            onOdstranena={() => requestAnimationFrame(() => prepinac.current?.focus())}
          />
        )}
      </Stranka>
      <SpodnaListaVymer spatDoKonfiguratora={spatDoKonfiguratora} />
    </>
  )
}
