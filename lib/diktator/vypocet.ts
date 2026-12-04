/**
 * Deterministický PDM/DAG výpočtový engine nástroja Diktátor (odkukaný z Terminátora):
 * - Spätný výpočet od cieľového termínu ukončenia (`backward`) aj dopredný od štartu (`forward`),
 * - Pracovné dni + slovenské sviatky SR (`workdays`) alebo kalendárne dni (`calendar`),
 * - Všetky 4 režimy nadväznosti (`start`, `after`, `parallel_start`, `parallel_end`) + `posunDni` (`-60..+180`),
 * - Spätný PDM prechod pre presný výpočet časovej rezervy (`rezervaDni`) a kritickej cesty (`jeKriticky`),
 * - Plynulé viacmesačné ISO týždne (`Po – Ne`) bez lámania mesiacov a most z Harmonogramu zákazky MacGyvera.
 */
import {
  denVTyzniIso,
  formatujDatumIso,
  jePlatnyDatum,
  jePracovnyDen,
  nazovSviatkuSk,
  pridajKalendarneDni,
} from '@/lib/harmonogram/sviatky'
import type { EtapaHarmonogramu, HarmonogramZakazky } from '@/lib/harmonogram/typy'
import { normalizujCislovanieFirmy } from './cislovanie'
import {
  farbaKrokuMeta,
  PREDVOLENY_VZOR_KALENDARA,
  PREDVOLENY_VZOR_ULOHY,
  type FarbaKrokuId,
  type FirmaDiktatora,
  type KrokProjektuDiktatora,
  type NastaveniaDiktatora,
  type OsobaDiktatora,
  type PolozkaKalendaraDiktatora,
  type ProjektDiktatora,
  type RezimDniDiktatora,
  type SablonaFirmyDiktator,
  type SablonaKrokuDiktatora,
  type SmerDiktatora,
  type StavKrokuDiktatora,
  type TypNadvaznostiDiktatora,
  type VypocetDiktatora,
  type VypocitanyKrokDiktatora,
} from './typy'

const SK_DEN_KRATKY = ['Po', 'Ut', 'St', 'Št', 'Pi', 'So', 'Ne'] as const
const PLATNE_REZIMY = new Set<string>(['start', 'after', 'parallel_start', 'parallel_end'])
const PLATNE_STAVY = new Set<string>(['otvorena', 'splnena', 'nesplnena', 'zrusena'])

/** Dnešný dátum v pásme Europe/Bratislava vo formáte `YYYY-MM-DD`. */
export function dnesIsoDiktator(teraz = new Date()): string {
  try {
    const casti = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Bratislava',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(teraz)
    const mapa = Object.fromEntries(casti.map((p) => [p.type, p.value]))
    if (mapa.year && mapa.month && mapa.day) return `${mapa.year}-${mapa.month}-${mapa.day}`
  } catch {
    // fallback na UTC
  }
  return formatujDatumIso(teraz)
}

/** Pondelok ISO týždňa obsahujúceho daný dátum (`YYYY-MM-DD`). */
export function pondelokIsoTyzna(iso: string): string {
  const dow = denVTyzniIso(iso) // 1..7
  return pridajKalendarneDni(iso, -(dow - 1))
}

/** Nedeľa ISO týždňa obsahujúceho daný dátum (`YYYY-MM-DD`). */
export function nedelaIsoTyzna(iso: string): string {
  const dow = denVTyzniIso(iso) // 1..7
  return pridajKalendarneDni(iso, 7 - dow)
}

/** Platný pracovný alebo kalendárny deň pre daný režim Diktátora. */
export function jePlatnyDenDiktatora(iso: string, rezimDni: RezimDniDiktatora): boolean {
  if (rezimDni === 'calendar') return true
  return jePracovnyDen(iso, true)
}

/** Formát `Po 14. 12. 2026` alebo `14. 12. 2026`. */
export function formatujDatumDiktatorSk(iso: string, vcitaneDna = true): string {
  if (!jePlatnyDatum(iso)) return iso || '—'
  const [r, m, d] = iso.split('-').map(Number) as [number, number, number]
  if (!vcitaneDna) return `${d}. ${m}. ${r}`
  const den = SK_DEN_KRATKY[denVTyzniIso(iso) - 1] ?? ''
  return `${den} ${d}. ${m}. ${r}`
}

/** Krátky formát `Po 14.12.`. */
export function formatujKratkyDatumDiktatorSk(iso: string): string {
  if (!jePlatnyDatum(iso)) return iso || '—'
  const [, m, d] = iso.split('-').map(Number) as [number, number, number]
  const den = SK_DEN_KRATKY[denVTyzniIso(iso) - 1] ?? ''
  return `${den} ${d}.${m}.`
}

