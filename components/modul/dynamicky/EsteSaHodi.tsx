'use client'

import { useId, useState } from 'react'
import { flushSync } from 'react-dom'
import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { useFocusNaChybu } from '@/components/ui/useFocusNaChybu'
import { mjL, parseNum } from '@/lib/kalkulacia'
import type { Dlazdica, Vyskyt } from '@/lib/kalkulacia/konfigurator/typy'
import { prepniSucast, pridajVlastnuPracu, zdrojVlastnehoMaterialu } from '@/lib/konfigurator/dynamicky/akcie'
import { jeVec, skladaSaZRiadkov, type EsteSaHodiPohladu } from '@/lib/konfigurator/dynamicky/pohlad'
import { useDataVyberu } from '../vyber/DataVyberu'
import { useDynamicky } from './KontextDynamicky'
import { RiadokEditora } from './ParameterVolby'

const JEDNOTKY = ['ks', 'm²', 'bm', 'm', 'kg', 'l', 'bal']

type Pole = 'nazov' | 'mnozstvo' | 'cena'

/**
 * „Ešte sa hodí“ v skupine materiálu (docs/KONFIGURATOR-MATERIAL.md §6, ukážka `htmlTeloSk`): čipy súčastí, ktoré
 * skupina sama nepridáva („+ PUR pena 6,90 €“ – klik ju zapne ako riadok s počtom, jedno Vrátiť) a „+ Vlastný materiál“
 * s mini formulárom (názov, MJ, množstvo, cena za MJ) – vlastná dlaždica patriaca skupine (stíchne so zaniknutou
 * prácou). Enter pridá, Esc / Zrušiť zavrie; chyba v živej oblasti s focusom do poľa.
 *
 * Vec a dlaždica bez hlavného riadku (03, docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §5): jeden čip môže zapnúť viac riadkov
 * (`Sucast.cip` – „Rohový ventil s montážou“), „+ Vlastná položka“ má iba názov a cenu za kus – patrí výskytu a ráta
 * sa × počet kusov (`kusyVeci`; bez kusov raz).
 */
