'use client'

import Link from 'next/link'
import { useId, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { NADPIS_BLOKU } from '@/components/ui/Nadpisy'
import { TRASY } from '@/lib/moduly'
import { suhrnMiestnosti } from '@/lib/konfigurator/dynamicky/pohlad'
import { operacieKonfiguratora } from '@/lib/konfigurator/dynamicky/zosuladenie'
import type { Operacia } from '@/lib/operacie'
import { useObchod } from '@/lib/store/react'
import { EditorMiestnostiDocasny as EditorMiestnosti } from './EditorMiestnostiDocasny'
import { useDynamicky } from './KontextDynamicky'

/**
 * Pás miestností konfigurátora (predloha `#mi`): zbalený súhrn „7 miestností · **68,4 m²** podlahy · **195 m²** stien“
 * so štítkami miestností a „Upraviť miestnosti“ / „Hotovo“, ktoré rozbalí editor miestností (ten istý ako v kroku 2,
 * §6.4). Každá zmena je dávka `operacieKonfiguratora({ miestnosti })` – prepočíta všetky konfigurátory. Zákazka bez
 * miestností: veta, odkaz na krok 2 a pridanie priamo tu.
 */
export function PasMiestnosti() {
  const obchod = useObchod()
  const { z, upravy, data, vykonajSOznamom } = useDynamicky()
  const id = useId()
  const [otvorene, setOtvorene] = useState(false)
  const suhrn = suhrnMiestnosti(z.miestnosti, z.vypocet)
  const bez = z.miestnosti.length === 0

  const onZmena = (ops: Operacia[], znacka?: string) => {
    const r = obchod.stav().rozpocet
    const davka = operacieKonfiguratora(r, data.definicie, { miestnosti: ops }, () => globalThis.crypto.randomUUID())
    const op = ops[0]
    let oznam: string | undefined
    if (op?.typ === 'miestnost.odstran') oznam = `Odobratá miestnosť: ${r.miestnosti.find((m) => m.kod === op.kod)?.nazov ?? op.kod}`
    else if (op?.typ === 'miestnost.pridaj') oznam = `Pridaná miestnosť: ${op.miestnost.nazov}`
    vykonajSOznamom(davka, { ...(znacka ? { znacka } : {}), ...(oznam ? { oznam } : {}) })
  }

  return (
    <section aria-labelledby={`${id}-n`} className="rounded-card bg-card p-4 ramik" data-rz="pas-miestnosti">
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5">
        <h2 id={`${id}-n`} className={NADPIS_BLOKU}>
          Miestnosti
        </h2>
        {!bez && (
          <span className="text-[13px] text-ink-2 num [&_b]:font-bold [&_b]:text-ink" data-rz="suhrn-miestnosti">
            {suhrn.pocet} · <b>{suhrn.podlaha}</b> podlahy · <b>{suhrn.steny}</b> stien
          </span>
        )}
        {upravy && (
          <Button variant="secondary" size="sm" className="ml-auto max-md:ml-0" aria-expanded={otvorene} aria-controls={`${id}-e`} onClick={() => setOtvorene((o) => !o)} data-rz="upravit-miestnosti">
            {otvorene ? 'Hotovo' : bez ? 'Pridať miestnosti' : 'Upraviť miestnosti'}
          </Button>
        )}
      </div>
      <div id={`${id}-e`}>
        {otvorene ? (
          <EditorMiestnosti miestnosti={[...z.miestnosti]} vypocet={z.vypocet} sablona={data.konfigurator.sablonaMiestnosti} upravy={upravy} onZmena={onZmena} />
        ) : bez ? (
          <p className="mt-2 text-[13px] text-ink-2" data-rz="bez-miestnosti">
            Zákazka zatiaľ nemá miestnosti – konfigurátor z nich počíta plochy.{' '}
            <Link href={TRASY.vymery} className="font-bold text-accent-ink underline-offset-2 hover:underline">
              Zadať miestnosti v kroku 2
            </Link>
          </p>
        ) : (
          <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Miestnosti zákazky">
            {suhrn.stitky.map((m) => (
              <li key={m.kod} className="inline-flex h-[30px] items-center gap-1.5 whitespace-nowrap rounded-full bg-pas px-2.5 text-[12.5px] text-ink-2 ramik num">
                {m.nazov} <b className="font-bold text-ink">{m.podlaha}</b>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
