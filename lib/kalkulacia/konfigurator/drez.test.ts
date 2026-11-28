/**
 * Konfigurátor 12 Drez, batéria a vybavenie kuchyne (docs/KONFIGURATOR-SVIETIDLA-KUCHYNA.md §4.4): definícia (overenie
 * bez chýb aj so zdrojmi 03 a 13, zod round-trip), zlatá sada na cent nad miestnosťami šablóny (`MIESTNOSTI_VZORU_01`
 * so značkami) – rýchle štarty, vzorová zákazka (kontrola Excelu 653,35 €), nerez a sprška –, odporúčania (odhady na
 * tlačidlách, podmienka nad 03) a hraničné prípady (bez miestností, zaniknutá kuchyňa, vypnutý riadok, vlastná voľba,
 * položka bez ceny, dva kusy). Ceny = snímka cenníka firmy (`inherit` × 1,2), 3 príklady.
 */
import { describe, expect, it } from 'vitest'
import { POLOZKY_12 } from '@/lib/data/jadro/definicie/drez'
import { definiciaSchema, katalogyDefinicie, overDefiniciu } from '@/lib/konfigurator/dynamicky/definicia'
import { vecTestu as vec, konfigTestu } from '@/lib/testy/cennik-modulu'
import { CENNIK_12, definicia12, prazdnyKonfig12, PRIRAZKA_12 } from '@/lib/testy/drez'
import { miestnostiSablony04 } from '@/lib/testy/elektroinstalacia'
import { idVyskytov } from '@/lib/testy/konfigurator'
import { definicia03, konfig03, vec as vec03 } from '@/lib/testy/zdravotechnika'
import type { Miestnost } from '../typy'
import { platiStav } from './generuj'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from './miestnosti'
import { odhadVolieb } from './odhad'
import type { DefiniciaKonfiguratora, KonfigModulu } from './typy'
import { pridajZoStartu, startZOdporucania } from './volby'

const def = definicia12()
const m = () => miestnostiSablony04()
const odhad = (k: KonfigModulu, mm: Miestnost[] = m()) => odhadVolieb({ definicia: def, konfig: k, miestnosti: mm, vypocet: { ...V }, zdroje: {}, prirazka: PRIRAZKA_12, sadzbaDph: '0.23' })
const start = (id: string, k = prazdnyKonfig12(), mm: Miestnost[] = m()) => pridajZoStartu(def, def.rychleStarty.find((s) => s.id === id)!, k, mm, V, idVyskytov('s'))
const riadky = (k: KonfigModulu, mm: Miestnost[] = m()) => odhad(k, mm).generovanie.riadky.map((r) => [r.predmet, r.mnozstvo, r.rezim])
const k12 = (dlazdice: Parameters<typeof konfigTestu>[1], x: Partial<KonfigModulu> = {}) => konfigTestu(prazdnyKonfig12(), dlazdice, x)
/** 13 s dlaždicou `linka` (stačí na overenie odporúčania – definícia 13 je balíka D4). */
const def13: DefiniciaKonfiguratora = { ...definicia03(), modulKod: 'vstavany-nabytok', kroky: [{ ...definicia03().kroky[2]!, dlazdice: [{ ...definicia03().kroky[2]!.dlazdice[0]!, id: 'linka' }] }] }

describe('definícia 12', () => {
  it('prejde overením bez chýb aj upozornení; so zdrojmi 03 a 13 tiež; bez 13 nesedí iba odporúčanie z linky', () => {
    expect(overDefiniciu(def)).toEqual({ ok: true, definicia: def })
    expect(overDefiniciu(def, { zdroje: { zdravotechnika: definicia03(), 'vstavany-nabytok': def13 } })).toEqual({ ok: true, definicia: def })
    const bez13 = overDefiniciu(def, { zdroje: { zdravotechnika: definicia03() } })
    expect(bez13.ok ? [] : bez13.chyby.map((c) => c.cesta)).toEqual(['kroky.0.odporucania.1.zKonfiguratora'])
  })

  it('zod round-trip cez JSON bez straty; položky cenníka: 3 firmy + 3 nové', () => {
    expect(definiciaSchema.parse(JSON.parse(JSON.stringify(def)))).toEqual(def)
    expect(katalogyDefinicie(def)).toHaveLength(6)
    expect(def.kroky.map((k) => [k.id, k.sekcia, k.dlazdice.map((x) => x.id)])).toEqual([['drez', 'Drez, batéria a vybavenie kuchyne', ['drez', 'bateria', 'kos']]])
  })
})

