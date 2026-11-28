/**
 * Testovacie naplnenia pre spoločného pomocníka naplnenia 06 – 18 (lib/data/jadro/naplnenie/pomocnik.ts) – iba pre
 * testy, do registra ani do ostrej databázy sa nikdy nedostanú. Malé definície nad cenníkom vzoru:
 *
 * - **08 Kovovýroba** (`predajZCennika`): HÁČIKY firmy, nové „Testovacie zábradlie A2“ (príklad 150 / 165 = prirážka
 *   modulu) a „Testovacia kotva A2“ (cena firmy 10 / 13 → vlastná prirážka 0,3), HÁČIKY aj medzi novými (cena firmy sa
 *   neprepíše), položka 01 a nová položka 17 cez `kat(…, modul)`, dve chýbajúce položky, odporúčania z 17 (plní sa
 *   v tom istom behu), z 01 (sedí) a z 03 (nesedí → vynechá sa), značka `spalna` šablóne Spálňa;
 * - **17 Klimatizácie** (bez `predajZCennika`): nová „Testovacia jednotka A2“ bez MJ (príklad 100 / 130 – vlastná
 *   prirážka sa nedopočíta), príklad existujúcej montáži bez ceny, prepojenie na 01 (sedí), prepojenie na 08 (nesedí →
 *   vynechá sa aj so štartom „podľa prepojenia“), odporúčanie z 08 (krížový odkaz 08 ↔ 17), značky Spálni;
 * - **15 Čalúnenie**: materiál z práce 01, ktorá nie je (cesta, ktorú pomocník nepozná → `vynechaj` riadku);
 * - **16 Mobiliár**: definícia, ktorá neprejde ani bez zdrojov (dve dlaždice s tým istým id).
 */
import type { Cena, DefiniciaKonfiguratora, Dlazdica, Krok, Odporucanie, Prepojenie, RychlyStart } from '@/lib/kalkulacia/konfigurator/typy'
import type { NaplnenieModulu, OdkazyNaplnenia } from '@/lib/data/jadro/naplnenie/typy'
import { REGISTER_NAPLNENI } from '@/lib/data/jadro/naplnenie/register'
import { MODULY } from '@/lib/moduly'

/**
 * Konfigurátory 06 – 18, ktoré už majú naplnenie v registri (pribúdajú s definičnými balíkmi) – testy 01 – 05, ktoré
 * vymenúvajú konfigurátory s definíciou, nimi nerátajú napevno: `bezRegistra(kody)` = iba 01 – 05,
 * `registraVPoradi(okrem)` = kódy registra v poradí `lib/moduly`.
 */
export const KODY_REGISTRA: ReadonlySet<string> = new Set(REGISTER_NAPLNENI.map((n) => n.kod))
export const bezRegistra = (kody: readonly string[]): string[] => kody.filter((k) => !KODY_REGISTRA.has(k))
export const registraVPoradi = (okrem?: string): string[] => MODULY.filter((m) => KODY_REGISTRA.has(m.kod) && m.kod !== okrem).map((m) => m.kod)

export const NAZVY_TESTU = {
  zabradlie: 'Testovacie zábradlie A2',
  kotva: 'Testovacia kotva A2',
  jednotka: 'Testovacia jednotka A2',
  chybajuca: 'Neexistujúca položka A2',
  chybajuca01: 'Neexistuje A2',
  haciky: 'HÁČIKY',
  montaz: 'Montáž vnútornej jednotky (nástenná/kazetová)',
  pokladka01: 'Pokládka plávajúcej podlahy',
} as const

export const ODPORUCANIE_Z_03 = 'Test A2: v Zdravotechnike je niečo, čo tam nie je'

const cenaKat = (id: string | null): Cena => (id ? { druh: 'katalog', katalog: id } : { druh: 'ziadna' })

