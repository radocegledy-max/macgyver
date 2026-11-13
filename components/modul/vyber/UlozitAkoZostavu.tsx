'use client'

import { useId, useState } from 'react'
import { flushSync } from 'react-dom'
import { PoleSpravy, TextSpravy } from '@/components/sprava/ciselniky/spolocne'
import { buttonClass } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { plural } from '@/lib/kalkulacia/format'
import type { Polozka } from '@/lib/kalkulacia'
import { ulozVyberAkoZostavu } from '@/lib/sprava/akcie'
import { MAX_POPIS_ZOSTAVY } from '@/lib/sprava/vstupy'
import { useRozpocet } from '@/lib/store/react'
import { nazovVymery, textPravidla, zostavaZVyberu } from '@/lib/zostavy'
import { useKonfigurator } from '../KonfiguratorKontext'
import { oznamCitacke } from '../oznamenie'
import { useDataVyberu } from './DataVyberu'
import { PanelKonfiguratora } from './PanelKonfiguratora'

/** Akcia v tvare odkazu farbou skupiny (ako „Pridať ďalšiu“). */
const AKCIA = 'inline-flex min-h-11 max-w-full items-center rounded-xl px-3 text-left text-sm font-semibold text-(--g-ink) hover:bg-card-2'

/**
 * „Uložiť výber ako zostavu“ (Admin aj Rozpočtár): z vybraných položiek kroku – alebo celého konfigurátora – vznikne
 * nová zostava. Iba položky z cenníka konfigurátora, každá raz; množstvá ako pevné, väzba na výmeru ako „z výmery“
 * (koeficient 1). Položky mimo cenníka sa vynechajú (panel to povie). Úpravy a mazanie zostáv sú v Správe.
 */
export function UlozitAkoZostavu({ krok, polozkyKroku, polozkyModulu }: { krok: string; polozkyKroku: readonly Polozka[]; polozkyModulu: readonly Polozka[] }) {
  const [otvorene, setOtvorene] = useState(false)
  const data = useDataVyberu()
  const vKroku = zostavaZVyberu(polozkyKroku, data.cennikPodlaId)
  if (!data.ulozitZostavu || data.cennik === null || vKroku.polozky.length === 0) return null
  return (
    <>
      <button type="button" data-rz="ulozit-ako-zostavu" aria-haspopup="dialog" onClick={() => setOtvorene(true)} className={AKCIA}>
        Uložiť výber ako zostavu
      </button>
      {otvorene && <Panel krok={krok} polozkyKroku={polozkyKroku} polozkyModulu={polozkyModulu} onZavri={() => setOtvorene(false)} />}
    </>
  )
}

