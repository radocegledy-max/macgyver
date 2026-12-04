'use client'

import Link from 'next/link'
import { useMemo, useState, useTransition } from 'react'
import { Button, ButtonLink } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { HlavickaObrazovky } from '@/components/ui/HlavickaObrazovky'
import { Icon } from '@/components/ui/Icon'
import { Prepinac } from '@/components/ui/Prepinac'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { Segmented } from '@/components/ui/Segmented'
import {
  dnesIsoDiktator,
  farbaKrokuMeta,
  FARBY_KROKOV_DIKTATORA,
  formatujCisloProjektuDiktatora,
  formatujDatumDiktatorSk,
  formatujKratkyDatumDiktatorSk,
  normalizujCislovanieFirmy,
  normalizujSablonuFirmy,
  popisNadvaznostiDiktatora,
  vypocitajHarmonogramDiktatora,
  vytvorKrokyZoSablony,
  zostavPolozkyKalendaraProjektov,
  type FarbaKrokuId,
  type FirmaDiktatora,
  type KrokProjektuDiktatora,
  type NastaveniaDiktatora,
  type OsobaDiktatora,
  type ProjektDiktatora,
  type RezimDniDiktatora,
  type SmerDiktatora,
  type TypNadvaznostiDiktatora,
  type VypocitanyKrokDiktatora,
  type ZakazkaPreDiktator,
} from '@/lib/diktator'
import {
  prepniStavKrokuDiktatora,
  pripravProjektZoZakazky,
  ulozProjektDiktatora,
  zmazProjektDiktatora,
} from '@/lib/diktator/akcie'
import { pridajKalendarneDni } from '@/lib/harmonogram/sviatky'
import { TRASY } from '@/lib/moduly'
import { GanttDiktatora } from './GanttDiktatora'
import { PlynulyKalendarDiktatora } from './PlynulyKalendarDiktatora'
import { PrehladOsobAUlohDiktatora } from './PrehladOsobAUlohDiktatora'

export type ObrazovkaDiktatoraProps = {
  pociatocneNastavenia: NastaveniaDiktatora
  pociatocneProjekty: ProjektDiktatora[]
  firmy: FirmaDiktatora[]
  osoby: OsobaDiktatora[]
  zakazky: ZakazkaPreDiktator[]
  pociatocnyNavrh?: ProjektDiktatora | null
  pociatocnePoradie?: number | null
  aktualnyPouzivatel: { id: string; meno: string }
  upravy: boolean
  vidiSpravu: boolean
}

type ZalozkaVystupu = 'all' | 'gantt' | 'calendar' | 'people' | 'tasks'

