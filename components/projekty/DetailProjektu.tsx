'use client'

import Link from 'next/link'
import { useId, useMemo, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { Chip, type ChipTone } from '@/components/ui/Chip'
import { cx } from '@/components/ui/cx'
import { Dialog } from '@/components/ui/Dialog'
import { Icon } from '@/components/ui/Icon'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { idPanelaZalozky, idZalozky, Zalozky, type Zalozka } from '@/components/ui/Zalozky'
import { cislo, D, d } from '@/lib/kalkulacia/desatinne'
import { eur, plural } from '@/lib/kalkulacia/format'
import { TRASY } from '@/lib/moduly'
import {
  analyzujPriestoroveVymery,
  NAZVY_FUNKCII_MIESTNOSTI,
  NAZVY_ISTOTY_VYMERY,
  NAZVY_ROZSAHOV,
  NAZVY_STANDARDOV,
  NAZVY_STAVOV_PROJEKTU,
  NAZVY_ZDROJOV_CENY,
  STAVY_PROJEKTU,
  vypocitajRozpocetProjektu,
  ZDROJE_CENY_PROJEKTU,
  type PodkladProjektu,
  type PolozkaRozpoctuProjektu,
  type RozpocetProjektu,
  type RozsiahlyProjekt,
  type StavProjektu,
  type ZdrojCenyProjektu,
} from '@/lib/projekty'
import {
  ulozRozpocetRozsiahlehoProjektu,
  upravUdajeRozsiahlehoProjektu,
  zosuladProjektSCennikomMacGyver,
} from '@/lib/projekty/akcie'
import { tonStavuProjektu } from './ArchivProjektov'
import { PanelAgentaMilana } from './PanelAgentaMilana'

export type DetailProjektuProps = {
  pociatocnyProjekt: RozsiahlyProjekt
  upravy: boolean
}

type KlucZalozky = 'rozpocet' | 'miestnosti' | 'podklady' | 'agent'

function tonZdrojaCeny(z: ZdrojCenyProjektu): ChipTone {
  switch (z) {
    case 'macgyver_cennik':
      return 'accent'
    case 'subdodavatel':
      return 'uspech'
    case 'trhovy_odhad':
      return 'upozornenie'
  }
}

/** Natívny Apple zelený prepínač (Apple HIG Switch, role="switch", #34C759). */
function AppleSwitch({
  checked,
  onChange,
  label,
  disabled = false,
}: {
  checked: boolean
  onChange: (hodnota: boolean) => void
  label: string
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cx(
        'relative inline-flex h-[24px] w-[42px] shrink-0 cursor-pointer items-center rounded-full p-[2px] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-50',
        checked ? 'bg-[#34C759]' : 'bg-line',
      )}
    >
      <span className="sr-only">{label}</span>
      <span
        aria-hidden="true"
        className={cx(
          'block size-[20px] rounded-full bg-white shadow-xs transition-transform duration-150',
          checked ? 'translate-x-[18px]' : 'translate-x-0',
        )}
      />
    </button>
  )
}

