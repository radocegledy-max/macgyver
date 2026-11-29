'use client'

import { useMemo } from 'react'
import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { pridajZoStartu } from '@/lib/kalkulacia/konfigurator'
import type { Krok } from '@/lib/kalkulacia/konfigurator/typy'
import { zapniDlazdicu } from '@/lib/konfigurator/dynamicky/akcie'
import { dovetokKam, kamPridane } from '@/lib/konfigurator/dynamicky/kam'
import { krokDlazdice, odporucaniaKroku, type OdporucaniePohladu } from '@/lib/konfigurator/dynamicky/pohlad'
import { selDlazdice } from './DlazdicaPrace'
import { useDynamicky } from './KontextDynamicky'

/**
 * Odporúčania kroku (predloha `.odp`): „K búraniu sa hodí kontajner na odpad · **230,40 €**“ – odhad ceny z enginu
 * (`odhadVolieb`) – a vedľajšie „Pridať“ (zapne dlaždicu, aj v inom kroku; oznam s Vrátiť). Iba pri úpravách.
 * Odporúčanie s výskytom (03 – „V Stavbe – práca sa stierkuje a maľuje …“) má text tlačidla z definície so sumou
 * („Zložiť a vrátiť · 374,00 €“) a klik pridá výskyt ako rýchly štart (`pridajZoStartu`, jedno Vrátiť). Odporúčanie
 * z iného konfigurátora v module s pôvodnými položkami povie pod vetou, že návrh sa pridá k nim (kolo k19 A2). Odporúčanie,
 * ktoré dá kusy vecí do miestností, povie pod vetou kam a čo rovnakého druhu tam už je („Do miestnosti Kúpeľňa – Kúpeľňa
 * už má otočné dvere.“) a oznam po kliku to zopakuje (kolo k22 B5 – miesto sa nemení).
 */
export function Odporucania({ krok }: { krok: Krok }) {
  const { z, konfig, zmen, akcia, definicia, upravy } = useDynamicky()
  const odporucania = useMemo(() => (upravy ? odporucaniaKroku(z, krok) : []), [z, krok, upravy])
  if (odporucania.length === 0) return null

  const pridaj = (o: OdporucaniePohladu, nazov: string, ciel: Krok | undefined) => {
    // kam išli kusy vecí a čo rovnakého druhu tam už je (kolo k22 B5) – z toho istého výsledku, ktorý sa uloží
    const miesto = (po: typeof konfig) => {
      const k = kamPridane(definicia, konfig, po, akcia.miestnosti)
      return k ? dovetokKam(k) : ''
    }
    if (o.start) {
      const p = pridajZoStartu(definicia, o.start, konfig, akcia.miestnosti, akcia.vypocet, akcia.noveId, akcia.zdroje, akcia.ine)
      // odporúčanie po pridaní zmizne – Vrátiť vráti focus na hlavičku dlaždice
      if (zmen(p.konfig, { oznam: `${o.oznam ?? `Pridané: ${nazov}`}${miesto(p.konfig)}`, fokus: selDlazdice(o.dlazdica) })) {
        requestAnimationFrame(() => document.querySelector<HTMLElement>(selDlazdice(o.dlazdica))?.focus({ preventScroll: true }))
      }
      return
    }
    const po = zapniDlazdicu(akcia, konfig, o.dlazdica).konfig
    zmen(po, {
      oznam: `Pridané: ${nazov}${ciel && ciel.id !== krok.id ? ` (krok ${ciel.nazov})` : ''}${miesto(po)}`,
      fokus: `[data-rz="odporucanie"][data-dlazdica="${CSS.escape(o.dlazdica)}"] button`,
    })
  }

  return (
    <div className="flex flex-col gap-2" data-rz="odporucania">
      {odporucania.map((o) => {
        const ciel = definicia.kroky.find((k) => k.id === krokDlazdice(definicia, konfig, o.dlazdica))
        const nazov = ciel?.dlazdice.find((d) => d.id === o.dlazdica)?.nazov ?? o.dlazdica
        return (
          // kľúč je jedinečný v kroku (kolo k20 B2) – pri dvoch odporúčaniach na tú istú dlaždicu ostávala stará karta v DOM
          <div key={o.kluc} className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 rounded-card bg-accent-soft py-2 pl-3.5 pr-2 font-semibold text-accent-ink" data-rz="odporucanie" data-dlazdica={o.dlazdica}>
            <Icon name="ziarovka" size={18} />
            <span className="min-w-0 flex-1 basis-56">
              {o.tlacidlo ? (
                o.text
              ) : (
                <>
                  {o.text} · <b className="font-extrabold num">{o.odhad}</b>
                </>
              )}
              {/* odporúčanie z iného konfigurátora v module s pôvodnými položkami (kolo k19 A2) */}
              {o.povodne && (
                <span className="block font-medium" data-rz="odporucanie-povodne">
                  {o.povodne}
                </span>
              )}
              {/* kam pôjdu kusy a čo rovnakého druhu tam už je (kolo k22 B5) */}
              {o.miesto && (
                <span className="block font-medium" data-rz="odporucanie-miesto">
                  {o.miesto.veta}
                </span>
              )}
            </span>
            {/* prístupný názov celý v aria-label – „Pridať: Drez“ (s sr-only časťou Chromium čítal „Pridať : Drez“, fáza C k20) */}
            <Button
              variant="secondary"
              size="sm"
              className={o.tlacidlo ? 'max-md:whitespace-normal max-md:text-left' : undefined}
              onClick={() => pridaj(o, nazov, ciel)}
              aria-label={`${o.tlacidlo ? `${o.tlacidlo} · ${o.odhad}` : 'Pridať'}: ${nazov}`}
              data-rz="pridat-odporucanie"
            >
              <Icon name="plus" size={16} />
              {o.tlacidlo ? (
                <>
                  {o.tlacidlo} · <span className="num">{o.odhad}</span>
                </>
              ) : (
                'Pridať'
              )}
            </Button>
          </div>
        )
      })}
    </div>
  )
}
