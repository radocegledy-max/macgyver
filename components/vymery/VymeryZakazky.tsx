'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useId, useMemo } from 'react'
import { useKlavesyHistorie } from '@/components/modul/useKlavesyHistorie'
import { useSkokVModule } from '@/components/modul/useSkokVModule'
import { useMiestnostiZakazky } from '@/components/miestnosti/useMiestnostiZakazky'
import { Stranka } from '@/components/ram/Stranka'
import { useKonfiguratoryZakazky } from '@/components/shell/KonfiguratoryZakazky'
import { useUdajeShellu } from '@/components/shell/ShellProvider'
import { HlavickaObrazovky } from '@/components/ui/HlavickaObrazovky'
import { Icon } from '@/components/ui/Icon'
import { Rozbalenie } from '@/components/ui/Rozbalenie'
import { TichyBlok } from '@/components/ui/TichyBlok'
import { HlaskyUkladania } from '@/components/vyber-konfiguratorov/HlaskyUkladania'
import { RiadokStavu } from '@/components/ui/RiadokStavu'
import { TlacidloNovejVerzie, TlacidloNovsejVerzie, useNovaVerzia } from '@/components/zakazky/NovaVerzia'
import type { SablonaMiestnosti } from '@/lib/kalkulacia/konfigurator'
import { poziadajModul } from '@/lib/konfigurator/skoky'
import { TRASY } from '@/lib/moduly'
import { zapisBunku } from '@/lib/operacie'
import {
  bezneVymeryKroku,
  navratZAdresy,
  navrhBeznejVymery,
  pohladVymer,
  poliaVymer,
  textNavratu,
  vetaIbaNaCitanieVymer,
  type NavratDoKonfiguratora,
  type PoleVymery,
} from '@/lib/pohlady/vymery'
import { useObchod, useRozpocet, useVysledok } from '@/lib/store/react'
import type { BeznaVymera } from '@/lib/zostavy/typy'
import { MiestnostiZakazky } from './MiestnostiZakazky'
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

/** Veta pod otázkou kroku 2 s boxom „Ďalšie výmery“ (miestnosti pre dynamické konfigurátory, výmery pre ostatné). */
export const VETA_KROKU_2 = 'Zadajte miestnosti – konfigurátory z nich vypočítajú plochy. Ostatné výmery sú nepovinné, množstvá sa z nich predvyplnia a doplniť ich môžete aj neskôr.'

/** Veta pod otázkou kroku 2 bez boxu „Ďalšie výmery“ (zákazka potrebuje iba miestnosti). */
export const VETA_KROKU_2_IBA_MIESTNOSTI = 'Zadajte miestnosti – konfigurátory z nich vypočítajú plochy. Zmeniť a doplniť ich môžete kedykoľvek.'

/**
 * Krok 2 zákazky – Výmery (Vzhľad B §4.3, Koncept 3 §4.3, docs/KONFIGURATOR-DYNAMICKY.md §6.4) na troch úrovniach:
 * - otázka „Aké sú miestnosti a výmery?“, jedna veta a **box Miestnosti** (`MiestnostiZakazky` – miestnosti zákazky s rozmermi,
 *   z ktorých konfigurátory s definíciou počítajú plochy; zmena prepočíta ich riadky, pridanie a odobratie má oznam
 *   s Vrátiť v spodnej lište);
 * - pod ním **box „Ďalšie výmery“** s poľami zadaných výmer zákazky pre konfigurátory bez definície (mriežka 2 – 3
 *   stĺpcov, pole = číslo + jednotka v rámiku) a pod nimi odvodené výmery ako tichý výsledok; zákazka, ktorá má iba
 *   bežné výmery firmy (aj prázdna), dostane prázdne polia iba tých bežných výmer, ktoré potrebuje zapnutý konfigurátor
 *   bez definície (`bezneVymeryKroku` – ten istý zoznam ide do `navrhBeznejVymery`) – výmera vznikne až vyplnením
 *   hodnoty, s kódom bežnej výmery (sadnú na ňu väzby cenníka a zostáv). Bez jediného poľa a odvodenej výmery box nie
 *   je (zákazka iba s dynamickými konfigurátormi) a veta pod otázkou hovorí iba o miestnostiach;
 * - pod boxom rozbalenie „Viac výmer a úpravy“ (stav v adrese `?vsetky=1`): všetky výmery v tabuľke, naviazané položky,
 *   pridanie, premenovanie, editor výrazu a odstránenie výmery.
 * Z konfigurátora (`TRASY.vymeryZKonfiguratora`) je hore jeden box „Späť do konfigurátora … – k položke …“ a Späť
 * v spodnej lište vedie tam isto; hlavné tlačidlo lišty je **Ďalej: Skladanie**. Zmena hodnoty je operácia
 * `vymera.uprav` / `vymera.pridaj` (Vrátiť zmenu, Ctrl Z). Čitateľ, odoslaná a staršia verzia: iba na čítanie s jednou
 * vetou prečo; pri odoslanej s „Vytvoriť novú verziu“ (kolo k20 B4).
 */
