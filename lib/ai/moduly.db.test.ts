/**
 * AI vrstva v moduloch 2 – 18 nad testovacou DB so vzorovou zákazkou (API je vždy mock – žiadne skutočné volania):
 * návrhy cien iba so skutočným zdrojom (katalóg, história) alebo žiadne, kód produktu, zamietnutie a opakovaná
 * ponuka v inom module, kontrola súvislostí cez dva konfigurátory a cieľový príkaz v module s pevnými cenami.
 */
import { and, eq, inArray, sql } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { prihlas, zalozTestovacieho, type TestovaciPouzivatel } from '@/lib/auth/testy/pomocky'
import { COOKIE_AKTIVNEJ, hodnotaVolby } from '@/lib/data/jadro/aktivna'
import { nacitajVerziu, type NacitanaVerzia } from '@/lib/data/jadro/riadky'
import { SUBOR_VZORU, seedVzorovejZakazky } from '@/lib/data/jadro/seed'
import { VZOR_ZAKAZKA_ID, zalozZakazkuZoVzoruDb } from '@/lib/data/jadro/zakazky'
import { cookiesAplikacie, prihlasenyAko } from '@/lib/data/testy/poziadavka'
import { ulozDavku } from '@/lib/data/ukladanie'
import { db, zatvorDb } from '@/lib/db/klient'
import { aiNavrh, katalogCena, katalogPolozka, nastavenia, polozka } from '@/lib/db/schema'
import { vycistiDatabazu } from '@/lib/db/testy/pomocky'
import { pocetNaTlacidle, zoznamUpozorneni } from '@/lib/asistent/pohlad'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { MODULY } from '@/lib/moduly'
import { dotknuteEntity, novaPolozka, type Operacia } from '@/lib/operacie'
import { vytvorObchod } from '@/lib/store'
import { citajSubor } from '@/lib/testy/data'

import { cakajuceNavrhy, kontrolaModulu, navrhyCien, prikazPoradcu, skontrolujSuvislosti, zamietniNavrh } from './akcie'
import { nastavTransport } from './klient'
import { vytvorMock } from './mock'
import { vyhodnotSuvislosti } from './suvislosti'
import type { NavrhAi, VysledokNavrhovCien, VysledokSuvislosti } from './typy'

vi.mock('next/headers', async () => (await import('@/lib/data/testy/poziadavka')).nextHeaders)

