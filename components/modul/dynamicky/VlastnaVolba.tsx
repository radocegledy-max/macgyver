'use client'

import { useId, useState } from 'react'
import { flushSync } from 'react-dom'
import { Button } from '@/components/ui/Button'
import { useFocusNaChybu } from '@/components/ui/useFocusNaChybu'
import { parseNum, type Cislo } from '@/lib/kalkulacia'
import { d } from '@/lib/kalkulacia/desatinne'
import { fcislo, mjL } from '@/lib/kalkulacia/format'
import type { Dlazdica, ParameterSVolbami, VlastnaVolbaDef, Vyskyt } from '@/lib/kalkulacia/konfigurator/typy'
import { pridajVlastnuVolbu, vlastnaVolba, type PoleVlastnejVolby } from '@/lib/konfigurator/dynamicky/akcie'
import { pasmoPravidla } from '@/lib/kalkulacia/konfigurator'
import { cenyOdhadu, doPolaCeny, mjVlastnejVolby, predajKatalogu } from '@/lib/konfigurator/dynamicky/pohlad'
import { useDynamicky } from './KontextDynamicky'

type Pole = { kluc: PoleVlastnejVolby; popis: string; placeholder: string; jednotka?: string; sirka: string; cislo: boolean }

/** Vlastný variant materiálu: jednotka a predvolené balenie (placeholder), MJ riadku (cena za balenie). */
export type MaterialVolby = { jednotka: string; balenie: Cislo | null; mj: string }

/** Polia formulára podľa druhu vlastnej voľby (texty a placeholdery z ukážok `htmlVlForm` a 02 `htmlVfForm`). */
function polia(druh: VlastnaVolbaDef['druh'], mj: string, parameter: string, material?: MaterialVolby, vec = false, vzor?: string): Pole[] {
  switch (druh) {
    case 'material':
      return [
        { kluc: 'nazov', popis: 'Názov z cenníka', placeholder: 'napr. Lepidlo Mapei', sirka: 'w-[170px]', cislo: false },
        ...(material?.balenie != null && !d(material.balenie).eq(1)
          ? [{ kluc: 'balenie' as const, popis: 'Balenie', placeholder: fcislo(material.balenie, 0, 3), jednotka: material.jednotka, sirka: 'w-[52px]', cislo: true }]
          : []),
        { kluc: 'cena', popis: `Cena za ${mjL(material?.mj ?? mj)}`, placeholder: '0,00', jednotka: '€', sirka: 'w-[70px]', cislo: true },
      ]
    case 'rozmer':
      return [
        { kluc: 'a', popis: 'Šírka', placeholder: '90', jednotka: 'cm', sirka: 'w-[52px]', cislo: true },
        { kluc: 'b', popis: 'Výška', placeholder: '90', jednotka: 'cm', sirka: 'w-[52px]', cislo: true },
        { kluc: 'cena', popis: `Cena za ${mj}`, placeholder: '–', jednotka: '€', sirka: 'w-[84px]', cislo: true },
      ]
    case 'percento':
      return [
        { kluc: 'nazov', popis: 'Názov', placeholder: 'napr. Rybia kosť', sirka: 'w-[150px]', cislo: false },
        { kluc: 'percento', popis: 'Príplatok', placeholder: '20', jednotka: '%', sirka: 'w-[52px]', cislo: true },
      ]
    case 'vyska':
      return [{ kluc: 'vyska', popis: 'Výška', placeholder: '1,50', jednotka: 'm', sirka: 'w-[56px]', cislo: true }]
    default:
      return [
        // vec bez hlavného riadku (vlastný radiátor): názov výrobku, nie príklad z 01
        // vzor z definície (kolo k17 U17 – „napr. Šatník podľa výkresu 06“) má prednosť pred vzormi podľa parametra
        { kluc: 'nazov', popis: 'Názov', placeholder: vzor ?? (vec ? 'napr. iný typ a rozmer' : parameter === 'farba' ? 'napr. Umývateľná' : parameter === 'typ' ? 'napr. Korok' : 'napr. 20 cm'), sirka: vec || vzor ? 'w-[220px] max-w-full' : 'w-[150px]', cislo: false },
        { kluc: 'cena', popis: `Cena za ${mj}`, placeholder: '0,00', jednotka: '€', sirka: 'w-[84px]', cislo: true },
      ]
  }
}

/**
 * „+ vlastný …“ – mini formulár pod čipmi parametra (predloha `.vl-mini`): formát (šírka, výška v cm, nepovinná
 * cena), príplatok (názov, %), výška (m), názov a cena. Enter pridá, Esc / Zrušiť zavrie. Chyba je v živej oblasti
 * a focus ide do poľa s chybou; po pridaní focus na nový čip a oznam „Nová voľba „90 × 90“ – ponúkne sa aj pri
 * ďalších“ s Vrátiť. Voľba sa uloží do volieb zákazky (ponúkne sa aj ďalším výskytom), cena ako prepis.
 */