/** Predvolená šablóna krokov pre firmu v MacGyverovi (realizácie stavieb / interiérov). */
export function predvoleneKrokySablonyFirmy(firmaId: string): SablonaKrokuDiktatora[] {
  const k = firmaId.slice(0, 8) || 'firma'
  return [
    {
      id: `tpl-${k}-1`,
      nazov: 'Zameranie a technická príprava',
      popis: 'Finálne zameranie na stavbe, potvrdenie rozmerov a technických podkladov pred realizáciou.',
      trvanieDni: 3,
      posunDni: 0,
      rezimNadvaznosti: 'start',
      predchodcoviaIds: [],
      farbaId: 'blue',
      predvolenaOsobaId: '',
      doKalendara: true,
      doUloh: true,
    },
    {
      id: `tpl-${k}-2`,
      nazov: 'Objednávka materiálu a subdodávok (MTZ)',
      popis: 'Objednanie materiálu, komponentov a potvrdenie termínov dodávateľov paralelne s prípravou.',
      trvanieDni: 5,
      posunDni: 0,
      rezimNadvaznosti: 'parallel_start',
      predchodcoviaIds: [`tpl-${k}-1`],
      farbaId: 'amber',
      predvolenaOsobaId: '',
      doKalendara: true,
      doUloh: true,
    },
    {
      id: `tpl-${k}-3`,
      nazov: 'Hlavná realizácia a montáž',
      popis: 'Stavebné práce, inštalácie a montáž podľa schválenej ponuky a harmonogramu.',
      trvanieDni: 8,
      posunDni: 0,
      rezimNadvaznosti: 'after',
      predchodcoviaIds: [`tpl-${k}-1`, `tpl-${k}-2`],
      farbaId: 'violet',
      predvolenaOsobaId: '',
      doKalendara: true,
      doUloh: true,
    },
    {
      id: `tpl-${k}-4`,
      nazov: 'Kontrola kvality a odovzdanie diela',
      popis: 'Výstupná kontrola, odstránenie drobností, upratanie a podpis preberacieho protokolu.',
      trvanieDni: 2,
      posunDni: 0,
      rezimNadvaznosti: 'after',
      predchodcoviaIds: [`tpl-${k}-3`],
      farbaId: 'emerald',
      predvolenaOsobaId: '',
      doKalendara: true,
      doUloh: true,
    },
  ]
}

export function predvolenaSablonaFirmy(firmaId: string): SablonaFirmyDiktator {
  return {
    firmaId,
    smer: 'backward',
    rezimDni: 'workdays',
    vzorKalendara: PREDVOLENY_VZOR_KALENDARA,
    vzorUlohy: PREDVOLENY_VZOR_ULOHY,
    autoKalendar: true,
    autoUlohy: true,
    kroky: predvoleneKrokySablonyFirmy(firmaId),
  }
}

function normalizujKrokSablony(surovy: unknown, idx: number): SablonaKrokuDiktatora | null {
  if (!surovy || typeof surovy !== 'object') return null
  const r = surovy as Partial<SablonaKrokuDiktatora>
  const id = typeof r.id === 'string' && r.id.trim() ? r.id.trim() : `tpl-krok-${idx + 1}`
  const nazov = typeof r.nazov === 'string' && r.nazov.trim() ? r.nazov.trim() : `Krok ${idx + 1}`
  const popis = typeof r.popis === 'string' ? r.popis.trim() : ''
  const trvanieDni = Math.max(1, Math.min(365, Math.round(Number(r.trvanieDni) || 1)))
  const posunDni = Math.max(-60, Math.min(180, Math.round(Number(r.posunDni) || 0)))
  const rezimNadvaznosti: TypNadvaznostiDiktatora =
    typeof r.rezimNadvaznosti === 'string' && PLATNE_REZIMY.has(r.rezimNadvaznosti)
      ? (r.rezimNadvaznosti as TypNadvaznostiDiktatora)
      : idx === 0
        ? 'start'
        : 'after'
  const predchodcoviaIds = Array.isArray(r.predchodcoviaIds)
    ? Array.from(
        new Set(
          r.predchodcoviaIds
            .map((x) => (typeof x === 'string' ? x.trim() : ''))
            .filter((x) => x && x !== id),
        ),
      )
    : []
  const farba = farbaKrokuMeta(r.farbaId, idx)

  return {
    id,
    nazov,
    popis,
    trvanieDni,
    posunDni,
    rezimNadvaznosti: rezimNadvaznosti === 'start' ? 'start' : rezimNadvaznosti,
    predchodcoviaIds: rezimNadvaznosti === 'start' ? [] : predchodcoviaIds,
    farbaId: farba.id,
    predvolenaOsobaId: typeof r.predvolenaOsobaId === 'string' ? r.predvolenaOsobaId.trim() : '',
    predvolenaOsobaMeno:
      typeof r.predvolenaOsobaMeno === 'string' && r.predvolenaOsobaMeno.trim()
        ? r.predvolenaOsobaMeno.trim()
        : undefined,
    predvolenaOsobaEmail:
      typeof r.predvolenaOsobaEmail === 'string' && r.predvolenaOsobaEmail.trim()
        ? r.predvolenaOsobaEmail.trim().toLowerCase()
        : undefined,
    doKalendara: r.doKalendara !== false,
    doUloh: r.doUloh !== false,
  }
}

