/**
 * Predvolené rozsiahle projekty v archíve (natiahnuté z repozitárov `heksovroh.cegledy.sk` a `poliklinika`)
 * a čisté pomocné funkcie na zostavenie prehľadových kariet.
 */
import { PODKLADY_HEKSOV_ROH, PODKLADY_POLIKLINIKA, STRUKTURA_HEKSOV_ROH, STRUKTURA_POLIKLINIKA } from './katalog-budov'
import { vypocitajRozpocetProjektu } from './kalkulacia'
import { analyzujPriestoroveVymery, vygenerujRozpocetZPodkladov } from './nacenovac-agent'
import type { PrehladRozsiahlehoProjektu, RozsiahlyProjekt } from './typy'

export const ID_HEKSOV_ROH = '019392a0-0001-7000-8000-000000000001'
export const ID_POLIKLINIKA = '019392a0-0002-7000-8000-000000000002'

/** Vytvorí kanonické počiatočné objekty projektov Heksov roh a Poliklinika Lučenec s kompletným nacenením. */
export function vytvorPredvoleneRozsiahleProjekty(): RozsiahlyProjekt[] {
  const rozpocetHeksov = vygenerujRozpocetZPodkladov(STRUKTURA_HEKSOV_ROH, {
    standard: 'klinika_komercny',
    rozsah: 'kompletna_rekonstrukcia',
    sadzbaDph: '0.23',
    rezervaPodiel: '0.1',
  })

  const rozpocetPoliklinika = vygenerujRozpocetZPodkladov(STRUKTURA_POLIKLINIKA, {
    standard: 'klinika_komercny',
    rozsah: 'kompletna_rekonstrukcia',
    sadzbaDph: '0.23',
    rezervaPodiel: '0.08',
  })

  return [
    {
      id: ID_HEKSOV_ROH,
      slug: 'heksov-roh',
      cislo: 'PROJ-2026-001',
      nazov: 'Heksov roh',
      podtitul:
        'Kompletná rekonštrukcia a interiér 3 podlaží (1. PP pivnica s klenbami, 1. NP so zadným krídlom, 2. NP klinika) — 51 priestorov / 91 zastávok, 376 kusov interiéru a 08-DOMČEK.',
      lokalita: 'Rimavská Sobota',
      typStavby: 'klinika_administrativa',
      stav: 'nacenovanie',
      firmaId: null,
      firmaNazov: 'Správcovia / IMM',
      repozitar: 'radocegledy-max/heksovroh.cegledy.sk',
      prehliadkaUrl: 'https://heksovroh.cegledy.sk',
      struktura: structuredClone(STRUKTURA_HEKSOV_ROH),
      podklady: structuredClone(PODKLADY_HEKSOV_ROH),
      rozpocet: rozpocetHeksov,
      historiaAgenta: [
        {
          id: 'hist-hr-init',
          kedy: '2026-12-04T14:00:00.000Z',
          rezim: 'bez_ai',
          prikaz: 'Natiahnutie podkladov z repozitára heksovroh.cegledy.sk a úvodné nacenenie stavby',
          odpoved:
            'Načítané 3 podlažia (805,10 m²), 51 priestorov, 68 dverných krídel, 35 okien, 4 pivničné klenby, 51 stolárskych súprav Mimesis + 08-DOMČEK a 24 tapiet. Zostavený položkový rozpočet v 10 etapách s 10 % rezervou.',
          zmenaPredajaBezDph: null,
        },
      ],
      poznamka:
        'Zariadenie vychádza z projektov Recepcia, Derma Laser clinic 2022 a Stomatológia 2020 + doplnenie celej budovy (Higgsfield r9). Pred realizáciou overiť zameraním výmery 1. NP / 1. PP a schodiskové prestupy.',
      vytvorene: '2026-12-04T14:00:00.000Z',
      zmenene: '2026-12-04T14:00:00.000Z',
    },
    {
      id: ID_POLIKLINIKA,
      slug: 'poliklinika-lucenec',
      cislo: 'PROJ-2026-002',
      nazov: 'Poliklinika Lučenec',
      podtitul:
        'Komplexná prestavba a modernizácia 3 nadzemných podlaží (1.–3. NP, Návrh 2026 + IFC sken 2025) — 182 miestností, lekáreň, stomatológia, ambulantné trakty a 6 výťahových interiérov.',
      lokalita: 'Lučenec',
      typStavby: 'poliklinika_zdravotnictvo',
      stav: 'nacenovanie',
      firmaId: null,
      firmaNazov: 'IMM / Správcovia',
      repozitar: 'radocegledy-max/poliklinika',
      prehliadkaUrl: 'https://poliklinika.cegledy.sk',
      struktura: structuredClone(STRUKTURA_POLIKLINIKA),
      podklady: structuredClone(PODKLADY_POLIKLINIKA),
      rozpocet: rozpocetPoliklinika,
      historiaAgenta: [
        {
          id: 'hist-pk-init',
          kedy: '2026-12-04T14:00:00.000Z',
          rezim: 'bez_ai',
          prikaz: 'Natiahnutie podkladov z repozitára poliklinika (Návrh 2026 + 12× PDF Drive) a nacenenie stavby',
          odpoved:
            'Načítané 3 nadzemné podlažia (4 377,24 m²), 182 miestností (61 s overeným uzavretým polygónom), 422 stenových obrysov, 92 ŽB stĺpov a 2 výťahy (osobný + lôžkový). Zostavený položkový rozpočet v 10 etapách s 8 % rezervou.',
          zmenaPredajaBezDph: null,
        },
      ],
      poznamka:
        'Podlahové výmery čerpané z vizuálne overených popisov v pôdorysoch 2026 (nie zo zastaranej tabuľky legendy). Profesie VZT hygienických tried, EPS/HSP a výťahy dopresniť dopytom subdodávateľov.',
      vytvorene: '2026-12-04T14:00:00.000Z',
      zmenene: '2026-12-04T14:00:00.000Z',
    },
  ]
}

