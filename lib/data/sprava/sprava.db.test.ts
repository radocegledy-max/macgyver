/**
 * Dodávatelia, číselníky (merné jednotky, šablóny sekcií a miestností), nastavenia konfigurátorov, texty ponuky
 * a história zmien cez server actions nad testovacou databázou – vrátane oprávnení (Admin / Rozpočtár / Čitateľ).
 */
import { and, asc, eq } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, zatvorDb } from '@/lib/db/klient'
import { auditLog, katalogPolozka } from '@/lib/db/schema'
import {
  detailDodavatela,
  filtreHistorie,
  historiaZmien,
  nastavAktivnehoDodavatela,
  nastaveniaKonfiguratorov,
  textyPonuky,
  ulozTextyPonuky,
  upravDodavatela,
  upravMernuJednotku,
  upravNastavenieKonfiguratora,
  upravSablonuMiestnosti,
  upravSablonuSekcie,
  zalozDodavatela,
  zalozMernuJednotku,
  zalozSablonuMiestnosti,
  zalozSablonuSekcie,
  zmazDodavatela,
  zobrazenieKonfiguratorov,
  zoradKonfiguratory,
  zoradMerneJednotky,
  zoradSablonyMiestnosti,
  zoradSablonySekcii,
  zoznamDodavatelov,
  zoznamMernychJednotiek,
  zoznamSablonMiestnosti,
  zoznamSablonSekcii,
} from '@/lib/sprava/akcie'
import { sablonaNovejZakazkyDb } from '../jadro/zakazky'
import { udajeNastaveni } from '../nastavenia'
import { ok, pripravSpravu, type PouzivateliaTestu, type Rola } from './testy'

vi.mock('next/headers', async () => (await import('@/lib/data/testy/poziadavka')).nextHeaders)

let pouzivatelia: PouzivateliaTestu
let ako: (rola: Rola) => void
const ZAPIS = { ok: false, dovod: 'pristup', sprava: expect.stringContaining('iba administrátor') }
const PRISTUP = { ok: false, dovod: 'pristup', sprava: expect.any(String) }

beforeAll(async () => {
  ;({ pouzivatelia, ako } = await pripravSpravu())
})

beforeEach(() => ako('admin'))

afterAll(async () => {
  await zatvorDb()
})