export function normalizujSablonuFirmy(surove: unknown, firmaId: string): SablonaFirmyDiktator {
  const def = predvolenaSablonaFirmy(firmaId)
  if (!surove || typeof surove !== 'object') return def
  const r = surove as Partial<SablonaFirmyDiktator>
  const suroveKroky = Array.isArray(r.kroky)
    ? r.kroky.map((k, idx) => normalizujKrokSablony(k, idx)).filter((k): k is SablonaKrokuDiktatora => k !== null)
    : []
  const kroky = suroveKroky.length > 0 ? suroveKroky : def.kroky
  const platneIds = new Set(kroky.map((k) => k.id))
  const cisteKroky = kroky.map((k) => {
    const cistiPred = k.predchodcoviaIds.filter((id) => platneIds.has(id))
    if (k.rezimNadvaznosti === 'start' || cistiPred.length === 0) {
      return { ...k, rezimNadvaznosti: 'start' as const, predchodcoviaIds: [] }
    }
    return {
      ...k,
      predchodcoviaIds:
        k.rezimNadvaznosti === 'parallel_start' || k.rezimNadvaznosti === 'parallel_end'
          ? cistiPred.slice(0, 1)
          : cistiPred,
    }
  })

  return {
    firmaId,
    smer: r.smer === 'forward' ? 'forward' : 'backward',
    rezimDni: r.rezimDni === 'calendar' ? 'calendar' : 'workdays',
    vzorKalendara:
      typeof r.vzorKalendara === 'string' && r.vzorKalendara.trim()
        ? r.vzorKalendara.trim()
        : PREDVOLENY_VZOR_KALENDARA,
    vzorUlohy:
      typeof r.vzorUlohy === 'string' && r.vzorUlohy.trim() ? r.vzorUlohy.trim() : PREDVOLENY_VZOR_ULOHY,
    autoKalendar: r.autoKalendar !== false,
    autoUlohy: r.autoUlohy !== false,
    kroky: cisteKroky,
  }
}

export function normalizujKrokProjektu(surovy: unknown, idx: number): KrokProjektuDiktatora | null {
  if (!surovy || typeof surovy !== 'object') return null
  const r = surovy as Partial<KrokProjektuDiktatora>
  const id = typeof r.id === 'string' && r.id.trim() ? r.id.trim() : `krok-${idx + 1}`
  const nazov = typeof r.nazov === 'string' && r.nazov.trim() ? r.nazov.trim() : `Krok ${idx + 1}`
  const trvanieDni = Math.max(1, Math.min(365, Math.round(Number(r.trvanieDni) || 1)))
  const posunDni = Math.max(-60, Math.min(180, Math.round(Number(r.posunDni) || 0)))
  const rezimNadvaznosti: TypNadvaznostiDiktatora =
    typeof r.rezimNadvaznosti === 'string' && PLATNE_REZIMY.has(r.rezimNadvaznosti)
      ? (r.rezimNadvaznosti as TypNadvaznostiDiktatora)
      : idx === 0
        ? 'start'
        : 'after'
  const predchodcoviaIds = Array.isArray(r.predchodcoviaIds)
    ? Array.from(
        new Set(
          r.predchodcoviaIds
            .map((x) => (typeof x === 'string' ? x.trim() : ''))
            .filter((x) => x && x !== id),
        ),
      )
    : []
  const farba = farbaKrokuMeta(r.farbaId, idx)
  const stav: StavKrokuDiktatora =
    typeof r.stav === 'string' && PLATNE_STAVY.has(r.stav) ? (r.stav as StavKrokuDiktatora) : 'otvorena'

  return {
    id,
    sablonaKrokId: typeof r.sablonaKrokId === 'string' && r.sablonaKrokId.trim() ? r.sablonaKrokId.trim() : undefined,
    nazov,
    popis: typeof r.popis === 'string' ? r.popis.trim() : '',
    trvanieDni,
    posunDni,
    rezimNadvaznosti,
    predchodcoviaIds: rezimNadvaznosti === 'start' ? [] : predchodcoviaIds,
    farbaId: farba.id,
    osobaId: typeof r.osobaId === 'string' ? r.osobaId.trim() : '',
    osobaMeno: typeof r.osobaMeno === 'string' && r.osobaMeno.trim() ? r.osobaMeno.trim() : undefined,
    osobaEmail:
      typeof r.osobaEmail === 'string' && r.osobaEmail.trim() ? r.osobaEmail.trim().toLowerCase() : undefined,
    doKalendara: r.doKalendara !== false,
    doUloh: r.doUloh !== false,
    stav,
    poznamkaStavu: typeof r.poznamkaStavu === 'string' ? r.poznamkaStavu.trim() : '',
    dokonceneKedy:
      typeof r.dokonceneKedy === 'string' && r.dokonceneKedy.trim() ? r.dokonceneKedy.trim() : undefined,
  }
}

