'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { buttonClass } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { cx } from '@/components/ui/cx'
import { NahladObrazka, ZastupnyNahlad } from '@/components/ui/Obrazok'
import { predajCennika, rovnakaMj } from '@/lib/cennik'
import { eur, mjL, type Cislo } from '@/lib/kalkulacia'
import { mjPolozky, vlastnaPolozka, type CielPridania, type PoleVlastnej, type VstupVlastnejPolozky } from '@/lib/konfigurator/vyber'
import { modulPodlaKodu } from '@/lib/moduly'
import { hladajVCenniku, ulozDoCennika } from '@/lib/sprava/akcie'
import type { PolozkaKonfiguratora } from '@/lib/sprava/typy'
import { useObchod } from '@/lib/store/react'
import { useKonfigurator } from '../KonfiguratorKontext'
import { oznamCitacke } from '../oznamenie'
import { useDataVyberu } from './DataVyberu'
import { useAkcieVyberu } from './useAkcieVyberu'

const POLE = 'mt-1 h-11 w-full min-w-0 rounded-xl bg-card px-3 text-sm'
const POPIS = 'block text-xs text-ink-2'
/** Malý náhľad obrázka v návrhu z cenníka (návrh je celý tlačidlo – náhľad sa nezväčšuje, iba ukazuje). */
const NAHLAD_NAVRHU = 'size-10 rounded-lg'
/** od koľkých znakov našepkávať */
const OD_ZNAKOV = 2

type Navrhy = { dotaz: string; polozky: PolozkaKonfiguratora[] } | null

/**
 * „Vlastná položka“ (KONCEPT-2 §3.1): pole s našepkávaním z cenníka celej firmy (`hladajVCenniku`, položky modulu
 * prvé) – výber pridá položku cenníka do tohto kroku; keď nič nesedí, „Pridať ako novú položku“ (názov, MJ
 * z číselníka, množstvo, nákup / MJ) s voľbou „Uložiť aj do cenníka“. Ak má obrázok aspoň jeden návrh, majú návrhy
 * malý náhľad (bez obrázka zástupný štvorec) – rovnaké pravidlo ako karty cenníka.
 */
