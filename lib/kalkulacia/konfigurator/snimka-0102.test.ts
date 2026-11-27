/**
 * Výstup konfigurátorov 01 a 02 sa rozšírením o veci 03 (docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §3.6 bod 1) nezmenil ani
 * o bajt: SHA-256 z `JSON.stringify` výstupu generátora, rýchlych štartov a nových výskytov nad rovnakými vstupmi ako
 * kód pred kolom k14 (`main` e853cc2). Odtlačky sa vyrobili týmto istým súborom nad pôvodným kódom. Zmena odtlačku =
 * zmenený výstup 01 / 02 – je to chyba v kóde, nie dôvod odtlačok prepísať.
 *
 * Kolo k15 (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §9.1 krok 0): pribudla snímka cien volieb 01 a 02 (`snimkaVolieb`
 * – odtlačky nad `k15` 1eb51b4 pred zmenou jadra) a miestnosti vzoru bez značky `chodba` (šablóna Chodba ju dostane
 * seedom 04 – vstupy ostávajú ako pred kolom).
 *
 * Kolo k16 (docs/KONFIGURATOR-PODLAHA.md §9.1 krok 0): pribudli výbery miestností (`vyberMiestnosti`), ✕ v rozpočte
 * (`odoberRiadok`) nad riadkami 01 a rýchle štarty 01 / 02 bez miestností – odtlačky nad `k16` 2567918 pred zmenou jadra.
 */
import { createHash } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { odoberRiadok } from '@/lib/konfigurator/dynamicky/akcie'
import { snimkaVolieb } from '@/lib/konfigurator/dynamicky/zosuladenie'
import { definicia01, idVyskytov, miestnostiVzoru, prazdnyKonfig, snimka01 } from '@/lib/testy/konfigurator'
import { definicia02, prazdnyKonfig02, PRIRAZKA_02, snimka02, vstup02 } from '@/lib/testy/material'
import type { Miestnost } from '../typy'
import { dlazdiceModulu, generujModul } from './generuj'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from './miestnosti'
import { odhadVolieb } from './odhad'
import type { KonfigModulu, StavDlazdice, VyberMiestnosti, Vyskyt } from './typy'
import { konfigZRychlehoStartu, novyVyskyt, pridajZoStartu, vyberMiestnosti } from './volby'

const d1 = definicia01()
const d2 = definicia02()
/** Miestnosti vzoru tak, ako boli pred kolom k14 (šablóna WC bez značky `wc`, Chodba bez značky `chodba` – k15). */
const vzor = (): Miestnost[] => miestnostiVzoru().map((m) => ({ ...m, znacky: m.znacky.filter((z) => z !== 'wc' && z !== 'chodba') }))
const odtlacok = (x: unknown) => createHash('sha256').update(JSON.stringify(x)).digest('hex')

/** Výbery miestností, ktoré definície 01 – 04 a skripty používajú (každý druh), aj s prázdnymi zoznamami značiek. */
const VYBERY: VyberMiestnosti[] = [
  { druh: 'vsetky' },
  { druh: 'ziadne' },
  { druh: 'soZnackou', znacky: ['mokra'] },
  { druh: 'soZnackou', znacky: ['izba'] },
  { druh: 'soZnackou', znacky: ['kuchyna', 'obyvacka'] },
  { druh: 'soZnackou', znacky: ['neznama'] },
  { druh: 'bezZnaciek', znacky: ['mokra'] },
  { druh: 'bezZnaciek', znacky: ['mokra', 'kuchyna', 'vonkajsia'] },
  { druh: 'bezZnaciek', znacky: ['neznama'] },
  { druh: 'prvaSoZnackou', znacka: 'obyvacka' },
  { druh: 'prvaSoZnackou', znacka: 'kuchyna' },
  { druh: 'prvaSoZnackou', znacka: 'neznama' },
]

