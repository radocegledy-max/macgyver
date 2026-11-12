/**
 * Strážny test (ANALYZA R40, PROMPT bod 5): objekt pre klienta, jeho JSON, HTML náhľadu (ClientPreview) ani HTML
 * šablóny PDF neobsahujú žiadnu nákupnú cenu, náklad, zisk, prirážku, maržu ani rabat vzorovej zákazky – ani
 * formátované („7 411,32 €“, „20,0 %“), ani surové („7411.31936“). Text PDF stráži integračný test lib/export/pdf.
 *
 * Ako sa vyhýba náhodným zhodám: zakázané sú iba podoby nákupných hodnôt, ktoré sa nezhodujú so žiadnou podobou
 * predajnej hodnoty z enginu (lib/testy/strazca.ts) – napr. pri prirážke 0 % je nákup rovný predaju a taká cena
 * je predajná. Hľadá sa s hranicami čísel. Krátke celé čísla (do 3 číslic) stráži kontrola kľúčov a hodnôt JSON.
 *
 * Ďalšie údaje položky (R54: miestnosť, výrobca, popis …) klient vidí. Sú to texty z hárku a čísla miestností
 * („1.02“) sa náhodou zhodujú s podobou nákupu inej položky – pred hľadaním zakázaných podôb sa preto vyreže celý
 * „popis hodnota“ (`bezUdajov`). Že v údajoch nie je nič iné než vyplnené polia z hárku, overuje test zvlášť a test
 * s položkou, ktorá má dodávateľa, internú poznámku, nákup, prirážku aj interné kľúče `udaje` vyplnené
 * rozpoznateľnými reťazcami.
 */
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, expectTypeOf, it, vi } from 'vitest'
import { htmlPonuky } from '@/lib/export/pdf/sablona'
import type { Rozpocet } from '@/lib/kalkulacia'
import { cislo, d } from '@/lib/kalkulacia/desatinne'
import { POLIA_UDAJOV, popisPola } from '@/lib/konfigurator/udaje'
import { INTERNE_TEXTY, podkladyStraze, TEXTY_VZORU, vzorZExcelu } from '@/lib/testy/ponuka'
import {
  bezUdajov,
  ciselneListy,
  klucePonuky,
  najdiZakazane,
  nakupneHodnoty,
  normalizujText,
  povolenePodoby,
  textHtml,
  textyUdajov,
} from '@/lib/testy/strazca'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import type { ModulPreKlienta, ObsahModulu, PonukaPreKlienta } from './typy'

vi.mock('@/lib/klient/akcie', () => ({ nahladModuluPreKlienta: vi.fn() }))
const { ClientPreview } = await import('@/components/modul/ClientPreview')

/** Všetky kľúče objektu do hĺbky (typová úroveň). */
type Kluce<T> = T extends readonly (infer U)[] ? Kluce<U> : T extends object ? { [K in keyof T]: K | Kluce<T[K]> }[keyof T] : never
type ZakazaneKluce =
  | `${string}nakup${string}`
  | `${string}Nakup${string}`
  | `${string}naklad${string}`
  | `${string}prirazk${string}`
  | `${string}Prirazk${string}`
  | `${string}marz${string}`
  | `${string}zisk${string}`
  | `${string}rezim${string}`
  | `${string}cennik${string}`
  | `${string}rabat${string}`
  | `${string}dodavatel${string}`
  | `${string}interna${string}`

const POVOLENE_KLUCE = new Set([
  ...['hlavicka', 'prenesenieDanovejPovinnosti', 'zhrnutie', 'moduly', 'firma', 'nazov', 'adresa', 'ico', 'dic', 'icDph', 'logo', 'typ', 'base64'],
  ...['klient', 'cisloPonuky', 'datum', 'platnostDo', 'zakazka', 'verzia', 'spoluBezRezie', 'zaokruhlenieModulov', 'rezia'],
  ...['zaokruhlenieCelku', 'sumy', 'zaklad', 'sadzbaDph', 'dph', 'sDph', 'cislo', 'kod', 'skupina', 'suma', 'sekcie', 'spolu'],
  ...['polozky', 'predmet', 'mnozstvo', 'mj', 'cenaMj', 'vykres', 'poznamka', 'poznamky', 'termin', 'splatky', 'podiel', 'udalost'],
  ...['udaje', 'pole', 'popis', 'hodnota'],
  ...['platnostDni', 'texty', 'uvod', 'zaver'],
  'upozornenia',
])
const ZAKAZANE_SLOVA = /nakup|naklad|prirazk|marz|zisk|rezim|cennik|rabat|dodavatel|interna/i

