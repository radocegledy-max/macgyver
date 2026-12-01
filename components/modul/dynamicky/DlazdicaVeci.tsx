'use client'

import { useMemo } from 'react'
import { flushSync } from 'react-dom'
import { Button } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { useZvyraznenie } from '@/components/ui/useZvyraznenie'
import { jeVecVMriezke } from '@/lib/kalkulacia/konfigurator'
import type { Dlazdica, VysledokVyskytu } from '@/lib/kalkulacia/konfigurator/typy'
import { jeZapnuta, prepniDlazdicu, pridajVyskyt } from '@/lib/konfigurator/dynamicky/akcie'
import { dovetokKam, kamPridane } from '@/lib/konfigurator/dynamicky/kam'
import { cenaZaKus, hlavickaDoplnku, jeVec, kusyDlazdice, oznamZapnutiaDlazdice, teloHned, textZapnutej, textZapnutejVeci, vecBezVyberu } from '@/lib/konfigurator/dynamicky/pohlad'
import { BOX_DLAZDICE, BOX_ZAPNUTEJ, HLAVICKA, ObsahHlavicky, selDlazdice } from './DlazdicaPrace'
import { useBezCenyVeci, useSumaVeci } from './EditorVeci'
import { useDynamicky } from './KontextDynamicky'
import { TeloDoplnku } from './TeloDoplnku'
import { VyskytDlazdice } from './VyskytDlazdice'

/**
 * Dlaždica veci (docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §5 `DlazdicaVeci`, ukážka `htmlDl`): hlavička je prepínacie
 * tlačidlo – vypnutá „od 141,57 € za kus“ a „+“ (klik pridá jeden kus na predvolené miesto a rozbalí editor), zapnutá
 * „2 ks · spolu 283,14 €“ a „✓“ (klik vec odoberie bez otázky – oznam s Vrátiť, výskyty si pamätá). Zapnutá je cez celý
 * riadok mriežky s výskytmi („Kúpeľňa · podomietková batéria · 1 ks · 111,10 €“) a „+ Pridať ďalšie …“. To isté telo
 * má dlaždica bez hlavného riadku (Rozvody – „spolu 580,00 €“). Čitateľ vidí iba zapnuté veci bez ovládania. Kus na
 * predvolenom mieste vedľa inej veci rovnakého druhu povie oznam s Vrátiť („Pridané: Kazetová klimatizácia, do miestnosti
 * Obývačka – Obývačka už má klimatizáciu“ – kolo k22 B5).
 */