describe('dodávatelia', () => {
  it('zoznam s počtom položiek, založenie, úprava, súbežná úprava, deaktivácia; zmazať iba bez položiek', async () => {
    const zoznam = ok(await zoznamDodavatelov()).dodavatelia
    expect(zoznam).toHaveLength(27)
    expect(zoznam.map((d) => d.nazov)).toEqual([...zoznam.map((d) => d.nazov)].sort((a, b) => a.localeCompare(b, 'sk')))
    const sPolozkami = zoznam.find((d) => d.pocetPoloziek > 0)!
    expect(sPolozkami.pocetAktivnychPoloziek).toBe(sPolozkami.pocetPoloziek)
    const detail = ok(await detailDodavatela(sPolozkami.id)).dodavatel
    expect(detail.polozky).toHaveLength(sPolozkami.pocetPoloziek)

    const novy = ok(await zalozDodavatela({ nazov: 'Obklady Plus', ico: '12 345 678', email: 'info@obklady.sk' })).dodavatel
    expect(novy).toMatchObject({ nazov: 'Obklady Plus', ico: '12345678', aktivny: true, pocetPoloziek: 0, polozky: [] })
    expect(await zalozDodavatela({ nazov: 'obklady plus' })).toMatchObject({ ok: false, dovod: 'konflikt', sprava: 'Dodávateľ „obklady plus“ už existuje.' })
    expect(await zalozDodavatela({ nazov: 'X', email: 'zly' })).toMatchObject({ ok: false, sprava: 'E-mail nie je platný.' })
    expect(await zalozDodavatela({ nazov: 'X', ico: '12' })).toMatchObject({ ok: false, dovod: 'neplatne' })
    const u = ok(await upravDodavatela(novy.id, { telefon: '+421 900 000 000', web: 'obklady.sk' }, novy.verziaRiadku)).dodavatel
    expect(u).toMatchObject({ telefon: '+421 900 000 000', verziaRiadku: novy.verziaRiadku + 1 })
    expect(await upravDodavatela(novy.id, { web: 'x' }, novy.verziaRiadku)).toMatchObject({ ok: false, dovod: 'konflikt' })
    expect(await upravDodavatela(novy.id, { nazov: sPolozkami.nazov.toUpperCase() })).toMatchObject({ ok: false, dovod: 'konflikt' })
    expect(ok(await nastavAktivnehoDodavatela(novy.id, false)).dodavatel.aktivny).toBe(false)
    expect(ok(await zoznamDodavatelov({ stav: 'neaktivni' })).dodavatelia.map((d) => d.id)).toEqual([novy.id])
    expect(ok(await zoznamDodavatelov({ hladat: 'obklady' })).dodavatelia.map((d) => d.nazov)).toEqual(['Obklady Plus'])

    expect(await zmazDodavatela(sPolozkami.id)).toMatchObject({ ok: false, dovod: 'neplatne', sprava: expect.stringContaining('deaktivovať') })
    expect(ok(await zmazDodavatela(novy.id))).toEqual({ ok: true })
    expect(await detailDodavatela(novy.id)).toMatchObject({ ok: false, dovod: 'neexistuje' })
    // poradie zápisov (bez orderBy by databáza mohla vrátiť riadky v ľubovoľnom poradí – napr. pri inom pláne dotazu)
    const audit = await db().select().from(auditLog).where(and(eq(auditLog.entita, 'dodavatel'), eq(auditLog.entitaId, novy.id))).orderBy(asc(auditLog.id))
    expect(audit.map((a) => [a.operacia, a.pole])).toEqual([
      ['dodavatel.zaloz', null],
      ['dodavatel.uprav', 'telefon'],
      ['dodavatel.uprav', 'web'],
      ['dodavatel.deaktivuj', 'aktivny'],
      ['dodavatel.zmaz', null],
    ])
  })

  it('Rozpočtár číta, nezapisuje; Čitateľ nič', async () => {
    const [d] = ok(await zoznamDodavatelov()).dodavatelia
    ako('rozpoctar')
    expect((await zoznamDodavatelov()).ok).toBe(true)
    expect((await detailDodavatela(d!.id)).ok).toBe(true)
    expect(await zalozDodavatela({ nazov: 'Nový' })).toEqual(ZAPIS)
    expect(await upravDodavatela(d!.id, { web: 'x' })).toEqual(ZAPIS)
    expect(await nastavAktivnehoDodavatela(d!.id, false)).toEqual(ZAPIS)
    expect(await zmazDodavatela(d!.id)).toEqual(ZAPIS)
    ako('citatel')
    expect(await zoznamDodavatelov()).toEqual(PRISTUP)
    expect(await detailDodavatela(d!.id)).toEqual(PRISTUP)
  })
})