function Panel({ krok, polozkyKroku, polozkyModulu, onZavri }: { krok: string; polozkyKroku: readonly Polozka[]; polozkyModulu: readonly Polozka[]; onZavri: () => void }) {
  const { kod, katalog, korenRef } = useKonfigurator()
  const data = useDataVyberu()
  const vymery = useRozpocet((s) => s.rozpocet.vymery)
  const id = useId()
  const [nazov, setNazov] = useState('')
  const [popis, setPopis] = useState('')
  const [rozsah, setRozsah] = useState<'krok' | 'modul'>('krok')
  const [chyby, setChyby] = useState<{ nazov?: string; popis?: string; ine?: string }>({})
  const [uklada, setUklada] = useState(false)

  const vKroku = zostavaZVyberu(polozkyKroku, data.cennikPodlaId)
  const vModule = zostavaZVyberu(polozkyModulu, data.cennikPodlaId)
  const vyber = rozsah === 'modul' ? vModule : vKroku
  const nazovKodu = (k: string) => nazovVymery(k, vymery, data.bezneVymery)

  const uloz = async () => {
    if (uklada) return
    if (nazov.trim() === '') return setChyby({ nazov: 'Zadajte názov zostavy, napríklad „Maľovanie bytu“.' })
    setChyby({})
    setUklada(true)
    const v = await ulozVyberAkoZostavu({ modulKod: kod, nazov, popis, polozky: vyber.polozky })
    setUklada(false)
    if (!v.ok) {
      if (v.pole === 'nazov' || v.pole === 'popis') return setChyby({ [v.pole]: v.sprava })
      return setChyby({ ine: v.sprava })
    }
    data.nastavZostavy(v.zostavy)
    flushSync(onZavri)
    oznamCitacke(korenRef.current, `Zostava „${v.zostava?.nazov ?? nazov.trim()}“ je uložená – ${plural(vyber.polozky.length, 'položka', 'položky', 'položiek')}.`)
  }

  return (
    <PanelKonfiguratora
      nadtitul={katalog.nazov}
      nadpis="Uložiť výber ako zostavu"
      podnadpis="Vybrané položky z cenníka sa uložia ako zostava – nabudúce ich pridáte jedným výberom. Upraviť a zmazať ju môže administrátor v Správe."
      skupina={katalog.skupina}
      onZavri={onZavri}
      rz="panel-ulozit-zostavu"
      pata={
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => void uloz()} aria-disabled={uklada || undefined} className={buttonClass({ variant: 'primary', size: 'md', className: 'aria-disabled:opacity-50' })}>
            {uklada ? 'Ukladá sa…' : 'Uložiť zostavu'}
          </button>
          <button type="button" onClick={onZavri} className={buttonClass({ variant: 'secondary', size: 'md' })}>
            Zrušiť
          </button>
          {chyby.ine && (
            <p role="alert" className="w-full text-[13px] font-medium text-error">
              {chyby.ine}
            </p>
          )}
        </div>
      }
    >
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          void uloz()
        }}
        className="grid gap-3"
      >
        <PoleSpravy
          popis="Názov zostavy"
          value={nazov}
          maxLength={200}
          onChange={(e) => {
            setNazov(e.currentTarget.value)
            setChyby((c) => ({ ...c, nazov: undefined }))
          }}
          chyba={chyby.nazov ?? null}
          placeholder="napr. Kúpeľňa – štandard"
          data-autofocus=""
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault()
              void uloz()
            }
          }}
        />
        <TextSpravy
          popis="Krátky popis (nepovinný)"
          rows={2}
          value={popis}
          maxLength={MAX_POPIS_ZOSTAVY + 20}
          onChange={(e) => setPopis(e.currentTarget.value)}
          chyba={chyby.popis ?? null}
          placeholder="Čo zostava obsahuje – rozpočtár to uvidí na karte zostavy."
        />
        {vModule.polozky.length > vKroku.polozky.length && (
          <fieldset className="rounded-2xl bg-card-2 p-3">
            <legend className="sr-only">Čo uložiť</legend>
            {(
              [
                ['krok', `Iba krok „${krok}“`, vKroku.polozky.length],
                ['modul', 'Celý konfigurátor', vModule.polozky.length],
              ] as const
            ).map(([hodnota, text, pocet]) => (
              <label key={hodnota} className="flex min-h-11 items-center gap-3 text-sm">
                <input type="radio" name={`${id}-rozsah`} checked={rozsah === hodnota} onChange={() => setRozsah(hodnota)} className="size-5 shrink-0 accent-(--g-ink)" />
                <span className="min-w-0">
                  {text} <span className="text-ink-2 num">· {plural(pocet, 'položka', 'položky', 'položiek')}</span>
                </span>
              </label>
            ))}
          </fieldset>
        )}
        <section aria-labelledby={`${id}-p`}>
          <h3 id={`${id}-p`} className="text-sm font-semibold">
            Položky zostavy ({vyber.polozky.length})
          </h3>
          <ul className="mt-1 flex flex-col">
            {vyber.polozky.map((p) => {
              const c = data.cennikPodlaId.get(p.katalogPolozkaId)
              return (
                <li key={p.katalogPolozkaId} className="flex flex-wrap items-baseline justify-between gap-x-3 border-b border-line py-2 last:border-b-0">
                  <span className="min-w-0 text-sm font-medium wrap-break-word">{c?.nazov}</span>
                  <span className="text-[13px] text-ink-2 num">{textPravidla(p.pravidlo, c?.mj ?? '', nazovKodu)}</span>
                </li>
              )
            })}
          </ul>
          {(vyber.mimoCennika > 0 || vyber.opakovane > 0) && (
            <p className={cx('mt-2 rounded-xl bg-warn-soft px-3 py-2 text-[13px] text-warn-ink')} data-rz="vynechane-z-vyberu">
              {[
                vyber.mimoCennika > 0 ? `${plural(vyber.mimoCennika, 'položka mimo cenníka sa vynechá', 'položky mimo cenníka sa vynechajú', 'položiek mimo cenníka sa vynechá')} – zostava sa skladá iba z cenníka.` : null,
                vyber.opakovane > 0 ? `${plural(vyber.opakovane, 'opakovaná položka bude', 'opakované položky budú', 'opakovaných položiek bude')} v zostave raz.` : null,
              ]
                .filter(Boolean)
                .join(' ')}
            </p>
          )}
          <p className="mt-2 text-xs text-ink-2">Množstvá sa uložia tak, ako sú teraz; naviazané na výmeru ostanú z výmery.</p>
        </section>
      </form>
    </PanelKonfiguratora>
  )
}
