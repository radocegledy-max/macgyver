'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { IKONA_SPRAVY } from '@/components/ram/ikonySpravy'
import { KLUCOVE_SLOVA_MENU, tokenyHladania, zhodaVHladani } from '@/components/ram/stromNavigacie'
import { HlavickaObrazovky } from '@/components/ui/HlavickaObrazovky'
import { Icon } from '@/components/ui/Icon'
import { trasaSpravy, type KlucSpravy, type SkupinaSpravy } from '@/lib/pohlady/sprava'

export type PolozkaPrehladuSpravy = {
  kluc: KlucSpravy
  nazov: string
  popis: string
  hodnota?: string
}

export type SkupinaPrehladuSpravy = {
  kluc: SkupinaSpravy
  nazov: string
  obrazovky: PolozkaPrehladuSpravy[]
}

/**
 * Číselníky a nastavenia Správy v štýle Geppetto (`lookups.js` + `apple-ui.css`):
 * - Hore Apple Mail vyhľadávanie naprieč všetkými číselníkmi a nastaveniami,
 * - Číslované sekcie (`1. Cenník`, `2. Konfigurátory`, `3. Firma`) v bielych 16 px zoskupených kartách
 *   s vlasovými deliacimi čiarami, zaoblenými ikonami `34×34 r9`, živými počtami a šípkou `›`,
 * - Dole tichá karta Systémových pravidiel.
 */