describe('zlatá sada 12 (§4.4) nad miestnosťami šablóny', () => {
  it('A štart „Kuchynský drez so všetkým“: 3 riadky do Kuchyne = 553,55 € (presne 553,548); B „Iba batéria“ 90,00 €', () => {
    const a = start('vsetko')
    expect(a.preskocene).toEqual([])
    const o = odhad(a.konfig)
    expect([o.pocetRiadkov, o.bezCeny, o.predaj.zaokruhlene, o.predaj.presne]).toEqual([3, 0, '553.55', '553.548'])
    expect(o.generovanie.riadky.map((r) => [r.predmet, r.mnozstvo, r.mj, r.rezim, r.sekcia])).toEqual([
      ['Drez s vaničkou vľavo – Kuchyňa', '1', 'ks', 'inherit', 'Drez, batéria a vybavenie kuchyne'],
      ['Drezová batéria stojanková páková – Kuchyňa', '1', 'ks', 'inherit', 'Drez, batéria a vybavenie kuchyne'],
      ['Košový systém s krytom – Kuchyňa', '1', 'ks', 'inherit', 'Drez, batéria a vybavenie kuchyne'],
    ])
    // údaje výrobku do ponuky (udajeDoRiadku) – ako ručné položky vzoru
    expect(o.generovanie.riadky[0]!.udaje).toEqual({ typ: 'BLANCO ZENAR XL 6 S', popis: 'silgranit/biela', rozmer: '1000 x 510', vyrobca: 'Blanco', kodProduktu: 'BLANCO ZENAR XL 6 S' })
    expect(o.generovanie.riadky[1]!.udaje).toEqual({ popis: 'chróm' })
    expect(odhad(start('bateria').konfig).predaj).toMatchObject({ zaokruhlene: '90.00', presne: '90' })
  })

  it('C vzorová zákazka (granit, batéria pod okno, kôš) = 653,35 € (presne 653,3472) = Excel hárok „Drez a bateria“ na cent', () => {
    const o = odhad(k12({ drez: [vec('d', { m2: 1 }, { typ: 'granit' })], bateria: [vec('b', { m2: 1 }, { typ: 'okno' })], kos: [vec('k', { m2: 1 })] }))
    expect([o.pocetRiadkov, o.predaj.zaokruhlene, o.predaj.presne]).toEqual([3, '653.35', '653.3472'])
    // Excel: (158,166 + 295,04 + 91,25) × 1,2 – všetko `inherit`, žiadna odchýlka
    expect(o.generovanie.riadky.map((r) => r.rezim)).toEqual(['inherit', 'inherit', 'inherit'])
    expect(o.generovanie.riadky.map((r) => r.predmet)).toEqual(['Drez s vaničkou vľavo – Kuchyňa', 'Vodovodná batéria pod okno – Kuchyňa', 'Košový systém s krytom – Kuchyňa'])
  })

  it('D nerez, so sprškou, kôš = 379,50 €; príklady nesú štítok (snímka `priklad`)', () => {
    const k = k12({ drez: [vec('d', { m2: 1 }, { typ: 'nerez' })], bateria: [vec('b', { m2: 1 }, { typ: 'sprska' })], kos: [vec('k', { m2: 1 })] })
    expect(odhad(k).predaj.zaokruhlene).toBe('379.50')
    expect(riadky(k)).toEqual([
      ['Drez nerezový jednodrez s odkvapom – Kuchyňa', '1', 'inherit'],
      ['Drezová batéria s vyťahovacou sprškou – Kuchyňa', '1', 'inherit'],
      ['Košový systém s krytom – Kuchyňa', '1', 'inherit'],
    ])
    expect(Object.values(odhad(k).generovanie.vyskyty).map((v) => v.sucasti[0]!.zdrojCeny)).toEqual(['priklad', 'priklad', 'cennik'])
  })
})