const P = await podkladyStraze()
const json = JSON.stringify({ ponuka: P.ponuka, nahlady: P.nahlady })
/** JSON bez ďalších údajov položiek (tie overuje test „ďalšie údaje …“) – pre kontrolu číselných hodnôt. */
const bezUdajovJson = (o: unknown) => JSON.stringify(o, (k, v: unknown) => (k === 'udaje' ? undefined : v))
const UDAJE = textyUdajov([...P.ponuka.moduly, ...P.nahlady])

describe('strážca: objekt pre klienta nemá nákupné údaje', () => {
  it('typy nemajú žiadne pole pre nákup, náklad, prirážku, maržu, zisk, režim, cenník, rabat, dodávateľa ani internú poznámku', () => {
    expectTypeOf<Extract<Kluce<PonukaPreKlienta>, ZakazaneKluce>>().toEqualTypeOf<never>()
    expectTypeOf<Extract<Kluce<ModulPreKlienta>, ZakazaneKluce>>().toEqualTypeOf<never>()
  })

  it('serializovaný objekt má iba povolené kľúče', () => {
    const kluce = klucePonuky(JSON.parse(JSON.stringify([P.ponuka, ...P.nahlady])))
    expect([...kluce].filter((k) => !POVOLENE_KLUCE.has(k))).toEqual([])
    expect([...kluce].filter((k) => ZAKAZANE_SLOVA.test(k))).toEqual([])
  })

  it('stráž je citlivá: zakázaných podôb je dosť a podstrčená nákupná cena sa nájde', () => {
    expect(P.zakazane.length).toBeGreaterThan(1000)
    const nakupStavby = '7 411,32 €'
    expect(P.zakazane.some((z) => z.podoba === nakupStavby)).toBe(true)
    expect(najdiZakazane(`Spolu ${nakupStavby.replace(' ', ' ')}`, P.zakazane).map((z) => z.podoba)).toContain(nakupStavby)
    // hranica čísla: „411,32 €“ nie je zhoda vo vnútri „7 411,32 €“ a „1,2“ nie je vo „21,2“
    expect(najdiZakazane('17 411,32 €', P.zakazane).map((z) => z.podoba)).not.toContain(nakupStavby)
    // nákup / MJ v ponuke namiesto predajnej ceny: v texte („22,98 €“, „22.98“) aj medzi číselnými hodnotami
    const podstrcene = JSON.parse(JSON.stringify(P.ponuka)) as PonukaPreKlienta
    const r = podstrcene.moduly[0]?.sekcie[1]?.polozky.find((x) => x.predmet === 'Montáž sádrokartónových stien')
    expect(r?.cenaMj).toBe('27.576')
    if (r) r.cenaMj = '22.98'
    expect(najdiZakazane(JSON.stringify(podstrcene), P.zakazane).map((z) => z.podoba)).toContain('22.98')
    expect(najdiZakazane(textHtml(htmlPonuky(podstrcene, null)), P.zakazane).map((z) => z.podoba)).toContain('22,98 €')
  })

  it('JSON: žiadna číselná hodnota nie je nákupná (ak nie je zároveň predajná) a žiadna zakázaná podoba v texte', () => {
    const v = vypocitajZakazku(P.rozpocet)
    const povolene = povolenePodoby(P.rozpocet, v, [P.ponuka.zhrnutie?.zaokruhlenieModulov ?? '0'])
    const nakupne = new Set(nakupneHodnoty(P.rozpocet, v).map((h) => cislo(d(h.x))).filter((x) => !povolene.has(x)))
    expect(nakupne.size).toBeGreaterThan(300)
    const jsonBezUdajov = bezUdajovJson({ ponuka: P.ponuka, nahlady: P.nahlady })
    expect(ciselneListy(JSON.parse(jsonBezUdajov)).filter((x) => nakupne.has(x))).toEqual([])
    expect(najdiZakazane(jsonBezUdajov, P.zakazane).map((z) => `${z.podoba} (${z.popis})`)).toEqual([])
    for (const t of INTERNE_TEXTY) expect(json, t).not.toContain(t)
  })

  it('ďalšie údaje položky: iba vyplnené polia z hárku s hodnotou z položky, nič iné z `udaje` (R54)', () => {
    const r = P.rozpocet
    const moduly: ObsahModulu[] = [...P.ponuka.moduly, ...P.nahlady]
    let pocet = 0
    for (const m of moduly) {
      const polozky = r.moduly.find((x) => x.kod === m.kod)?.polozky ?? []
      for (const riadok of m.sekcie.flatMap((s) => s.polozky)) {
        expect(new Set(riadok.udaje.map((u) => u.pole)).size, `${m.kod}/${riadok.predmet}`).toBe(riadok.udaje.length)
        for (const u of riadok.udaje) {
          pocet++
          expect(Object.keys(u)).toEqual(['pole', 'popis', 'hodnota'])
          expect(POLIA_UDAJOV, `${m.kod}/${riadok.predmet}`).toContain(u.pole)
          expect(u.popis).toBe(popisPola(m.kod, u.pole))
          const zdroj = polozky.filter((p) => p.predmet === riadok.predmet && p.udaje[u.pole]?.trim() === u.hodnota)
          expect(zdroj.length, `${m.kod}/${riadok.predmet}/${u.pole}`).toBeGreaterThan(0)
        }
      }
    }
    expect(pocet).toBeGreaterThan(500)
    // interné kľúče vzoru (výrazy z Excelu) sú v rozpočte vyplnené – do objektu nejdú
    const vyrazy = r.moduly.flatMap((m) => m.polozky.flatMap((p) => ['nakupVyraz', 'predajVyraz', 'mnozstvoVyraz'].flatMap((k) => p.udaje[k] ?? [])))
    expect(vyrazy.length).toBeGreaterThan(0)
    for (const v of vyrazy) expect(json, v).not.toContain(JSON.stringify(v).slice(1, -1))
  })

  it('HTML šablóny PDF: žiadna nákupná hodnota ani interný text', () => {
    const html = htmlPonuky(P.ponuka, null)
    const text = textHtml(html)
    expect(text).toContain('66 131,21 €'.replace(/ /g, ' '))
    expect(normalizujText(text)).toContain('Dlažba Miestnosť 1.02 · Výrobca RAKO · Rozmer (mm) 600 x 600 · Kód produktu DAK63793')
    expect(najdiZakazane(bezUdajov(text, UDAJE), P.zakazane).map((z) => `${z.podoba} (${z.popis})`)).toEqual([])
    for (const t of INTERNE_TEXTY) expect(text, t).not.toContain(t)
    expect(text).not.toMatch(/nákup|prirážk|zisk|marž|rabat|interné upozornenie/i)
    // texty ponuky z Nastavení: úvod za hlavičkou (pred Zhrnutím), záver za súčtami Zhrnutia; riadky ostávajú
    const uvod = html.indexOf('data-text="uvodny"')
    const zaver = html.indexOf('data-text="zaverecny"')
    expect(uvod).toBeGreaterThan(html.indexOf('class="titul"'))
    expect(uvod).toBeLessThan(html.indexOf('id="zhrnutie"'))
    expect(zaver).toBeGreaterThan(html.indexOf('class="sucty"'))
    expect(zaver).toBeLessThan(html.indexOf('class="modul'))
    expect(html).toContain(`${TEXTY_VZORU.uvod.split('\n')[0]}\n`)
    expect(normalizujText(text)).toContain(normalizujText(TEXTY_VZORU.zaver.replace('\n', ' ')))
    // ponuka jedného modulu: záver za modulom; bez textov nič (rozloženie ostáva)
    const jeden = htmlPonuky({ ...P.ponuka, zhrnutie: null, moduly: P.ponuka.moduly.slice(0, 1) }, null)
    expect(jeden.indexOf('data-text="zaverecny"')).toBeGreaterThan(jeden.indexOf('Platobné podmienky'))
    expect(htmlPonuky({ ...P.ponuka, texty: { uvod: '', zaver: ' ' } }, null)).not.toContain('text-ponuky ')
  })

  it('HTML náhľadu pre klienta (ClientPreview) všetkých 18 modulov: žiadna nákupná hodnota ani interný text', () => {
    for (const m of P.nahlady) {
      const text = textHtml(renderToStaticMarkup(<ClientPreview modul={m} />))
      expect(najdiZakazane(bezUdajov(text, UDAJE), P.zakazane).map((z) => `${m.kod}: ${z.podoba} (${z.popis})`)).toEqual([])
      for (const t of INTERNE_TEXTY) expect(text, `${m.kod}: ${t}`).not.toContain(t)
      expect(text, m.kod).not.toMatch(/nákup|prirážk|zisk|marž|rabat/i)
    }
  })
})

