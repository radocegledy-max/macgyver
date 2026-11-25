/**
 * Integračné testy AI vrstvy nad testovacou DB (API je vždy mock – žiadne skutočné volania):
 * príkaz poradcu a zlatý test 9 000 €, návrh ceny zapísaný až po prijatí, kontrola súvislostí, limity, vypnutie,
 * výpadok, súkromie, záznam spotreby, sprievodca a použitie plánu jednou dávkou, import ponuky z PDF.
 */
import { and, eq, sql } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { prihlas, zalozTestovacieho, type TestovaciPouzivatel } from '@/lib/auth/testy/pomocky'
import { COOKIE_AKTIVNEJ, hodnotaVolby } from '@/lib/data/jadro/aktivna'
import { nacitajVerziu, type NacitanaVerzia } from '@/lib/data/jadro/riadky'
import { SUBOR_VZORU, seedVzorovejZakazky } from '@/lib/data/jadro/seed'
import { zalozZakazkuZoVzoruDb } from '@/lib/data/jadro/zakazky'
import { cookiesAplikacie, prihlasenyAko } from '@/lib/data/testy/poziadavka'
import { ulozDavku } from '@/lib/data/ukladanie'
import { db, zatvorDb } from '@/lib/db/klient'
import { aiNavrh, aiSpotreba, auditLog, katalogCena, katalogPolozka, nastavenia, polozka, ulozenaDavka, zakazka } from '@/lib/db/schema'
import { vycistiDatabazu } from '@/lib/db/testy/pomocky'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { vytvorObchod } from '@/lib/store'
import { citajSubor } from '@/lib/testy/data'

import { cakajuceNavrhy, kontrolaModulu, navrhyCien, pouziPlan, prikazPoradcu, skontrolujSuvislosti, stavAi, zamietniNavrh } from './akcie'
import { nastavTransport } from './klient'
import { mockZoSuboru, vytvorMock, type ScenarMocku } from './mock'
import { importujPonuku } from './generovanie'
import { kontextAktivnejZakazky, kontextBezZakazky } from './poziadavka'
import { planSprievodcu } from './sprievodca'
import type { NavrhAi, VysledokNavrhovCien, VysledokSuvislosti } from './typy'

vi.mock('next/headers', async () => (await import('@/lib/data/testy/poziadavka')).nextHeaders)

let eva: TestovaciPouzivatel & { cookie: string }
let citatel: TestovaciPouzivatel & { cookie: string }
let zakazkaId: string
let verziaId: string

const VIES_KLIENTA = { stav: 'platne' as const, icDph: 'SK2021415926', kedy: '2026-11-24T10:00:00.000Z', nazov: 'MRKVIČKA STAVBY s. r. o.', adresa: 'Poľná 7\n821 04 Bratislava' }
const KLIENT = {
  meno: 'Jozef Mrkvička',
  adresa: 'Hlavná 12, Bratislava',
  email: 'jozef.mrkvicka@example.sk',
  telefon: '+421 900 123 456',
  poznamka: '',
  // firemný odberateľ (kolo k9): IČO, DIČ, IČ DPH a výsledok VIES – modelu nejdú rovnako ako meno a kontakt
  ico: '31415926',
  dic: '2021415926',
  icDph: 'SK2021415926',
  vies: VIES_KLIENTA,
}
const NAZOV = 'Byt Mrkvička Hlavná'

async function pouzivatel(rola: 'rozpoctar' | 'citatel') {
  const u = await zalozTestovacieho(rola)
  return { ...u, cookie: (await prihlas(u.email, u.heslo)).cookie }
}

async function stav(): Promise<NacitanaVerzia> {
  return (await nacitajVerziu(db(), verziaId)) as NacitanaVerzia
}

function mock(scenare: ScenarMocku[]) {
  const m = vytvorMock(scenare)
  nastavTransport(m)
  return m
}

const predajModulu = (s: NacitanaVerzia, kod = 'stavba-praca') => vypocitajZakazku(s.rozpocet).moduly[kod]!.predaj.zaokruhlene
const polozkaPodla = (s: NacitanaVerzia, predmet: string) => s.rozpocet.moduly.flatMap((m) => m.polozky).find((p) => p.predmet.startsWith(predmet))!

/** Prijatie návrhu cez obchod na klientovi (ako UI): pridajNavrh → prijmiNavrh → uloženie dávky so zdrojom ai. */
async function prijmiCezObchod(navrh: NavrhAi) {
  const s = await stav()
  const obchod = vytvorObchod({ rozpocet: s.rozpocet, verziaRozpoctuId: s.verzia.id, verzie: s.verzieRiadkov }, { ulozit: ulozDavku })
  expect(obchod.pridajNavrh({ id: navrh.id, zdroj: 'ai', nazov: navrh.nazov, operacie: navrh.operacie })).toEqual({ ok: true })
  expect(obchod.prijmiNavrh(navrh.id)).toEqual({ ok: true })
  await obchod.cakajNaUlozenie()
  expect(obchod.stav().ukladanie.stav).toBe('ulozene')
}

