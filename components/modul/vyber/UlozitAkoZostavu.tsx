'use client'

import { useId, useState } from 'react'
import { flushSync } from 'react-dom'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Pole, TextovePole } from '@/components/ui/Pole'
import { plural } from '@/lib/kalkulacia/format'
import type { Polozka } from '@/lib/kalkulacia'
import { ulozVyberAkoZostavu } from '@/lib/sprava/akcie'
import { MAX_POPIS_ZOSTAVY } from '@/lib/sprava/vstupy'
import { useRozpocet } from '@/lib/store/react'
import { nazovVymery, textPravidla, zostavaZVyberu } from '@/lib/zostavy'
import { useKonfigurator } from '../KonfiguratorKontext'
import { oznamCitacke } from '../oznamenie'
import { useDataVyberu, type HodnotaVyberu } from './DataVyberu'

/** Smie sa výber kroku uložiť ako zostava? (Admin, Rozpočtár; aspoň jedna vybraná položka z cenníka v kroku.) */
export function mozeUlozitZostavu(data: Pick<HodnotaVyberu, 'ulozitZostavu' | 'cennik' | 'cennikPodlaId'>, polozkyKroku: readonly Polozka[]): boolean {
  return Boolean(data.ulozitZostavu) && data.cennik !== null && zostavaZVyberu(polozkyKroku, data.cennikPodlaId).polozky.length > 0
}

/**
 * „Uložiť výber ako zostavu“ (ponuka ⋯ kroku; Admin aj Rozpočtár): z vybraných položiek kroku – alebo celého
 * konfigurátora – vznikne nová zostava. Iba položky z cenníka konfigurátora, každá raz; množstvá ako pevné, väzba na
 * výmeru ako „z výmery“ (koeficient 1). Položky mimo cenníka sa vynechajú (dialóg to povie). Úpravy a mazanie zostáv
 * sú v Správe.
 */
export function DialogUlozitZostavu({
  krok,
  polozkyKroku,
  polozkyModulu,
  onZavri,
}: {
  krok: string
  polozkyKroku: readonly Polozka[]
  polozkyModulu: readonly Polozka[]
  onZavri: () => void
}) {
  const { kod, korenRef } = useKonfigurator()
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
    <Dialog
      otvoreny
      onZavri={onZavri}
      nadpis="Uložiť výber ako zostavu"
      popis="Vybrané položky z cenníka sa uložia ako zostava – nabudúce ich pridáte jedným tlačidlom. Upraviť a zmazať ju môže administrátor v Správe."
      sirka="siroky"
      rz="panel-ulozit-zostavu"
      paticka={
        <>
          <Button type="submit" form={`${id}-f`} variant="primary" size="md" aria-disabled={uklada || undefined} className="aria-disabled:opacity-50">
            {uklada ? 'Ukladá sa…' : 'Uložiť zostavu'}
          </Button>
          <Button variant="quiet" size="md" onClick={onZavri}>
            Zrušiť
          </Button>
          {chyby.ine && (
            <p role="alert" className="w-full text-sm font-medium text-error">
              {chyby.ine}
            </p>
          )}
        </>
      }
    >
      <form
        id={`${id}-f`}
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          queueMicrotask(() => void uloz())
        }}
        className="grid gap-4"
      >
        <Pole
          popis="Názov zostavy"
          value={nazov}
          maxLength={200}
          onChange={(e) => {
            setNazov(e.currentTarget.value)
            setChyby((c) => ({ ...c, nazov: undefined }))
          }}
          chyba={chyby.nazov}
          placeholder="napr. Kúpeľňa – štandard"
          data-autofocus=""
        />
        <TextovePole
          popis="Krátky popis (nepovinný)"
          rows={2}
          value={popis}
          maxLength={MAX_POPIS_ZOSTAVY + 20}
          onChange={(e) => setPopis(e.currentTarget.value)}
          chyba={chyby.popis}
          placeholder="Čo zostava obsahuje – rozpočtár to uvidí pri zostave."
        />
        {vModule.polozky.length > vKroku.polozky.length && (
          <fieldset className="overflow-hidden rounded-card border border-line">
            <legend className="sr-only">Čo uložiť</legend>
            {(
              [
                ['krok', `Iba krok „${krok}“`, vKroku.polozky.length],
                ['modul', 'Celý konfigurátor', vModule.polozky.length],
              ] as const
            ).map(([hodnota, text, pocet]) => (
              <label key={hodnota} className="flex min-h-12 cursor-pointer items-center gap-3 border-t border-line-2 px-4 first:border-t-0 has-checked:bg-vybrany">
                <input type="radio" name={`${id}-rozsah`} checked={rozsah === hodnota} onChange={() => setRozsah(hodnota)} className="size-[18px] shrink-0 accent-accent" />
                <span className="min-w-0">
                  {text} <span className="text-ink-2 num">· {plural(pocet, 'položka', 'položky', 'položiek')}</span>
                </span>
              </label>
            ))}
          </fieldset>
        )}
        <section aria-labelledby={`${id}-p`}>
          <h3 id={`${id}-p`} className="stitok-stlpca text-ink-2">
            Položky zostavy ({vyber.polozky.length})
          </h3>
          <ul className="mt-1.5 overflow-hidden rounded-card border border-line">
            {vyber.polozky.map((p) => {
              const c = data.cennikPodlaId.get(p.katalogPolozkaId)
              return (
                <li key={p.katalogPolozkaId} className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 border-t border-line-2 px-4 py-2 first:border-t-0">
                  <span className="min-w-0 font-bold wrap-break-word">{c?.nazov}</span>
                  <span className="text-[13px] text-ink-2 num">{textPravidla(p.pravidlo, c?.mj ?? '', nazovKodu)}</span>
                </li>
              )
            })}
          </ul>
          {(vyber.mimoCennika > 0 || vyber.opakovane > 0) && (
            <p className="mt-2 rounded-xl bg-warn-soft px-3.5 py-2.5 text-[13px] font-semibold text-warn-ink" data-rz="vynechane-z-vyberu">
              {[
                vyber.mimoCennika > 0 ? `${plural(vyber.mimoCennika, 'položka mimo cenníka sa vynechá', 'položky mimo cenníka sa vynechajú', 'položiek mimo cenníka sa vynechá')} – zostava sa skladá iba z cenníka.` : null,
                vyber.opakovane > 0 ? `${plural(vyber.opakovane, 'opakovaná položka bude', 'opakované položky budú', 'opakovaných položiek bude')} v zostave raz.` : null,
              ]
                .filter(Boolean)
                .join(' ')}
            </p>
          )}
          <p className="mt-2 text-[13px] text-ink-2">Množstvá sa uložia tak, ako sú teraz; naviazané na výmeru ostanú z výmery.</p>
        </section>
      </form>
    </Dialog>
  )
}