const SANITA = 'baterie-sanita-obklad-dlazba-radiatory'
/** obsah správ ako text (JSON v texte správy bez úvodzoviek s lomkou) */
const text = (x: unknown) => JSON.stringify(x).replace(/\\"/g, '"')
let eva: TestovaciPouzivatel & { cookie: string }
let verziaId: string

async function stav(): Promise<NacitanaVerzia> {
  return (await nacitajVerziu(db(), verziaId)) as NacitanaVerzia
}

function polozkaModulu(s: NacitanaVerzia, kod: string, predmet: string) {
  const p = s.rozpocet.moduly.find((m) => m.kod === kod)?.polozky.find((x) => x.predmet === predmet)
  if (!p) throw new Error(`${kod}: ${predmet}`)
  return p
}

/** Ručná zmena (ako obchod: očakávané verzie podľa aktuálneho stavu). */
async function zmen(operacie: Operacia[]) {
  const s = await stav()
  const r = await ulozDavku({
    id: crypto.randomUUID(),
    verziaRozpoctuId: verziaId,
    operacie,
    ocakavaneVerzie: Object.fromEntries(dotknuteEntity(operacie).map((k) => [k, s.verzieRiadkov[k] ?? null])),
    zdroj: 'rucne',
    spatZnova: null,
    navrhId: null,
  })
  expect(r.ok).toBe(true)
}

async function prijmi(navrh: NavrhAi) {
  const s = await stav()
  const obchod = vytvorObchod({ rozpocet: s.rozpocet, verziaRozpoctuId: s.verzia.id, verzie: s.verzieRiadkov }, { ulozit: ulozDavku })
  expect(obchod.pridajNavrh({ id: navrh.id, zdroj: 'ai', nazov: navrh.nazov, operacie: navrh.operacie })).toEqual({ ok: true })
  expect(obchod.prijmiNavrh(navrh.id)).toEqual({ ok: true })
  await obchod.cakajNaUlozenie()
  expect(obchod.stav().ukladanie.stav).toBe('ulozene')
}

/** Dočasná katalógová položka s cenou (katalóg je spoločný pre celý súbor – po teste sa zmaže). */
async function sKatalogom<T>(polozkaKat: typeof katalogPolozka.$inferInsert, nakupMj: string, f: () => Promise<T>): Promise<T> {
  const [kp] = await db().insert(katalogPolozka).values(polozkaKat).returning()
  await db().insert(katalogCena).values({ katalogPolozkaId: kp!.id, platnostOd: '2026-06-01', nakupMj, zdroj: 'cennik', zdrojPopis: 'test' })
  try {
    return await f()
  } finally {
    await db().delete(katalogCena).where(eq(katalogCena.katalogPolozkaId, kp!.id))
    await db().delete(katalogPolozka).where(eq(katalogPolozka.id, kp!.id))
  }
}

beforeAll(async () => {
  await vycistiDatabazu()
  await db().execute(sql`insert into nastavenia (id) values (1) on conflict (id) do nothing`)
  const u = await zalozTestovacieho('rozpoctar')
  eva = { ...u, cookie: (await prihlas(u.email, u.heslo)).cookie }
  await seedVzorovejZakazky(db(), citajSubor(SUBOR_VZORU))
})

beforeEach(async () => {
  nastavTransport(undefined)
  await db().update(nastavenia).set({ aiZapnute: true, aiDennyLimitTokenov: null, aiDennyLimitNakladovUsd: null }).where(eq(nastavenia.id, 1))
  const z = await db().transaction((tx) => zalozZakazkuZoVzoruDb(tx, { nazov: 'Moduly AI' }, eva.id))
  verziaId = z.verziaId
  cookiesAplikacie().set(COOKIE_AKTIVNEJ, hodnotaVolby({ zakazkaId: z.zakazkaId, verziaId: null }))
  prihlasenyAko(eva.cookie)
})

afterAll(async () => {
  nastavTransport(undefined)
  await zatvorDb()
})

describe('návrhy cien v moduloch 2 – 18 (vzorová zákazka, katalóg zo vzoru, história = vzor)', () => {
  it.each([
    ['stavba-material', 46],
    ['elektroinstalacia', 1],
    [SANITA, 2],
    ['svietidla', 2],
    ['vstavany-nabytok', 6],
    // Klimatizácie: iba 6 položiek bez ceny – 30 položiek bez množstva s cenou nie je dôvod na návrh ceny (E5)
    ['klimatizacie', 6],
  ])('%s: %i položiek bez ceny – žiadna nemá v katalógu ani histórii ten istý predmet s cenou, cena sa nevymyslí', async (kod, pocet) => {
    const v = (await navrhyCien(kod as string)) as VysledokNavrhovCien
    expect(v.navrhy).toHaveLength(pocet as number)
    expect(v.navrhy.every((n) => n.stav === 'bezZdroja' && n.navrh === null && n.nakupMj === null && n.zdroj === null)).toBe(true)
    expect(v.ai).toEqual({ stav: 'nepouzite' })
    const s = await stav()
    expect(vypocitajZakazku(s.rozpocet).moduly[kod as string]?.bezCeny).toBe(pocet)
  })

  it('kód produktu: rovnaký výrobok s iným názvom v histórii zákaziek aj v katalógu (Vstavaný nábytok, BATÉRIA BLANCO AMBIS)', async () => {
    // iná zákazka s tou istou batériou pod iným názvom a s cenou (kód produktu ostáva v údajoch položky)
    const ina = await db().transaction((tx) => zalozZakazkuZoVzoruDb(tx, { nazov: 'Iná – kód produktu' }, eva.id))
    const sIna = (await nacitajVerziu(db(), ina.verziaId))!
    const ambisIna = polozkaModulu(sIna, 'vstavany-nabytok', 'BATÉRIA BLANCO AMBIS')
    expect(ambisIna.udaje.kodProduktu).toBe('523118')
    await db().update(polozka).set({ predmet: 'Drezová batéria Ambis nerez', nakupMj: '160' }).where(eq(polozka.id, ambisIna.id))

    const ambis = polozkaModulu(await stav(), 'vstavany-nabytok', 'BATÉRIA BLANCO AMBIS')
    const zHistorie = ((await navrhyCien('vstavany-nabytok')) as VysledokNavrhovCien).navrhy
    expect(zHistorie.filter((n) => n.stav === 'navrh').map((n) => n.polozkaId)).toEqual([ambis.id])
    expect(zHistorie.find((n) => n.polozkaId === ambis.id)).toMatchObject({ nakupMj: '160', zdroj: { typ: 'historia', popis: 'cena z 1 zákazky za 12 mesiacov' } })

    await sKatalogom({ nazov: 'Drezová batéria Ambis, nerez', mj: 'ks', kod: '523118', modulKod: 'drez-bateria-a-vybavenie-kuchyne' }, '149.9', async () => {
      const v = ((await navrhyCien('vstavany-nabytok')) as VysledokNavrhovCien).navrhy.find((n) => n.polozkaId === ambis.id)!
      // katalóg s cenou z obdobia má prednosť pred cenou z jednej zákazky; história ostáva alternatívou
      expect(v).toMatchObject({ stav: 'navrh', nakupMj: '149.9', zdroj: { typ: 'katalog', nazov: 'Drezová batéria Ambis, nerez' }, alternativy: [{ typ: 'historia' }] })
      // ostatné batérie, drezy a koše majú iný kód – bez zdroja
      const ostatne = ((await navrhyCien('vstavany-nabytok')) as VysledokNavrhovCien).navrhy.filter((n) => n.polozkaId !== ambis.id)
      expect(ostatne.every((n) => n.stav === 'bezZdroja')).toBe(true)
    })
    // zákazka s upravenou položkou by zmenila históriu ďalších testov
    await db().update(polozka).set({ predmet: 'BATÉRIA BLANCO AMBIS', nakupMj: null }).where(eq(polozka.id, ambisIna.id))
  })

  it('AI párovanie (mock) v Stavbe – materiál: položka bez MJ s množstvom cenu z inej MJ nedostane; model vidí množstvo a technické údaje', async () => {
    const m = vytvorMock([
      {
        ucel: 'navrh_ceny',
        obsahuje: '(kód pre nástroje: stavba-material)',
        kroky: [
          { nastroje: [{ nazov: 'hladaj_v_katalogu', vstup: { dotaz: 'lepidlo flexibilné' } }] },
          { nastroje: [{ nazov: 'navrhni_cenu', vstup: { polozkaId: '{{id:Lepidlo S-line LFLEX20 flex}}', zdrojId: 'K1' } }] },
          { text: 'Pre položky bez MJ som cenu nenavrhol.' },
        ],
      },
      { ucel: 'navrh_ceny', obsahuje: '(kód pre nástroje: vstavany-nabytok)', kroky: [{ text: 'Žiadny záznam nie je ten istý výrobok.' }] },
    ])
    nastavTransport(m)
    const v = (await navrhyCien('stavba-material', { sAi: true })) as VysledokNavrhovCien
    expect(v.ai).toEqual({ stav: 'ok' })
    expect(v.navrhy.every((n) => n.stav === 'bezZdroja')).toBe(true)
    // nástroj vrátil modelu chybu (cena z MJ „set“ pre položku bez MJ so 200 kusmi/kg sa nepoužila)
    const odpovede = text(m.volania.at(-1)!.params.messages)
    expect(odpovede).toContain('nemá MJ, ale má množstvo')
    const prva = text(m.volania[0]!.params.messages[0])
    expect(prva).toContain('Stavba – materiál')
    expect(prva).toContain('"mnozstvo":"200"')

    await navrhyCien('vstavany-nabytok', { sAi: true })
    const nabytok = text(m.volania.at(-1)!.params.messages[0])
    expect(nabytok).toContain('Vstavaný nábytok')
    expect(nabytok).toContain('"kodProduktu":"523118"')
    expect(nabytok).toContain('"blok":"02_ KUCHYNSKÁ LINKA VYBAVENIE"')
  })

  it('zamietnutie platí pre dvojicu položka + zdroj: v Batériách sa neponúkne znova, rovnaký zdroj sa ponúkne inej položke v Zdravotechnike', async () => {
    await sKatalogom({ nazov: 'Revízne dvierka', mj: 'ks', modulKod: SANITA }, '25', async () => {
      const s = await stav()
      const zdravo = s.rozpocet.moduly.find((x) => x.kod === 'zdravotechnika')!
      const nova = crypto.randomUUID()
      await zmen([{ typ: 'polozka.pridaj', modul: 'zdravotechnika', sekciaId: zdravo.sekcie[0]!.id, polozka: novaPolozka(nova, { predmet: 'Revízne dvierka', mj: 'ks', mnozstvo: '1' }) }])

      const dvierka = async (kod: string) => ((await navrhyCien(kod)) as VysledokNavrhovCien).navrhy.find((n) => n.predmet === 'Revízne dvierka')!
      const a = await dvierka(SANITA)
      expect(a).toMatchObject({ stav: 'navrh', nakupMj: '25', zdroj: { typ: 'katalog' } })
      expect(await zamietniNavrh(a.navrh!.id)).toEqual({ ok: true })
      expect(await dvierka(SANITA)).toMatchObject({ stav: 'bezZdroja', navrh: null })

      const b = await dvierka('zdravotechnika')
      expect(b).toMatchObject({ stav: 'navrh', polozkaId: nova, nakupMj: '25' })
      expect(b.zdroj).toEqual(a.zdroj)
      expect(b.navrh!.id).not.toBe(a.navrh!.id)
      expect((await cakajuceNavrhy('zdravotechnika')).map((n) => n.id)).toEqual([b.navrh!.id])
      expect((await cakajuceNavrhy(SANITA)).map((n) => n.id)).not.toContain(a.navrh!.id)
      const [zamietnuty] = await db().select({ stav: aiNavrh.stav }).from(aiNavrh).where(eq(aiNavrh.id, a.navrh!.id))
      expect(zamietnuty!.stav).toBe('zamietnuty')
    })
  })
})

describe('kontrola a súvislosti v moduloch 2 – 18', () => {
  it('počet kontroly modulu = počet na tlačidle asistenta v každom z 18 modulov (položka raz, súvislosti „!“)', async () => {
    const s = await stav()
    const vz = vypocitajZakazku(s.rozpocet)
    const pocty: Record<string, number> = {}
    for (const { kod } of MODULY) {
      const k = await kontrolaModulu(kod)
      if ('stav' in k) throw new Error(k.sprava)
      // tlačidlo v prehliadači: ten istý rozpočet, výsledok enginu celej zákazky, ceny mimo rozsahu zo servera
      const m = s.rozpocet.moduly.find((x) => x.kod === kod)!
      const v = vz.moduly[kod]!
      const tlacidlo = pocetNaTlacidle({
        upozornenia: zoznamUpozorneni(m, v, k.cenyMimoRozsahu),
        suvislosti: vyhodnotSuvislosti(s.rozpocet, kod, { vysledok: v, vysledokZakazky: vz }),
        navrhy: [],
      })
      expect(k.pocet, kod).toBe(tlacidlo)
      pocty[kod] = k.pocet
    }
    expect(pocty).toEqual({
      'stavba-praca': 5,
      'stavba-material': 46,
      zdravotechnika: 0,
      elektroinstalacia: 1,
      podlaha: 0,
      kamenarstvo: 0,
      okna: 0,
      kovovyroba: 0,
      [SANITA]: 8,
      svietidla: 2,
      dvere: 0,
      'drez-bateria-a-vybavenie-kuchyne': 0,
      'vstavany-nabytok': 6,
      elektrospotrebice: 0,
      calunenie: 0,
      mobiliar: 0,
      // 6 položiek je bez ceny aj bez množstva – rátajú sa raz (upozornení enginu je 42)
      klimatizacie: 36,
      'rezijne-naklady': 0,
    })
  })

  it('ceny mimo rozsahu: vzor sa neporovnáva so svojimi cenami v katalógu; kópia s cenou mimo histórie áno', async () => {
    cookiesAplikacie().set(COOKIE_AKTIVNEJ, hodnotaVolby({ zakazkaId: VZOR_ZAKAZKA_ID, verziaId: null }))
    for (const kod of ['elektroinstalacia', SANITA]) {
      const k = await kontrolaModulu(kod)
      if ('stav' in k) throw new Error(k.sprava)
      // predtým napr. „Rámček“ 1,53 € proti poslednému „Rámčeku“ vzoru 7,98 € (katalóg zo seedu vzoru)
      expect(k.cenyMimoRozsahu, kod).toEqual([])
    }
    // kópia vzoru (aktívna z beforeEach): história zákaziek = vzor; zjavne nízka cena sa nahlási
    cookiesAplikacie().set(COOKIE_AKTIVNEJ, hodnotaVolby({ zakazkaId: (await stav()).verzia.zakazkaId, verziaId: null }))
    const s = await stav()
    const ramcek = s.rozpocet.moduly.find((m) => m.kod === 'elektroinstalacia')!.polozky.find((p) => p.predmet === 'Rámček')!
    expect((await kontrolaModulu('elektroinstalacia')) as { cenyMimoRozsahu: unknown[] }).toMatchObject({ cenyMimoRozsahu: [] })
    await zmen([{ typ: 'polozka.uprav', modul: 'elektroinstalacia', id: ramcek.id, zmeny: { nakupMj: '0.1' } }])
    const k = await kontrolaModulu('elektroinstalacia')
    if ('stav' in k) throw new Error(k.sprava)
    expect(k.cenyMimoRozsahu).toEqual([expect.objectContaining({ polozkaId: ramcek.id, smer: 'nizka', rozsah: expect.objectContaining({ zdroj: 'historia' }) })])
  })

  it('Batérie a sanita: kontrola modulu bez falošného poplachu súvislostí; chýbajúci sifón → čakajúci návrh (opakovane ten istý)', async () => {
    const k = await kontrolaModulu(SANITA)
    if ('stav' in k) throw new Error(k.sprava)
    expect(k.suvislosti.map((x) => [x.stav, x.text])).toEqual([
      ['splnene', 'Umývadlo má batériu a sifón'],
      ['splnene', 'Sprchový kút má batériu a odtok'],
      ['splnene', 'Závesné WC má podomietkový modul a ovládacie tlačidlo'],
      ['splnene', 'Dlažba má pokládku'],
      ['splnene', 'Obklad má montáž'],
    ])
    expect(k.pocet).toBe(k.upozornenia.length)

    const s = await stav()
    await zmen([{ typ: 'polozka.odstran', modul: SANITA, id: polozkaModulu(s, SANITA, 'Polsifón nábytkový').id }])
    const a = (await skontrolujSuvislosti(SANITA)) as VysledokSuvislosti
    const umyvadlo = a.kontroly.find((x) => x.pravidlo === 'umyvadlo-bateria-sifon')!
    expect([umyvadlo.stav, umyvadlo.text, umyvadlo.navrh?.nazov]).toEqual(['chyba', 'Umývadlo nemá sifón', 'Pridať „Sifón umývadlový“'])
    const b = (await skontrolujSuvislosti(SANITA)) as VysledokSuvislosti
    expect(b.kontroly.find((x) => x.pravidlo === 'umyvadlo-bateria-sifon')!.navrh?.id).toBe(umyvadlo.navrh?.id)
    await prijmi(umyvadlo.navrh!)
    const po = (await skontrolujSuvislosti(SANITA)) as VysledokSuvislosti
    expect(po.kontroly.find((x) => x.pravidlo === 'umyvadlo-bateria-sifon')).toMatchObject({ stav: 'upozornenie', poznamka: 'Sifón nemá zadané množstvo.', navrh: null })
  })

  it('zamietnutý návrh „Pridať položku“ sa pri ďalšej kontrole ponúkne znova (pravidlo stále nie je splnené)', async () => {
    const s = await stav()
    await zmen([{ typ: 'polozka.odstran', modul: SANITA, id: polozkaModulu(s, SANITA, 'Tlačítko ovládacie').id }])
    const navrh = async () => ((await skontrolujSuvislosti(SANITA)) as VysledokSuvislosti).kontroly.find((x) => x.pravidlo === 'zavesne-wc-modul-tlacidlo')!.navrh!
    const a = await navrh()
    expect(a.nazov).toBe('Pridať „Ovládacie tlačidlo WC“')
    expect(await zamietniNavrh(a.id)).toEqual({ ok: true })
    const b = await navrh()
    expect(b.id).not.toBe(a.id)
    expect(b.nazov).toBe(a.nazov)
  })

  it('súvislosť cez dva konfigurátory: dvere bez osadenia v Stavbe – práca → chyba s poznámkou, bez návrhu a bez zápisu', async () => {
    const s = await stav()
    const osadenia = s.rozpocet.moduly.find((m) => m.kod === 'stavba-praca')!.polozky.filter((p) => p.predmet.startsWith('Osadenie') && p.predmet.includes('dverí'))
    expect(osadenia).toHaveLength(2)
    await zmen(osadenia.map((p) => ({ typ: 'polozka.odstran' as const, modul: 'stavba-praca', id: p.id })))
    const pocet = async () => (await db().select({ n: sql<number>`count(*)::int` }).from(aiNavrh).where(eq(aiNavrh.verziaId, verziaId)))[0]!.n
    const pred = await pocet()
    const v = (await skontrolujSuvislosti('dvere')) as VysledokSuvislosti
    expect(v.kontroly).toEqual([
      expect.objectContaining({
        pravidlo: 'dvere-zarubna-kovanie-osadenie',
        stav: 'chyba',
        text: 'Dvere nemajú osadenie',
        poznamka: 'Osadenie patrí do konfigurátora „Stavba – práca“ – doplňte položku tam.',
        navrh: null,
      }),
    ])
    expect(await pocet()).toBe(pred)
  })
})

describe('cieľové príkazy v moduloch 2 – 18 (bez AI)', () => {
  it('Batérie a sanita: cieľ predaja – odôvodnenie s pevnými cenami a sústredením; po prijatí presne 5 020,00 €', async () => {
    const v = await prikazPoradcu(SANITA, 'zaokrúhli predaj na 5 020 €')
    if (v.stav !== 'navrh') throw new Error(JSON.stringify(v))
    expect(v.ai).toBe(false)
    expect(v.odovodnenie.replace(/ /g, ' ')).toContain('28 položiek s pevnou cenou sa nemení. 6 položiek mimo súčtu sa nezapočítava.')
    await prijmi(v.navrh)
    expect(vypocitajZakazku((await stav()).rozpocet).moduly[SANITA]?.predaj.zaokruhlene).toBe('5020.00')
  })

  it('AI príkaz (mock) na cieľ v Batériách a sanite: k vysvetleniu modelu sa pridá pravdivé odôvodnenie enginu', async () => {
    nastavTransport(
      vytvorMock([
        {
          ucel: 'poradca',
          obsahuje: '(kód pre nástroje: baterie-sanita-obklad-dlazba-radiatory)',
          kroky: [
            { nastroje: [{ nazov: 'navrhni_zmenu_prirazky', vstup: { modul: SANITA, ciel: 'predaj', hodnota: '5020' } }] },
            { text: 'Upravil som prirážku modulu podľa cieľa.' },
          ],
        },
      ]),
    )
    const v = await prikazPoradcu(SANITA, 'chcem predaj kúpeľne okolo päťtisíc dvadsať')
    if (v.stav !== 'navrh') throw new Error(JSON.stringify(v))
    expect(v.ai).toBe(true)
    expect(v.odovodnenie.replace(/\u00a0/g, ' ')).toBe(
      'Upravil som prirážku modulu podľa cieľa. 28 položiek s pevnou cenou sa nemení. 6 položiek mimo súčtu sa nezapočítava. ' +
        'Prirážku modulu dedí iba 1 z 29 nacenených položiek – celý rozdiel sa premietne do jej ceny. ' +
        'Prirážka zdedených položiek sa prepočíta tak, aby predaj modulu vyšiel presne na 5 020,00 €. Zdroj: výpočtový engine.',
    )
    expect(v.riadky.find((r) => r.popis === 'predaj')).toMatchObject({ po: '5020.00' })
  })

  it('hlášky s ukážkovým príkazom otvoreného modulu (R56): prázdny a nerozpoznaný príkaz, bez AI aj s AI (mock)', async () => {
    expect(await prikazPoradcu('svietidla', '  ')).toEqual({ stav: 'nerozpoznany', sprava: 'Zadajte príkaz, napríklad „zaokrúhli predaj na 1 000 €“.' })
    expect(await prikazPoradcu('stavba-praca', '')).toEqual({ stav: 'nerozpoznany', sprava: 'Zadajte príkaz, napríklad „zaokrúhli predaj na 9 000 €“.' })
    // bez AI (Vitest nikdy nevolá API): cieľová ukážka funguje aj bez AI, ukážka pre AI (Podlaha) sa neponúkne
    expect(await prikazPoradcu('dvere', 'qwerty')).toMatchObject({ stav: 'nedostupne', sprava: expect.stringMatching(/ Príkaz sa nepodarilo rozpoznať\. Skúste napríklad „zvýš prirážku na 30 %“\.$/) })
    expect(await prikazPoradcu('kovovyroba', 'qwerty')).toMatchObject({ stav: 'nedostupne', sprava: expect.stringMatching(/ Skúste napríklad „zaokrúhli predaj na 550 €“\.$/) })
    expect(await prikazPoradcu('podlaha', 'qwerty')).toMatchObject({ stav: 'nedostupne', sprava: expect.stringMatching(/ Príkaz sa nepodarilo rozpoznať\.$/) })
    // AI bez návrhu a bez textu → R27 s ukážkou modulu
    nastavTransport(vytvorMock([{ ucel: 'poradca', kroky: [{ text: '' }] }]))
    expect(await prikazPoradcu('podlaha', 'qwerty')).toEqual({ stav: 'nerozpoznany', sprava: 'Príkaz sa nepodarilo rozpoznať. Skúste napríklad „pridaj položku Doprava“.' })
    expect(await prikazPoradcu('klimatizacie', 'qwerty')).toEqual({ stav: 'nerozpoznany', sprava: 'Príkaz sa nepodarilo rozpoznať. Skúste napríklad „zvýš prirážku na 15 %“.' })
    // ukážka mimo Stavby vytvorí návrh bez AI
    const v = await prikazPoradcu('klimatizacie', 'zvýš prirážku na 15 %')
    expect(v).toMatchObject({ stav: 'navrh', ai: false, riadky: [{ popis: 'prirážka', pred: '0.1', po: '0.15' }, { popis: 'predaj', pred: '0.00', po: '0.00' }] })
  })

  it('Podlaha a Klimatizácie: nedosiahnuteľný cieľ → pokojná chyba s dôvodom, návrh sa neuloží', async () => {
    const pocet = async () => (await db().select({ n: sql<number>`count(*)::int` }).from(aiNavrh).where(and(eq(aiNavrh.verziaId, verziaId), inArray(aiNavrh.typ, ['prikaz']))))[0]!.n
    expect(await prikazPoradcu('podlaha', 'predaj 1 000 €')).toMatchObject({ stav: 'chyba', sprava: expect.stringContaining('žiadna položka ju nededí') })
    expect(await prikazPoradcu('klimatizacie', 'zisk 500 €')).toMatchObject({ stav: 'chyba', sprava: expect.stringContaining('36 bez množstva') })
    expect(await pocet()).toBe(0)
  })
})
