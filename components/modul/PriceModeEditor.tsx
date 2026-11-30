'use client'

import { useId } from 'react'
import { Segmented } from '@/components/ui/Segmented'
import { cx } from '@/components/ui/cx'
import { TRIEDA_STITKU } from '@/components/ui/Pole'
import type { Cislo, Polozka, VysledokPolozky } from '@/lib/kalkulacia'
import { chybaNakup, poliaEditora, rezimEditora, ukazovateleDetailu, VETA_CHYBA_NAKUP, type RezimEditora } from '@/lib/konfigurator/riadok'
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
  /** prirážka, marža a zisk na položke (interné údaje – iba keď sú zapnuté) */
  ukazovatele?: boolean
}

/**
 * Editor režimu ceny v detaile riadku (Main:540–560): Nákup + prirážka (inherit aj own), Pevná predajná, Cenník −
 * rabat; tri polia podľa režimu (vypočítané pole je iba na čítanie) a – so zapnutými internými údajmi – prirážka,
 * marža a zisk na položke z enginu. Úprava zdedenej prirážky prepne položku na „vlastná“ (`om:`), zápis predaja na
 * pevnú cenu. Predaj zadaný a nákup chýba (napr. „Pevná predajná“): veta pod poľami povie, že bez nákupu sa riadok
 * neráta, a pole Nákup / MJ ju má ako popis (focus „Doplniť“ tam skáče – kolo k23 a-A1).
 */
export function PriceModeEditor({ polozka, vysledok, prirazkaModulu, ukazovatele: ukazat = false }: PriceModeEditorProps) {
  const obchod = useObchod()
  const { kod, upravy, zapis, vykonaj } = useKonfigurator()
  const ukazovatele = ukazovateleDetailu(vysledok)
  const idVety = useId()
  const nakup = chybaNakup(vysledok)
  return (
    <div>
      <p className={TRIEDA_STITKU}>Režim ceny</p>
      <Segmented<RezimEditora>
        label="Režim ceny"
        value={rezimEditora(polozka)}
        onChange={(r) => vykonaj(zmenRezim(obchod.stav().rozpocet, kod, polozka.id, r))}
        options={REZIMY.map((o) => ({ ...o, disabled: !upravy }))}
        className="mt-2 flex-wrap"
      />
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {poliaEditora(polozka, vysledok, prirazkaModulu).map((f) => (
          <label key={f.kluc} className="block">
            {/* štítok poľa ako všade (13 px / 700, text) – nie tichý, aby polia ceny a údajov v dialógu vyzerali rovnako */}
            <span className={cx('block', TRIEDA_STITKU)}>{f.popis}</span>
            <span className={cx('mt-1 flex h-11 items-center gap-1 rounded-xl px-3', f.vypocitane || !upravy ? 'bg-card-2' : 'bg-card ramik-pola')}>
              <Pole
                kluc={f.kluc}
                hodnota={f.hodnota}
                readOnly={f.vypocitane || !upravy}
                aria-describedby={nakup && f.kluc.startsWith('c:') ? idVety : undefined}
                placeholder="—"
                onPotvrd={(t) => zapis(f.kluc, t)}
                className="w-full min-w-0 bg-transparent text-right text-[14px] font-bold num"
              />
              <span className="text-[14px] text-ink-2">{f.jednotka}</span>
            </span>
          </label>
        ))}
      </div>
      {nakup && (
        <p id={idVety} data-rz="chyba-nakup" className="mt-2 text-[13px] font-semibold text-warn-ink">
          {VETA_CHYBA_NAKUP}
        </p>
      )}
      {ukazat && (
        <dl data-rz="ukazovatele-polozky" className="mt-4 flex flex-wrap gap-x-8 gap-y-2">
          <div>
            <dt className="stitok-stlpca text-ink-2">Prirážka = zisk / náklad</dt>
            <dd className="text-lg font-extrabold num">{ukazovatele.prirazka}</dd>
          </div>
          <div>
            <dt className="stitok-stlpca text-ink-2">Marža = zisk / predaj</dt>
            <dd className="text-lg font-extrabold num">{ukazovatele.marza}</dd>
          </div>
          <div>
            <dt className="stitok-stlpca text-ink-2">Zisk na položke</dt>
            <dd className="text-lg font-extrabold num">{ukazovatele.zisk}</dd>
          </div>
        </dl>
      )}
    </div>
  )
}
