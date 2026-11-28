/**
 * Definícia konfigurátora 16 Mobiliár (docs/KONFIGURATOR-VYROBKY.md §7) – kúpený nábytok (sedačka, stolík, koberec,
 * držiak na TV, jedálenský stôl a stoličky), tapety z plochy stien, koľajnice na záclony k oknám a doprava s montážou.
 * Kúpené výrobky sú vždy konkrétne (značka a model) – **predvolený výrobok nie je** (§2.4): po ťuku riadok „bez ceny“,
 * kým rozpočtár nevyberie výrobok firmy alebo nezadá iný s cenou; rýchle štarty preto „ceny doplníte“.
 *
 * Tapety: dlaždica z miestností bez hlavného riadku (jedna stena alebo všetky steny), rolky = ⌈r2(m² × 1,1) ÷ 5,3⌉
 * (rezerva a „rolka vystačí na“ upraviteľné – ako lišty 05). Koľajnice: vec v miestnostiach s oknom × dĺžka na okno
 * (rozpor R6 – okná nemajú šírku). Na položky cenníka sa odkazuje názvom (`k.kat('…')`); čisté dáta bez DB.
 */
import type { DefiniciaKonfiguratora, Dlazdica, MiestoKusu, PodmienkaVyskytu, RychlyStart, Sucast, VyberMiestnosti } from '@/lib/kalkulacia/konfigurator/typy'
import type { OdkazyNaplnenia } from '../naplnenie/typy'
import { bezNull, cenaKat, dlzka, krok, kus, M, MAT, polozkova, sekciaModulu, TEXTY_VYROBKOV, vec, volba, vs, vVyrobok, vyrobok, type VstupVeci } from './vyrobky'

export const KOD_MODULU_16 = 'mobiliar'

/** Sekcia položiek firmy (Excel hárok Mobiliár). */
export const SEKCIA_16 = 'Mobiliár'

export const POLOZKY_16 = {
  sira: 'Sedačka dvojboký modul + otoman – Sira',
  claris: 'Konferenčný stolík – Claris',
  focus: 'Koberec – FOCUS 3382 krémový',
  dopravaKoberca: 'Doprava koberec',
  alza: 'Držiak na TV nástenný sklopný – AlzaErgo',
  schickeria: 'Jedálenský stôl - podnož – Schickeria / Invitation Ø60cm',
  melody: 'Stolička jedálenská – Melody Chair 361-Dote',
  giada: 'Koľajnice – Kovová koľajnica Giada 2 exkluziv',
  marburg: 'Tapety – Marbug EARTH 99112',
  montaz: 'Doprava a montáž nábytok',
} as const

/** Tapety (§9.3): 10 % rezerva na raport, rolka 0,53 × 10,05 m ≈ 5,3 m², jedna stena 4 m. */
export const TAPETY_16 = { rezerva: '10', rolka: '5.3', stena: '4' } as const

const OBYVACKA: VyberMiestnosti = { druh: 'prvaSoZnackou', znacka: 'obyvacka' }

