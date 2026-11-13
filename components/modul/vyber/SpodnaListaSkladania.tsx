'use client'

import { useMemo } from 'react'
import { SpodnaLista, type CinListy } from '@/components/ram/SpodnaLista'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { eur, NB, pct } from '@/lib/kalkulacia'
import { castiStavu, navigaciaKroku, zapnuteKonfiguratory, type CielKroku } from '@/lib/konfigurator/skladanie'
import { useRozpocet, useVysledok } from '@/lib/store/react'
import { useKonfigurator } from '../KonfiguratorKontext'
import { MarkupControl } from '../MarkupControl'
import { UpozorneniePrirazky } from '../UpozorneniePrirazky'

/** Tichý odkaz v riadku stavu (skok na položku bez ceny, prirážka): cieľ dotyku 44 px bez zvýšenia riadku. */
const ODKAZ = '-my-3 inline-flex min-h-11 items-center rounded-lg px-1 align-baseline font-semibold underline decoration-1 underline-offset-4 transition-colors duration-150 hover:bg-card-2'

/**
 * Spodná lišta skladania (Koncept 3 §4.4): Späť (predošlý krok → posledný krok predošlého konfigurátora → Výmery),
 * stav „09 · 436,13 € · 5 položiek“ (predaj konfigurátora bez DPH z enginu; názov konfigurátora je v tichom riadku
 * nad nadpisom, tu iba pre čítačku; počet „bez ceny“ a „bez množstva“ ako tichý odkaz skoku), Ďalej / Ďalší
 * konfigurátor / Na ponuku. So zapnutými internými údajmi pribudne od 768 px druhý tichý riadok so ziskom
 * konfigurátora a prirážkou (otvorí malý dialóg s posuvníkom).
 */
export function SpodnaListaSkladania() {
  const { kod, katalog, index, kroky, prejdi, interne, nastavPrirazku, dalsiaBezCeny, dalsiaBezMnozstva } = useKonfigurator()
  const vm = useVysledok((v) => v.moduly[kod])
  const moduly = useRozpocet((s) => s.rozpocet.moduly)
  const poradie = useVysledok((v) => v.poradieModulov)
  const zapnute = useMemo(() => zapnuteKonfiguratory(moduly, poradie), [moduly, poradie])
  if (!vm) return null
  const nav = navigaciaKroku({ kod, index, pocetKrokov: kroky.length, zapnute })
  const cin = (c: CielKroku, text: string | undefined, rz: string): CinListy =>
    c.druh === 'krok' ? { text, rz, onClick: () => prejdi({ index: c.index }) } : { text, rz, href: c.href }

  const casti = castiStavu({ cislo: katalog.cislo, predaj: vm.predaj.zaokruhlene, pocet: vm.pocetPoloziek })
  const stav = (
    <>
      <span>
        {casti.cislo}
        <span className="sr-only"> {katalog.nazov}</span>
        {casti.zvysok}
      </span>
      {vm.bezCeny > 0 && (
        <>
          {' · '}
          <button type="button" onClick={() => dalsiaBezCeny()} data-rz="skok-bez-ceny" className={ODKAZ}>
            {vm.bezCeny}
            {NB}bez ceny
          </button>
        </>
      )}
      {vm.bezMnozstva > 0 && (
        <>
          {' · '}
          <button type="button" onClick={() => dalsiaBezMnozstva()} data-rz="skok-bez-mnozstva" className={ODKAZ}>
            {vm.bezMnozstva}
            {NB}bez množstva
          </button>
        </>
      )}
      {interne && (
        // interné údaje: druhý tichý riadok (na mobile nie – stav má najviac jeden riadok; náklad a zisk sú v Ponuke)
        <span data-rz="interne-listy" className="hidden text-sm font-normal text-ink-2 md:block">
          zisk {eur(vm.zisk.zaokruhlene)}
          {' · '}
          <button type="button" onClick={() => nastavPrirazku(true)} aria-haspopup="dialog" data-rz="prirazka-listy" className={`${ODKAZ} text-ink`}>
            prirážka {pct(vm.prirazkaModulu)}
          </button>
        </span>
      )}
    </>
  )
  return <SpodnaLista spat={cin(nav.spat, undefined, 'spat-kroku')} stav={stav} dalej={cin(nav.dalej, nav.textDalej, 'dalej-kroku')} />
}

/**
 * Malý dialóg prirážky konfigurátora (interné údaje; z „prirážka …“ v spodnej lište, z Tabuľky a z asistenta pri
 * upozornení „prirážka pod minimom“): doterajší posuvník s presným poľom a upozornenie pod minimom.
 */
export function DialogPrirazky() {
  const { prirazka, nastavPrirazku } = useKonfigurator()
  if (!prirazka) return null
  const zavri = () => nastavPrirazku(false)
  return (
    <Dialog
      otvoreny
      onZavri={zavri}
      nadpis="Prirážka konfigurátora"
      popis="Mení predaj položiek, ktoré prirážku dedia. Celé ťahanie posuvníka vráti jedno Vrátiť zmenu."
      rz="prirazka-konfiguratora"
      paticka={
        <Button variant="primary" size="md" onClick={zavri}>
          Hotovo
        </Button>
      }
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 [&>label:first-child]:basis-full">
        <MarkupControl />
      </div>
      <UpozorneniePrirazky />
    </Dialog>
  )
}
