'use client'

import { useId } from 'react'
import { klucSekcie } from '@/lib/cennik'
import { plural } from '@/lib/kalkulacia/format'
import type { PolozkaKonfiguratora, Zostava } from '@/lib/sprava/typy'

/** Položky zostavy, ktoré cenník konfigurátora ponúka (aktívne, v tomto konfigurátore). */
export function pouzitelnePolozky(z: Zostava, cennik: ReadonlyMap<string, PolozkaKonfiguratora>): PolozkaKonfiguratora[] {
  return z.polozky.flatMap((p) => cennik.get(p.katalogPolozkaId) ?? [])
}

/**
 * Zostavy pre pás v kroku: v prázdnom konfigurátore všetky, inak tie, ktoré majú aspoň jednu použiteľnú položku
 * v sekcii kroku (`klucCennika`; krok mimo cenníka žiadne). Zostava bez použiteľnej položky sa neponúka nikdy.
 */
export function zostavyKroku(
  zostavy: readonly Zostava[],
  cennik: ReadonlyMap<string, PolozkaKonfiguratora>,
  krok: { klucCennika: string | null } | null,
  prazdny: boolean,
): Zostava[] {
  return zostavy.filter((z) => {
    const p = pouzitelnePolozky(z, cennik)
    if (p.length === 0) return false
    if (prazdny) return true
    return krok?.klucCennika != null && p.some((x) => klucSekcie(x.sekcia) === krok.klucCennika)
  })
}

/**
 * Pás „Zostavy“ nad kartami cenníka: karta zostavy (názov, popis, počet položiek) otvorí jej panel. Pod 768 px
 * vodorovný pás s posúvaním (stránka nepreteká), širšie karty v riadkoch. Veta pri nadpise povie, čo je zostava
 * (v prázdnom konfigurátore, že sa dá začať hotovou zostavou; inak, že klik najprv ukáže obsah).
 */
export function PasZostav({
  zostavy,
  cennik,
  prazdny,
  onOtvor,
}: {
  zostavy: readonly Zostava[]
  cennik: ReadonlyMap<string, PolozkaKonfiguratora>
  prazdny: boolean
  onOtvor: (id: string) => void
}) {
  const id = useId()
  return (
    <section aria-labelledby={id} data-rz="pas-zostav" className="mt-4">
      <div className="flex flex-wrap items-baseline gap-x-2 px-1">
        <h3 id={id} className="text-[13px] font-semibold text-ink-2">
          Zostavy
        </h3>
        <p className="text-[13px] text-ink-2">
          {prazdny ? 'Hotové sady položiek. Začnite hotovou zostavou alebo vyberajte položky jednotlivo.' : 'Hotové sady položiek – klikom uvidíte, čo obsahujú, a vyberiete, čo pridať.'}
        </p>
      </div>
      <ul className="mt-2 flex snap-x gap-2 overflow-x-auto pb-1 @tab:flex-wrap @tab:overflow-visible @tab:pb-0">
        {zostavy.map((z) => {
          const pocet = pouzitelnePolozky(z, cennik).length
          return (
            <li key={z.id} className="flex w-60 shrink-0 snap-start @tab:w-auto @tab:max-w-[18rem] @tab:min-w-[12rem] @tab:flex-1 @tab:basis-56">
              <button
                type="button"
                aria-haspopup="dialog"
                data-zostava={z.id}
                onClick={() => onOtvor(z.id)}
                className="flex w-full flex-col items-start gap-1 rounded-2xl bg-(--g-soft) p-3 text-left ring-(--g) hover:ring-2"
              >
                <span className="text-sm font-semibold leading-5 wrap-break-word">{z.nazov}</span>
                {z.popis && <span className="line-clamp-2 text-[13px] leading-5 text-ink-2">{z.popis}</span>}
                <span className="mt-auto pt-0.5 text-xs font-semibold text-(--g-ink) num">{plural(pocet, 'položka', 'položky', 'položiek')}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