/** Normalizuje globálne nastavenia Diktátora pre zoznam firiem MacGyvera. */
export function normalizujNastaveniaDiktatora(
  surove: unknown,
  firmy: readonly FirmaDiktatora[],
): NastaveniaDiktatora {
  const r = surove && typeof surove === 'object' ? (surove as Partial<NastaveniaDiktatora>) : {}
  const firmyMapa = new Map(firmy.map((f) => [f.id, f]))

  const zapnuteFirmyIds =
    r.zapnuteFirmyIds === null || r.zapnuteFirmyIds === undefined
      ? firmy.filter((f) => f.aktivna).map((f) => f.id)
      : Array.isArray(r.zapnuteFirmyIds)
        ? Array.from(
            new Set(
              r.zapnuteFirmyIds
                .map((id) => (typeof id === 'string' ? id.trim() : ''))
                .filter((id) => id && firmyMapa.has(id)),
            ),
          )
        : firmy.filter((f) => f.aktivna).map((f) => f.id)

  const vsetkyFirmyIds = new Set<string>([
    ...firmy.map((f) => f.id),
    ...Object.keys(r.cislovaniePodlaFirmy ?? {}),
    ...Object.keys(r.sablonyPodlaFirmy ?? {}),
  ])

  const cislovaniePodlaFirmy: Record<string, ReturnType<typeof normalizujCislovanieFirmy>> = {}
  const sablonyPodlaFirmy: Record<string, SablonaFirmyDiktator> = {}
  for (const fid of vsetkyFirmyIds) {
    if (!fid) continue
    const firma = firmyMapa.get(fid) ?? null
    cislovaniePodlaFirmy[fid] = normalizujCislovanieFirmy(r.cislovaniePodlaFirmy?.[fid], firma)
    sablonyPodlaFirmy[fid] = normalizujSablonuFirmy(r.sablonyPodlaFirmy?.[fid], fid)
  }

  const externeOsoby: OsobaDiktatora[] = Array.isArray(r.externeOsoby)
    ? r.externeOsoby
        .filter((o): o is OsobaDiktatora => Boolean(o && typeof o === 'object' && typeof (o as OsobaDiktatora).meno === 'string'))
        .map((o, idx) => ({
          id: typeof o.id === 'string' && o.id.trim() ? o.id.trim() : `ext-${idx + 1}`,
          meno: o.meno.trim(),
          email: typeof o.email === 'string' ? o.email.trim().toLowerCase() : '',
          funkcia: typeof o.funkcia === 'string' ? o.funkcia.trim() : '',
          externe: true,
        }))
        .filter((o) => o.meno.length > 0)
    : []

  return {
    zapnuteFirmyIds,
    cislovaniePodlaFirmy,
    sablonyPodlaFirmy,
    externeOsoby,
  }
}

/** Vyrieši osobu podľa ID alebo e-mailu. */
export function vyriesOsobuDiktatora(
  osoby: readonly OsobaDiktatora[],
  osobaId?: string | null,
  fallbackEmail?: string | null,
): OsobaDiktatora | null {
  const cisteId = (osobaId ?? '').trim()
  if (cisteId) {
    const podlaId = osoby.find((o) => o.id === cisteId)
    if (podlaId) return podlaId
  }
  const cistyEmail = (fallbackEmail ?? '').trim().toLowerCase()
  if (cistyEmail) {
    const podlaEmailu = osoby.find((o) => o.email && o.email.trim().toLowerCase() === cistyEmail)
    if (podlaEmailu) return podlaEmailu
  }
  return null
}

/** Vytvorí kroky projektu zo šablóny firmy. */
export function vytvorKrokyZoSablony(
  sablona: SablonaFirmyDiktator,
  osoby: readonly OsobaDiktatora[],
  fallbackOsobaId = '',
): KrokProjektuDiktatora[] {
  const mapaId = new Map<string, string>()
  sablona.kroky.forEach((sk, idx) => {
    mapaId.set(sk.id, `dkrok-${idx + 1}-${Math.random().toString(36).slice(2, 6)}`)
  })

  return sablona.kroky.map((sk) => {
    const vyriesena = vyriesOsobuDiktatora(osoby, sk.predvolenaOsobaId, sk.predvolenaOsobaEmail)
    const zvoleneId = vyriesena?.id || sk.predvolenaOsobaId || fallbackOsobaId
    const zvolenaOsoba = vyriesena || osoby.find((o) => o.id === zvoleneId) || null
    return {
      id: mapaId.get(sk.id) as string,
      sablonaKrokId: sk.id,
      nazov: sk.nazov,
      popis: sk.popis,
      trvanieDni: sk.trvanieDni,
      posunDni: sk.posunDni,
      rezimNadvaznosti: sk.rezimNadvaznosti,
      predchodcoviaIds: sk.predchodcoviaIds
        .map((stareId) => mapaId.get(stareId))
        .filter((x): x is string => Boolean(x)),
      farbaId: sk.farbaId,
      osobaId: zvoleneId,
      osobaMeno: zvolenaOsoba?.meno || sk.predvolenaOsobaMeno || undefined,
      osobaEmail: zvolenaOsoba?.email || sk.predvolenaOsobaEmail || undefined,
      doKalendara: sk.doKalendara,
      doUloh: sk.doUloh,
      stav: 'otvorena',
      poznamkaStavu: '',
    }
  })
}

const MAPA_PROFESIE_NA_FARBU: Record<string, FarbaKrokuId> = {
  milnik: 'blue',
  stavbari: 'amber',
  elektrikari: 'rose',
  vodari: 'cyan',
  oknari: 'blue',
  podlahari: 'orange',
  tapetari: 'lime',
  stolari: 'amber',
  dverari: 'violet',
  klimatizacia: 'cyan',
  mobiliar: 'emerald',
}

/**
 * Premení existujúci Harmonogram prác zákazky MacGyvera (krok 5) na kroky Diktátora
 * so zachovaním trvaní, nadväzností (FS → `after`, SS → `parallel_start`) a farieb profesií.
 */