describe('číselníky', () => {
  it('merné jednotky: založenie (jedinečná značka bez ohľadu na veľkosť písmen), úprava, deaktivácia, poradie', async () => {
    const j = ok(await zoznamMernychJednotiek()).jednotky
    expect(j.map((x) => x.znacka)).toEqual(['m²', 'bm', 'm', 'ks', 'set', 'bal', 'km', 'hod', 'rol'])
    const po = ok(await zalozMernuJednotku({ znacka: ' kpl ', nazov: 'komplet' })).jednotky
    expect(po.at(-1)).toMatchObject({ znacka: 'kpl', nazov: 'komplet', poradie: 10, aktivna: true })
    expect(await zalozMernuJednotku({ znacka: 'KS' })).toMatchObject({ ok: false, dovod: 'konflikt', sprava: 'Merná jednotka „ks“ už v číselníku je.' })
    expect(await zalozMernuJednotku({ znacka: '' })).toMatchObject({ ok: false, dovod: 'neplatne' })
    const kpl = po.at(-1)!
    ok(await upravMernuJednotku('kpl', { aktivna: false }, kpl.verziaRiadku))
    expect(await upravMernuJednotku('kpl', { nazov: 'x' }, kpl.verziaRiadku)).toMatchObject({ ok: false, dovod: 'konflikt' })
    expect(ok(await zoznamMernychJednotiek({ ibaAktivne: true })).jednotky.map((x) => x.znacka)).not.toContain('kpl')
    const zoradene = ok(await zoradMerneJednotky(['ks', 'm²'])).jednotky
    expect(zoradene.slice(0, 3).map((x) => x.znacka)).toEqual(['ks', 'm²', 'bm'])
    expect(await zoradMerneJednotky(['nic'])).toMatchObject({ ok: false, dovod: 'neplatne' })
    expect(await upravMernuJednotku('neexistuje', { nazov: 'x' })).toMatchObject({ ok: false, dovod: 'neexistuje' })
  })

  it('šablóny sekcií: zoznam s počtom položiek, založenie, premenovanie premenuje aj sekciu položiek cenníka, poradie, deaktivácia', async () => {
    const dvere = ok(await zoznamSablonSekcii('dvere')).sablony
    expect(dvere.map((s) => [s.nazov, s.pocetPoloziek])).toEqual([
      ['Vstupné dvere bezpečnostné', 5],
      ['Bezobložkové stavebné púzdro', 1],
      ['Interiérové dvere', 2],
      ['Interiérové dvere posuvné do púzdra', 1],
      ['Kovanie', 2],
    ])
    expect(ok(await zoznamSablonSekcii()).sablony).toHaveLength(48)
    const nova = ok(await zalozSablonuSekcie({ modulKod: 'dvere', nazov: 'Garážové brány' })).sablony.at(-1)!
    expect(nova).toMatchObject({ nazov: 'Garážové brány', poradie: 6, pocetPoloziek: 0 })
    expect(await zalozSablonuSekcie({ modulKod: 'dvere', nazov: 'KOVANIE' })).toMatchObject({ ok: false, dovod: 'konflikt' })
    expect(await zalozSablonuSekcie({ modulKod: 'okna', nazov: 'Kovanie' })).toMatchObject({ ok: true })

    const interier = dvere.find((s) => s.nazov === 'Interiérové dvere')!
    const r = ok(await upravSablonuSekcie(interier.id, { nazov: 'Dvere interiérové' }, interier.verziaRiadku))
    expect(r.premenovanePolozky).toBe(2)
    expect(r.sablony.find((s) => s.id === interier.id)).toMatchObject({ nazov: 'Dvere interiérové', pocetPoloziek: 2 })
    const polozky = await db().select({ sekcia: katalogPolozka.sekcia }).from(katalogPolozka).where(eq(katalogPolozka.modulKod, 'dvere'))
    expect(polozky.filter((p) => p.sekcia === 'Dvere interiérové')).toHaveLength(2)
    expect(polozky.some((p) => p.sekcia === 'Interiérové dvere')).toBe(false)
    expect(await upravSablonuSekcie(interier.id, { nazov: 'Kovanie' })).toMatchObject({ ok: false, dovod: 'konflikt' })
    // iná veľkosť písmen toho istého názvu je povolená (premenuje)
    expect(ok(await upravSablonuSekcie(interier.id, { nazov: 'DVERE interiérové' })).premenovanePolozky).toBe(2)

    const zoradene = ok(await zoradSablonySekcii('dvere', [nova.id])).sablony
    expect(zoradene[0]!.id).toBe(nova.id)
    ok(await upravSablonuSekcie(nova.id, { aktivna: false }))
    expect((await sablonaNovejZakazkyDb(db())).sekcie.dvere).not.toContain('Garážové brány')
  })

  it('šablóny miestností: založenie, jedinečný kód, úprava, poradie', async () => {
    const m = ok(await zoznamSablonMiestnosti()).miestnosti
    // 8 kódov zo vzoru + 9 šablón z ukážky dynamického konfigurátora (definicie-seed.ts)
    expect(m.map((x) => x.kod)).toEqual(['1.01', '1.02', '1.03', '1.04', '1.08', '2.01', '2.02', '2.03', 'obyvacka', 'kuchyna', 'spalna', 'detska-izba', 'kupelna', 'wc', 'chodba', 'komora', 'balkon'])
    const po = ok(await zalozSablonuMiestnosti({ kod: '1.05', nazov: 'Kúpeľňa' })).miestnosti
    expect(po.at(-1)).toMatchObject({ kod: '1.05', nazov: 'Kúpeľňa', poradie: 18 })
    expect(await zalozSablonuMiestnosti({ kod: '1.01' })).toMatchObject({ ok: false, dovod: 'konflikt' })
    const chodba = po[0]!
    expect(ok(await upravSablonuMiestnosti(chodba.id, { nazov: 'Chodba' }, chodba.verziaRiadku)).miestnosti[0]).toMatchObject({ kod: '1.01', nazov: 'Chodba' })
    expect(await upravSablonuMiestnosti(chodba.id, { kod: '1.02' })).toMatchObject({ ok: false, dovod: 'konflikt' })
    const zoradene = ok(await zoradSablonyMiestnosti([po.at(-1)!.id])).miestnosti
    expect(zoradene[0]!.kod).toBe('1.05')
  })

  it('Rozpočtár číselníky číta, nezapisuje; Čitateľ nič', async () => {
    ako('rozpoctar')
    expect((await zoznamMernychJednotiek()).ok).toBe(true)
    expect((await zoznamSablonSekcii('dvere')).ok).toBe(true)
    expect((await zoznamSablonMiestnosti()).ok).toBe(true)
    expect(await zalozMernuJednotku({ znacka: 'x' })).toEqual(ZAPIS)
    expect(await zalozSablonuSekcie({ modulKod: 'dvere', nazov: 'x' })).toEqual(ZAPIS)
    expect(await zalozSablonuMiestnosti({ kod: '9.99' })).toEqual(ZAPIS)
    expect(await zoradMerneJednotky(['ks'])).toEqual(ZAPIS)
    ako('citatel')
    expect(await zoznamMernychJednotiek()).toEqual(PRISTUP)
    expect(await zoznamSablonSekcii()).toEqual(PRISTUP)
    expect(await zoznamSablonMiestnosti()).toEqual(PRISTUP)
  })
})