beforeAll(async () => {
  await vycistiDatabazu()
  // TRUNCATE … CASCADE vyprázdni aj nastavenia (zmenil_id → pouzivatel) – riadok vráti ako migrácia 0001
  await db().execute(sql`insert into nastavenia (id) values (1) on conflict (id) do nothing`)
  eva = await pouzivatel('rozpoctar')
  citatel = await pouzivatel('citatel')
  await seedVzorovejZakazky(db(), citajSubor(SUBOR_VZORU))
})

beforeEach(async () => {
  nastavTransport(undefined)
  await db().update(nastavenia).set({ aiZapnute: true, aiDennyLimitTokenov: 1_000_000, aiDennyLimitNakladovUsd: '5' }).where(eq(nastavenia.id, 1))
  await db().delete(aiSpotreba)
  const z = await db().transaction((tx) => zalozZakazkuZoVzoruDb(tx, { nazov: NAZOV, klient: KLIENT }, eva.id))
  zakazkaId = z.zakazkaId
  verziaId = z.verziaId
  cookiesAplikacie().set(COOKIE_AKTIVNEJ, hodnotaVolby({ zakazkaId, verziaId: null }))
  prihlasenyAko(eva.cookie)
})

afterAll(async () => {
  nastavTransport(undefined)
  await zatvorDb()
})

