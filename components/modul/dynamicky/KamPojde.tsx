'use client'

import { useId } from 'react'
import { cx } from '@/components/ui/cx'
import { DOPLNOK_CIPU } from '@/components/ui/Volba'
import type { Dlazdica, Vyskyt } from '@/lib/kalkulacia/konfigurator/typy'
import { pridajMiestnosti, prepniMiestnost } from '@/lib/konfigurator/dynamicky/akcie'
import { cipyKamPojde, malym, navrhyKarty, vetaPresunu, type CipKamPojde } from '@/lib/konfigurator/dynamicky/pohlad'
import { useDynamicky } from './KontextDynamicky'
import { CipPrepinaca, RiadokEditora } from './ParameterVolby'

/** „A, B a C“. */
const zoznam = (casti: readonly string[]) => (casti.length <= 1 ? (casti[0] ?? '') : `${casti.slice(0, -1).join(', ')} a ${casti.at(-1)}`)

/**
 * „Kam pôjde“ (docs/KONFIGURATOR-PODLAHA.md §5 `KamPojde`): čipy všetkých miestností zákazky s plochou (`aria-pressed`);
 * miestnosť inej voľby tej istej skupiny miestností je tlmená s jej krátkym menom („Kuchyňa · vinyl“) a ťuk ju presunie
 * (`prepniMiestnost` – oznam „Kuchyňa: Vinyl SPC, klik → Laminát HOME Classic“ s Vrátiť – kolo k21 C3). Bez miestnosti tichá veta.
 * Pod čipmi „Naraz:“ – tiché čipy návrhov s počtom („Izby · 3“) – `pridajMiestnosti` (iba pridáva, presunie z iných
 * podláh). Komponent nič nepočíta – plochy a návrhy sú z pohľadu.
 */
export function KamPojde({ dl, vyskyt, nazovVolby, popis = 'Kam pôjde', veta }: { dl: Dlazdica; vyskyt: Vyskyt; nazovVolby: string; popis?: string; veta?: string }) {
  const { z, definicia, konfig, zmen, upravy } = useDynamicky()
  const id = useId()
  const cipy = cipyKamPojde(z, dl, vyskyt)
  const navrhy = navrhyKarty(z, dl, vyskyt)
  const bezMiestnosti = vyskyt.vlastne === null && !cipy.some((c) => c.vybrana)
  const fokusCipu = (kod: string) => `[data-rz="vyskyt"][data-vyskyt="${CSS.escape(vyskyt.id)}"] [data-rz="kam-miestnost"][data-kod="${CSS.escape(kod)}"]`

  const klik = (c: CipKamPojde) => {
    const p = prepniMiestnost(definicia, konfig, dl.id, vyskyt.id, c.kod)
    zmen(p.konfig, p.presun && c.inde ? { oznam: `${c.nazov}: ${vetaPresunu(c.inde.nazov, nazovVolby)}`, fokus: fokusCipu(c.kod) } : undefined)
  }

  if (z.miestnosti.length === 0)
    return (
      <RiadokEditora popis={popis} rz="kam-pojde">
        <p className="text-[13px] text-ink-2 md:pt-2.5" data-rz="kam-pojde-veta">
          Zákazka zatiaľ nemá miestnosti – pridajte ich cez „Upraviť miestnosti“.
        </p>
      </RiadokEditora>
    )

  return (
    <RiadokEditora popis={popis} skupina rz="kam-pojde">
      {cipy.map((c) => (
        <CipPrepinaca
          key={c.kod}
          kod={c.kod}
          zapnuty={c.vybrana}
          inde={c.inde !== null}
          disabled={!upravy}
          title={c.inde ? `Teraz: ${c.inde.nazov} – ťuknutím ju presuniete sem` : undefined}
          onClick={() => klik(c)}
          rz="kam-miestnost"
        >
          <span aria-hidden="true">{c.nazov}</span>{' '}
          <span aria-hidden="true" className={cx(DOPLNOK_CIPU, c.vybrana && 'text-accent-ink')}>
            {c.doplnok}
          </span>
          <span className="sr-only">{c.nazovPristupny}</span>
        </CipPrepinaca>
      ))}
      {bezMiestnosti && (
        <p className="basis-full text-[13px] text-ink-2" data-rz="kam-pojde-veta">
          {veta ?? `Ťuknite na miestnosti, kam ${malym(dl.nazov)} pôjde.`}
        </p>
      )}
      {navrhy.length > 0 && upravy && (
        <div role="group" aria-labelledby={`${id}-naraz`} className="mt-1 flex basis-full flex-wrap items-center gap-1.5" data-rz="naraz">
          <span id={`${id}-naraz`} className="mr-0.5 text-[12.5px] font-bold text-ink-2">
            Naraz:
          </span>
          {navrhy.map((n) => (
            <CipPrepinaca
              key={n.id}
              zapnuty={n.zapnuty}
              ticho
              onClick={() => {
                const r = pridajMiestnosti(definicia, konfig, dl.id, vyskyt.id, n.kody)
                const mena = new Map(z.miestnosti.map((m) => [m.kod, m.nazov]))
                const odkial = (x: (typeof r.presunute)[number]) => {
                  const cip = cipy.find((c) => c.kod === x.kod)
                  return cip?.inde?.nazov ?? ''
                }
                const oznam =
                  r.presunute.length === 0
                    ? undefined
                    : r.presunute.length === 1
                      ? `${mena.get(r.presunute[0]!.kod) ?? ''}: ${vetaPresunu(odkial(r.presunute[0]!), nazovVolby)}`
                      : `Presunuté do ${nazovVolby}: ${zoznam(r.presunute.map((x) => mena.get(x.kod) ?? x.kod))}`
                zmen(r.konfig, oznam ? { oznam, fokus: `[data-rz="vyskyt"][data-vyskyt="${CSS.escape(vyskyt.id)}"] [data-rz="naraz-navrh"][data-kod="${CSS.escape(n.id)}"]` } : undefined)
              }}
              rz="naraz-navrh"
              kod={n.id}
            >
              {n.text}
            </CipPrepinaca>
          ))}
        </div>
      )}
    </RiadokEditora>
  )
}