describe('odporúčania 12', () => {
  it('odhady na tlačidlách: zo 03 drez a batéria 444,05 €, z linky 13 drez, batéria a kôš 553,55 €, kôš k drezu 109,50 €', () => {
    const [z03, z13, kos] = def.kroky[0]!.odporucania
    const cena = (o: typeof z03, k = prazdnyKonfig12()) => odhad(pridajZoStartu(def, startZOdporucania(o!), k, m(), V, idVyskytov('o')).konfig).predaj.zaokruhlene
    expect(cena(z03)).toBe('444.05')
    expect(cena(z13)).toBe('553.55')
    expect(cena(kos)).toBe('109.50')
    expect(z03!.tlacidlo).toBe('Pridať drez a batériu')
  })

  it('kedy sa ukážu: zo 03 iba pri drezu v Zdravotechnike a bez drezu aj batérie tu; kôš iba pri drezu bez koša', () => {
    const [z03, , kos] = def.kroky[0]!.odporucania
    const d03 = definicia03()
    expect(platiStav(d03, konfig03({ drez: [vec03('x', { m2: 1 })] }), z03!.zKonfiguratora!.podmienka)).toBe(true)
    expect(platiStav(d03, konfig03({}), z03!.zKonfiguratora!.podmienka)).toBe(false)
    expect(platiStav(def, prazdnyKonfig12(), z03!.podmienka)).toBe(true)
    expect(platiStav(def, start('bateria').konfig, z03!.podmienka)).toBe(false)
    expect(platiStav(def, k12({ drez: [vec('d', { m2: 1 })] }), kos!.podmienka)).toBe(true)
    expect(platiStav(def, start('vsetko').konfig, kos!.podmienka)).toBe(false)
  })
})

describe('hraničné prípady 12 (§4.4)', () => {
  it('zákazka bez miestností: štart nie je stíšený, kusy pod „Inde“; zaniknutá kuchyňa → „Inde“ s vetou o odobratej miestnosti', () => {
    const a = start('vsetko', prazdnyKonfig12(), [])
    expect(a.preskocene).toEqual([])
    expect(riadky(a.konfig, []).map((r) => r[0])).toEqual(['Drez s vaničkou vľavo – Inde', 'Drezová batéria stojanková páková – Inde', 'Košový systém s krytom – Inde'])
    const bezKuchyne = m().filter((x) => x.nazov !== 'Kuchyňa')
    const g = odhad(k12({ drez: [vec('d', { m2: 1 })] }), bezKuchyne).generovanie
    expect(g.riadky.map((r) => [r.predmet, r.mnozstvo])).toEqual([['Drez s vaničkou vľavo – Inde', '1']])
    expect(g.vyskyty.d?.inde).toEqual({ kusy: '1', zOdobratych: '1' })
  })

  it('vypnutý riadok (batériu dodá klient) – vec ostane bez riadku; dva drezy = „Kuchyňa 2×“; položka bez ceny = riadok bez ceny', () => {
    const vypnuty = odhad(k12({ bateria: [vec('b', { m2: 1 }, {}, 0, { sucasti: { bateria: { zapnuta: false } } })] }))
    expect([vypnuty.pocetRiadkov, vypnuty.generovanie.vyskyty.b?.mnozstvo]).toEqual([0, '1'])
    expect(riadky(k12({ drez: [vec('d', { m2: 2 })] }))).toEqual([['Drez s vaničkou vľavo – Kuchyňa 2×', '2', 'inherit']])
    const bezCeny = odhad(k12({ kos: [vec('k', { m2: 1 })] }, { ceny: { ...CENNIK_12.snimka(), [CENNIK_12.idPolozky(POLOZKY_12.kos)]: { nakupMj: null, cennikovaCena: null, rabat: null, platnostOd: null, priklad: false } } }))
    expect([bezCeny.pocetRiadkov, bezCeny.bezCeny, bezCeny.predaj.zaokruhlene]).toEqual([1, 1, '0.00'])
  })

  it('vlastná voľba „Franke Maris“ 260 € – cena pod kľúčom voľby, riadok s jej názvom', () => {
    const X = 'x-11111111-2222-4333-8444-555555555555'
    const k = k12(
      { drez: [vec('d', { m2: 1 }, { typ: X })] },
      {
        vlastneVolby: { 'drez.typ': [{ id: X, nazov: 'Franke Maris', kratko: null, nazovVRiadku: null, neutralna: false, znacky: [], katalog: null, rozmer: null }] },
        prepisyCien: { [`drez.typ.${X}`]: { predajMj: '260', nakupMj: '216.6667' } },
      },
    )
    const o = odhad(k)
    expect([o.generovanie.riadky.map((r) => [r.predmet, r.katalogPolozkaId]), o.predaj.zaokruhlene]).toEqual([[['Franke Maris – Kuchyňa', null]], '260.00'])
    expect(o.generovanie.vyskyty.d?.sucasti[0]).toMatchObject({ klucCeny: `drez.typ.${X}`, zdrojCeny: 'vlastna' })
  })
})
