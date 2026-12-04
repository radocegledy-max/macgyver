/**
 * Referenčný cenník pre naceňovanie rozsiahlych stavieb a komplexných projektov:
 * 1. Primárne reálne položky, nákupné ceny, prirážky a dodávatelia priamo z cenníka MacGyvera (`zdrojCeny = 'macgyver_cennik'`),
 *    ktoré sa zároveň dokážu naživo synchronizovať s databázou `katalog_polozka` + `katalog_cena`.
 * 2. Doplnkové orientačné trhové sadzby SR 2026 pre veľké komerčné a zdravotnícke budovy (`zdrojCeny = 'trhovy_odhad'`),
 *    ktoré v bytovom rozpočte nie sú (vzduchotechnika a rekuperácia, EPS/HSP/EZS, medicinálne rozvody a RTG ochrana,
 *    výťahy, sanácia pivníc a klenieb, veľkoformátové tapety, atypické prvky a zariadenie staveniska).
 */
import { cislo, D, d } from '@/lib/kalkulacia/desatinne'
import type { RozpocetProjektu, ZdrojCenyProjektu } from './typy'

export type PolozkaReferencnehoCennika = {
  kod: string
  predmet: string
  popis: string
  mj: string
  nakupMj: string
  prirazka: string
  zdrojCeny: ZdrojCenyProjektu
  zdrojPopis: string
  dodavatel: string
  modulKodMacGyver: string | null
  /** Podreťazec názvu v `katalog_polozka.nazov` pre automatické napárovanie na živú DB MacGyvera. */
  hladanieVMacGyveri: string | null
}