export function EsteSaHodi({ dl, vyskyt, krok, cipy }: { dl: Dlazdica; vyskyt: Vyskyt; krok: string; cipy: EsteSaHodiPohladu[] }) {
  const { konfig, zmen, upravy, akcia, modul, definicia } = useDynamicky()
  const data = useDataVyberu()
  const id = useId()
  const [otvorena, setOtvorena] = useState(false)
  const jednotky = data.merneJednotky.length > 0 ? data.merneJednotky : JEDNOTKY
  const [f, setF] = useState({ nazov: '', mj: jednotky.includes('ks') ? 'ks' : (jednotky[0] ?? 'ks'), mnozstvo: '', cena: '' })
  const [chyba, setChyba] = useState<{ pole: Pole; text: string } | null>(null)
  const { obal, poOdoslani } = useFocusNaChybu<HTMLDivElement>()
  if (!upravy) return null
  const nazovVlastneho = definicia.texty.vlastnaPraca ?? 'Vlastný materiál'
  // vec / dlaždica bez hlavného riadku: vlastná položka výskytu – iba názov a cena za kus
  const polozkaVeci = skladaSaZRiadkov(dl)
  const vec = jeVec(dl)

  const pridaj = () => {
    const mnozstvo = polozkaVeci || f.mnozstvo.trim() === '' ? null : parseNum(f.mnozstvo)
    const cena = f.cena.trim() === '' ? null : parseNum(f.cena)
    const zle: { pole: Pole; text: string } | null =
      !polozkaVeci && f.mnozstvo.trim() !== '' && mnozstvo === null ? { pole: 'mnozstvo', text: 'Množstvo musí byť číslo, napr. 2.' } : f.cena.trim() !== '' && cena === null ? { pole: 'cena', text: 'Cena musí byť číslo, napr. 12,50.' } : null
    const vstup = polozkaVeci
      ? { krok, nazov: f.nazov, mj: dl.mj, cena, zdroj: vec ? ('kusyVeci' as const) : ('kusy' as const), katalog: null, vyskyt: vyskyt.id }
      : { krok, nazov: f.nazov, mj: f.mj, cena, zdroj: zdrojVlastnehoMaterialu(f.mj), katalog: null, skupina: dl.id, mnozstvo }
    const v = zle ? ({ ok: false, pole: zle.pole, chyba: zle.text } as const) : pridajVlastnuPracu(akcia, konfig, vstup, { prirazka: modul.prirazka, predajKatalogu: null })
    if (!v.ok) {
      setChyba({ pole: v.pole, text: v.chyba })
      poOdoslani()
      return
    }
    if (!zmen(v.konfig, { oznam: `${polozkaVeci ? 'Pridaná položka' : 'Pridaný materiál'}: ${f.nazov.trim()}`, fokus: `[data-rz="vlastny-material"][data-skupina="${CSS.escape(dl.id)}"]` })) return
    flushSync(() => {
      setOtvorena(false)
      setF((x) => ({ nazov: '', mj: x.mj, mnozstvo: '', cena: '' }))
    })
    document.querySelector<HTMLElement>(`[data-rz="riadok-materialu"][data-vlastny="${CSS.escape(v.dlazdica)}"] [role="switch"]`)?.focus()
  }
  const zrus = () => {
    flushSync(() => setOtvorena(false))
    document.querySelector<HTMLElement>(`[data-rz="vlastny-material"][data-skupina="${CSS.escape(dl.id)}"]`)?.focus()
  }
  const pole = (k: Pole, popis: string, sirka: string, x: { placeholder: string; jednotka?: string; cislo?: boolean; prve?: boolean }) => (
    <div>
      <label htmlFor={`${id}-${k}`} className="mb-1 block text-xs font-semibold text-ink-2">
        {popis}
      </label>
      <span className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-card px-2.5 ramik-pola has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus">
        <input
          id={`${id}-${k}`}
          type="text"
          inputMode={x.cislo ? 'decimal' : undefined}
          autoComplete="off"
          // formulár sa otvorí klikom na „+ Vlastný materiál“ – focus do prvého poľa ako v ukážke
          autoFocus={x.prve}
          value={f[k]}
          placeholder={x.placeholder}
          aria-invalid={chyba?.pole === k || undefined}
          aria-describedby={chyba?.pole === k ? `${id}-chyba` : undefined}
          onChange={(e) => {
            const t = e.currentTarget.value
            setF((y) => ({ ...y, [k]: t }))
            if (chyba) setChyba(null)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              pridaj()
            }
          }}
          className={`${sirka} min-w-0 bg-transparent text-[16px] font-bold text-ink focus:outline-none md:text-[15px] ${x.cislo ? 'text-right num' : ''}`}
        />
        {x.jednotka && <span className="text-[13px] font-semibold text-ink-2">{x.jednotka}</span>}
      </span>
    </div>
  )

  return (
    <RiadokEditora popis="Ešte sa hodí" skupina rz="este-sa-hodi">
      {cipy.map((c) => (
        <Button
          key={c.id}
          variant="pridat"
          size="sm"
          className="rounded-full"
          data-rz="este-sa-hodi-cip"
          data-sucast={c.id}
          onClick={() => {
            // jeden čip môže zapnúť viac riadkov (`Sucast.cip`) – jedna dávka, jedno Vrátiť
            flushSync(() => zmen(c.sucasti.reduce((k, sid) => prepniSucast(k, dl.id, vyskyt.id, sid, true), konfig), { oznam: `Pridané: ${c.nazov}`, fokus: `[data-rz="este-sa-hodi"]` }))
            document.querySelector<HTMLElement>(`[data-rz="dlazdica"][data-dlazdica="${CSS.escape(dl.id)}"] [data-rz="riadok-materialu"][data-sucast="${CSS.escape(c.id)}"] [role="switch"]`)?.focus()
          }}
        >
          <Icon name="plus" size={14} />
          {c.nazov}
          {c.cena && <span className="font-semibold text-ink-2 num">{c.cena}</span>}
        </Button>
      ))}
      <Button
        variant="pridat"
        size="sm"
        className="rounded-full"
        aria-expanded={otvorena}
        aria-controls={otvorena ? `${id}-f` : undefined}
        data-rz="vlastny-material"
        data-skupina={dl.id}
        onClick={() => setOtvorena((o) => !o)}
      >
        <Icon name="plus" size={14} />
        {nazovVlastneho}
      </Button>
      {otvorena && (
        <div
          ref={obal}
          id={`${id}-f`}
          role="group"
          aria-label={nazovVlastneho}
          className="flex basis-full flex-wrap items-end gap-2 rounded-xl border border-dashed border-ramik bg-pas p-2.5"
          data-rz="vlastny-material-formular"
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault()
              e.stopPropagation()
              zrus()
            }
          }}
        >
          {pole('nazov', 'Názov', polozkaVeci ? 'w-[220px] max-md:w-[170px]' : 'w-[180px] max-md:w-[150px]', { placeholder: polozkaVeci ? 'napr. Revízne dvierka' : 'napr. Kotvy do betónu', prve: true })}
          {polozkaVeci ? (
            pole('cena', `Cena za ${mjL(dl.mj)}`, 'w-[70px]', { placeholder: '0,00', jednotka: '€', cislo: true })
          ) : (
            <>
          <div>
            <label htmlFor={`${id}-mj`} className="mb-1 block text-xs font-semibold text-ink-2">
              MJ
            </label>
            <select
              id={`${id}-mj`}
              value={f.mj}
              onChange={(e) => {
                const t = e.currentTarget.value
                setF((y) => ({ ...y, mj: t }))
              }}
              className="h-11 rounded-xl bg-card px-2.5 text-[15px] font-bold text-ink ramik-pola focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              {jednotky.map((j) => (
                <option key={j} value={j}>
                  {mjL(j)}
                </option>
              ))}
            </select>
          </div>
          {pole('mnozstvo', 'Množstvo', 'w-[56px]', { placeholder: '1', cislo: true })}
          {pole('cena', `Cena za ${mjL(f.mj)}`, 'w-[70px]', { placeholder: '0,00', jednotka: '€', cislo: true })}
            </>
          )}
          <Button variant="secondary" size="sm" onClick={pridaj} data-rz="vlastny-material-pridat">
            Pridať
          </Button>
          <Button variant="quiet" size="sm" onClick={zrus}>
            Zrušiť
          </Button>
          {polozkaVeci && (
            <p className="basis-full text-[12.5px] text-ink-2" data-rz="vlastna-polozka-veta">
              {vec ? 'Ráta sa × počet kusov.' : 'Ráta sa raz.'}
            </p>
          )}
          <p id={`${id}-chyba`} aria-live="polite" className="basis-full text-[12.5px] font-bold text-warn-ink empty:hidden">
            {chyba?.text ?? ''}
          </p>
        </div>
      )}
    </RiadokEditora>
  )
}
