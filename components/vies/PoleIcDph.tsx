'use client'

import { useId, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { TRIEDA_POLA, TRIEDA_STITKU } from '@/components/ui/Pole'
import { overIcDph } from '@/lib/vies/akcie'
import { overenePre } from '@/lib/vies/normalizuj'
import { prevzatieZVies, textNeplatneho, textPlatneho, type RozdielPola } from '@/lib/vies/texty'
import { naUlozenie, type ViesJson } from '@/lib/vies/typy'

/** Prechodný stav overenia (neukladá sa): práve overuje, služba neodpovedá, zlý tvar, limit, bez práva. */
type Prechodny = { druh: 'pracuje' } | { druh: 'sprava'; text: string; ton: 'tichy' | 'vystraha' }

export type PoleIcDphProps = {
  value: string
  onChange: (hodnota: string) => void
  /** hláška pri poli (validácia formulára) */
  chyba?: string
  /** uložený / práve získaný výsledok VIES – ukáže sa, iba ak patrí k číslu v poli */
  vies: ViesJson | null
  /** nový výsledok „Overiť vo VIES“ (platné / neplatné) – formulár ho uloží so záznamom */
  onVies: (v: ViesJson | null) => void
  /** terajší názov a adresa vo formulári – „Použiť názov a adresu“ ukáže rozdiel, kým ich prepíše */
  nazov: string
  adresa: string
  /** „Použiť názov a adresu“: nové hodnoty polí (iba to, čo VIES vrátil) */
  onPouzi: (u: { nazov: string; adresa: string }) => void
  /** adresa vo formulári je jedno pole v riadku – riadky z VIES spojí čiarkou */
  jednoriadkovaAdresa?: boolean
  /** iba na čítanie (bez tlačidla) */
  readOnly?: boolean
  /** pole dostane focus po otvorení dialógu (`data-autofocus`, `components/ui/Dialog`) */
  autoFocus?: boolean
  popis?: string
  napoveda?: string
  className?: string
}

/**
 * IČ DPH s overením vo VIES (kolo k9) – ten istý prvok pri dodávateľovi, klientovi zákazky a firme: pole, vedľa neho
 * „Overiť vo VIES“ (44 px, na úzkej obrazovke pod poľom) a pod ním **jeden tichý riadok** výsledku (`role="status"`,
 * čítačka ho oznámi): „Overujem…“, „Platné IČ DPH · NÁZOV, adresa · overené 24. 11. 2026“ s činom „Použiť názov
 * a adresu“ (prázdne polia vyplní hneď; vyplnené inak ukáže rozdiel a prepíše až klikom „Prepísať“), „IČ DPH nie je vo
 * VIES platné“ (výstražne, uloženie neblokuje), „VIES práve neodpovedá, skúste to o chvíľu.“ Bez potvrdzovacích otázok.
 * Zmena čísla v poli výsledok skryje (server ho k inému číslu neuloží).
 */
export function PoleIcDph({
  value,
  onChange,
  chyba,
  vies,
  onVies,
  nazov,
  adresa,
  onPouzi,
  jednoriadkovaAdresa = false,
  readOnly = false,
  autoFocus = false,
  popis = 'IČ DPH',
  napoveda,
  className,
}: PoleIcDphProps) {
  const id = useId()
  const [prechodny, setPrechodny] = useState<Prechodny | null>(null)
  const [rozdiely, setRozdiely] = useState<RozdielPola[] | null>(null)
  const platny = vies && overenePre(vies, value) ? vies : null
  const pracuje = prechodny?.druh === 'pracuje'

  const over = async () => {
    if (pracuje) return
    setRozdiely(null)
    setPrechodny({ druh: 'pracuje' })
    let o: Awaited<ReturnType<typeof overIcDph>>
    try {
      o = await overIcDph(value)
    } catch {
      return setPrechodny({ druh: 'sprava', text: 'VIES práve neodpovedá, skúste to o chvíľu.', ton: 'tichy' })
    }
    if (!o.ok) return setPrechodny({ druh: 'sprava', text: o.sprava, ton: 'vystraha' })
    const v = o.vysledok
    const ulozit = naUlozenie(v)
    if (ulozit) {
      setPrechodny(null)
      return onVies(ulozit)
    }
    setPrechodny({ druh: 'sprava', text: 'sprava' in v ? v.sprava : '', ton: v.stav === 'zly-tvar' ? 'vystraha' : 'tichy' })
  }

  const pouzi = (prepisat: boolean) => {
    if (!platny) return
    const p = prevzatieZVies(platny, { nazov, adresa }, jednoriadkovaAdresa)
    if (p.rozdiely.length > 0 && !prepisat) return setRozdiely(p.rozdiely)
    setRozdiely(null)
    onPouzi(p.nove)
  }

  const prevzatie = platny ? prevzatieZVies(platny, { nazov, adresa }, jednoriadkovaAdresa) : null

  return (
    <div className={cx('flex min-w-0 flex-col', className)} data-rz="pole-ic-dph">
      <label htmlFor={`${id}-pole`} className={TRIEDA_STITKU}>
        {popis}
      </label>
      <div className="mt-1.5 flex flex-col gap-2 sm:flex-row sm:items-center">
        <input
          id={`${id}-pole`}
          value={value}
          onChange={(e) => {
            onChange(e.currentTarget.value)
            setPrechodny(null)
            setRozdiely(null)
          }}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          readOnly={readOnly}
          {...(autoFocus ? { 'data-autofocus': '' } : {})}
          placeholder="napr. SK2012345678"
          aria-invalid={chyba ? true : undefined}
          aria-describedby={[chyba ? `${id}-chyba` : napoveda ? `${id}-napoveda` : null, `${id}-vies`].filter(Boolean).join(' ')}
          className={cx(TRIEDA_POLA, 'flex-1 font-normal read-only:bg-card-2')}
        />
        {!readOnly && (
          <Button
            variant="secondary"
            onClick={() => void over()}
            aria-disabled={pracuje || undefined}
            data-rz="overit-vies"
            className="shrink-0 aria-disabled:cursor-default aria-disabled:opacity-60"
          >
            Overiť vo VIES
          </Button>
        )}
      </div>
      {napoveda && !chyba && (
        <p id={`${id}-napoveda`} className="mt-1.5 text-sm font-medium text-ink-2">
          {napoveda}
        </p>
      )}
      {chyba && (
        <p id={`${id}-chyba`} className="mt-1.5 text-sm font-semibold text-error">
          {chyba}
        </p>
      )}
      <div id={`${id}-vies`} role="status" aria-live="polite" data-rz="vysledok-vies">
        {pracuje ? (
          <p className="mt-2 px-1 text-sm font-medium text-ink-2">Overujem…</p>
        ) : prechodny?.druh === 'sprava' ? (
          <p className={cx('mt-2 rounded-xl px-3 py-2 text-sm font-semibold', prechodny.ton === 'vystraha' ? 'bg-warn-soft text-warn-ink' : 'bg-card-2 text-ink-2')} data-vies="sprava">
            {prechodny.text}
          </p>
        ) : platny?.stav === 'platne' ? (
          <div className="mt-2 rounded-xl bg-card-2 px-3 py-2" data-vies="platne">
            <p className="flex items-start gap-2 text-sm font-semibold text-ink [overflow-wrap:anywhere]">
              <Icon name="fajka" size={16} strokeWidth={2.4} className="mt-0.5 shrink-0 text-profit" />
              <span>{textPlatneho(platny)}</span>
            </p>
            {!readOnly && prevzatie && !prevzatie.nic && !rozdiely && (
              <Button variant="link" size="tight" onClick={() => pouzi(false)} data-rz="pouzit-vies" className="-ml-2">
                Použiť názov a adresu
              </Button>
            )}
            {!readOnly && rozdiely && (
              <div className="mt-2 border-t border-line-2 pt-2" data-rz="rozdiel-vies">
                <p className="text-sm font-bold text-ink">Prepíše sa:</p>
                <dl className="mt-1 grid gap-1 text-sm">
                  {rozdiely.map((r) => (
                    <div key={r.pole} className="min-w-0">
                      <dt className="font-semibold text-ink-2">{r.popis}</dt>
                      <dd className="[overflow-wrap:anywhere]">
                        <span className="text-ink-2 line-through">{r.terajsie}</span> → <span className="font-semibold text-ink">{r.nove}</span>
                      </dd>
                    </div>
                  ))}
                </dl>
                <div className="mt-1 flex flex-wrap gap-2">
                  <Button variant="secondary" size="sm" onClick={() => pouzi(true)} data-rz="prepisat-vies">
                    Prepísať
                  </Button>
                  <Button variant="quiet" size="sm" onClick={() => setRozdiely(null)}>
                    Nechať
                  </Button>
                </div>
              </div>
            )}
          </div>
        ) : platny?.stav === 'neplatne' ? (
          <p className="mt-2 rounded-xl bg-warn-soft px-3 py-2 text-sm font-semibold text-warn-ink" data-vies="neplatne">
            {textNeplatneho(platny)}
          </p>
        ) : null}
      </div>
    </div>
  )
}
