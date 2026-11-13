'use client'

import { useId, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { Pole, VyberPola } from '@/components/ui/Pole'
import { Segmented } from '@/components/ui/Segmented'
import { mjL } from '@/lib/kalkulacia/format'
import type { JednotkaVymery, NavrhZmeny, NovaVymera } from '@/lib/pohlady/vymery'
import { EditorVyrazu } from './EditorVyrazu'

const PRAZDNA: NovaVymera = { nazov: '', odvodena: false, hodnota: '', vyraz: '', mj: 'm2' }

/** Jednotky novej výmery: plocha, alebo dĺžka (lišty, obvod miestnosti, rozvody). */
const JEDNOTKY: readonly { value: JednotkaVymery; label: string }[] = [
  { value: 'm2', label: 'm² – plocha' },
  { value: 'm', label: 'm – dĺžka' },
  { value: 'bm', label: 'bm – bežný meter' },
]

/**
 * Pridanie vlastnej výmery (nad rámec dizajnu, R10) vo „Viac výmer a úpravy“: tiché tlačidlo „Pridať výmeru“ otvorí
 * formulár – názov, druh (Zadaná / Odvodená), hodnota alebo výraz s výmerami na vloženie a jednotka (m², m, bm –
 * položky v bm sa naviažu iba na dĺžkovú výmeru). Chyby sú pri poli (`role="status"`). Výmera sa pridá jednou
 * operáciou (Vrátiť zmenu ju vráti). Z konfigurátora („Pridať výmeru“ pri položke) je formulár hneď otvorený
 * s jednotkou položky (`mjNaZaciatku`).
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
      <Button variant="secondary" size="md" className="mt-6" onClick={() => setOtvorene(true)}>
        <Icon name="plus" size={16} />
        Pridať výmeru
      </Button>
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
  const chybaPola = (pole: 'nazov' | 'hodnota') => (chyba?.pole === pole ? chyba.chyba : undefined)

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
      className="mt-6 max-w-xl rounded-card bg-card p-5 ramik"
    >
      <h3 id={`${id}-nadpis`} className="text-lg font-bold">
        Nová výmera
      </h3>
      <div className="mt-4 grid gap-4">
        <Pole
          popis="Názov"
          autoFocus
          value={vstup.nazov}
          chyba={chybaPola('nazov')}
          onChange={(e) => zmen({ nazov: e.target.value })}
          placeholder="napr. Plocha kuchyne"
        />
        <Segmented<'zadana' | 'odvodena'>
          label="Druh výmery"
          value={vstup.odvodena ? 'odvodena' : 'zadana'}
          onChange={(d) => zmen({ odvodena: d === 'odvodena' })}
          options={[
            { value: 'zadana', label: 'Zadaná' },
            { value: 'odvodena', label: 'Odvodená' },
          ]}
          className="max-w-80"
        />
        {vstup.odvodena ? (
          <EditorVyrazu
            pociatocny=""
            popis="Výraz"
            cipy={cipy}
            hodnota={vstup.vyraz}
            onZmena={(t) => zmen({ vyraz: t })}
            chyba={chyba?.pole === 'vyraz' ? chyba : null}
          />
        ) : (
          <Pole
            popis="Hodnota (môže ostať prázdna)"
            inputMode="decimal"
            value={vstup.hodnota}
            chyba={chybaPola('hodnota')}
            onChange={(e) => zmen({ hodnota: e.target.value })}
            jednotka={mjL(vstup.mj ?? 'm2')}
            className="max-w-60"
          />
        )}
        <VyberPola popis="Jednotka" data-rz="jednotka-vymery" value={vstup.mj ?? 'm2'} onChange={(e) => zmen({ mj: e.target.value as JednotkaVymery })} className="max-w-60">
          {JEDNOTKY.map((j) => (
            <option key={j.value} value={j.value}>
              {j.label}
            </option>
          ))}
        </VyberPola>
        <div role="status">
          {chyba?.pole === 'vymera' && <p className="rounded-xl bg-error-soft px-3 py-2 text-sm font-medium text-error">{chyba.chyba}</p>}
        </div>
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <Button type="submit" variant="secondary" size="md">
          Pridať výmeru
        </Button>
        <Button variant="quiet" size="md" onClick={zavri}>
          Zrušiť
        </Button>
      </div>
    </form>
  )
}