export function vytvorKrokyZHarmonogramuZakazky(
  harmonogram: HarmonogramZakazky,
  fallbackOsoba?: OsobaDiktatora | null,
): KrokProjektuDiktatora[] {
  const etapy: readonly EtapaHarmonogramu[] = harmonogram.etapy
  if (etapy.length === 0) return []

  const mapaId = new Map<string, string>()
  etapy.forEach((e, idx) => {
    mapaId.set(e.id, `dharm-${idx + 1}-${e.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 12)}`)
  })

  return etapy.map((e, idx) => {
    const platneNadv = e.nadvaznosti.filter((n) => mapaId.has(n.predchodcaId) && n.predchodcaId !== e.id)
    let rezimNadvaznosti: TypNadvaznostiDiktatora = 'start'
    let predchodcoviaIds: string[] = []
    let posunDni = 0

    if (platneNadv.length > 0) {
      const maFs = platneNadv.some((n) => n.typ === 'FS')
      if (maFs) {
        rezimNadvaznosti = 'after'
        const fsVazby = platneNadv.filter((n) => n.typ === 'FS')
        predchodcoviaIds = fsVazby.map((n) => mapaId.get(n.predchodcaId) as string)
        posunDni = fsVazby[0]?.posunDni ?? 0
      } else {
        rezimNadvaznosti = 'parallel_start'
        const prva = platneNadv[0]!
        predchodcoviaIds = [mapaId.get(prva.predchodcaId) as string]
        posunDni = prva.posunDni
      }
    }

    const farbaId =
      MAPA_PROFESIE_NA_FARBU[e.profesiaKod] ?? farbaKrokuMeta(undefined, idx).id

    return {
      id: mapaId.get(e.id) as string,
      nazov: e.nazov,
      popis: e.poznamka?.trim() || (e.vyrobnaLehotaTyzdn > 0 ? `Výrobná lehota: ${e.vyrobnaLehotaTyzdn} týž.` : ''),
      trvanieDni: Math.max(1, Math.min(365, Math.round(e.trvanieDni))),
      posunDni: Math.max(-60, Math.min(180, Math.round(posunDni))),
      rezimNadvaznosti,
      predchodcoviaIds,
      farbaId,
      osobaId: fallbackOsoba?.id ?? '',
      osobaMeno: fallbackOsoba?.meno,
      osobaEmail: fallbackOsoba?.email || undefined,
      doKalendara: true,
      doUloh: true,
      stav: 'otvorena',
      poznamkaStavu: '',
    }
  })
}

/** Ľudský slovenský popis nadväznosti kroku (identický s Terminátorom). */
export function popisNadvaznostiDiktatora(
  krok: Pick<KrokProjektuDiktatora, 'rezimNadvaznosti' | 'predchodcoviaIds' | 'posunDni'>,
  vsetkyKroky: ReadonlyArray<{ id: string }>,
): string {
  if (krok.rezimNadvaznosti === 'start' || !krok.predchodcoviaIds || krok.predchodcoviaIds.length === 0) {
    return 'Prvý krok (štart projektu)'
  }
  const nazvy = krok.predchodcoviaIds
    .map((id) => {
      const idx = vsetkyKroky.findIndex((x) => x.id === id)
      return idx >= 0 ? `Krok ${idx + 1}` : null
    })
    .filter((x): x is string => Boolean(x))
    .join(' + ')
  if (!nazvy) return 'Prvý krok (štart projektu)'
  const posunTxt =
    krok.posunDni > 0 ? ` (+${krok.posunDni} d)` : krok.posunDni < 0 ? ` (${krok.posunDni} d)` : ''
  if (krok.rezimNadvaznosti === 'after') return `Po dokončení: ${nazvy}${posunTxt}`
  if (krok.rezimNadvaznosti === 'parallel_start') return `Paralelne (štart s ${nazvy})${posunTxt}`
  if (krok.rezimNadvaznosti === 'parallel_end') return `Paralelne (koniec s ${nazvy})${posunTxt}`
  return nazvy
}

/**
 * Deterministický PDM/DAG výpočet celého projektu Diktátora:
 * 1. Zostaví súvislú časovú os platných dní (`workdays` bez víkendov a SR sviatkov, alebo `calendar`).
 * 2. Vyrieši relatívne pozície krokov (`start`, `after`, `parallel_start`, `parallel_end` + `posunDni`) a odhalí cykly.
 * 3. Spätným PDM prechodom vypočíta časovú rezervu (`rezervaDni`) a kritickú cestu (`jeKriticky`).
 * 4. Ukotví celý harmonogram spätne od `terminIso` alebo dopredu od `startIso` a dopočíta varovania aj sviatky SR.
 */
