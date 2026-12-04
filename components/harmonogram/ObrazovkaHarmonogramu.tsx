'use client'

import Link from 'next/link'
import { useMemo, useState, useTransition } from 'react'
import { Button, ButtonLink } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { HlavickaObrazovky } from '@/components/ui/HlavickaObrazovky'
import { Icon } from '@/components/ui/Icon'
import { Pole } from '@/components/ui/Pole'
import { Prepinac } from '@/components/ui/Prepinac'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { Segmented } from '@/components/ui/Segmented'
import { TichyBlok } from '@/components/ui/TichyBlok'
import {
  formatujDatumSk,
  navrhniHarmonogramZRozpoctu,
  vypocitajHarmonogram,
  vzorovyHarmonogramInterier,
  zostavMesiaceKalendara,
  type EtapaHarmonogramu,
  type HarmonogramZakazky,
  type SablonaHarmonogramu,
  type VstupRozpoctuPreHarmonogram,
} from '@/lib/harmonogram'
import { ulozHarmonogramZakazky } from '@/lib/harmonogram/akcie'
import { plural } from '@/lib/kalkulacia/format'
import { TRASY } from '@/lib/moduly'
import { DialogEtapy } from './DialogEtapy'
import { EditorEtap } from './EditorEtap'
import { KalendarHarmonogramu } from './KalendarHarmonogramu'

export type ObrazovkaHarmonogramuProps = {
  zakazkaId: string
  cisloZakazky: string
  nazovZakazky: string
  klient: string | null
  adresa: string | null
  pociatocny: HarmonogramZakazky
  ulozeny: boolean
  sablona: SablonaHarmonogramu
  rozpocet: VstupRozpoctuPreHarmonogram
  upravy: boolean
  vidiSpravu: boolean
}

type RezimZobrazenia = 'oba' | 'kalendar' | 'etapy'

const ADRESA_HARMONOGRAM_PDF = '/api/export/harmonogram-pdf'

/**
 * Krok 5 zákazky – Harmonogram prác a dodávok v nadväznostiach (Geppetto Apple HIG):
 * - Automaticky navrhnutý z rozpočtu zákazky (zapnutých konfigurátorov 01–18), s okamžitým prepočtom po každej zmene,
 * - Zjednotený 4-stĺpcový KPI pás (Začiatok · Odovzdanie · Trvanie · Etapy a profesie),
 * - Interaktívny mesačný kalendár verný reálnej A4 predlohe + tabuľkový editor nadväzností (FS / SS + posun),
 * - Export do tlačiteľného A4 na šírku PDF (1 mesiac = 1 strana).
 */