export function DetailProjektu({ pociatocnyProjekt, upravy }: DetailProjektuProps) {
  const zakladId = useId()
  const [projekt, setProjekt] = useState<RozsiahlyProjekt>(pociatocnyProjekt)
  const [rozpocet, setRozpocet] = useState<RozpocetProjektu>(pociatocnyProjekt.rozpocet)
  const [neulozene, setNeulozene] = useState(false)
  const [aktivnaZalozka, setAktivnaZalozka] = useState<KlucZalozky>('rozpocet')
  const [otvorenyPanelAgenta, setOtvorenyPanelAgenta] = useState(false)
  const [pohladKlienta, setPohladKlienta] = useState(!upravy)
  const [filterZdroja, setFilterZdroja] = useState<'vsetky' | ZdrojCenyProjektu>('vsetky')
  const [rozbaleneEtapy, setRozbaleneEtapy] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(pociatocnyProjekt.rozpocet.etapy.slice(0, 3).map((e) => [e.id, true])),
  )
  const [filterPodlazia, setFilterPodlazia] = useState<string>('vsetky')
  const [hladanieMiestnosti, setHladanieMiestnosti] = useState('')
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)

  // Formulár pridania vlastnej položky do etapy
  const [pridanieDoEtapyId, setPridanieDoEtapyId] = useState<string | null>(null)
  const [novaPolPredmet, setNovaPolPredmet] = useState('')
  const [novaPolMnozstvo, setNovaPolMnozstvo] = useState('1')
  const [novaPolMj, setNovaPolMj] = useState('kpl')
  const [novaPolNakup, setNovaPolNakup] = useState('')
  const [novaPolZdroj, setNovaPolZdroj] = useState<ZdrojCenyProjektu>('subdodavatel')
  const [novaPolDodavatel, setNovaPolDodavatel] = useState('')

  // Formulár nového podkladu
  const [podklNazov, setPodklNazov] = useState('')
  const [podklDruh, setPodklDruh] = useState<PodkladProjektu['druh']>('ponuka_subdodavatela')
  const [podklUrl, setPodklUrl] = useState('')
  const [podklRola, setPodklRola] = useState('')

  const analyza = useMemo(() => analyzujPriestoroveVymery(projekt.struktura), [projekt.struktura])
  const vys = useMemo(() => vypocitajRozpocetProjektu(rozpocet, analyza.celkovaPlochaM2), [rozpocet, analyza.celkovaPlochaM2])

  const pracuje = hlasenie?.druh === 'pracuje'

  const zalozky: readonly Zalozka<KlucZalozky>[] = useMemo(
    () => [
      { kluc: 'rozpocet', nazov: 'Rozpočet a nacenenie', pocet: vys.celkomZapocitanychPoloziek },
      { kluc: 'miestnosti', nazov: 'Podlažia a miestnosti', pocet: projekt.struktura.miestnosti.length },
      {
        kluc: 'podklady',
        nazov: 'Podklady a technický audit',
        pocet: projekt.podklady.length,
        upozornenie: projekt.struktura.rizika.some((r) => r.zavaznost === 'vysoka') ? 'vysoké riziko v podkladoch' : undefined,
      },
      { kluc: 'agent', nazov: 'Agent Milan', pocet: projekt.historiaAgenta.length },
    ],
    [vys.celkomZapocitanychPoloziek, projekt.struktura.miestnosti.length, projekt.podklady.length, projekt.struktura.rizika, projekt.historiaAgenta.length],
  )

  const prevezmiProjektZoServera = (novy: RozsiahlyProjekt) => {
    setProjekt(novy)
    setRozpocet(novy.rozpocet)
    setNeulozene(false)
  }

  const ulozRozpocet = async (novyRozpocet = rozpocet) => {
    setHlasenie({ druh: 'pracuje', text: 'Ukladám rozpočet projektu…' })
    const v = await ulozRozpocetRozsiahlehoProjektu(projekt.id, novyRozpocet)
    if (!v.ok) {
      setHlasenie({ druh: 'chyba', text: v.sprava })
      return
    }
    prevezmiProjektZoServera(v.projekt)
    setHlasenie({ druh: 'ok', text: 'Rozpočet projektu bol uložený.' })
  }

  const zosuladCeny = async () => {
    setHlasenie({ druh: 'pracuje', text: 'Synchronizujem ceny so živým cenníkom MacGyvera…' })
    const v = await zosuladProjektSCennikomMacGyver(projekt.id)
    if (!v.ok) {
      setHlasenie({ druh: 'chyba', text: v.sprava })
      return
    }
    prevezmiProjektZoServera(v.projekt)
    setHlasenie({
      druh: 'ok',
      text: `Spárovaných ${v.sparovane} položiek s cenníkom MacGyver (${v.zmeneneCeny} aktualizovaných cien).`,
    })
  }

  const zmenStavProjektu = async (novyStav: StavProjektu) => {
    const v = await upravUdajeRozsiahlehoProjektu(projekt.id, { stav: novyStav })
    if (!v.ok) {
      setHlasenie({ druh: 'chyba', text: v.sprava })
      return
    }
    prevezmiProjektZoServera(v.projekt)
  }

  const prepniEtapu = (etapaId: string, zapnuta: boolean) => {
    setRozpocet((prev) => ({
      ...prev,
      etapy: prev.etapy.map((e) => (e.id === etapaId ? { ...e, zapnuta } : e)),
    }))
    setNeulozene(true)
  }

  const upravPolozku = (
    etapaId: string,
    polozkaId: string,
    zmena: Partial<Pick<PolozkaRozpoctuProjektu, 'mnozstvo' | 'nakupMj' | 'prirazka' | 'zdrojCeny' | 'dodavatel' | 'zapocitana'>>,
  ) => {
    setRozpocet((prev) => ({
      ...prev,
      etapy: prev.etapy.map((e) =>
        e.id !== etapaId
          ? e
          : {
              ...e,
              polozky: e.polozky.map((p) => (p.id === polozkaId ? { ...p, ...zmena } : p)),
            },
      ),
    }))
    setNeulozene(true)
  }

  const pridajVlastnuPolozku = (e: FormEvent, etapaId: string) => {
    e.preventDefault()
    const mn = Number(novaPolMnozstvo.replace(',', '.'))
    const nak = Number(novaPolNakup.replace(',', '.'))
    if (!novaPolPredmet.trim() || Number.isNaN(mn) || mn <= 0 || Number.isNaN(nak) || nak < 0) {
      setHlasenie({ druh: 'chyba', text: 'Vyplň názov položky, kladné množstvo a nákupnú cenu.' })
      return
    }
    const etapa = rozpocet.etapy.find((x) => x.id === etapaId)
    if (!etapa) return

    const nova: PolozkaRozpoctuProjektu = {
      id: `pol-rucna-${Date.now()}`,
      kod: 'VL-RUC',
      predmet: novaPolPredmet.trim(),
      popis: 'Ručne doplnená položka projektu',
      podlazieId: null,
      mj: novaPolMj.trim() || 'kpl',
      mnozstvo: cislo(d(String(mn))),
      vzorecVymery: 'Ručne zadaný výkaz rozpočtára',
      istotaVymery: 'overena_projektom',
      nakupMj: cislo(d(String(nak)).toDecimalPlaces(2, D.ROUND_HALF_UP)),
      prirazka: etapa.prirazkaDefault,
      zdrojCeny: novaPolZdroj,
      zdrojPopis: NAZVY_ZDROJOV_CENY[novaPolZdroj],
      dodavatel: novaPolDodavatel.trim(),
      katalogPolozkaId: null,
      modulKodMacGyver: etapa.modulKodMacGyver,
      internaPoznamka: '',
      zapocitana: true,
    }

    const novyRozpocet: RozpocetProjektu = {
      ...rozpocet,
      verzia: rozpocet.verzia + 1,
      etapy: rozpocet.etapy.map((x) => (x.id === etapaId ? { ...x, zapnuta: true, polozky: [...x.polozky, nova] } : x)),
    }
    setRozpocet(novyRozpocet)
    setPridanieDoEtapyId(null)
    setNovaPolPredmet('')
    setNovaPolNakup('')
    setNovaPolDodavatel('')
    void ulozRozpocet(novyRozpocet)
  }

  const pridajNovyPodklad = async (e: FormEvent) => {
    e.preventDefault()
    if (!podklNazov.trim()) return
    setHlasenie({ druh: 'pracuje', text: 'Evidujem nový podklad projektu…' })
    const v = await upravUdajeRozsiahlehoProjektu(projekt.id, {
      novyPodklad: {
        druh: podklDruh,
        nazov: podklNazov.trim(),
        suborAleboCesta: podklNazov.trim(),
        url: podklUrl.trim() || null,
        rola: podklRola.trim() || 'Doplnený výkres / cenová ponuka subdodávateľa',
      },
    })
    if (!v.ok) {
      setHlasenie({ druh: 'chyba', text: v.sprava })
      return
    }
    prevezmiProjektZoServera(v.projekt)
    setPodklNazov('')
    setPodklUrl('')
    setPodklRola('')
    setHlasenie({ druh: 'ok', text: 'Podklad bol pridaný do archívu projektu.' })
  }

  const filtrovaneMiestnosti = useMemo(() => {
    const q = hladanieMiestnosti
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim()

    return projekt.struktura.miestnosti.filter((m) => {
      if (filterPodlazia !== 'vsetky' && m.podlazieId !== filterPodlazia) return false
      if (!q) return true
      const pole = `${m.cislo ?? ''} ${m.nazov} ${NAZVY_FUNKCII_MIESTNOSTI[m.funkcia]}`
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
      return pole.includes(q)
    })
  }, [projekt.struktura.miestnosti, filterPodlazia, hladanieMiestnosti])

  const k = projekt.struktura.konstrukcie

  return (
    <div className="flex flex-col gap-5" data-rz="detail-rozsiahleho-projektu">
      {/* Spätná navigácia */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href={TRASY.projekty}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-[13.5px] font-bold text-ink-2 transition-colors duration-150 hover:bg-card-2 hover:text-ink"
        >
          <span>← Rozsiahle projekty</span>
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          {neulozene && upravy && (
            <Button onClick={() => void ulozRozpocet()} disabled={pracuje}>
              Uložiť rozpočet
            </Button>
          )}
          <Button variant="secondary" onClick={() => setOtvorenyPanelAgenta(true)}>
            <Icon name="iskry" size={15} />
            Agent Milan
          </Button>
        </div>
      </div>

      {/* Hero karta stavby */}
      <section className="rounded-card border border-line bg-card p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="num text-xs font-extrabold tracking-[0.05em] text-ink-2">{projekt.cislo}</span>
              <Chip tone={tonStavuProjektu(projekt.stav)}>{NAZVY_STAVOV_PROJEKTU[projekt.stav]}</Chip>
              <Chip tone="neutral">{NAZVY_STANDARDOV[rozpocet.standard]}</Chip>
              <Chip tone="neutral">{NAZVY_ROZSAHOV[rozpocet.rozsah]}</Chip>
              {projekt.repozitar && <Chip tone="accent">{projekt.repozitar}</Chip>}
            </div>

            <h1 className="mt-2 text-[24px] font-bold leading-tight tracking-[-0.02em] text-ink sm:text-[26px]">
              {projekt.nazov}
            </h1>
            {projekt.podtitul && <p className="mt-1.5 text-[14px] leading-relaxed text-ink-2">{projekt.podtitul}</p>}

            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-ink-2">
              {projekt.lokalita && <span className="font-semibold text-ink">{projekt.lokalita}</span>}
              {projekt.firmaNazov && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Zhotoviteľ: {projekt.firmaNazov}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="num">Verzia rozpočtu v{rozpocet.verzia}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 lg:shrink-0">
            {upravy && (
              <select
                aria-label="Stav projektu"
                value={projekt.stav}
                onChange={(e) => void zmenStavProjektu(e.target.value as StavProjektu)}
                className="min-h-10 rounded-[10px] border border-line bg-card-2 px-3 text-[13px] font-bold text-ink focus:border-accent focus:outline-none lg:min-h-8"
              >
                {STAVY_PROJEKTU.map((s) => (
                  <option key={s} value={s}>
                    {NAZVY_STAVOV_PROJEKTU[s]}
                  </option>
                ))}
              </select>
            )}

            {projekt.prehliadkaUrl && (
              <a
                href={projekt.prehliadkaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-[10px] border border-accent-2 bg-accent-soft px-3 text-[13px] font-bold text-accent-ink transition-colors duration-150 hover:bg-accent hover:text-na-akcente lg:min-h-8"
              >
                <span>3D prehliadka</span>
                <span aria-hidden="true">↗</span>
              </a>
            )}

            <a
              href={`/api/export/projekt-pdf?id=${encodeURIComponent(projekt.id)}&rezim=klient`}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-[10px] border border-line bg-card px-3 text-[13px] font-bold text-ink transition-colors duration-150 hover:bg-pas lg:min-h-8"
            >
              <span>PDF ponuka</span>
            </a>

            <a
              href={`/api/export/projekt-xlsx?id=${encodeURIComponent(projekt.id)}&rezim=${pohladKlienta ? 'klient' : 'interny'}`}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-[10px] border border-line bg-card px-3 text-[13px] font-bold text-ink transition-colors duration-150 hover:bg-pas lg:min-h-8"
            >
              <span>Excel ({pohladKlienta ? 'Klient' : 'Interný'})</span>
            </a>
          </div>
        </div>
      </section>

      <RiadokStavu hlasenie={hlasenie} />

      {/* 4-stĺpcový KPI pás stavby */}
      <section
        aria-label="Kľúčové ukazovatele stavby"
        className="grid grid-cols-1 divide-y divide-line overflow-hidden rounded-card border border-line bg-card sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x"
      >
        <div className="px-5 py-4 sm:border-b sm:border-r sm:border-line lg:border-b-0 lg:border-r-0">
          <span className="block text-[12px] font-semibold text-ink-2">Plocha a priestory</span>
          <strong className="num mt-1 block text-[24px] font-bold leading-tight text-ink">
            {analyza.celkovaPlochaM2.toLocaleString('sk-SK')} m²
          </strong>
          <span className="mt-1 block text-[12.5px] text-ink-2 num">
            {plural(projekt.struktura.podlazia.length, 'podlažie', 'podlažia', 'podlaží')} ·{' '}
            {plural(projekt.struktura.miestnosti.length, 'miestnosť', 'miestnosti', 'miestností')}
          </span>
        </div>

        {!pohladKlienta ? (
          <div className="px-5 py-4 sm:border-b sm:border-line lg:border-b-0">
            <span className="block text-[12px] font-semibold text-ink-2">Náklad stavby bez DPH</span>
            <strong className="num mt-1 block text-[24px] font-bold leading-tight text-ink">
              {eur(vys.celkomNakladBezDph)}
            </strong>
            <span className="num mt-1 block text-[12.5px] text-ink-2">
              {eur(vys.nakladNaM2BezDph)} / m² · Zisk {eur(vys.celkomZiskBezDph)} ({vys.marzaPct} %)
            </span>
          </div>
        ) : (
          <div className="px-5 py-4 sm:border-b sm:border-line lg:border-b-0">
            <span className="block text-[12px] font-semibold text-ink-2">Jednotková cena ponuky</span>
            <strong className="num mt-1 block text-[24px] font-bold leading-tight text-ink">
              {eur(vys.predajNaM2BezDph)} / m²
            </strong>
            <span className="num mt-1 block text-[12.5px] text-ink-2">
              S DPH {eur(vys.predajNaM2SDph)} / m²
            </span>
          </div>
        )}

        <div className="px-5 py-4 sm:border-r sm:border-line lg:border-r-0">
          <span className="block text-[12px] font-semibold text-ink-2">Predajná cena bez DPH</span>
          <strong className="num mt-1 block text-[24px] font-bold leading-tight text-accent-ink">
            {eur(vys.celkomPredajBezDph)}
          </strong>
          <span className="num mt-1 block text-[12.5px] text-ink-2">
            S DPH ({Math.round(Number(rozpocet.sadzbaDph) * 100)} %): {eur(vys.celkomPredajSDph)}
          </span>
        </div>

        <div className="px-5 py-4">
          <span className="block text-[12px] font-semibold text-ink-2">Zloženie zdrojov cien</span>
          <div className="mt-2 flex h-2.5 w-full overflow-hidden rounded-full bg-card-2" aria-hidden="true">
            <div
              style={{ width: `${vys.podlaZdrojaCeny.macgyver_cennik.podielPredajaPct}%` }}
              className="bg-accent"
              title="Cenník MacGyver"
            />
            <div
              style={{ width: `${vys.podlaZdrojaCeny.subdodavatel.podielPredajaPct}%` }}
              className="bg-[#34C759]"
              title="Subdodávateľ"
            />
            <div
              style={{ width: `${vys.podlaZdrojaCeny.trhovy_odhad.podielPredajaPct}%` }}
              className="bg-warn"
              title="Orientačný odhad"
            />
          </div>
          <span className="num mt-2 block text-[12px] font-medium text-ink-2">
            MacGyver {vys.podlaZdrojaCeny.macgyver_cennik.podielPredajaPct} % · Subdod.{' '}
            {vys.podlaZdrojaCeny.subdodavatel.podielPredajaPct} % · Odhad{' '}
            {vys.podlaZdrojaCeny.trhovy_odhad.podielPredajaPct} %
          </span>
        </div>
      </section>

      {/* Hlavné záložky */}
      <div className="border-b border-line">
        <Zalozky
          nazov="Sekcie rozsiahleho projektu"
          zaklad={zakladId}
          zalozky={zalozky}
          aktivna={aktivnaZalozka}
          onVyber={setAktivnaZalozka}
        />
      </div>

      {/* PANEL 1: ROZPOČET A NACENENIE */}
      {aktivnaZalozka === 'rozpocet' && (
        <div
          role="tabpanel"
          id={idPanelaZalozky(zakladId, 'rozpocet')}
          aria-labelledby={idZalozky(zakladId, 'rozpocet')}
          className="flex flex-col gap-4"
        >
          {/* Ovládacia lišta rozpočtu */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-card px-4 py-3">
            <div
              role="radiogroup"
              aria-label="Filter podľa zdroja ceny"
              className="inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-[10px] bg-card-2 p-1"
            >
              {(
                [
                  { kluc: 'vsetky', nazov: 'Všetky položky' },
                  { kluc: 'macgyver_cennik', nazov: 'Cenník MacGyver' },
                  { kluc: 'subdodavatel', nazov: 'Subdodávateľ' },
                  { kluc: 'trhovy_odhad', nazov: 'Orientačný odhad' },
                ] as const
              ).map((f) => (
                <button
                  key={f.kluc}
                  type="button"
                  role="radio"
                  aria-checked={filterZdroja === f.kluc}
                  onClick={() => setFilterZdroja(f.kluc)}
                  className={cx(
                    'min-h-8 shrink-0 rounded-[7px] px-2.5 text-[12.5px] font-bold transition-colors duration-150',
                    filterZdroja === f.kluc ? 'bg-card text-ink shadow-xs' : 'text-ink-2 hover:text-ink',
                  )}
                >
                  {f.nazov}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {upravy && (
                <>
                  <label className="inline-flex items-center gap-2 text-[13px] font-semibold text-ink">
                    <span>Pohľad klienta</span>
                    <AppleSwitch
                      checked={pohladKlienta}
                      onChange={setPohladKlienta}
                      label="Pohľad klienta bez nákupných cien a marže"
                    />
                  </label>
                  <Button variant="secondary" disabled={pracuje} onClick={() => void zosuladCeny()}>
                    Zosúladiť s MacGyverom
                  </Button>
                </>
              )}
            </div>
          </div>

          {/* Etapy rozpočtu */}
          <div className="flex flex-col gap-3">
            {rozpocet.etapy.map((etapa) => {
              const ve = vys.etapy[etapa.id]
              const rozbalena = Boolean(rozbaleneEtapy[etapa.id])
              const viditelnePolozky =
                filterZdroja === 'vsetky' ? etapa.polozky : etapa.polozky.filter((p) => p.zdrojCeny === filterZdroja)

              if (filterZdroja !== 'vsetky' && viditelnePolozky.length === 0) return null

              return (
                <section
                  key={etapa.id}
                  data-rz={`etapa-${etapa.cislo}`}
                  className={cx(
                    'overflow-hidden rounded-card border bg-card transition-opacity',
                    etapa.zapnuta ? 'border-line' : 'border-line opacity-65',
                  )}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
                    <button
                      type="button"
                      aria-expanded={rozbalena}
                      onClick={() => setRozbaleneEtapy((prev) => ({ ...prev, [etapa.id]: !rozbalena }))}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <span className="num grid h-7 w-8 shrink-0 place-items-center rounded-[8px] bg-accent-soft text-[12px] font-extrabold text-accent-ink">
                        {etapa.cislo}
                      </span>
                      <div className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-bold text-ink">{etapa.nazov}</span>
                        <span className="num block text-[12.5px] text-ink-2">
                          {plural(viditelnePolozky.length, 'položka', 'položky', 'položiek')}
                          {ve && etapa.zapnuta ? ` · ${ve.podielPredajaPct} % z rozpočtu` : ' · vypnutá z rozpočtu'}
                        </span>
                      </div>
                    </button>

                    <div className="flex items-center gap-3">
                      <div className="text-right num">
                        <strong className="block text-[15.5px] font-bold text-ink">
                          {ve ? eur(ve.predajBezDph) : '0,00 €'}
                        </strong>
                        {!pohladKlienta && ve && (
                          <span className="block text-[12px] text-ink-2">Náklad {eur(ve.nakladBezDph)}</span>
                        )}
                      </div>

                      {upravy && !pohladKlienta && (
                        <AppleSwitch
                          checked={etapa.zapnuta}
                          onChange={(z) => prepniEtapu(etapa.id, z)}
                          label={`Zapnúť etapu ${etapa.nazov}`}
                        />
                      )}

                      <button
                        type="button"
                        aria-label={rozbalena ? 'Zbaliť etapu' : 'Rozbaliť etapu'}
                        onClick={() => setRozbaleneEtapy((prev) => ({ ...prev, [etapa.id]: !rozbalena }))}
                        className="grid size-8 place-items-center rounded-lg text-ink-2 hover:bg-card-2"
                      >
                        <Icon
                          name="chevron"
                          size={15}
                          className={cx('transition-transform duration-150', rozbalena && 'rotate-90')}
                        />
                      </button>
                    </div>
                  </div>

                  {rozbalena && (
                    <div className="border-t border-line-2">
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[720px] border-collapse text-left text-[13px]">
                          <thead>
                            <tr className="border-b border-line-2 bg-card-2/50 text-[11px] font-bold uppercase tracking-[0.04em] text-ink-2">
                              <th className="px-4 py-2.5">Položka a odvodenie výmery z podkladov</th>
                              <th className="px-3 py-2.5 text-right">Množstvo</th>
                              {!pohladKlienta && <th className="px-3 py-2.5 text-right">Nákup MJ</th>}
                              {!pohladKlienta && <th className="px-3 py-2.5 text-right">Prirážka</th>}
                              <th className="px-3 py-2.5 text-right">Predaj MJ</th>
                              <th className="px-4 py-2.5 text-right">Spolu bez DPH</th>
                              {!pohladKlienta && <th className="px-4 py-2.5">Zdroj ceny</th>}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-line-2">
                            {viditelnePolozky.map((pol) => {
                              const vp = ve?.polozky[pol.id]
                              return (
                                <tr
                                  key={pol.id}
                                  className={cx('hover:bg-pas/60', !pol.zapocitana && 'opacity-50')}
                                >
                                  <td className="px-4 py-3 align-top">
                                    <div className="flex items-start gap-2">
                                      {upravy && !pohladKlienta && (
                                        <input
                                          type="checkbox"
                                          checked={pol.zapocitana}
                                          aria-label={`Započítať ${pol.predmet}`}
                                          onChange={(e) =>
                                            upravPolozku(etapa.id, pol.id, { zapocitana: e.target.checked })
                                          }
                                          className="mt-1 size-4 shrink-0 accent-accent"
                                        />
                                      )}
                                      <div className="min-w-0">
                                        <div className="font-semibold text-ink">{pol.predmet}</div>
                                        <div className="mt-0.5 text-[12px] text-ink-2">{pol.vzorecVymery}</div>
                                        {!pohladKlienta && (
                                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11.5px] text-ink-3">
                                            <span>{NAZVY_ISTOTY_VYMERY[pol.istotaVymery]}</span>
                                            {pol.dodavatel && (
                                              <>
                                                <span aria-hidden="true">·</span>
                                                <span>Dod.: {pol.dodavatel}</span>
                                              </>
                                            )}
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  </td>

                                  <td className="num px-3 py-3 text-right align-top whitespace-nowrap">
                                    {upravy && !pohladKlienta ? (
                                      <div className="inline-flex items-center gap-1">
                                        <input
                                          type="number"
                                          step="0.01"
                                          min="0"
                                          value={pol.mnozstvo}
                                          aria-label={`Množstvo pre ${pol.predmet}`}
                                          onChange={(e) =>
                                            upravPolozku(etapa.id, pol.id, {
                                              mnozstvo: e.target.value || '0',
                                            })
                                          }
                                          className="num w-20 rounded-md border border-line bg-card px-2 py-1 text-right text-[13px] text-ink focus:border-accent focus:outline-none"
                                        />
                                        <span className="text-xs text-ink-2">{pol.mj}</span>
                                      </div>
                                    ) : (
                                      <span>
                                        {Number(pol.mnozstvo).toLocaleString('sk-SK', { maximumFractionDigits: 2 })}{' '}
                                        {pol.mj}
                                      </span>
                                    )}
                                  </td>

                                  {!pohladKlienta && (
                                    <td className="num px-3 py-3 text-right align-top whitespace-nowrap">
                                      {upravy ? (
                                        <input
                                          type="number"
                                          step="0.01"
                                          min="0"
                                          value={pol.nakupMj}
                                          aria-label={`Nákupná cena MJ pre ${pol.predmet}`}
                                          onChange={(e) =>
                                            upravPolozku(etapa.id, pol.id, {
                                              nakupMj: e.target.value || '0',
                                            })
                                          }
                                          className="num w-24 rounded-md border border-line bg-card px-2 py-1 text-right text-[13px] text-ink focus:border-accent focus:outline-none"
                                        />
                                      ) : (
                                        eur(vp?.nakupMj ?? pol.nakupMj)
                                      )}
                                    </td>
                                  )}

                                  {!pohladKlienta && (
                                    <td className="num px-3 py-3 text-right align-top whitespace-nowrap">
                                      {upravy ? (
                                        <div className="inline-flex items-center gap-0.5">
                                          <input
                                            type="number"
                                            step="1"
                                            min="0"
                                            max="200"
                                            value={Math.round(Number(pol.prirazka) * 1000) / 10}
                                            aria-label={`Prirážka v % pre ${pol.predmet}`}
                                            onChange={(e) => {
                                              const pct = Number(e.target.value || '0')
                                              upravPolozku(etapa.id, pol.id, {
                                                prirazka: String(Math.max(0, pct) / 100),
                                              })
                                            }}
                                            className="num w-14 rounded-md border border-line bg-card px-1.5 py-1 text-right text-[13px] text-ink focus:border-accent focus:outline-none"
                                          />
                                          <span className="text-xs text-ink-2">%</span>
                                        </div>
                                      ) : (
                                        `${Math.round(Number(pol.prirazka) * 100)} %`
                                      )}
                                    </td>
                                  )}

                                  <td className="num px-3 py-3 text-right align-top font-medium whitespace-nowrap text-ink">
                                    {vp ? eur(vp.predajMj) : '—'}
                                  </td>

                                  <td className="num px-4 py-3 text-right align-top font-bold whitespace-nowrap text-ink">
                                    {vp ? eur(vp.predajBezDph) : '—'}
                                  </td>

                                  {!pohladKlienta && (
                                    <td className="px-4 py-3 align-top">
                                      {upravy ? (
                                        <select
                                          aria-label={`Zdroj ceny pre ${pol.predmet}`}
                                          value={pol.zdrojCeny}
                                          onChange={(e) =>
                                            upravPolozku(etapa.id, pol.id, {
                                              zdrojCeny: e.target.value as ZdrojCenyProjektu,
                                            })
                                          }
                                          className="rounded-md border border-line bg-card-2 px-2 py-1 text-[12px] font-bold text-ink focus:border-accent focus:outline-none"
                                        >
                                          {ZDROJE_CENY_PROJEKTU.map((zc) => (
                                            <option key={zc} value={zc}>
                                              {NAZVY_ZDROJOV_CENY[zc]}
                                            </option>
                                          ))}
                                        </select>
                                      ) : (
                                        <Chip tone={tonZdrojaCeny(pol.zdrojCeny)}>
                                          {NAZVY_ZDROJOV_CENY[pol.zdrojCeny]}
                                        </Chip>
                                      )}
                                    </td>
                                  )}
                                </tr>
                              )
                            })}
                          </tbody>
                        </table>
                      </div>

                      {upravy && !pohladKlienta && (
                        <div className="border-t border-line-2 bg-card-2/30 px-4 py-2.5">
                          {pridanieDoEtapyId === etapa.id ? (
                            <form
                              onSubmit={(e) => pridajVlastnuPolozku(e, etapa.id)}
                              className="flex flex-wrap items-end gap-2"
                            >
                              <label className="flex min-w-[200px] flex-1 flex-col gap-1">
                                <span className="text-[11.5px] font-semibold text-ink-2">Názov položky</span>
                                <input
                                  type="text"
                                  required
                                  value={novaPolPredmet}
                                  onChange={(e) => setNovaPolPredmet(e.target.value)}
                                  placeholder="napr. Dodávka VZT jednotky Atrea"
                                  className="min-h-8 rounded-md border border-line bg-card px-2.5 text-[13px] text-ink"
                                />
                              </label>
                              <label className="flex w-20 flex-col gap-1">
                                <span className="text-[11.5px] font-semibold text-ink-2">Množstvo</span>
                                <input
                                  type="number"
                                  step="0.01"
                                  required
                                  value={novaPolMnozstvo}
                                  onChange={(e) => setNovaPolMnozstvo(e.target.value)}
                                  className="num min-h-8 rounded-md border border-line bg-card px-2 text-right text-[13px] text-ink"
                                />
                              </label>
                              <label className="flex w-16 flex-col gap-1">
                                <span className="text-[11.5px] font-semibold text-ink-2">MJ</span>
                                <input
                                  type="text"
                                  value={novaPolMj}
                                  onChange={(e) => setNovaPolMj(e.target.value)}
                                  className="min-h-8 rounded-md border border-line bg-card px-2 text-[13px] text-ink"
                                />
                              </label>
                              <label className="flex w-28 flex-col gap-1">
                                <span className="text-[11.5px] font-semibold text-ink-2">Nákup MJ (€)</span>
                                <input
                                  type="number"
                                  step="0.01"
                                  required
                                  value={novaPolNakup}
                                  onChange={(e) => setNovaPolNakup(e.target.value)}
                                  className="num min-h-8 rounded-md border border-line bg-card px-2 text-right text-[13px] text-ink"
                                />
                              </label>
                              <label className="flex w-36 flex-col gap-1">
                                <span className="text-[11.5px] font-semibold text-ink-2">Zdroj ceny</span>
                                <select
                                  value={novaPolZdroj}
                                  onChange={(e) => setNovaPolZdroj(e.target.value as ZdrojCenyProjektu)}
                                  className="min-h-8 rounded-md border border-line bg-card px-2 text-[12.5px] text-ink"
                                >
                                  {ZDROJE_CENY_PROJEKTU.map((zc) => (
                                    <option key={zc} value={zc}>
                                      {NAZVY_ZDROJOV_CENY[zc]}
                                    </option>
                                  ))}
                                </select>
                              </label>
                              <label className="flex w-36 flex-col gap-1">
                                <span className="text-[11.5px] font-semibold text-ink-2">Dodávateľ</span>
                                <input
                                  type="text"
                                  value={novaPolDodavatel}
                                  onChange={(e) => setNovaPolDodavatel(e.target.value)}
                                  placeholder="voliteľné"
                                  className="min-h-8 rounded-md border border-line bg-card px-2 text-[13px] text-ink"
                                />
                              </label>
                              <Button type="submit">Pridať</Button>
                              <Button type="button" variant="quiet" onClick={() => setPridanieDoEtapyId(null)}>
                                Zrušiť
                              </Button>
                            </form>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setPridanieDoEtapyId(etapa.id)}
                              className="inline-flex min-h-8 items-center gap-1.5 rounded-lg px-2 text-[12.5px] font-bold text-accent-ink hover:bg-card-2"
                            >
                              <Icon name="plus" size={14} />
                              <span>Pridať položku do etapy</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </section>
              )
            })}
          </div>

          {/* Celková rekapitulácia rozpočtu + rezerva */}
          <section className="rounded-card border border-line bg-card p-5 sm:p-6">
            <div className="flex flex-col gap-2.5 sm:ml-auto sm:max-w-md num">
              <div className="flex items-center justify-between text-[13.5px] text-ink-2">
                <span>Medzisúčet zapnutých etáp bez DPH</span>
                <span className="font-semibold text-ink">{eur(vys.medzisucetPredajBezDph)}</span>
              </div>

              <div className="flex items-center justify-between gap-3 text-[13.5px] text-ink-2">
                <span className="flex items-center gap-2">
                  <span>Rezerva na nepredvídané práce</span>
                  {upravy && !pohladKlienta ? (
                    <span className="inline-flex items-center gap-1">
                      <input
                        type="number"
                        min="0"
                        max="40"
                        step="1"
                        value={Math.round(Number(rozpocet.rezervaPodiel) * 100)}
                        aria-label="Rezerva v percentách"
                        onChange={(e) => {
                          const pct = Math.max(0, Math.min(40, Number(e.target.value || '0')))
                          setRozpocet((prev) => ({ ...prev, rezervaPodiel: String(pct / 100) }))
                          setNeulozene(true)
                        }}
                        className="num w-14 rounded-md border border-line bg-card px-1.5 py-0.5 text-right text-[13px] font-semibold text-ink"
                      />
                      <span>%</span>
                    </span>
                  ) : (
                    <span>({Math.round(Number(rozpocet.rezervaPodiel) * 100)} %)</span>
                  )}
                </span>
                <span className="font-semibold text-ink">{eur(vys.rezervaPredajBezDph)}</span>
              </div>

              <div className="flex items-center justify-between border-t border-line pt-2.5 text-[16px] font-bold text-ink">
                <span>Celkom bez DPH</span>
                <span className="text-accent-ink">{eur(vys.celkomPredajBezDph)}</span>
              </div>

              <div className="flex items-center justify-between text-[13.5px] text-ink-2">
                <span>DPH ({Math.round(Number(rozpocet.sadzbaDph) * 100)} %)</span>
                <span>{eur(vys.sumaDph)}</span>
              </div>

              <div className="flex items-center justify-between border-t border-line-2 pt-2 text-[17px] font-extrabold text-ink">
                <span>Celkom s DPH</span>
                <span>{eur(vys.celkomPredajSDph)}</span>
              </div>

              {neulozene && upravy && (
                <div className="mt-2 flex justify-end">
                  <Button onClick={() => void ulozRozpocet()} disabled={pracuje}>
                    Uložiť zmeny rozpočtu
                  </Button>
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {/* PANEL 2: PODLAŽIA A MIESTNOSTI */}
      {aktivnaZalozka === 'miestnosti' && (
        <div
          role="tabpanel"
          id={idPanelaZalozky(zakladId, 'miestnosti')}
          aria-labelledby={idZalozky(zakladId, 'miestnosti')}
          className="flex flex-col gap-4"
        >
          {/* Karty podlaží */}
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
            {projekt.struktura.podlazia.map((podl) => (
              <div key={podl.id} className="rounded-card border border-line bg-card p-4">
                <div className="flex items-center justify-between gap-2">
                  <Chip tone="accent">{podl.kod}</Chip>
                  <span className="num text-xs font-semibold text-ink-2">
                    Úroveň {podl.urovenM >= 0 ? `+${podl.urovenM.toFixed(2)}` : podl.urovenM.toFixed(2)} m · sv. v.{' '}
                    {podl.svetlaVyskaM.toFixed(2)} m
                  </span>
                </div>
                <h3 className="mt-2 text-[15.5px] font-bold text-ink">{podl.nazov}</h3>
                <div className="num mt-2 flex flex-wrap items-baseline gap-2">
                  <strong className="text-[20px] font-bold text-ink">
                    {podl.efektivnaPlochaM2.toLocaleString('sk-SK')} m²
                  </strong>
                  <span className="text-xs text-ink-2">
                    ({plural(podl.pocetMiestnosti, 'miestnosť', 'miestnosti', 'miestností')})
                  </span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-ink-2">{podl.stavPodorysu}</p>
                {podl.prehliadkaUrl && (
                  <a
                    href={podl.prehliadkaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3 inline-flex min-h-8 items-center gap-1 text-[12.5px] font-bold text-accent-ink hover:underline"
                  >
                    <span>Otvoriť podlažie v 3D prehliadke</span>
                    <span aria-hidden="true">↗</span>
                  </a>
                )}
              </div>
            ))}
          </div>

          {/* Konštrukčný súhrn z 3D modelu */}
          <section className="rounded-card border border-line bg-card p-4 sm:px-5">
            <h3 className="text-[12px] font-bold uppercase tracking-[0.05em] text-ink-2">
              Konštrukčný a interiérový výkaz z 3D modelu ({k.celkomObjektovModelu} prvkov)
            </h3>
            <div className="num mt-3 grid grid-cols-2 gap-3 text-[13px] sm:grid-cols-4 lg:grid-cols-7">
              <div>
                <span className="block text-xs text-ink-2">Steny a priečky</span>
                <strong className="text-[16px] font-bold text-ink">{k.stenyPocet}</strong>
              </div>
              <div>
                <span className="block text-xs text-ink-2">Nosné stĺpy</span>
                <strong className="text-[16px] font-bold text-ink">{k.stlpyPocet}</strong>
              </div>
              <div>
                <span className="block text-xs text-ink-2">Dverné krídla</span>
                <strong className="text-[16px] font-bold text-ink">{k.dverneKridlaPocet}</strong>
              </div>
              <div>
                <span className="block text-xs text-ink-2">Okná</span>
                <strong className="text-[16px] font-bold text-ink">{k.oknaPocet}</strong>
              </div>
              <div>
                <span className="block text-xs text-ink-2">SDK zóny / klenby</span>
                <strong className="text-[16px] font-bold text-ink">
                  {k.sdkZonyPocet} / {k.klenbyPocet}
                </strong>
              </div>
              <div>
                <span className="block text-xs text-ink-2">Výťahové šachty</span>
                <strong className="text-[16px] font-bold text-ink">{k.vytahyPocet}</strong>
              </div>
              <div>
                <span className="block text-xs text-ink-2">Zostavy / kusy int.</span>
                <strong className="text-[16px] font-bold text-ink">
                  {k.interieroveZostavyPocet} / {k.interieroveKusyPocet}
                </strong>
              </div>
            </div>
          </section>

          {/* Filter a vyhľadávanie miestností */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex min-w-0 flex-1 items-center sm:max-w-sm">
              <Icon name="hladat" size={16} className="pointer-events-none absolute left-3 text-ink-3" />
              <input
                type="search"
                value={hladanieMiestnosti}
                onChange={(e) => setHladanieMiestnosti(e.target.value)}
                placeholder="Hľadať číslo alebo názov miestnosti…"
                aria-label="Hľadať miestnosť"
                className="min-h-10 w-full rounded-[10px] border border-line bg-card pl-9 pr-3 text-[13.5px] text-ink focus:border-accent focus:outline-none lg:min-h-9"
              />
            </div>

            <div
              role="radiogroup"
              aria-label="Filter podlažia"
              className="inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-[10px] bg-card-2 p-1"
            >
              <button
                type="button"
                role="radio"
                aria-checked={filterPodlazia === 'vsetky'}
                onClick={() => setFilterPodlazia('vsetky')}
                className={cx(
                  'min-h-8 rounded-[7px] px-2.5 text-[12.5px] font-bold',
                  filterPodlazia === 'vsetky' ? 'bg-card text-ink shadow-xs' : 'text-ink-2 hover:text-ink',
                )}
              >
                Všetky podlažia ({projekt.struktura.miestnosti.length})
              </button>
              {projekt.struktura.podlazia.map((podl) => (
                <button
                  key={podl.id}
                  type="button"
                  role="radio"
                  aria-checked={filterPodlazia === podl.id}
                  onClick={() => setFilterPodlazia(podl.id)}
                  className={cx(
                    'min-h-8 rounded-[7px] px-2.5 text-[12.5px] font-bold',
                    filterPodlazia === podl.id ? 'bg-card text-ink shadow-xs' : 'text-ink-2 hover:text-ink',
                  )}
                >
                  {podl.kod} ({podl.pocetMiestnosti})
                </button>
              ))}
            </div>
          </div>

          {/* Tabuľka miestností */}
          <div className="overflow-hidden rounded-card border border-line bg-card">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-line-2 bg-card-2/50 text-[11px] font-bold uppercase tracking-[0.04em] text-ink-2">
                    <th className="px-4 py-2.5">Podlažie</th>
                    <th className="px-3 py-2.5">Číslo</th>
                    <th className="px-4 py-2.5">Názov miestnosti</th>
                    <th className="px-3 py-2.5">Funkcia</th>
                    <th className="px-3 py-2.5 text-right">Projektová (m²)</th>
                    <th className="px-3 py-2.5 text-right">Model ≈ (m²)</th>
                    <th className="px-4 py-2.5 text-right">Obvod (bm)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-2">
                  {filtrovaneMiestnosti.map((m) => (
                    <tr key={m.id} className="hover:bg-pas/60">
                      <td className="num px-4 py-2.5 text-xs font-bold text-ink-2">{m.podlazieId.replace('_', '. ')}</td>
                      <td className="num px-3 py-2.5 font-bold text-ink">{m.cislo ?? '—'}</td>
                      <td className="px-4 py-2.5">
                        <div className="font-semibold text-ink">{m.nazov}</div>
                        {m.poznamkaPresnosti && (
                          <div className="mt-0.5 text-[11.5px] text-ink-3">{m.poznamkaPresnosti}</div>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <Chip tone="neutral">{NAZVY_FUNKCII_MIESTNOSTI[m.funkcia]}</Chip>
                      </td>
                      <td className="num px-3 py-2.5 text-right font-bold text-ink">
                        {m.projektovaPlochaM2 !== null ? m.projektovaPlochaM2.toLocaleString('sk-SK') : '—'}
                      </td>
                      <td className="num px-3 py-2.5 text-right text-ink-2">
                        {m.modelovaPlochaM2 !== null ? `≈ ${m.modelovaPlochaM2.toLocaleString('sk-SK')}` : '—'}
                      </td>
                      <td className="num px-4 py-2.5 text-right text-ink-2">
                        {m.obvodM !== null ? m.obvodM.toLocaleString('sk-SK') : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* PANEL 3: PODKLADY A TECHNICKÝ AUDIT */}
      {aktivnaZalozka === 'podklady' && (
        <div
          role="tabpanel"
          id={idPanelaZalozky(zakladId, 'podklady')}
          aria-labelledby={idZalozky(zakladId, 'podklady')}
          className="flex flex-col gap-5"
        >
          {/* Riziká a obmedzenia presnosti */}
          <section className="flex flex-col gap-2">
            <h3 className="px-1 text-[12px] font-bold uppercase tracking-[0.05em] text-ink-2">
              Audit neoverených miest a rozpočtových rizík ({projekt.struktura.rizika.length})
            </h3>
            <div className="overflow-hidden rounded-card border border-line bg-card">
              <ul className="divide-y divide-line-2">
                {projekt.struktura.rizika.map((riz) => (
                  <li key={riz.id} className="px-4 py-4 sm:px-5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Chip
                        tone={
                          riz.zavaznost === 'vysoka'
                            ? 'chyba'
                            : riz.zavaznost === 'stredna'
                              ? 'upozornenie'
                              : 'neutral'
                        }
                      >
                        {riz.zavaznost === 'vysoka'
                          ? 'Vysoká priorita'
                          : riz.zavaznost === 'stredna'
                            ? 'Stredné riziko'
                            : 'Informácia'}
                      </Chip>
                      <strong className="text-[14.5px] font-bold text-ink">{riz.oblast}</strong>
                    </div>
                    <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-2">{riz.popis}</p>
                    <p className="mt-1 text-[13px] font-semibold text-ink">
                      Dopad na rozpočet: <span className="font-normal text-ink-2">{riz.dopadNaRozpocet}</span>
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          {/* Evidencia zdrojových podkladov */}
          <section className="flex flex-col gap-2">
            <h3 className="px-1 text-[12px] font-bold uppercase tracking-[0.05em] text-ink-2">
              Zdrojové výkresy, 3D modely a ponuky subdodávateľov ({projekt.podklady.length})
            </h3>
            <div className="overflow-hidden rounded-card border border-line bg-card">
              <ul className="divide-y divide-line-2">
                {projekt.podklady.map((podkl) => (
                  <li
                    key={podkl.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Chip tone="accent">{podkl.druh.toUpperCase()}</Chip>
                        <span className="font-semibold text-ink">{podkl.nazov}</span>
                        {podkl.overene && <Chip tone="uspech">overené</Chip>}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-ink-2">
                        <span>{podkl.rola}</span>
                        {podkl.sha256 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="num font-mono text-[11px] text-ink-3">
                              SHA-256: {podkl.sha256.slice(0, 16)}…
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                    {podkl.url && (
                      <a
                        href={podkl.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-[9px] border border-line bg-card-2 px-3 text-[12.5px] font-bold text-ink hover:bg-pas"
                      >
                        <span>Otvoriť</span>
                        <span aria-hidden="true">↗</span>
                      </a>
                    )}
                  </li>
                ))}
              </ul>

              {upravy && (
                <form
                  onSubmit={(e) => void pridajNovyPodklad(e)}
                  className="flex flex-wrap items-end gap-2.5 border-t border-line-2 bg-card-2/30 px-4 py-3.5 sm:px-5"
                >
                  <label className="flex w-44 flex-col gap-1">
                    <span className="text-[11.5px] font-semibold text-ink-2">Druh podkladu</span>
                    <select
                      value={podklDruh}
                      onChange={(e) => setPodklDruh(e.target.value as PodkladProjektu['druh'])}
                      className="min-h-9 rounded-lg border border-line bg-card px-2.5 text-[13px] text-ink"
                    >
                      <option value="ponuka_subdodavatela">Ponuka subdodávateľa</option>
                      <option value="pdf">Projektový výkres PDF</option>
                      <option value="dxf">CAD výkres DXF</option>
                      <option value="ifc">BIM / 3D sken IFC</option>
                      <option value="technicka_sprava">Technická správa</option>
                      <option value="ine">Iný podklad</option>
                    </select>
                  </label>
                  <label className="flex min-w-[200px] flex-1 flex-col gap-1">
                    <span className="text-[11.5px] font-semibold text-ink-2">Názov súboru / ponuky</span>
                    <input
                      type="text"
                      required
                      value={podklNazov}
                      onChange={(e) => setPodklNazov(e.target.value)}
                      placeholder="napr. Cenová ponuka VZT — Atrea 2026.pdf"
                      className="min-h-9 rounded-lg border border-line bg-card px-3 text-[13px] text-ink"
                    />
                  </label>
                  <label className="flex min-w-[180px] flex-1 flex-col gap-1">
                    <span className="text-[11.5px] font-semibold text-ink-2">Odkaz (Google Drive / Synology)</span>
                    <input
                      type="url"
                      value={podklUrl}
                      onChange={(e) => setPodklUrl(e.target.value)}
                      placeholder="https://..."
                      className="min-h-9 rounded-lg border border-line bg-card px-3 text-[13px] text-ink"
                    />
                  </label>
                  <label className="flex min-w-[160px] flex-1 flex-col gap-1">
                    <span className="text-[11.5px] font-semibold text-ink-2">Rola / poznámka</span>
                    <input
                      type="text"
                      value={podklRola}
                      onChange={(e) => setPodklRola(e.target.value)}
                      placeholder="napr. Subdodávka VZT 1.–3. NP"
                      className="min-h-9 rounded-lg border border-line bg-card px-3 text-[13px] text-ink"
                    />
                  </label>
                  <Button type="submit" disabled={pracuje}>
                    <Icon name="plus" size={14} />
                    Pridať podklad
                  </Button>
                </form>
              )}
            </div>
          </section>
        </div>
      )}

      {/* PANEL 4: AGENT MILAN */}
      {aktivnaZalozka === 'agent' && (
        <div
          role="tabpanel"
          id={idPanelaZalozky(zakladId, 'agent')}
          aria-labelledby={idZalozky(zakladId, 'agent')}
        >
          <PanelAgentaMilana projekt={projekt} upravy={upravy} onAktualizacia={prevezmiProjektZoServera} />
        </div>
      )}

      {/* Rýchly bočný panel Agenta Milana dostupný z ktorejkoľvek záložky */}
      <Dialog
        otvoreny={otvorenyPanelAgenta}
        onZavri={() => setOtvorenyPanelAgenta(false)}
        vzhlad="panel"
        nadpis={`Agent Milan · ${projekt.nazov}`}
        popis="Prepočítanie štandardu, prirážok, rezerv, audit podkladov a doplnenie položiek."
      >
        <PanelAgentaMilana projekt={projekt} upravy={upravy} onAktualizacia={prevezmiProjektZoServera} />
      </Dialog>
    </div>
  )
}