describe('príkaz poradcu', () => {
  it('zlatý test bez AI a bez kľúča: cieľ 9 000 € → návrh čaká; po prijatí predaj presne 9 000,00 € a audit zdroj ai', async () => {
    const v = await prikazPoradcu('stavba-praca', 'zaokrúhli predaj na 9 000 €')
    if (v.stav !== 'navrh') throw new Error(JSON.stringify(v))
    expect(v.ai).toBe(false)
    expect(v.riadky[0]).toMatchObject({ popis: 'prirážka', pred: '0.2' })
    expect((Number(v.riadky[0]!.po) * 100).toFixed(2)).toBe('21.44')
    const [n] = await db().select().from(aiNavrh).where(eq(aiNavrh.id, v.navrh.id))
    expect(n).toMatchObject({ stav: 'caka', typ: 'prikaz', verziaId, vytvorilId: eva.id })
    // nič sa nezapísalo
    expect(predajModulu(await stav())).toBe('8893.58')
    await prijmiCezObchod(v.navrh)
    expect(predajModulu(await stav())).toBe('9000.00')
    const audit = await db().select().from(auditLog).where(eq(auditLog.aiNavrhId, v.navrh.id))
    expect(audit.map((a) => [a.zdroj, a.pole])).toEqual([['ai', 'prirazka']])
    const [p] = await db().select().from(aiNavrh).where(eq(aiNavrh.id, v.navrh.id))
    expect(p?.stav).toBe('prijaty')
  })

  it('rovnaký príkaz dvakrát → ten istý čakajúci návrh; zamietnutie; čakajúce návrhy verzie', async () => {
    const a = await prikazPoradcu('stavba-praca', 'zvýš prirážku na 25 %')
    const b = await prikazPoradcu('stavba-praca', 'prirážka modulu 25')
    if (a.stav !== 'navrh' || b.stav !== 'navrh') throw new Error('návrh')
    expect(b.navrh.id).toBe(a.navrh.id)
    expect((await cakajuceNavrhy('stavba-praca')).map((n) => n.id)).toContain(a.navrh.id)
    expect(await zamietniNavrh(a.navrh.id)).toEqual({ ok: true })
    expect(await zamietniNavrh(a.navrh.id)).toMatchObject({ stav: 'chyba' })
    expect((await cakajuceNavrhy()).map((n) => n.id)).not.toContain(a.navrh.id)
  })

  it('nerozpoznaný príkaz bez AI → pokojná hláška s R27; čitateľ návrhy nevytvorí', async () => {
    expect(await prikazPoradcu('stavba-praca', 'pridaj hydroizoláciu do sprchového kúta')).toEqual({
      stav: 'nedostupne',
      sprava: 'AI nie je nastavená. Kontroly a výpočty fungujú ďalej bez nej. Príkaz sa nepodarilo rozpoznať. Skúste napríklad „zaokrúhli predaj na 9 000 €“.',
    })
    prihlasenyAko(citatel.cookie)
    expect(await prikazPoradcu('stavba-praca', 'zaokrúhli predaj na 9 000 €')).toMatchObject({ stav: 'chyba', sprava: expect.stringContaining('len na čítanie') })
  })

  it('AI príkaz cez nástroje (mock): hydroizolácia z katalógu → návrh s cenou zo záznamu; spotreba s id návrhu', async () => {
    const [kp] = await db().insert(katalogPolozka).values({ nazov: 'Hydroizolácia sprchového kúta', mj: 'm2', modulKod: 'stavba-praca' }).returning()
    await db().insert(katalogCena).values({ katalogPolozkaId: kp!.id, platnostOd: '2026-01-01', nakupMj: '18.5', zdroj: 'cennik', zdrojPopis: 'Ceresit 2026' })
    const s = await stav()
    const sekcia = s.rozpocet.moduly.find((m) => m.kod === 'stavba-praca')!.sekcie.find((x) => x.nazov.startsWith('Práce obklad'))!
    const m = mock([
      {
        ucel: 'poradca',
        kroky: [
          { nastroje: [{ nazov: 'hladaj_v_katalogu', vstup: { dotaz: 'hydroizolácia sprchového kúta', mj: 'm2' } }] },
          { nastroje: [{ nazov: 'navrhni_polozky', vstup: { modul: 'stavba-praca', sekciaId: sekcia.id, polozky: [{ predmet: 'Hydroizolácia sprchového kúta', mj: 'm2', mnozstvo: '6', zdrojId: 'K1' }], dovod: 'sprcha' } }] },
          { text: 'Pridávam hydroizoláciu sprchového kúta s cenou z katalógu.', usage: { input_tokens: 500, output_tokens: 40, cache_read_input_tokens: 8000 } },
        ],
      },
    ])
    const v = await prikazPoradcu('stavba-praca', 'pridaj hydroizoláciu do sprchového kúta')
    if (v.stav !== 'navrh') throw new Error(JSON.stringify(v))
    expect(v.ai).toBe(true)
    expect(v.navrh).toMatchObject({ typ: 'polozky', povod: 'ai', zdroje: [{ typ: 'katalog', nakupMj: '18.5' }] })
    expect(v.navrh.operacie).toEqual([
      { typ: 'polozka.pridaj', modul: 'stavba-praca', sekciaId: sekcia.id, polozka: expect.objectContaining({ predmet: 'Hydroizolácia sprchového kúta', mj: 'm2', mnozstvo: '6', nakupMj: '18.5' }) },
    ])
    expect(v.odovodnenie).toContain('Zdroj: posledná cena z katalógu (cenník – Ceresit 2026')
    expect(m.volania).toHaveLength(3)
    const spotreba = await db().select().from(aiSpotreba).where(eq(aiSpotreba.pouzivatelId, eva.id))
    expect(spotreba).toHaveLength(3)
    expect(spotreba.every((r) => r.ucel === 'poradca' && r.zakazkaId === zakazkaId && r.aiNavrhId === v.navrh.id && r.model === 'claude-sonnet-5-5')).toBe(true)
    expect(spotreba.find((r) => r.tokenyCacheCitanie === 8000)).toMatchObject({ tokenyVstup: 500, tokenyVystup: 40, nakladUsd: '0.002200' })
    await prijmiCezObchod(v.navrh)
    expect(polozkaPodla(await stav(), 'Hydroizolácia sprchového kúta').nakupMj).toBe('18.5')
  })

  it('súkromie: modelu nejde meno, adresa, kontakty ani IČO / DIČ / IČ DPH a údaje z VIES klienta, ani názov zákazky – ani keď sú v texte položky', async () => {
    const s = await stav()
    const p = polozkaPodla(s, 'Montáž garniže')
    const zmena = await ulozDavku({
      id: crypto.randomUUID(),
      verziaRozpoctuId: verziaId,
      operacie: [
        {
          typ: 'polozka.uprav',
          modul: 'stavba-praca',
          id: p.id,
          zmeny: { predmet: 'Montáž garniže u p. Mrkvička, Hlavná 12, IČO 31415926', internaPoznamka: 'volať +421 900 123 456, IČ DPH SK2021415926, MRKVIČKA STAVBY s. r. o., Poľná 7' },
        },
      ],
      ocakavaneVerzie: { [`polozka:${p.id}`]: s.verzieRiadkov[`polozka:${p.id}`] ?? null },
      zdroj: 'rucne',
      spatZnova: null,
      navrhId: null,
    })
    expect(zmena.ok).toBe(true)
    const m = mock([{ kroky: [{ nastroje: [{ nazov: 'citaj_zakazku', vstup: { modul: 'stavba-praca' } }] }, { text: 'Hotovo.' }] }])
    await prikazPoradcu('stavba-praca', 'čo chýba v module?')
    const odoslane = JSON.stringify(m.volania.map((v) => v.params))
    for (const citlive of ['Mrkvička', 'MRKVIČKA', 'Hlavná 12', 'Bratislava', 'jozef.mrkvicka@example.sk', '+421 900 123 456', '900 123', NAZOV, '31415926', '2021415926', 'SK2021415926', 'Poľná 7']) {
      expect(odoslane).not.toContain(citlive)
    }
    expect(odoslane).toContain('Montáž garniže u p. [OSOBNÝ ÚDAJ]')
  })

  it('AI vypnutá v Nastaveniach alebo v zákazke, denný limit tokenov / nákladov, výpadok → pokojný stav, API sa nevolá', async () => {
    const m = mock([{ kroky: [{ text: 'x' }] }])
    await db().update(nastavenia).set({ aiZapnute: false }).where(eq(nastavenia.id, 1))
    expect(await prikazPoradcu('stavba-praca', 'pomôž')).toMatchObject({ stav: 'vypnute', sprava: expect.stringContaining('v Správe vypnutá') })
    expect((await stavAi()).stav).toBe('vypnute')
    await db().update(nastavenia).set({ aiZapnute: true }).where(eq(nastavenia.id, 1))
    await db().update(zakazka).set({ aiPovolene: false }).where(eq(zakazka.id, zakazkaId))
    expect(await prikazPoradcu('stavba-praca', 'pomôž')).toMatchObject({ stav: 'vypnute', sprava: expect.stringContaining('pre túto zákazku vypnutá') })
    expect(await stavAi()).toMatchObject({ stav: 'vypnute', povoleneVZakazke: false, zapnuteVNastaveniach: true })
    await db().update(zakazka).set({ aiPovolene: true }).where(eq(zakazka.id, zakazkaId))

    await db().update(nastavenia).set({ aiDennyLimitTokenov: 1000 }).where(eq(nastavenia.id, 1))
    await db().insert(aiSpotreba).values({ pouzivatelId: eva.id, model: 'claude-sonnet-5-5', ucel: 'poradca', tokenyVstup: 900, tokenyVystup: 200, nakladUsd: '0.004' })
    expect(await prikazPoradcu('stavba-praca', 'pomôž')).toMatchObject({ stav: 'limit', sprava: expect.stringContaining('Dnešný limit') })
    expect(await stavAi()).toMatchObject({ stav: 'limit', limity: { tokeny: 1000, nakladUsd: '5' }, dnes: { tokeny: 1100, nakladUsd: '0.004', volania: 1 } })
    // deterministický príkaz funguje aj pri limite
    expect((await prikazPoradcu('stavba-praca', 'zisk 1 700 €')).stav).toBe('navrh')
    await db().update(nastavenia).set({ aiDennyLimitTokenov: null, aiDennyLimitNakladovUsd: '0.004' }).where(eq(nastavenia.id, 1))
    expect(await prikazPoradcu('stavba-praca', 'pomôž')).toMatchObject({ stav: 'limit', sprava: expect.stringContaining('limit nákladov') })
    expect(m.volania).toHaveLength(0)

    await db().update(nastavenia).set({ aiDennyLimitNakladovUsd: null }).where(eq(nastavenia.id, 1))
    mock([{ kroky: [{ chyba: 'nedostupne' }] }])
    const chyby = vi.spyOn(console, 'error').mockImplementation(() => {})
    const p = await kontextAktivnejZakazky({ zapis: true })
    if (!p.ok) throw new Error('kontext')
    const { vykonajPrikaz } = await import('./poradca')
    expect(await vykonajPrikaz({ ...p.k, cakaj: async () => {} }, 'stavba-praca', 'pomôž')).toMatchObject({ stav: 'nedostupne', sprava: expect.stringContaining('práve nedostupná') })
    chyby.mockRestore()
  })
})

