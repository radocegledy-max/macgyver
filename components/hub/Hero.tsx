'use client'

import type { RefObject } from 'react'
import { Icon } from '@/components/ui/Icon'
import { Kbd } from '@/components/ui/Kbd'
import type { Skupina } from '@/lib/moduly'
import type { PohladSkupiny } from '@/lib/pohlady/rozcestnik'
import { kotvaSkupiny } from './GroupSection'
import { MaketaScene, type OvladacMakety } from './MaketaScene'

export type HeroProps = {
  /** „2026-001 · VZOR – s klimatizáciami · verzia 1“ */
  zakazka: string
  /** skupiny, ktoré majú na rozcestníku aspoň jednu dlaždicu (odkazy na ne) */
  skupiny: readonly Pick<PohladSkupiny, 'kluc' | 'nazov'>[]
  dopyt: string
  onDopyt: (dopyt: string) => void
  /** rozcestník je navrchu (3D sa spúšťa a kreslí iba vtedy) */
  navrchu: boolean
  ovladacMakety: RefObject<OvladacMakety | null>
  onZvyrazniSkupinu: (skupina: Skupina | null) => void
}

/**
 * Hlavička rozcestníka (Main:70–108 bez peňazí, Koncept 2 §7.1): tichý riadok zákazky, nadpis „Vyberte konfigurátor“
 * (`h1`), jedna veta, hľadanie konfigurátora (s nápovedou číselných skratiek), od 768 px odkazy na skupiny (hover/focus
 * zvýrazní skupinu v 3D, R18; na mobile by iba odsúvali dlaždice) a vpravo 3D maketa bytu. Od 1 024 px dva stĺpce 11fr / 10fr, inak pod sebou.
 * `[data-hero]` = bloky nástupu.
 */
export function Hero({ zakazka, skupiny, dopyt, onDopyt, navrchu, ovladacMakety, onZvyrazniSkupinu }: HeroProps) {
  return (
    <section
      data-rz="hero"
      aria-labelledby="rz-nadpis"
      className="mx-auto grid max-w-[1400px] items-center gap-6 px-4 pt-4 md:px-6 lg:grid-cols-[minmax(0,11fr)_minmax(0,10fr)] lg:gap-4 xl:px-10 xl:pt-6"
    >
      <div className="min-w-0">
        <p data-hero className="text-sm font-medium text-ink-2">
          {/* „verzia 1“ sa nezalomí (na mobile by číslo verzie ostalo samo na riadku) */}
          Zákazka {zakazka.replace(/verzia (\d+)/, 'verzia\u00a0$1')}
        </p>
        <h1 id="rz-nadpis" data-hero className="mt-3 font-display text-[38px] font-extrabold leading-[1.05] tracking-tight md:text-[52px] lg:text-[44px] xl:text-[60px]">
          Vyberte konfigurátor
        </h1>
        <p data-hero className="mt-4 max-w-[42rem] text-base text-ink-2 xl:text-lg">
          Každý konfigurátor poskladá z cenníka firmy svoju časť ponuky pre klienta.
        </p>
        <div data-hero className="mt-7 flex flex-wrap items-center gap-x-4 gap-y-2">
          <label className="relative block w-full md:w-80">
            <span className="sr-only">Hľadať konfigurátor</span>
            <Icon name="hladat" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3" />
            <input
              type="search"
              value={dopyt}
              onChange={(e) => onDopyt(e.target.value)}
              placeholder="Hľadať konfigurátor"
              className="h-11 w-full rounded-2xl bg-card pl-11 pr-3 text-sm elev-card"
            />
          </label>
          {/* číselné skratky (§5.9) – iba s klávesnicou, na dotykovom mobile nie */}
          <p className="hidden text-[13px] text-ink-2 md:block">
            alebo stlačte číslo <Kbd surface="card">1</Kbd> – <Kbd surface="card">18</Kbd>
          </p>
        </div>
        {skupiny.length > 0 && (
          <nav data-hero aria-label="Skupiny konfigurátorov" className="mt-8 hidden md:block">
            <ul className="grid gap-x-6 gap-y-1 md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              {skupiny.map((s) => (
                <li key={s.kluc} data-g={s.kluc}>
                  <a
                    href={`#${kotvaSkupiny(s.kluc)}`}
                    onMouseEnter={() => onZvyrazniSkupinu(s.kluc)}
                    onMouseLeave={() => onZvyrazniSkupinu(null)}
                    onFocus={() => onZvyrazniSkupinu(s.kluc)}
                    onBlur={() => onZvyrazniSkupinu(null)}
                    className="group flex min-h-8 items-center gap-2 rounded-lg text-[13px] text-ink-2 hover:text-ink"
                  >
                    <span aria-hidden="true" className="size-2.5 shrink-0 rounded-[4px] bg-(--g)" />
                    <span className="min-w-0 truncate group-hover:underline group-hover:underline-offset-2">{s.nazov}</span>
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </div>
      <MaketaScene navrchu={navrchu} ovladac={ovladacMakety} />
    </section>
  )
}
