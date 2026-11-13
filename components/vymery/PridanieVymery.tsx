'use client'

import { useId, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { Segmented } from '@/components/ui/Segmented'
import { mjL } from '@/lib/kalkulacia/format'
import type { JednotkaVymery, NavrhZmeny, NovaVymera } from '@/lib/pohlady/vymery'
import { EditorVyrazu } from './EditorVyrazu'

const BOX = 'mt-1 flex h-11 items-center gap-1.5 rounded-xl bg-card-2 px-3'
const PRAZDNA: NovaVymera = { nazov: '', odvodena: false, hodnota: '', vyraz: '', mj: 'm2' }

/** Jednotky novej výmery: plocha, alebo dĺžka (lišty, obvod miestnosti, rozvody). */
const JEDNOTKY: readonly { value: JednotkaVymery; label: string }[] = [
  { value: 'm2', label: 'm² – plocha' },
  { value: 'm', label: 'm – dĺžka' },
  { value: 'bm', label: 'bm – bežný meter' },
]

/**
 * Pridanie výmery (nad rámec dizajnu, R10): pod kartami tlačidlo „Pridať výmeru“ (biela karta s tieňom ako
 * „Rozcestník“, farba a ikona ako „Pridať položku“ – R23), po kliknutí
 * karta s formulárom – názov, druh (Zadaná / Odvodená ako prepínač Interné / Pre klienta), hodnota alebo výraz
 * s čipmi a jednotka (m², m, bm – položky v bm sa naviažu iba na dĺžkovú výmeru). Chyby sú pri poli
 * (`role="status"`). Výmera sa pridá jednou operáciou (Späť ju vráti). Z konfigurátora („Pridať výmeru“ pri položke)
 * je formulár hneď otvorený s jednotkou položky (`mjNaZaciatku`).
 */
export function PridanieVymery({
  onPridaj,
  cipy,
  mjNaZaciatku,
}: {
  onPridaj: (v: NovaVymera) => NavrhZmeny
  cipy: { kod: string; text: string }[]
  /** jednotka položky, pre ktorú sa výmera pridáva – formulár je potom hneď otvorený */
  mjNaZaciatku?: JednotkaVymery | undefined
}) {
  const [otvorene, setOtvorene] = useState(mjNaZaciatku !== undefined)
  const [vstup, setVstup] = useState<NovaVymera>(mjNaZaciatku ? { ...PRAZDNA, mj: mjNaZaciatku } : PRAZDNA)
  const [chyba, setChyba] = useState<Extract<NavrhZmeny, { ok: false }> | null>(null)
  const id = useId()

  if (!otvorene) {
    return (
      <button
        type="button"
        onClick={() => setOtvorene(true)}
        className="mt-4 flex h-11 items-center gap-2 rounded-2xl bg-card px-3.5 text-sm font-semibold text-(--g-ink) elev-card"
      >
        <Icon name="plus" size={14} />
        Pridať výmeru
      </button>
    )
  }

  const zmen = (z: Partial<NovaVymera>) => {
    setVstup((v) => ({ ...v, ...z }))
    setChyba(null)
  }
  const zavri = () => {
    setOtvorene(false)
    setVstup(PRAZDNA)
    setChyba(null)
  }
  const pridaj = () => {
    const z = onPridaj(vstup)
    if (z.ok) zavri()
    else setChyba(z)
  }
  const chybaPola = (pole: 'nazov' | 'hodnota') =>
    chyba?.pole === pole ? (
      <p id={`${id}-${pole}-chyba`} className="mt-1.5 rounded-xl bg-error-soft px-3 py-2 text-sm font-medium text-error">
        {chyba.chyba}
      </p>
    ) : null

  return (
    <form
      noValidate
      aria-labelledby={`${id}-nadpis`}
      onSubmit={(e) => {
        e.preventDefault()
        pridaj()
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault()
          zavri()
        }
      }}
      data-rz="nova-vymera"
      className="mt-4 max-w-xl rounded-3xl bg-card p-5 elev-card"
    >
      <h2 id={`${id}-nadpis`} className="font-display text-lg font-bold tracking-tight">
        Nová výmera
      </h2>
      <div className="mt-4 grid gap-3">
        <label className="block">
          <span className="block text-xs text-ink-2">Názov</span>
          <span className={BOX}>
            <input
              type="text"
              autoComplete="off"
              autoFocus
              value={vstup.nazov}
              aria-invalid={chyba?.pole === 'nazov' || undefined}
              aria-describedby={chyba?.pole === 'nazov' ? `${id}-nazov-chyba` : undefined}
              onChange={(e) => zmen({ nazov: e.target.value })}
              placeholder="napr. Plocha kuchyne"
              className="w-full min-w-0 bg-transparent text-sm"
            />
          </span>
        </label>
        <div role="status">{chybaPola('nazov')}</div>
        <Segmented<'zadana' | 'odvodena'>
          label="Druh výmery"
          value={vstup.odvodena ? 'odvodena' : 'zadana'}
          onChange={(d) => zmen({ odvodena: d === 'odvodena' })}
          options={[
            { value: 'zadana', label: 'Zadaná' },
            { value: 'odvodena', label: 'Odvodená' },
          ]}
          className="@tab:max-w-80"
        />
        {vstup.odvodena ? (
          <div className="rounded-2xl bg-card-2 p-3">
            <EditorVyrazu
              pociatocny=""
              popis="Výraz"
              cipy={cipy}
              hodnota={vstup.vyraz}
              onZmena={(t) => zmen({ vyraz: t })}
              chyba={chyba?.pole === 'vyraz' ? chyba : null}
            />
          </div>
        ) : (
          <>
            <label className="block">
              <span className="block text-xs text-ink-2">Hodnota (môže ostať prázdna)</span>
              <span className={`${BOX} w-48`}>
                <input
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  value={vstup.hodnota}
                  aria-invalid={chyba?.pole === 'hodnota' || undefined}
                  aria-describedby={chyba?.pole === 'hodnota' ? `${id}-hodnota-chyba` : undefined}
                  onChange={(e) => zmen({ hodnota: e.target.value })}
                  className="w-full min-w-0 bg-transparent text-right text-sm font-semibold num"
                />
                <span className="shrink-0 text-sm text-ink-2">{mjL(vstup.mj ?? 'm2')}</span>
              </span>
            </label>
            <div role="status">{chybaPola('hodnota')}</div>
          </>
        )}
        <label className="block">
          <span className="block text-xs text-ink-2">Jednotka</span>
          <select
            data-rz="jednotka-vymery"
            value={vstup.mj ?? 'm2'}
            onChange={(e) => zmen({ mj: e.target.value as JednotkaVymery })}
            className="mt-1 h-11 w-48 rounded-xl bg-card-2 px-3 text-sm"
          >
            {JEDNOTKY.map((j) => (
              <option key={j.value} value={j.value}>
                {j.label}
              </option>
            ))}
          </select>
        </label>
        <div role="status">
          {chyba?.pole === 'vymera' && <p className="rounded-xl bg-error-soft px-3 py-2 text-sm font-medium text-error">{chyba.chyba}</p>}
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button type="submit" size="md">
          Pridať výmeru
        </Button>
        <Button variant="secondary" size="md" onClick={zavri}>
          Zrušiť
        </Button>
      </div>
    </form>
  )
}