export function PrehladSpravy({ skupiny, admin = false }: { skupiny: readonly SkupinaPrehladuSpravy[]; admin?: boolean }) {
  const [dopyt, setDopyt] = useState('')
  const tokeny = useMemo(() => tokenyHladania(dopyt), [dopyt])

  const filtrovane = useMemo(
    () =>
      skupiny
        .map((s) => ({
          ...s,
          obrazovky: s.obrazovky.filter((o) =>
            zhodaVHladani(`${o.nazov} ${o.popis} ${s.nazov} ${KLUCOVE_SLOVA_MENU[o.kluc] ?? ''}`, tokeny),
          ),
        }))
        .filter((s) => s.obrazovky.length > 0),
    [skupiny, tokeny],
  )

  return (
    <div className="flex max-w-[920px] flex-col gap-5" data-rz="sprava-prehlad">
      <HlavickaObrazovky
        nadpis="Číselníky a nastavenia"
        popis="Cenník, konfigurátory, dodávatelia ponuky a firemné pravidlá na jednom mieste."
      />

      {/* Geppetto .apple-search-box */}
      <label className="relative flex w-full max-w-lg items-center rounded-[10px] border border-transparent bg-card-2/85 transition-colors focus-within:border-ramik focus-within:bg-card">
        <span className="sr-only">Hľadať v Správe a číselníkoch</span>
        <Icon name="hladat" size={16} className="pointer-events-none ml-3.5 shrink-0 text-ink-3" />
        <input
          type="search"
          data-ui="pole"
          value={dopyt}
          onChange={(e) => setDopyt(e.target.value)}
          placeholder="Hľadať číselník alebo nastavenie (firmy, cenník, DPH, používatelia…)"
          className="min-h-11 w-full min-w-0 bg-transparent py-2 pl-2.5 pr-9 text-[16px] text-ink placeholder:text-ink-3 focus:outline-none md:text-base"
        />
        {dopyt && (
          <button
            type="button"
            aria-label="Vymazať hľadanie"
            onClick={() => setDopyt('')}
            className="absolute right-1.5 grid size-8 place-items-center rounded-full text-ink-2 transition-colors hover:bg-card-3 hover:text-ink"
          >
            <Icon name="zavriet" size={14} />
          </button>
        )}
      </label>

      {filtrovane.length === 0 ? (
        <div className="rounded-card border border-line bg-card p-7 text-center">
          <p className="text-[15px] font-bold text-ink">Žiadny číselník ani nastavenie</p>
          <p className="mt-1 text-sm text-ink-2">Skús kratšie hľadané slovo alebo vymaž filter.</p>
        </div>
      ) : (
        filtrovane.map((s, idx) => (
          <section key={s.kluc} aria-labelledby={`sprava-skupina-${s.kluc}`} className="flex flex-col gap-2">
            <h2 id={`sprava-skupina-${s.kluc}`} className="px-1 text-[12px] font-bold uppercase tracking-[0.05em] text-ink-2">
              {idx + 1}. {s.nazov}
            </h2>
            <div className="overflow-hidden rounded-card border border-line bg-card">
              <ul className="divide-y divide-line-2">
                {s.obrazovky.map((o) => {
                  const jeFirma = o.kluc === 'firma'
                  return (
                    <li key={o.kluc}>
                      <Link
                        href={trasaSpravy(o.kluc)}
                        data-ui="apple-row"
                        className="flex min-h-[58px] items-center gap-3.5 px-4 py-3 transition-colors duration-150 hover:bg-pas focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus sm:px-5"
                      >
                        <span
                          aria-hidden="true"
                          className={
                            jeFirma
                              ? 'grid size-[34px] shrink-0 place-items-center rounded-[9px] bg-accent-soft text-accent-ink'
                              : 'grid size-[34px] shrink-0 place-items-center rounded-[9px] bg-card-2 text-ink-2'
                          }
                        >
                          <Icon name={IKONA_SPRAVY[o.kluc] ?? 'nastroj'} size={18} strokeWidth={1.7} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[15px] font-semibold leading-snug text-ink">{o.nazov}</span>
                          <span className="mt-0.5 block text-[13px] leading-snug text-ink-2">{o.popis}</span>
                        </span>
                        {o.hodnota && (
                          <span className="hidden shrink-0 text-[13px] font-semibold text-ink-2 num sm:inline">
                            {o.hodnota}
                          </span>
                        )}
                        <Icon name="chevron" size={16} className="shrink-0 text-ink-3" />
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </div>
          </section>
        ))
      )}

      {/* Centrálne zálohovanie (Trezor ↗ – iba Admin) */}
      {admin && (
        <section aria-labelledby="sprava-zalohy" className="flex flex-col gap-2">
          <h2 id="sprava-zalohy" className="px-1 text-[12px] font-bold uppercase tracking-[0.05em] text-ink-2">
            Zálohy a obnova
          </h2>
          <div className="overflow-hidden rounded-card border border-line bg-card">
            <a
              href="https://trezor.cegledy.sk"
              target="_blank"
              rel="noreferrer"
              data-ui="apple-row"
              className="flex min-h-[58px] items-center gap-3.5 px-4 py-3 transition-colors duration-150 hover:bg-pas focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus sm:px-5"
            >
              <span
                aria-hidden="true"
                className="grid size-[34px] shrink-0 place-items-center rounded-[9px] bg-accent-soft text-accent-ink"
              >
                <Icon name="vrstvy" size={18} strokeWidth={1.7} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold leading-snug text-ink">
                  Trezor · Centrálne zálohy ↗
                </span>
                <span className="mt-0.5 block text-[13px] leading-snug text-ink-2">
                  Nočné zálohy databázy MacGyvera (Supabase), núdzové CSV exporty a obnova na Synology NAS.
                </span>
              </span>
              <span className="hidden shrink-0 text-[12.5px] font-semibold text-accent-ink sm:inline">
                trezor.cegledy.sk
              </span>
            </a>
          </div>
        </section>
      )}

      {/* Geppetto Systémové pravidlá */}
      <section aria-labelledby="sprava-pravidla" className="flex flex-col gap-2">
        <h2 id="sprava-pravidla" className="px-1 text-[12px] font-bold uppercase tracking-[0.05em] text-ink-2">
          Systémové pravidlá
        </h2>
        <div className="rounded-card border border-line bg-card px-5 py-4">
          <p className="text-[13.5px] leading-relaxed text-ink-2">
            Zmeny v cenníku, prirážkach a údajoch firiem sa použijú pre nové alebo rozpracované zákazky. Už odoslané
            cenové ponuky si vždy zachovávajú svoju pôvodnú snímku cien, sadzieb DPH aj dodávateľa ponuky.
          </p>
        </div>
      </section>
    </div>
  )
}