export function vypocitajHarmonogramDiktatora(vstup: {
  projekt: ProjektDiktatora
  sablonaFirmy?: SablonaFirmyDiktator | null
  osoby: readonly OsobaDiktatora[]
  dnesIso?: string
}): VypocetDiktatora {
  const { projekt, osoby } = vstup
  const dnesIso = vstup.dnesIso || dnesIsoDiktator()
  const sablona = vstup.sablonaFirmy ?? predvolenaSablonaFirmy(projekt.firmaId)

  const smer: SmerDiktatora = projekt.smerOverride || sablona.smer
  const rezimDni: RezimDniDiktatora = projekt.rezimDniOverride || sablona.rezimDni
  const kotvaRaw = smer === 'backward' ? projekt.terminIso : projekt.startIso
  const bezpecnaKotva = jePlatnyDatum(kotvaRaw) ? kotvaRaw : dnesIso

  // Súvislé pole platných dní okolo ukotvenia (-420 až +420 kalendárnych dní)
  const os: string[] = []
  for (let offset = -420; offset <= 420; offset++) {
    const iso = pridajKalendarneDni(bezpecnaKotva, offset)
    if (jePlatnyDenDiktatora(iso, rezimDni)) {
      os.push(iso)
    }
  }

  let kotvaIdx = -1
  if (smer === 'backward') {
    for (let i = os.length - 1; i >= 0; i--) {
      if ((os[i] as string) <= bezpecnaKotva) {
        kotvaIdx = i
        break
      }
    }
  } else {
    for (let i = 0; i < os.length; i++) {
      if ((os[i] as string) >= bezpecnaKotva) {
        kotvaIdx = i
        break
      }
    }
  }
  if (kotvaIdx < 0) kotvaIdx = Math.floor(os.length / 2)

  const kroky = projekt.kroky
  const krokPodlaId = new Map(kroky.map((k) => [k.id, k]))
  const memo = new Map<string, { relStart: number; relKoniecExcl: number }>()
  const navstivene = new Set<string>()
  let upozornenieCyklu: string | null = null

  const vyriesKrok = (krok: KrokProjektuDiktatora): { relStart: number; relKoniecExcl: number } => {
    const cached = memo.get(krok.id)
    if (cached) return cached
    if (navstivene.has(krok.id)) {
      upozornenieCyklu = `Zistená kruhová nadväznosť pri kroku „${krok.nazov}“ — uprav predchodcov.`
      const dur = Math.max(1, Number(krok.trvanieDni) || 1)
      return { relStart: 0, relKoniecExcl: dur }
    }
    navstivene.add(krok.id)

    const dur = Math.max(1, Number(krok.trvanieDni) || 1)
    const lag = Number(krok.posunDni) || 0
    const platniPred = (krok.predchodcoviaIds || []).filter((id) => id !== krok.id && krokPodlaId.has(id))

    let relStart = 0
    let relKoniecExcl = dur

    if (krok.rezimNadvaznosti === 'start' || platniPred.length === 0) {
      relStart = Math.max(0, lag)
      relKoniecExcl = relStart + dur
    } else if (krok.rezimNadvaznosti === 'after') {
      let maxPredKoniec = 0
      for (const predId of platniPred) {
        const pred = vyriesKrok(krokPodlaId.get(predId)!)
        if (pred.relKoniecExcl > maxPredKoniec) maxPredKoniec = pred.relKoniecExcl
      }
      relStart = maxPredKoniec + lag
      relKoniecExcl = relStart + dur
    } else if (krok.rezimNadvaznosti === 'parallel_start') {
      const ref = vyriesKrok(krokPodlaId.get(platniPred[0]!)!)
      relStart = ref.relStart + lag
      relKoniecExcl = relStart + dur
    } else if (krok.rezimNadvaznosti === 'parallel_end') {
      const ref = vyriesKrok(krokPodlaId.get(platniPred[0]!)!)
      relKoniecExcl = ref.relKoniecExcl + lag
      relStart = relKoniecExcl - dur
    }

    navstivene.delete(krok.id)
    const vysledok = { relStart, relKoniecExcl }
    memo.set(krok.id, vysledok)
    return vysledok
  }

  for (const k of kroky) vyriesKrok(k)

  let minRel = Infinity
  let maxRel = -Infinity
  for (const k of kroky) {
    const r = memo.get(k.id)!
    if (r.relStart < minRel) minRel = r.relStart
    if (r.relKoniecExcl > maxRel) maxRel = r.relKoniecExcl
  }
  if (!Number.isFinite(minRel)) {
    minRel = 0
    maxRel = 1
  }

  const posun = -minRel
  const celkovoDni = Math.max(1, maxRel - minRel)
  const sucetSekvencnychDni = kroky.reduce((acc, k) => acc + Math.max(1, Number(k.trvanieDni) || 1), 0)
  const usporaParalelneDni = Math.max(0, sucetSekvencnychDni - celkovoDni)

  // Spätný PDM prechod pre časovú rezervu (slack) a kritickú cestu
  const projektNormKoniec = maxRel + posun
  const najneskorsiKoniec = new Map<string, number>()
  const najneskorsiStart = new Map<string, number>()
  for (const k of kroky) {
    const dur = Math.max(1, Number(k.trvanieDni) || 1)
    najneskorsiKoniec.set(k.id, projektNormKoniec)
    najneskorsiStart.set(k.id, projektNormKoniec - dur)
  }

  for (let priechod = 0; priechod <= kroky.length; priechod++) {
    for (const k of kroky) {
      const dur = Math.max(1, Number(k.trvanieDni) || 1)
      const lf = najneskorsiKoniec.get(k.id)!
      const ls = Math.min(najneskorsiStart.get(k.id)!, lf - dur)
      najneskorsiStart.set(k.id, ls)

      const platniPred = (k.predchodcoviaIds || []).filter((id) => id !== k.id && krokPodlaId.has(id))
      const lag = Number(k.posunDni) || 0

      if (k.rezimNadvaznosti === 'after') {
        for (const predId of platniPred) {
          const povolenyKoniec = ls - lag
          if (povolenyKoniec < najneskorsiKoniec.get(predId)!) {
            najneskorsiKoniec.set(predId, povolenyKoniec)
            const predDur = Math.max(1, Number(krokPodlaId.get(predId)!.trvanieDni) || 1)
            if (povolenyKoniec - predDur < najneskorsiStart.get(predId)!) {
              najneskorsiStart.set(predId, povolenyKoniec - predDur)
            }
          }
        }
      } else if (k.rezimNadvaznosti === 'parallel_start' && platniPred[0]) {
        const pred = krokPodlaId.get(platniPred[0])!
        const povolenyStart = ls - lag
        if (povolenyStart < najneskorsiStart.get(pred.id)!) {
          najneskorsiStart.set(pred.id, povolenyStart)
        }
      } else if (k.rezimNadvaznosti === 'parallel_end' && platniPred[0]) {
        const pred = krokPodlaId.get(platniPred[0])!
        const povolenyKoniec = lf - lag
        if (povolenyKoniec < najneskorsiKoniec.get(pred.id)!) {
          najneskorsiKoniec.set(pred.id, povolenyKoniec)
          const predDur = Math.max(1, Number(pred.trvanieDni) || 1)
          if (povolenyKoniec - predDur < najneskorsiStart.get(pred.id)!) {
            najneskorsiStart.set(pred.id, povolenyKoniec - predDur)
          }
        }
      }
    }
  }

  const mapujDenIdx = (normDen: number): number =>
    smer === 'backward' ? kotvaIdx - (celkovoDni - 1 - normDen) : kotvaIdx + normDen

  const stavPodlaId = new Map(kroky.map((k) => [k.id, k.stav]))

  const vypocitaneKroky: VypocitanyKrokDiktatora[] = kroky.map((k, idx) => {
    const raw = memo.get(k.id)!
    const normStart = raw.relStart + posun
    const normKoniecExcl = raw.relKoniecExcl + posun
    const startOsIdx = mapujDenIdx(normStart)
    const koniecOsIdx = mapujDenIdx(normKoniecExcl - 1)

    const startIso = os[Math.max(0, Math.min(os.length - 1, startOsIdx))] as string
    const koniecIso = os[Math.max(0, Math.min(os.length - 1, koniecOsIdx))] as string

    const aktivneDni: string[] = []
    for (let ti = startOsIdx; ti <= koniecOsIdx; ti++) {
      if (ti >= 0 && ti < os.length) aktivneDni.push(os[ti] as string)
    }

    const lf = najneskorsiKoniec.get(k.id)!
    const rezervaDni = Math.max(0, lf - normKoniecExcl)
    const jeKriticky = rezervaDni === 0

    const farbaMeta = farbaKrokuMeta(k.farbaId, idx)
    const vyriesenaOsoba = vyriesOsobuDiktatora(osoby, k.osobaId, k.osobaEmail)
    const vyriesenaOsobaMeno = vyriesenaOsoba?.meno || k.osobaMeno || 'Nepriradené'
    const vyriesenaOsobaFunkcia = vyriesenaOsoba?.funkcia || ''
    const vyriesenaOsobaEmail = vyriesenaOsoba?.email || k.osobaEmail || ''

    const sablonaKrok = sablona.kroky.find((sk) => sk.id === k.sablonaKrokId)
    const predvolenaOsoba = sablonaKrok
      ? vyriesOsobuDiktatora(osoby, sablonaKrok.predvolenaOsobaId, sablonaKrok.predvolenaOsobaEmail)
      : null
    const zmenenaOsobaOprotiSablone = Boolean(
      predvolenaOsoba && vyriesenaOsoba && predvolenaOsoba.id !== vyriesenaOsoba.id,
    )

    const stitokKalendara = sablona.vzorKalendara
      .replace(/\{\{cislo\}\}/g, projekt.cislo || '—')
      .replace(/\{\{osoba\}\}/g, vyriesenaOsobaMeno)
      .replace(/\{\{projekt\}\}/g, projekt.nazov || 'Projekt')
      .replace(/\{\{krok\}\}/g, k.nazov)

    const nazovUlohy = sablona.vzorUlohy
      .replace(/\{\{cislo\}\}/g, projekt.cislo || '—')
      .replace(/\{\{osoba\}\}/g, vyriesenaOsobaMeno)
      .replace(/\{\{projekt\}\}/g, projekt.nazov || 'Projekt')
      .replace(/\{\{krok\}\}/g, k.nazov)

    const jePoTermine = k.stav === 'otvorena' && koniecIso < dnesIso
    const cakaNaPredchodcu =
      k.rezimNadvaznosti === 'after' && k.predchodcoviaIds.some((pid) => stavPodlaId.get(pid) !== 'splnena')

    return {
      ...k,
      poradie: idx + 1,
      normStart,
      normKoniecExcl,
      startIso,
      koniecIso,
      aktivneDni,
      rezervaDni,
      jeKriticky,
      farbaMeta,
      vyriesenaOsoba,
      vyriesenaOsobaMeno,
      vyriesenaOsobaFunkcia,
      vyriesenaOsobaEmail,
      predvolenaOsobaMeno: predvolenaOsoba?.meno,
      zmenenaOsobaOprotiSablone,
      stitokKalendara,
      nazovUlohy,
      jePoTermine,
      cakaNaPredchodcu,
    }
  })

  const projektStartIso =
    vypocitaneKroky.length > 0
      ? vypocitaneKroky.reduce((min, cs) => (cs.startIso < min ? cs.startIso : min), vypocitaneKroky[0]!.startIso)
      : bezpecnaKotva
  const projektKoniecIso =
    vypocitaneKroky.length > 0
      ? vypocitaneKroky.reduce((max, cs) => (cs.koniecIso > max ? cs.koniecIso : max), vypocitaneKroky[0]!.koniecIso)
      : bezpecnaKotva

  let dnesIdx = os.findIndex((iso) => iso >= dnesIso)
  if (dnesIdx < 0) dnesIdx = 0
  const startProjektuIdx = os.indexOf(projektStartIso)
  const rezervaPredStartomDni = startProjektuIdx >= 0 ? startProjektuIdx - dnesIdx : 0
  const jeOneskorenyStart = rezervaPredStartomDni < 0

  const sviatkyVRozsahu: Array<{ iso: string; nazov: string }> = []
  if (rezimDni === 'workdays') {
    let cur = projektStartIso
    let guard = 0
    while (cur <= projektKoniecIso && guard < 500) {
      const dow = denVTyzniIso(cur)
      const nazov = nazovSviatkuSk(cur)
      if (nazov && dow >= 1 && dow <= 5) {
        sviatkyVRozsahu.push({ iso: cur, nazov })
      }
      cur = pridajKalendarneDni(cur, 1)
      guard++
    }
  }

  const poznamkaUkotvenia =
    smer === 'backward' && projektKoniecIso !== bezpecnaKotva
      ? `Zadaný dátum ${formatujDatumDiktatorSk(bezpecnaKotva)} je voľný deň — ukončenie je ukotvené na posledný pracovný deň ${formatujDatumDiktatorSk(projektKoniecIso)}.`
      : smer === 'forward' && projektStartIso !== bezpecnaKotva
        ? `Zadaný dátum ${formatujDatumDiktatorSk(bezpecnaKotva)} je voľný deň — štart je ukotvený na najbližší pracovný deň ${formatujDatumDiktatorSk(projektStartIso)}.`
        : null

  return {
    smer,
    rezimDni,
    vypocitaneKroky,
    projektStartIso,
    projektKoniecIso,
    celkovoDni,
    sucetSekvencnychDni,
    usporaParalelneDni,
    rezervaPredStartomDni,
    jeOneskorenyStart,
    sviatkyVRozsahu,
    upozornenieCyklu,
    poznamkaUkotvenia,
  }
}

