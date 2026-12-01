'use client'

import { useMemo } from 'react'
import { ODKAZ_STAVU, SpodnaLista, type CinListy } from '@/components/ram/SpodnaLista'
import { buttonClass } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { eur, marzaZPrirazky, NB, pct, pctKratko } from '@/lib/kalkulacia'
import { mnozstvoModulu } from '@/lib/konfigurator/dynamicky/pohlad'
import { castiStavu, navigaciaKroku, textDalej, zapnuteKonfiguratory, type CielKroku } from '@/lib/konfigurator/skladanie'
import { useRozpocet, useVysledok } from '@/lib/store/react'
import { useKonfigurator } from '../KonfiguratorKontext'
import { useDynamicky } from './KontextDynamicky'

/**
 * Spodná lišta dynamického konfigurátora (docs/KONFIGURATOR-DYNAMICKY.md §6.3): „V tomto konfigurátore **30 položiek**
 * · **12 444,29 €**“ (engine) s tichým „2 bez ceny“ (skok do poľa ceny) a „36 bez množstva“ (skok na prvú – kolo k19 B3), pod 1 280 px (alebo s otvoreným asistentom)
 * tlačidlo „Rozpočet (30)“ s dialógom; Späť a jediné hlavné „Ďalej: <ďalší krok>“ → „Ďalej: <ďalší konfigurátor>“ /
 * „Ďalej: Ponuka“. Oznam s Vrátiť po vratnom čine je nad riadkom lišty. So zapnutými internými údajmi od 768 px druhý
 * tichý riadok „zisk … · prirážka …“ (prirážka otvorí dialóg „Prirážka konfigurátora“) ako v skladaní z cenníka.
 */
export function SpodnaListaDynamicka({ onRozpocet, rozpocetVzdy, onBezCeny, onBezMnozstva }: { onRozpocet: () => void; rozpocetVzdy: boolean; onBezCeny: () => void; onBezMnozstva: () => void }) {
  const { kod, index, kroky, prejdi, interne, nastavPrirazku } = useKonfigurator()
  const { vm, oznam, viditelne, definicia, modul } = useDynamicky()
  // súčet v MJ (kolo k17 U12 – „33 hod“): od 768 px v stave lišty, na mobile je v hárku rozpočtu
  const hodiny = useMemo(() => mnozstvoModulu(definicia, modul.polozky), [definicia, modul.polozky])
  const moduly = useRozpocet((s) => s.rozpocet.moduly)
  const poradie = useVysledok((v) => v.poradieModulov)
  const zapnute = useMemo(() => zapnuteKonfiguratory(moduly, poradie), [moduly, poradie])
  // skryté kroky (materiál bez prác) Späť a Ďalej preskočia
  const nav = navigaciaKroku({ kod, index, pocetKrokov: kroky.length, zapnute, viditelne })
  const cin = (c: CielKroku, text: CinListy['text'], rz: string): CinListy =>
    c.druh === 'krok' ? { text, rz, onClick: () => prejdi({ index: c.index }) } : { text, rz, href: c.href }
  const casti = castiStavu({ predaj: vm.predaj.zaokruhlene, pocet: vm.pocetPoloziek })
  return (
    <SpodnaLista
      // s pravým stĺpcom (1 280 – 1 535 px) je obsah úzky – popis ostáva čítačke, aby stav s „N bez ceny“ bol v 1 riadku
      // so súčtom v MJ (kolo k17 – „33 hod“) je stav dlhší: tichý popis ostáva iba čítačke, aby sa stav nezalamoval
      // pri 1 024 – 1 279 px s otvoreným panelom Agent (obsah 552 px – kolo k18 R5) rovnako ako s pravým stĺpcom
      popisStavu={<span className={cx('max-md:sr-only', !rozpocetVzdy && 'xl:max-2xl:sr-only', 'lg:max-xl:group-data-[agent=otvoreny]/ram:sr-only', hodiny && 'sr-only')}>V tomto konfigurátore</span>}
      stav={
        <>
          {/* pod 1 280 px má počet tlačidlo „Rozpočet (N)“ – v stave by sa opakoval (na mobile by lišta mala tri riadky) */}
          <span className={cx(!rozpocetVzdy && 'max-xl:sr-only')}>
            <strong className="font-bold">{casti.polozky}</strong> ·{' '}
          </span>
          {hodiny && (
            <span className="max-md:sr-only" data-rz="hodiny-listy">
              <strong className="font-bold">{hodiny}</strong> ·{' '}
            </span>
          )}
          <strong className="text-base font-extrabold">{casti.suma}</strong>
          {vm.bezCeny > 0 && (
            <>
              {' · '}
              <button type="button" onClick={onBezCeny} data-rz="skok-bez-ceny" className={ODKAZ_STAVU}>
                {vm.bezCeny}
                {NB}bez ceny
              </button>
            </>
          )}
          {/* položky bez množstva (pôvodné položky staršej zákazky) – skok na prvú, ako stará lišta (kolo k19 B3) */}
          {vm.bezMnozstva > 0 && (
            <>
              {' · '}
              <button type="button" onClick={onBezMnozstva} data-rz="skok-bez-mnozstva" className={ODKAZ_STAVU}>
                {vm.bezMnozstva}
                {NB}bez množstva
              </button>
            </>
          )}
          {interne && (
            <span data-rz="interne-listy" className="hidden text-[13px] font-medium text-ink-2 md:block">
              zisk <span className="font-bold text-ink">{eur(vm.zisk.zaokruhlene)}</span>
              {' · '}
              <button type="button" onClick={() => nastavPrirazku(true)} aria-haspopup="dialog" data-rz="prirazka-listy" className={ODKAZ_STAVU}>
                prirážka {pct(vm.prirazkaModulu)}
              </button>
              {' · '}marža {pctKratko(marzaZPrirazky(vm.prirazkaModulu))}
            </span>
          )}
        </>
      }
      cinStavu={
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={onRozpocet}
          data-rz="otvorit-rozpocet"
          className={cx(buttonClass({ variant: 'secondary', size: 'sm' }), !rozpocetVzdy && 'xl:hidden')}
        >
          Rozpočet ({vm.pocetPoloziek})
        </button>
      }
      oznam={oznam}
      spat={cin(nav.spat, undefined, 'spat-kroku')}
      dalej={cin(nav.dalej, <span className="max-w-[11rem] truncate md:max-w-[22rem]">{textDalej(nav.coDalej, kroky)}</span>, 'dalej-kroku')}
    />
  )
}
