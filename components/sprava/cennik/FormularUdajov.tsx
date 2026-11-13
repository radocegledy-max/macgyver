'use client'

import { useId, useState } from 'react'
import { klucSekcie, rovnakaMj, type PoleUdajaCennika } from '@/lib/cennik'
import { mjL } from '@/lib/kalkulacia/format'
import { popisPola } from '@/lib/konfigurator/udaje'
import { cisloNaDveMiesta, MODULY } from '@/lib/moduly'
import type { ChybyFormulara, FormularPolozky } from './formular'
import { poliaUdajovFormulara } from './formular'
import type { KontextCennika } from './kontext'
import { PoleCennika, TextCennika, VyberCennika } from './polia'
import { sablonaModulu } from './stav'

const VLASTNA = '\u0000vlastna'

export type FormularUdajovProps = {
  f: FormularPolozky
  onZmena: (f: FormularPolozky) => void
  chyby: ChybyFormulara
  kontext: KontextCennika
  /** názov dostane focus pri otvorení panela (nová položka, kópia) */
  fokusNazov?: boolean
}

/**
 * Polia položky cenníka (nová aj úprava): názov, konfigurátor, sekcia zo šablóny konfigurátora (alebo vlastná),
 * MJ z číselníka, údaje podľa konfigurátora (lib/konfigurator/udaje.ts, bez miestnosti), dodávateľ, kód, predvolené
 * množstvo, väzba na výmeru, popis (voľný opis pre asistenta AI) a interná poznámka. Chyba je pri poli (`chyby`
 * podľa cesty Zod).
 */