describe('konfigurátory a texty ponuky', () => {
  it('nastavenia 18 konfigurátorov: úprava (prirážka v %, prázdna = z Nastavení), poradie dlaždíc, zobrazenie pre každého', async () => {
    const n = ok(await nastaveniaKonfiguratorov())
    expect(n.predvolenaPrirazka).toBe('0.2')
    expect(n.moduly).toHaveLength(18)
    expect(n.moduly[1]).toMatchObject({ kod: 'stavba-material', poradie: 2, predvolenaPrirazka: '0.1', efektivnaPrirazka: '0.1', skryty: false, predvoleneZapnuty: false })
    const okna = n.moduly.find((m) => m.kod === 'okna')!
    const u = ok(await upravNastavenieKonfiguratora('okna', { skryty: true, predvoleneZapnuty: true, predvolenaPrirazka: '' }, okna.verziaRiadku ?? undefined))
    expect(u.moduly.find((m) => m.kod === 'okna')).toMatchObject({ skryty: true, predvoleneZapnuty: true, predvolenaPrirazka: null, efektivnaPrirazka: '0.2' })
    expect(await upravNastavenieKonfiguratora('okna', { skryty: false }, okna.verziaRiadku ?? undefined)).toMatchObject({ ok: false, dovod: 'konflikt' })
    expect(ok(await upravNastavenieKonfiguratora('okna', { predvolenaPrirazka: '17,5 %' })).moduly.find((m) => m.kod === 'okna')?.predvolenaPrirazka).toBe('0.175')
    expect(await upravNastavenieKonfiguratora('okna', { predvolenaPrirazka: '-5' })).toMatchObject({ ok: false, dovod: 'neplatne' })
    expect(await upravNastavenieKonfiguratora('nic', { skryty: true })).toMatchObject({ ok: false, dovod: 'neexistuje' })
    const z = ok(await zoradKonfiguratory(['klimatizacie', 'stavba-praca']))
    expect(z.moduly.slice(0, 3).map((m) => m.kod)).toEqual(['klimatizacie', 'stavba-praca', 'stavba-material'])
    ako('citatel')
    const zobrazenie = ok(await zobrazenieKonfiguratorov()).konfiguratory
    expect(zobrazenie[0]).toEqual({ kod: 'klimatizacie', poradie: 1, skryty: false, popis: '' })
    expect(zobrazenie.find((m) => m.kod === 'okna')?.skryty).toBe(true)
    expect(await nastaveniaKonfiguratorov()).toEqual(PRISTUP)
    ako('rozpoctar')
    expect(await nastaveniaKonfiguratorov()).toEqual(PRISTUP)
    expect(await upravNastavenieKonfiguratora('okna', { skryty: false })).toEqual(ZAPIS)
  })

  it('texty ponuky: predvolená platnosť 30 dní, uloženie s verziou nastavení, validácia, čítanie pre každého', async () => {
    const t = ok(await textyPonuky()).texty
    expect(t).toMatchObject({ uvod: '', zaver: '', platnostDni: 30 })
    const u = ok(await ulozTextyPonuky({ uvod: ' Dobrý deň,\r\nposielame ponuku. ', zaver: 'S pozdravom', platnostDni: 14 }, t.verziaRiadku)).texty
    expect(u).toMatchObject({ uvod: 'Dobrý deň,\nposielame ponuku.', zaver: 'S pozdravom', platnostDni: 14, verziaRiadku: t.verziaRiadku + 1 })
    expect(await ulozTextyPonuky({ uvod: '', zaver: '', platnostDni: 30 }, t.verziaRiadku)).toMatchObject({ ok: false, dovod: 'konflikt' })
    expect(await ulozTextyPonuky({ uvod: '', zaver: '', platnostDni: 0 }, u.verziaRiadku)).toMatchObject({ ok: false, sprava: 'Platnosť ponuky je 1 až 365 dní.' })
    // verzia riadku je spoločná s ostatnými Nastaveniami
    expect(ok(await udajeNastaveni()).nastavenia.verziaRiadku).toBe(u.verziaRiadku)
    ako('citatel')
    expect(ok(await textyPonuky()).texty.platnostDni).toBe(14)
    expect(await ulozTextyPonuky({ uvod: '', zaver: '', platnostDni: 30 }, u.verziaRiadku)).toEqual(ZAPIS)
  })
})

