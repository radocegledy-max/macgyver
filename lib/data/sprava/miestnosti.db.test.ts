/**
 * Šablóna miestností a výpočet plôch v Správe (docs/KONFIGURATOR-DYNAMICKY.md §7.3) cez server actions
 * lib/sprava/akcie-miestnosti.ts nad testovacou databázou: zápis s rozmermi, značkami a „v novej zákazke“, výpočet
 * plôch, súbežná úprava, audit, oprávnenia (Admin zapisuje, Rozpočtár číta, Čitateľ nie) a dopad na novú zákazku
 * (miestnosti zo šablóny, konštanty výpočtu) – existujúca zákazka sa nemení.
 */
import { and, eq, like } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, zatvorDb } from '@/lib/db/klient'
import { auditLog, sablonaMiestnosti } from '@/lib/db/schema'
import { sablonaMiestnostiSpravy, sablonaMiestnostiZakazky, ulozVypocetMiestnosti, upravMiestnostSablony, vypocetMiestnosti, zalozMiestnostSablony } from '@/lib/sprava/akcie-miestnosti'
import { zoznamSablonMiestnosti } from '@/lib/sprava/akcie'
import { PRAZDNA_SABLONA } from '@/lib/sprava/vstupy-miestnosti'
import { nacitajVerziu, type NacitanaVerzia } from '../jadro/riadky'
import { zalozPrazdnuZakazkuDb } from '../jadro/zakazky'
import { ok, pripravSpravu, type PouzivateliaTestu, type Rola } from './testy'

vi.mock('next/headers', async () => (await import('@/lib/data/testy/poziadavka')).nextHeaders)

let pouzivatelia: PouzivateliaTestu
let ako: (rola: Rola) => void
const ZAPIS = { ok: false, dovod: 'pristup', sprava: expect.stringContaining('iba administrátor') }
const PRISTUP = { ok: false, dovod: 'pristup', sprava: expect.any(String) }
const VYCHODZI = { plochaDveri: '1,6', plochaOkna: '1,8', sirkaDveri: '0,8', vyskaDveri: '2', vyskaMiestnosti: '2,6' }

beforeAll(async () => {
  ;({ pouzivatelia, ako } = await pripravSpravu())
})

beforeEach(() => ako('admin'))

afterAll(async () => {
  await zatvorDb()
})

const auditSablony = (id: string) =>
  db()
    .select({ pole: auditLog.pole, stara: auditLog.staraHodnota, nova: auditLog.novaHodnota, operacia: auditLog.operacia, kto: auditLog.ktoId })
    .from(auditLog)
    .where(and(eq(auditLog.entita, 'sablona_miestnosti'), eq(auditLog.entitaId, id)))
    .orderBy(auditLog.id)