/** Interné hodnoty podstrčenej položky – nesmú sa objaviť nikde (objekt, JSON, HTML náhľadu ani PDF). */
const INTERNE_ZNACKY = {
  dodavatel: 'DodavatelZnackaQX',
  internaPoznamka: 'InternaZnackaQX',
  cislo: 'CisloZnackaQX',
  blok: 'BlokZnackaQX',
  mnozstvoVyraz: '=MnozstvoZnackaQX*2',
  nakupVyraz: '=NakupZnackaQX+1',
  predajVyraz: '=PredajZnackaQX+1',
  nezname: 'NeznamyKlucZnackaQX',
} as const

/** Ďalšie údaje podstrčenej položky – klient ich vidieť má (všetkých 8 polí, aj mimo hárku Podlahy). */
const VIDITELNE_UDAJE = {
  miestnost: 'MiestnostQX 2.07',
  vyrobca: 'VyrobcaQX',
  popis: 'PopisQX prvý riadok\nPopisQX druhý riadok',
  typ: 'TypQX',
  orientacia: 'OrientaciaQX',
  rozmer: 'RozmerQX 600 x 1200',
  kodProduktu: `KodQX-${'A1B2C3'.repeat(12)}`,
  profesia: 'ProfesiaQX',
} as const

const vzor = await vzorZExcelu()
/** Vzorová zákazka, v ktorej má prvá položka Podlahy podstrčené interné hodnoty aj všetky ďalšie údaje. */
const soZnackami: Rozpocet = {
  ...vzor,
  moduly: vzor.moduly.map((m) =>
    m.kod !== 'podlaha'
      ? m
      : {
          ...m,
          polozky: m.polozky.map((p, i) =>
            i !== 0
              ? p
              : {
                  ...p,
                  dodavatel: INTERNE_ZNACKY.dodavatel,
                  internaPoznamka: INTERNE_ZNACKY.internaPoznamka,
                  nakupMj: '987.6543',
                  rezim: 'own' as const,
                  vlastnaPrirazka: '0.4321',
                  udaje: {
                    ...VIDITELNE_UDAJE,
                    cislo: INTERNE_ZNACKY.cislo,
                    blok: INTERNE_ZNACKY.blok,
                    mnozstvoVyraz: INTERNE_ZNACKY.mnozstvoVyraz,
                    nakupVyraz: INTERNE_ZNACKY.nakupVyraz,
                    predajVyraz: INTERNE_ZNACKY.predajVyraz,
                    tajne: INTERNE_ZNACKY.nezname,
                  },
                },
          ),
        },
  ),
}
const Q = await podkladyStraze(soZnackami)
const nahlad = Q.nahlady.find((m) => m.kod === 'podlaha') as ModulPreKlienta
const polozka = nahlad.sekcie[0]?.polozky[0]
const UDAJE_Q = textyUdajov([...Q.ponuka.moduly, ...Q.nahlady])
const KRATKE =
  'Miestnosť MiestnostQX 2.07 · Výrobca VyrobcaQX · Rozmer (mm) RozmerQX 600 x 1200 · ' +
  `Kód produktu ${VIDITELNE_UDAJE.kodProduktu} · Typ TypQX · Orientácia OrientaciaQX · Profesia ProfesiaQX`
