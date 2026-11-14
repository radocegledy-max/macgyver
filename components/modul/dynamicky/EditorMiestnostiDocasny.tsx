'use client'

import { useState } from 'react'
import { flushSync } from 'react-dom'
import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { CIP, CIP_PRIDAT, CIP_VOLNY } from '@/components/ui/Volba'
import { cx } from '@/components/ui/cx'
import { fcislo, parseNum, type Miestnost, type VypocetMiestnosti } from '@/lib/kalkulacia'
import { velicinyMiestnosti } from '@/lib/kalkulacia/konfigurator'
import type { SablonaMiestnosti } from '@/lib/kalkulacia/konfigurator/typy'
import type { Operacia } from '@/lib/operacie'
import { vRozsahu } from '@/lib/operacie/cisla'
import { PoleCisla } from './PoleCisla'

/**
 * Kontrakt zdieľaného editora miestností (docs/KONFIGURATOR-DYNAMICKY.md §6.4) – `components/miestnosti/EditorMiestnosti`
 * (balík B2) má tie isté props. Komponent vyrába iba operácie `miestnost.*`; zosúladenie konfigurátorov pridá volajúci.
 */
export type EditorMiestnostiProps = {
  miestnosti: Miestnost[]
  vypocet: VypocetMiestnosti
  sablona: SablonaMiestnosti[]
  upravy: boolean
  onZmena(ops: Operacia[], znacka?: string): void
  zbalene?: boolean
}

const m2 = (x: string) => fcislo(x, 2, 2)

/** Prvý voľný kód `m1`, `m2` … */
function volnyKod(miestnosti: readonly Miestnost[]): string {
  const kody = new Set(miestnosti.map((m) => m.kod))
  let i = 1
  while (kody.has(`m${i}`)) i++
  return `m${i}`
}

/**
 * **Dočasný** editor miestností v páse miestností konfigurátora, kým sa nezlúči balík B2 (agent celku ho nahradí
 * `components/miestnosti/EditorMiestnosti` a tento súbor zmaže). Riadky Názov · Dĺžka · Šírka · Výška · Dvere · Okná
 * · ✕ s výpočtom pod riadkom, „Pridať miestnosť“ s čipmi šablóny a „Vlastný názov“, vzorec s konštantami verzie.
 */