describe('história zmien', () => {
  it('stránkovanie a filtre (operácia presne aj predponou, entita, používateľ, obdobie, zdroj); iba Admin', async () => {
    const vsetko = ok(await historiaZmien({ naStranu: 10 }))
    expect(vsetko.polozky).toHaveLength(10)
    expect(vsetko.spolu).toBeGreaterThan(1000)
    expect(vsetko.polozky[0]!.kedy >= vsetko.polozky[9]!.kedy).toBe(true)
    const dodavatelia = ok(await historiaZmien({ operacia: 'dodavatel.', naStranu: 100 }))
    expect(dodavatelia.polozky.length).toBeGreaterThan(0)
    expect(dodavatelia.polozky.every((z) => z.operacia?.startsWith('dodavatel.'))).toBe(true)
    expect(dodavatelia.polozky.every((z) => z.kto?.id === pouzivatelia.admin.id && z.kto.meno === 'Test admin' && z.zdroj === 'rucne')).toBe(true)
    const presne = ok(await historiaZmien({ operacia: 'dodavatel.zaloz' }))
    expect(presne.polozky.every((z) => z.operacia === 'dodavatel.zaloz' && z.pole === null)).toBe(true)
    const system = ok(await historiaZmien({ zdroj: 'system', entita: 'merna_jednotka' }))
    expect(system.spolu).toBe(9)
    const vzor = ok(await historiaZmien({ entita: 'polozka', naStranu: 1 }))
    expect(vzor.polozky[0]).toMatchObject({ zakazka: { nazov: 'VZOR – s klimatizáciami' }, verziaCislo: 1, zdroj: 'import' })
    const zakazkaId = vzor.polozky[0]!.zakazka!.id
    expect(ok(await historiaZmien({ zakazkaId, naStranu: 500 })).polozky.every((z) => z.zakazka?.id === zakazkaId)).toBe(true)
    expect(ok(await historiaZmien({ ktoId: pouzivatelia.admin.id })).polozky.every((z) => z.kto?.id === pouzivatelia.admin.id)).toBe(true)
    expect(ok(await historiaZmien({ od: '2000-01-01', do: '2000-12-31' })).spolu).toBe(0)
    expect(ok(await historiaZmien({ od: '1. 1. 2000' })).spolu).toBe(vsetko.spolu)
    expect(await historiaZmien({ od: 'včera' })).toMatchObject({ ok: false, dovod: 'neplatne' })
    // starú a novú hodnotu vráti ako JSON (čísla ako desatinné reťazce)
    const prirazka = ok(await historiaZmien({ entita: 'nastavenie_modulu', operacia: 'konfigurator.uprav', naStranu: 100 })).polozky.find((z) => z.pole === 'predvolenaPrirazka')
    expect(prirazka).toBeDefined()
    expect(typeof (prirazka!.nova ?? '')).toBe('string')

    const f = ok(await filtreHistorie())
    expect(f.operacie).toContain('sprava.naplnenie')
    expect(f.entity).toEqual(expect.arrayContaining(['katalog_polozka', 'dodavatel', 'polozka']))
    expect(f.pouzivatelia.map((p) => p.id)).toContain(pouzivatelia.admin.id)
    expect(f.zakazky.map((z) => z.nazov)).toContain('VZOR – s klimatizáciami')

    ako('rozpoctar')
    expect(await historiaZmien()).toEqual(PRISTUP)
    expect(await filtreHistorie()).toEqual(PRISTUP)
  })
})
