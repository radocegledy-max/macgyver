/**
 * Rozpočtársky agent „Milan“ — deterministický výkaz výmer, oceňovanie veľkých stavieb z podkladov,
 * príkazový procesor v prirodzenej slovenčine a parser nových projektových podkladov (JSON / CSV / technický text).
 *
 * Zásada (Jozef & MacGyver): výpočty výmer, koeficienty, prirážky a súčty robí 100 % deterministický kód (decimal.js).
 * Každá vygenerovaná položka nesie čitateľný vzorec výmery z podkladov, triedu istoty výmery a jasný zdroj ceny
 * (`macgyver_cennik` / `subdodavatel` / `trhovy_odhad`).
 */
import { centy, cislo, D, d } from '@/lib/kalkulacia/desatinne'
import { CENNIK_VELKYCH_STAVIEB, type PolozkaReferencnehoCennika } from './cennik-stavieb'
import { vypocitajRozpocetProjektu } from './kalkulacia'
import {
  NAZVY_ROZSAHOV,
  NAZVY_STANDARDOV,
  type EtapaRozpoctuProjektu,
  type FunkciaMiestnosti,
  type IstotaVymery,
  type MiestnostProjektu,
  type NovyProjektVstup,
  type PodkladProjektu,
  type PodlazieProjektu,
  type PolozkaRozpoctuProjektu,
  type RozpocetProjektu,
  type RozsahNacenenia,
  type RozsiahlyProjekt,
  type StandardNacenenia,
  type StrukturaProjektu,
  type ZdrojCenyProjektu,
} from './typy'

export type PriestorovaAnalyzaProjektu = {
  celkovaPlochaM2: number
  projektovaPlochaM2: number
  modelovaPlochaM2: number
  podielOverenejPlochy: number
  nadzemnaPlochaM2: number
  pivnicaTechnickaM2: number
  komunikacieAFoyerM2: number
  hygienaWcM2: number
  hygienaWcPocet: number
  pracovneAKlinickeM2: number
  ambulanciePocet: number
  zakrokovneRtgPocet: number
  lekarenPocet: number
  celkovyObvodM: number
  plochaStienCistaM2: number
  plochaSdkPodhladovM2: number
  dvereInterierovePocet: number
  dverePoziarneVstupnePocet: number
  oknaPocet: number
  vytahyKompletyPocet: number
  wcKompletyPocet: number
  umyvadlaKompletyPocet: number
  atypZostavyPocet: number
  maObjektDomcek: boolean
  mobiliarKusyPocet: number
  tapetyMotivyPocet: number
  klenbyPocet: number
}

function zaokr2(n: number): number {
  return Math.round(n * 100) / 100
}