function dlazdica(id: string, nazov: string, cena: Cena, x: Partial<Dlazdica> = {}): Dlazdica {
  return {
    id,
    nazov,
    ikona: 'kladivo',
    mj: 'ks',
    sekcia: null,
    nazovHlavnej: 'Práca',
    mnozstvo: { druh: 'kusy', predvolene: '1' },
    cena,
    parametre: [],
    sucasti: [],
    nazovRiadku: [nazov],
    opakovanie: null,
    skupinaMiestnosti: null,
    odpocty: [],
    navrhMnozstva: null,
    novyVyskyt: {},
    ...x,
  }
}

function krok(id: string, sekcia: string, dlazdice: Dlazdica[], odporucania: Odporucanie[] = []): Krok {
  return { id, nazov: 'Veci', otazka: 'Čo sa bude robiť?', sekcia, dlazdice, detaily: null, odporucania, vlastnaPraca: false }
}

function definicia(modulKod: string, kroky: Krok[], rychleStarty: RychlyStart[] = [], x: Partial<DefiniciaKonfiguratora> = {}): DefiniciaKonfiguratora {
  return { format: 1, modulKod, texty: { vsetkyMiestnosti: 'celý byt', vlastneMnozstvo: 'vlastné množstvo', bezMiestnosti: 'bez miestnosti' }, kroky, rychleStarty, ...x }
}

/** Parameter s jednou voľbou (prepojenie potrebuje parameter s voľbami tu). */
const typ = { typ: 'info' as const, id: 'typ', nazov: 'Typ', podmienka: null, predvolena: null, volby: [{ id: 'a', nazov: 'A', kratko: null, nazovVRiadku: null, neutralna: false, znacky: [] }] }

const prepojenie = (modul: string, dlazdica: string, volby: Record<string, string>): Prepojenie => ({
  modul,
  dlazdica,
  podla: 'typ',
  parameter: 'typ',
  volby,
  inak: null,
  veta: 'Test A2: v inom konfigurátore niečo je',
  tlacidlo: '{volby} do tých istých miestností',
})

/** 08 Kovovýroba – krížové odkazy, nové položky (príklad, cena firmy), chýbajúce položky. */
export const NAPLNENIE_TEST_08: NaplnenieModulu = {
  kod: 'kovovyroba',
  definicia: (k: OdkazyNaplnenia) =>
    definicia(
      'kovovyroba',
      [
        krok(
          'veci',
          k.sekcia(NAZVY_TESTU.haciky) ?? 'Kovovýroba',
          [
            dlazdica('haciky', 'Háčiky', cenaKat(k.kat(NAZVY_TESTU.haciky))),
            dlazdica('zabradlie', 'Zábradlie', cenaKat(k.kat(NAZVY_TESTU.zabradlie))),
            dlazdica('kotva', 'Kotva', cenaKat(k.kat(` ${NAZVY_TESTU.kotva} `))),
            dlazdica('chyba', 'Chýbajúca', cenaKat(k.kat(NAZVY_TESTU.chybajuca))),
            dlazdica('cudzia', 'Z iného modulu', cenaKat(k.kat(NAZVY_TESTU.pokladka01, 'stavba-praca'))),
            dlazdica('cudziaNova', 'Nová z iného modulu', cenaKat(k.kat(NAZVY_TESTU.jednotka, 'klimatizacie'))),
            dlazdica('chyba01', 'Chýbajúca z 01', cenaKat(k.kat(NAZVY_TESTU.chybajuca01, 'stavba-praca'))),
          ],
          [
            { podmienka: { nie: { dlazdica: 'haciky' } }, text: 'Test A2: ku klimatizácii sa hodia háčiky', dlazdica: 'haciky', zKonfiguratora: { modul: 'klimatizacie', podmienka: { dlazdica: 'jednotka' } } },
            { podmienka: { nie: { dlazdica: 'zabradlie' } }, text: ODPORUCANIE_Z_03, dlazdica: 'zabradlie', zKonfiguratora: { modul: 'zdravotechnika', podmienka: { dlazdica: 'neexistuje' } } },
            { podmienka: { nie: { dlazdica: 'kotva' } }, text: 'Test A2: v Stavbe – práca sa kladie plávajúca podlaha', dlazdica: 'kotva', zKonfiguratora: { modul: 'stavba-praca', podmienka: { dlazdica: 'plavajuca' } } },
          ],
        ),
      ],
      [],
      { predajZCennika: true },
    ),
  novePolozky: [
    { nazov: NAZVY_TESTU.zabradlie, mj: 'bm', sekcia: 'Kovovýroba', cena: { druh: 'priklad', nakup: '150', predaj: '165' }, udaje: { popis: 'oceľ, prášková farba' } },
    { nazov: NAZVY_TESTU.kotva, mj: 'ks', sekcia: 'Kovovýroba', cena: { druh: 'firmy', nakup: '10', predaj: '13', zdrojPopis: 'ROZPOCET_VZOR_opraveny.xlsx, hárok Kovovýroba, riadok 99' } },
    // položka firmy s cenou: nezaloží sa znova a cena firmy sa neprepíše
    { nazov: NAZVY_TESTU.haciky, mj: 'ks', sekcia: 'Kovovýroba', cena: { druh: 'priklad', nakup: '1', predaj: '1.1' } },
  ],
  znackySablon: { Spálňa: ['spalna'] },
}