/** Prevedie plný objekt projektu na kompaktný prehľad pre karty Archívu a Dashboard. */
export function naPrehladProjektu(p: RozsiahlyProjekt): PrehladRozsiahlehoProjektu {
  const celkovaPlochaM2 = analyzujPriestoroveVymery(p.struktura).celkovaPlochaM2
  const vys = vypocitajRozpocetProjektu(p.rozpocet, celkovaPlochaM2)

  return {
    id: p.id,
    slug: p.slug,
    cislo: p.cislo,
    nazov: p.nazov,
    podtitul: p.podtitul,
    lokalita: p.lokalita,
    typStavby: p.typStavby,
    stav: p.stav,
    firmaNazov: p.firmaNazov,
    repozitar: p.repozitar,
    prehliadkaUrl: p.prehliadkaUrl,
    pocetPodlazi: p.struktura.podlazia.length,
    pocetMiestnosti: p.struktura.miestnosti.length,
    celkovaPlochaM2,
    pocetPodkladov: p.podklady.length,
    pocetRizik: p.struktura.rizika.length,
    nakladBezDph: vys.celkomNakladBezDph,
    predajBezDph: vys.celkomPredajBezDph,
    predajSDph: vys.celkomPredajSDph,
    predajNaM2BezDph: vys.predajNaM2BezDph,
    podielCennikaMacGyverPct: vys.podlaZdrojaCeny.macgyver_cennik.podielPredajaPct,
    zmenene: p.zmenene,
  }
}

/** Bezpečný URL slug z názvu nového projektu. */
export function vytvorSlugProjektu(nazov: string, existujuceSlugy: readonly string[] = []): string {
  const zaklad =
    nazov
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'projekt'

  if (!existujuceSlugy.includes(zaklad)) return zaklad
  let i = 2
  while (existujuceSlugy.includes(`${zaklad}-${i}`)) i += 1
  return `${zaklad}-${i}`
}
