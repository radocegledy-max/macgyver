'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useId, useMemo, useRef, useTransition } from 'react'
import { buttonClass } from '@/components/ui/Button'
import { Chip } from '@/components/ui/Chip'
import { PoleDatumu } from '@/components/ui/PoleDatumu'
import { cx } from '@/components/ui/cx'
import { HlavickaSpravy } from '@/components/sprava/HlavickaSpravy'
import { useNabehStranky } from '@/lib/anim/useNabehStranky'
import { TRASY } from '@/lib/moduly'
import { obrazovkaSpravy } from '@/lib/pohlady/sprava'
import type { FiltreHistorie, Strana, ZaznamHistorie } from '@/lib/sprava/typy'
import { HLAVICKA_STLPCOV, VYBER } from '../ciselniky/spolocne'
import { dostupneDruhy, riadokHistorie, textStrany, type RiadokHistorie } from './popisy'

/** Filter histórie v adrese (`?zakazka=…&kto=…&druh=…&od=…&do=…&strana=…`). */
export type VybranyFilter = { zakazka: string; kto: string; druh: string; od: string; do: string }

/** Stĺpce od 1 280 px: Kedy · Kto · Zákazka · Čo · Zmena. */
const STLPCE = 'xl:grid-cols-[156px_minmax(0,0.9fr)_minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,1.5fr)]'

/** Box poľa dátumu ako výbery filtra (biela karta s tieňom, 44 px). */
const DATUM = 'h-11 rounded-2xl bg-card pl-3 elev-card'

export type HistoriaZmienProps = {
  strana: Strana<ZaznamHistorie>
  filtre: FiltreHistorie
  /** mená entít (`entita:id` → názov) – dodávatelia, sekcie, miestnosti, položky cenníka na tejto strane */
  mena: Record<string, string>
  vybrane: VybranyFilter
}

/**
 * Správa · História zmien (Koncept 2 §4, iba Admin): AuditLog čitateľne – kedy, kto, zákazka, čo sa stalo
 * (ľudský popis, nie technický kľúč), pole a stará → nová hodnota. Filtre zákazka, používateľ, druh zmeny a obdobie
 * sú v adrese (server načíta stranu); stránkovanie Novšie / Staršie. Od 1 280 px stĺpce, pod tým karty.
 */