describe('šablóna miestností', () => {
  it('zoznam so seedom: šablóny z ukážky s rozmermi a značkami, staré kódy bez názvu; značky na výber z definície 01', async () => {
    const s = ok(await sablonaMiestnostiSpravy())
    const kupelna = s.miestnosti.find((m) => m.nazov === 'Kúpeľňa')
    expect(kupelna).toMatchObject({ dlzka: '2.4', sirka: '1.8', dvere: 1, okna: 0, znacky: ['mokra', 'kupelna', 'izba'], vNovejZakazke: false, aktivna: true })
    expect(s.miestnosti.some((m) => m.nazov === '' && /^\d/.test(m.kod))).toBe(true)
    // + značka wc šablóny WC (konfigurátor 03), chodba šablóny Chodba (konfigurátor 04) a spalna šablóny Spálňa (17 – K3)
    expect(s.znacky).toEqual(['chodba', 'izba', 'kuchyna', 'kupelna', 'mokra', 'obyvacka', 'spalna', 'vonkajsia', 'wc'])
    // doterajšia akcia zoznamu vráti tie isté údaje (aj nové polia)
    expect(ok(await zoznamSablonMiestnosti()).miestnosti.find((m) => m.id === kupelna?.id)).toMatchObject({ znacky: ['mokra', 'kupelna', 'izba'] })
  })

  it('nová miestnosť s rozmermi, značkami (aj vlastnou) a „v novej zákazke“; audit celého záznamu; hlášky pri poli', async () => {
    const po = ok(
      await zalozMiestnostSablony({ ...PRAZDNA_SABLONA, nazov: 'Šatník', dlzka: '2,2', sirka: '1,5', dvere: '1', okna: '0', znacky: ['izba', 'satnik'], vNovejZakazke: true }),
    )
    const satnik = po.miestnosti.find((m) => m.kod === 'satnik')!
    expect(satnik).toMatchObject({ nazov: 'Šatník', dlzka: '2.2', sirka: '1.5', dvere: 1, okna: 0, znacky: ['izba', 'satnik'], vNovejZakazke: true, aktivna: true })
    expect(satnik.poradie).toBe(Math.max(...po.miestnosti.map((m) => m.poradie)))
    // vlastná značka sa hneď ponúka na výber
    expect(po.znacky).toContain('satnik')
    const [a] = await auditSablony(satnik.id)
    expect(a).toMatchObject({ pole: null, operacia: 'sablonaMiestnosti.zaloz', kto: pouzivatelia.admin.id, stara: null })
    expect(a?.nova).toMatchObject({ kod: 'satnik', znacky: ['izba', 'satnik'], vNovejZakazke: true })
    expect(Number((a?.nova as { dlzka: unknown }).dlzka)).toBe(2.2)

    // k21 B8: kód vznikne z názvu (bez diakritiky), druhý rovnaký názov dostane príponu; bez názvu sa nepridá
    const druhy = ok(await zalozMiestnostSablony({ ...PRAZDNA_SABLONA, nazov: 'Šatník' })).miestnosti.filter((m) => m.nazov === 'Šatník')
    expect(druhy.map((m) => m.kod).sort()).toEqual(['satnik', 'satnik-2'])
    await db().delete(sablonaMiestnosti).where(eq(sablonaMiestnosti.kod, 'satnik-2'))
    expect(await zalozMiestnostSablony({ ...PRAZDNA_SABLONA, nazov: '  ' })).toMatchObject({ ok: false, dovod: 'neplatne', pole: 'nazov', sprava: 'Zadajte názov miestnosti, napríklad „Pracovňa“.' })
    expect(await zalozMiestnostSablony({ ...PRAZDNA_SABLONA, nazov: 'X', dlzka: '-2' })).toMatchObject({ ok: false, dovod: 'neplatne', pole: 'dlzka' })
    expect(await zalozMiestnostSablony({ ...PRAZDNA_SABLONA, nazov: 'X', dvere: '100' })).toMatchObject({ ok: false, dovod: 'neplatne', pole: 'dvere' })
    expect(await zalozMiestnostSablony({ ...PRAZDNA_SABLONA, nazov: 'X', znacky: ['Mokrá'] })).toMatchObject({ ok: false, dovod: 'neplatne', pole: 'znacky.0' })
  })

  it('úprava: iba zmenené polia do auditu, súbežná úprava, deaktivácia', async () => {
    const satnik = ok(await sablonaMiestnostiSpravy()).miestnosti.find((m) => m.kod === 'satnik')!
    const po = ok(await upravMiestnostSablony(satnik.id, { dlzka: '2,4', sirka: '1,5', znacky: ['izba'], vNovejZakazke: false }, satnik.verziaRiadku))
    const u = po.miestnosti.find((m) => m.id === satnik.id)!
    expect(u).toMatchObject({ dlzka: '2.4', sirka: '1.5', znacky: ['izba'], vNovejZakazke: false, verziaRiadku: satnik.verziaRiadku + 1 })
    const zaznamy = (await auditSablony(satnik.id)).slice(1)
    expect(zaznamy.map((z) => [z.pole, z.stara, z.nova, z.operacia])).toEqual([
      // čísla v jsonb auditu (ako pri iných desatinných hodnotách)
      ['dlzka', 2.2, 2.4, 'sablonaMiestnosti.uprav'],
      ['znacky', ['izba', 'satnik'], ['izba'], 'sablonaMiestnosti.uprav'],
      ['vNovejZakazke', true, false, 'sablonaMiestnosti.uprav'],
    ])
    // súbežná úprava – stará verzia
    expect(await upravMiestnostSablony(satnik.id, { okna: '1' }, satnik.verziaRiadku)).toMatchObject({ ok: false, dovod: 'konflikt', konflikt: 'subezna' })
    // rozmer sa dá zmazať (bez rozmeru), bez zmeny = bez zápisu
    const bez = ok(await upravMiestnostSablony(satnik.id, { dlzka: '', sirka: '' }, u.verziaRiadku)).miestnosti.find((m) => m.id === satnik.id)!
    expect(bez).toMatchObject({ dlzka: null, sirka: null })
    expect(ok(await upravMiestnostSablony(satnik.id, { dvere: '1' }, bez.verziaRiadku)).miestnosti.find((m) => m.id === satnik.id)?.verziaRiadku).toBe(bez.verziaRiadku)
    expect(await upravMiestnostSablony(satnik.id, {}, bez.verziaRiadku)).toMatchObject({ ok: false, dovod: 'neplatne' })
    expect(await upravMiestnostSablony('nie-je', { dvere: '1' })).toMatchObject({ ok: false, dovod: 'neexistuje' })
    expect(await upravMiestnostSablony(satnik.id, { dvere: '1' }, 0)).toMatchObject({ ok: false, dovod: 'neplatne' })
    const neaktivna = ok(await upravMiestnostSablony(satnik.id, { aktivna: false })).miestnosti.find((m) => m.id === satnik.id)
    expect(neaktivna?.aktivna).toBe(false)
    // neaktívna sa ako čip v kroku 2 neponúkne
    expect(ok(await sablonaMiestnostiZakazky()).sablona.some((s) => s.kod === 'satnik')).toBe(false)
  })

  it('„V novej zákazke“ zapnuté v Správe → nová prázdna zákazka ju má; existujúca zákazka sa nemení', async () => {
    const pred = await db().transaction((tx) => zalozPrazdnuZakazkuDb(tx, { nazov: 'B2 pred' }, pouzivatelia.admin.id))
    const s = ok(await sablonaMiestnostiSpravy()).miestnosti
    const balkon = s.find((m) => m.nazov === 'Balkón')!
    const wc = s.find((m) => m.nazov === 'WC')!
    ok(await upravMiestnostSablony(balkon.id, { vNovejZakazke: true }, balkon.verziaRiadku))
    ok(await upravMiestnostSablony(wc.id, { vNovejZakazke: true, dlzka: '1,6' }, wc.verziaRiadku))
    try {
      const z = await db().transaction((tx) => zalozPrazdnuZakazkuDb(tx, { nazov: 'B2 po' }, pouzivatelia.admin.id))
      const v = (await nacitajVerziu(db(), z.verziaId)) as NacitanaVerzia
      // v poradí šablóny (WC pred Balkónom), kódy m1, m2, predvolená výška verzie
      expect(v.rozpocet.miestnosti).toEqual([
        { kod: 'm1', nazov: 'WC', poradie: 1, dlzka: '1.6', sirka: '0.9', vyska: null, dvere: 1, okna: 0, znacky: ['mokra', 'izba', 'wc'] },
        { kod: 'm2', nazov: 'Balkón', poradie: 2, dlzka: '3', sirka: '1.2', vyska: null, dvere: 1, okna: 0, znacky: ['vonkajsia'] },
      ])
      expect(((await nacitajVerziu(db(), pred.verziaId)) as NacitanaVerzia).rozpocet.miestnosti).toEqual([])
      // čipy kroku 2: aktívne šablóny v poradí
      const cipy = ok(await sablonaMiestnostiZakazky()).sablona
      expect(cipy.find((c) => c.nazov === 'WC')).toMatchObject({ dlzka: '1.6', vNovejZakazke: true })
    } finally {
      await db().update(sablonaMiestnosti).set({ vNovejZakazke: false }).where(like(sablonaMiestnosti.nazov, '%'))
    }
  })

  it('oprávnenia: Rozpočtár číta, nezapisuje; Čitateľ šablónu v Správe nečíta, čipy kroku 2 áno', async () => {
    const m = ok(await sablonaMiestnostiSpravy()).miestnosti[0]!
    ako('rozpoctar')
    expect((await sablonaMiestnostiSpravy()).ok).toBe(true)
    expect(await zalozMiestnostSablony({ ...PRAZDNA_SABLONA, nazov: 'Sklad' })).toEqual(ZAPIS)
    expect(await upravMiestnostSablony(m.id, { dvere: '2' })).toEqual(ZAPIS)
    ako('citatel')
    expect(await sablonaMiestnostiSpravy()).toEqual(PRISTUP)
    expect((await sablonaMiestnostiZakazky()).ok).toBe(true)
  })
})