export function FormularUdajov({ f, onZmena, chyby, kontext, fokusNazov }: FormularUdajovProps) {
  const id = useId()
  const sablona = sablonaModulu(kontext.sablony, f.modulKod || null)
  const vSablone = f.sekcia.trim() === '' || sablona.some((s) => klucSekcie(s.nazov) === klucSekcie(f.sekcia))
  const [vlastna, setVlastna] = useState(false)
  const jeVlastna = vlastna || !vSablone
  const zmen = <K extends keyof FormularPolozky>(k: K, v: FormularPolozky[K]) => onZmena({ ...f, [k]: v })
  const zmenUdaj = (pole: PoleUdajaCennika, v: string) => onZmena({ ...f, udaje: { ...f.udaje, [pole]: v } })

  const jednotky = kontext.jednotky.filter((j) => j.aktivna)
  const vybranaMj = f.mj.trim() === '' ? '' : (jednotky.find((j) => rovnakaMj(j.znacka, f.mj))?.znacka ?? f.mj)
  const mjMimo = vybranaMj !== '' && !jednotky.some((j) => j.znacka === vybranaMj)
  const dodavatelia = kontext.dodavatelia.filter((d) => d.aktivny || d.id === f.dodavatelId)

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <PoleCennika
        popis="Názov položky"
        value={f.nazov}
        onChange={(e) => zmen('nazov', e.currentTarget.value)}
        chyba={chyby.nazov}
        required
        data-autofocus={fokusNazov ? '' : undefined}
        className="sm:col-span-2"
      />
      <VyberCennika
        popis="Konfigurátor"
        value={f.modulKod}
        chyba={chyby.modulKod}
        onChange={(e) => {
          const modulKod = e.currentTarget.value
          const novaSablona = sablonaModulu(kontext.sablony, modulKod || null)
          const ostava = novaSablona.some((s) => klucSekcie(s.nazov) === klucSekcie(f.sekcia))
          setVlastna(false)
          onZmena({ ...f, modulKod, sekcia: ostava ? f.sekcia : '' })
        }}
      >
        {f.modulKod === '' && <option value="">Vyberte konfigurátor</option>}
        {MODULY.map((m) => (
          <option key={m.kod} value={m.kod}>
            {cisloNaDveMiesta(m.cislo)} {m.nazov}
          </option>
        ))}
      </VyberCennika>
      <div>
        <VyberCennika
          popis="Sekcia"
          value={jeVlastna ? VLASTNA : f.sekcia.trim() === '' ? '' : (sablona.find((s) => klucSekcie(s.nazov) === klucSekcie(f.sekcia))?.nazov ?? f.sekcia)}
          chyba={jeVlastna ? undefined : chyby.sekcia}
          disabled={f.modulKod === ''}
          onChange={(e) => {
            const v = e.currentTarget.value
            if (v === VLASTNA) {
              setVlastna(true)
              return
            }
            setVlastna(false)
            zmen('sekcia', v)
          }}
          napoveda={sablona.length === 0 && f.modulKod !== '' ? 'Konfigurátor zatiaľ nemá šablónu sekcií (Správa → Číselníky).' : undefined}
        >
          {sablona.map((s) => (
            <option key={s.id} value={s.nazov}>
              {s.nazov}
            </option>
          ))}
          <option value="">Nezaradené</option>
          <option value={VLASTNA}>Vlastná sekcia…</option>
        </VyberCennika>
        {jeVlastna && (
          <PoleCennika
            popis="Názov vlastnej sekcie"
            value={f.sekcia}
            onChange={(e) => zmen('sekcia', e.currentTarget.value)}
            chyba={chyby.sekcia}
            napoveda="Sekcia mimo šablóny sa v konfigurátore ukáže za sekciami šablóny."
            className="mt-2"
          />
        )}
      </div>
      <VyberCennika popis="MJ" value={vybranaMj} chyba={chyby.mj} onChange={(e) => zmen('mj', e.currentTarget.value)}>
        <option value="">bez MJ</option>
        {jednotky.map((j) => (
          <option key={j.znacka} value={j.znacka}>
            {j.nazov ? `${j.znacka} – ${j.nazov}` : j.znacka}
          </option>
        ))}
        {mjMimo && <option value={vybranaMj}>{mjL(vybranaMj)} (mimo číselníka)</option>}
      </VyberCennika>
      <VyberCennika popis="Dodávateľ" value={f.dodavatelId} chyba={chyby.dodavatelId} onChange={(e) => zmen('dodavatelId', e.currentTarget.value)}>
        <option value="">Bez dodávateľa</option>
        {dodavatelia.map((d) => (
          <option key={d.id} value={d.id}>
            {d.aktivny ? d.nazov : `${d.nazov} (neaktívny)`}
          </option>
        ))}
      </VyberCennika>

      {poliaUdajovFormulara(f).map((pole) =>
        pole === 'popis' ? (
          <TextCennika
            key={pole}
            popis={popisPola(f.modulKod, pole)}
            value={f.udaje[pole] ?? ''}
            onChange={(e) => zmenUdaj(pole, e.currentTarget.value)}
            chyba={chyby[`udaje.${pole}`] ?? (pole === 'popis' ? chyby.udaje : undefined)}
            className="sm:col-span-2"
          />
        ) : (
          <PoleCennika
            key={pole}
            popis={popisPola(f.modulKod, pole)}
            value={f.udaje[pole] ?? ''}
            onChange={(e) => zmenUdaj(pole, e.currentTarget.value)}
            chyba={chyby[`udaje.${pole}`]}
          />
        ),
      )}

      <PoleCennika
        popis="Kód v cenníku"
        value={f.kod}
        onChange={(e) => zmen('kod', e.currentTarget.value)}
        chyba={chyby.kod}
        napoveda="Nepovinný, v cenníku jedinečný – import podľa neho páruje riadky."
      />
      <PoleCennika
        popis="Predvolené množstvo"
        inputMode="decimal"
        placeholder="1"
        jednotka={f.mj.trim() ? mjL(f.mj) : undefined}
        value={f.predvoleneMnozstvo}
        onChange={(e) => zmen('predvoleneMnozstvo', e.currentTarget.value)}
        chyba={chyby.predvoleneMnozstvo}
        napoveda="Množstvo pri pridaní do zákazky; prázdne = 1."
      />
      <PoleCennika
        popis="Väzba na výmeru"
        list={`${id}-vazby`}
        placeholder="napr. steny"
        value={f.predvolenaVazba}
        onChange={(e) => zmen('predvolenaVazba', e.currentTarget.value)}
        chyba={chyby.predvolenaVazba}
        napoveda="Kód výmery zákazky; ak ho zákazka má, množstvo sa naviaže na výmeru."
        className="sm:col-span-2"
      />
      <datalist id={`${id}-vazby`}>
        {kontext.vazby.map((v) => (
          <option key={v} value={v} />
        ))}
      </datalist>
      <TextCennika
        popis="Popis"
        value={f.popis}
        onChange={(e) => zmen('popis', e.currentTarget.value)}
        chyba={chyby.popis}
        napoveda="Nepovinný voľný opis položky – pomáha asistentovi AI vybrať ju správne. Do ponuky pre klienta nejde."
        className="sm:col-span-2"
      />
      <TextCennika
        popis="Interná poznámka"
        value={f.poznamka}
        onChange={(e) => zmen('poznamka', e.currentTarget.value)}
        chyba={chyby.poznamka}
        napoveda="Vidí ju iba firma, do ponuky pre klienta sa nedostane."
        className="sm:col-span-2"
      />
    </div>
  )
}