const POPIS = 'Materiál / popis PopisQX prvý riadok PopisQX druhý riadok'

describe('strážca: položka so všetkými internými poľami vyplnenými rozpoznateľnými reťazcami', () => {
  const vystupy = () => {
    const html = {
      nahlad: renderToStaticMarkup(<ClientPreview modul={nahlad} />),
      pdfModulu: htmlPonuky({ ...Q.ponuka, zhrnutie: null, moduly: Q.ponuka.moduly.filter((m) => m.kod === 'podlaha') }, null),
      pdfPonuky: htmlPonuky(Q.ponuka, null),
    }
    return { json: JSON.stringify({ ponuka: Q.ponuka, nahlady: Q.nahlady }), ...html }
  }

  it('objekt: údaje sú presne vyplnené polia v poradí hárku (polia mimo hárku za nimi), nič iné', () => {
    expect(polozka?.predmet).toBe(vzor.moduly.find((m) => m.kod === 'podlaha')?.polozky[0]?.predmet)
    expect(polozka?.udaje).toEqual([
      { pole: 'miestnost', popis: 'Miestnosť', hodnota: VIDITELNE_UDAJE.miestnost },
      { pole: 'vyrobca', popis: 'Výrobca', hodnota: VIDITELNE_UDAJE.vyrobca },
      { pole: 'popis', popis: 'Materiál / popis', hodnota: VIDITELNE_UDAJE.popis },
      { pole: 'rozmer', popis: 'Rozmer (mm)', hodnota: VIDITELNE_UDAJE.rozmer },
      { pole: 'kodProduktu', popis: 'Kód produktu', hodnota: VIDITELNE_UDAJE.kodProduktu },
      { pole: 'typ', popis: 'Typ', hodnota: VIDITELNE_UDAJE.typ },
      { pole: 'orientacia', popis: 'Orientácia', hodnota: VIDITELNE_UDAJE.orientacia },
      { pole: 'profesia', popis: 'Profesia', hodnota: VIDITELNE_UDAJE.profesia },
    ])
    expect(Object.keys(polozka ?? {}).sort()).toEqual(['cenaMj', 'cislo', 'mj', 'mnozstvo', 'poznamka', 'predmet', 'spolu', 'udaje', 'vykres'])
  })

  it('JSON, HTML náhľadu aj HTML PDF (modul aj celá ponuka): údaje áno; dodávateľ, interná poznámka, interné kľúče ani nákup nie', () => {
    const v = vystupy()
    // podstrčený nákup a prirážka sú medzi zakázanými podobami (stráž by ich našla)
    expect(Q.zakazane.some((z) => z.podoba.startsWith('987,65'))).toBe(true)
    expect(Q.zakazane.some((z) => z.podoba === '43,21 %')).toBe(true)
    for (const [kde, obsah] of Object.entries(v)) {
      for (const znacka of Object.values(INTERNE_ZNACKY)) expect(obsah, `${kde}: ${znacka}`).not.toContain(znacka.replace(/^=/, ''))
      const text = kde === 'json' ? obsah : textHtml(obsah)
      const zakazane = najdiZakazane(kde === 'json' ? bezUdajovJson(JSON.parse(obsah)) : bezUdajov(text, UDAJE_Q), Q.zakazane)
      expect(zakazane.map((z) => `${kde}: ${z.podoba} (${z.popis})`)).toEqual([])
      if (kde === 'json') continue
      expect(normalizujText(text), kde).toContain(`${polozka?.predmet} ${KRATKE} ${POPIS}`)
      expect(text, kde).not.toMatch(/nákup|prirážk|zisk|marž|rabat/i)
    }
    // popis ostáva viacriadkový (CSS pre-line), nič sa neoreže
    expect(v.nahlad).toContain('PopisQX prvý riadok\nPopisQX druhý riadok')
    expect(v.pdfModulu).toContain('PopisQX prvý riadok\nPopisQX druhý riadok')
  })
})