describe('výpočet plôch', () => {
  it('čítanie predvolených konštánt, uloženie zmenených s auditom po konštantách, bez zmeny bez zápisu', async () => {
    const v = ok(await vypocetMiestnosti()).vypocet
    expect(v.vypocet).toEqual({ plochaDveri: '1.6', plochaOkna: '1.8', sirkaDveri: '0.8', vyskaDveri: '2', vyskaMiestnosti: '2.6' })
    const ulozene = ok(await ulozVypocetMiestnosti({ ...VYCHODZI, plochaDveri: '1,75', vyskaMiestnosti: '2,8' }, v.verziaRiadku)).vypocet
    expect(ulozene.vypocet).toEqual({ plochaDveri: '1.75', plochaOkna: '1.8', sirkaDveri: '0.8', vyskaDveri: '2', vyskaMiestnosti: '2.8' })
    expect(ulozene.verziaRiadku).toBe(v.verziaRiadku + 1)
    expect(ulozene.zmenene.kto).not.toBeNull()
    const audit = await db()
      .select({ pole: auditLog.pole, stara: auditLog.staraHodnota, nova: auditLog.novaHodnota, operacia: auditLog.operacia, entitaId: auditLog.entitaId })
      .from(auditLog)
      .where(and(eq(auditLog.entita, 'nastavenia'), like(auditLog.pole, 'vypocetMiestnosti.%')))
      .orderBy(auditLog.id)
    expect(audit).toEqual([
      { pole: 'vypocetMiestnosti.plochaDveri', stara: 1.6, nova: 1.75, operacia: 'nastavenia.vypocetMiestnosti', entitaId: '1' },
      { pole: 'vypocetMiestnosti.vyskaMiestnosti', stara: 2.6, nova: 2.8, operacia: 'nastavenia.vypocetMiestnosti', entitaId: '1' },
    ])
    const znova = ok(await ulozVypocetMiestnosti({ ...VYCHODZI, plochaDveri: '1,75', vyskaMiestnosti: '2,80' }, ulozene.verziaRiadku)).vypocet
    expect(znova.verziaRiadku).toBe(ulozene.verziaRiadku)
  })

  it('súbežná úprava, neplatné hodnoty; nová zákazka dostane nové konštanty, existujúca si nechá svoje', async () => {
    const v = ok(await vypocetMiestnosti()).vypocet
    const stara = await db().transaction((tx) => zalozPrazdnuZakazkuDb(tx, { nazov: 'B2 výpočet pred' }, pouzivatelia.admin.id))
    expect(await ulozVypocetMiestnosti(VYCHODZI, v.verziaRiadku - 1)).toMatchObject({ ok: false, dovod: 'konflikt', konflikt: 'subezna', sprava: expect.stringContaining('Načítajte stránku znova') })
    expect(await ulozVypocetMiestnosti({ ...VYCHODZI, plochaOkna: '-1' }, v.verziaRiadku)).toMatchObject({ ok: false, dovod: 'neplatne', pole: 'plochaOkna' })
    expect(await ulozVypocetMiestnosti({ ...VYCHODZI, sirkaDveri: '' }, v.verziaRiadku)).toMatchObject({ ok: false, dovod: 'neplatne', pole: 'sirkaDveri' })
    expect(await ulozVypocetMiestnosti(VYCHODZI, 0)).toMatchObject({ ok: false, dovod: 'neplatne' })
    const nove = ok(await ulozVypocetMiestnosti({ ...VYCHODZI, plochaOkna: '2' }, v.verziaRiadku)).vypocet
    expect(nove.vypocet.plochaOkna).toBe('2')
    const z = await db().transaction((tx) => zalozPrazdnuZakazkuDb(tx, { nazov: 'B2 výpočet po' }, pouzivatelia.admin.id))
    expect(((await nacitajVerziu(db(), z.verziaId)) as NacitanaVerzia).rozpocet.vypocetMiestnosti).toEqual({ plochaDveri: '1.6', plochaOkna: '2', sirkaDveri: '0.8', vyskaDveri: '2', vyskaMiestnosti: '2.6' })
    expect(((await nacitajVerziu(db(), stara.verziaId)) as NacitanaVerzia).rozpocet.vypocetMiestnosti).toEqual({ plochaDveri: '1.75', plochaOkna: '1.8', sirkaDveri: '0.8', vyskaDveri: '2', vyskaMiestnosti: '2.8' })
  })

  it('oprávnenia: Rozpočtár číta, nezapisuje; Čitateľ nečíta', async () => {
    const v = ok(await vypocetMiestnosti()).vypocet
    ako('rozpoctar')
    expect((await vypocetMiestnosti()).ok).toBe(true)
    expect(await ulozVypocetMiestnosti(VYCHODZI, v.verziaRiadku)).toEqual(ZAPIS)
    ako('citatel')
    expect(await vypocetMiestnosti()).toEqual(PRISTUP)
  })
})