export const CENNIK_VELKYCH_STAVIEB: Readonly<Record<string, PolozkaReferencnehoCennika>> = {
  // --- 01 STAVBA – PRÁCA (MacGyver cenník) ---
  BURANIE_PRIECKY: {
    kod: 'MG-01-01',
    predmet: 'Demontáž časti nenosných murovaných stien a priečok',
    popis: 'Búranie nenosných priečok vrátane vyčistenia a presunu sute na medziskládku',
    mj: 'm2',
    nakupMj: '50',
    prirazka: '0.2',
    zdrojCeny: 'macgyver_cennik',
    zdrojPopis: 'Cenník MacGyver · 01 Stavba – práca',
    dodavatel: 'Správcovia / Majer',
    modulKodMacGyver: 'stavba-praca',
    hladanieVMacGyveri: 'Demontáž časti nenosných murovaných stien',
  },
  ODSTRANENIE_OMIETOK: {
    kod: 'MG-01-02',
    predmet: 'Odstránenie starej omietky a nesúdržných vrstiev stien',
    popis: 'Otlčenie nesúdržných omietok, očistenie škár a príprava podkladu',
    mj: 'm2',
    nakupMj: '4',
    prirazka: '0.2',
    zdrojCeny: 'macgyver_cennik',
    zdrojPopis: 'Cenník MacGyver · 01 Stavba – práca',
    dodavatel: 'Správcovia',
    modulKodMacGyver: 'stavba-praca',
    hladanieVMacGyveri: 'Odstránenie starej omietky',
  },
  DEMONTAZ_ZARUBNI: {
    kod: 'MG-01-03',
    predmet: 'Odstránenie pôvodných oceľových zárubní a dverných krídel',
    popis: 'Vysekanie zárubne a začistenie stavebného otvoru',
    mj: 'ks',
    nakupMj: '30',
    prirazka: '0.2',
    zdrojCeny: 'macgyver_cennik',
    zdrojPopis: 'Cenník MacGyver · 01 Stavba – práca',
    dodavatel: 'Majer',
    modulKodMacGyver: 'stavba-praca',
    hladanieVMacGyveri: 'Odstránenie oceľovej zárubne',
  },
  ODVOZ_KONTAJNER: {
    kod: 'MG-01-04',
    predmet: 'Prenájom, naloženie a odvoz kontajnera stavebnej sute (7 m³) + skládka',
    popis: 'Vrátane poplatku za uloženie stavebného odpadu a presunu hmôt',
    mj: 'ks',
    nakupMj: '310',
    prirazka: '0.2',
    zdrojCeny: 'macgyver_cennik',
    zdrojPopis: 'Cenník MacGyver · 01 Stavba – práca (kontajner 160 € + presun hmôt 150 €)',
    dodavatel: 'Správcovia',
    modulKodMacGyver: 'stavba-praca',
    hladanieVMacGyveri: 'Prenájom a odvoz kontajnera',
  },
  MUROVANIE_YTONG: {
    kod: 'MG-01-05',
    predmet: 'Murovanie priečok Ytong hr. 100–150 mm (práca)',
    popis: 'Presné murovanie vnútorných deliacich priečok vrátane kotvenia k nosným konštrukciám',
    mj: 'm2',
    nakupMj: '15.5',
    prirazka: '0.2',
    zdrojCeny: 'macgyver_cennik',
    zdrojPopis: 'Cenník MacGyver · 01 Stavba – práca',
    dodavatel: 'Správcovia',
    modulKodMacGyver: 'stavba-praca',
    hladanieVMacGyveri: 'Murovanie do hrúbky 100 mm',
  },
  MONTAZ_SDK_PRIECKY: {
    kod: 'MG-01-06',
    predmet: 'Montáž sadrokartónových akustických a hygienických priečok CW/UW',
    popis: 'Dvojitý záklop SDK (akustická / impregnovaná doska) s minerálnou izoláciou — práca',
    mj: 'm2',
    nakupMj: '22.98',
    prirazka: '0.2',
    zdrojCeny: 'macgyver_cennik',
    zdrojPopis: 'Cenník MacGyver · 01 Stavba – práca',
    dodavatel: 'Správcovia',
    modulKodMacGyver: 'stavba-praca',
    hladanieVMacGyveri: 'Montáž sádrokartónových stien',
  },
  MONTAZ_SDK_PODHLADY: {
    kod: 'MG-01-07',
    predmet: 'Montáž sadrokartónových podhľadov na oceľovom rošte CD/UD',
    popis: 'Zavesený podhľad vrátane tmelu Q2/Q3 a revíznych prestupov — práca',
    mj: 'm2',
    nakupMj: '30',
    prirazka: '0.2',
    zdrojCeny: 'macgyver_cennik',
    zdrojPopis: 'Cenník MacGyver · 01 Stavba – práca',
    dodavatel: 'Správcovia',
    modulKodMacGyver: 'stavba-praca',
    hladanieVMacGyveri: 'Montáž sádrokartónových stropov',
  },
  SIETKA_A_STIERKA_STENY: {
    kod: 'MG-01-08',
    predmet: 'Penetrovanie, celoplošná sklotextilná sieťka a sadrová stierka stien',
    popis: 'Penetrácia (0,80 €) + podomietková sieťka (8,50 €) + hladká sadrová omietka (10,00 €)',
    mj: 'm2',
    nakupMj: '19.3',
    prirazka: '0.2',
    zdrojCeny: 'macgyver_cennik',
    zdrojPopis: 'Cenník MacGyver · 01 Stavba – práca (penetrácia + sieťka + sadrová stierka)',
    dodavatel: 'Správcovia',
    modulKodMacGyver: 'stavba-praca',
    hladanieVMacGyveri: 'Stierkovanie stien - sadrová omietka',
  },
  MALOVANIE_BIELA_DULUX: {
    kod: 'MG-01-09',
    predmet: 'Penetrovanie a umývateľná klinická maľba stien a stropov (2× náter Dulux)',
    popis: 'Maliarska penetrácia (1,50 €) + 2× hygienický oteruvzdorný náter (3,034 €)',
    mj: 'm2',
    nakupMj: '4.53',
    prirazka: '0.2',
    zdrojCeny: 'macgyver_cennik',
    zdrojPopis: 'Cenník MacGyver · 01 Stavba – práca',
    dodavatel: 'Správcovia',
    modulKodMacGyver: 'stavba-praca',
    hladanieVMacGyveri: 'Maľovanie jednofarebne steny a stropy',
  },
  NIVELIZACIA_PODLAHY_PRACA: {
    kod: 'MG-01-10',
    predmet: 'Samonivelizačná stierka podláh do hr. 3–5 mm (práca)',
    popis: 'Prebrúsenie, penetrácia a vyliatie samonivelizačnej hmoty pod vinyl/dlažbu',
    mj: 'm2',
    nakupMj: '6.493',
    prirazka: '0.2',
    zdrojCeny: 'macgyver_cennik',
    zdrojPopis: 'Cenník MacGyver · 01 Stavba – práca',
    dodavatel: 'Správcovia',
    modulKodMacGyver: 'stavba-praca',
    hladanieVMacGyveri: 'Nivelizácia do hr. 3 mm',
  },
  POKLADKA_PODLAHY_KOMERCNA: {
    kod: 'MG-01-11',
    predmet: 'Pokládka záťažovej podlahy + montáž soklových a prechodových líšt',
    popis: 'Kladenie podlahoviny vrátane obvodového soklovania',
    mj: 'm2',
    nakupMj: '9.45',
    prirazka: '0.2',
    zdrojCeny: 'macgyver_cennik',
    zdrojPopis: 'Cenník MacGyver · 01 Stavba – práca (pokládka 6,95 € + podiel soklov)',
    dodavatel: 'Správcovia',
    modulKodMacGyver: 'stavba-praca',
    hladanieVMacGyveri: 'Pokládka plávajúcej podlahy',
  },
  POKLADKA_DLAZBA_60X60: {
    kod: 'MG-01-12',
    predmet: 'Kladenie a špárovanie gresovej dlažby 60 × 60 cm (chodby, foyer, hygiena)',
    popis: 'Pokládka dlažby 60×60 cm (35,00 €) + špárovanie epoxid/flex (3,00 €)',
    mj: 'm2',
    nakupMj: '38',
    prirazka: '0.2',
    zdrojCeny: 'macgyver_cennik',
    zdrojPopis: 'Cenník MacGyver · 01 Stavba – práca',
    dodavatel: 'Správcovia',
    modulKodMacGyver: 'stavba-praca',
    hladanieVMacGyveri: 'Pokládka dlažby 60 x 60cm',
  },
  MONTAZ_OBKLAD_HYGIENA: {
    kod: 'MG-01-13',
    predmet: 'Montáž a špárovanie veľkoformátového keramického obkladu hygieny',
    popis: 'Obklad 120×60 cm (40,00 €) + špárovanie a silikónovanie kútov (4,00 €)',
    mj: 'm2',
    nakupMj: '44',
    prirazka: '0.2',
    zdrojCeny: 'macgyver_cennik',
    zdrojPopis: 'Cenník MacGyver · 01 Stavba – práca',
    dodavatel: 'Správcovia',
    modulKodMacGyver: 'stavba-praca',
    hladanieVMacGyveri: 'Montáž obkladu s rozmerom 120 x 60 cm',
  },
  OSADENIE_DVERI_PRACA: {
    kod: 'MG-01-14',
    predmet: 'Úprava dverného otvoru, osadenie zárubne, krídla a kovania',
    popis: 'Príprava stavebného otvoru (35 €) + osadenie zárubne a dverí s kovaním (66 €)',
    mj: 'ks',
    nakupMj: '101',
    prirazka: '0.2',
    zdrojCeny: 'macgyver_cennik',
    zdrojPopis: 'Cenník MacGyver · 01 Stavba – práca',
    dodavatel: 'Správcovia',
    modulKodMacGyver: 'stavba-praca',
    hladanieVMacGyveri: 'Osadenie zárubne 150 mm',
  },

  // --- 02 STAVBA – MATERIÁL (MacGyver cenník · MVBB) ---
  MATERIAL_MURIVO_OMIETKY: {
    kod: 'MG-02-01',
    predmet: 'Stavebný materiál pre priečky, sieťkovanie, omietky, rohovníky a APU lišty',
    popis: 'Ytong presné tvárnice, lepidlá, sklotextilná sieťka, sadrové omietky a chémia',
    mj: 'm2',
    nakupMj: '18.5',
    prirazka: '0.1',
    zdrojCeny: 'macgyver_cennik',
    zdrojPopis: 'Cenník MacGyver · 02 Stavba – materiál (MVBB)',
    dodavatel: 'MVBB',
    modulKodMacGyver: 'stavba-material',
    hladanieVMacGyveri: 'YTONG 100',
  },
  MATERIAL_SDK_SYSTEM: {
    kod: 'MG-02-02',
    predmet: 'Sadrokartónové profily, závesy, akustická izolácia a dosky Rigips/Knauf',
    popis: 'Kompletná systémová skladba SDK podhľadov a priečok vrátane spojovacieho materiálu',
    mj: 'm2',
    nakupMj: '15',
    prirazka: '0.1',
    zdrojCeny: 'macgyver_cennik',
    zdrojPopis: 'Cenník MacGyver · 02 Stavba – materiál (651 € / 43,4 m² · MVBB)',
    dodavatel: 'MVBB',
    modulKodMacGyver: 'stavba-material',
    hladanieVMacGyveri: 'Sadrokartónové profily a platne',
  },
  MATERIAL_NIVELIZACIA_FARBY: {
    kod: 'MG-02-03',
    predmet: 'Samonivelizačné stierky, penetrácie a umývateľné farby Dulux (materiál)',
    popis: 'Podlahová chémia, lepidlá a oteruvzdorné klinické nátery stien/stropov',
    mj: 'm2',
    nakupMj: '7.4',
    prirazka: '0.1',
    zdrojCeny: 'macgyver_cennik',
    zdrojPopis: 'Cenník MacGyver · 02 Stavba – materiál (MVBB)',
    dodavatel: 'MVBB',
    modulKodMacGyver: 'stavba-material',
    hladanieVMacGyveri: 'Farba DULUX GN.01.89 biela',
  },

  // --- SANÁCIA PIVNÍC A KLENIEB (Orientačný trhový odhad pre Heksov roh) ---
  SANACIA_PIVNIC_A_KLENIEB: {
    kod: 'ODH-SAN-01',
    predmet: 'Sanácia vlhkého suterénneho muriva, klenieb a hydroizolačná clona',
    popis: 'Otlčenie zasolených omietok, chemická injektáž muriva, WTA sanačný omietkový systém a úprava klenieb',
    mj: 'm2',
    nakupMj: '58',
    prirazka: '0.18',
    zdrojCeny: 'trhovy_odhad',
    zdrojPopis: 'Orientačná trhová sadzba 2026 (WTA sanácia pivníc a historických klenieb SR)',
    dodavatel: 'Špecializovaná sanačná firma (dopyt)',
    modulKodMacGyver: 'stavba-praca',
    hladanieVMacGyveri: null,
  },

  // --- 05 & 09 PODLAHY, DLAŽBY, OBKLADY A SANITA (MacGyver cenník · IBV) ---
  PODLAHA_ZATAZOVA_VINYL_LAMINAT: {
    kod: 'MG-05-01',
    predmet: 'Záťažová komerčná / klinická podlahovina vrátane podložky a obvodových líšt',
    popis: 'Vysokozáťažová podlaha triedy 33/42 vhodná pre ambulancie a kancelárie',
    mj: 'm2',
    nakupMj: '21.5',
    prirazka: '0.2',
    zdrojCeny: 'macgyver_cennik',
    zdrojPopis: 'Cenník MacGyver · 05 Podlaha (podlaha 16,72 € + podložka a soklové lišty · IBV)',
    dodavatel: 'IBV',
    modulKodMacGyver: 'podlaha',
    hladanieVMacGyveri: 'Podlaha laminátová HOME Classic',
  },
  DLAZBA_GRES_KOMERCNA: {
    kod: 'MG-09-01',
    predmet: 'Veľkoformátová protišmyková gresová dlažba R10 + flexibilné lepidlo a škárovka',
    popis: 'Materiál podláh vstupných priestorov, chodieb, čakární a hygienického zázemia',
    mj: 'm2',
    nakupMj: '27.683',
    prirazka: '0.2',
    zdrojCeny: 'macgyver_cennik',
    zdrojPopis: 'Cenník MacGyver · 09 Sanita / obklad / dlažba (IBV)',
    dodavatel: 'IBV',
    modulKodMacGyver: 'baterie-sanita-obklad-dlazba-radiatory',
    hladanieVMacGyveri: 'Dlažba',
  },
  OBKLAD_KERAMICKY_HYGIENA: {
    kod: 'MG-09-02',
    predmet: 'Rektifikovaný keramický obklad hygienických miestností a zázemia',
    popis: 'Vrátane flexibilného lepidla, hydroizolácie, škárovacej hmoty a ukončovacích líšt',
    mj: 'm2',
    nakupMj: '39.368',
    prirazka: '0.2',
    zdrojCeny: 'macgyver_cennik',
    zdrojPopis: 'Cenník MacGyver · 09 Sanita / obklad / dlažba (IBV)',
    dodavatel: 'IBV',
    modulKodMacGyver: 'baterie-sanita-obklad-dlazba-radiatory',
    hladanieVMacGyveri: 'Obklad',
  },
  SANITA_WC_KOMPLET: {
    kod: 'MG-09-03',
    predmet: 'Kompletné závesné WC (predstenový modul Geberit + keramická misa + tlačidlo + montáž)',
    popis: 'Dodávka sanity (IBV) vrátane odbornej montáže v Zdravotechnike (85 + 17 + 15 € práca)',
    mj: 'kpl',
    nakupMj: '420',
    prirazka: '0.18',
    zdrojCeny: 'macgyver_cennik',
    zdrojPopis: 'Cenník MacGyver · 03 Zdravotechnika + 09 Sanita (IBV)',
    dodavatel: 'IBV',
    modulKodMacGyver: 'baterie-sanita-obklad-dlazba-radiatory',
    hladanieVMacGyveri: 'Montáž predstenového systému záchodov',
  },
  SANITA_UMYVADLO_AMBULANCIA: {
    kod: 'MG-09-04',
    predmet: 'Hygienické / ambulantné umývadlo s pákovou/lekárskou batériou, sifónom a montážou',
    popis: 'Umývadlo (69,62 €) + batéria + rohové ventily + montáž umývadla a batérie (56 + 15 €)',
    mj: 'kpl',
    nakupMj: '235',
    prirazka: '0.18',
    zdrojCeny: 'macgyver_cennik',
    zdrojPopis: 'Cenník MacGyver · 03 Zdravotechnika + 09 Sanita (IBV)',
    dodavatel: 'IBV',
    modulKodMacGyver: 'zdravotechnika',
    hladanieVMacGyveri: 'Umývadlo na dosku',
  },
  ROZVODY_ZTI_STUPACKY: {
    kod: 'MG-03-01',
    predmet: 'Vnútorné rozvody vodovodu, kanalizácie, tepelných izolácií a požiarneho vodovodu',
    popis: 'Ležaté a zvislé stúpačky PPR/Alpex, odhlučnená kanalizácia a napojenie zariaďovacích predmetov',
    mj: 'm2',
    nakupMj: '26',
    prirazka: '0.12',
    zdrojCeny: 'macgyver_cennik',
    zdrojPopis: 'Cenník MacGyver · 03 Zdravotechnika (prepočet rozvodov ZTI na m² podlažia)',
    dodavatel: 'ZTI montáže',
    modulKodMacGyver: 'zdravotechnika',
    hladanieVMacGyveri: 'Izolácie tepelné, vnútorná kanalizácia, vnútorný vodovod spolu',
  },

  // --- 07 & 11 OKNÁ A DVERE (MacGyver cenník · INCON, IBV, JAF) ---
  OKNO_TROJSKLO_KOMPLET: {
    kod: 'MG-07-01',
    predmet: 'Okenná konštrukcia s izolačným trojsklom vrátane demontáže, montáže a vysprávky špaliet',
    popis: 'Okno 6-komorové / hliníkové trojsklo (789,09 €) + montáž s páskami (277,01 €) + špalety (60 €)',
    mj: 'ks',
    nakupMj: '1126.1',
    prirazka: '0.12',
    zdrojCeny: 'macgyver_cennik',
    zdrojPopis: 'Cenník MacGyver · 07 Okná (INCON)',
    dodavatel: 'INCON',
    modulKodMacGyver: 'okna',
    hladanieVMacGyveri: 'Plastové okno 3-dielne DESIGN',
  },
  DVERE_INTERIEROVE_KOMERCNE: {
    kod: 'MG-11-01',
    predmet: 'Interiérové dvere HPL/CPL záťažové s oblôžkovou zárubňou a nerezovým kovaním',
    popis: 'Vysokoodolné dvere pre kliniky a kancelárie (krídlo + zárubňa + kľučka IBV/JAF)',
    mj: 'ks',
    nakupMj: '315',
    prirazka: '0.25',
    zdrojCeny: 'macgyver_cennik',
    zdrojPopis: 'Cenník MacGyver · 11 Dvere (IBV / JAF)',
    dodavatel: 'IBV / JAF',
    modulKodMacGyver: 'dvere',
    hladanieVMacGyveri: 'ZÁRUBŇA OBLÔŽKOVÁ',
  },
  DVERE_POZIARNE_VSTUPNE: {
    kod: 'MG-11-02',
    predmet: 'Požiarne a bezpečnostné dvere EI30 / DPB2 s oceľovou zárubňou a samozatváračom',
    popis: 'Únikové chodby, schodiskové uzávery, technické miestnosti a hlavné vstupy',
    mj: 'ks',
    nakupMj: '672.46',
    prirazka: '0.22',
    zdrojCeny: 'macgyver_cennik',
    zdrojPopis: 'Cenník MacGyver · 11 Dvere (DPB2 431,80 € + zárubňa 165,65 € + kovanie 75,01 € · IBV)',
    dodavatel: 'IBV',
    modulKodMacGyver: 'dvere',
    hladanieVMacGyveri: 'Vstupné dvere bezpečnostné',
  },

  // --- 04 & 10 SILNOPRÚD, SLABOPRÚD A OSVETLENIE (MacGyver · SECAM, casca, Rendl + Odhad EPS) ---
  ELEKTRO_SILNOPRUD_KOMPLET: {
    kod: 'MG-04-01',
    predmet: 'Silnoprúdová elektroinštalácia, podružné rozvádzače, káblové trasy CYKY a koncové prvky',
    popis: 'Kompletné káblové rozvody (SECAM), rozvádzače s prúdovými chráničmi, zásuvkové a svetelné okruhy + revízia',
    mj: 'm2',
    nakupMj: '46',
    prirazka: '0.15',
    zdrojCeny: 'macgyver_cennik',
    zdrojPopis: 'Cenník MacGyver · 04 Elektroinštalácia (SECAM)',
    dodavatel: 'SECAM',
    modulKodMacGyver: 'elektroinstalacia',
    hladanieVMacGyveri: 'CYKY 3Cx2,5',
  },
  SVIETIDLA_ARCHITEKTONICKE_LED: {
    kod: 'MG-10-01',
    predmet: 'Hlavné a núdzové LED osvetlenie priestorov (panely UGR<19, prisadené a chodbové svietidlá)',
    popis: 'Dodávka a montáž LED svietidiel podľa normy osvetlenia pracovísk a ambulancií (500 lx)',
    mj: 'm2',
    nakupMj: '28',
    prirazka: '0.35',
    zdrojCeny: 'macgyver_cennik',
    zdrojPopis: 'Cenník MacGyver · 10 Svietidlá (casca / Rendl)',
    dodavatel: 'casca / Rendl',
    modulKodMacGyver: 'svietidla',
    hladanieVMacGyveri: 'Prisadené stropné – LARISA',
  },
  SLABOPRUD_EPS_HSP_DATOVA_SIET: {
    kod: 'ODH-EL-02',
    predmet: 'Slaboprúd budovy: štruktúrovaná kabeláž Cat6A, RACK, EPS, HSP, kamerový a prístupový systém',
    popis: 'Požiarna signalizácia, evakuačný rozhlas, dátové rozvody pre pracoviská a recepciu (RSNET / TeatrO štandard)',
    mj: 'm2',
    nakupMj: '32',
    prirazka: '0.15',
    zdrojCeny: 'trhovy_odhad',
    zdrojPopis: 'Orientačná trhová sadzba 2026 (EPS/HSP + Cat6A pre kliniky a komerčné budovy)',
    dodavatel: 'RSNET / SECAM (interná + subdodávka)',
    modulKodMacGyver: 'elektroinstalacia',
    hladanieVMacGyveri: null,
  },

  // --- 17 VZDUCHOTECHNIKA, KLIMATIZÁCIA A VYKUROVANIE ---
  KLIMATIZACIA_VRV_MULTISPLIT: {
    kod: 'MG-17-01',
    predmet: 'Chladenie a klimatizácia priestorov (kazetové / nástenné jednotky, Cu rozvody, kondenzát)',
    popis: 'Rozvody chladiva Ebrille, čerpadielka Wipcool, vonkajšie jednotky, montáž a tlakové skúšky',
    mj: 'm2',
    nakupMj: '52',
    prirazka: '0.15',
    zdrojCeny: 'macgyver_cennik',
    zdrojPopis: 'Cenník MacGyver · 17 Klimatizácie',
    dodavatel: 'Klimatizácie / RSNET servis',
    modulKodMacGyver: 'klimatizacie',
    hladanieVMacGyveri: 'Čerpadielko kondenzátu Wipcool',
  },
  VZDUCHOTECHNIKA_REKUPERACIA: {
    kod: 'ODH-VZT-01',
    predmet: 'Nútené vetranie s rekuperáciou tepla a hygienická filtrácia vzduchu (VZT potrubia a jednotky)',
    popis: 'Centrálna/zónová vzduchotechnika pre ambulancie, čakárne a bezokenné hygienické zázemie vrátane zaregulovania',
    mj: 'm2',
    nakupMj: '68',
    prirazka: '0.15',
    zdrojCeny: 'trhovy_odhad',
    zdrojPopis: 'Orientačná trhová sadzba 2026 (hygienická VZT pre zdravotnícke a administratívne budovy SR)',
    dodavatel: 'Subdodávateľ VZT (dopyt)',
    modulKodMacGyver: 'klimatizacie',
    hladanieVMacGyveri: null,
  },
  VYKUROVANIE_REKONSTRUKCIA: {
    kod: 'MG-09-05',
    predmet: 'Ústredné vykurovanie — vykurovacie telesá / podlahové rozvody, termostatické hlavice a vyregulovanie',
    popis: 'Výmena a doplnenie vykurovacích telies, rozdeľovačov a pripojovacích armatúr',
    mj: 'm2',
    nakupMj: '34',
    prirazka: '0.15',
    zdrojCeny: 'macgyver_cennik',
    zdrojPopis: 'Cenník MacGyver · 09 Radiátory a vykurovanie (IBV)',
    dodavatel: 'IBV / Kúrenári',
    modulKodMacGyver: 'baterie-sanita-obklad-dlazba-radiatory',
    hladanieVMacGyveri: null,
  },

  // --- ZDRAVOTNÍCKA ŠPECIFICKÁ TECHNOLÓGIA A VÝŤAHY (Orientačné trhové sadzby) ---
  ZDRAVOTNICKA_TECHNOLOGIA_RTG_PLYNY: {
    kod: 'ODH-MED-01',
    predmet: 'Špeciálne úpravy zákrokovní a RTG: barytové omietky / Pb tienenie, rozvody stlačeného vzduchu a odsávania',
    popis: 'Stavebná a rozvodová príprava pre stomatologické súpravy, diagnostiku, sterilizáciu a zákrokovne',
    mj: 'miestnosť',
    nakupMj: '3850',
    prirazka: '0.15',
    zdrojCeny: 'trhovy_odhad',
    zdrojPopis: 'Orientačná trhová sadzba 2026 (stavebná príprava RTG/zákrokovní a medicinálnych rozvodov)',
    dodavatel: 'Špecializovaný dodávateľ med. technológií',
    modulKodMacGyver: null,
    hladanieVMacGyveri: null,
  },
  VYTAH_OSOBNY_LOZKOVY: {
    kod: 'ODH-VYT-01',
    predmet: 'Dodávka a montáž bezbariérového osobného / lôžkového výťahu (3 stanice) vrátane úpravy šachty',
    popis: 'Kompletná výťahová technológia podľa EN 81-20/50 a vyhlášky pre zdravotnícke zariadenia',
    mj: 'kpl',
    nakupMj: '48500',
    prirazka: '0.1',
    zdrojCeny: 'trhovy_odhad',
    zdrojPopis: 'Orientačná trhová cena 2026 (lôžkový/osobný výťah 3 stanice — overiť ponukou Otis / Schindler / Kone)',
    dodavatel: 'Výťahy (dopyt)',
    modulKodMacGyver: null,
    hladanieVMacGyveri: null,
  },

  // --- 13 & 16 INTERIÉR NA MIERU, MOBILIÁR A TAPETY (MIMESIS NÁBYTOK + MacGyver) ---
  ATYP_RECEPCIA_A_KLINICKY_NABYTOK: {
    kod: 'MG-13-01',
    predmet: 'Atypický vstavaný nábytok, recepčné pulty, ambulantné zostavy a šatníky na mieru',
    popis: 'Výroba, doprava a odborná montáž nábytkových zostáv na mieru (štandard MIMESIS NÁBYTOK)',
    mj: 'zostava',
    nakupMj: '2450',
    prirazka: '0.2',
    zdrojCeny: 'macgyver_cennik',
    zdrojPopis: 'Cenník MacGyver · 13 Vstavaný nábytok (MIMESIS NÁBYTOK)',
    dodavatel: 'MIMESIS NÁBYTOK',
    modulKodMacGyver: 'vstavany-nabytok',
    hladanieVMacGyveri: '01_CHODBOVÁ SKRINKA',
  },
  ATYP_OBJEKT_DOMCEK: {
    kod: 'MG-13-02',
    predmet: 'Atypická drevená interiérová stavba 08-DOMČEK (3,9 × 2,855 × 3,02 m, 94 dielov) podľa výrobných výkresov',
    popis: 'Kompletná stolárska výroba CNC, povrchová úprava a montáž detského/klientskeho domčeka v interiéri',
    mj: 'kpl',
    nakupMj: '8900',
    prirazka: '0.2',
    zdrojCeny: 'subdodavatel',
    zdrojPopis: 'Kalkulácia výrobných výkresov MIMESIS NÁBYTOK (08-DOMČEK)',
    dodavatel: 'MIMESIS NÁBYTOK',
    modulKodMacGyver: 'vstavany-nabytok',
    hladanieVMacGyveri: null,
  },
  MOBILIAR_KANCELARIA_CAKAREN: {
    kod: 'MG-16-01',
    predmet: 'Typový mobiliár, čakárenské sedenie, pracovné stoličky, zrkadlá a doplnky',
    popis: 'Konzultačné stoly, čalúnené sedenie do čakární, zrkadlá v kovovom ráme (A GLASS / KOL-SK) a regály',
    mj: 'kus',
    nakupMj: '210',
    prirazka: '0.15',
    zdrojCeny: 'macgyver_cennik',
    zdrojPopis: 'Cenník MacGyver · 08 Kovovýroba + 16 Mobiliár',
    dodavatel: 'MIMESIS / A GLASS / KOL-SK',
    modulKodMacGyver: 'mobiliar',
    hladanieVMacGyveri: 'Stolička jedálenská',
  },
  TAPETY_AUTORSKA_TLAC: {
    kod: 'ODH-INT-01',
    predmet: 'Veľkoformátová umývateľná vinylová tapeta z originálnych tlačových PDF vrátane inštalácie',
    popis: 'Tlač originálnych grafických motívov vo vysokom rozlíšení s lamináciou a odborným nalepením',
    mj: 'motív',
    nakupMj: '480',
    prirazka: '0.25',
    zdrojCeny: 'trhovy_odhad',
    zdrojPopis: 'Orientačná sadzba 2026 (veľkoformátová tlač + inštalácia cca 10–12 m² / stena)',
    dodavatel: 'Tlačiareň / Mimesis Studio',
    modulKodMacGyver: null,
    hladanieVMacGyveri: null,
  },

  // --- 18 INŽINIERING, KOORDINÁCIA A ZARIADENIE STAVENISKA (MacGyver · Správcovia) ---
  KOORDINACIA_A_STAVEBNY_DOZOR: {
    kod: 'MG-18-01',
    predmet: 'Koordinácia profesií, stavebný dozor, kontrolné dni, preberacie protokoly a revízne správy',
    popis: 'Kompletné projektové riadenie stavby po etapách (sadzba MacGyver 18 Režijné náklady)',
    mj: 'hod',
    nakupMj: '17.5',
    prirazka: '1',
    zdrojCeny: 'macgyver_cennik',
    zdrojPopis: 'Cenník MacGyver · 18 Režijné náklady (17,50 € nákup / 35,00 € predaj)',
    dodavatel: 'Správcovia',
    modulKodMacGyver: 'rezijne-naklady',
    hladanieVMacGyveri: 'Koordinácia a kontrola stavby',
  },
  ZARIADENIE_STAVENISKA_BOZP_POZIARNE: {
    kod: 'ODH-REZ-01',
    predmet: 'Zariadenie staveniska, dočasné odbery, ochrana prevádzky, BOZP a protipožiarne upchávky prestupov',
    popis: 'Certifikované protipožiarne prestupy TZB medzi požiarnymi úsekmi, záverečné hrubé a čisté upratovanie',
    mj: 'm2',
    nakupMj: '9.5',
    prirazka: '0.2',
    zdrojCeny: 'trhovy_odhad',
    zdrojPopis: 'Orientačná trhová sadzba 2026 (stavenisko + požiarne upchávky EI60/EI90 + čistenie)',
    dodavatel: 'Správcovia / Požiarna ochrana',
    modulKodMacGyver: 'rezijne-naklady',
    hladanieVMacGyveri: null,
  },
}

