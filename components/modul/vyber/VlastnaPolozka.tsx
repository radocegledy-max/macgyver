'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { cx } from '@/components/ui/cx'
import { NahladObrazka } from '@/components/ui/Obrazok'
import { Pole, VyberPola } from '@/components/ui/Pole'
import { predajCennika, rovnakaMj } from '@/lib/cennik'
import { eur, mjL, type Cislo } from '@/lib/kalkulacia'
import { mjPolozky, vlastnaPolozka, type CielPridania, type PoleVlastnej, type VstupVlastnejPolozky } from '@/lib/konfigurator/vyber'
import { modulPodlaKodu } from '@/lib/moduly'
import { hladajVCenniku, ulozDoCennika } from '@/lib/sprava/akcie'
import type { PolozkaKonfiguratora } from '@/lib/sprava/typy'
import { useObchod } from '@/lib/store/react'
import { useKonfigurator } from '../KonfiguratorKontext'
import { oznamCitacke } from '../oznamenie'
import { useDataVyberu } from './DataVyberu'
import { useAkcieVyberu } from './useAkcieVyberu'

/** Malý náhľad obrázka v návrhu z cenníka (návrh je celý tlačidlo – náhľad sa nezväčšuje, iba ukazuje). */
const NAHLAD_NAVRHU = 'size-10 rounded-[10px]'
/** od koľkých znakov našepkávať */
const OD_ZNAKOV = 2

type Navrhy = { dotaz: string; polozky: PolozkaKonfiguratora[] } | null

/**
 * „+ Vlastná položka“ (tiché tlačidlo v päte tabuľky položiek) v dialógu: pole Názov s našepkávaním z cenníka celej firmy
 * (`hladajVCenniku`, položky tohto konfigurátora prvé) – výber návrhu pridá položku cenníka do tohto kroku; inak
 * „Pridať položku“ založí položku mimo cenníka (názov, MJ z číselníka, množstvo, nákup / MJ) s voľbou „Uložiť aj
 * do cenníka“ (Admin, Rozpočtár). Po pridaní sa dialóg zavrie a focus ide na pole množstva nového riadku.
 */
