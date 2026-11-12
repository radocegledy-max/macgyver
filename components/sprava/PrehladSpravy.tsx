import Link from 'next/link'
import { Icon } from '@/components/ui/Icon'
import { trasaSpravy, type KlucSpravy, type ObrazovkaSpravy } from '@/lib/pohlady/sprava'
import { HlavickaSpravy } from './HlavickaSpravy'

export type KartaSpravy = Pick<ObrazovkaSpravy, 'kluc' | 'nazov' | 'popis' | 'tag'> & {
  /** krátky stav obrazovky („4 používatelia“); null = nedá sa lacno zistiť */
  pocet: string | null
}

/**
 * Úvodná stránka Správy: nadpis a karta pre každú obrazovku, ktorú rola vidí (zo zoznamu lib/pohlady/sprava.ts) –
 * štítok ako v palete Ctrl K, názov, popis a stav. Celá karta je odkaz. Mriežka 1 → 2 (768 px) → 3 stĺpce (1 280 px).
 */
export function PrehladSpravy({ karty }: { karty: readonly KartaSpravy[] }) {
  return (
    <>
      <HlavickaSpravy
        nazov="Správa"
        popis="Všetko, z čoho sa skladajú rozpočty a ponuky, na jednom mieste. Zmeny platia pre celú aplikáciu, existujúce zákazky si svoje hodnoty nechajú."
      />
      <ul className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-label="Obrazovky Správy">
        {karty.map((k) => (
          <li key={k.kluc} className="min-w-0">
            <Link
              href={trasaSpravy(k.kluc as KlucSpravy)}
              data-rz={`karta-spravy-${k.kluc}`}
              className="group flex h-full flex-col rounded-3xl bg-card p-5 elev-card md:p-6"
            >
              <span className="flex items-center gap-3">
                <span
                  aria-hidden="true"
                  className="grid h-8 min-w-8 shrink-0 place-items-center rounded-lg bg-(--g-ink) px-1.5 text-xs font-bold text-card num"
                >
                  {k.tag}
                </span>
                <span className="min-w-0 flex-1 font-display text-lg font-bold tracking-tight group-hover:underline group-hover:underline-offset-2">
                  {k.nazov}
                </span>
                <Icon name="sipkaVpravo" size={18} className="shrink-0 text-ink-3" />
              </span>
              <span className="mt-2 text-sm text-ink-2">{k.popis}</span>
              {k.pocet && <span className="mt-auto pt-4 text-sm font-semibold">{k.pocet}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </>
  )
}