function zloz(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

/** Spočíta všetky priestorové a konštrukčné výmery zo štruktúry budovy pre automatické zostavenie rozpočtu. */
export function analyzujPriestoroveVymery(struktura: StrukturaProjektu): PriestorovaAnalyzaProjektu {
  const celkovaPlochaM2 = zaokr2(struktura.podlazia.reduce((s, p) => s + p.efektivnaPlochaM2, 0))
  const projektovaPlochaM2 = zaokr2(struktura.podlazia.reduce((s, p) => s + (p.projektovaPlochaM2 ?? 0), 0))
  const modelovaPlochaM2 = zaokr2(struktura.podlazia.reduce((s, p) => s + (p.modelovaPlochaM2 ?? 0), 0))
  const podielOverenejPlochy = celkovaPlochaM2 > 0 ? Math.min(1, projektovaPlochaM2 / celkovaPlochaM2) : 0

  let pivnicaTechnickaM2 = 0
  let komunikacieAFoyerM2 = 0
  let hygienaWcM2 = 0
  let hygienaWcPocet = 0
  let pracovneAKlinickeM2 = 0
  let ambulanciePocet = 0
  let zakrokovneRtgPocet = 0
  let lekarenPocet = 0
  let celkovyObvodM = 0
  let plochaStienHrubaM2 = 0

  const vyskaPodlazia = new Map(struktura.podlazia.map((p) => [p.id, p.podhladVyskaM ?? p.svetlaVyskaM ?? 2.85]))

  for (const m of struktura.miestnosti) {
    const pl = m.efektivnaPlochaM2 || 0
    const obv = m.obvodM ?? (pl > 0 ? 4.06 * Math.sqrt(pl) : 0)
    const sv = m.svetlaVyskaM ?? vyskaPodlazia.get(m.podlazieId) ?? 2.85
    celkovyObvodM += obv
    plochaStienHrubaM2 += obv * sv

    switch (m.funkcia) {
      case 'pivnica_technicka':
        pivnicaTechnickaM2 += pl
        break
      case 'recepcia_foyer':
      case 'cakaren':
      case 'chodba_schodisko':
        komunikacieAFoyerM2 += pl
        break
      case 'hygiena_wc':
        hygienaWcM2 += pl
        hygienaWcPocet += 1
        break
      case 'vytah_sachta':
        break
      case 'ambulancia':
        pracovneAKlinickeM2 += pl
        ambulanciePocet += 1
        break
      case 'zakrokovna_rtg':
        pracovneAKlinickeM2 += pl
        zakrokovneRtgPocet += 1
        break
      case 'lekaren':
        pracovneAKlinickeM2 += pl
        lekarenPocet += 1
        break
      default:
        pracovneAKlinickeM2 += pl
        break
    }
  }

  if (celkovyObvodM <= 0 && celkovaPlochaM2 > 0) {
    celkovyObvodM = celkovaPlochaM2 * 0.95
    plochaStienHrubaM2 = celkovyObvodM * 2.85
  }

  const nadzemnaPlochaM2 = zaokr2(Math.max(0, celkovaPlochaM2 - pivnicaTechnickaM2))
  const plochaStienCistaM2 = zaokr2(plochaStienHrubaM2 * 0.88)
  const plochaSdkPodhladovM2 = zaokr2(nadzemnaPlochaM2 * 0.92)

  const dvereSpolu = Math.max(
    struktura.konstrukcie.dverneKridlaPocet || struktura.konstrukcie.dverneOtvoryPocet,
    Math.round(struktura.miestnosti.length * 1.05),
  )
  const dverePoziarneVstupnePocet = Math.max(2, Math.round(dvereSpolu * 0.16))
  const dvereInterierovePocet = Math.max(0, dvereSpolu - dverePoziarneVstupnePocet)

  const oknaPocet =
    struktura.konstrukcie.oknaPocet > 0
      ? struktura.konstrukcie.oknaPocet
      : Math.max(4, Math.round(nadzemnaPlochaM2 / 34))

  // Výťahové šachty sú evidované po podlažiach (napr. 6 výrezov na 3 podlažiach = 2 výťahy)
  const pocetPodlaziNadzemnych = Math.max(1, struktura.podlazia.filter((p) => p.urovenM >= -0.5).length)
  const vytahyKompletyPocet =
    struktura.konstrukcie.vytahyPocet > 0
      ? Math.max(1, Math.round(struktura.konstrukcie.vytahyPocet / pocetPodlaziNadzemnych))
      : 0

  // Hygienické minimum podľa MZ SR č. 553/2007 Z. z.: každá ambulancia, zákrokovňa aj hygiena má umývadlo
  const wcKompletyPocet = Math.max(2, Math.round(hygienaWcPocet * 1.35))
  const umyvadlaKompletyPocet = Math.max(
    wcKompletyPocet,
    hygienaWcPocet + ambulanciePocet + zakrokovneRtgPocet + lekarenPocet,
  )

  const maObjektDomcek =
    struktura.zdrojovyRepozitar === 'radocegledy-max/heksovroh.cegledy.sk' ||
    struktura.hlavnyZdroj.toLowerCase().includes('heksov') ||
    struktura.hlavnyZdroj.toLowerCase().includes('bambino')

  const atypZostavyPocet =
    struktura.konstrukcie.interieroveZostavyPocet > 0
      ? Math.min(struktura.konstrukcie.interieroveZostavyPocet, Math.max(12, Math.round(nadzemnaPlochaM2 / 22)))
      : Math.max(4, ambulanciePocet + lekarenPocet * 2 + 2)

  const mobiliarKusyPocet =
    struktura.konstrukcie.interieroveKusyPocet > 0
      ? Math.round(struktura.konstrukcie.interieroveKusyPocet * 0.65)
      : Math.max(16, Math.round(nadzemnaPlochaM2 / 9))

  return {
    celkovaPlochaM2,
    projektovaPlochaM2,
    modelovaPlochaM2,
    podielOverenejPlochy,
    nadzemnaPlochaM2,
    pivnicaTechnickaM2: zaokr2(pivnicaTechnickaM2),
    komunikacieAFoyerM2: zaokr2(komunikacieAFoyerM2),
    hygienaWcM2: zaokr2(hygienaWcM2),
    hygienaWcPocet,
    pracovneAKlinickeM2: zaokr2(pracovneAKlinickeM2),
    ambulanciePocet,
    zakrokovneRtgPocet,
    lekarenPocet,
    celkovyObvodM: zaokr2(celkovyObvodM),
    plochaStienCistaM2,
    plochaSdkPodhladovM2,
    dvereInterierovePocet,
    dverePoziarneVstupnePocet,
    oknaPocet,
    vytahyKompletyPocet,
    wcKompletyPocet,
    umyvadlaKompletyPocet,
    atypZostavyPocet,
    maObjektDomcek,
    mobiliarKusyPocet,
    tapetyMotivyPocet: struktura.konstrukcie.tapetyMotivyPocet,
    klenbyPocet: struktura.konstrukcie.klenbyPocet,
  }
}

function vytvorPolozku(
  id: string,
  ref: PolozkaReferencnehoCennika,
  mnozstvoNum: number,
  vzorecVymery: string,
  istotaVymery: IstotaVymery,
  koeficientStandardu: number,
  zapocitana = true,
): PolozkaRozpoctuProjektu {
  const mn = cislo(d(String(Math.max(0, zaokr2(mnozstvoNum)))))
  const upravenyNakup = cislo(d(ref.nakupMj).mul(d(String(koeficientStandardu))).toDecimalPlaces(2, D.ROUND_HALF_UP))
  return {
    id,
    kod: ref.kod,
    predmet: ref.predmet,
    popis: ref.popis,
    podlazieId: null,
    mj: ref.mj,
    mnozstvo: mn,
    vzorecVymery,
    istotaVymery,
    nakupMj: upravenyNakup,
    prirazka: ref.prirazka,
    zdrojCeny: ref.zdrojCeny,
    zdrojPopis: ref.zdrojPopis,
    dodavatel: ref.dodavatel,
    katalogPolozkaId: null,
    modulKodMacGyver: ref.modulKodMacGyver,
    internaPoznamka: '',
    zapocitana: zapocitana && mnozstvoNum > 0,
  }
}

/**
 * Vygeneruje kompletný, položkovo zdokumentovaný rozpočet rozsiahleho projektu priamo z jeho podkladov.
 */
export function vygenerujRozpocetZPodkladov(
  struktura: StrukturaProjektu,
  moznosti: {
    standard?: StandardNacenenia
    rozsah?: RozsahNacenenia
    sadzbaDph?: string
    rezervaPodiel?: string
    verzia?: number
  } = {},
): RozpocetProjektu {
  const standard = moznosti.standard ?? 'klinika_komercny'
  const rozsah = moznosti.rozsah ?? 'kompletna_rekonstrukcia'
  const sadzbaDph = moznosti.sadzbaDph ?? '0.23'
  const rezervaPodiel = moznosti.rezervaPodiel ?? '0.08'
  const verzia = moznosti.verzia ?? 1

  const koefStandardu = standard === 'zakladny' ? 0.88 : standard === 'nadstandard' ? 1.22 : 1.0
  const a = analyzujPriestoroveVymery(struktura)
  const istotaPloch: IstotaVymery =
    a.podielOverenejPlochy >= 0.65 ? 'overena_projektom' : 'odvodena_z_3d_modelu'

  const lenFitout = rozsah === 'interier_fitout'
  const sInterierom = rozsah !== 'hruba_stavba_a_profesie'

  const C = CENNIK_VELKYCH_STAVIEB
  const dlazbaPlocha = zaokr2(a.komunikacieAFoyerM2 + a.hygienaWcM2 + a.pivnicaTechnickaM2 * 0.5)
  const vinylPlocha = zaokr2(Math.max(0, a.nadzemnaPlochaM2 - a.komunikacieAFoyerM2 - a.hygienaWcM2))
  const obkladHygienaPlocha = zaokr2(Math.max(a.hygienaWcPocet * 18, a.hygienaWcM2 * 3.4))
  const malbaCelkomM2 = zaokr2(a.plochaStienCistaM2 + a.plochaSdkPodhladovM2)
  const buranePrieckyM2 = zaokr2(a.celkovaPlochaM2 * 0.18)
  const kontajneryKs = Math.max(3, Math.ceil(a.celkovaPlochaM2 / 140))
  const noveMurovanePrieckyM2 = zaokr2(a.nadzemnaPlochaM2 * 0.28)
  const noveSdkPrieckyM2 = zaokr2(a.nadzemnaPlochaM2 * 0.24)
  const koordinaciaHod = Math.max(80, Math.round(a.celkovaPlochaM2 * 0.22))

  const etapy: EtapaRozpoctuProjektu[] = [
    {
      id: 'etapa-01-buranie-sanacia',
      cislo: '01',
      kod: 'buranie-a-sanacia',
      nazov: 'Búracie práce, príprava stavby a sanácia suterénu',
      modulKodMacGyver: 'stavba-praca',
      zapnuta: !lenFitout,
      prirazkaDefault: '0.2',
      polozky: [
        vytvorPolozku(
          'pol-01-1',
          C.BURANIE_PRIECKY!,
          buranePrieckyM2,
          `Dispozičné úpravy 18 % z podlahovej plochy (${a.celkovaPlochaM2} m²)`,
          'odhad_podla_typu',
          1,
        ),
        vytvorPolozku(
          'pol-01-2',
          C.ODSTRANENIE_OMIETOK!,
          zaokr2(a.plochaStienCistaM2 * 0.45),
          `Otlčenie degradovaných omietok na 45 % plochy stien (${a.plochaStienCistaM2} m²)`,
          'odhad_podla_typu',
          1,
        ),
        vytvorPolozku(
          'pol-01-3',
          C.DEMONTAZ_ZARUBNI!,
          a.dvereInterierovePocet + a.dverePoziarneVstupnePocet,
          `Demontáž pôvodných výplní podľa počtu otvorov modelu (${a.dvereInterierovePocet + a.dverePoziarneVstupnePocet} ks)`,
          'odvodena_z_3d_modelu',
          1,
        ),
        vytvorPolozku(
          'pol-01-4',
          C.ODVOZ_KONTAJNER!,
          kontajneryKs,
          `Odvoz a skládkovné sute: ${kontajneryKs} × 7 m³ kontajner na ${a.celkovaPlochaM2} m²`,
          'odhad_podla_typu',
          1,
        ),
        ...(a.pivnicaTechnickaM2 > 0 || a.klenbyPocet > 0
          ? [
              vytvorPolozku(
                'pol-01-5',
                C.SANACIA_PIVNIC_A_KLENIEB!,
                zaokr2(Math.max(a.pivnicaTechnickaM2 * 1.65, a.klenbyPocet * 45)),
                `Suterén ${a.pivnicaTechnickaM2} m² (${a.klenbyPocet} pivničné klenby) × 1,65 rozvinutá plocha muriva/klenieb`,
                'odvodena_z_3d_modelu',
                koefStandardu,
              ),
            ]
          : []),
      ],
    },
    {
      id: 'etapa-02-murivo-sdk-omietky',
      cislo: '02',
      kod: 'priecky-sdk-omietky',
      nazov: 'Priečky, SDK podhľady, sieťkovanie a omietky',
      modulKodMacGyver: 'stavba-praca',
      zapnuta: true,
      prirazkaDefault: '0.18',
      polozky: [
        vytvorPolozku(
          'pol-02-1',
          C.MUROVANIE_YTONG!,
          noveMurovanePrieckyM2,
          `Murované priečky Ytong z 3D siete stien (${struktura.konstrukcie.stenyPocet} stenových telies → ${noveMurovanePrieckyM2} m²)`,
          'odvodena_z_3d_modelu',
          1,
          !lenFitout,
        ),
        vytvorPolozku(
          'pol-02-2',
          C.MONTAZ_SDK_PRIECKY!,
          noveSdkPrieckyM2,
          `Akustické a inštalačné SDK priečky nadzemnej časti (${noveSdkPrieckyM2} m²)`,
          'odvodena_z_3d_modelu',
          1,
        ),
        vytvorPolozku(
          'pol-02-3',
          C.MONTAZ_SDK_PODHLADY!,
          a.plochaSdkPodhladovM2,
          `SDK podhľady nad 92 % nadzemnej plochy (${a.nadzemnaPlochaM2} m² → ${a.plochaSdkPodhladovM2} m²)`,
          istotaPloch,
          1,
        ),
        vytvorPolozku(
          'pol-02-4',
          C.SIETKA_A_STIERKA_STENY!,
          a.plochaStienCistaM2,
          `Čistá plocha stien z obvodov miestností (${a.celkovyObvodM} bm × sv. výška − 12 % otvory = ${a.plochaStienCistaM2} m²)`,
          istotaPloch,
          1,
        ),
        vytvorPolozku(
          'pol-02-5',
          C.MATERIAL_MURIVO_OMIETKY!,
          zaokr2(noveMurovanePrieckyM2 + a.plochaStienCistaM2 * 0.55),
          `Materiál Ytong, lepidlá, sieťka a sadrové omietky MVBB`,
          istotaPloch,
          koefStandardu,
        ),
        vytvorPolozku(
          'pol-02-6',
          C.MATERIAL_SDK_SYSTEM!,
          zaokr2(a.plochaSdkPodhladovM2 + noveSdkPrieckyM2 * 2),
          `SDK dosky, rošty CD/UD/CW/UW a minerálna izolácia (${a.plochaSdkPodhladovM2} m² stropov + 2× záklop priečok)`,
          istotaPloch,
          koefStandardu,
        ),
      ],
    },
    {
      id: 'etapa-03-podlahy-povrchy',
      cislo: '03',
      kod: 'podlahy-dlazby-malby',
      nazov: 'Podlahy, gresové dlažby, obklady hygieny a klinické maľby',
      modulKodMacGyver: 'podlaha',
      zapnuta: true,
      prirazkaDefault: '0.2',
      polozky: [
        vytvorPolozku(
          'pol-03-1',
          C.NIVELIZACIA_PODLAHY_PRACA!,
          a.celkovaPlochaM2,
          `Celoplošné vyrovnanie podláh celej stavby (${a.celkovaPlochaM2} m²)`,
          istotaPloch,
          1,
        ),
        vytvorPolozku(
          'pol-03-2',
          C.PODLAHA_ZATAZOVA_VINYL_LAMINAT!,
          zaokr2(vinylPlocha * 1.08),
          `Ambulancie a pracoviská ${vinylPlocha} m² + 8 % prerez = ${zaokr2(vinylPlocha * 1.08)} m²`,
          istotaPloch,
          koefStandardu,
        ),
        vytvorPolozku(
          'pol-03-3',
          C.POKLADKA_PODLAHY_KOMERCNA!,
          vinylPlocha,
          `Pokládka záťažovej podlahy v ordináciách a kanceláriách (${vinylPlocha} m²)`,
          istotaPloch,
          1,
        ),
        vytvorPolozku(
          'pol-03-4',
          C.DLAZBA_GRES_KOMERCNA!,
          zaokr2(dlazbaPlocha * 1.1),
          `Foyer, chodby, čakárne a hygiena ${dlazbaPlocha} m² + 10 % prerez`,
          istotaPloch,
          koefStandardu,
        ),
        vytvorPolozku(
          'pol-03-5',
          C.POKLADKA_DLAZBA_60X60!,
          dlazbaPlocha,
          `Kladenie a špárovanie dlažby 60×60 cm (${dlazbaPlocha} m²)`,
          istotaPloch,
          1,
        ),
        vytvorPolozku(
          'pol-03-6',
          C.OBKLAD_KERAMICKY_HYGIENA!,
          zaokr2(obkladHygienaPlocha * 1.1),
          `${a.hygienaWcPocet} hygienických miestností (${obkladHygienaPlocha} m² stien + 10 % prerez)`,
          istotaPloch,
          koefStandardu,
        ),
        vytvorPolozku(
          'pol-03-7',
          C.MONTAZ_OBKLAD_HYGIENA!,
          obkladHygienaPlocha,
          `Montáž a špárovanie obkladu hygienických uzlov (${obkladHygienaPlocha} m²)`,
          istotaPloch,
          1,
        ),
        vytvorPolozku(
          'pol-03-8',
          C.MALOVANIE_BIELA_DULUX!,
          malbaCelkomM2,
          `Steny ${a.plochaStienCistaM2} m² + podhľady ${a.plochaSdkPodhladovM2} m² = ${malbaCelkomM2} m²`,
          istotaPloch,
          1,
        ),
        vytvorPolozku(
          'pol-03-9',
          C.MATERIAL_NIVELIZACIA_FARBY!,
          a.celkovaPlochaM2,
          `Podlahová chémia, penetrácie a klinické farby Dulux na ${a.celkovaPlochaM2} m² podlažnej plochy`,
          istotaPloch,
          koefStandardu,
        ),
      ],
    },
    {
      id: 'etapa-04-okna-dvere',
      cislo: '04',
      kod: 'okna-a-dvere',
      nazov: 'Okná, interiérové HPL dvere a požiarne uzávery',
      modulKodMacGyver: 'dvere',
      zapnuta: true,
      prirazkaDefault: '0.2',
      polozky: [
        vytvorPolozku(
          'pol-04-1',
          C.OKNO_TROJSKLO_KOMPLET!,
          a.oknaPocet,
          `Okenné otvory z 3D modelu / fasád (${a.oknaPocet} ks)`,
          struktura.konstrukcie.oknaPocet > 0 ? 'overena_projektom' : 'odhad_podla_typu',
          koefStandardu,
          !lenFitout,
        ),
        vytvorPolozku(
          'pol-04-2',
          C.DVERE_INTERIEROVE_KOMERCNE!,
          a.dvereInterierovePocet,
          `Vnútorné dverné krídla podľa podkladov (${a.dvereInterierovePocet} ks)`,
          struktura.konstrukcie.dverneKridlaPocet > 0 ? 'overena_projektom' : 'odvodena_z_3d_modelu',
          koefStandardu,
        ),
        vytvorPolozku(
          'pol-04-3',
          C.DVERE_POZIARNE_VSTUPNE!,
          a.dverePoziarneVstupnePocet,
          `Požiarne EI30 / vstupné bezpečnostné dvere únikových ciest (${a.dverePoziarneVstupnePocet} ks)`,
          'odvodena_z_3d_modelu',
          koefStandardu,
        ),
        vytvorPolozku(
          'pol-04-4',
          C.OSADENIE_DVERI_PRACA!,
          a.dvereInterierovePocet + a.dverePoziarneVstupnePocet,
          `Montáž zárubní, krídel a kovania (${a.dvereInterierovePocet + a.dverePoziarneVstupnePocet} ks)`,
          struktura.konstrukcie.dverneKridlaPocet > 0 ? 'overena_projektom' : 'odvodena_z_3d_modelu',
          1,
        ),
      ],
    },
    {
      id: 'etapa-05-zdravotechnika-sanita',
      cislo: '05',
      kod: 'zti-a-sanita',
      nazov: 'Zdravotechnika (ZTI), zariaďovacie predmety a ambulantné umývadlá',
      modulKodMacGyver: 'zdravotechnika',
      zapnuta: true,
      prirazkaDefault: '0.15',
      polozky: [
        vytvorPolozku(
          'pol-05-1',
          C.ROZVODY_ZTI_STUPACKY!,
          a.celkovaPlochaM2,
          `Vnútorný vodovod, kanalizácia a stúpačky pre ${a.celkovaPlochaM2} m²`,
          istotaPloch,
          1,
          !lenFitout,
        ),
        vytvorPolozku(
          'pol-05-2',
          C.SANITA_WC_KOMPLET!,
          a.wcKompletyPocet,
          `${a.hygienaWcPocet} hygienických uzlov → ${a.wcKompletyPocet} ks závesných WC modulov s montážou`,
          'odvodena_z_3d_modelu',
          koefStandardu,
        ),
        vytvorPolozku(
          'pol-05-3',
          C.SANITA_UMYVADLO_AMBULANCIA!,
          a.umyvadlaKompletyPocet,
          `Hygiena (${a.hygienaWcPocet}) + ambulancie (${a.ambulanciePocet}) + zákrokovne (${a.zakrokovneRtgPocet}) + lekáreň (${a.lekarenPocet}) = ${a.umyvadlaKompletyPocet} kpl`,
          'odvodena_z_3d_modelu',
          koefStandardu,
        ),
      ],
    },
    {
      id: 'etapa-06-elektro-osvetlenie-slaboprud',
      cislo: '06',
      kod: 'elektro-osvetlenie-eps',
      nazov: 'Silnoprúd, LED osvetlenie, dátová sieť a EPS / HSP',
      modulKodMacGyver: 'elektroinstalacia',
      zapnuta: true,
      prirazkaDefault: '0.18',
      polozky: [
        vytvorPolozku(
          'pol-06-1',
          C.ELEKTRO_SILNOPRUD_KOMPLET!,
          a.celkovaPlochaM2,
          `Silnoprúdové rozvody, rozvádzače a vývody pre ${a.celkovaPlochaM2} m² (${struktura.miestnosti.length} priestorov)`,
          istotaPloch,
          koefStandardu,
          !lenFitout,
        ),
        vytvorPolozku(
          'pol-06-2',
          C.SVIETIDLA_ARCHITEKTONICKE_LED!,
          a.celkovaPlochaM2,
          `Hlavné pracovné a núdzové LED osvetlenie 500 lx (${a.celkovaPlochaM2} m²)`,
          istotaPloch,
          koefStandardu,
        ),
        vytvorPolozku(
          'pol-06-3',
          C.SLABOPRUD_EPS_HSP_DATOVA_SIET!,
          a.celkovaPlochaM2,
          `Štruktúrovaná kabeláž Cat6A, RACK, EPS, HSP a prístupový systém (${a.celkovaPlochaM2} m²)`,
          istotaPloch,
          koefStandardu,
          !lenFitout,
        ),
      ],
    },
    {
      id: 'etapa-07-vzt-klima-vykurovanie',
      cislo: '07',
      kod: 'vykurovanie-vzt-chladenie',
      nazov: 'Vykurovanie, chladenie (VRV/multisplit) a vzduchotechnika s rekuperáciou',
      modulKodMacGyver: 'klimatizacie',
      zapnuta: !lenFitout,
      prirazkaDefault: '0.15',
      polozky: [
        vytvorPolozku(
          'pol-07-1',
          C.VYKUROVANIE_REKONSTRUKCIA!,
          a.celkovaPlochaM2,
          `Ústredné vykurovanie a vykurovacie telesá pre ${a.celkovaPlochaM2} m²`,
          istotaPloch,
          koefStandardu,
        ),
        vytvorPolozku(
          'pol-07-2',
          C.KLIMATIZACIA_VRV_MULTISPLIT!,
          a.nadzemnaPlochaM2,
          `Klimatizácia nadzemných podlaží (${a.nadzemnaPlochaM2} m²)`,
          istotaPloch,
          koefStandardu,
        ),
        vytvorPolozku(
          'pol-07-3',
          C.VZDUCHOTECHNIKA_REKUPERACIA!,
          a.nadzemnaPlochaM2,
          `Hygienická výmena vzduchu s rekuperáciou pre ${a.nadzemnaPlochaM2} m²`,
          istotaPloch,
          koefStandardu,
        ),
      ],
    },
  ]

  if (a.zakrokovneRtgPocet > 0 || a.ambulanciePocet >= 8 || a.vytahyKompletyPocet > 0) {
    const polozkyMed: PolozkaRozpoctuProjektu[] = []
    const pocetSpecialnych = Math.max(a.zakrokovneRtgPocet, Math.round(a.ambulanciePocet * 0.25))
    if (pocetSpecialnych > 0) {
      polozkyMed.push(
        vytvorPolozku(
          'pol-08-1',
          C.ZDRAVOTNICKA_TECHNOLOGIA_RTG_PLYNY!,
          pocetSpecialnych,
          `${pocetSpecialnych} špecializovaných zákrokovní / stomatologických / RTG pracovísk`,
          'odhad_podla_typu',
          koefStandardu,
          !lenFitout,
        ),
      )
    }
    if (a.vytahyKompletyPocet > 0) {
      polozkyMed.push(
        vytvorPolozku(
          'pol-08-2',
          C.VYTAH_OSOBNY_LOZKOVY!,
          a.vytahyKompletyPocet,
          `${struktura.konstrukcie.vytahyPocet} výťahových šácht na ${struktura.podlazia.length} podlažiach → ${a.vytahyKompletyPocet} kompletné výťahy`,
          'overena_projektom',
          1,
          !lenFitout,
        ),
      )
    }
    etapy.push({
      id: 'etapa-08-zdravotnicka-technologia-vytahy',
      cislo: '08',
      kod: 'zdravotnicka-technologia-a-vytahy',
      nazov: 'Zdravotnícka technológia (RTG/zákrokovne) a výťahy',
      modulKodMacGyver: null,
      zapnuta: !lenFitout,
      prirazkaDefault: '0.12',
      polozky: polozkyMed,
    })
  }

  const polozkyInterier: PolozkaRozpoctuProjektu[] = [
    vytvorPolozku(
      'pol-09-1',
      C.ATYP_RECEPCIA_A_KLINICKY_NABYTOK!,
      a.atypZostavyPocet,
      `${a.atypZostavyPocet} stolárskych zostáv na mieru (recepcie, ambulantné linky, šatníky — MIMESIS NÁBYTOK)`,
      struktura.konstrukcie.interieroveZostavyPocet > 0 ? 'overena_projektom' : 'odhad_podla_typu',
      koefStandardu,
    ),
    ...(a.maObjektDomcek
      ? [
          vytvorPolozku(
            'pol-09-2',
            C.ATYP_OBJEKT_DOMCEK!,
            1,
            'Výrobná dokumentácia 08-DOMČEK (3,9 × 2,855 × 3,0195 m, 94 samostatných kolíznych dielov)',
            'overena_projektom',
            1,
          ),
        ]
      : []),
    vytvorPolozku(
      'pol-09-3',
      C.MOBILIAR_KANCELARIA_CAKAREN!,
      a.mobiliarKusyPocet,
      `Typové sedenie, stoly, čakárne, zrkadlá a vybavenie (${a.mobiliarKusyPocet} kusov)`,
      struktura.konstrukcie.interieroveKusyPocet > 0 ? 'odvodena_z_3d_modelu' : 'odhad_podla_typu',
      koefStandardu,
    ),
    ...(a.tapetyMotivyPocet > 0
      ? [
          vytvorPolozku(
            'pol-09-4',
            C.TAPETY_AUTORSKA_TLAC!,
            a.tapetyMotivyPocet,
            `${a.tapetyMotivyPocet} originálnych tlačových PDF a grafických motívov na steny`,
            'overena_projektom',
            1,
          ),
        ]
      : []),
  ]

  etapy.push({
    id: 'etapa-09-interier-mimesis',
    cislo: '09',
    kod: 'interier-a-mobiliar',
    nazov: 'Atypický interiér na mieru (Mimesis), mobiliár a grafiky',
    modulKodMacGyver: 'vstavany-nabytok',
    zapnuta: sInterierom,
    prirazkaDefault: '0.2',
    polozky: polozkyInterier,
  })

  etapy.push({
    id: 'etapa-10-inziniering-rezia',
    cislo: '10',
    kod: 'inziniering-a-stavenisko',
    nazov: 'Projektové riadenie, stavebný dozor, BOZP a protipožiarne prestupy',
    modulKodMacGyver: 'rezijne-naklady',
    zapnuta: true,
    prirazkaDefault: '0.2',
    polozky: [
      vytvorPolozku(
        'pol-10-1',
        C.KOORDINACIA_A_STAVEBNY_DOZOR!,
        koordinaciaHod,
        `Koordinácia profesií, kontrolné dni a preberacie revízie (${koordinaciaHod} hod pri ${a.celkovaPlochaM2} m²)`,
        'odhad_podla_typu',
        1,
      ),
      vytvorPolozku(
        'pol-10-2',
        C.ZARIADENIE_STAVENISKA_BOZP_POZIARNE!,
        a.celkovaPlochaM2,
        `Zariadenie staveniska, protipožiarne upchávky EI60/EI90 a finálne čistenie (${a.celkovaPlochaM2} m²)`,
        istotaPloch,
        1,
      ),
    ],
  })

  return {
    verzia,
    standard,
    rozsah,
    sadzbaDph,
    rezervaPodiel,
    poslednaSynchronizaciaCennika: null,
    poznamkyPreKlienta: [
      `Rozpočet vychádza z podkladov: ${struktura.hlavnyZdroj} (celková započítaná podlahová plocha ${a.celkovaPlochaM2.toLocaleString('sk-SK')} m², ${struktura.podlazia.length} podlažia, ${struktura.miestnosti.length} priestorov).`,
      'Položky označené ako orientačné trhové sadzby (najmä VZT, slaboprúd EPS/HSP, špeciálne medicínske technológie a výťahy) sa spresnia po dopracovaní realizačnej projektovej dokumentácie profesií.',
      'Cena nezahŕňa prenosnú zdravotnícku prístrojovú techniku (zubné kreslá, lasery, RTG žiariče, sterilizátory), pokiaľ nie je výslovne uvedená.',
    ],
    terminRealizacie:
      a.celkovaPlochaM2 > 2000
        ? 'Etapovo 9 – 14 mesiacov od odovzdania staveniska a odsúhlasenia realizačných projektov profesií'
        : '5 – 8 mesiacov od právoplatného povolenia a odovzdania staveniska',
    platobnePodmienky:
      'Záloha 30 % pri podpise zmluvy o dielo, priebežná mesačná fakturácia podľa súpisu vykonaných prác (60 %), zádržné/doplatok 10 % po odovzdaní diela a revíznych správ.',
    etapy,
  }
}

export type VysledokPrikazuMilana = {
  rozpocet: RozpocetProjektu
  odpoved: string
  zmenenyRozpocet: boolean
  zmenaPredajaBezDph: string | null
}

/**
 * Deterministický príkazový engine rozpočtárskeho agenta Milana (beží okamžite, bez AI nákladov).
 * Ak vráti `null`, príkaz je voľná konverzačná požiadavka vhodná pre voliteľné rozšírenie cez Claude API.
 */
export function vykonajPrikazMilanaBezAi(
  projekt: Pick<RozsiahlyProjekt, 'nazov' | 'struktura' | 'rozpocet'>,
  surovyPrikaz: string,
): VysledokPrikazuMilana | null {
  const text = surovyPrikaz.trim()
  const t = zloz(text)
  if (!t) return null

  const plocha = analyzujPriestoroveVymery(projekt.struktura).celkovaPlochaM2
  const predPredaj = d(vypocitajRozpocetProjektu(projekt.rozpocet, plocha).celkomPredajBezDph)

  const doratajZmenu = (novy: RozpocetProjektu, odpoved: string): VysledokPrikazuMilana => {
    const poPredaj = d(vypocitajRozpocetProjektu(novy, plocha).celkomPredajBezDph)
    const rozdiel = poPredaj.minus(predPredaj)
    return {
      rozpocet: { ...novy, verzia: projekt.rozpocet.verzia + 1 },
      odpoved,
      zmenenyRozpocet: true,
      zmenaPredajaBezDph: rozdiel.isZero() ? '0.00' : centy(rozdiel),
    }
  }

  // 1. Audit podkladov a rizík
  if (
    t.includes('audit') ||
    t.includes('rizik') ||
    t.includes('co chyba') ||
    t.includes('neoveren') ||
    t.includes('skontroluj podklad')
  ) {
    const vys = vypocitajRozpocetProjektu(projekt.rozpocet, plocha)
    const a = analyzujPriestoroveVymery(projekt.struktura)
    const rizikaText = projekt.struktura.rizika
      .map((r, i) => `${i + 1}. [${r.zavaznost.toUpperCase()}] ${r.oblast}: ${r.dopadNaRozpocet}`)
      .join('\n')
    return {
      rozpocet: projekt.rozpocet,
      zmenenyRozpocet: false,
      zmenaPredajaBezDph: null,
      odpoved:
        `Technický a rozpočtový audit projektu ${projekt.nazov} (${a.celkovaPlochaM2.toLocaleString('sk-SK')} m²):\n` +
        `• Pokrytie cien cenníkom MacGyver: ${vys.podlaZdrojaCeny.macgyver_cennik.podielPredajaPct} % | Subdodávatelia: ${vys.podlaZdrojaCeny.subdodavatel.podielPredajaPct} % | Trhové odhady na dopresnenie: ${vys.podlaZdrojaCeny.trhovy_odhad.podielPredajaPct} %\n` +
        `• Overená projektová plocha z výkresov: ${a.projektovaPlochaM2.toLocaleString('sk-SK')} m² (${Math.round(a.podielOverenejPlochy * 100)} % z celku)\n` +
        `• Zistené riziká podkladov (${projekt.struktura.rizika.length}):\n${rizikaText}`,
    }
  }

  // 2. Zmena štandardu / rozsahu a kompletné prepočítanie z podkladov
  const chceNadstandard = t.includes('nadstandard') || t.includes('premiov')
  const chceZakladny = t.includes('zakladny standard') || t.includes('ekonomick') || t.includes('lacnejs')
  const chceKlinicky = t.includes('klinicky standard') || t.includes('komercny standard')
  const chceFitout = t.includes('fit-out') || t.includes('fitout') || t.includes('len interier')
  const chceBezInterieru = t.includes('bez interieru') || t.includes('hruba stavba')
  const chceKomplet = t.includes('kompletna rekonstrukcia') || t.includes('prepocitaj z podkladov') || t.includes('obnov rozpocet')

  if (chceNadstandard || chceZakladny || chceKlinicky || chceFitout || chceBezInterieru || chceKomplet) {
    const novyStandard: StandardNacenenia = chceNadstandard
      ? 'nadstandard'
      : chceZakladny
        ? 'zakladny'
        : chceKlinicky
          ? 'klinika_komercny'
          : projekt.rozpocet.standard
    const novyRozsah: RozsahNacenenia = chceFitout
      ? 'interier_fitout'
      : chceBezInterieru
        ? 'hruba_stavba_a_profesie'
        : chceKomplet
          ? 'kompletna_rekonstrukcia'
          : projekt.rozpocet.rozsah

    const novy = vygenerujRozpocetZPodkladov(projekt.struktura, {
      standard: novyStandard,
      rozsah: novyRozsah,
      sadzbaDph: projekt.rozpocet.sadzbaDph,
      rezervaPodiel: projekt.rozpocet.rezervaPodiel,
      verzia: projekt.rozpocet.verzia,
    })
    return doratajZmenu(
      novy,
      `Rozpočet som nanovo prepočítal z podkladov stavby: štandard „${NAZVY_STANDARDOV[novyStandard]}“, rozsah „${NAZVY_ROZSAHOV[novyRozsah]}“.`,
    )
  }

  // 3. Stavebná rezerva (napr. „rezerva 10 %“, „zruš rezervu“)
  if (t.includes('rezerv')) {
    if (t.includes('zrus') || t.includes('vypni') || t.includes('bez rezerv') || /\b0\s*%/.test(t)) {
      return doratajZmenu(
        { ...projekt.rozpocet, rezervaPodiel: '0' },
        'Stavebnú rezervu na nepredvídané práce som nastavil na 0 %.',
      )
    }
    const zhodaPct = t.match(/(\d+(?:[.,]\d+)?)\s*%/)
    if (zhodaPct?.[1]) {
      const pct = Number(zhodaPct[1].replace(',', '.'))
      if (pct >= 0 && pct <= 50) {
        const podielStr = cislo(d(String(pct)).div(d('100')))
        return doratajZmenu(
          { ...projekt.rozpocet, rezervaPodiel: podielStr },
          `Stavebnú rezervu na nepredvídané práce som upravil na ${pct} %.`,
        )
      }
    }
  }

  // 4. Prirážka (celková alebo na konkrétnu etapu/profesiu)
  if (t.includes('prirazk')) {
    const zhodaPct = t.match(/(\d+(?:[.,]\d+)?)\s*%/)
    if (zhodaPct?.[1]) {
      const pct = Number(zhodaPct[1].replace(',', '.'))
      if (pct >= 0 && pct <= 200) {
        const podielStr = cislo(d(String(pct)).div(d('100')))
        const cielovaEtapa = projekt.rozpocet.etapy.find((e) => {
          const nazovZ = zloz(e.nazov)
          return nazovZ.split(/\s+/).some((slovo) => slovo.length >= 4 && t.includes(slovo.slice(0, 5)))
        })

        if (cielovaEtapa && !t.includes('vsetk') && !t.includes('celk')) {
          const noveEtapy = projekt.rozpocet.etapy.map((e) =>
            e.id === cielovaEtapa.id
              ? {
                  ...e,
                  prirazkaDefault: podielStr,
                  polozky: e.polozky.map((p) => ({ ...p, prirazka: podielStr })),
                }
              : e,
          )
          return doratajZmenu(
            { ...projekt.rozpocet, etapy: noveEtapy },
            `Prirážku v etape „${cielovaEtapa.cislo} ${cielovaEtapa.nazov}“ som nastavil na ${pct} %.`,
          )
        }

        const noveEtapy = projekt.rozpocet.etapy.map((e) => ({
          ...e,
          prirazkaDefault: podielStr,
          polozky: e.polozky.map((p) => ({ ...p, prirazka: podielStr })),
        }))
        return doratajZmenu(
          { ...projekt.rozpocet, etapy: noveEtapy },
          `Prirážku naprieč všetkými etapami rozpočtu som nastavil na ${pct} %.`,
        )
      }
    }
  }

  // 5. Zapnutie / vypnutie etapy („vypni výťahy“, „zapni vzduchotechniku“, „vypni interiér“)
  if (t.startsWith('vypni ') || t.startsWith('zapni ') || t.startsWith('odober ') || t.startsWith('zahrn ')) {
    const zapnut = t.startsWith('zapni ') || t.startsWith('zahrn ')
    const h = t.replace(/^(vypni|zapni|odober|zahrn)\s+/, '').trim()
    const najdena = projekt.rozpocet.etapy.find((e) => {
      const en = zloz(`${e.cislo} ${e.kod} ${e.nazov}`)
      return h.split(/\s+/).filter((s) => s.length >= 3).some((s) => en.includes(s.slice(0, 4)))
    })
    if (najdena) {
      const noveEtapy = projekt.rozpocet.etapy.map((e) => (e.id === najdena.id ? { ...e, zapnuta: zapnut } : e))
      return doratajZmenu(
        { ...projekt.rozpocet, etapy: noveEtapy },
        `Etapu „${najdena.cislo} ${najdena.nazov}“ som ${zapnut ? 'zapol do rozpočtu' : 'vypol z rozpočtu'}.`,
      )
    }
  }

  // 6. Rýchle pridanie položky príkazom („pridaj položku: Statický posudok | 1 kpl | 2400 €“ alebo „pridaj lešenie 450 m2 po 14 €“)
  if (t.startsWith('pridaj ')) {
    const zaPridaj = text.replace(/^pridaj\s+(?:polo[zž]ku\s*:?\s*)?/i, '').trim()
    const rurkove = zaPridaj.split('|').map((s) => s.trim())
    let predmet = ''
    let mnozstvo = '1'
    let mj = 'kpl'
    let nakupMj = '0'
    let zdrojCeny: ZdrojCenyProjektu = 'subdodavatel'

    if (rurkove.length >= 3) {
      predmet = rurkove[0] ?? ''
      const mnMatch = (rurkove[1] ?? '').match(/^(\d+(?:[.,]\d+)?)\s*(.*)$/)
      if (mnMatch) {
        mnozstvo = mnMatch[1]!.replace(',', '.')
        mj = mnMatch[2]?.trim() || 'kpl'
      }
      const cenaMatch = (rurkove[2] ?? '').match(/(\d+(?:[.,]\d+)?)/)
      if (cenaMatch?.[1]) nakupMj = cenaMatch[1].replace(',', '.')
    } else {
      const volny = zaPridaj.match(/^(.+?)\s+(\d+(?:[.,]\d+)?)\s*([a-zA-Z0-9²³]+)\s+(?:po|za|@)\s*(\d+(?:[.,]\d+)?)/i)
      if (volny) {
        predmet = volny[1]!.trim()
        mnozstvo = volny[2]!.replace(',', '.')
        mj = volny[3]!.trim()
        nakupMj = volny[4]!.replace(',', '.')
        zdrojCeny = 'trhovy_odhad'
      }
    }

    if (predmet && Number(nakupMj) > 0) {
      const poslednaEtapa = projekt.rozpocet.etapy.at(-1)
      if (poslednaEtapa) {
        const novaPolozka: PolozkaRozpoctuProjektu = {
          id: `pol-vlastna-${Date.now()}`,
          kod: 'VL-01',
          predmet,
          popis: 'Doplnené príkazom rozpočtárskeho agenta Milana',
          podlazieId: null,
          mj,
          mnozstvo: cislo(d(mnozstvo)),
          vzorecVymery: 'Ručne zadaný rozsah rozpočtárom',
          istotaVymery: 'odhad_podla_typu',
          nakupMj: cislo(d(nakupMj).toDecimalPlaces(2, D.ROUND_HALF_UP)),
          prirazka: poslednaEtapa.prirazkaDefault,
          zdrojCeny,
          zdrojPopis: zdrojCeny === 'subdodavatel' ? 'Zadaná cena subdodávateľa' : 'Ručný odhad rozpočtára',
          dodavatel: '',
          katalogPolozkaId: null,
          modulKodMacGyver: poslednaEtapa.modulKodMacGyver,
          internaPoznamka: '',
          zapocitana: true,
        }
        const noveEtapy = projekt.rozpocet.etapy.map((e, idx) =>
          idx === projekt.rozpocet.etapy.length - 1 ? { ...e, zapnuta: true, polozky: [...e.polozky, novaPolozka] } : e,
        )
        return doratajZmenu(
          { ...projekt.rozpocet, etapy: noveEtapy },
          `Pridal som položku „${predmet}“ (${mnozstvo} ${mj} × ${nakupMj} € bez DPH) do etapy „${poslednaEtapa.nazov}“.`,
        )
      }
    }
  }

  return null
}

// ---------------------------------------------------------------------------------------------------------------------
// Parser surových podkladov pre založenie ľubovoľného nového komplexného projektu v archíve
// ---------------------------------------------------------------------------------------------------------------------

function urciFunkciuMiestnostiTs(nazov: string, podlazieId: string): FunkciaMiestnosti {
  const t = zloz(nazov)
  if (podlazieId.includes('PP') || t.includes('pivnic') || t.includes('kotol') || t.includes('strojov') || t.includes('technick')) {
    return 'pivnica_technicka'
  }
  if (t.includes('vytah') || t.includes('sachta')) return 'vytah_sachta'
  if (t.includes('wc') || t.includes('kupeln') || t.includes('sprch') || t.includes('hygien') || t.includes('upratov')) {
    return 'hygiena_wc'
  }
  if (t.includes('lekaren') || t.includes('oficin')) return 'lekaren'
  if (t.includes('rtg') || t.includes('zakrok') || t.includes('operac') || t.includes('steriliz') || t.includes('sono')) {
    return 'zakrokovna_rtg'
  }
  if (t.includes('ambulanc') || t.includes('ordinac') || t.includes('stomatolog') || t.includes('vysetrov') || t.includes('laser')) {
    return 'ambulancia'
  }
  if (t.includes('foyer') || t.includes('recepc') || t.includes('vestibul') || t.includes('atrium')) return 'recepcia_foyer'
  if (t.includes('cakaren')) return 'cakaren'
  if (t.includes('chodba') || t.includes('schod') || t.includes('hala') || t.includes('zavetrie')) return 'chodba_schodisko'
  if (t.includes('satn') || t.includes('kuchyn') || t.includes('denna') || t.includes('sklad')) return 'zazemie_kuchynka'
  if (t.includes('kancelar') || t.includes('riaditel') || t.includes('zasadac') || t.includes('archiv')) return 'kancelaria'
  return 'ostatne'
}

/**
 * Analyzuje vložený podklad nového projektu (JSON katalóg miestností, CSV tabuľka výmer, textový rozpis miestností
 * alebo základné parametre stavby) a vytvorí kompletnú `StrukturaProjektu` + evidenciu `PodkladProjektu[]`.
 */
export function vytvorStrukturuZPodkladov(vstup: NovyProjektVstup): {
  struktura: StrukturaProjektu
  podklady: PodkladProjektu[]
} {
  const surovy = (vstup.surovyPodkladText ?? '').trim()
  const miestnosti: MiestnostProjektu[] = []
  const podlaziaMapa = new Map<string, MiestnostProjektu[]>()
  const dnes = new Date().toISOString().slice(0, 10)

  // Pokus 1: JSON podklad (napr. room-catalog.json, floor-*.json, alebo pole miestností)
  if (surovy.startsWith('{') || surovy.startsWith('[')) {
    try {
      const parsed = JSON.parse(surovy) as unknown
      const zoznam = Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === 'object' && Array.isArray((parsed as { rooms?: unknown[] }).rooms)
          ? (parsed as { rooms: unknown[] }).rooms
          : parsed && typeof parsed === 'object' && Array.isArray((parsed as { miestnosti?: unknown[] }).miestnosti)
            ? (parsed as { miestnosti: unknown[] }).miestnosti
            : []

      zoznam.forEach((pol, i) => {
        if (!pol || typeof pol !== 'object') return
        const r = pol as Record<string, unknown>
        const cisloM = String(r.number ?? r.id ?? r.cislo ?? `${i + 1}`)
        const nazovM = String(r.name ?? r.nazov ?? `Miestnosť ${cisloM}`)
        const podlId = String(r.floorId ?? r.floor_id ?? (r.floor ? `${String(r.floor)}_NP` : null) ?? r.podlazie ?? '1_NP')
        const projPl = Number(r.projectAreaM2 ?? r.declared_area_m2 ?? r.plocha ?? r.area ?? NaN)
        const modPl = Number(r.modelAreaM2 ?? NaN)
        const effPl = !Number.isNaN(projPl) && projPl > 0 ? projPl : !Number.isNaN(modPl) && modPl > 0 ? modPl : 18
        const obv = Number(r.perimeterM ?? r.obvod ?? NaN)

        const m: MiestnostProjektu = {
          id: `${podlId}-${i + 1}`,
          podlazieId: podlId,
          cislo: cisloM,
          nazov: nazovM,
          funkcia: urciFunkciuMiestnostiTs(nazovM, podlId),
          projektovaPlochaM2: !Number.isNaN(projPl) && projPl > 0 ? zaokr2(projPl) : null,
          modelovaPlochaM2: !Number.isNaN(modPl) && modPl > 0 ? zaokr2(modPl) : null,
          efektivnaPlochaM2: zaokr2(effPl),
          obvodM: !Number.isNaN(obv) && obv > 0 ? zaokr2(obv) : zaokr2(4.06 * Math.sqrt(effPl)),
          svetlaVyskaM: 2.85,
          geometriaOverena: !Number.isNaN(projPl) && projPl > 0,
          poznamkaPresnosti: null,
          prehliadkaId: null,
        }
        miestnosti.push(m)
        podlaziaMapa.set(podlId, [...(podlaziaMapa.get(podlId) ?? []), m])
      })
    } catch {
      // Nie je platný JSON — pokračujeme na riadkový CSV / textový rozbor
    }
  }

  // Pokus 2: Riadkový CSV / TSV alebo textový zoznam miestností s výmerami („1.01 Recepcia 42,5 m2“)
  if (miestnosti.length === 0 && surovy.length > 0) {
    const riadky = surovy.split(/\r?\n/).map((r) => r.trim()).filter(Boolean)
    riadky.forEach((riadok, idx) => {
      const zhodaPlochy = riadok.match(/(\d+(?:[.,]\d+)?)\s*(?:m2|m²)?\s*$/i) || riadok.match(/[;,\t]\s*(\d+(?:[.,]\d+)?)\b/)
      if (!zhodaPlochy?.[1]) return
      const plocha = Number(zhodaPlochy[1].replace(',', '.'))
      if (Number.isNaN(plocha) || plocha <= 0.5 || plocha > 20_000) return

      const bezPlochy = riadok.replace(zhodaPlochy[0], '').replace(/[;,\t]+/g, ' ').trim()
      const zhodaCisla = bezPlochy.match(/^([0-9]+\.[0-9A-Za-z]+)\s+(.*)$/)
      const cisloM = zhodaCisla?.[1] ?? `M-${idx + 1}`
      const nazovM = (zhodaCisla?.[2] ?? bezPlochy) || `Miestnosť ${idx + 1}`
      const podlPrefix = cisloM.match(/^(\d+)\./)?.[1]
      const podlId = podlPrefix ? `${podlPrefix}_NP` : '1_NP'

      const m: MiestnostProjektu = {
        id: `${podlId}-${idx + 1}`,
        podlazieId: podlId,
        cislo: cisloM,
        nazov: nazovM,
        funkcia: urciFunkciuMiestnostiTs(nazovM, podlId),
        projektovaPlochaM2: zaokr2(plocha),
        modelovaPlochaM2: null,
        efektivnaPlochaM2: zaokr2(plocha),
        obvodM: zaokr2(4.06 * Math.sqrt(plocha)),
        svetlaVyskaM: 2.85,
        geometriaOverena: true,
        poznamkaPresnosti: 'Načítané z textového / tabuľkového výkazu miestností.',
        prehliadkaId: null,
      }
      miestnosti.push(m)
      podlaziaMapa.set(podlId, [...(podlaziaMapa.get(podlId) ?? []), m])
    })
  }

  // Pokus 3: Parametrické vygenerovanie podlaží a typových zón z celkovej plochy a počtu podlaží
  if (miestnosti.length === 0) {
    const pocetPodlazi = Math.max(1, vstup.pocetPodlazi ?? 2)
    const celkova = Math.max(80, vstup.celkovaPlochaM2 ?? 650)
    const naPodlazie = celkova / pocetPodlazi

    for (let p = 1; p <= pocetPodlazi; p++) {
      const podlId = `${p}_NP`
      const zony: { nazov: string; podiel: number; funkcia: FunkciaMiestnosti }[] =
        vstup.typStavby === 'poliklinika_zdravotnictvo' || vstup.typStavby === 'klinika_administrativa'
          ? [
              { nazov: p === 1 ? 'Recepcia, foyer a čakáreň' : `Čakáreň a komunikácia ${p}. NP`, podiel: 0.24, funkcia: p === 1 ? 'recepcia_foyer' : 'cakaren' },
              { nazov: `Hlavný trakt ambulancií / pracovísk ${p}. NP`, podiel: 0.46, funkcia: 'ambulancia' },
              { nazov: `Špecializovaná zákrokovňa / diagnostika ${p}. NP`, podiel: 0.12, funkcia: 'zakrokovna_rtg' },
              { nazov: `Zázemie personálu a denná miestnosť ${p}. NP`, podiel: 0.1, funkcia: 'zazemie_kuchynka' },
              { nazov: `Hygienické uzly pacientov a personálu ${p}. NP`, podiel: 0.08, funkcia: 'hygiena_wc' },
            ]
          : [
              { nazov: `Vstupné a komunikačné priestory ${p}. NP`, podiel: 0.22, funkcia: 'chodba_schodisko' },
              { nazov: `Hlavné úžitkové priestory ${p}. NP`, podiel: 0.6, funkcia: 'kancelaria' },
              { nazov: `Zázemie a sklady ${p}. NP`, podiel: 0.1, funkcia: 'zazemie_kuchynka' },
              { nazov: `Hygiena a WC ${p}. NP`, podiel: 0.08, funkcia: 'hygiena_wc' },
            ]

      const zoznamM: MiestnostProjektu[] = zony.map((z, idx) => {
        const pl = zaokr2(naPodlazie * z.podiel)
        return {
          id: `${podlId}-${idx + 1}`,
          podlazieId: podlId,
          cislo: `${p}.0${idx + 1}`,
          nazov: z.nazov,
          funkcia: z.funkcia,
          projektovaPlochaM2: null,
          modelovaPlochaM2: pl,
          efektivnaPlochaM2: pl,
          obvodM: zaokr2(4.2 * Math.sqrt(pl)),
          svetlaVyskaM: 2.9,
          geometriaOverena: false,
          poznamkaPresnosti: 'Predbežné rozdelenie podlažia zo zadanej celkovej výmery — spresní sa po nahratí DXF/PDF legendy.',
          prehliadkaId: null,
        }
      })
      miestnosti.push(...zoznamM)
      podlaziaMapa.set(podlId, zoznamM)
    }
  }

  const podlazia: PodlazieProjektu[] = [...podlaziaMapa.entries()].map(([podlId, mList], idx) => {
    const proj = mList.reduce((s, m) => s + (m.projektovaPlochaM2 ?? 0), 0)
    const mod = mList.reduce((s, m) => s + (m.modelovaPlochaM2 ?? 0), 0)
    const eff = mList.reduce((s, m) => s + m.efektivnaPlochaM2, 0)
    const obv = mList.reduce((s, m) => s + (m.obvodM ?? 0), 0)
    return {
      id: podlId,
      kod: podlId.replace('_', '. '),
      nazov: podlId.includes('PP') ? `Podzemné podlažie (${podlId})` : `${idx + 1}. podlažie (${podlId.replace('_', '. ')})`,
      urovenM: zaokr2(idx * 3.3),
      svetlaVyskaM: 2.95,
      podhladVyskaM: 2.7,
      pocetMiestnosti: mList.length,
      projektovaPlochaM2: proj > 0 ? zaokr2(proj) : null,
      modelovaPlochaM2: mod > 0 ? zaokr2(mod) : null,
      efektivnaPlochaM2: zaokr2(eff),
      obvodM: zaokr2(obv),
      stavPodorysu: proj > 0 ? 'Výmery načítané z dodaného výkazu miestností.' : 'Orientačné členenie podlažia pred dodaním DXF/PDF.',
      prehliadkaUrl: vstup.prehliadkaUrl || null,
    }
  })

  const celkovaPlocha = podlazia.reduce((s, p) => s + p.efektivnaPlochaM2, 0)
  const podklady: PodkladProjektu[] = surovy
    ? [
        {
          id: `podklad-${Date.now()}`,
          druh: surovy.startsWith('{') || surovy.startsWith('[') ? 'model_3d' : 'technicka_sprava',
          nazov: vstup.surovyPodkladNazov?.trim() || 'Vstupný výkaz miestností a technický podklad',
          suborAleboCesta: vstup.surovyPodkladNazov?.trim() || 'vlozeny-podklad.txt',
          url: vstup.prehliadkaUrl || null,
          velkostBajtov: Buffer.byteLength(surovy, 'utf8'),
          sha256: null,
          rola: 'Zdrojový výkaz priestorov pri založení projektu',
          overene: true,
          pridaneKedy: dnes,
        },
      ]
    : []

  return {
    struktura: {
      zdrojovyRepozitar: vstup.repozitar || null,
      hlavnyZdroj: vstup.surovyPodkladNazov?.trim() || (surovy ? 'Importovaný výkaz miestností' : 'Úvodné zadanie rozpočtára'),
      hlavnyZdrojSha256: null,
      modelSha256: null,
      podlazia,
      miestnosti,
      konstrukcie: {
        celkomObjektovModelu: miestnosti.length * 4,
        stenyPocet: Math.round(miestnosti.length * 2.4),
        stlpyPocet: Math.round(celkovaPlocha / 48),
        stropneDoskyPocet: podlazia.length,
        podhladyAKlenbyPocet: podlazia.length,
        sdkZonyPocet: podlazia.length,
        klenbyPocet: 0,
        dverneOtvoryPocet: Math.round(miestnosti.length * 1.05),
        dverneKridlaPocet: Math.round(miestnosti.length * 1.1),
        oknaPocet: Math.max(4, Math.round(celkovaPlocha / 34)),
        schodiskoveRamenaPocet: Math.max(1, (podlazia.length - 1) * 2),
        vytahyPocet: podlazia.length >= 3 && celkovaPlocha >= 1200 ? podlazia.length : 0,
        interieroveZostavyPocet: Math.max(6, Math.round(celkovaPlocha / 28)),
        interieroveKusyPocet: Math.max(18, Math.round(celkovaPlocha / 9)),
        tapetyMotivyPocet: 0,
        zastavkyPrehliadkyPocet: miestnosti.length,
      },
      rizika: [
        {
          id: 'novy-riz-1',
          zavaznost: surovy ? 'stredna' : 'vysoka',
          oblast: 'Doplnenie profesijných výkazov (TZB, statika, požiarna ochrana)',
          popis: surovy
            ? 'Priestorový výkaz bol načítaný z podkladu; profesie TZB, VZT a slaboprúd sú ocenené plošnými sadzbami.'
            : 'Projekt bol založený z celkovej výmery pred nahratím podrobného DXF/IFC/PDF výkazu miestností.',
          dopadNaRozpocet: 'Nahraj výkazy profesií alebo subdodávateľské ponuky na spresnenie položiek s príznakom Orientačný odhad.',
        },
      ],
    },
    podklady,
  }
}