/** 17 Klimatizácie – prepojenia (sedí / nesedí), príklad existujúcej položke bez ceny, nová položka bez MJ. */
export const NAPLNENIE_TEST_17: NaplnenieModulu = {
  kod: 'klimatizacie',
  definicia: (k: OdkazyNaplnenia) =>
    definicia(
      'klimatizacie',
      [
        krok(
          'jednotky',
          'Klimatizácie – príslušenstvo a materiál',
          [
            dlazdica('jednotka', 'Jednotka', cenaKat(k.kat(NAZVY_TESTU.jednotka))),
            dlazdica('montaz', 'Montáž', cenaKat(k.kat(NAZVY_TESTU.montaz)), { sekcia: k.sekcia(NAZVY_TESTU.montaz) }),
            dlazdica('konzola', 'Konzola', { druh: 'ziadna' }, { mnozstvo: { druh: 'miestnosti', cleny: [{ id: 'plocha', velicina: 'podlaha', parameter: null, podmienka: null }], predvoleneMiestnosti: { druh: 'ziadne' }, odhadPriVlastnom: null }, parametre: [typ], prepojenie: prepojenie('kovovyroba', 'haciky', { x: 'a' }) }),
            dlazdica('podlahovka', 'Podlahovka', { druh: 'ziadna' }, { mnozstvo: { druh: 'miestnosti', cleny: [{ id: 'plocha', velicina: 'podlaha', parameter: null, podmienka: null }], predvoleneMiestnosti: { druh: 'ziadne' }, odhadPriVlastnom: null }, parametre: [typ], prepojenie: prepojenie('stavba-praca', 'plavajuca', { lam: 'a' }) }),
          ],
          [{ podmienka: { nie: { dlazdica: 'jednotka' } }, text: 'Test A2: ku háčikom sa hodí klimatizácia', dlazdica: 'jednotka', zKonfiguratora: { modul: 'kovovyroba', podmienka: { dlazdica: 'haciky' } } }],
        ),
      ],
      [
        { id: 'podlaKovu', nazov: 'Podľa kovovýroby', ikona: 'prepoj', vyskyty: [{ dlazdica: 'konzola', miestnosti: null, parametre: {}, mnozstvo: null, podlaPrepojenia: true }] },
        { id: 'jednotka', nazov: 'Jedna jednotka', ikona: 'klima', vyskyty: [{ dlazdica: 'jednotka', miestnosti: null, parametre: {}, mnozstvo: null }] },
      ],
    ),
  novePolozky: [{ nazov: NAZVY_TESTU.jednotka, mj: '', sekcia: 'Klimatizácie – príslušenstvo a materiál', cena: { druh: 'priklad', nakup: '100', predaj: '130' } }],
  priklady: { [NAZVY_TESTU.montaz]: { nakup: '60', predaj: '66' }, [NAZVY_TESTU.chybajuca]: { nakup: '1', predaj: '1' } },
  znackySablon: { ' spálňa ': ['spalna', 'klima'] },
}