describe('návrhy cien', () => {
  it('E2E mock (e2e/ai-mock.json): AI spáruje podobnú položku katalógu so zástupným id', async () => {
    nastavTransport(mockZoSuboru('e2e/ai-mock.json'))
    const v = (await navrhyCien('stavba-praca', { sAi: true })) as VysledokNavrhovCien
    expect(v.ai).toEqual({ stav: 'ok' })
    expect(v.navrhy.find((n) => n.predmet === 'Osadenie interiérových dverí')).toMatchObject({
      stav: 'navrh',
      nakupMj: '44.7',
      zdroj: { typ: 'katalog', nazov: 'Osadenie a nastavenie bezpečnostných dverí' },
      navrh: { povod: 'ai' },
    })
  })

  it('cena so zdrojom z histórie zákaziek sa zapíše až po prijatí; súčty sa zmenia presne o prijatú sumu; bez zdroja ostane bez ceny', async () => {
    // história: dve iné zákazky s cenou „Osadenie interiérových dverí“
    for (const cena of ['34', '36']) {
      const z = await db().transaction((tx) => zalozZakazkuZoVzoruDb(tx, { nazov: 'Iná' }, eva.id))
      const s = (await nacitajVerziu(db(), z.verziaId))!
      const p = polozkaPodla(s, 'Osadenie interiérových dverí')
      await db().update(polozka).set({ nakupMj: cena }).where(eq(polozka.id, p.id))
    }
    const v = (await navrhyCien('stavba-praca')) as VysledokNavrhovCien
    expect(v.navrhy.map((n) => [n.predmet, n.stav])).toEqual([
      ['Montáž rozvodov - vzduchotechnika', 'bezZdroja'],
      ['Osadenie interiérových dverí', 'navrh'],
      ['Montáž kovania', 'bezZdroja'],
      ['Skrátenie/úprava dverí', 'bezZdroja'],
    ])
    const dvere = v.navrhy[1]!
    expect(dvere).toMatchObject({ nakupMj: '35', predajMj: '42', rozdielPredaja: '126', zdroj: { typ: 'historia', popis: 'priemer z 2 zákaziek za 12 mesiacov', pocetZakaziek: 2 } })
    expect(v.ai).toEqual({ stav: 'nepouzite' })
    const pred = await stav()
    expect(polozkaPodla(pred, 'Osadenie interiérových dverí').nakupMj).toBeNull()
    await prijmiCezObchod(dvere.navrh!)
    const po = await stav()
    expect(polozkaPodla(po, 'Osadenie interiérových dverí').nakupMj).toBe('35')
    const rozdiel = dvere.navrh!.rozdiel.moduly.find((m) => m.kod === 'stavba-praca')!.rozdiel.predaj
    expect(rozdiel).toBe('126.00')
    expect(Number(predajModulu(po)) - Number(predajModulu(pred))).toBeCloseTo(126, 10)
    // bez zdroja ostali bez ceny
    expect(polozkaPodla(po, 'Montáž kovania').nakupMj).toBeNull()
  })

  it('zamietnutý návrh ceny sa po obnovení znova neponúkne; nová cena v katalógu (iný zdroj) áno', async () => {
    const [kp] = await db().insert(katalogPolozka).values({ nazov: 'Montáž kovania', mj: 'ks', modulKod: 'stavba-praca' }).returning()
    await db().insert(katalogCena).values({ katalogPolozkaId: kp!.id, platnostOd: '2026-06-01', nakupMj: '8', zdroj: 'cennik' })
    try {
      const kovanie = async () => ((await navrhyCien('stavba-praca')) as VysledokNavrhovCien).navrhy.find((n) => n.predmet === 'Montáž kovania')!
      const prvy = await kovanie()
      expect(prvy).toMatchObject({ stav: 'navrh', nakupMj: '8', zdroj: { typ: 'katalog' } })
      // opakované hľadanie (obnovenie stránky) pred rozhodnutím vráti ten istý čakajúci návrh
      expect((await kovanie()).navrh!.id).toBe(prvy.navrh!.id)
      expect(await zamietniNavrh(prvy.navrh!.id)).toEqual({ ok: true })
      const [zamietnuty] = await db().select({ stav: aiNavrh.stav }).from(aiNavrh).where(eq(aiNavrh.id, prvy.navrh!.id))
      expect(zamietnuty!.stav).toBe('zamietnuty')
      // po obnovení: dvojica položka + zdroj sa znova neponúkne
      expect(await kovanie()).toMatchObject({ stav: 'bezZdroja', navrh: null, zdroj: null, alternativy: [] })
      const pocet = async () => (await db().select({ n: sql<number>`count(*)::int` }).from(aiNavrh).where(eq(aiNavrh.typ, 'cena')))[0]!.n
      const predNovou = await pocet()
      // nová cena v katalógu = iný zdroj → ponúkne sa
      await db().insert(katalogCena).values({ katalogPolozkaId: kp!.id, platnostOd: '2026-10-01', nakupMj: '9.5', zdroj: 'cennik' })
      const novy = await kovanie()
      expect(novy).toMatchObject({ stav: 'navrh', nakupMj: '9.5', zdroj: { typ: 'katalog' } })
      expect(novy.navrh!.id).not.toBe(prvy.navrh!.id)
      expect(await pocet()).toBe(predNovou + 1)
    } finally {
      // katalóg je spoločný pre všetky testy súboru
      await db().delete(katalogCena).where(eq(katalogCena.katalogPolozkaId, kp!.id))
      await db().delete(katalogPolozka).where(eq(katalogPolozka.id, kp!.id))
    }
  })

  it('AI párovanie podobného predmetu: cena iba zo záznamu, ktorý vrátil nástroj', async () => {
    const [kp] = await db().insert(katalogPolozka).values({ nazov: 'Montáž kľučky a kovania dverí', mj: 'ks', modulKod: 'stavba-praca' }).returning()
    await db().insert(katalogCena).values({ katalogPolozkaId: kp!.id, platnostOd: '2026-06-01', nakupMj: '9', zdroj: 'cennik' })
    const s = await stav()
    const kovanie = polozkaPodla(s, 'Montáž kovania')
    const skratenie = polozkaPodla(s, 'Skrátenie/úprava dverí')
    mock([
      {
        ucel: 'navrh_ceny',
        kroky: [
          { nastroje: [{ nazov: 'hladaj_v_katalogu', vstup: { dotaz: 'kovanie dverí', mj: 'ks' } }] },
          {
            nastroje: [
              { nazov: 'navrhni_cenu', vstup: { polozkaId: kovanie.id, zdrojId: 'K1' } },
              { nazov: 'navrhni_cenu', vstup: { polozkaId: skratenie.id, zdrojId: 'K99' } },
            ],
          },
          { text: 'Pre montáž kovania som našiel podobnú položku.' },
        ],
      },
    ])
    const v = (await navrhyCien('stavba-praca', { sAi: true })) as VysledokNavrhovCien
    expect(v.ai).toEqual({ stav: 'ok' })
    const k = v.navrhy.find((n) => n.polozkaId === kovanie.id)!
    expect(k).toMatchObject({ stav: 'navrh', nakupMj: '9', zdroj: { typ: 'katalog', nazov: 'Montáž kľučky a kovania dverí' }, navrh: { povod: 'ai' } })
    expect(v.navrhy.find((n) => n.polozkaId === skratenie.id)).toMatchObject({ stav: 'bezZdroja', navrh: null, nakupMj: null })
  })
})