/**
 * Zostaví plynulý prúd ISO týždňov (`Pondelok – Nedeľa`) cez prelom mesiacov bez lámania a bez hluchých políčok.
 */
export function zostavPlynuleTyzdne(vstup: {
  startIso: string
  koniecIso: string
  dnesIso: string
  zahrnutDnesok?: boolean
  tyzdneSkor?: number
  tyzdneNeskor?: number
}): string[][] {
  let minIso = jePlatnyDatum(vstup.startIso) ? vstup.startIso : vstup.dnesIso
  let maxIso = jePlatnyDatum(vstup.koniecIso) ? vstup.koniecIso : vstup.dnesIso
  if (vstup.zahrnutDnesok) {
    if (vstup.dnesIso < minIso) minIso = vstup.dnesIso
    if (vstup.dnesIso > maxIso) maxIso = vstup.dnesIso
  }
  const pondelok = pridajKalendarneDni(pondelokIsoTyzna(minIso), -(vstup.tyzdneSkor ?? 0) * 7)
  const nedela = pridajKalendarneDni(nedelaIsoTyzna(maxIso), (vstup.tyzdneNeskor ?? 0) * 7)

  const tyzdne: string[][] = []
  let kurzor = pondelok
  let guard = 0
  while (kurzor <= nedela && guard < 60) {
    const tyzden: string[] = []
    for (let d = 0; d < 7; d++) {
      tyzden.push(pridajKalendarneDni(kurzor, d))
    }
    tyzdne.push(tyzden)
    kurzor = pridajKalendarneDni(kurzor, 7)
    guard++
  }
  return tyzdne
}