function nahodne01(seed0: number, behy: number): unknown[] {
  let seed = seed0
  const nahodne = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648
    return seed / 2147483648
  }
  const vyber = <T,>(pole: readonly T[]): T => pole[Math.floor(nahodne() * pole.length)] as T
  const cislo = (max: number, miest: number) => (nahodne() * max).toFixed(miest)
  const vsetky = dlazdiceModulu(d1, prazdnyKonfig())
  const out: unknown[] = []
  for (let beh = 0; beh < behy; beh++) {
    const miestnosti = vzor().map((m) => ({ ...m, dlzka: nahodne() < 0.1 ? null : cislo(12, 3), sirka: cislo(9, 3), vyska: nahodne() < 0.5 ? null : cislo(4, 2), dvere: Math.floor(nahodne() * 6), okna: Math.floor(nahodne() * 4) }))
    const dlazdice: Record<string, StavDlazdice> = {}
    let n = 0
    for (const x of vsetky) {
      if (nahodne() < 0.4) continue
      const vyskyty: Vyskyt[] = []
      const pocet = 1 + Math.floor(nahodne() * 3)
      for (let i = 0; i < pocet; i++) {
        const parametre: Vyskyt['parametre'] = {}
        for (const p of x.dlazdica.parametre) {
          if ('volby' in p) parametre[p.id] = vyber(p.volby).id
          else if (p.typ === 'prepinac') parametre[p.id] = nahodne() < 0.5
          else if (p.typ === 'cislo') parametre[p.id] = cislo(8, 2)
        }
        vyskyty.push({
          id: `n${++n}`,
          parametre,
          miestnosti: miestnosti.filter(() => nahodne() < 0.5).map((m) => m.kod),
          vlastne: nahodne() < 0.2 ? cislo(80, 3) : null,
          kusy: nahodne() < 0.5 ? cislo(9, 0) : null,
          rozmer: nahodne() < 0.5 ? { dlzka: cislo(9, 3), vyska: cislo(4, 3) } : null,
          sucasti: Object.fromEntries(x.dlazdica.sucasti.map((s) => [s.id, nahodne() < 0.5 ? { zapnuta: nahodne() < 0.5 } : { mnozstvo: cislo(30, 3) }])),
        })
      }
      dlazdice[x.dlazdica.id] = { zapnuta: nahodne() < 0.9, vyskyty }
    }
    const prepisyCien: KonfigModulu['prepisyCien'] = nahodne() < 0.5 ? { 'dlazba.format.f60x60': { predajMj: '50', nakupMj: null }, 'obklad/spar': { predajMj: '7.5', nakupMj: '5' }, zakryvanie: { predajMj: '99', nakupMj: null } } : {}
    const k01 = prazdnyKonfig({ dlazdice, prepisyCien })
    out.push(generujModul({ definicia: d1, konfig: k01, miestnosti, vypocet: { ...V }, zdroje: {} }))
    // 02 nad náhodnou 01: materiál ku všetkým prácam
    const zdroje = vstup02(prazdnyKonfig02(), k01, miestnosti).zdroje
    const k02 = konfigZRychlehoStartu(d2, d2.rychleStarty[0]!, prazdnyKonfig02(), miestnosti, V, idVyskytov(`r${beh}-`), zdroje)
    out.push(generujModul({ ...vstup02(k02, k01, miestnosti), zdroje }))
  }
  return out
}

/** Vstupy a výstupy, ktorých odtlačky sa porovnávajú (rovnaké poradie pri výrobe aj kontrole). */
function vystupy(): Record<string, unknown> {
  const m = vzor()
  const starty01 = d1.rychleStarty.map((s) => konfigZRychlehoStartu(d1, s, prazdnyKonfig(), m, V, idVyskytov('s')))
  const k01 = starty01[0]!
  const zdroje = vstup02(prazdnyKonfig02(), k01, m).zdroje
  const starty02 = d2.rychleStarty.map((s) => konfigZRychlehoStartu(d2, s, prazdnyKonfig02(), m, V, idVyskytov('t'), zdroje))
  return {
    starty01,
    generovanie01: starty01.map((k) => generujModul({ definicia: d1, konfig: k, miestnosti: m, vypocet: { ...V }, zdroje: {} })),
    odhad01: odhadVolieb({ definicia: d1, konfig: k01, miestnosti: m, vypocet: { ...V }, zdroje: {}, prirazka: '0.2', sadzbaDph: '0.23' }),
    noveVyskyty01: dlazdiceModulu(d1, prazdnyKonfig()).flatMap((x) => [true, false].map((prvy) => novyVyskyt(d1, x.dlazdica, k01, m, V, { id: 'nv', prvy }))),
    starty02,
    generovanie02: starty02.map((k) => generujModul({ ...vstup02(k, k01, m), zdroje })),
    odhad02: odhadVolieb({ ...vstup02(starty02[0]!, k01, m), zdroje, prirazka: PRIRAZKA_02, sadzbaDph: '0.23' }),
    nahodne: nahodne01(20261126, 40),
    // k15: snímka cien volieb (zo snímky volieb, chýbajúce z cenníka definície; názov iba pri materiáli 02)
    snimkaVolieb01: [
      ...starty01.map((k) => snimkaVolieb(d1, k, null)),
      ...starty01.map((k) => snimkaVolieb(d1, { ...k, ceny: {} }, snimka01())),
      snimkaVolieb(d1, { ...k01, ceny: Object.fromEntries(Object.entries(snimka01()).map(([id, s]) => [id, { ...s, nazov: 'X' }])) }, null),
    ],
    snimkaVolieb02: [
      ...starty02.map((k) => snimkaVolieb(d2, k, null)),
      ...starty02.map((k) => snimkaVolieb(d2, { ...k, ceny: {} }, snimka02())),
      ...starty02.map((k) => snimkaVolieb(d2, { ...k, ceny: Object.fromEntries(Object.entries(k.ceny).map(([id, s]) => { const b = { ...s }; delete b.nazov; return [id, b] })) }, snimka02())),
    ],
    // k16: výbery miestností (aj v opačnom poradí miestností a bez miestností)
    vyberMiestnosti: [m, [...m].reverse().map((x, i) => ({ ...x, poradie: 10 - i })), miestnostiVzoru(), []].map((mm) => VYBERY.map((v) => vyberMiestnosti(v, mm))),
    // k16: ✕ v rozpočte nad každým riadkom štartov 01 (hlavný riadok odoberie výskyt, súčasť vypne) a neznámy kľúč
    odoberRiadok01: [
      ...starty01.flatMap((k) => generujModul({ definicia: d1, konfig: k, miestnosti: m, vypocet: { ...V }, zdroje: {} }).riadky.map((r) => odoberRiadok(k, r.konfigKluc))),
      odoberRiadok(k01, 'neznamy:hl'),
      odoberRiadok(k01, 's01:neznama'),
    ],
    // k16: rýchle štarty 01 a 02 bez miestností (aj iba pridávajúce) a ich riadky
    startyBezMiestnosti: (() => {
      const s01 = d1.rychleStarty.map((s) => konfigZRychlehoStartu(d1, s, prazdnyKonfig(), [], V, idVyskytov('b')))
      const z0 = vstup02(prazdnyKonfig02(), s01[0]!, []).zdroje
      const s02 = d2.rychleStarty.map((s) => konfigZRychlehoStartu(d2, s, prazdnyKonfig02(), [], V, idVyskytov('c'), z0))
      return {
        s01,
        g01: s01.map((k) => generujModul({ definicia: d1, konfig: k, miestnosti: [], vypocet: { ...V }, zdroje: {} })),
        p01: d1.rychleStarty.map((s) => pridajZoStartu(d1, s, prazdnyKonfig(), [], V, idVyskytov('d'))),
        s02,
        g02: s02.map((k) => generujModul({ ...vstup02(k, s01[0]!, []), zdroje: z0 })),
        p02: d2.rychleStarty.map((s) => pridajZoStartu(d2, s, prazdnyKonfig02(), [], V, idVyskytov('e'), z0)),
      }
    })(),
  }
}