describe('kontrola súvislostí a kontrola modulu', () => {
  it('kontrola modulu: 4 bez ceny + chýbajúca hydroizolácia = 5; bez zápisu do DB', async () => {
    prihlasenyAko(citatel.cookie)
    const pocet = async () => (await db().select({ n: sql<number>`count(*)::int` }).from(aiNavrh))[0]!.n
    const pred = await pocet()
    const k = await kontrolaModulu('stavba-praca')
    if ('stav' in k) throw new Error(k.sprava)
    expect(k.pocet).toBe(5)
    expect(k.upozornenia.filter((u) => u.kod === 'bezCeny')).toHaveLength(4)
    expect(k.suvislosti.map((s) => s.text)).toEqual(['Stierkovanie má penetráciu', 'Obklad má špárovanie a silikón', 'Dlažba má niveláciu', 'Sprchový kút nemá hydroizoláciu'])
    expect(k.cenyMimoRozsahu).toEqual([])
    expect(await pocet()).toBe(pred)
  })

  it('nájde chýbajúcu penetráciu po jej odstránení; „Pridať položku“ je čakajúci návrh (opakovane ten istý)', async () => {
    const s = await stav()
    const pen = polozkaPodla(s, 'Penetrovanie stien murárske')
    const r = await ulozDavku({
      id: crypto.randomUUID(),
      verziaRozpoctuId: verziaId,
      operacie: [{ typ: 'polozka.odstran', modul: 'stavba-praca', id: pen.id }],
      ocakavaneVerzie: { [`polozka:${pen.id}`]: s.verzieRiadkov[`polozka:${pen.id}`] ?? null },
      zdroj: 'rucne',
      spatZnova: null,
      navrhId: null,
    })
    expect(r.ok).toBe(true)
    const a = (await skontrolujSuvislosti('stavba-praca')) as VysledokSuvislosti
    const stierka = a.kontroly.find((k) => k.pravidlo === 'stierkovanie-penetracia')!
    expect([stierka.stav, stierka.text]).toEqual(['chyba', 'Stierkovanie nemá penetráciu'])
    expect(stierka.navrh?.nazov).toBe('Pridať „Penetrovanie stien pod stierku“')
    const b = (await skontrolujSuvislosti('stavba-praca')) as VysledokSuvislosti
    expect(b.kontroly.find((k) => k.pravidlo === 'stierkovanie-penetracia')!.navrh?.id).toBe(stierka.navrh?.id)
    await prijmiCezObchod(b.kontroly.find((k) => k.pravidlo === 'sprcha-hydroizolacia')!.navrh!)
    const c = (await skontrolujSuvislosti('stavba-praca')) as VysledokSuvislosti
    expect(c.kontroly.find((k) => k.pravidlo === 'sprcha-hydroizolacia')).toMatchObject({ stav: 'upozornenie', text: 'Sprchový kút má hydroizoláciu', navrh: null })

    // kolo k12: návrh sa pripraví iba pre vybrané pravidlá (pravidlo s „Pridať prácu“ v dynamickom konfigurátore ho nemá)
    const pocet = async () => (await db().select({ n: sql<number>`count(*)::int` }).from(aiNavrh))[0]!.n
    const pred = await pocet()
    const p = await kontextAktivnejZakazky({ zapis: true })
    if (!p.ok) throw new Error('kontext')
    const { skontrolujSuvislosti: suvislostiPoradcu } = await import('./poradca')
    const bez = await suvislostiPoradcu(p.k, 'stavba-praca', { pravidla: ['sprcha-hydroizolacia'] })
    expect(bez.kontroly.find((k) => k.pravidlo === 'stierkovanie-penetracia')).toMatchObject({ stav: 'chyba', navrh: null })
    const vybrane = await suvislostiPoradcu(p.k, 'stavba-praca', { pravidla: ['stierkovanie-penetracia'] })
    expect(vybrane.kontroly.find((k) => k.pravidlo === 'stierkovanie-penetracia')!.navrh?.id).toBe(stierka.navrh?.id)
    expect(await pocet()).toBe(pred)
  })

  it('AI doplnenie súvislostí (mock): ďalší návrh s pôvodom ai a vysvetlenie; pravidlá ostávajú', async () => {
    const s = await stav()
    const sekcia = s.rozpocet.moduly.find((m) => m.kod === 'stavba-praca')!.sekcie.find((x) => x.nazov.startsWith('Práce mal'))!
    mock([
      {
        ucel: 'suvislosti',
        kroky: [
          { nastroje: [{ nazov: 'navrhni_polozky', vstup: { modul: 'stavba-praca', sekciaId: sekcia.id, polozky: [{ predmet: 'Zakrytie podláh pred maľovaním' }], dovod: 'ochrana' } }] },
          { text: 'Penetrácia zlepšuje priľnavosť stierky; pred maľovaním treba zakryť podlahy.' },
        ],
      },
    ])
    const v = (await skontrolujSuvislosti('stavba-praca', { sAi: true })) as VysledokSuvislosti
    expect(v.ai).toEqual({ stav: 'ok' })
    expect(v.kontroly).toHaveLength(5)
    expect(v.kontroly.at(-1)).toMatchObject({ pravidlo: 'ai-doplnenie', povod: 'ai', navrh: { povod: 'ai', typ: 'suvislost' } })
    expect(v.vysvetlenie).toContain('priľnavosť')
  })
})