export type ZivaPolozkaCennikaDb = {
  id: string
  nazov: string
  mj: string
  modulKod: string | null
  nakupMj: string | null
  dodavatelNazov: string | null
}

/**
 * Zosúladí položky rozpočtu projektu so živým databázovým cenníkom MacGyvera (`katalog_polozka` + `katalog_cena`).
 * Ak sa v DB zmenila nákupná cena spárovanej položky (alebo sa položka spáruje podľa názvu), aktualizuje ju
 * a vráti počet aktualizovaných a spárovaných riadkov.
 */
export function zosuladRozpocetSoZivymCennikom(
  rozpocet: RozpocetProjektu,
  zivePolozky: readonly ZivaPolozkaCennikaDb[],
  terazIso = new Date().toISOString(),
): { rozpocet: RozpocetProjektu; sparovane: number; zmeneneCeny: number } {
  if (zivePolozky.length === 0) {
    return {
      rozpocet: { ...rozpocet, poslednaSynchronizaciaCennika: terazIso },
      sparovane: 0,
      zmeneneCeny: 0,
    }
  }

  const podlaId = new Map(zivePolozky.map((z) => [z.id, z]))
  let sparovane = 0
  let zmeneneCeny = 0

  const noveEtapy = rozpocet.etapy.map((etapa) => ({
    ...etapa,
    polozky: etapa.polozky.map((pol) => {
      if (pol.zdrojCeny !== 'macgyver_cennik') return pol

      let najdena: ZivaPolozkaCennikaDb | undefined = pol.katalogPolozkaId
        ? podlaId.get(pol.katalogPolozkaId)
        : undefined

      if (!najdena) {
        const ref = Object.values(CENNIK_VELKYCH_STAVIEB).find((c) => c.kod === pol.kod)
        const hladany = (ref?.hladanieVMacGyveri ?? pol.predmet).toLowerCase()
        najdena = zivePolozky.find(
          (z) =>
            z.nakupMj !== null &&
            z.nazov.toLowerCase().includes(hladany) &&
            (pol.modulKodMacGyver === null || z.modulKod === pol.modulKodMacGyver),
        )
      }

      if (!najdena || najdena.nakupMj === null) return pol
      sparovane += 1

      // Pri priamej zhode mernej jednotky prevezmeme aj čerstvú jednotkovú cenu z DB cenníka
      const rovnakaMj = najdena.mj.trim().toLowerCase() === pol.mj.trim().toLowerCase()
      const novaCena = rovnakaMj
        ? cislo(d(najdena.nakupMj).toDecimalPlaces(2, D.ROUND_HALF_UP))
        : pol.nakupMj

      if (novaCena !== pol.nakupMj) zmeneneCeny += 1

      return {
        ...pol,
        katalogPolozkaId: najdena.id,
        nakupMj: novaCena,
        dodavatel: najdena.dodavatelNazov || pol.dodavatel,
      }
    }),
  }))

  return {
    rozpocet: {
      ...rozpocet,
      poslednaSynchronizaciaCennika: terazIso,
      etapy: noveEtapy,
    },
    sparovane,
    zmeneneCeny,
  }
}