/** 15 Čalúnenie – materiál z práce 01, ktorá nie je (`vynechaj` riadku vynechá skupinu). */
function definicia15(): DefiniciaKonfiguratora {
  return definicia('calunenie', [
    krok('material', 'Čalúnenie', [
      dlazdica('doprava', 'Doprava', { druh: 'ziadna' }),
      dlazdica('skupina', 'Materiál k práci', { druh: 'ziadna' }, {
        mnozstvo: { druh: 'zPrace', modul: 'stavba-praca', dlazdica: 'neexistujucaPraca', ak: null },
        sucasti: [{ id: 'm', nazov: 'Materiál', nazovRiadku: ['Materiál'], mj: 'ks', sekcia: null, cena: { druh: 'ziadna' }, mnozstvo: { druh: 'hlavne' }, zapnuta: true, upravitelna: false }],
      }),
    ]),
  ])
}

export const NAPLNENIE_TEST_15: NaplnenieModulu = {
  kod: 'calunenie',
  definicia: () => definicia15(),
  vynechaj: (def, cesty) => {
    const zle = new Set(cesty.flatMap((c) => /^kroky\.(\d+)\.dlazdice\.(\d+)\.mnozstvo/.exec(c)?.slice(1, 3).join('.') ?? []))
    return {
      definicia: { ...def, kroky: def.kroky.map((k, ki) => ({ ...k, dlazdice: k.dlazdice.filter((_, di) => !zle.has(`${ki}.${di}`)) })) },
      vynechane: def.kroky.flatMap((k, ki) => k.dlazdice.filter((_, di) => zle.has(`${ki}.${di}`)).map((d) => `materiál „${d.nazov}“ k práci konfigurátora 01`)),
    }
  },
}

/** 15 bez `vynechaj` – krížový odkaz, ktorý pomocník nepozná, zastaví naplnenie. */
export const NAPLNENIE_TEST_15_BEZ_VYNECHANIA: NaplnenieModulu = { kod: 'calunenie', definicia: () => definicia15() }

/** 16 Mobiliár – definícia s chybou v dátach (dve dlaždice „stol“). */
export const NAPLNENIE_TEST_16_ZLE: NaplnenieModulu = {
  kod: 'mobiliar',
  definicia: () => definicia('mobiliar', [krok('veci', 'Mobiliár', [dlazdica('stol', 'Stôl', { druh: 'ziadna' }), dlazdica('stol', 'Stôl 2', { druh: 'ziadna' })])]),
  novePolozky: [{ nazov: 'Testovací stôl A2', mj: 'ks', sekcia: 'Mobiliár', cena: { druh: 'priklad', nakup: '1', predaj: '1' } }],
}

/**
 * Odkazy s vymyslenými id (testy bez databázy): každý názov v každom module dostane stále id, `chybajuce` = názvy,
 * ktoré cenník „nemá“ (kat vráti null).
 */
export function odkazyTestu(chybajuce: readonly string[] = [NAZVY_TESTU.chybajuca, NAZVY_TESTU.chybajuca01]): OdkazyNaplnenia & { ids: Map<string, string> } {
  const ids = new Map<string, string>()
  return {
    ids,
    kat: (nazov, modul = '') => {
      if (chybajuce.includes(nazov.trim())) return null
      const k = `${modul}/${nazov.trim()}`
      if (!ids.has(k)) ids.set(k, `00000000-0000-4000-8000-${String(ids.size + 1).padStart(12, '0')}`)
      return ids.get(k) as string
    },
    sekcia: () => null,
    mj: () => null,
    definicie: {},
  }
}

/** Register testu: 17 pred 08 – poradie riadkov nerozhoduje (pomocník plní podľa čísel, odkazy vidia všetky). */
export const REGISTER_TESTU: readonly NaplnenieModulu[] = [NAPLNENIE_TEST_17, NAPLNENIE_TEST_08, NAPLNENIE_TEST_15]