describe('sprievodca nového rozpočtu', () => {
  it('bez AI: deterministický základ s označením; použitie plánu = nová zákazka a jedna dávka (zdroj ai, navrhId)', async () => {
    const p = await kontextBezZakazky({})
    if (!p.ok) throw new Error('kontext')
    const v = await planSprievodcu(p.k, { typ: 'byt', rozsah: 'kompletná rekonštrukcia', standard: 'stredný', plocha: '68', vyska: '2.65', izby: 3, kupelne: 1, wc: 1, rozpocet: '90000', termin: null, poznamka: '' })
    if (v.stav !== 'plan') throw new Error(v.sprava)
    const plan = v.plan
    expect(plan).toMatchObject({ ai: false, stavAi: { stav: 'nedostupne' }, oznacenie: 'Odhad bez AI – šablóna podľa rozsahu a štandardu' })
    expect(plan.moduly).toHaveLength(18)
    expect(plan.vymery.map((x) => [x.kod, x.hodnota])).toContainEqual(['steny', '144.2'])
    expect(Number(plan.odhadSumy.bezDph)).toBeGreaterThan(0)
    expect(plan.otazky.length).toBeGreaterThanOrEqual(3)
    const [n] = await db().select().from(aiNavrh).where(eq(aiNavrh.id, plan.id))
    expect(n).toMatchObject({ typ: 'plan', stav: 'caka', verziaId: null })

    const u = await pouziPlan(plan.id, { nazov: 'Nový byt 68', zapnuteModuly: plan.moduly.filter((m) => m.zapnuty && m.kod !== 'mobiliar').map((m) => m.kod) })
    if (!u.ok) throw new Error(u.sprava)
    const nova = (await nacitajVerziu(db(), u.verziaId))!
    expect(nova.rozpocet.moduly.find((m) => m.kod === 'mobiliar')).toMatchObject({ zapnuty: false, polozky: [] })
    expect(vypocitajZakazku(nova.rozpocet).vymery.hodnoty.steny).toBe('144.2')
    const davky = await db().select().from(ulozenaDavka).where(eq(ulozenaDavka.verziaId, u.verziaId))
    expect(davky).toHaveLength(1)
    expect(davky[0]).toMatchObject({ zdroj: 'ai', navrhId: plan.id, ktoId: eva.id })
    const [prijaty] = await db().select().from(aiNavrh).where(eq(aiNavrh.id, plan.id))
    expect(prijaty).toMatchObject({ stav: 'prijaty', verziaId: u.verziaId })
    expect(u.inverzne.length).toBeGreaterThan(0)
    // zákazka je aktívna
    const aktivna = await kontextAktivnejZakazky({ zapis: false })
    expect(aktivna.ok && aktivna.k.zakazkaId).toBe(u.zakazkaId)
    // druhé použitie toho istého plánu sa odmietne
    expect(await pouziPlan(plan.id)).toMatchObject({ ok: false, dovod: 'neplatne' })
  })

  it('AI plán (mock): konfigurátory, výmery a otázky z modelu; suma z enginu', async () => {
    const m = mock([
      {
        ucel: 'sprievodca',
        kroky: [
          {
            nastroje: [
              { nazov: 'navrhni_moduly', vstup: { moduly: [{ kod: 'klimatizacie', zapnuty: true, dovod: 'Klient chce klimatizáciu (poznámka).' }] } },
              { nazov: 'navrhni_vymery', vstup: { vymery: [{ kod: 'steny', hodnota: '150', dovod: 'Podľa počtu izieb.' }, { kod: 'podlaha_laminat', hodnota: '55', dovod: 'Overené cez prepocitaj_scenar.' }] } },
            ],
          },
          {
            text: JSON.stringify({
              dovodVyberu: 'Kompletná rekonštrukcia s klimatizáciou.',
              // poistka: názov nástroja a kód modulu z textu modelu vypadnú (ostré volanie 11. 11. 2026)
              kroky: ['Obhliadka', 'Ceny', 'Spustiť skontroluj_modul pre stavba-praca.', 'navrhni_cenu'],
              otazky: ['Kde bude vonkajšia jednotka?', 'Mení sa kúrenie?', 'Ostávajú okná?'],
            }),
          },
        ],
      },
    ])
    const p = await kontextBezZakazky({})
    if (!p.ok) throw new Error('kontext')
    const v = await planSprievodcu(p.k, { typ: 'byt', rozsah: 'kompletná rekonštrukcia', standard: 'stredný', plocha: '68', vyska: null, izby: 3, kupelne: 1, wc: 1, rozpocet: null, termin: null, poznamka: 'klient chce klimatizáciu' })
    if (v.stav !== 'plan') throw new Error(v.sprava)
    expect(v.plan).toMatchObject({ ai: true, stavAi: { stav: 'ok' }, dovodVyberu: 'Kompletná rekonštrukcia s klimatizáciou.', otazky: ['Kde bude vonkajšia jednotka?', 'Mení sa kúrenie?', 'Ostávajú okná?'] })
    expect(v.plan.moduly.find((x) => x.kod === 'klimatizacie')).toMatchObject({ zapnuty: true, dovod: 'Klient chce klimatizáciu (poznámka).' })
    expect(v.plan.vymery.find((x) => x.kod === 'steny')).toMatchObject({ hodnota: '150', dovod: 'Podľa počtu izieb.', odhad: true })
    expect(v.plan.vymery.find((x) => x.kod === 'podlaha_laminat')).toMatchObject({ hodnota: '55', dovod: 'Overené.' })
    expect(v.plan.vymery.find((x) => x.kod === 'podlahy_spolu')?.dovod).toBe('Odvodená: Podlaha – laminát + Dlažba 60 × 60.')
    expect(v.plan.kroky).toEqual(['Obhliadka', 'Ceny', 'Skontrolovať konfigurátor pre „Stavba – práca“.'])
    expect(m.volania[0]!.params.output_config).toMatchObject({ effort: 'medium', format: { type: 'json_schema' } })
    const spotreba = await db().select().from(aiSpotreba).where(and(eq(aiSpotreba.ucel, 'sprievodca'), eq(aiSpotreba.aiNavrhId, v.plan.id)))
    expect(spotreba).toHaveLength(2)
  })
})