export function VlastnaPolozka({ ciel, prirazka }: { ciel: CielPridania; prirazka: Cislo }) {
  const obchod = useObchod()
  const { kod, vykonaj, korenRef } = useKonfigurator()
  const data = useDataVyberu()
  const akcie = useAkcieVyberu()
  const id = useId()
  const [text, setText] = useState('')
  const [navrhy, setNavrhy] = useState<Navrhy>(null)
  const [formular, setFormular] = useState<VstupVlastnejPolozky | null>(null)
  const [chyby, setChyby] = useState<Partial<Record<PoleVlastnej, string>>>({})
  const [doCennika, setDoCennika] = useState(false)
  const [hlaska, setHlaska] = useState<string | null>(null)
  const [uklada, setUklada] = useState(false)
  const poradie = useRef(0)
  const nazovRef = useRef<HTMLInputElement>(null)
  const smieCennik = data.ulozitDoCennika && !data.bezPravaCennika && data.cennik !== null

  const dotaz = text.trim()
  useEffect(() => {
    if (dotaz.length < OD_ZNAKOV) return
    const cislo = ++poradie.current
    const t = setTimeout(() => {
      void hladajVCenniku(dotaz, { modulKod: kod, limit: 8, prirazka }).then((v) => {
        if (cislo !== poradie.current) return
        setNavrhy({ dotaz, polozky: v.ok ? v.polozky : [] })
      })
    }, 220)
    return () => clearTimeout(t)
  }, [dotaz, kod, prirazka])
  const aktualne = navrhy !== null && navrhy.dotaz === dotaz && dotaz.length >= OD_ZNAKOV ? navrhy.polozky : null
  // náhľady: ak má obrázok aspoň jeden návrh, miesto naň majú všetky
  const nahladNavrhov = aktualne?.some((p) => p.obrazok !== null) ?? false

  const vyber = (p: PolozkaKonfiguratora) => {
    if (akcie.pridajZCennika(ciel, p)) setText('')
  }

  const otvorFormular = () => {
    flushSync(() => {
      // kus, ak ho číselník má – prvá jednotka číselníka (m²) by vlastnú položku (zrkadlo, batéria) ticho dala na plochu
      setFormular({ nazov: dotaz, mj: data.merneJednotky.find((z) => rovnakaMj(z, 'ks')) ?? data.merneJednotky[0] ?? 'ks', mnozstvo: '1', nakup: '' })
      setChyby({})
      setHlaska(null)
    })
    nazovRef.current?.focus()
  }

  const pridajNovu = async () => {
    if (!formular) return
    const nova = vlastnaPolozka(globalThis.crypto.randomUUID(), formular)
    if (!nova.ok) {
      setChyby(nova.chyby)
      return
    }
    const polozkaId = akcie.pridajVlastnu(ciel, nova.polozka)
    if (!polozkaId) return
    setFormular(null)
    setText('')
    if (!doCennika || !smieCennik) return
    setUklada(true)
    await obchod.cakajNaUlozenie()
    const v = await ulozDoCennika({
      verziaId: data.verziaId,
      modulKod: kod,
      polozkaId,
      ciel: { druh: 'nova', katalogPolozkaId: globalThis.crypto.randomUUID() },
    })
    setUklada(false)
    if (!v.ok) {
      if (v.dovod === 'pristup') data.nastavBezPravaCennika()
      setHlaska(v.sprava)
      oznamCitacke(korenRef.current, v.sprava)
      return
    }
    vykonaj(v.operacie)
    setHlaska('Položka je uložená aj v cenníku.')
    oznamCitacke(korenRef.current, 'Položka je uložená aj v cenníku.')
  }

  const pole = (kluc: PoleVlastnej, popis: string, vlastnosti: { inputMode?: 'decimal' | 'text'; trieda?: string; ref?: typeof nazovRef } = {}) => (
    <label className={cx('block min-w-0', vlastnosti.trieda)}>
      <span className={POPIS}>{popis}</span>
      <input
        ref={vlastnosti.ref}
        type="text"
        inputMode={vlastnosti.inputMode ?? 'text'}
        autoComplete="off"
        value={formular?.[kluc] ?? ''}
        aria-invalid={chyby[kluc] ? true : undefined}
        aria-describedby={chyby[kluc] ? `${id}-${kluc}` : undefined}
        onChange={(e) => formular && setFormular({ ...formular, [kluc]: e.target.value })}
        placeholder={kluc === 'nakup' ? '—' : undefined}
        className={cx(POLE, kluc !== 'nazov' && 'text-right num', chyby[kluc] && 'ring-2 ring-inset ring-error')}
      />
      {chyby[kluc] && (
        <span id={`${id}-${kluc}`} className="mt-1 block text-[13px] font-medium text-error">
          {chyby[kluc]}
        </span>
      )}
    </label>
  )

  const mj = formular ? mjPolozky(formular.mj) : ''
  const jednotky = data.merneJednotky.length > 0 ? data.merneJednotky : null

  return (
    <div className="mt-4 rounded-2xl bg-card-2 p-3 @tab:p-4">
      <label className="block">
        <span className="text-sm font-semibold">Vlastná položka</span>
        <span className="relative mt-1.5 block">
          <Icon name="hladat" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3" />
          <input
            type="text"
            value={text}
            autoComplete="off"
            onChange={(e) => {
              setText(e.target.value)
              setHlaska(null)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && text !== '') {
                e.preventDefault()
                setText('')
              }
            }}
            aria-describedby={`${id}-stav`}
            placeholder="Názov – najprv hľadáme v cenníku firmy"
            className="h-11 w-full rounded-xl bg-card pl-11 pr-3 text-sm"
          />
        </span>
      </label>
      <p id={`${id}-stav`} role="status" className="sr-only">
        {aktualne === null ? '' : aktualne.length > 0 ? `${aktualne.length} návrhov z cenníka` : 'V cenníku nič nesedí'}
      </p>
      {aktualne !== null && !formular && (
        <ul aria-label="Návrhy z cenníka" className="mt-2 flex flex-col gap-1">
          {aktualne.map((p) => {
            const predaj = predajCennika(p.cena, prirazka)
            const inyModul = p.modulKod !== kod ? modulPodlaKodu(p.modulKod)?.nazov : null
            return (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => vyber(p)}
                  className="flex min-h-11 w-full flex-wrap items-center gap-x-3 gap-y-0.5 rounded-xl bg-card px-3 py-2 text-left hover:ring-2 hover:ring-inset hover:ring-(--g)"
                >
                  {nahladNavrhov && (p.obrazok ? <NahladObrazka obrazok={p.obrazok} className={NAHLAD_NAVRHU} /> : <ZastupnyNahlad className={cx(NAHLAD_NAVRHU, 'ring-1 ring-line')} />)}
                  <span className="min-w-0 flex-1 basis-48">
                    <span className="block text-sm font-medium wrap-break-word">{p.nazov}</span>
                    <span className="block text-xs text-ink-3">{inyModul ? `${inyModul} · ${p.sekcia || 'bez sekcie'}` : p.sekcia || 'bez sekcie'}</span>
                  </span>
                  <span className="text-sm font-semibold whitespace-nowrap num">
                    {predaj.predajMj === null ? 'bez ceny' : `${eur(predaj.predajMj)} / ${mjL(p.mj)}`}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-(--g-ink)">
                    <Icon name="plus" size={14} />
                    Pridať
                  </span>
                </button>
              </li>
            )
          })}
          <li>
            <button
              type="button"
              onClick={otvorFormular}
              className="flex h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-[13px] font-semibold text-(--g-ink) hover:bg-card-2"
            >
              <Icon name="plus" size={14} />
              <span className="min-w-0 truncate">Pridať ako novú položku „{dotaz}“</span>
            </button>
          </li>
        </ul>
      )}
      {formular && (
        <form
          aria-label="Nová položka"
          onSubmit={(e) => {
            e.preventDefault()
            void pridajNovu()
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault()
              setFormular(null)
            }
          }}
          className="mt-3 grid gap-3 @tab:grid-cols-[minmax(0,1fr)_7rem_7rem_8rem]"
        >
          {pole('nazov', 'Názov', { ref: nazovRef })}
          <label className="block min-w-0">
            <span className={POPIS}>MJ</span>
            {jednotky ? (
              <select value={formular.mj} onChange={(e) => setFormular({ ...formular, mj: e.target.value })} className={POLE}>
                {(jednotky.includes(formular.mj) ? jednotky : [formular.mj, ...jednotky]).map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </select>
            ) : (
              <input type="text" value={formular.mj} onChange={(e) => setFormular({ ...formular, mj: e.target.value })} className={POLE} />
            )}
          </label>
          {pole('mnozstvo', `Množstvo${mj ? ` (${mjL(mj)})` : ''}`, { inputMode: 'decimal' })}
          {pole('nakup', 'Nákup / MJ (€)', { inputMode: 'decimal' })}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 @tab:col-span-4">
            {smieCennik && (
              <label className="flex min-h-11 items-center gap-2 text-sm">
                <input type="checkbox" checked={doCennika} onChange={(e) => setDoCennika(e.target.checked)} className="size-5 accent-(--g-ink)" />
                Uložiť aj do cenníka
              </label>
            )}
            <span className="ml-auto flex gap-2">
              <button type="button" onClick={() => setFormular(null)} className={buttonClass({ variant: 'plain', size: 'md' })}>
                Zrušiť
              </button>
              <button type="submit" className={buttonClass({ variant: 'primary', size: 'md' })}>
                Pridať položku
              </button>
            </span>
          </div>
        </form>
      )}
      {(hlaska || uklada) && (
        <p role="status" className="mt-2 text-[13px] text-ink-2">
          {uklada ? 'Ukladá sa do cenníka…' : hlaska}
        </p>
      )}
    </div>
  )
}
