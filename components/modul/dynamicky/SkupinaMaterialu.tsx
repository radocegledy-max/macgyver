'use client'

import { useMemo } from 'react'
import { ButtonLink, Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { useZvyraznenie } from '@/components/ui/useZvyraznenie'
import { eur, type Suma } from '@/lib/kalkulacia'
import { hodnotyVyskytu } from '@/lib/kalkulacia/konfigurator'
import type { Dlazdica, Vyskyt, VysledokVyskytu } from '@/lib/kalkulacia/konfigurator/typy'
import { jeZapnuta, prepniDlazdicu } from '@/lib/konfigurator/dynamicky/akcie'
import { adresaPrace, skupinaPohladu, sumaKlucov, vetaStisenejSkupiny, vychadzaSkupiny } from '@/lib/konfigurator/dynamicky/pohlad'
import { useDynamicky } from './KontextDynamicky'
import { ParameterVolby } from './ParameterVolby'
import { EsteSaHodi } from './EsteSaHodi'
import { RiadokMaterialu, RiadokVlastnehoMaterialu } from './RiadokMaterialu'

/** Suma skupiny: riadky skupiny a jej vlastného materiálu (engine `sucetRiadkov`). */
export function useSumaSkupiny(dl: Dlazdica): Suma | null {
  const { konfig, gen, sumy } = useDynamicky()
  return useMemo(() => {
    const stav = konfig.dlazdice[dl.id]
    const v = stav?.zapnuta ? stav.vyskyty[0] : undefined
    const r = v ? gen.vyskyty[v.id] : undefined
    if (!r) return null
    const vlastne = konfig.vlastneDlazdice.filter((x) => x.skupina === dl.id).flatMap((x) => konfig.dlazdice[x.id]?.vyskyty.flatMap((y) => gen.vyskyty[y.id]?.riadky ?? []) ?? [])
    return sumaKlucov([...r.riadky, ...vlastne], sumy.ids, sumy.vm)
  }, [konfig, gen, sumy, dl.id])
}

/**
 * Telo zapnutej skupiny materiálu (docs/KONFIGURATOR-MATERIAL.md §6 `SkupinaMaterialu`, ukážka `htmlTeloSk`): riadky
 * uplatnených súčastí (neuplatnené sa nekreslia – priečka na sadrokartón vymení zoznam), vlastný materiál skupiny,
 * rezerva 0 / 5 / 10 / 15 % (iba ak ju niektorý riadok ráta), „Ešte sa hodí“ a „Spolu za materiál na …“.
 */
export function SkupinaMaterialu({ dl, vyskyt, vysledok }: { dl: Dlazdica; vyskyt: Vyskyt; vysledok: VysledokVyskytu }) {
  const { z, konfig, gen, upravy } = useDynamicky()
  const s = useMemo(() => skupinaPohladu(z, dl, vyskyt, vysledok), [z, dl, vyskyt, vysledok])
  const vlastne = konfig.vlastneDlazdice.filter((x) => x.skupina === dl.id && (upravy || jeZapnuta(konfig, x.id)))
  const suma = useSumaSkupiny(dl)
  const sumaRef = useZvyraznenie<HTMLSpanElement>(`sks:${dl.id}`, suma?.zaokruhlene ?? '')
  const hodnoty = hodnotyVyskytu(konfig, dl, vyskyt)
  const krok = vysledok.krok
  // „· vychádza 2,30 € na m²“ (kolo k25) – suma skupiny ÷ množstvo práce
  const vychadza = vychadzaSkupiny(suma?.presne ?? null, vysledok.praca)
  return (
    <>
      <div className="flex flex-col" data-rz="riadky-materialu">
        {s.riadky.map((r) => (
          <RiadokMaterialu key={r.id} dl={dl} vyskyt={vyskyt} r={r} />
        ))}
        {vlastne.map((v) => {
          const vy = konfig.dlazdice[v.id]?.vyskyty[0]
          return <RiadokVlastnehoMaterialu key={v.id} v={v} vysledok={vy ? gen.vyskyty[vy.id] : undefined} />
        })}
      </div>
      {(s.rezerva || upravy) && (
        <div className="flex flex-col gap-2 border-t border-dashed border-line pt-3">
          {s.rezerva && <ParameterVolby dl={dl} vyskyt={vyskyt} hodnoty={hodnoty} parameter={s.rezerva} farba={null} poznamka="iba pre materiál z plochy a dĺžky" />}
          <EsteSaHodi dl={dl} vyskyt={vyskyt} krok={krok} cipy={s.esteSaHodi} />
        </div>
      )}
      <div className="flex items-baseline justify-between gap-2.5 border-t border-dashed border-line pt-2.5">
        <span className="text-[13px] text-ink-2">
          Spolu za {dl.nazov.charAt(0).toLowerCase() + dl.nazov.slice(1)}
          {vychadza && (
            <span className="num" data-rz="vychadza-skupiny">
              {' · '}
              {vychadza}
            </span>
          )}
        </span>
        <span ref={sumaRef} className="-mr-1 rounded-md px-1 text-[19px] font-extrabold tracking-[-0.01em] num" data-rz="spolu-skupiny">
          {eur(suma?.zaokruhlene ?? '0')}
        </span>
      </div>
    </>
  )
}

/**
 * Stíšená skupina (ukážka `htmlStisena`): práca, ku ktorej materiál patrí, už v zákazke nie je – „Táto práca už
 * v zákazke nie je – materiál sa neráta.“ (pri vypnutom zdrojovom konfigurátore veta o ňom), riadky, ktoré sa nerátajú, „Odobrať“ (vypne skupinu, oznam s Vrátiť;
 * po vrátení práce sa ponúkne s pôvodným stavom) a „Upraviť práce“ (01).
 */
export function StisenaSkupina({ dl, vyskyt }: { dl: Dlazdica; vyskyt: Vyskyt }) {
  const { z, konfig, zmen, akcia, upravy } = useDynamicky()
  const mena = [
    ...dl.sucasti.filter((s) => (vyskyt.sucasti[s.id]?.zapnuta ?? s.zapnuta) && (s.ak ?? null) === null).map((s) => s.nazov),
    ...konfig.vlastneDlazdice.filter((x) => x.skupina === dl.id).map((x) => x.nazov),
  ]
  const unikatne = [...new Set(mena)]
  const upravit = adresaPrace(z, dl)
  return (
    <div className="flex flex-col gap-2" data-rz="stisena-skupina">
      <p className="flex items-start gap-2 font-bold text-ink">
        <Icon name="upozornenie" size={16} className="mt-0.5 shrink-0 text-ink-2" />
        <span>{vetaStisenejSkupiny(z, dl)}</span>
      </p>
      {unikatne.length > 0 && <p className="ml-6 text-[13px] text-ink-2 max-md:ml-0">{unikatne.join(', ')}</p>}
      {upravy && (
        <div className="ml-6 flex flex-wrap gap-2 max-md:ml-0">
          <Button
            variant="secondary"
            size="sm"
            data-rz="odobrat-skupinu"
            onClick={() => {
              const p = prepniDlazdicu(akcia, konfig, dl.id)
              zmen(p.konfig, { oznam: `Odobraté: ${dl.nazov}`, fokus: `[data-rz="hlavicka-dlazdice"][data-dlazdica="${CSS.escape(dl.id)}"]` })
              requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-rz="nadpis-kroku"]')?.focus({ preventScroll: true }))
            }}
          >
            <Icon name="zavriet" size={16} />
            Odobrať
          </Button>
          {upravit && (
            <ButtonLink href={upravit} variant="quiet" size="sm" data-rz="upravit-prace">
              Upraviť práce
            </ButtonLink>
          )}
        </div>
      )}
    </div>
  )
}