describe('import ponuky dodávateľa z PDF (mock)', () => {
  it('náhľad s validáciou a návrh; do položiek sa nič nezapíše bez prijatia', async () => {
    mock([
      {
        ucel: 'import_ponuky',
        kroky: [
          {
            text: JSON.stringify({
              dodavatel: 'Siko',
              datumPonuky: '2026-11-01',
              mena: 'EUR',
              cenySDph: false,
              sucet: '201',
              polozky: [
                { predmet: 'Batéria umývadlová', mj: 'ks', mnozstvo: '2', cenaMj: '85.50', spolu: '171', kodProduktu: 'B1' },
                { predmet: 'Sifón', mj: 'ks', mnozstvo: '1', cenaMj: '30', spolu: '30', kodProduktu: '' },
                { predmet: 'Ventil', mj: 'ks', mnozstvo: '3', cenaMj: '10', spolu: '40', kodProduktu: '' },
              ],
            }),
          },
        ],
      },
    ])
    const p = await kontextAktivnejZakazky({ zapis: true })
    if (!p.ok) throw new Error('kontext')
    const pocet = async () => (await db().select({ n: sql<number>`count(*)::int` }).from(polozka))[0]!.n
    const pred = await pocet()
    const v = await importujPonuku(p.k, { nazov: 'ponuka.pdf', bajty: new TextEncoder().encode('%PDF-1.7 test') }, { modulKod: 'baterie-sanita-obklad-dlazba-radiatory' })
    if (v.stav !== 'ok') throw new Error(JSON.stringify(v))
    expect(v.polozky.map((x) => x.problemy.length)).toEqual([0, 0, 1])
    expect(v.sucetPoloziek).toBe('201')
    expect(v.navrh?.operacie.map((o) => o.typ)).toEqual(['sekcia.pridaj', 'polozka.pridaj', 'polozka.pridaj'])
    expect(v.navrh?.zdroje).toEqual([{ typ: 'ponuka', popis: 'ponuka dodávateľa Siko (ponuka.pdf)', subor: 'ponuka.pdf' }])
    expect(await pocet()).toBe(pred)
  })
})