export function VymeryZakazky({ bezne, sablona }: { bezne: readonly BeznaVymera[]; sablona: SablonaMiestnosti[] }) {
  const obchod = useObchod()
  const rozpocet = useRozpocet((s) => s.rozpocet)
  const rezim = useRozpocet((s) => s.rezim)
  const upravy = rezim === 'uprava'
  const nova = useNovaVerzia()
  // Čitateľ v odoslanej verzii: veta bez „Zmeny urobte v novej verzii“ (kolo k21 C5); staršia verzia s odkazom na
  // najnovšiu (kolo k22 A2)
  const zakazkaShellu = useUdajeShellu().zakazka
  const veta = vetaIbaNaCitanieVymer(rezim, zakazkaShellu?.lenCitanie === true, zakazkaShellu?.novsia !== undefined)
  const vysledok = useVysledok((v) => v)
  // definície zákazky z rámu (jediná cesta na klienta) – ktoré konfigurátory sú dynamické a počítajú z miestností
  const konfiguratory = useKonfiguratoryZakazky()
  const bezneKroku = useMemo(() => (upravy ? bezneVymeryKroku(bezne, rozpocet, konfiguratory) : []), [bezne, rozpocet, konfiguratory, upravy])
  const polia = useMemo(() => poliaVymer(rozpocet, vysledok, bezneKroku), [rozpocet, vysledok, bezneKroku])
  const odvodene = useMemo(() => pohladVymer(rozpocet, vysledok).filter((v) => v.odvodena), [rozpocet, vysledok])
  const maVymery = polia.length > 0 || odvodene.length > 0
  const parametre = useSearchParams()
  const cesta = usePathname()
  const navrat = navratZAdresy(parametre)
  const spatDoKonfiguratora = useNavratDoKonfiguratora(navrat)
  const vsetky = parametre.get(PARAMETER_VSETKY) === '1'
  const id = useId()
  // zmena miestností prepočíta všetky konfigurátory s voľbami
  const miestnosti = useMiestnostiZakazky(konfiguratory.definicie)
  useKlavesyHistorie()

  const zapisHodnotu = (p: PoleVymery, text: string) => {
    const r = obchod.stav().rozpocet
    if (p.bezna) {
      const z = navrhBeznejVymery(r, p.bezna, text, bezneKroku)
      if (z.ok && z.operacie.length > 0) obchod.vykonaj(z.operacie)
      return
    }
    const operacie = zapisBunku(r, VYMERA_ZAKAZKY, `v:${p.kod}`, text)
    if (operacie.length > 0) obchod.vykonaj(operacie)
  }

  const prepniVsetky = (otvorit: boolean) => {
    const p = new URLSearchParams(window.location.search)
    if (otvorit) p.set(PARAMETER_VSETKY, '1')
    else p.delete(PARAMETER_VSETKY)
    const q = p.toString()
    window.history.replaceState(null, '', `${cesta}${q ? `?${q}` : ''}`)
  }

  return (
    <>
      <Stranka data-rz="vymery" data-rezim={rezim}>
        <HlavickaObrazovky nadpis="Aké sú miestnosti a výmery?" popis={maVymery ? VETA_KROKU_2 : VETA_KROKU_2_IBA_MIESTNOSTI} />
        {navrat && spatDoKonfiguratora && (
          <button
            type="button"
            data-rz="spat-do-konfiguratora"
            onClick={spatDoKonfiguratora}
            className="mt-5 flex min-h-11 w-full items-center gap-3.5 rounded-card bg-card py-3 pl-4 pr-3 text-left font-bold text-ink ramik transition-colors duration-150 hover:bg-pas"
          >
            <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent-ink">
              <Icon name="spat" size={18} />
            </span>
            <span className="min-w-0">{textNavratu(navrat, rozpocet)}</span>
          </button>
        )}
        {veta && (
          <TichyBlok className="mt-5 flex flex-wrap items-center gap-x-3.5 gap-y-2">
            <p data-rz="iba-na-citanie" className="min-w-0 flex-[1_1_320px] text-sm font-medium text-ink-2">
              {veta}
            </p>
            {/* odoslaná verzia: ten istý čin ako v Ponuke (kolo k20 B4) */}
            {rezim === 'zamknute' && <TlacidloNovejVerzie nova={nova} />}
            <TlacidloNovsejVerzie />
          </TichyBlok>
        )}
        <RiadokStavu hlasenie={nova.hlasenie} />
        <HlaskyUkladania />
        <MiestnostiZakazky sablona={sablona} upravy={upravy} onZmena={miestnosti.zmen} />
        {maVymery && <MriezkaVymer polia={polia} odvodene={odvodene} upravy={upravy} onHodnota={zapisHodnotu} nadpis="Ďalšie výmery" />}
        <Rozbalenie
          nazov="Viac výmer a úpravy"
          rz="viac-vymer"
          otvorene={vsetky}
          onPrepni={prepniVsetky}
          className="mt-5"
        >
          <VsetkyVymery
            id={`${id}-vsetky`}
            upravy={upravy}
            mjNovej={navrat?.mj}
            onOdstranena={() => requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-rz="viac-vymer"] > button')?.focus())}
          />
        </Rozbalenie>
      </Stranka>
      <SpodnaListaVymer spatDoKonfiguratora={spatDoKonfiguratora} oznam={miestnosti.oznam} />
    </>
  )
}