/** Definícia 16 s odkazmi na cenník podľa `k`. */
export function definiciaMobiliar(k: OdkazyNaplnenia): DefiniciaKonfiguratora {
  const P = POLOZKY_16
  const sekcia = sekciaModulu(k, [P.sira, P.montaz, P.marburg], SEKCIA_16)
  const kat = (nazov: string) => k.kat(nazov)

  /** Kúpený výrobok: jeden parameter „Výrobok“ (výrobok firmy, „+ iný …“), súčasť `kus` bez podmienky. */
  type VstupKusoveho = Omit<VstupVeci, 'parametre' | 'sucasti'> & { volba: [id: string, polozka: string]; ina: string; vzor: string; doplnky?: Sucast[] }
  const kusovy = ({ volba: [id, polozka], ina, vzor, doplnky = [], ...x }: VstupKusoveho): Dlazdica =>
    vec({ ...x, parametre: [vyrobok([vVyrobok(id, polozka)], ina, vzor)], sucasti: [kus(x.nazov, sekcia, { [id]: kat(polozka) }, null, {}, 'vyrobok'), ...doplnky] })
  const vObyvacke: MiestoKusu[] = [{ znacka: 'obyvacka' }]
  const vKuchyni: MiestoKusu[] = [{ znacka: 'kuchyna' }, { znacka: 'obyvacka' }]

  const sedacka = kusovy({ id: 'sedacka', nazov: 'Sedačka', ikona: 'sedacka', miesto: vObyvacke, volba: ['sira', P.sira], ina: 'iná sedačka', vzor: 'napr. Sedačka rohová – Kasvo', opakovanie: 'ďalšiu sedačku', frazy: ['gauc', 'pohovka', 'sedaciu supravu'] })
  const stolik = kusovy({ id: 'stolik', nazov: 'Konferenčný stolík', ikona: 'stolik', miesto: vObyvacke, volba: ['claris', P.claris], ina: 'iný stolík', vzor: 'napr. Konferenčný stolík – Oslo', opakovanie: 'ďalší stolík' })
  const koberec = kusovy({
    id: 'koberec',
    nazov: 'Koberec',
    ikona: 'koberec',
    miesto: vObyvacke,
    volba: ['focus', P.focus],
    ina: 'iný koberec',
    vzor: 'napr. Koberec 160 × 230 – Lima',
    opakovanie: 'ďalší koberec',
    // „Ešte sa hodí: Doprava koberca“ – kus na kus, predvolene vypnutá
    doplnky: [{ id: 'doprava', nazov: 'Doprava koberca', nazovRiadku: [MAT, M], mj: 'ks', sekcia, cena: cenaKat(kat(P.dopravaKoberca)), mnozstvo: { druh: 'hlavne' }, zapnuta: false, upravitelna: false, cip: 'Doprava koberca' }],
  })
  const tv = kusovy({ id: 'tv', nazov: 'Držiak na TV', ikona: 'tv', miesto: vObyvacke, volba: ['alza', P.alza], ina: 'iný držiak', vzor: 'napr. Držiak na TV pevný – Fiber', opakovanie: 'ďalší držiak', frazy: ['drziak'] })
  const stol = kusovy({ id: 'stol', nazov: 'Jedálenský stôl', ikona: 'stol', miesto: vKuchyni, volba: ['schickeria', P.schickeria], ina: 'iný stôl', vzor: 'napr. Jedálenský stôl 160 × 90 – Nordic', opakovanie: 'ďalší stôl' })
  const stolicky = kusovy({
    id: 'stolicky',
    nazov: 'Jedálenské stoličky',
    ikona: 'stol',
    miesto: vKuchyni,
    volba: ['melody', P.melody],
    ina: 'iná stolička',
    vzor: 'napr. Stolička jedálenská – Ema',
    opakovanie: 'ďalšie stoličky',
    tvary: ['stolička', 'stoličky', 'stoličiek'],
    frazy: ['stolicky', 'stolicku'],
  })

  // --- Tapety a záclony ------------------------------------------------------------------------------------------
  const jedna: PodmienkaVyskytu = { parameter: 'rozsah', je: ['jedna'] }
  const tapety: Dlazdica = {
    id: 'tapety',
    nazov: 'Tapety',
    ikona: 'tapeta',
    mj: 'm²',
    sekcia: null,
    nazovHlavnej: 'Tapeta',
    mnozstvo: {
      druh: 'miestnosti',
      cleny: [
        { id: 'steny', velicina: 'steny', parameter: null, podmienka: { parameter: 'rozsah', je: ['vsetky'] } },
        { id: 'stena', velicina: 'jednaStena', parameter: 'stena', podmienka: jedna },
      ],
      predvoleneMiestnosti: { druh: 'ziadne' },
      odhadPriVlastnom: null,
    },
    cena: { druh: 'ziadna' },
    bezHlavnehoRiadku: true,
    parametre: [
      { typ: 'info', id: 'rozsah', nazov: 'Kde', podmienka: null, predvolena: 'jedna', volby: [volba('jedna', 'Jedna stena', { kratko: '1 stena' }), volba('vsetky', 'Všetky steny', { kratko: 'všetky steny' })] },
      { typ: 'cislo', id: 'stena', nazov: 'Dĺžka steny', jednotka: 'm', predvolene: TAPETY_16.stena, popis: 'dĺžka × výška miestnosti', podmienka: jedna },
      {
        typ: 'cena',
        id: 'tapeta',
        nazov: 'Tapeta',
        podmienka: null,
        predvolena: null,
        bezPredvolenej: true,
        pravidlo: null,
        ukazCenu: true,
        vlastna: { druh: 'nazovCena', text: 'iná tapeta', znacky: [], placeholder: 'napr. Tapeta vliesová – Rasch' },
        volby: [vVyrobok('marburg', P.marburg)],
      },
    ],
    sucasti: [
      {
        id: 'rolky',
        nazov: 'Tapeta',
        nazovRiadku: [MAT, M],
        mj: 'rol',
        sekcia,
        cena: { druh: 'podlaParametra', parameter: 'tapeta', volby: bezNull({ marburg: kat(P.marburg) }), pravidlo: null, inak: null },
        mnozstvo: { druh: 'hlavne', rezerva: TAPETY_16.rezerva, delitel: TAPETY_16.rolka, textDelitela: 'rolka vystačí na' },
        zapnuta: true,
        upravitelna: true,
        hlavna: true,
      },
    ],
    nazovRiadku: ['Tapety'],
    opakovanie: { pridatText: 'ďalšiu tapetu' },
    skupinaMiestnosti: null,
    odpocty: [],
    navrhMnozstva: null,
    novyVyskyt: {},
    frazy: ['tapetu', 'tapety'],
  }
  const kolajnice = vec({
    id: 'kolajnice',
    nazov: 'Koľajnice na záclony',
    ikona: 'garniza',
    miesto: [{ okno: true }],
    opakovanie: 'ďalšiu koľajnicu',
    tvary: ['koľajnica', 'koľajnice', 'koľajníc'],
    navrhMnozstva: { text: 'Do každej miestnosti s oknom', velicina: 'miestnostiSOknom', znacka: null },
    parametre: [vyrobok([vVyrobok('giada', P.giada)], 'iná koľajnica', 'napr. Koľajnica hliníková – Rail'), dlzka('Dĺžka koľajnice', '3', 'na jedno okno', { podmienka: null })],
    // koľajnica sa ráta v bm: kusy (okná) × dĺžka na okno
    sucasti: [kus('Koľajnica', sekcia, { giada: kat(P.giada) }, null, { mj: 'bm', mnozstvo: { druh: 'hlavne', zParametra: 'dlzka' } }, 'vyrobok')],
    poznamky: [{ text: 'Montáž garniže je v Stavbe – práca (Garniža).', odkaz: { modul: 'stavba-praca', text: 'Otvoriť' } }],
    frazy: ['zaclony', 'garnize', 'kolajnicu'],
  })

  const montaz = polozkova('montaz', 'Doprava a montáž nábytku', 'auto', P.montaz, kat(P.montaz), 'set', { druh: 'vypinac' })

  return {
    format: 1,
    modulKod: KOD_MODULU_16,
    texty: { ...TEXTY_VYROBKOV },
    kroky: [
      krok({ id: 'nabytok', nazov: 'Nábytok', otazka: 'Aký nábytok pôjde do bytu?', sekcia, dlazdice: [sedacka, stolik, koberec, tv, stol, stolicky], vlastnaPraca: true }),
      krok({ id: 'steny', nazov: 'Tapety a záclony', otazka: 'Budú tapety alebo koľajnice na záclony?', sekcia, dlazdice: [tapety, kolajnice] }),
      krok({
        id: 'doprava',
        nazov: 'Doprava a montáž',
        otazka: 'Kto nábytok dovezie a zmontuje?',
        sekcia,
        dlazdice: [montaz],
        odporucania: [
          { podmienka: { vsetky: [{ krok: 'nabytok' }, { nie: { dlazdica: 'montaz' } }] }, text: 'K nábytku patrí doprava a montáž.', dlazdica: 'montaz', frazy: ['dopravu a montaz nabytku'] },
        ],
      }),
    ],
    rychleStarty: RYCHLE_STARTY_16,
    prepisPodlaPolozky: true,
    predajZCennika: true,
    udajeDoRiadku: true,
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Rýchle štarty (§9.5) – bez cien: výrobky vyberá rozpočtár („ceny doplníte“)
// ---------------------------------------------------------------------------------------------------------------

export const RYCHLE_STARTY_16: RychlyStart[] = [
  {
    id: 'obyvacka',
    nazov: 'Obývačka: sedačka, stolík, koberec a držiak na TV',
    ikona: 'sedacka',
    vyskyty: ['sedacka', 'stolik', 'koberec', 'tv'].map((id) => vs(id, { miestnosti: OBYVACKA })),
    bezMiesta: 'Zákazka nemá obývačku.',
  },
  { id: 'jedalen', nazov: 'Jedáleň: stôl a 4 stoličky', ikona: 'stol', vyskyty: [vs('stol'), vs('stolicky', { mnozstvo: { druh: 'pevne', hodnota: '4' } })] },
  { id: 'zaclony', nazov: 'Koľajnice na záclony do miestností s oknom', ikona: 'garniza', vyskyty: [vs('kolajnice', { mnozstvo: { druh: 'navrh' } })], bezMiesta: 'Zákazka nemá okná.' },
]