export function DlazdicaVeci({ dl }: { dl: Dlazdica }) {
  const { z, konfig, zmen, akcia, upravy, gen, otvor, definicia, modul, vm } = useDynamicky()
  const zapnuta = jeZapnuta(konfig, dl.id)
  const vyskyty = zapnuta ? (konfig.dlazdice[dl.id]?.vyskyty ?? []) : []
  const suma = useSumaVeci(dl)
  const bezCenyVeci = useBezCenyVeci(dl)
  // dlaždica s hlavnou súčasťou bez opakovania (05 – podložka, lišty): telo hneď, hlavička „4 bal · 197,78 €“ /
  // vypnutá cena položky hlavnej súčasti
  const hned = teloHned(dl)
  const prvy = hned ? vyskyty[0] : undefined
  const vysledokPrveho = prvy ? (gen.vyskyty[prvy.id] as VysledokVyskytu | undefined) : undefined
  const doplnok = useMemo(() => (hned ? hlavickaDoplnku(z, dl, zapnuta ? vysledokPrveho : undefined, suma) : null), [hned, z, dl, zapnuta, vysledokPrveho, suma])
  // cena vypnutej veci = najnižšia suma kusu cez kombinácie volieb (engine) – iba kým je vypnutá
  const vypnuta = useMemo(() => (zapnuta ? null : doplnok ?? cenaZaKus(z, dl)), [zapnuta, doplnok, z, dl])
  const popis = vypnuta
    ? vypnuta.text
    : doplnok
      ? doplnok.text
      : jeVec(dl)
        ? textZapnutejVeci(suma, kusyDlazdice(gen, konfig, dl.id), jeVecVMriezke(definicia, dl.id) ? undefined : dl.tvary)
        : textZapnutej(suma, vyskyty.length, dl.opakovanie !== null)
  const sumaRef = useZvyraznenie<HTMLSpanElement>(`dl:${dl.id}`, zapnuta ? popis : '')

  const prepni = () => {
    const p = prepniDlazdicu(akcia, konfig, dl.id)
    const hlavicka = selDlazdice(dl.id)
    // prvá vec v module s pôvodnými položkami: oznam povie, že pôvodné ostali (kolo k19 A1); vec, ktorá už je medzi
    // pôvodnými položkami, povie, že je v ponuke dvakrát (kolo k24 a-B2)
    const prva = p.zapnuta ? oznamZapnutiaDlazdice(z, dl, modul.polozky, vm) : null
    // kus išiel do miestnosti, ktorá už má inú vec rovnakého druhu (kazetová vedľa nástennej – kolo k22 B5): oznam to
    // povie s Vrátiť; miesto sa nemení
    const kam = p.zapnuta ? kamPridane(definicia, konfig, p.konfig, akcia.miestnosti) : null
    const oznam = kam && kam.uz.length > 0 ? `Pridané: ${dl.nazov}${dovetokKam(kam)}` : prva
    flushSync(() => {
      if (!zmen(p.konfig, p.zapnuta ? (oznam ? { oznam, fokus: hlavicka } : undefined) : { oznam: `Odobraté: ${dl.nazov}`, fokus: hlavicka })) return
      otvor(p.zapnuta ? p.vyskyt : null)
    })
  }

  return (
    <div data-rz="dlazdica" data-dlazdica={dl.id} data-zapnuta={zapnuta || undefined} data-vec="" className={cx(BOX_DLAZDICE, zapnuta && BOX_ZAPNUTEJ, zapnuta && 'col-span-full')}>
      {upravy ? (
        <button type="button" aria-pressed={zapnuta} onClick={prepni} title={zapnuta ? `Odobrať: ${dl.nazov}` : undefined} data-rz="hlavicka-dlazdice" data-dlazdica={dl.id} className={HLAVICKA}>
          <ObsahHlavicky ikona={dl.ikona} nazov={dl.nazov} popis={popis} zapnuta={zapnuta} bezCeny={vypnuta?.bezCeny ?? (jeVec(dl) && vecBezVyberu(dl) && !doplnok && bezCenyVeci)} priklad={vypnuta?.priklad === true} popisRef={sumaRef} />
        </button>
      ) : (
        <div className={HLAVICKA} data-rz="hlavicka-dlazdice" data-dlazdica={dl.id}>
          <ObsahHlavicky ikona={dl.ikona} nazov={dl.nazov} popis={popis} zapnuta={zapnuta} bezCeny={vypnuta?.bezCeny ?? (jeVec(dl) && vecBezVyberu(dl) && !doplnok && bezCenyVeci)} />
        </div>
      )}
      {zapnuta && (
        <div className="mx-3.5 flex flex-col gap-3 border-t border-line pb-3.5 pt-3 max-md:mx-3" data-rz="telo-dlazdice">
          {prvy && vysledokPrveho ? (
            <TeloDoplnku dl={dl} vyskyt={prvy} vysledok={vysledokPrveho} />
          ) : (
            <div className="flex flex-col gap-2">
              {vyskyty.map((v) => {
                const r = gen.vyskyty[v.id] as VysledokVyskytu | undefined
                return r ? <VyskytDlazdice key={v.id} dl={dl} vyskyt={v} vysledok={r} /> : null
              })}
            </div>
          )}
          {upravy && dl.opakovanie && (
            <Button
              variant="pridat"
              size="sm"
              className="self-start max-md:whitespace-normal max-md:text-left"
              data-rz="pridat-vyskyt"
              onClick={() => {
                const p = pridajVyskyt(akcia, konfig, dl.id)
                flushSync(() => {
                  if (zmen(p.konfig) && p.vyskyt) otvor(p.vyskyt)
                })
                if (p.vyskyt) document.querySelector(`[data-rz="vyskyt"][data-vyskyt="${CSS.escape(p.vyskyt)}"]`)?.scrollIntoView({ block: 'nearest' })
              }}
            >
              <Icon name="plus" size={16} />
              Pridať {dl.opakovanie.pridatText}
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
