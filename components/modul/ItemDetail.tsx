'use client'

import type { Cislo, Polozka, VysledokPolozky } from '@/lib/kalkulacia'
import { infoVazby } from '@/lib/konfigurator/riadok'
import { Pole } from './Pole'
import { PriceModeEditor } from './PriceModeEditor'
import { useKonfigurator } from './KonfiguratorKontext'

const TEXTOVE_POLE = 'mt-1 h-11 w-full rounded-xl bg-card px-3 text-sm'

export type ItemDetailProps = {
  polozka: Polozka
  vysledok: VysledokPolozky
  prirazkaModulu: Cislo
  nazovVymery: (kod: string) => string
}

/**
 * Detail riadku (Main:538–569): vľavo editor režimu ceny, vpravo Výkres, Dodávateľ, Poznámka (interná) a veta o väzbe.
 * `@lap` 2 stĺpce 6fr / 5fr. Nová položka (R23) má navyše pole Položka a MJ – dizajn ich nemá, názov sa inak
 * nedá zadať.
 */
export function ItemDetail({ polozka: p, vysledok, prirazkaModulu, nazovVymery }: ItemDetailProps) {
  const { upravy, zapis, nove } = useKonfigurator()
  const textove = (popis: string, kluc: string, hodnota: string, trieda?: string) => (
    <label className={trieda ?? 'block'}>
      <span className="block text-xs text-ink-2">{popis}</span>
      <Pole
        kluc={`${kluc}:${p.id}`}
        hodnota={hodnota}
        inputMode="text"
        readOnly={!upravy}
        placeholder="—"
        onPotvrd={(t) => zapis(`${kluc}:${p.id}`, t)}
        className={TEXTOVE_POLE}
      />
    </label>
  )
  return (
    <div data-detail className="mt-2 rounded-2xl bg-card-2 p-4">
      <div className="grid gap-6 @lap:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
        <PriceModeEditor polozka={p} vysledok={vysledok} prirazkaModulu={prirazkaModulu} />
        <div className="grid content-start gap-3 @tab:grid-cols-2">
          {(nove.has(p.id) || p.predmet === '') && (
            <>
              {textove('Položka', 'pr', p.predmet, 'block @tab:col-span-2')}
              {textove('MJ', 'mj', p.mj)}
              <span aria-hidden="true" className="hidden @tab:block" />
            </>
          )}
          {textove('Výkres', 'vy', p.vykres)}
          {textove('Dodávateľ', 'do', p.dodavatel)}
          {textove('Poznámka', 'nt', p.internaPoznamka, 'block @tab:col-span-2')}
          <p className="text-[13px] text-ink-2 @tab:col-span-2">{infoVazby(p, vysledok, nazovVymery)}</p>
        </div>
      </div>
    </div>
  )
}