/** Odtlačky výstupu pôvodného kódu (`main` e853cc2). */
const ODTLACKY: Record<string, string> = {
  starty01: '85a118268ca57af475199b0f1d3644b2a6d25945cef1c515ce968a43919fb87a',
  generovanie01: '877a54252fa89ea207f9fa066e9850d48350b830b96388b23136e8c2da52f465',
  odhad01: 'f7cf11c63dd8324fc07eadd3d09d45728d6811d09f8190e04e029e51d94a620f',
  noveVyskyty01: '6c597197ff15979a1762552568e45803d94b1868994e330f9f88e9e9f4ceb282',
  starty02: 'ff216f067664b02a898dfe51944e3f22747435ca48a98746f4506b5ea6975aea',
  generovanie02: '0145a1983610972711f7f33fb0a83524d1c70f8a3d65baabb49611be5dee943b',
  odhad02: '7993be206d6039f8800d895c9e998acf666ef28e7545cd247b271202eea23973',
  nahodne: '505827fa5f4fe1559244c5a62994925ddb50cf4030400ee80eca9191946da5e7',
  // k15 (`k15` 1eb51b4 pred zmenou jadra)
  snimkaVolieb01: 'f836329f3b97675d8a83228715d61db473535b9a188f1124d2882537ccc444ac',
  snimkaVolieb02: '51f65bbe5a05377522b6bf2ba6c3649003fd6cf82d6dccf34127ce8629b5d66d',
  // k16 (`k16` 2567918 pred zmenou jadra)
  vyberMiestnosti: 'e42ffa4f214605d3ea194c0c626d755f82eaa837d29e64239a724de6c6c99f20',
  odoberRiadok01: '64375fcb0aeed458e869f69ee4f6ff1a5572dde2099ff5eaf6f43f2d66ab19db',
  startyBezMiestnosti: '78112510c2b3e8809084111f4ee1d4d2ed0acadcf8370e2944d8fc9418aa54ca',
}

describe('výstup 01 a 02 bez zmeny (bajtovo)', () => {
  it('SHA-256 výstupu generátora, rýchlych štartov, odhadu a nových výskytov sa zhoduje s pôvodným kódom', () => {
    const v = vystupy()
    const odtlacky = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, odtlacok(x)]))
    if (process.env.SNIMKA_0102_ZAPIS) {
      // výroba odtlačkov nad pôvodným kódom (jednorazovo, kolo k14): SNIMKA_0102_ZAPIS=<súbor> vitest run …
      writeFileSync(process.env.SNIMKA_0102_ZAPIS, JSON.stringify(odtlacky, null, 2))
      return
    }
    expect(odtlacky).toEqual(ODTLACKY)
  })
})