export function VlastnaVolba({ dl, vyskyt, parameter, material }: { dl: Dlazdica; vyskyt: Vyskyt; parameter: ParameterSVolbami & { vlastna: VlastnaVolbaDef }; material?: MaterialVolby }) {
  const { z, konfig, zmen, nastavVlastnuFormu, modul } = useDynamicky()
  const id = useId()
  const [hodnoty, setHodnoty] = useState<Record<PoleVlastnejVolby, string>>({ nazov: '', a: '', b: '', cena: '', percento: '', vyska: '', balenie: '' })
  const [chyba, setChyba] = useState<{ pole: PoleVlastnejVolby; text: string } | null>(null)
  const { obal, poOdoslani } = useFocusNaChybu<HTMLDivElement>()
  // MJ ceny = MJ súčasti s cenou podľa tohto parametra (N5 O-3 – koľajnica „Cena za bm“), inak MJ dlaždice
  const zoznam = polia(parameter.vlastna.druh, mjVlastnejVolby(dl, parameter.id), parameter.id, material, dl.bezHlavnehoRiadku === true, parameter.vlastna.placeholder)
  // formát: cena pásma cenníka pre zadaný rozmer ako placeholder ceny („46,00“ pri 90 × 90), inak „–“
  const a = parseNum(hodnoty.a)
  const b = parseNum(hodnoty.b)
  const pasmo = parameter.typ === 'cena' && parameter.pravidlo && a !== null && b !== null ? pasmoPravidla(parameter.pravidlo, { a, b }) : null
  const cenaPasma = pasmo ? predajKatalogu(pasmo.katalog, cenyOdhadu(z.konfig, z.cenyDefinicie), z.prirazka) : null
  const idPola = (k: PoleVlastnejVolby) => `${id}-${k}`

  const pridaj = () => {
    const c = (k: PoleVlastnejVolby) => (hodnoty[k].trim() === '' ? null : parseNum(hodnoty[k]))
    const v = vlastnaVolba(parameter, { nazov: hodnoty.nazov, a: c('a'), b: c('b'), cena: c('cena'), percento: c('percento'), vyska: c('vyska'), balenie: c('balenie') }, globalThis.crypto.randomUUID())
    if (!v.ok) {
      setChyba({ pole: v.pole, text: v.chyba })
      poOdoslani()
      return
    }
    // nákup: pri formáte s cenou pásma z cenníka nákup pásma, inak z predaja (vlastná voľba cenník nemá)
    const snimka = pasmo?.katalog ? cenyOdhadu(z.konfig, z.cenyDefinicie)[pasmo.katalog] : undefined
    const ok = zmen(pridajVlastnuVolbu(konfig, dl.id, parameter.id, vyskyt.id, v.volba, v.cena, { snimka, prirazka: modul.prirazka }), {
      oznam: `Nová voľba „${v.volba.nazov}“ – ponúkne sa aj pri ďalších`,
      fokus: `[data-rz="pridat-vlastnu-volbu"]`,
    })
    if (!ok) return
    flushSync(() => nastavVlastnuFormu(null))
    document.querySelector<HTMLInputElement>(`input[name="${CSS.escape(`${vyskyt.id}-${parameter.id}`)}"][value="${CSS.escape(v.volba.id)}"]`)?.focus({ preventScroll: true })
  }
  const zrus = () => {
    flushSync(() => nastavVlastnuFormu(null))
    document.querySelector<HTMLElement>(`[data-rz="parameter-${CSS.escape(parameter.id)}"] [data-rz="pridat-vlastnu-volbu"]`)?.focus()
  }
  return (
    <div
      ref={obal}
      className="flex basis-full flex-wrap items-end gap-2 rounded-xl border border-dashed border-ramik bg-pas p-2.5"
      data-rz="vlastna-volba"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault()
          e.stopPropagation()
          zrus()
        }
      }}
    >
      {zoznam.map((p, i) => (
        <div key={p.kluc}>
          <label htmlFor={idPola(p.kluc)} className="mb-1 block text-xs font-semibold text-ink-2">
            {p.popis}
          </label>
          <span className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-card px-2.5 ramik-pola has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus">
            <input
              id={idPola(p.kluc)}
              type="text"
              inputMode={p.cislo ? 'decimal' : undefined}
              autoComplete="off"
              // formulár sa otvorí klikom na „+ vlastný …“ – focus do prvého poľa ako v ukážke
              autoFocus={i === 0}
              value={hodnoty[p.kluc]}
              placeholder={p.kluc === 'cena' && parameter.vlastna.druh === 'rozmer' && cenaPasma !== null ? doPolaCeny(cenaPasma) : p.placeholder}
              aria-invalid={chyba?.pole === p.kluc || undefined}
              aria-describedby={chyba?.pole === p.kluc ? `${id}-chyba` : undefined}
              onChange={(e) => {
                const t = e.currentTarget.value
                setHodnoty((h) => ({ ...h, [p.kluc]: t }))
                if (chyba) setChyba(null)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  pridaj()
                }
              }}
              className={`${p.sirka} min-w-0 bg-transparent text-[16px] font-bold text-ink focus:outline-none md:text-[15px] ${p.cislo ? 'text-right num' : ''}`}
            />
            {p.jednotka && <span className="text-[13px] font-semibold text-ink-2">{p.jednotka}</span>}
          </span>
        </div>
      ))}
      <Button variant="secondary" size="sm" onClick={pridaj} data-rz="vlastna-volba-pridat">
        Pridať
      </Button>
      <Button variant="quiet" size="sm" onClick={zrus}>
        Zrušiť
      </Button>
      <p id={`${id}-chyba`} aria-live="polite" className="basis-full text-[12.5px] font-bold text-warn-ink empty:hidden">
        {chyba?.text ?? ''}
      </p>
    </div>
  )
}