export function ObrazovkaHarmonogramu({
  zakazkaId,
  cisloZakazky,
  nazovZakazky,
  klient,
  adresa,
  pociatocny,
  ulozeny: bolUlozeny,
  sablona,
  rozpocet,
  upravy,
  vidiSpravu,
}: ObrazovkaHarmonogramuProps) {
  const [harmonogram, setHarmonogram] = useState<HarmonogramZakazky>(pociatocny)
  const [zmenene, setZmenene] = useState(!bolUlozeny)
  const [zobrazenie, setZobrazenie] = useState<RezimZobrazenia>('oba')
  const [zvyraznenaProfesia, setZvyraznenaProfesia] = useState<string | null>(null)
  const [otvorenaEtapa, setOtvorenaEtapa] = useState<{ rezim: 'nova' } | { rezim: 'uprava'; etapa: EtapaHarmonogramu } | null>(null)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const [uklada, startTransition] = useTransition()

  const vypocet = useMemo(() => vypocitajHarmonogram(harmonogram, sablona.profesie), [harmonogram, sablona.profesie])
  const mesiace = useMemo(
    () => zostavMesiaceKalendara(vypocet, harmonogram.preskakovatSviatky),
    [vypocet, harmonogram.preskakovatSviatky],
  )

  const pouziteProfesie = useMemo(() => {
    const mapa = new Map(vypocet.etapy.map((e) => [e.profesia.kod, e.profesia]))
    return [...mapa.values()].sort((a, b) => a.poradie - b.poradie)
  }, [vypocet.etapy])

  const zobrazovanaPoznamka =
    harmonogram.poznamka.trim() || (harmonogram.tyzdenZameraniaAuto ? vypocet.zameranie?.poznamka ?? '' : '')

  const aktualizuj = (zmena: (prev: HarmonogramZakazky) => HarmonogramZakazky) => {
    setHarmonogram((prev) => {
      const dalsi = zmena(prev)
      if (dalsi.tyzdenZameraniaAuto) {
        const novyVypocet = vypocitajHarmonogram(dalsi, sablona.profesie)
        if (novyVypocet.zameranie) {
          return { ...dalsi, poznamka: novyVypocet.zameranie.poznamka }
        }
      }
      return dalsi
    })
    setZmenene(true)
    setHlasenie(null)
  }

  const uloz = (poUlozeni?: () => void) => {
    if (!upravy) {
      poUlozeni?.()
      return
    }
    if (vypocet.cyklusIds.length > 0) {
      setHlasenie({ druh: 'chyba', text: 'Opravte najprv kruhovú nadväznosť (cyklus) medzi etapami.' })
      return
    }
    setHlasenie({ druh: 'pracuje', text: 'Ukladá sa harmonogram…' })
    startTransition(async () => {
      const v = await ulozHarmonogramZakazky(zakazkaId, harmonogram)
      if (!v.ok) {
        setHlasenie({ druh: 'chyba', text: v.sprava })
        return
      }
      setHarmonogram(v.harmonogram)
      setZmenene(false)
      setHlasenie({ druh: 'ok', text: 'Harmonogram prác je uložený.' })
      poUlozeni?.()
    })
  }

  const stiahniPdf = () => {
    const spustit = () => {
      const odkaz = document.createElement('a')
      odkaz.href = ADRESA_HARMONOGRAM_PDF
      odkaz.rel = 'noopener'
      document.body.appendChild(odkaz)
      odkaz.click()
      odkaz.remove()
    }
    if (upravy && zmenene) {
      uloz(spustit)
    } else {
      spustit()
    }
  }

  const zmenTrvanie = (id: string, delta: -1 | 1) => {
    aktualizuj((prev) => ({
      ...prev,
      etapy: prev.etapy.map((e) => (e.id === id ? { ...e, trvanieDni: Math.max(1, Math.min(365, e.trvanieDni + delta)) } : e)),
    }))
  }

  const posunEtapu = (id: string, smer: -1 | 1) => {
    aktualizuj((prev) => {
      const idx = prev.etapy.findIndex((e) => e.id === id)
      const ciel = idx + smer
      if (idx < 0 || ciel < 0 || ciel >= prev.etapy.length) return prev
      const kopia = [...prev.etapy]
      const [prvok] = kopia.splice(idx, 1)
      kopia.splice(ciel, 0, prvok as EtapaHarmonogramu)
      return { ...prev, etapy: kopia }
    })
  }

  const ulozEtapu = (nova: EtapaHarmonogramu) => {
    aktualizuj((prev) => {
      const existuje = prev.etapy.some((e) => e.id === nova.id)
      return {
        ...prev,
        etapy: existuje ? prev.etapy.map((e) => (e.id === nova.id ? nova : e)) : [...prev.etapy, nova],
      }
    })
    setOtvorenaEtapa(null)
  }

  const zmazEtapu = (id: string) => {
    aktualizuj((prev) => ({
      ...prev,
      etapy: prev.etapy
        .filter((e) => e.id !== id)
        .map((e) => ({ ...e, nadvaznosti: e.nadvaznosti.filter((n) => n.predchodcaId !== id) })),
    }))
    setOtvorenaEtapa(null)
  }

  const navrhniZRozpoctu = () => {
    const navrh = navrhniHarmonogramZRozpoctu(rozpocet, sablona, harmonogram.datumZaciatku, harmonogram.preskakovatSviatky)
    setHarmonogram(navrh)
    setZmenene(true)
    setHlasenie({ druh: 'ok', text: 'Harmonogram bol nanovo poskladaný zo zapnutých konfigurátorov zákazky.' })
  }

  const pouziVzorInterier = () => {
    const vzor = vzorovyHarmonogramInterier(harmonogram.datumZaciatku)
    setHarmonogram(vzor)
    setZmenene(true)
    setHlasenie({ druh: 'ok', text: 'Načítaná ukážková šablóna rekonštrukcie interiéru (s nadväznosťami).' })
  }

  return (
    <div className="flex flex-col gap-5" data-rz="obrazovka-harmonogramu">
      <HlavickaObrazovky
        nadpis="Harmonogram prác"
        popis={`Postup profesií v nadväznostiach · ${formatujDatumSk(vypocet.zaciatok)} – ${formatujDatumSk(vypocet.koniec)} (${plural(vypocet.celkovoPracovnychDni, 'pracovný deň', 'pracovné dni', 'pracovných dní')}).`}
        akcie={
          <div className="flex flex-wrap items-center gap-2">
            {upravy && (
              <Button variant={zmenene ? 'primary' : 'secondary'} disabled={uklada} onClick={() => uloz()} data-rz="ulozit-harmonogram">
                <Icon name="fajka" size={16} />
                {uklada ? 'Ukladá sa…' : zmenene ? 'Uložiť harmonogram' : 'Uložené'}
              </Button>
            )}
            <Button
              variant={upravy && zmenene ? 'secondary' : 'primary'}
              disabled={uklada || vypocet.cyklusIds.length > 0}
              onClick={stiahniPdf}
              data-rz="stiahnut-harmonogram-pdf"
            >
              <Icon name="sipkaDole" size={16} />
              Stiahnuť PDF (A4)
            </Button>
          </div>
        }
      />

      <RiadokStavu hlasenie={hlasenie} />

      {!bolUlozeny && zmenene && !hlasenie && (
        <TichyBlok className="flex flex-wrap items-center justify-between gap-3 text-[13.5px] text-ink-2">
          <span>
            Harmonogram sme automaticky navrhli podľa zapnutých konfigurátorov zákazky. Uprav dátum začiatku alebo
            nadväznosti a ulož ho pre tlač PDF.
          </span>
          {upravy && (
            <Button variant="secondary" size="sm" onClick={() => uloz()}>
              Uložiť návrh
            </Button>
          )}
        </TichyBlok>
      )}

      {vypocet.cyklusIds.length > 0 && (
        <div role="alert" className="rounded-card border border-error/30 bg-error-soft px-4 py-3 text-sm font-semibold text-error">
          V nadväznostiach vznikol cyklus (etapy na seba čakajú navzájom). Uprav predchodcov pri zvýraznených riadkoch nižšie.
        </div>
      )}

      {/* Geppetto 4-stĺpcový KPI pás */}
      <section
        aria-label="Súhrn harmonogramu"
        data-rz="harmonogram-kpi"
        className="grid grid-cols-1 divide-y divide-line overflow-hidden rounded-card border border-line bg-card sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x"
      >
        <div className="px-5 py-4 sm:border-b sm:border-r sm:border-line lg:border-b-0 lg:border-r-0">
          <span className="block text-[12px] font-semibold tracking-[0.02em] text-ink-2">Prevzatie stavby</span>
          <strong className="num mt-1 block text-[22px] font-bold leading-tight tracking-[-0.02em] text-ink">
            {formatujDatumSk(vypocet.zaciatok)}
          </strong>
          <span className="mt-1 block text-[12.5px] font-medium text-ink-2">Začiatok prác</span>
        </div>

        <div className="px-5 py-4 sm:border-b sm:border-line lg:border-b-0">
          <span className="block text-[12px] font-semibold tracking-[0.02em] text-ink-2">Odovzdanie diela</span>
          <strong className="num mt-1 block text-[22px] font-bold leading-tight tracking-[-0.02em] text-ink">
            {formatujDatumSk(vypocet.koniec)}
          </strong>
          <span className="mt-1 block text-[12.5px] font-medium text-ink-2">
            {plural(mesiace.length, 'kalendárny mesiac', 'kalendárne mesiace', 'kalendárnych mesiacov')}
          </span>
        </div>

        <div className="px-5 py-4 sm:border-r sm:border-line lg:border-r-0">
          <span className="block text-[12px] font-semibold tracking-[0.02em] text-ink-2">Celkové trvanie</span>
          <strong className="num mt-1 block text-[22px] font-bold leading-tight tracking-[-0.02em] text-ink">
            {plural(vypocet.celkovoPracovnychDni, 'prac. deň', 'prac. dni', 'prac. dní')}
          </strong>
          <span className="mt-1 block text-[12.5px] font-medium text-ink-2">
            {plural(vypocet.celkovoKalendarnychDni, 'kalendárny deň', 'kalendárne dni', 'kalendárnych dní')} (bez víkendov)
          </span>
        </div>

        <div className="px-5 py-4">
          <span className="block text-[12px] font-semibold tracking-[0.02em] text-ink-2">Zameranie a profesie</span>
          <strong className="num mt-1 block text-[22px] font-bold leading-tight tracking-[-0.02em] text-ink">
            {vypocet.zameranie ? `${vypocet.zameranie.tyzden}. týždeň ${vypocet.zameranie.rok}` : `${vypocet.etapy.length} etáp`}
          </strong>
          <span className="mt-1 block text-[12.5px] font-medium text-ink-2">
            {vypocet.etapy.length} etáp · {pouziteProfesie.length} profesií
          </span>
        </div>
      </section>

      {/* Ovládací panel harmonogramu (Geppetto biela karta) */}
      <section aria-label="Nastavenie harmonogramu" className="rounded-card border border-line bg-card p-4 sm:p-5">
        <div className="grid grid-cols-1 items-end gap-4 md:grid-cols-[200px_minmax(0,1fr)_auto]">
          <Pole
            popis="Začiatok (prevzatie stavby)"
            type="date"
            disabled={!upravy}
            value={harmonogram.datumZaciatku}
            onChange={(e) => {
              const val = e.currentTarget.value
              if (val) aktualizuj((prev) => ({ ...prev, datumZaciatku: val }))
            }}
          />

          <div className="flex items-end gap-2">
            <div className="min-w-0 flex-1">
              <Pole
                popis="Poznámka k termínom (v hlavičke kalendára a PDF)"
                disabled={!upravy}
                value={harmonogram.poznamka}
                placeholder={vypocet.zameranie?.poznamka ?? 'napr. Termíny platia, ak je priestor zameraný v 50. týždni…'}
                onChange={(e) =>
                  setHarmonogram((prev) => {
                    setZmenene(true)
                    return { ...prev, poznamka: e.currentTarget.value, tyzdenZameraniaAuto: false }
                  })
                }
              />
            </div>
            {upravy && vypocet.zameranie && (
              <Button
                variant="secondary"
                size="md"
                onClick={() =>
                  aktualizuj((prev) => ({
                    ...prev,
                    tyzdenZameraniaAuto: true,
                    poznamka: vypocet.zameranie?.poznamka ?? prev.poznamka,
                  }))
                }
                title="Automaticky dopočítať týždeň zamerania podľa najdlhšej výrobnej lehoty"
              >
                Dopočítať týždeň
              </Button>
            )}
          </div>

          <Segmented
            label="Zobrazenie harmonogramu"
            value={zobrazenie}
            onChange={setZobrazenie}
            options={[
              { value: 'oba', label: 'Oba' },
              { value: 'kalendar', label: 'Kalendár' },
              { value: 'etapy', label: 'Nadväznosti' },
            ]}
          />
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line-2 pt-3.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <Prepinac
              oznacenie="harmonogram-sviatky-stitok"
              zapnuty={harmonogram.preskakovatSviatky}
              disabled={!upravy}
              onPrepni={(zapnuty) => aktualizuj((prev) => ({ ...prev, preskakovatSviatky: zapnuty }))}
            />
            <span id="harmonogram-sviatky-stitok" className="text-[13.5px] font-semibold text-ink">
              Preskakovať slovenské sviatky
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {upravy && (
              <>
                <Button variant="secondary" size="sm" onClick={navrhniZRozpoctu} data-rz="navrhnut-z-rozpoctu">
                  <Icon name="vrstvy" size={14} />
                  Navrhnúť z rozpočtu
                </Button>
                <Button variant="quiet" size="sm" onClick={pouziVzorInterier}>
                  Vzor interiér
                </Button>
              </>
            )}
            <Link
              href={TRASY.diktatorZoZakazky(zakazkaId)}
              className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-line bg-card px-2.5 text-[13px] font-bold text-ink transition-colors hover:bg-card-2"
            >
              <Icon name="kalendar" size={14} />
              Otvoriť v Diktátorovi
            </Link>
            {vidiSpravu && (
              <Link
                href="/sprava/harmonogram"
                className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2.5 text-[13px] font-bold text-accent-ink transition-colors hover:bg-card-2"
              >
                Profesie a šablóna
                <Icon name="chevron" size={13} strokeWidth={2.4} />
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* Interaktívna legenda profesií */}
      {pouziteProfesie.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 px-1" role="group" aria-label="Filter profesií v kalendári">
          <button
            type="button"
            onClick={() => setZvyraznenaProfesia(null)}
            className={cx(
              'inline-flex min-h-8 items-center rounded-full border px-3 text-[12px] font-bold transition-colors',
              zvyraznenaProfesia === null
                ? 'border-accent bg-accent text-na-akcente'
                : 'border-line bg-card text-ink-2 hover:bg-card-2',
            )}
          >
            Všetky profesie
          </button>
          {pouziteProfesie.map((p) => {
            const aktivna = zvyraznenaProfesia === p.kod
            return (
              <button
                key={p.kod}
                type="button"
                onClick={() => setZvyraznenaProfesia((prev) => (prev === p.kod ? null : p.kod))}
                className={cx(
                  'inline-flex min-h-8 items-center gap-1.5 rounded-full border px-2.5 text-[12px] font-bold transition-colors',
                  aktivna ? 'border-accent bg-vybrany text-ink ramik-vybrany' : 'border-line bg-card text-ink hover:bg-card-2',
                )}
              >
                <span
                  aria-hidden="true"
                  className="size-3 rounded-full border border-black/15"
                  style={{ backgroundColor: p.farbaPozadia }}
                />
                {p.nazov}
              </button>
            )
          })}
        </div>
      )}

      {/* Mesačný kalendár */}
      {(zobrazenie === 'oba' || zobrazenie === 'kalendar') && (
        <KalendarHarmonogramu
          mesiace={mesiace}
          nazovZakazky={nazovZakazky}
          cisloZakazky={cisloZakazky}
          klient={klient}
          adresa={adresa}
          poznamka={zobrazovanaPoznamka}
          zvyraznenaProfesia={zvyraznenaProfesia}
          onVyberEtapu={
            upravy
              ? (id) => {
                  const najdena = harmonogram.etapy.find((e) => e.id === id)
                  if (najdena) setOtvorenaEtapa({ rezim: 'uprava', etapa: najdena })
                }
              : undefined
          }
        />
      )}

      {/* Tabuľka etáp a nadväzností */}
      {(zobrazenie === 'oba' || zobrazenie === 'etapy') && (
        <EditorEtap
          etapy={vypocet.etapy}
          upravy={upravy}
          zvyraznenaProfesia={zvyraznenaProfesia}
          onUprav={(e) => setOtvorenaEtapa({ rezim: 'uprava', etapa: e })}
          onZmenTrvanie={zmenTrvanie}
          onPosun={posunEtapu}
          onZmaz={zmazEtapu}
          onPridaj={() => setOtvorenaEtapa({ rezim: 'nova' })}
        />
      )}

      {/* Spodný prechod späť na Ponuku */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
        <ButtonLink href={TRASY.ponuka} variant="quiet" size="tight">
          <Icon name="spat" size={16} strokeWidth={2.2} />
          Späť na ponuku
        </ButtonLink>
        {upravy && zmenene && (
          <Button disabled={uklada} onClick={() => uloz()}>
            <Icon name="fajka" size={16} />
            {uklada ? 'Ukladá sa…' : 'Uložiť zmeny harmonogramu'}
          </Button>
        )}
      </div>

      {/* Dialóg úpravy / pridania etapy */}
      <DialogEtapy
        otvoreny={otvorenaEtapa !== null}
        etapa={otvorenaEtapa?.rezim === 'uprava' ? otvorenaEtapa.etapa : null}
        vsetkyEtapy={harmonogram.etapy}
        profesie={sablona.profesie}
        onUloz={ulozEtapu}
        onZmaz={harmonogram.etapy.length > 1 ? zmazEtapu : undefined}
        onZavri={() => setOtvorenaEtapa(null)}
      />
    </div>
  )
}
