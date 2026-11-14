'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useUdajeShellu } from '@/components/shell/ShellProvider'
import { cx } from '@/components/ui/cx'
import { adresaKroku, krokPodlaTrasy, KROKY, type CisloKroku } from './kroky'
import { usePrvyKonfigurator } from './useKrokyZakazky'

/**
 * Pás krokov zákazky pod hornou lištou (Koncept 3 §3, predloha `nav[aria-label="Postup zákazky"]`): plocha `pas`,
 * `1 Konfigurátory · 2 Výmery · 3 Skladanie · 4 Ponuka`. Aktuálny krok podľa trasy je čierny (`aria-current="step"`),
 * hotové (pred ním) modré, ďalšie tiché; na každý sa dá kliknúť. „Skladanie“ vedie na prvý zapnutý konfigurátor
 * (bez neho na krok 1). Pod 768 px majú neaktuálne kroky iba číslo (názov ostáva pre čítačku).
 * Iba na obrazovkách zákazky s aktívnou zákazkou (obchod rozpočtu existuje).
 */
export function PasKrokov() {
  const aktivny = krokPodlaTrasy(usePathname())
  const { zakazka } = useUdajeShellu()
  if (aktivny === null || !zakazka) return null
  return <Pas aktivny={aktivny} />
}

function Pas({ aktivny }: { aktivny: CisloKroku }) {
  const prvy = usePrvyKonfigurator()
  return (
    <nav aria-label="Postup zákazky" data-rz="pas-krokov" className="border-b border-line bg-pas">
      <ol className="mx-auto flex min-h-14 w-full max-w-obsah flex-wrap items-center gap-x-2 gap-y-1 px-4 md:gap-x-7 md:px-6">
        {KROKY.map((k) => {
          const aktualny = k.cislo === aktivny
          const hotovy = k.cislo < aktivny
          return (
            <li key={k.cislo}>
              <Link
                href={adresaKroku(k.cislo, prvy)}
                aria-current={aktualny ? 'step' : undefined}
                data-krok={k.cislo}
                data-stav={aktualny ? 'aktualny' : hotovy ? 'hotovy' : 'dalsi'}
                className={cx(
                  'flex min-h-11 min-w-11 items-center gap-2.5 rounded-xl text-[15px] transition-colors duration-150',
                  aktualny ? 'font-bold text-ink' : 'font-medium text-ink-2 hover:text-ink',
                )}
              >
                <span
                  aria-hidden="true"
                  className={cx(
                    'grid size-[26px] shrink-0 place-items-center rounded-full text-[13px] font-bold num',
                    aktualny ? 'bg-ink text-bg' : hotovy ? 'bg-accent-2 text-accent' : 'bg-card-3 text-ink-2',
                  )}
                >
                  {k.cislo}
                </span>
                <span className={aktualny ? undefined : 'sr-only md:not-sr-only'}>
                  <span className="sr-only">Krok {k.cislo}: </span>
                  {k.nazov}
                  {hotovy && <span className="sr-only"> (hotový)</span>}
                </span>
              </Link>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