export function HistoriaZmien({ strana, filtre, mena, vybrane }: HistoriaZmienProps) {
  const id = useId()
  const router = useRouter()
  const cesta = usePathname()
  const [nacitava, startTransition] = useTransition()
  const { ref } = useNabehStranky<HTMLDivElement>()
  const riadky = useMemo(() => strana.polozky.map((z) => riadokHistorie(z, mena)), [strana.polozky, mena])
  const druhy = useMemo(() => dostupneDruhy(filtre.operacie), [filtre.operacie])
  const filtrovane = Object.values(vybrane).some(Boolean)

  // naposledy požadované filtre: dve zmeny tesne po sebe (Od, Tab, Do) – druhá nesmie vyjsť z adresy pred prvou,
  // kým server prvú ešte nevykreslil (inak by „Do“ zahodilo práve zadané „Od“)
  const pozadovane = useRef(vybrane)
  useEffect(() => {
    pozadovane.current = vybrane
  }, [vybrane])
  const adresa = (zmena: Partial<VybranyFilter>, novaStrana = 1, z: VybranyFilter = vybrane) => {
    const p = new URLSearchParams()
    for (const [k, v] of Object.entries({ ...z, ...zmena })) if (v) p.set(k, v)
    if (novaStrana > 1) p.set('strana', String(novaStrana))
    const q = p.toString()
    return q ? `${cesta}?${q}` : cesta
  }
  const zmen = (zmena: Partial<VybranyFilter>) => {
    const nova = adresa(zmena, 1, pozadovane.current)
    pozadovane.current = { ...pozadovane.current, ...zmena }
    startTransition(() => router.push(nova, { scroll: false }))
  }

  return (
    <div ref={ref}>
      <HlavickaSpravy
        obrazovka={obrazovkaSpravy('historia')}
        pod={
          <p className="mt-2 text-sm font-semibold" data-rz="pocet-zaznamov">
            {textStrany(strana)}
          </p>
        }
      />

      <form
        role="search"
        aria-label="Filter histórie"
        className="mt-8 flex flex-wrap items-end gap-3"
        onSubmit={(e) => e.preventDefault()}
        data-rz="filtre-historie"
      >
        <span className="flex min-w-0 flex-col gap-1 max-md:w-full">
          <label htmlFor={`${id}-zakazka`} className="text-xs text-ink-2">
            Zákazka
          </label>
          <select id={`${id}-zakazka`} value={vybrane.zakazka} onChange={(e) => zmen({ zakazka: e.currentTarget.value })} className={cx(VYBER, 'md:w-56')}>
            <option value="">Všetky zákazky</option>
            <option value="mimo">Mimo zákaziek (Správa)</option>
            {filtre.zakazky.map((z) => (
              <option key={z.id} value={z.id}>
                {z.cislo ? `${z.cislo} · ${z.nazov}` : z.nazov}
              </option>
            ))}
          </select>
        </span>
        <span className="flex min-w-0 flex-col gap-1 max-md:w-full">
          <label htmlFor={`${id}-kto`} className="text-xs text-ink-2">
            Kto
          </label>
          <select id={`${id}-kto`} value={vybrane.kto} onChange={(e) => zmen({ kto: e.currentTarget.value })} className={cx(VYBER, 'md:w-44')}>
            <option value="">Všetci</option>
            {filtre.pouzivatelia.map((p) => (
              <option key={p.id} value={p.id}>
                {p.meno}
              </option>
            ))}
          </select>
        </span>
        <span className="flex min-w-0 flex-col gap-1 max-md:w-full">
          <label htmlFor={`${id}-druh`} className="text-xs text-ink-2">
            Druh zmeny
          </label>
          <select id={`${id}-druh`} value={vybrane.druh} onChange={(e) => zmen({ druh: e.currentTarget.value })} className={cx(VYBER, 'md:w-56')}>
            <option value="">Všetky zmeny</option>
            {druhy.map((s) => (
              <optgroup key={s.skupina} label={s.skupina}>
                {s.druhy.map((d) => (
                  <option key={d.kluc} value={d.kluc}>
                    {d.nazov}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </span>
        <span className="flex gap-3 max-md:w-full">
          <span className="flex min-w-0 flex-1 flex-col gap-1">
            <label htmlFor={`${id}-od`} className="text-xs text-ink-2">
              Od
            </label>
            <PoleDatumu id={`${id}-od`} value={vybrane.od} max={vybrane.do || undefined} onChange={(od) => zmen({ od })} className={DATUM} triedaPola="text-sm font-medium" nazovKalendara="Vybrať začiatok obdobia v kalendári" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-1">
            <label htmlFor={`${id}-do`} className="text-xs text-ink-2">
              Do
            </label>
            <PoleDatumu id={`${id}-do`} value={vybrane.do} min={vybrane.od || undefined} onChange={(hodnota) => zmen({ do: hodnota })} className={DATUM} triedaPola="text-sm font-medium" nazovKalendara="Vybrať koniec obdobia v kalendári" />
          </span>
        </span>
        {filtrovane && (
          <Link href={cesta} scroll={false} className={buttonClass({ variant: 'link', size: 'tight' })}>
            Zrušiť filtre
          </Link>
        )}
      </form>

      <section
        aria-labelledby={`${id}-zoznam`}
        aria-busy={nacitava || undefined}
        className={cx('mt-4 rounded-3xl bg-card p-3 elev-card md:p-5', nacitava && 'opacity-60')}
        data-pcard
      >
        <h2 id={`${id}-zoznam`} className="sr-only">
          Záznamy histórie
        </h2>
        {riadky.length === 0 ? (
          <div role="status" className="px-2 py-6">
            <p className="text-sm font-semibold">{filtrovane ? 'Pre tento výber nie sú žiadne zmeny.' : 'Zatiaľ sa nič nezmenilo.'}</p>
            <p className="mt-1 text-sm text-ink-2">
              {filtrovane ? 'Skúste iné obdobie alebo zrušte niektorý filter.' : 'Každá zmena rozpočtu, cenníka a Správy sa tu objaví s menom a časom.'}
            </p>
          </div>
        ) : (
          <>
            <div aria-hidden="true" className={cx(HLAVICKA_STLPCOV, 'xl:grid', STLPCE)}>
              <span>Kedy</span>
              <span>Kto</span>
              <span>Zákazka</span>
              <span>Čo</span>
              <span>Zmena</span>
            </div>
            <ul aria-label="Zmeny">
              {riadky.map((r) => (
                <RiadokZmeny key={r.id} r={r} />
              ))}
            </ul>
          </>
        )}
      </section>

      {strana.pocetStran > 1 && (
        <nav aria-label="Stránkovanie histórie" className="mt-4 flex flex-wrap items-center gap-3">
          {strana.strana > 1 ? (
            <Link href={adresa({}, strana.strana - 1)} scroll={false} className={buttonClass({ variant: 'raised', size: 'md' })}>
              Novšie
            </Link>
          ) : (
            <span aria-hidden="true" className={buttonClass({ variant: 'raised', size: 'md', className: 'opacity-50' })}>
              Novšie
            </span>
          )}
          <span className="text-sm text-ink-2 num">
            Strana {strana.strana} z {strana.pocetStran}
          </span>
          {strana.strana < strana.pocetStran ? (
            <Link href={adresa({}, strana.strana + 1)} scroll={false} className={buttonClass({ variant: 'raised', size: 'md' })}>
              Staršie
            </Link>
          ) : (
            <span aria-hidden="true" className={buttonClass({ variant: 'raised', size: 'md', className: 'opacity-50' })}>
              Staršie
            </span>
          )}
        </nav>
      )}
    </div>
  )
}

function RiadokZmeny({ r }: { r: RiadokHistorie }) {
  return (
    <li data-zaznam={r.id} className="border-b border-line last:border-b-0">
      <div className={cx('grid grid-cols-1 gap-x-3 gap-y-1 rounded-xl px-2 py-3 xl:items-start xl:py-2.5', STLPCE)}>
        {/* pod 1 280 px: čo a zmena hore, kedy · kto · zákazka pod tým */}
        <span className="min-w-0 xl:col-start-4 xl:row-start-1">
          <span className="block text-sm font-semibold">{r.co}</span>
          {r.predmet && <span className="block text-[13px] text-ink-2 [overflow-wrap:anywhere]">{r.predmet}</span>}
        </span>
        <span className="min-w-0 text-sm xl:col-start-5 xl:row-start-1">
          {r.pole !== null && (
            <>
              <span className="block text-xs text-ink-2">{r.pole}</span>
              <span className="block [overflow-wrap:anywhere]">
                <span className="sr-only">z </span>
                <span className="text-ink-2">{r.stara}</span>
                <span aria-hidden="true" className="px-1.5 text-ink-3">
                  →
                </span>
                <span className="sr-only"> na </span>
                <span className="font-semibold">{r.nova}</span>
              </span>
            </>
          )}
        </span>
        <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-ink-2 xl:contents">
          <span className="whitespace-nowrap num xl:col-start-1 xl:row-start-1 xl:text-sm xl:text-ink">{r.kedy}</span>
          <span className="flex min-w-0 flex-wrap items-center gap-1.5 xl:col-start-2 xl:row-start-1 xl:text-sm xl:text-ink">
            {r.kto}
            {r.zdroj && <Chip>{r.zdroj}</Chip>}
            {r.spatZnova && <Chip>{r.spatZnova}</Chip>}
          </span>
          <span className="min-w-0 xl:col-start-3 xl:row-start-1 xl:text-sm">
            {r.zakazka?.id ? (
              <Link href={TRASY.zakazka(r.zakazka.id)} className="text-ink underline-offset-2 hover:underline [overflow-wrap:anywhere]">
                {r.zakazka.text}
              </Link>
            ) : r.zakazka ? (
              <span>{r.zakazka.text}</span>
            ) : (
              <span>Správa</span>
            )}
          </span>
        </span>
      </div>
    </li>
  )
}
