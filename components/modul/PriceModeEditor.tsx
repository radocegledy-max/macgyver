'use client'

import { Segmented } from '@/components/ui/Segmented'
import { cx } from '@/components/ui/cx'
import type { Cislo, Polozka, VysledokPolozky } from '@/lib/kalkulacia'
import { poliaEditora, rezimEditora, ukazovateleDetailu, type RezimEditora } from '@/lib/konfigurator/riadok'
import { zmenRezim } from '@/lib/operacie'
import { useObchod } from '@/lib/store/react'
import { Pole } from './Pole'
import { useKonfigurator } from './KonfiguratorKontext'

const REZIMY = [
  { value: 'prirazka', label: 'Nákup + prirážka' },
  { value: 'fixed', label: 'Pevná predajná' },
  { value: 'list', label: 'Cenník − rabat' },
] as const

export type PriceModeEditorProps = {
  polozka: Polozka
  vysledok: VysledokPolozky
  prirazkaModulu: Cislo
}

/**
 * Editor režimu ceny v detaile riadku (Main:540–560): Nákup + prirážka (inherit aj own), Pevná predajná, Cenník −
 * rabat; tri polia podľa režimu (vypočítané pole má tenký obrys a je iba na čítanie) a prirážka, marža a zisk na
 * položke z enginu. Úprava zdedenej prirážky prepne položku na „vlastná“ (`om:`), zápis predaja na pevnú cenu.
 */
export function PriceModeEditor({ polozka, vysledok, prirazkaModulu }: PriceModeEditorProps) {
  const obchod = useObchod()
  const { kod, upravy, zapis, vykonaj } = useKonfigurator()
  const ukazovatele = ukazovateleDetailu(vysledok)
  return (
    <div>
      <p className="text-[13px] font-semibold">Režim ceny</p>
      <Segmented<RezimEditora>
        label="Režim ceny"
        variant="solid"
        value={rezimEditora(polozka)}
        onChange={(r) => vykonaj(zmenRezim(obchod.stav().rozpocet, kod, polozka.id, r))}
        options={REZIMY.map((o) => ({ ...o, disabled: !upravy }))}
        className="mt-2"
      />
      <div className="mt-3 grid grid-cols-1 gap-3 @tab:grid-cols-3">
        {poliaEditora(polozka, vysledok, prirazkaModulu).map((f) => (
          <label key={f.kluc} className="block">
            <span className="block text-xs text-ink-2">{f.popis}</span>
            <span className={cx('mt-1 flex h-11 items-center gap-1 rounded-xl px-2.5', f.vypocitane ? 'ring-1 ring-inset ring-line' : 'bg-card')}>
              <Pole
                kluc={f.kluc}
                hodnota={f.hodnota}
                readOnly={f.vypocitane || !upravy}
                placeholder="—"
                onPotvrd={(t) => zapis(f.kluc, t)}
                className="w-full min-w-0 bg-transparent text-right text-sm font-semibold num"
              />
              <span className="text-sm text-ink-2">{f.jednotka}</span>
            </span>
          </label>
        ))}
      </div>
      <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-2">
        <div>
          <dt className="text-xs text-ink-2">Prirážka = zisk / náklad</dt>
          <dd className="font-display text-lg font-bold num">{ukazovatele.prirazka}</dd>
        </div>
        <div>
          <dt className="text-xs text-ink-2">Marža = zisk / predaj</dt>
          <dd className="font-display text-lg font-bold num">{ukazovatele.marza}</dd>
        </div>
        <div>
          <dt className="text-xs text-ink-2">Zisk na položke</dt>
          <dd className="font-display text-lg font-bold text-profit num">{ukazovatele.zisk}</dd>
        </div>
      </dl>
    </div>
  )
}