function zlozText(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

function vytvorCerstvyProjekt(vstup: {
  firma: FirmaDiktatora
  nastavenia: NastaveniaDiktatora
  osoby: readonly OsobaDiktatora[]
  aktor: { id: string; meno: string }
  dnesIso: string
}): { projekt: ProjektDiktatora; poradie: number } {
  const aktualnyRok = Number(vstup.dnesIso.slice(0, 4)) || 2026
  const numCfg = normalizujCislovanieFirmy(vstup.nastavenia.cislovaniePodlaFirmy[vstup.firma.id], vstup.firma)
  const sablona = normalizujSablonuFirmy(vstup.nastavenia.sablonyPodlaFirmy[vstup.firma.id], vstup.firma.id)
  const poradie = numCfg.nulovatRocne && aktualnyRok > numCfg.rokSerie ? 1 : numCfg.dalsieCislo
  const cislo = formatujCisloProjektuDiktatora(numCfg, poradie, aktualnyRok)
  const terazIso = new Date().toISOString()

  return {
    poradie,
    projekt: {
      id: `dproj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      firmaId: vstup.firma.id,
      zakazkaId: null,
      cislo,
      nazov: 'Nový termínovaný projekt',
      terminIso: pridajKalendarneDni(vstup.dnesIso, 24),
      startIso: vstup.dnesIso,
      poznamka: '',
      archivovany: false,
      kroky: vytvorKrokyZoSablony(sablona, vstup.osoby, vstup.aktor.id),
      vytvorilId: vstup.aktor.id,
      vytvorilMeno: vstup.aktor.meno,
      vytvorene: terazIso,
      zmenene: terazIso,
    },
  }
}

/**
 * Hlavná pracovná obrazovka nástroja Diktátor (`/diktator` — Geppetto Apple HIG):
 * kompletne prenesená z Terminátora (spätný/dopredný PDM výpočet, per-firma číslovanie,
 * 1..X krokov s nadväznosťami a farbami, Verdikt Diktátora, Gantt s `[Číslo] · Osoba`,
 * plynulý kalendár bez lámania mesiacov, zodpovedné osoby, zoznam úloh + A4 PDF a import zo zákazky MacGyvera).
 */
export function ObrazovkaDiktatora({
  pociatocneNastavenia,
  pociatocneProjekty,
  firmy,
  osoby,
  zakazky,
  pociatocnyNavrh,
  pociatocnePoradie,
  aktualnyPouzivatel,
  upravy,
  vidiSpravu,
}: ObrazovkaDiktatoraProps) {
  const dnesIso = useMemo(() => dnesIsoDiktator(), [])
  const [nastavenia, setNastavenia] = useState<NastaveniaDiktatora>(pociatocneNastavenia)
  const [projekty, setProjekty] = useState<ProjektDiktatora[]>(pociatocneProjekty)

  const zapnuteFirmy = useMemo(() => {
    const zapnuteSet = new Set(nastavenia.zapnuteFirmyIds ?? firmy.map((f) => f.id))
    const filtrovane = firmy.filter((f) => zapnuteSet.has(f.id))
    return filtrovane
  }, [firmy, nastavenia.zapnuteFirmyIds])

  const predvolenaFirma = useMemo(
    () => zapnuteFirmy.find((f) => f.predvolena) ?? zapnuteFirmy[0] ?? firmy[0] ?? null,
    [zapnuteFirmy, firmy],
  )

  const [navrh, setNavrh] = useState<ProjektDiktatora>(() => {
    if (pociatocnyNavrh) return pociatocnyNavrh
    const prvyAktivny = pociatocneProjekty.find((p) => !p.archivovany) ?? pociatocneProjekty[0]
    if (prvyAktivny) return prvyAktivny
    if (predvolenaFirma) {
      return vytvorCerstvyProjekt({
        firma: predvolenaFirma,
        nastavenia: pociatocneNastavenia,
        osoby,
        aktor: aktualnyPouzivatel,
        dnesIso,
      }).projekt
    }
    return {
      id: `dproj-${Date.now().toString(36)}`,
      firmaId: '',
      cislo: '2026/001',
      nazov: 'Nový projekt',
      terminIso: pridajKalendarneDni(dnesIso, 24),
      startIso: dnesIso,
      poznamka: '',
      archivovany: false,
      kroky: [],
      vytvorilId: aktualnyPouzivatel.id,
      vytvorilMeno: aktualnyPouzivatel.meno,
      vytvorene: new Date().toISOString(),
      zmenene: new Date().toISOString(),
    }
  })

  const [poradieNavrhu, setPoradieNavrhu] = useState<number | null>(() => {
    if (pociatocnyNavrh) return pociatocnePoradie ?? null
    if (pociatocneProjekty.length > 0 || !predvolenaFirma) return null
    const numCfg = normalizujCislovanieFirmy(pociatocneNastavenia.cislovaniePodlaFirmy[predvolenaFirma.id], predvolenaFirma)
    const rok = Number(dnesIso.slice(0, 4)) || 2026
    return numCfg.nulovatRocne && rok > numCfg.rokSerie ? 1 : numCfg.dalsieCislo
  })

  const [zmenene, setZmenene] = useState<boolean>(() => Boolean(pociatocnyNavrh && !pociatocneProjekty.some((p) => p.id === pociatocnyNavrh.id)) || pociatocneProjekty.length === 0)
  const [hladanie, setHladanie] = useState('')
  const [zobrazArchiv, setZobrazArchiv] = useState(false)
  const [zalozka, setZalozka] = useState<ZalozkaVystupu>('all')
  const [rozbaleneKroky, setRozbaleneKroky] = useState<Record<string, boolean>>({})
  const [potvrditZmazanieId, setPotvrditZmazanieId] = useState<string | null>(null)
  const [vyberZakazkyOtvoreny, setVyberZakazkyOtvoreny] = useState(false)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(() =>
    pociatocnyNavrh && !pociatocneProjekty.some((p) => p.id === pociatocnyNavrh.id)
      ? { druh: 'ok', text: `Návrh projektu [${pociatocnyNavrh.cislo}] bol načítaný zo zákazky. Skontroluj termín a ulož.` }
      : null,
  )
  const [pracuje, startTransition] = useTransition()

  const ulozenyProjekt = useMemo(() => projekty.find((p) => p.id === navrh.id) ?? null, [projekty, navrh.id])

  const filtrovaneProjekty = useMemo(() => {
    const q = zlozText(hladanie.trim())
    return projekty.filter((p) => {
      if (!zobrazArchiv && p.archivovany) return false
      if (!q) return true
      const blob = zlozText(
        `${p.cislo} ${p.nazov} ${p.poznamka} ${p.kroky.map((k) => `${k.nazov} ${k.osobaMeno ?? ''}`).join(' ')}`,
      )
      return blob.includes(q)
    })
  }, [projekty, zobrazArchiv, hladanie])

  const aktivnaFirma = useMemo(
    () => firmy.find((f) => f.id === navrh.firmaId) ?? predvolenaFirma,
    [firmy, navrh.firmaId, predvolenaFirma],
  )

  const cislovanieFirmy = useMemo(
    () => normalizujCislovanieFirmy(nastavenia.cislovaniePodlaFirmy[navrh.firmaId], aktivnaFirma),
    [nastavenia.cislovaniePodlaFirmy, navrh.firmaId, aktivnaFirma],
  )

  const sablonaFirmy = useMemo(
    () => normalizujSablonuFirmy(nastavenia.sablonyPodlaFirmy[navrh.firmaId], navrh.firmaId),
    [nastavenia.sablonyPodlaFirmy, navrh.firmaId],
  )

  const vypocet = useMemo(
    () =>
      vypocitajHarmonogramDiktatora({
        projekt: navrh,
        sablonaFirmy,
        osoby,
        dnesIso,
      }),
    [navrh, sablonaFirmy, osoby, dnesIso],
  )

  const vsetkyKalendarovePolozky = useMemo(() => {
    const zoznam = ulozenyProjekt
      ? projekty.map((p) => (p.id === navrh.id ? navrh : p))
      : [navrh, ...projekty]
    return zostavPolozkyKalendaraProjektov({
      projekty: zoznam,
      nastavenia,
      osoby,
      dnesIso,
    })
  }, [projekty, ulozenyProjekt, navrh, nastavenia, osoby, dnesIso])

  const efektivnySmer: SmerDiktatora = navrh.smerOverride || sablonaFirmy.smer
  const efektivnyRezimDni: RezimDniDiktatora = navrh.rezimDniOverride || sablonaFirmy.rezimDni
  const hotoveKroky = vypocet.vypocitaneKroky.filter((k) => k.stav === 'splnena').length

  if (zapnuteFirmy.length === 0) {
    return (
      <div className="mx-auto max-w-2xl rounded-card border border-line bg-card p-8 text-center">
        <div className="mx-auto mb-3 grid size-12 place-items-center rounded-2xl bg-accent-soft text-accent-ink">
          <Icon name="kalendar" size={24} />
        </div>
        <h1 className="text-[20px] font-bold text-ink">Nástroj Diktátor nie je pre žiadnu firmu zapnutý</h1>
        <p className="mx-auto mt-2 max-w-md text-[14px] text-ink-2">
          Zapni Diktátor pre vybrané firmy v <strong>Správa → Diktátor</strong>, kde si zároveň nastavíš tvar číslovania projektov aj predvolené kroky.
        </p>
        {vidiSpravu && (
          <div className="mt-5">
            <ButtonLink href="/sprava/diktator" variant="primary">
              <Icon name="nastroj" size={16} />
              Otvoriť Nastavenia Diktátora
            </ButtonLink>
          </div>
        )}
      </div>
    )
  }

  const upravNavrh = (zmena: (prev: ProjektDiktatora) => ProjektDiktatora) => {
    setNavrh((prev) => zmena(prev))
    setZmenene(true)
    setHlasenie(null)
  }

  const vyberProjekt = (projekt: ProjektDiktatora) => {
    setNavrh(projekt)
    setZmenene(false)
    setPoradieNavrhu(null)
    setPotvrditZmazanieId(null)
    setHlasenie(null)
  }

  const novyProjekt = (firmaId?: string) => {
    const cielFirma =
      zapnuteFirmy.find((f) => f.id === firmaId) ??
      zapnuteFirmy.find((f) => f.id === navrh.firmaId) ??
      predvolenaFirma
    if (!cielFirma) return
    const { projekt, poradie } = vytvorCerstvyProjekt({
      firma: cielFirma,
      nastavenia,
      osoby,
      aktor: aktualnyPouzivatel,
      dnesIso,
    })
    setNavrh(projekt)
    setPoradieNavrhu(poradie)
    setZmenene(true)
    setPotvrditZmazanieId(null)
    setRozbaleneKroky({})
    setHlasenie(null)
  }

  const duplikujProjekt = () => {
    const rok = Number(dnesIso.slice(0, 4)) || 2026
    const poradie = cislovanieFirmy.nulovatRocne && rok > cislovanieFirmy.rokSerie ? 1 : cislovanieFirmy.dalsieCislo
    const terazIso = new Date().toISOString()
    const mapaId = new Map<string, string>()
    navrh.kroky.forEach((k, idx) => {
      mapaId.set(k.id, `dkrok-${idx + 1}-${Math.random().toString(36).slice(2, 6)}`)
    })
    const klonKroky: KrokProjektuDiktatora[] = navrh.kroky.map((k) => ({
      ...k,
      id: mapaId.get(k.id) as string,
      predchodcoviaIds: k.predchodcoviaIds.map((id) => mapaId.get(id)).filter((x): x is string => Boolean(x)),
      stav: 'otvorena',
      poznamkaStavu: '',
      dokonceneKedy: undefined,
    }))
    setNavrh({
      ...navrh,
      id: `dproj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      zakazkaId: null,
      cislo: formatujCisloProjektuDiktatora(cislovanieFirmy, poradie, rok),
      nazov: `${navrh.nazov} (kópia)`,
      archivovany: false,
      kroky: klonKroky,
      vytvorene: terazIso,
      zmenene: terazIso,
    })
    setPoradieNavrhu(poradie)
    setZmenene(true)
    setHlasenie({ druh: 'ok', text: 'Vytvorená kópia projektu s novým číslom — uprav detaily a ulož.' })
  }

  const dalsieCislo = () => {
    const rok = Number(dnesIso.slice(0, 4)) || 2026
    const novePoradie =
      poradieNavrhu !== null
        ? poradieNavrhu + 1
        : cislovanieFirmy.nulovatRocne && rok > cislovanieFirmy.rokSerie
          ? 1
          : cislovanieFirmy.dalsieCislo
    setPoradieNavrhu(novePoradie)
    upravNavrh((p) => ({ ...p, cislo: formatujCisloProjektuDiktatora(cislovanieFirmy, novePoradie, rok) }))
  }

  const zmenFirmu = (novaFirmaId: string) => {
    if (novaFirmaId === navrh.firmaId) return
    const novaFirma = firmy.find((f) => f.id === novaFirmaId) ?? null
    const numCfg = normalizujCislovanieFirmy(nastavenia.cislovaniePodlaFirmy[novaFirmaId], novaFirma)
    const sablona = normalizujSablonuFirmy(nastavenia.sablonyPodlaFirmy[novaFirmaId], novaFirmaId)
    const rok = Number(dnesIso.slice(0, 4)) || 2026
    const poradie = numCfg.nulovatRocne && rok > numCfg.rokSerie ? 1 : numCfg.dalsieCislo
    setPoradieNavrhu(poradie)
    upravNavrh((p) => ({
      ...p,
      firmaId: novaFirmaId,
      cislo: formatujCisloProjektuDiktatora(numCfg, poradie, rok),
      kroky: !ulozenyProjekt ? vytvorKrokyZoSablony(sablona, osoby, aktualnyPouzivatel.id) : p.kroky,
    }))
  }

  const nacitajZoSablony = () => {
    const cerstve = vytvorKrokyZoSablony(sablonaFirmy, osoby, aktualnyPouzivatel.id)
    upravNavrh((p) => ({ ...p, kroky: cerstve }))
    setRozbaleneKroky({})
  }

  const importujZoZakazky = (zakazkaId: string) => {
    setVyberZakazkyOtvoreny(false)
    setHlasenie({ druh: 'pracuje', text: 'Načítavam zákazku a jej harmonogram do Diktátora…' })
    startTransition(async () => {
      const res = await pripravProjektZoZakazky(zakazkaId)
      if (!res.ok) {
        setHlasenie({ druh: 'chyba', text: res.sprava })
        return
      }
      setNavrh(res.navrh)
      setPoradieNavrhu(res.poradiePouzite)
      setZmenene(!res.existujuciProjektId)
      setRozbaleneKroky({})
      setHlasenie({
        druh: 'ok',
        text: res.existujuciProjektId
          ? `Otvorený existujúci projekt Diktátora [${res.navrh.cislo}] prepojený so zákazkou.`
          : `Návrh projektu [${res.navrh.cislo}] pripravený zo zákazky (${res.navrh.kroky.length} krokov) — skontroluj termín a ulož.`,
      })
    })
  }

  const upravKrok = (krokId: string, zmena: (k: KrokProjektuDiktatora) => KrokProjektuDiktatora) => {
    upravNavrh((p) => ({ ...p, kroky: p.kroky.map((k) => (k.id === krokId ? zmena(k) : k)) }))
  }

  const pridajKrok = () => {
    upravNavrh((p) => {
      const posledny = p.kroky[p.kroky.length - 1]
      const dalsiIdx = p.kroky.length
      const farba = farbaKrokuMeta(undefined, dalsiIdx)
      const zaloznaOsoba = osoby[0] ?? null
      const novy: KrokProjektuDiktatora = {
        id: `dkrok-${dalsiIdx + 1}-${Math.random().toString(36).slice(2, 6)}`,
        nazov: `Nový krok ${dalsiIdx + 1}`,
        popis: '',
        trvanieDni: 3,
        posunDni: 0,
        rezimNadvaznosti: posledny ? 'after' : 'start',
        predchodcoviaIds: posledny ? [posledny.id] : [],
        farbaId: farba.id,
        osobaId: posledny?.osobaId || zaloznaOsoba?.id || '',
        osobaMeno: posledny?.osobaMeno || zaloznaOsoba?.meno,
        osobaEmail: posledny?.osobaEmail || zaloznaOsoba?.email || undefined,
        doKalendara: true,
        doUloh: true,
        stav: 'otvorena',
        poznamkaStavu: '',
      }
      setRozbaleneKroky((prev) => ({ ...prev, [novy.id]: true }))
      return { ...p, kroky: [...p.kroky, novy] }
    })
  }

  const posunKrok = (idx: number, delta: -1 | 1) => {
    upravNavrh((p) => {
      const ciel = idx + delta
      if (ciel < 0 || ciel >= p.kroky.length) return p
      const kopia = [...p.kroky]
      const [presunuty] = kopia.splice(idx, 1)
      kopia.splice(ciel, 0, presunuty as KrokProjektuDiktatora)
      return { ...p, kroky: kopia }
    })
  }

  const odstranKrok = (krokId: string) => {
    if (navrh.kroky.length <= 1) return
    upravNavrh((p) => {
      const ostavaju = p.kroky.filter((k) => k.id !== krokId)
      const vycistene = ostavaju.map((k, idx) => {
        const pred = k.predchodcoviaIds.filter((id) => id !== krokId)
        if (k.rezimNadvaznosti !== 'start' && pred.length === 0) {
          const zaloha = idx > 0 ? [ostavaju[idx - 1]!.id] : []
          return {
            ...k,
            rezimNadvaznosti: zaloha.length > 0 ? k.rezimNadvaznosti : ('start' as const),
            predchodcoviaIds: zaloha,
          }
        }
        return { ...k, predchodcoviaIds: pred }
      })
      return { ...p, kroky: vycistene }
    })
  }

  const uloz = (poUlozeni?: (ulozeneId: string) => void) => {
    if (!upravy) {
      if (ulozenyProjekt) poUlozeni?.(ulozenyProjekt.id)
      return
    }
    if (!navrh.nazov.trim()) {
      setHlasenie({ druh: 'chyba', text: 'Zadaj názov projektu.' })
      return
    }
    if (!navrh.cislo.trim()) {
      setHlasenie({ druh: 'chyba', text: 'Zadaj číslo projektu / zákazky.' })
      return
    }
    if (vypocet.upozornenieCyklu) {
      setHlasenie({ druh: 'chyba', text: vypocet.upozornenieCyklu })
      return
    }

    const rok = Number(dnesIso.slice(0, 4)) || 2026
    const posunCisla =
      !ulozenyProjekt && poradieNavrhu !== null ? { dalsieCislo: poradieNavrhu + 1, rokSerie: rok } : undefined

    setHlasenie({ druh: 'pracuje', text: 'Ukladám projekt v Diktátorovi…' })
    startTransition(async () => {
      const res = await ulozProjektDiktatora(navrh, posunCisla)
      if (!res.ok) {
        setHlasenie({ druh: 'chyba', text: res.sprava })
        return
      }
      setNavrh(res.projekt)
      setProjekty((prev) => {
        const existuje = prev.some((p) => p.id === res.projekt.id)
        return existuje ? prev.map((p) => (p.id === res.projekt.id ? res.projekt : p)) : [res.projekt, ...prev]
      })
      if (res.nastavenia) setNastavenia(res.nastavenia)
      setZmenene(false)
      setPoradieNavrhu(null)
      const pocetKal = vypocet.vypocitaneKroky.filter((k) => k.doKalendara).length
      const pocetUloh = vypocet.vypocitaneKroky.filter((k) => k.doUloh).length
      setHlasenie({
        druh: 'ok',
        text: `Projekt [${res.projekt.cislo}] „${res.projekt.nazov}“ je uložený (${pocetKal} v Kalendári · ${pocetUloh} úloh).`,
      })
      poUlozeni?.(res.projekt.id)
    })
  }

  const stiahniPdf = () => {
    const spustit = (id: string) => {
      const odkaz = document.createElement('a')
      odkaz.href = `/api/export/diktator-pdf?id=${encodeURIComponent(id)}`
      odkaz.rel = 'noopener'
      document.body.appendChild(odkaz)
      odkaz.click()
      odkaz.remove()
    }
    if (!ulozenyProjekt || (upravy && zmenene)) {
      uloz(spustit)
    } else {
      spustit(ulozenyProjekt.id)
    }
  }

  const prepniStavKroku = (cs: VypocitanyKrokDiktatora) => {
    if (!upravy) return
    const novyStav = cs.stav === 'splnena' ? 'otvorena' : 'splnena'
    const terazIso = new Date().toISOString()

    // Okamžitá optimistická zmena v UI
    setNavrh((prev) => ({
      ...prev,
      kroky: prev.kroky.map((k) =>
        k.id === cs.id ? { ...k, stav: novyStav, dokonceneKedy: novyStav === 'splnena' ? terazIso : undefined } : k,
      ),
    }))

    if (ulozenyProjekt && !zmenene) {
      startTransition(async () => {
        const res = await prepniStavKrokuDiktatora(ulozenyProjekt.id, cs.id, novyStav)
        if (res.ok) {
          setNavrh(res.projekt)
          setProjekty((prev) => prev.map((p) => (p.id === res.projekt.id ? res.projekt : p)))
        } else {
          setHlasenie({ druh: 'chyba', text: res.sprava })
        }
      })
    } else {
      setZmenene(true)
    }
  }

  const prepniArchiv = () => {
    if (!ulozenyProjekt || !upravy) return
    const aktualizovany: ProjektDiktatora = { ...navrh, archivovany: !navrh.archivovany }
    setHlasenie({ druh: 'pracuje', text: aktualizovany.archivovany ? 'Archivujem projekt…' : 'Obnovujem projekt…' })
    startTransition(async () => {
      const res = await ulozProjektDiktatora(aktualizovany)
      if (!res.ok) {
        setHlasenie({ druh: 'chyba', text: res.sprava })
        return
      }
      setNavrh(res.projekt)
      setProjekty((prev) => prev.map((p) => (p.id === res.projekt.id ? res.projekt : p)))
      setZmenene(false)
      setHlasenie({
        druh: 'ok',
        text: res.projekt.archivovany
          ? `Projekt [${res.projekt.cislo}] bol archivovaný.`
          : `Projekt [${res.projekt.cislo}] bol obnovený z archívu.`,
      })
    })
  }

  const potvrdZmazanie = () => {
    if (!ulozenyProjekt || !upravy) return
    const cielId = ulozenyProjekt.id
    const cielCislo = ulozenyProjekt.cislo
    setPotvrditZmazanieId(null)
    setHlasenie({ druh: 'pracuje', text: 'Odstraňujem projekt…' })
    startTransition(async () => {
      const res = await zmazProjektDiktatora(cielId)
      if (!res.ok) {
        setHlasenie({ druh: 'chyba', text: res.sprava })
        return
      }
      const zostavajuce = projekty.filter((p) => p.id !== cielId)
      setProjekty(zostavajuce)
      const dalsi = zostavajuce.find((p) => !p.archivovany) ?? zostavajuce[0]
      if (dalsi) {
        setNavrh(dalsi)
        setZmenene(false)
        setPoradieNavrhu(null)
      } else {
        novyProjekt(navrh.firmaId)
      }
      setHlasenie({ druh: 'ok', text: `Projekt [${cielCislo}] bol odstránený.` })
    })
  }

  const zobrazGantt = zalozka === 'all' || zalozka === 'gantt'
  const zobrazKalendar = zalozka === 'all' || zalozka === 'calendar'
  const zobrazOsoby = zalozka === 'all' || zalozka === 'people'
  const zobrazUlohy = zalozka === 'all' || zalozka === 'tasks'

  return (
    <div className="flex flex-col gap-5" data-rz="obrazovka-diktatora">
      {/* Horná hlavička Diktátora */}
      <HlavickaObrazovky
        nadpis="Diktátor"
        popis="Termínovanie projektov: spätný aj dopredný výpočet krokov v nadväznostiach, Gantt, plynulý kalendár a úlohy."
        akcie={
          <div className="flex flex-wrap items-center gap-2">
            {vidiSpravu && (
              <ButtonLink href="/sprava/diktator" variant="secondary">
                <Icon name="nastroj" size={15} />
                Nastavenia Diktátora
              </ButtonLink>
            )}
            {upravy && zakazky.length > 0 && (
              <Button variant="secondary" onClick={() => setVyberZakazkyOtvoreny((v) => !v)}>
                <Icon name="vrstvy" size={15} />
                Zo zákazky
              </Button>
            )}
            {upravy && (
              <Button onClick={() => novyProjekt()} data-rz="diktator-novy-projekt">
                <Icon name="plus" size={16} />
                Nový projekt
              </Button>
            )}
          </div>
        }
      />

      {/* Rozbaľovací výber zákazky MacGyvera na 1-klik import do Diktátora */}
      {vyberZakazkyOtvoreny && (
        <section
          aria-label="Importovať zákazku do Diktátora"
          className="rounded-card border border-accent-2 bg-accent-soft/60 p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[14px] font-bold text-ink">Prebrať zákazku z MacGyvera do Diktátora</h2>
              <p className="text-[12.5px] text-ink-2">
                Preberie číslo, firmu, názov a kroky z jej Harmonogramu prác (alebo zapnutých konfigurátorov).
              </p>
            </div>
            <Button variant="quiet" size="sm" onClick={() => setVyberZakazkyOtvoreny(false)}>
              Zavrieť
            </Button>
          </div>
          <div className="mt-3 grid max-h-60 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
            {zakazky.slice(0, 18).map((z) => {
              const uzPrepojene = projekty.some((p) => p.zakazkaId === z.id)
              return (
                <button
                  key={z.id}
                  type="button"
                  onClick={() => importujZoZakazky(z.id)}
                  className="flex flex-col gap-0.5 rounded-[10px] border border-line bg-card px-3 py-2 text-left transition-colors hover:border-accent hover:bg-pas"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="num text-[11.5px] font-extrabold text-accent-ink">{z.cislo}</span>
                    <span className="text-[11px] font-semibold text-ink-2">
                      {uzPrepojene ? 'Už v Diktátorovi' : z.maHarmonogram ? 'Má harmonogram' : 'Z rozpočtu'}
                    </span>
                  </div>
                  <span className="truncate text-[13px] font-bold text-ink">{z.nazov}</span>
                </button>
              )
            })}
          </div>
        </section>
      )}

      {/* Zoznam uložených projektov + Apple Mail vyhľadávanie */}
      {(projekty.length > 0 || hladanie.trim().length > 0) && (
        <section
          aria-label="Zoznam projektov Diktátora"
          className="flex flex-col gap-3 rounded-card border border-line bg-card p-3.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="relative min-w-[220px] max-w-[420px] flex-1">
              <Icon name="hladat" size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-2" />
              <input
                type="search"
                value={hladanie}
                onChange={(e) => setHladanie(e.target.value)}
                placeholder="Hľadať číslo projektu, názov, osobu…"
                aria-label="Hľadať projekty v Diktátorovi"
                className="min-h-10 w-full rounded-[10px] border border-line bg-card-2/70 pl-9 pr-8 text-[13.5px] text-ink placeholder:text-ink-2 focus:border-accent focus:bg-card focus:outline-none"
              />
              {hladanie && (
                <button
                  type="button"
                  aria-label="Vymazať hľadanie"
                  onClick={() => setHladanie('')}
                  className="absolute right-1.5 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-md text-ink-2 hover:bg-card-2 hover:text-ink"
                >
                  <Icon name="zavriet" size={13} />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <span className="num text-[12.5px] font-semibold text-ink-2">
                Projekty: <strong className="text-ink">{filtrovaneProjekty.length}</strong>
              </span>
              {projekty.some((p) => p.archivovany) && (
                <button
                  type="button"
                  onClick={() => setZobrazArchiv((v) => !v)}
                  className={cx(
                    'inline-flex min-h-8 items-center rounded-full border px-3 text-[12px] font-bold transition-colors',
                    zobrazArchiv
                      ? 'border-accent bg-accent-soft text-accent-ink'
                      : 'border-line bg-card text-ink-2 hover:bg-card-2',
                  )}
                >
                  Zobraziť aj archív
                </button>
              )}
            </div>
          </div>

          <div className="flex items-stretch gap-2 overflow-x-auto pb-0.5">
            {!ulozenyProjekt && (
              <div className="min-w-[210px] shrink-0 rounded-[10px] border border-dashed border-accent bg-accent-soft px-3 py-2 text-left">
                <div className="num text-[11px] font-extrabold text-accent-ink">
                  NOVÝ ROZPÍSANÝ · {navrh.cislo || '—'}
                </div>
                <div className="mt-0.5 truncate text-[13px] font-bold text-ink">{navrh.nazov || 'Nový projekt'}</div>
              </div>
            )}

            {filtrovaneProjekty.map((proj) => {
              const vybrany = proj.id === navrh.id
              const cmp = firmy.find((f) => f.id === proj.firmaId)
              const splnene = proj.kroky.filter((k) => k.stav === 'splnena').length
              return (
                <button
                  key={proj.id}
                  type="button"
                  onClick={() => vyberProjekt(proj)}
                  className={cx(
                    'min-w-[220px] max-w-[300px] shrink-0 rounded-[10px] border px-3 py-2 text-left transition-colors',
                    vybrany
                      ? 'border-accent bg-accent-soft'
                      : 'border-line bg-card-2/40 hover:border-accent/50 hover:bg-card-2/80',
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="num text-[11.5px] font-extrabold text-accent-ink">{proj.cislo}</span>
                    <span className="num text-[11px] font-semibold text-ink-2">
                      {splnene}/{proj.kroky.length} krokov
                    </span>
                  </div>
                  <div className="mt-0.5 truncate text-[13px] font-bold text-ink">{proj.nazov}</div>
                  <div className="num mt-0.5 truncate text-[11px] text-ink-2">
                    {cmp?.nazov ? `${cmp.nazov} · ` : ''}Termín: {formatujDatumDiktatorSk(proj.terminIso, false)}
                    {proj.archivovany ? ' · Archív' : ''}
                  </div>
                </button>
              )
            })}
          </div>
        </section>
      )}

      <RiadokStavu hlasenie={hlasenie} />

      {/* === 1. HLAVIČKA PROJEKTU + VERDIKT DIKTÁTORA === */}
      <section
        aria-label="Projekt, číslo zákazky a cieľový termín"
        data-rz="diktator-hlavicka"
        className="flex flex-col gap-4 rounded-card border border-line bg-card p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <Icon name="kalendar" size={17} className="text-accent-ink" />
            <h2 className="text-[15px] font-bold text-ink">1. Projekt, číslo zákazky a cieľový termín</h2>
            {ulozenyProjekt ? (
              zmenene ? (
                <span className="rounded-full bg-error-soft px-2.5 py-0.5 text-[11.5px] font-bold text-error">
                  Neuložené úpravy
                </span>
              ) : (
                <span className="rounded-full bg-profit-soft px-2.5 py-0.5 text-[11.5px] font-bold text-profit">
                  Uložené
                </span>
              )
            ) : (
              <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-[11.5px] font-bold text-accent-ink">
                Nový projekt (ešte neuložený)
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {ulozenyProjekt && upravy && (
              <>
                <Button variant="secondary" size="sm" onClick={duplikujProjekt}>
                  Duplikovať
                </Button>
                <Button variant="secondary" size="sm" disabled={pracuje} onClick={prepniArchiv}>
                  {navrh.archivovany ? 'Obnoviť z archívu' : 'Archivovať'}
                </Button>
                {potvrditZmazanieId === ulozenyProjekt.id ? (
                  <>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={pracuje}
                      onClick={potvrdZmazanie}
                      className="border-error/40 bg-error-soft text-error hover:bg-error/15"
                    >
                      Potvrdiť zmazanie
                    </Button>
                    <Button variant="quiet" size="sm" onClick={() => setPotvrditZmazanieId(null)}>
                      Zrušiť
                    </Button>
                  </>
                ) : (
                  <Button variant="quiet" size="sm" onClick={() => setPotvrditZmazanieId(ulozenyProjekt.id)}>
                    <span className="text-error">Zmazať</span>
                  </Button>
                )}
              </>
            )}

            <Button
              variant="secondary"
              size="sm"
              disabled={pracuje || Boolean(vypocet.upozornenieCyklu)}
              onClick={stiahniPdf}
              data-rz="diktator-pdf"
            >
              <Icon name="sipkaDole" size={14} />
              PDF (A4)
            </Button>

            {upravy && (
              <Button size="sm" disabled={pracuje} onClick={() => uloz()} data-rz="diktator-ulozit">
                <Icon name="fajka" size={14} />
                {pracuje ? 'Ukladám…' : ulozenyProjekt ? 'Uložiť zmeny' : 'Uložiť projekt'}
              </Button>
            )}
          </div>
        </div>

        {/* Polia hlavičky projektu */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="flex flex-col gap-1">
            <span className="text-[12.5px] font-bold text-ink-2">Názov projektu *</span>
            <input
              type="text"
              disabled={!upravy}
              value={navrh.nazov}
              placeholder="napr. Kuchyňa a vstavaný nábytok — RD"
              onChange={(e) => upravNavrh((p) => ({ ...p, nazov: e.target.value }))}
              className="min-h-10 rounded-[10px] border border-line bg-card px-3 text-[14px] font-semibold text-ink focus:border-accent focus:outline-none disabled:opacity-60"
            />
          </label>

          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[12.5px] font-bold text-ink-2">Číslo projektu / zákazky *</span>
              {upravy && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={dalsieCislo}
                    className="rounded px-1.5 py-0.5 text-[11px] font-bold text-accent-ink hover:bg-accent-soft"
                    title="Vygenerovať nasledujúce poradové číslo podľa nastavení firmy"
                  >
                    + Ďalšie
                  </button>
                  {vidiSpravu && (
                    <Link
                      href="/sprava/diktator"
                      className="rounded px-1.5 py-0.5 text-[11px] font-bold text-ink-2 hover:bg-card-2 hover:text-ink"
                    >
                      Tvar čísla
                    </Link>
                  )}
                </div>
              )}
            </div>
            <input
              type="text"
              disabled={!upravy}
              readOnly={!cislovanieFirmy.povolitRucnyPrepis}
              value={navrh.cislo}
              onChange={(e) => {
                setPoradieNavrhu(null)
                upravNavrh((p) => ({ ...p, cislo: e.target.value }))
              }}
              className="num min-h-10 rounded-[10px] border border-line bg-card px-3 text-[14px] font-bold text-ink focus:border-accent focus:outline-none disabled:opacity-60"
            />
          </div>

          <label className="flex flex-col gap-1">
            <span className="text-[12.5px] font-bold text-ink-2">Firma</span>
            <select
              disabled={!upravy}
              value={navrh.firmaId}
              onChange={(e) => zmenFirmu(e.target.value)}
              className="min-h-10 rounded-[10px] border border-line bg-card px-3 text-[13.5px] font-semibold text-ink focus:border-accent focus:outline-none disabled:opacity-60"
            >
              {zapnuteFirmy.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.nazov}
                </option>
              ))}
            </select>
          </label>

          {efektivnySmer === 'backward' ? (
            <label className="flex flex-col gap-1">
              <span className="text-[12.5px] font-bold text-ink-2">Termín ukončenia projektu *</span>
              <input
                type="date"
                disabled={!upravy}
                value={navrh.terminIso}
                onChange={(e) => e.target.value && upravNavrh((p) => ({ ...p, terminIso: e.target.value }))}
                className="num min-h-10 rounded-[10px] border border-line bg-card px-3 text-[14px] font-semibold text-ink focus:border-accent focus:outline-none disabled:opacity-60"
              />
            </label>
          ) : (
            <label className="flex flex-col gap-1">
              <span className="text-[12.5px] font-bold text-ink-2">Dátum štartu projektu *</span>
              <input
                type="date"
                disabled={!upravy}
                value={navrh.startIso}
                onChange={(e) => e.target.value && upravNavrh((p) => ({ ...p, startIso: e.target.value }))}
                className="num min-h-10 rounded-[10px] border border-line bg-card px-3 text-[14px] font-semibold text-ink focus:border-accent focus:outline-none disabled:opacity-60"
              />
            </label>
          )}
        </div>

        {/* Rýchle prepínače smeru a režimu dní */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <Segmented
              label="Smer výpočtu projektu"
              value={efektivnySmer}
              onChange={(val) => upravy && upravNavrh((p) => ({ ...p, smerOverride: val }))}
              options={[
                { value: 'backward', label: 'Spätne od ukončenia' },
                { value: 'forward', label: 'Od štartu dopredu' },
              ]}
            />
            <Segmented
              label="Režim dní projektu"
              value={efektivnyRezimDni}
              onChange={(val) => upravy && upravNavrh((p) => ({ ...p, rezimDniOverride: val }))}
              options={[
                { value: 'workdays', label: 'Pracovné dni + sviatky SR' },
                { value: 'calendar', label: 'Kalendárne dni' },
              ]}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-ink-2">
            {aktivnaFirma && (
              <span>
                Firma: <strong className="text-ink">{aktivnaFirma.nazov}</strong>
              </span>
            )}
            <span>·</span>
            <span className="num">
              Hotové kroky:{' '}
              <strong className="text-ink">
                {hotoveKroky}/{vypocet.vypocitaneKroky.length}
              </strong>
            </span>
            {navrh.zakazkaId && (
              <>
                <span>·</span>
                <Link
                  href={TRASY.otvoritZakazku(navrh.zakazkaId, { ciel: 'harmonogram' })}
                  className="font-bold text-accent-ink hover:underline"
                >
                  Otvoriť prepojenú zákazku
                </Link>
              </>
            )}
          </div>
        </div>

        {/* VERDIKT DIKTÁTORA */}
        <div
          data-rz="diktator-verdikt"
          className={cx(
            'flex flex-col gap-2 rounded-[12px] border px-4 py-3',
            vypocet.jeOneskorenyStart ? 'border-error/50 bg-error-soft' : 'border-accent-2 bg-accent-soft',
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <Icon
                name={vypocet.jeOneskorenyStart ? 'upozornenie' : 'asistent'}
                size={17}
                className={vypocet.jeOneskorenyStart ? 'text-error' : 'text-accent-ink'}
              />
              <span className="text-[14px] font-bold text-ink">
                {efektivnySmer === 'backward' ? (
                  <>
                    Najneskorší štart projektu:{' '}
                    <strong className={cx('num', vypocet.jeOneskorenyStart ? 'text-error' : 'text-accent-ink')}>
                      {formatujDatumDiktatorSk(vypocet.projektStartIso)}
                    </strong>
                  </>
                ) : (
                  <>
                    Vypočítané ukončenie projektu:{' '}
                    <strong className="num text-accent-ink">{formatujDatumDiktatorSk(vypocet.projektKoniecIso)}</strong>
                  </>
                )}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="num rounded-full border border-line bg-card px-2.5 py-0.5 text-[11.5px] font-bold text-ink">
                Rozsah: {formatujDatumDiktatorSk(vypocet.projektStartIso, false)} –{' '}
                {formatujDatumDiktatorSk(vypocet.projektKoniecIso, false)}
              </span>
              <span className="num rounded-full bg-accent px-2.5 py-0.5 text-[11.5px] font-bold text-na-akcente">
                Celkom {vypocet.celkovoDni} {efektivnyRezimDni === 'workdays' ? 'prac. dní' : 'kal. dní'}
              </span>
              {vypocet.usporaParalelneDni > 0 && (
                <span className="num rounded-full bg-profit-soft px-2.5 py-0.5 text-[11.5px] font-bold text-profit">
                  Paralelný beh šetrí {vypocet.usporaParalelneDni} d
                </span>
              )}
              {vypocet.jeOneskorenyStart ? (
                <span className="num rounded-full bg-error px-2.5 py-0.5 text-[11.5px] font-bold text-white">
                  Štart je {Math.abs(vypocet.rezervaPredStartomDni)} d pred dneškom!
                </span>
              ) : (
                <span className="num rounded-full bg-profit-soft px-2.5 py-0.5 text-[11.5px] font-bold text-profit">
                  Rezerva pred štartom: {vypocet.rezervaPredStartomDni} d
                </span>
              )}
            </div>
          </div>

          {(vypocet.sviatkyVRozsahu.length > 0 || vypocet.poznamkaUkotvenia || vypocet.upozornenieCyklu) && (
            <div className="flex flex-col gap-0.5 text-[12.5px] text-ink-2">
              {vypocet.upozornenieCyklu && <div className="font-bold text-error">{vypocet.upozornenieCyklu}</div>}
              {vypocet.poznamkaUkotvenia && <div>{vypocet.poznamkaUkotvenia}</div>}
              {vypocet.sviatkyVRozsahu.length > 0 && (
                <div>
                  Preskočené sviatky SR v rozsahu projektu:{' '}
                  <strong className="text-ink">
                    {vypocet.sviatkyVRozsahu.map((h) => `${formatujDatumDiktatorSk(h.iso, false)} (${h.nazov})`).join(', ')}
                  </strong>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* === 2. KROKY PROJEKTU A NADVÄZNOSTI (1..X) === */}
      <section aria-label="Kroky projektu a nadväznosti" data-rz="diktator-kroky" className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <h2 className="text-[12px] font-bold uppercase tracking-[0.06em] text-ink-2">
            2. Kroky projektu a nadväznosti ({navrh.kroky.length})
          </h2>
          {upravy && (
            <div className="flex flex-wrap items-center gap-1.5">
              <Button variant="secondary" size="sm" onClick={nacitajZoSablony}>
                <Icon name="vratit" size={14} />
                Načítať zo šablóny
              </Button>
              <Button size="sm" onClick={pridajKrok} data-rz="diktator-pridat-krok">
                <Icon name="plus" size={14} />
                Pridať krok
              </Button>
            </div>
          )}
        </div>

        <div className="divide-y divide-line overflow-hidden rounded-card border border-line bg-card">
          {vypocet.vypocitaneKroky.map((cs, idx) => {
            const rozbaleny = Boolean(rozbaleneKroky[cs.id])
            const ineKroky = navrh.kroky.filter((k) => k.id !== cs.id)
            const sablonaKrok = sablonaFirmy.kroky.find((sk) => sk.id === cs.sablonaKrokId)

            return (
              <div
                key={cs.id}
                className="flex flex-col gap-2.5 px-4 py-3"
                style={{ borderLeft: `4px solid ${cs.farbaMeta.solid}` }}
              >
                {/* Hlavný riadok kroku */}
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex min-w-[220px] flex-1 items-center gap-2">
                    <button
                      type="button"
                      disabled={!upravy}
                      onClick={() => prepniStavKroku(cs)}
                      title={cs.stav === 'splnena' ? 'Krok je splnený — klikni pre znovuotvorenie' : 'Označiť krok ako splnený'}
                      className="num inline-flex size-7 shrink-0 items-center justify-center rounded-[8px] border text-[12.5px] font-extrabold transition-colors"
                      style={{
                        backgroundColor: cs.stav === 'splnena' ? '#16A34A' : cs.farbaMeta.bg,
                        color: cs.stav === 'splnena' ? '#FFFFFF' : cs.farbaMeta.text,
                        borderColor: cs.stav === 'splnena' ? '#16A34A' : cs.farbaMeta.border,
                      }}
                    >
                      {cs.stav === 'splnena' ? <Icon name="fajka" size={13} strokeWidth={2.8} /> : cs.poradie}
                    </button>

                    <input
                      type="text"
                      disabled={!upravy}
                      value={cs.nazov}
                      onChange={(e) => upravKrok(cs.id, (k) => ({ ...k, nazov: e.target.value }))}
                      className={cx(
                        'min-h-9 w-full min-w-0 rounded-[9px] border border-line bg-card px-2.5 text-[13.5px] font-semibold text-ink focus:border-accent focus:outline-none disabled:opacity-70',
                        cs.stav === 'splnena' && 'line-through opacity-75',
                      )}
                    />
                  </div>

                  {/* Steppers pre trvanie v dňoch */}
                  <div className="inline-flex items-center gap-1 rounded-[9px] border border-line bg-card-2/70 px-1.5 py-0.5">
                    <button
                      type="button"
                      disabled={!upravy}
                      onClick={() => upravKrok(cs.id, (k) => ({ ...k, trvanieDni: Math.max(1, k.trvanieDni - 1) }))}
                      aria-label={`Ubrať deň pri kroku ${cs.nazov}`}
                      className="grid size-7 place-items-center rounded-[7px] text-[15px] font-bold text-ink hover:bg-card disabled:opacity-40"
                    >
                      −
                    </button>
                    <span className="num min-w-[44px] text-center text-[13px] font-bold text-ink">{cs.trvanieDni} d</span>
                    <button
                      type="button"
                      disabled={!upravy}
                      onClick={() => upravKrok(cs.id, (k) => ({ ...k, trvanieDni: Math.min(365, k.trvanieDni + 1) }))}
                      aria-label={`Pridať deň pri kroku ${cs.nazov}`}
                      className="grid size-7 place-items-center rounded-[7px] text-[15px] font-bold text-ink hover:bg-card disabled:opacity-40"
                    >
                      +
                    </button>
                  </div>

                  {/* Výber zodpovednej osoby */}
                  <div className="min-w-[200px] flex-[0_1_240px]">
                    <select
                      disabled={!upravy}
                      aria-label={`Zodpovedná osoba pre krok ${cs.nazov}`}
                      value={cs.vyriesenaOsoba?.id || cs.osobaId || ''}
                      onChange={(e) => {
                        const pid = e.target.value
                        const vybrana = osoby.find((o) => o.id === pid)
                        upravKrok(cs.id, (k) => ({
                          ...k,
                          osobaId: pid,
                          osobaMeno: vybrana?.meno,
                          osobaEmail: vybrana?.email || undefined,
                        }))
                      }}
                      className="min-h-9 w-full rounded-[9px] border border-line bg-card px-2.5 text-[13px] font-semibold text-ink focus:border-accent focus:outline-none disabled:opacity-60"
                    >
                      <option value="">Nepriradená osoba…</option>
                      {osoby.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.meno}
                          {o.funkcia ? ` (${o.funkcia})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Dátumové okno + rozbalenie + poradie + zmazanie */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className="num whitespace-nowrap rounded-[8px] border px-2.5 py-1 text-[12px] font-bold"
                      style={{
                        backgroundColor: cs.farbaMeta.bg,
                        color: cs.farbaMeta.text,
                        borderColor: cs.farbaMeta.border,
                      }}
                    >
                      {formatujKratkyDatumDiktatorSk(cs.startIso)} – {formatujKratkyDatumDiktatorSk(cs.koniecIso)}
                    </span>

                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setRozbaleneKroky((prev) => ({ ...prev, [cs.id]: !rozbaleny }))}
                      aria-expanded={rozbaleny}
                    >
                      {rozbaleny ? 'Skryť' : 'Nadväznosť a farba'}
                      <Icon name="dole" size={13} className={cx('transition-transform', rozbaleny && 'rotate-180')} />
                    </Button>

                    {upravy && (
                      <>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => posunKrok(idx, -1)}
                          aria-label={`Posunúť krok ${cs.nazov} vyššie`}
                          className="grid size-8 place-items-center rounded-[8px] border border-line bg-card text-ink-2 hover:bg-card-2 hover:text-ink disabled:opacity-35"
                        >
                          <Icon name="dole" size={13} className="rotate-180" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === vypocet.vypocitaneKroky.length - 1}
                          onClick={() => posunKrok(idx, 1)}
                          aria-label={`Posunúť krok ${cs.nazov} nižšie`}
                          className="grid size-8 place-items-center rounded-[8px] border border-line bg-card text-ink-2 hover:bg-card-2 hover:text-ink disabled:opacity-35"
                        >
                          <Icon name="dole" size={13} />
                        </button>
                        {vypocet.vypocitaneKroky.length > 1 && (
                          <button
                            type="button"
                            onClick={() => odstranKrok(cs.id)}
                            aria-label={`Odstrániť krok ${cs.nazov}`}
                            className="grid size-8 place-items-center rounded-[8px] border border-line bg-card text-error hover:bg-error-soft"
                          >
                            <Icon name="zavriet" size={13} />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {/* Podriadok: nadväznosť, kritická cesta, zmena osoby oproti šablóne */}
                <div className="flex flex-wrap items-center justify-between gap-2 pl-9">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[12px] text-ink-2">{popisNadvaznostiDiktatora(cs, navrh.kroky)}</span>
                    {cs.jeKriticky ? (
                      <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-bold text-accent-ink">
                        Kritická cesta
                      </span>
                    ) : (
                      <span className="num rounded-full bg-card-2 px-2 py-0.5 text-[11px] font-bold text-ink-2">
                        Rezerva +{cs.rezervaDni} d
                      </span>
                    )}
                    {cs.zmenenaOsobaOprotiSablone && cs.predvolenaOsobaMeno && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-error-soft px-2 py-0.5 text-[11px] font-bold text-error">
                        Zmenené oproti šablóne ({cs.predvolenaOsobaMeno})
                        {upravy && sablonaKrok && (
                          <button
                            type="button"
                            onClick={() => {
                              const defOsoba = osoby.find((o) => o.id === sablonaKrok.predvolenaOsobaId)
                              upravKrok(cs.id, (k) => ({
                                ...k,
                                osobaId: sablonaKrok.predvolenaOsobaId,
                                osobaMeno: defOsoba?.meno,
                                osobaEmail: defOsoba?.email || sablonaKrok.predvolenaOsobaEmail,
                              }))
                            }}
                            className="underline"
                          >
                            vrátiť
                          </button>
                        )}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 text-[11.5px] font-semibold text-ink-2">
                    <span>{cs.doKalendara ? '✓ Kalendár' : 'Bez Kalendára'}</span>
                    <span>·</span>
                    <span>{cs.doUloh ? '✓ Úlohy' : 'Bez úlohy'}</span>
                  </div>
                </div>

                {/* Rozbaliteľné detailné parametre kroku */}
                {rozbaleny && (
                  <div className="ml-0 mt-1 flex flex-col gap-3 rounded-[10px] border border-line bg-card-2/60 p-3.5 sm:ml-9">
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      <label className="flex flex-col gap-1">
                        <span className="text-[12px] font-bold text-ink-2">Popis úlohy pre zodpovednú osobu</span>
                        <input
                          type="text"
                          disabled={!upravy}
                          value={cs.popis}
                          placeholder="Čo presne treba v tomto kroku spraviť a skontrolovať…"
                          onChange={(e) => upravKrok(cs.id, (k) => ({ ...k, popis: e.target.value }))}
                          className="min-h-9 rounded-[9px] border border-line bg-card px-2.5 text-[13px] text-ink focus:border-accent focus:outline-none"
                        />
                      </label>

                      <label className="flex flex-col gap-1">
                        <span className="text-[12px] font-bold text-ink-2">Vlastné meno osoby / subdodávateľa (ak nie je v zozname)</span>
                        <input
                          type="text"
                          disabled={!upravy}
                          value={cs.osobaId ? '' : cs.osobaMeno ?? ''}
                          placeholder={cs.osobaId ? `Vybraté zo zoznamu: ${cs.vyriesenaOsobaMeno}` : 'napr. Ján Kováč — Stolárstvo'}
                          onChange={(e) =>
                            upravKrok(cs.id, (k) => ({
                              ...k,
                              osobaId: '',
                              osobaMeno: e.target.value,
                              osobaEmail: undefined,
                            }))
                          }
                          className="min-h-9 rounded-[9px] border border-line bg-card px-2.5 text-[13px] text-ink focus:border-accent focus:outline-none"
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <label className="flex flex-col gap-1">
                        <span className="text-[12px] font-bold text-ink-2">Typ nadväznosti</span>
                        <select
                          disabled={!upravy}
                          value={cs.rezimNadvaznosti}
                          onChange={(e) => {
                            const rezim = e.target.value as TypNadvaznostiDiktatora
                            upravKrok(cs.id, (k) => {
                              if (rezim === 'start') return { ...k, rezimNadvaznosti: 'start', predchodcoviaIds: [] }
                              const zaloha =
                                k.predchodcoviaIds.length > 0
                                  ? k.predchodcoviaIds
                                  : idx > 0
                                    ? [navrh.kroky[idx - 1]!.id]
                                    : ineKroky[0]
                                      ? [ineKroky[0].id]
                                      : []
                              return {
                                ...k,
                                rezimNadvaznosti: rezim,
                                predchodcoviaIds:
                                  rezim === 'parallel_start' || rezim === 'parallel_end' ? zaloha.slice(0, 1) : zaloha,
                              }
                            })
                          }}
                          className="min-h-9 rounded-[9px] border border-line bg-card px-2.5 text-[13px] font-semibold text-ink focus:border-accent focus:outline-none"
                        >
                          <option value="start">Prvý krok (štart projektu)</option>
                          <option value="after">Po dokončení predchádzajúceho kroku</option>
                          <option value="parallel_start">Paralelne — spoločný štart s krokom</option>
                          <option value="parallel_end">Paralelne — spoločný koniec s krokom</option>
                        </select>
                      </label>

                      <label className="flex flex-col gap-1">
                        <span className="text-[12px] font-bold text-ink-2">Posun / odstup v dňoch (+ / −)</span>
                        <input
                          type="number"
                          disabled={!upravy}
                          min={-60}
                          max={180}
                          value={cs.posunDni}
                          onChange={(e) =>
                            upravKrok(cs.id, (k) => ({
                              ...k,
                              posunDni: Math.max(-60, Math.min(180, Number(e.target.value) || 0)),
                            }))
                          }
                          className="num min-h-9 rounded-[9px] border border-line bg-card px-2.5 text-[13px] font-semibold text-ink focus:border-accent focus:outline-none"
                        />
                      </label>
                    </div>

                    {cs.rezimNadvaznosti !== 'start' && ineKroky.length > 0 && (
                      <div>
                        <span className="mb-1.5 block text-[12px] font-semibold text-ink-2">
                          {cs.rezimNadvaznosti === 'after'
                            ? 'Vyber jeden alebo viac predchádzajúcich krokov, na ktoré tento krok čaká:'
                            : 'Vyber krok, s ktorým tento krok beží paralelne:'}
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {navrh.kroky.map((kand, cIdx) => {
                            if (kand.id === cs.id) return null
                            const vybrany = cs.predchodcoviaIds.includes(kand.id)
                            return (
                              <button
                                key={kand.id}
                                type="button"
                                disabled={!upravy}
                                onClick={() => {
                                  upravKrok(cs.id, (k) => {
                                    if (k.rezimNadvaznosti === 'parallel_start' || k.rezimNadvaznosti === 'parallel_end') {
                                      return { ...k, predchodcoviaIds: [kand.id] }
                                    }
                                    const dalsie = vybrany
                                      ? k.predchodcoviaIds.filter((id) => id !== kand.id)
                                      : [...k.predchodcoviaIds, kand.id]
                                    return dalsie.length > 0 ? { ...k, predchodcoviaIds: dalsie } : k
                                  })
                                }}
                                className={cx(
                                  'inline-flex min-h-8 items-center gap-1 rounded-full border px-2.5 text-[12px] font-bold transition-colors',
                                  vybrany
                                    ? 'border-accent bg-accent text-na-akcente'
                                    : 'border-line bg-card text-ink hover:bg-card-2',
                                )}
                              >
                                {vybrany && <Icon name="fajka" size={11} strokeWidth={2.8} />}
                                Krok {cIdx + 1}: {kand.nazov}
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    )}

                    {/* Výber farby kroku + prepínače Kalendár a Úlohy */}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-2.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[12px] font-semibold text-ink-2">Farba kroku:</span>
                        {FARBY_KROKOV_DIKTATORA.map((col) => {
                          const aktivna = col.id === cs.farbaId
                          return (
                            <button
                              key={col.id}
                              type="button"
                              disabled={!upravy}
                              title={col.nazov}
                              aria-label={`Farba ${col.nazov} pre ${cs.nazov}`}
                              onClick={() => upravKrok(cs.id, (k) => ({ ...k, farbaId: col.id as FarbaKrokuId }))}
                              className="inline-flex size-6 items-center justify-center rounded-full transition-transform hover:scale-105"
                              style={{
                                backgroundColor: col.bg,
                                border: aktivna ? `2.5px solid ${col.solid}` : `1px solid ${col.border}`,
                              }}
                            >
                              {aktivna && <span className="size-2 rounded-full" style={{ backgroundColor: col.solid }} />}
                            </button>
                          )
                        })}
                      </div>

                      <div className="flex flex-wrap items-center gap-4">
                        <div className="flex items-center gap-2">
                          <span id={`kal-${cs.id}`} className="text-[12.5px] font-semibold text-ink">
                            Kalendár
                          </span>
                          <Prepinac
                            oznacenie={`kal-${cs.id}`}
                            zapnuty={cs.doKalendara}
                            disabled={!upravy}
                            onPrepni={(v) => upravKrok(cs.id, (k) => ({ ...k, doKalendara: v }))}
                          />
                        </div>
                        <div className="flex items-center gap-2">
                          <span id={`ulohy-${cs.id}`} className="text-[12.5px] font-semibold text-ink">
                            Zoznam úloh
                          </span>
                          <Prepinac
                            oznacenie={`ulohy-${cs.id}`}
                            zapnuty={cs.doUloh}
                            disabled={!upravy}
                            onPrepni={(v) => upravKrok(cs.id, (k) => ({ ...k, doUloh: v }))}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )
          })}

          {/* Päta krokov */}
          {upravy && (
            <div className="flex flex-wrap items-center justify-between gap-2 bg-card-2/30 px-4 py-3">
              <Button variant="secondary" size="sm" onClick={pridajKrok}>
                <Icon name="plus" size={14} />
                Pridať ďalší krok
              </Button>
              <Button size="sm" disabled={pracuje} onClick={() => uloz()}>
                <Icon name="fajka" size={14} />
                {pracuje ? 'Ukladám…' : ulozenyProjekt ? 'Uložiť a zosynchronizovať projekt' : 'Uložiť projekt'}
              </Button>
            </div>
          )}
        </div>
      </section>

      {/* === PREPÍNAČ VÝSTUPOV DIKTÁTORA === */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Segmented
          label="Zobrazenie výstupov Diktátora"
          value={zalozka}
          onChange={setZalozka}
          options={[
            { value: 'all', label: 'Všetky výstupy' },
            { value: 'gantt', label: 'Gantt' },
            { value: 'calendar', label: 'Plynulý Kalendár' },
            { value: 'people', label: 'Osoby' },
            { value: 'tasks', label: 'Úlohy' },
          ]}
        />
      </div>

      {/* 3A. Celkový harmonogram (Gantt + Súhrnná tabuľka) */}
      {zobrazGantt && <GanttDiktatora projekt={navrh} vypocet={vypocet} />}

      {/* 3B. Plynulý viacmesačný Kalendár */}
      {zobrazKalendar && (
        <PlynulyKalendarDiktatora
          projekt={navrh}
          vypocet={vypocet}
          dnesIso={dnesIso}
          vsetkyPolozky={vsetkyKalendarovePolozky}
          onVyberProjekt={(pid) => {
            const ciel = projekty.find((p) => p.id === pid)
            if (ciel) vyberProjekt(ciel)
          }}
        />
      )}

      {/* 3C & 3D. Zodpovedné osoby a Zoznam úloh */}
      {(zobrazOsoby || zobrazUlohy) && (
        <PrehladOsobAUlohDiktatora
          projekt={navrh}
          vypocet={vypocet}
          ulozeneVDb={Boolean(ulozenyProjekt)}
          zobrazOsoby={zobrazOsoby}
          zobrazUlohy={zobrazUlohy}
          upravy={upravy}
          onPrepniStavKroku={prepniStavKroku}
        />
      )}
    </div>
  )
}