/** Zostaví kalendárne položky zo všetkých aktívnych (nearchivovaných) projektov pre celofiremný kalendár. */
export function zostavPolozkyKalendaraProjektov(vstup: {
  projekty: readonly ProjektDiktatora[]
  nastavenia: NastaveniaDiktatora
  osoby: readonly OsobaDiktatora[]
  dnesIso?: string
}): PolozkaKalendaraDiktatora[] {
  const vysledok: PolozkaKalendaraDiktatora[] = []
  for (const proj of vstup.projekty) {
    if (proj.archivovany) continue
    const sablona = vstup.nastavenia.sablonyPodlaFirmy[proj.firmaId] ?? predvolenaSablonaFirmy(proj.firmaId)
    if (!sablona.autoKalendar) continue
    const vypocet = vypocitajHarmonogramDiktatora({
      projekt: proj,
      sablonaFirmy: sablona,
      osoby: vstup.osoby,
      dnesIso: vstup.dnesIso,
    })
    for (const cs of vypocet.vypocitaneKroky) {
      if (!cs.doKalendara) continue
      vysledok.push({
        id: `${proj.id}:${cs.id}`,
        projektId: proj.id,
        firmaId: proj.firmaId,
        cisloProjektu: proj.cislo,
        nazovProjektu: proj.nazov,
        krokId: cs.id,
        poradieKroku: cs.poradie,
        nazovKroku: cs.nazov,
        osobaMeno: cs.vyriesenaOsobaMeno,
        startIso: cs.startIso,
        koniecIso: cs.koniecIso,
        aktivneDni: cs.aktivneDni,
        farbaMeta: cs.farbaMeta,
        stav: cs.stav,
      })
    }
  }
  return vysledok
}