export function VlastnaPolozka({ ciel, prirazka, onZavri }: { ciel: CielPridania; prirazka: Cislo; onZavri: () => void }) {
  const obchod = useObchod()
  const { kod, vykonaj, korenRef } = useKonfigurator()
  const data = useDataVyberu()
  const akcie = useAkcieVyberu()
  const id = useId()
  const [formular, setFormular] = useState<VstupVlastnejPolozky>(() => ({
    nazov: '',
    // kus, ak ho číselník má – prvá jednotka číselníka (m²) by vlastnú položku (zrkadlo, batéria) ticho dala na plochu
    mj: data.merneJednotky.find((z) => rovnakaMj(z, 'ks')) ?? data.merneJednotky[0] ?? 'ks',
    mnozstvo: '1',
    nakup: '',
  }))
  const [navrhy, setNavrhy] = useState<Navrhy>(null)
  const [chyby, setChyby] = useState<Partial<Record<PoleVlastnej, string>>>({})
  const [doCennika, setDoCennika] = useState(false)
  const [stav, setStav] = useState<{ druh: 'nic' | 'uklada' } | { druh: 'chyba'; text: string }>({ druh: 'nic' })
  const poradie = useRef(0)
  const smieCennik = data.ulozitDoCennika && !data.bezPravaCennika && data.cennik !== null

  const dotaz = formular.nazov.trim()
  useEffect(() => {
    if (dotaz.length < OD_ZNAKOV) return
    const cislo = ++poradie.current
    const t = setTimeout(() => {
      void hladajVCenniku(dotaz, { modulKod: kod, limit: 6, prirazka }).then((v) => {
        if (cislo !== poradie.current) return
        setNavrhy({ dotaz, polozky: v.ok ? v.polozky : [] })
      })
    }, 220)
    return () => clearTimeout(t)
  }, [dotaz, kod, prirazka])
  const aktualne = navrhy !== null && navrhy.dotaz === dotaz && dotaz.length >= OD_ZNAKOV ? navrhy.polozky : null
  // náhľady: ak má obrázok aspoň jeden návrh, miesto naň majú všetky
  const nahladNavrhov = aktualne?.some((p) => p.obrazok !== null) ?? false

  /** Dialóg sa zavrie a focus ide na množstvo novej položky (riadok je pod dialógom). */
  const zavriNa = (polozkaId: string) => {
    flushSync(onZavri)
    akcie.fokusNaPolozku(polozkaId)
  }

  const vyber = (p: PolozkaKonfiguratora) => {
    const polozkaId = akcie.pridajZCennika(ciel, p)
    if (polozkaId) zavriNa(polozkaId)
  }

  const pridajNovu = async () => {
    if (stav.druh !== 'nic') return
    const nova = vlastnaPolozka(globalThis.crypto.randomUUID(), formular)
    if (!nova.ok) {
      setChyby(nova.chyby)
      return
    }
    const polozkaId = akcie.pridajVlastnu(ciel, nova.polozka)
    if (!polozkaId) return
    if (!doCennika || !smieCennik) return zavriNa(polozkaId)
    // uloženie do cenníka: dialóg ostane otvorený, kým server nepovie výsledok
    setStav({ druh: 'uklada' })
    await obchod.cakajNaUlozenie()
    const v = await ulozDoCennika({ verziaId: data.verziaId, modulKod: kod, polozkaId, ciel: { druh: 'nova', katalogPolozkaId: globalThis.crypto.randomUUID() } })
    if (!v.ok) {
      if (v.dovod === 'pristup') data.nastavBezPravaCennika()
      setStav({ druh: 'chyba', text: `Položka je v ponuke, ale do cenníka sa neuložila: ${v.sprava}` })
      oznamCitacke(korenRef.current, v.sprava)
      return
    }
    vykonaj(v.operacie)
    oznamCitacke(korenRef.current, 'Položka je pridaná a uložená aj v cenníku.')
    zavriNa(polozkaId)
  }

  const zmen = (kluc: PoleVlastnej, hodnota: string) => {
    setFormular((f) => ({ ...f, [kluc]: hodnota }))
    setChyby((c) => ({ ...c, [kluc]: undefined }))
  }
  const mj = mjPolozky(formular.mj)
  const jednotky = data.merneJednotky.length > 0 ? data.merneJednotky : null
  const pridana = stav.druh === 'chyba'

  return (
    <Dialog
      otvoreny
      onZavri={onZavri}
      nadpis="Vlastná položka"
      popis={`Pridá sa do sekcie „${ciel.nazov}“. Najprv hľadáme v cenníku firmy.`}
      sirka="siroky"
      rz="dialog-vlastnej-polozky"
      paticka={
        <>
          <Button variant="quiet" size="md" onClick={onZavri}>
            {pridana ? 'Zavrieť' : 'Zrušiť'}
          </Button>
          {!pridana && (
            <Button type="submit" form={`${id}-f`} variant="primary" size="md" disabled={stav.druh === 'uklada'}>
              {stav.druh === 'uklada' ? 'Ukladá sa do cenníka…' : 'Pridať položku'}
            </Button>
          )}
        </>
      }
    >
      <form
        id={`${id}-f`}
        noValidate
        aria-label="Nová položka"
        onSubmit={(e) => {
          e.preventDefault()
          // až po odoslaní: pridanie dialóg zavrie a React po obsluhe ešte číta formulár (FormData s tlačidlom)
          queueMicrotask(() => void pridajNovu())
        }}
        className="grid gap-4"
      >
        <Pole
          popis="Názov"
          value={formular.nazov}
          onChange={(e) => zmen('nazov', e.currentTarget.value)}
          chyba={chyby.nazov}
          placeholder="napr. Zrkadlo 60 × 80 cm"
          data-autofocus=""
          aria-describedby={`${id}-stav`}
          maxLength={500}
          disabled={pridana}
        />
        <p id={`${id}-stav`} role="status" className="sr-only">
          {aktualne === null ? '' : aktualne.length > 0 ? `${aktualne.length} návrhov z cenníka` : 'V cenníku nič nesedí'}
        </p>
        {aktualne !== null && aktualne.length > 0 && !pridana && (
          <div>
            <p className="stitok-stlpca text-ink-2">V cenníku firmy</p>
            <ul aria-label="Návrhy z cenníka" className="mt-1.5 overflow-hidden rounded-card border border-line bg-card">
              {aktualne.map((p) => {
                const predaj = predajCennika(p.cena, prirazka)
                const inyModul = p.modulKod !== kod ? modulPodlaKodu(p.modulKod)?.nazov : null
                return (
                  <li key={p.id} className="border-t border-line-2 first:border-t-0">
                    <button
                      type="button"
                      onClick={() => vyber(p)}
                      className="flex min-h-14 w-full flex-wrap items-center gap-x-3 gap-y-0.5 px-4 py-2 text-left transition-colors duration-150 hover:bg-vybrany"
                    >
                      {nahladNavrhov && (p.obrazok ? <NahladObrazka obrazok={p.obrazok} className={NAHLAD_NAVRHU} /> : <span aria-hidden="true" className={cx(NAHLAD_NAVRHU, 'shrink-0')} />)}
                      <span className="min-w-0 flex-1 basis-48">
                        <span className="block text-[15px] font-bold leading-5 wrap-break-word">{p.nazov}</span>
                        <span className="block text-[13px] text-ink-2">{inyModul ? `${inyModul} · ${p.sekcia || 'bez sekcie'}` : p.sekcia || 'bez sekcie'}</span>
                      </span>
                      <span className="whitespace-nowrap num">
                        {predaj.predajMj === null ? (
                          <span className="text-ink-2">bez ceny</span>
                        ) : (
                          <>
                            <strong className="font-bold">{eur(predaj.predajMj)}</strong> <span className="text-ink-2">/ {mjL(p.mj)}</span>
                          </>
                        )}
                      </span>
                      <span className="text-[13px] font-extrabold text-accent-ink">
                        + Pridať<span className="sr-only"> z cenníka</span>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
            <p className="mt-2 text-[13px] text-ink-2">Nič z toho? Doplňte údaje a pridajte novú položku.</p>
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-3">
          {jednotky ? (
            <VyberPola popis="MJ" value={formular.mj} onChange={(e) => zmen('mj', e.currentTarget.value)} disabled={pridana}>
              {(jednotky.includes(formular.mj) ? jednotky : [formular.mj, ...jednotky]).map((z) => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
            </VyberPola>
          ) : (
            <Pole popis="MJ" value={formular.mj} onChange={(e) => zmen('mj', e.currentTarget.value)} maxLength={20} disabled={pridana} />
          )}
          <Pole
            popis={`Množstvo${mj ? ` (${mjL(mj)})` : ''}`}
            inputMode="decimal"
            value={formular.mnozstvo}
            onChange={(e) => zmen('mnozstvo', e.currentTarget.value)}
            chyba={chyby.mnozstvo}
            disabled={pridana}
          />
          <Pole
            popis="Nákup / MJ (nepovinné)"
            inputMode="decimal"
            jednotka="€"
            value={formular.nakup}
            onChange={(e) => zmen('nakup', e.currentTarget.value)}
            chyba={chyby.nakup}
            disabled={pridana}
          />
        </div>
        {smieCennik && !pridana && (
          // štítok zaškrtnutia ako v Správe (14 px / 700, text – `text-base` je v aplikácii 14 px)
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-base font-bold text-ink">
            <input type="checkbox" checked={doCennika} onChange={(e) => setDoCennika(e.currentTarget.checked)} className="shrink-0" />
            Uložiť aj do cenníka
          </label>
        )}
        {pridana && (
          <p role="alert" className="rounded-xl bg-error-soft px-3.5 py-2.5 text-sm font-medium text-error">
            {stav.text}
          </p>
        )}
      </form>
    </Dialog>
  )
}
