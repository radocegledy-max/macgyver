'use client'

import { cx } from '@/components/ui/cx'
import { DOPLNOK_CIPU } from '@/components/ui/Volba'
import { parseNum } from '@/lib/kalkulacia'
import type { Dlazdica, Vyskyt, VysledokVyskytu } from '@/lib/kalkulacia/konfigurator/typy'
import { nastavVlastneMnozstvo, prepniPlochu } from '@/lib/konfigurator/dynamicky/akcie'
import { cipyPloch, doPolaMnozstva, vetaPresunu, vetyPloch, type CipPlochy } from '@/lib/konfigurator/dynamicky/pohlad'
import { vRozsahu } from '@/lib/operacie/cisla'
import { useDynamicky } from './KontextDynamicky'
import { CipPrepinaca, RiadokEditora } from './ParameterVolby'
import { PoleCisla } from './PoleCisla'

/**
 * „Na ktoré plochy“ (docs/KONFIGURATOR-SANITA.md §2.1 krok 1, kolo k17 U1): čipy plôch práce iného konfigurátora
 * (`aria-pressed`, „60 × 60 · Kúpeľňa, WC · 5,67 m²“); plocha iného výrobku tej istej dlaždice je tlmená s jeho menom
 * a ťuk ju presunie (`prepniPlochu` – oznam „…: Iná dlažba → Dlažba 60 × 60“ s Vrátiť – kolo k21 C3). Tiché vety: čo ťuknúť,
 * zaniknuté plochy, chýbajúce rozmery. Bez plôch (zdroj vypnutý alebo bez práce) alebo so zadanými m² pole m²
 * (`nastavVlastneMnozstvo` – rezerva a balenia platia ďalej). Komponent nič nepočíta – plochy sú z pohľadu.
 */
export function NaKtorePlochy({ dl, vyskyt, vysledok, nazovVolby }: { dl: Dlazdica; vyskyt: Vyskyt; vysledok: VysledokVyskytu; nazovVolby: string }) {
  const { z, konfig, zmen, upravy } = useDynamicky()
  const cipy = cipyPloch(z, dl, vyskyt)
  const vety = vetyPloch(z, dl, vyskyt, vysledok, nazovVolby)
  const fokusCipu = (plocha: string) => `[data-rz="vyskyt"][data-vyskyt="${CSS.escape(vyskyt.id)}"] [data-rz="plocha"][data-kod="${CSS.escape(plocha)}"]`
  const klik = (c: CipPlochy) => {
    const p = prepniPlochu(konfig, dl.id, vyskyt.id, c.plocha)
    zmen(p.konfig, p.presun && c.inde ? { oznam: `${c.text}: ${vetaPresunu(c.inde.nazov, nazovVolby)}`, fokus: fokusCipu(c.plocha) } : undefined)
  }
  return (
    <RiadokEditora popis="Na ktoré plochy" skupina={cipy.length > 0} rz="na-ktore-plochy">
      {cipy.map((c) => (
        <CipPrepinaca
          key={c.plocha}
          kod={c.plocha}
          zapnuty={c.vybrana}
          inde={c.inde !== null}
          disabled={!upravy}
          title={c.inde ? `Teraz: ${c.inde.nazov} – ťuknutím ju presuniete sem` : undefined}
          onClick={() => klik(c)}
          rz="plocha"
          className="max-md:whitespace-normal max-md:text-left"
        >
          <span aria-hidden="true">{c.text}</span>{' '}
          <span aria-hidden="true" className={cx(DOPLNOK_CIPU, c.vybrana && 'text-accent-ink')}>
            {c.doplnok}
          </span>
          <span className="sr-only">{c.nazovPristupny}</span>
        </CipPrepinaca>
      ))}
      {[vety.vybrat, vety.zanikle, vety.rozmer].map((v) =>
        v ? (
          <p key={v} className={cx('text-[13px] text-ink-2', cipy.length > 0 ? 'basis-full' : 'md:pt-2.5')} data-rz="veta-ploch">
            {v}
          </p>
        ) : null,
      )}
      {vety.pole !== null && (
        <div className={cx('flex flex-wrap items-center gap-2', cipy.length > 0 ? 'mt-1 basis-full' : 'md:pt-1.5')} data-rz="vlastne-m2">
          <span className="text-[13px] text-ink-2">{vety.pole}</span>
          <PoleCisla
            hodnota={vyskyt.vlastne === null ? '' : doPolaMnozstva(vyskyt.vlastne)}
            placeholder="0"
            onPotvrd={(t) => {
              const q = parseNum(t)
              if (q !== null && vRozsahu(q, 'mnozstvo')) zmen(nastavVlastneMnozstvo(konfig, dl.id, vyskyt.id, q))
            }}
            jednotka={vysledok.mj}
            nazov={`Koľko ${vysledok.mj} sa kúpi – ${nazovVolby}`}
            sirka="w-[84px]"
            kluc={`m2:${vyskyt.id}`}
            disabled={!upravy}
            rz="pole-m2"
          />
        </div>
      )}
    </RiadokEditora>
  )
}