export function EditorMiestnostiDocasny({ miestnosti, vypocet, sablona, upravy, onZmena }: EditorMiestnostiProps) {
  const [pridat, setPridat] = useState(false)
  const zoradene = [...miestnosti].sort((a, b) => a.poradie - b.poradie)
  const pridaj = (s: SablonaMiestnosti | null) => {
    const kod = volnyKod(miestnosti)
    const zaklad = s?.nazov ?? 'Miestnosť'
    const rovnake = miestnosti.filter((m) => m.nazov === zaklad || m.nazov.startsWith(`${zaklad} `)).length
    const nazov = s === null ? `Miestnosť ${miestnosti.length + 1}` : rovnake > 0 ? `${zaklad} ${rovnake + 1}` : zaklad
    flushSync(() => {
      onZmena([
        {
          typ: 'miestnost.pridaj',
          miestnost: { kod, nazov, dlzka: s?.dlzka ?? '3', sirka: s?.sirka ?? '3', vyska: null, dvere: s?.dvere ?? 1, okna: s?.okna ?? 1, znacky: [...(s?.znacky ?? [])] },
        },
      ])
      setPridat(false)
    })
    if (s === null) document.querySelector<HTMLInputElement>(`[data-rz="nazov-miestnosti"][data-kod="${kod}"]`)?.select()
  }
  const uprav = (kod: string, zmeny: Partial<Omit<Miestnost, 'kod' | 'poradie'>>) => onZmena([{ typ: 'miestnost.uprav', kod, zmeny }], `miestnost-${kod}`)
  const cislo = (m: Miestnost, pole: 'dlzka' | 'sirka' | 'vyska', text: string) => {
    if (text.trim() === '' && pole === 'vyska') return uprav(m.kod, { vyska: null })
    const x = parseNum(text)
    if (x !== null && vRozsahu(x, 'mnozstvo')) uprav(m.kod, { [pole]: x })
  }
  const kusy = (m: Miestnost, pole: 'dvere' | 'okna', text: string) => {
    const x = parseNum(text)
    if (x !== null && vRozsahu(x, 'mnozstvo')) uprav(m.kod, { [pole]: Math.min(99, Math.round(Number(x))) })
  }
  return (
    <div className="@container mt-3.5" data-rz="editor-miestnosti">
      <div className="hidden grid-cols-[minmax(110px,1fr)_repeat(3,96px)_repeat(2,72px)_44px] gap-x-2 pb-1.5 stitok-stlpca text-ink-2 @[620px]:grid" aria-hidden="true">
        <span>Názov</span>
        <span>Dĺžka</span>
        <span>Šírka</span>
        <span>Výška</span>
        <span>Dvere</span>
        <span>Okná</span>
        <span />
      </div>
      <ul className="flex flex-col">
        {zoradene.map((m) => {
          const v = velicinyMiestnosti(m, vypocet)
          return (
            <li key={m.kod} className="grid grid-cols-3 items-center gap-x-2 gap-y-1.5 border-t border-line pb-1 pt-1.5 @[620px]:grid-cols-[minmax(110px,1fr)_repeat(3,96px)_repeat(2,72px)_44px]" data-rz="miestnost" data-kod={m.kod}>
              <input
                type="text"
                defaultValue={m.nazov}
                key={m.nazov}
                aria-label="Názov miestnosti"
                disabled={!upravy}
                maxLength={200}
                data-rz="nazov-miestnosti"
                data-kod={m.kod}
                onBlur={(e) => {
                  const t = e.currentTarget.value.trim()
                  if (t && t !== m.nazov) uprav(m.kod, { nazov: t })
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur()
                }}
                className="col-span-2 h-11 min-w-0 rounded-xl bg-card px-3 text-[16px] text-ink ramik-pola focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus @[620px]:col-span-1 md:text-[15px]"
              />
              {upravy ? (
                <button
                  type="button"
                  aria-label={`Odobrať ${m.nazov}`}
                  title="Odobrať miestnosť"
                  onClick={() => onZmena([{ typ: 'miestnost.odstran', kod: m.kod }])}
                  className="col-start-3 row-start-1 grid size-11 place-items-center justify-self-end rounded-xl text-ink-2 ramik-pola hover:text-ink @[620px]:col-start-7"
                  data-rz="odobrat-miestnost"
                >
                  <Icon name="zavriet" size={14} />
                </button>
              ) : (
                <span className="@[620px]:col-start-7" />
              )}
              <PoleCisla hodnota={m.dlzka === null ? '' : m2(m.dlzka)} onPotvrd={(t) => cislo(m, 'dlzka', t)} jednotka="m" nazov={`Dĺžka – ${m.nazov}`} sirka="w-full" disabled={!upravy} className="w-full @[620px]:col-start-2 @[620px]:row-start-1" />
              <PoleCisla hodnota={m.sirka === null ? '' : m2(m.sirka)} onPotvrd={(t) => cislo(m, 'sirka', t)} jednotka="m" nazov={`Šírka – ${m.nazov}`} sirka="w-full" disabled={!upravy} className="w-full @[620px]:col-start-3 @[620px]:row-start-1" />
              <PoleCisla hodnota={m2(v.vyska)} onPotvrd={(t) => cislo(m, 'vyska', t)} jednotka="m" nazov={`Výška – ${m.nazov}`} sirka="w-full" disabled={!upravy} className="w-full @[620px]:col-start-4 @[620px]:row-start-1" />
              <PoleCisla hodnota={String(m.dvere)} onPotvrd={(t) => kusy(m, 'dvere', t)} jednotka="ks" nazov={`Dvere – ${m.nazov}`} sirka="w-full" inputMode="numeric" disabled={!upravy} className="w-full @[620px]:col-start-5 @[620px]:row-start-1" />
              <PoleCisla hodnota={String(m.okna)} onPotvrd={(t) => kusy(m, 'okna', t)} jednotka="ks" nazov={`Okná – ${m.nazov}`} sirka="w-full" inputMode="numeric" disabled={!upravy} className="w-full @[620px]:col-start-6 @[620px]:row-start-1" />
              <p className="col-span-full text-xs text-ink-2 num [&_b]:font-bold [&_b]:text-ink">
                podlaha <b>{m2(v.podlaha)} m²</b> · steny <b>{m2(v.steny)} m²</b> · strop <b>{m2(v.strop)} m²</b> · obvod <b>{m2(v.obvod)} m</b>
              </p>
            </li>
          )
        })}
      </ul>
      {upravy && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <Button variant="secondary" size="sm" aria-expanded={pridat} onClick={() => setPridat((p) => !p)} data-rz="pridat-miestnost">
            <Icon name="plus" size={16} />
            Pridať miestnosť
          </Button>
          {pridat &&
            sablona.map((s) => (
              <button key={s.id} type="button" className={cx(CIP, CIP_VOLNY)} onClick={() => pridaj(s)}>
                {s.nazov}
              </button>
            ))}
          {pridat && (
            <button type="button" className={cx(CIP, CIP_PRIDAT)} onClick={() => pridaj(null)}>
              Vlastný názov
            </button>
          )}
        </div>
      )}
      <p className="mt-3 text-xs text-ink-2">
        Podlaha = dĺžka × šírka · strop = podlaha · obvod = 2 × (dĺžka + šírka) · steny = obvod × výška − dvere × {fcislo(vypocet.plochaDveri, 0, 2)} m² − okná × {fcislo(vypocet.plochaOkna, 0, 2)} m²
      </p>
    </div>
  )
}
