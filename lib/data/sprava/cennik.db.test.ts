/**
 * Cenník cez server actions nad testovacou databázou: oprávnenia (Admin zapisuje, Rozpočtár číta, Čitateľ nič),
 * zoznam s filtrami a stránkovaním, detail s históriou cien, založenie, úprava a súbežná úprava, archivácia,
 * duplikácia, nová cena, hromadné akcie, použitie v zákazkách, cenník modulu pre konfigurátor, hľadanie, „Uložiť do
 * cenníka“ a odkaz na cenník pri ukladaní dávky. AI nad katalógom ostáva funkčná.
 */
import { and, eq, inArray, sql } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { nacitajKatalog } from '@/lib/ai/data'
import { polozkaZCennika } from '@/lib/cennik'
import { db, zatvorDb } from '@/lib/db/klient'
import { auditLog, dodavatel, katalogCena, katalogPolozka } from '@/lib/db/schema'
import { pridajPolozku, type Davka } from '@/lib/operacie'
import { nacitajVerziu } from '../jadro/riadky'
import { ulozDavkuDb } from '../jadro/ukladanie'
import { poslednaVerzia, VZOR_ZAKAZKA_ID, zalozZakazkuZoVzoruDb } from '../jadro/zakazky'
import {
  archivujPolozkyCennika,
  cennikModulu,
  detailPolozkyCennika,
  duplikujPolozkuCennika,
  hladajVCenniku,
  novaCenaPolozky,
  presunDoSekcie,
  ulozDoCennika,
  upravPolozkuCennika,
  zalozPolozkuCennika,
  zmenCenyOPercento,
  zoznamCennika,
} from '@/lib/sprava/akcie'
import { dnesnyDatum } from '@/lib/cennik'
import { POPIS_PRIKLADU_CENY } from '../jadro/definicie'
import { polozkyZNaplnenia } from '@/lib/db/testy/bez-definicie'
import { KODY_REGISTRA } from '@/lib/testy/naplnenie'
import { ok, pripravSpravu, type PouzivateliaTestu, type Rola } from './testy'

vi.mock('next/headers', async () => (await import('@/lib/data/testy/poziadavka')).nextHeaders)

let pouzivatelia: PouzivateliaTestu
let ako: (rola: Rola) => void

const PRISTUP = { ok: false, dovod: 'pristup', sprava: expect.any(String) }

async function idPodlaNazvu(nazov: string): Promise<string> {
  const [k] = await db().select({ id: katalogPolozka.id }).from(katalogPolozka).where(eq(katalogPolozka.nazov, nazov))
  if (!k) throw new Error(nazov)
  return k.id
}

beforeAll(async () => {
  ;({ pouzivatelia, ako } = await pripravSpravu())
})

beforeEach(() => ako('admin'))

afterAll(async () => {
  await zatvorDb()
})

describe('oprávnenia', () => {
  it('Rozpočtár cenník číta (zoznam, detail, cenník modulu, hľadanie), ale nezapisuje; Čitateľ nedostane nič', async () => {
    const id = await idPodlaNazvu('Penetrácia hĺbková')
    ako('rozpoctar')
    expect((await zoznamCennika({ naStranu: 5 })).ok).toBe(true)
    expect((await detailPolozkyCennika(id)).ok).toBe(true)
    expect((await cennikModulu('stavba-praca')).ok).toBe(true)
    expect((await hladajVCenniku('penetr')).ok).toBe(true)
    const zapis = { ok: false, dovod: 'pristup', sprava: expect.stringContaining('iba administrátor') }
    expect(await zalozPolozkuCennika({ nazov: 'X', modulKod: 'podlaha' })).toEqual(zapis)
    expect(await upravPolozkuCennika(id, { nazov: 'Y' })).toEqual(zapis)
    expect(await archivujPolozkyCennika([id])).toEqual(zapis)
    expect(await duplikujPolozkuCennika(id)).toEqual(zapis)
    expect(await novaCenaPolozky(id, { nakupMj: '5' })).toEqual(zapis)
    expect(await zmenCenyOPercento({ ids: [id], percento: '5' })).toEqual(zapis)
    expect(await presunDoSekcie([id], 'Iné')).toEqual(zapis)
    ako('citatel')
    expect(await zoznamCennika()).toEqual(PRISTUP)
    expect(await detailPolozkyCennika(id)).toEqual(PRISTUP)
    expect(await cennikModulu('stavba-praca')).toEqual(PRISTUP)
    expect(await hladajVCenniku('penetr')).toEqual(PRISTUP)
    expect(await zalozPolozkuCennika({ nazov: 'X', modulKod: 'podlaha' })).toEqual(PRISTUP)
    expect(await db().select().from(auditLog).where(eq(auditLog.operacia, 'cennik.zaloz'))).toEqual([])
  })
})

/**
 * Čo do cenníka pridali naplnenia konfigurátorov 06 – 18 z registra (k17, pribúdajú s definičnými balíkmi): nové položky
 * a položky vzoru bez ceny, ktoré dostali cenu „príklad“ – počty testov ostávajú počtami 01 – 05.
 */
async function zRegistra(): Promise<{ nove: number; sPrikladom: number }> {
  const kody = `{${[...KODY_REGISTRA].join(',')}}`
  const nove = [...(await polozkyZNaplnenia(db()))]
  const vModuloch = nove.length === 0 ? [] : await db().select({ id: katalogPolozka.id }).from(katalogPolozka).where(and(inArray(katalogPolozka.id, nove), sql`${katalogPolozka.modulKod} = any(${kody}::text[])`))
  const [r] = (
    await db().execute<{ n: number }>(sql`
      select count(distinct c.katalog_polozka_id)::int n from katalog_cena c join katalog_polozka k on k.id = c.katalog_polozka_id
      where c.zdroj_popis = ${POPIS_PRIKLADU_CENY} and k.modul_kod = any(${kody}::text[])
        and not exists (select 1 from audit_log a where a.entita = 'katalog_polozka' and a.entita_id = k.id::text and a.pole is null and a.operacia = 'sprava.naplnenie')`)
  ).rows
  return { nove: vModuloch.length, sPrikladom: r?.n ?? 0 }
}

describe('zoznam a detail', () => {
  it('filtre (konfigurátor, sekcia, nezaradené, dodávateľ, bez ceny, hľadanie bez diakritiky) a stránkovanie', async () => {
    const vsetko = ok(await zoznamCennika({ naStranu: 500 }))
    const registra = await zRegistra()
    // 349 položiek zo vzoru + 16 príkladov pre dynamický konfigurátor 01 + 5 nových pre 02 + 3 nové pre 03 + 5 nových
    // pre 04 + 2 nové pre 05 (naplnSpravu, definicie-seed) + nové položky konfigurátorov 06 – 18 (register naplnení)
    expect(vsetko.spolu).toBe(380 + registra.nove)
    // poradie: modul podľa lib/moduly, sekcia podľa šablóny, poradie
    expect(vsetko.polozky[0]).toMatchObject({ modulKod: 'stavba-praca', sekcia: 'Práce búracie' })
    const stavba = ok(await zoznamCennika({ modul: 'stavba-praca', naStranu: 500 }))
    expect(stavba.spolu).toBe(51 + 16)
    expect([...new Set(stavba.polozky.map((p) => p.sekcia))].slice(0, 3)).toEqual(['Práce búracie', 'Práce murárske', 'Montáž dverí'])
    const murarske = ok(await zoznamCennika({ modul: 'stavba-praca', sekcia: 'práce MURÁRSKE', naStranu: 500 }))
    expect(murarske.polozky.every((p) => p.sekcia === 'Práce murárske')).toBe(true)
    expect(ok(await zoznamCennika({ sekcia: '' })).spolu).toBe(0)
    const bezCeny = ok(await zoznamCennika({ bezCeny: true, naStranu: 500 }))
    // s cenou: 282 zo vzoru, 16 príkladov 01, 40 príkladov 02 (35 položkám vzoru bez ceny + 5 novým); nové položky
    // 03 a 04 majú cenu „príklad“ (počet bez ceny sa nemení); 06 – 18 dajú „príklad“ aj položkám vzoru bez ceny (K4)
    expect(bezCeny.spolu).toBe(370 - 282 - 16 - 40 - registra.sPrikladom)
    expect(bezCeny.polozky.every((p) => p.cena === null && p.rezim === 'bezCeny' && p.predajMj === null)).toBe(true)
    expect(ok(await zoznamCennika({ hladat: 'penetracia hlbkova' })).polozky.map((p) => p.nazov)).toEqual(['Penetrácia hĺbková'])
    const strana2 = ok(await zoznamCennika({ naStranu: 100, strana: 2 }))
    const stran = Math.ceil((380 + registra.nove) / 100)
    expect(strana2).toMatchObject({ strana: 2, naStranu: 100, pocetStran: stran, spolu: 380 + registra.nove })
    expect(strana2.polozky).toHaveLength(100)
    expect(ok(await zoznamCennika({ naStranu: 100, strana: 99 })).strana).toBe(stran)
    const sDodavatelom = vsetko.polozky.find((p) => p.dodavatel)!
    expect(ok(await zoznamCennika({ dodavatelId: sDodavatelom.dodavatel!.id, naStranu: 500 })).polozky.every((p) => p.dodavatel?.id === sDodavatelom.dodavatel!.id)).toBe(true)
    expect(ok(await zoznamCennika({ dodavatelId: 'bez', naStranu: 500 })).polozky.every((p) => p.dodavatel === null)).toBe(true)
    expect(await zoznamCennika({ naStranu: 0 })).toMatchObject({ ok: false, dovod: 'neplatne' })
  })

  it('riadok: aktuálna cena, režim, predaj pri predvolenej prirážke modulu (engine), použitie v zákazkách', async () => {
    const z = ok(await zoznamCennika({ hladat: 'Stierkovanie stien - sadrová' })).polozky[0]!
    expect(z).toMatchObject({ rezim: 'inherit', prirazka: '0.2', pouzitaVZakazkach: 1, predvolenaVazba: 'steny', aktivna: true })
    expect(z.cena).toMatchObject({ zdroj: 'import', zdrojZakazka: { id: VZOR_ZAKAZKA_ID } })
    expect(z.predajMj).toBe(String(Number(z.cena!.nakupMj) * 1.2))
    const d = ok(await detailPolozkyCennika(z.id)).polozka
    expect(d.ceny).toHaveLength(1)
    expect(d.zakazky).toEqual([{ id: VZOR_ZAKAZKA_ID, nazov: 'VZOR – s klimatizáciami', archivovana: false, poslednaVerzia: 1 }])
    expect(await detailPolozkyCennika('00000000-0000-4000-8000-000000000000')).toMatchObject({ ok: false, dovod: 'neexistuje' })
    expect(await detailPolozkyCennika('zle')).toMatchObject({ ok: false, dovod: 'neexistuje' })
  })
})

describe('zápis', () => {
  it('založenie s prvou cenou (percentá, čiarka), poradie na koniec sekcie, audit; validácia a jedinečný kód', async () => {
    const p = ok(
      await zalozPolozkuCennika({
        nazov: '  Lepidlo na obklad  ',
        mj: 'bal',
        modulKod: 'stavba-material',
        sekcia: 'Materiál stavebný',
        kod: 'LEP-1',
        udaje: { vyrobca: ' Mapei ', rozmer: '' },
        predvoleneMnozstvo: '2,5',
        cena: { nakupMj: '12,50', cennikovaCena: '', rabat: '' },
      }),
    ).polozka
    expect(p).toMatchObject({ nazov: 'Lepidlo na obklad', kod: 'LEP-1', udaje: { vyrobca: 'Mapei' }, predvoleneMnozstvo: '2.5', rezim: 'inherit', prirazka: '0.1', predajMj: '13.75' })
    expect(p.poradie).toBeGreaterThan(40)
    expect(p.cena).toMatchObject({ nakupMj: '12.5', zdroj: 'rucne', platnostOd: dnesnyDatum(), vytvoril: 'Test admin' })
    const audit = await db().select().from(auditLog).where(and(eq(auditLog.entitaId, p.id), eq(auditLog.entita, 'katalog_polozka')))
    expect(audit.map((a) => [a.pole, a.operacia, a.zdroj, a.ktoId])).toEqual([
      [null, 'cennik.zaloz', 'rucne', pouzivatelia.admin.id],
      ['cena', 'cennik.zaloz', 'rucne', pouzivatelia.admin.id],
    ])
    expect(await zalozPolozkuCennika({ nazov: 'Iné', modulKod: 'podlaha', kod: 'LEP-1' })).toMatchObject({ ok: false, dovod: 'konflikt', sprava: expect.stringContaining('LEP-1') })
    expect(await zalozPolozkuCennika({ nazov: ' ', modulKod: 'podlaha' })).toMatchObject({ ok: false, sprava: 'Zadajte názov položky.' })
    expect(await zalozPolozkuCennika({ nazov: 'X', modulKod: 'neznamy' })).toMatchObject({ ok: false, sprava: 'Vyberte konfigurátor.' })
    expect(await zalozPolozkuCennika({ nazov: 'X', modulKod: 'podlaha', udaje: { miestnost: '1.01' } })).toMatchObject({ ok: false, dovod: 'neplatne' })
    expect(await zalozPolozkuCennika({ nazov: 'X', modulKod: 'podlaha', predvoleneMnozstvo: '0' })).toMatchObject({ ok: false, dovod: 'neplatne' })
    expect(await zalozPolozkuCennika({ nazov: 'X', modulKod: 'podlaha', cena: { nakupMj: '-1' } })).toMatchObject({ ok: false, dovod: 'neplatne' })
    expect(await zalozPolozkuCennika({ nazov: 'X', modulKod: 'podlaha', cena: {} })).toMatchObject({ ok: false, sprava: 'Zadajte nákup / MJ alebo cenníkovú cenu.' })
    expect(await zalozPolozkuCennika({ nazov: 'X', modulKod: 'podlaha', dodavatelId: '00000000-0000-4000-8000-000000000000' })).toMatchObject({ ok: false, dovod: 'neexistuje' })
  })

  it('úprava: iba zmenené polia do auditu, súbežná úprava (konflikt s menom), nič nezmenené = bez zápisu', async () => {
    const id = await idPodlaNazvu('Penetrácia hĺbková')
    const pred = ok(await detailPolozkyCennika(id)).polozka
    const u = ok(await upravPolozkuCennika(id, { sekcia: 'Materiál ostatný', poznamka: 'interné', predvolenaVazba: 'steny', nazov: pred.nazov }, pred.verziaRiadku)).polozka
    expect(u).toMatchObject({ sekcia: 'Materiál ostatný', poznamka: 'interné', predvolenaVazba: 'steny', verziaRiadku: pred.verziaRiadku + 1, zmenene: { kto: 'Test admin' } })
    const audit = await db().select().from(auditLog).where(and(eq(auditLog.entitaId, id), eq(auditLog.operacia, 'cennik.uprav')))
    expect(audit.map((a) => a.pole).sort()).toEqual(['poznamka', 'predvolenaVazba', 'sekcia'])
    expect(await upravPolozkuCennika(id, { poznamka: 'iná' }, pred.verziaRiadku)).toMatchObject({ ok: false, dovod: 'konflikt', sprava: expect.stringContaining('Test admin') })
    expect(ok(await upravPolozkuCennika(id, { poznamka: 'interné' }, u.verziaRiadku)).polozka.verziaRiadku).toBe(u.verziaRiadku)
    expect(await upravPolozkuCennika(id, {})).toMatchObject({ ok: false, sprava: 'Zmena neobsahuje žiadne pole.' })
    expect(await upravPolozkuCennika(id, { predvolenaVazba: 'Steny' })).toMatchObject({ ok: false, dovod: 'neplatne' })
    expect(await upravPolozkuCennika(id, { poznamka: 'x' }, 0)).toMatchObject({ ok: false, dovod: 'neplatne' })
  })

  it('archivácia a obnova (aj hromadne), AI katalóg archivované nevidí; duplikácia s cenou', async () => {
    const id = await idPodlaNazvu('Samonivelizačná hmota')
    const dvere = await idPodlaNazvu('ZÁRUBŇA OBLÔŽKOVÁ')
    const a = ok(await archivujPolozkyCennika([id, dvere]))
    expect(a).toMatchObject({ zmenene: 2, preskocene: [] })
    expect(ok(await archivujPolozkyCennika([id])).preskocene).toEqual([{ id, nazov: 'Samonivelizačná hmota', dovod: 'už je archivovaná' }])
    expect(ok(await zoznamCennika({ archivovane: 'archivovane' })).spolu).toBe(2)
    expect((await nacitajKatalog(db())).some((k) => k.id === dvere)).toBe(false)
    expect(ok(await archivujPolozkyCennika([id, dvere], false)).zmenene).toBe(2)
    expect((await nacitajKatalog(db())).find((k) => k.id === dvere)).toMatchObject({ nazov: 'ZÁRUBŇA OBLÔŽKOVÁ', ceny: [expect.objectContaining({ zdroj: 'import' })] })

    const kopia = ok(await duplikujPolozkuCennika(dvere)).polozka
    expect(kopia).toMatchObject({ nazov: 'ZÁRUBŇA OBLÔŽKOVÁ (kópia)', kod: null, sekcia: 'Interiérové dvere', modulKod: 'dvere', pouzitaVZakazkach: 0 })
    expect(kopia.cena).toMatchObject({ zdroj: 'rucne', platnostOd: dnesnyDatum(), zdrojPopis: 'kópia položky „ZÁRUBŇA OBLÔŽKOVÁ“' })
    expect(kopia.cena?.nakupMj).toBe(ok(await detailPolozkyCennika(dvere)).polozka.cena?.nakupMj)
  })

  it('nová cena s platnosťou (budúca sa ešte neuplatní), história sa neprepisuje; cenníková cena → režim list', async () => {
    // položka bez ceny, ktorú konfigurátor 02 nepoužíva (príklad by mal novší dátum platnosti)
    const id = await idPodlaNazvu('Poter cementový')
    const p1 = ok(await novaCenaPolozky(id, { nakupMj: '3,40', platnostOd: '1. 1. 2026', zdrojPopis: 'cenník Baumit 2026' })).polozka
    expect(p1.cena).toMatchObject({ nakupMj: '3.4', platnostOd: '2026-01-01', zdrojPopis: 'cenník Baumit 2026', zdroj: 'rucne' })
    const p2 = ok(await novaCenaPolozky(id, { cennikovaCena: '5', rabat: '20', platnostOd: '2099-01-01' })).polozka
    expect(p2.cena?.nakupMj).toBe('3.4')
    expect(p2.buducaCena).toMatchObject({ platnostOd: '2099-01-01', cennikovaCena: '5', rabat: '0.2' })
    expect(p2.ceny.map((c) => c.platnostOd)).toEqual(['2099-01-01', '2026-01-01'])
    const p3 = ok(await novaCenaPolozky(id, { cennikovaCena: '5', rabat: '20' })).polozka
    expect(p3).toMatchObject({ rezim: 'list', nakupMj: '4', predajMj: '5' })
    expect(await novaCenaPolozky(id, { nakupMj: '1', platnostOd: '31. 2. 2026' })).toMatchObject({ ok: false, dovod: 'neplatne' })
    expect(await novaCenaPolozky(id, { cennikovaCena: '5', rabat: '120' })).toMatchObject({ ok: false, dovod: 'neplatne' })
    const audit = await db().select().from(auditLog).where(and(eq(auditLog.entitaId, id), eq(auditLog.pole, 'cena')))
    expect(audit).toHaveLength(3)
  })

  it('hromadne: zmena cien o percento (nový záznam, bez ceny preskočené) a presun do sekcie', async () => {
    const s = await idPodlaNazvu('Stierkovanie stien - sadrová omietka')
    // položka bez ceny, ktorú konfigurátor 02 nepoužíva (inak by mala cenu „príklad“)
    const bez = await idPodlaNazvu('Omietka jadrova jednovrstvová')
    const pred = ok(await detailPolozkyCennika(s)).polozka.cena!
    const v = ok(await zmenCenyOPercento({ ids: [s, bez], percento: '10' }))
    expect(v).toEqual({ ok: true, zmenene: 1, preskocene: [{ id: bez, nazov: 'Omietka jadrova jednovrstvová', dovod: 'nemá cenu' }] })
    const po = ok(await detailPolozkyCennika(s)).polozka
    expect(po.ceny).toHaveLength(2)
    expect(Number(po.cena!.nakupMj)).toBeCloseTo(Number(pred.nakupMj) * 1.1, 4)
    expect(po.cena!.zdrojPopis).toBe('hromadná zmena +10 %')
    expect(await zmenCenyOPercento({ ids: [s], percento: '0' })).toMatchObject({ ok: false, dovod: 'neplatne' })
    expect(await zmenCenyOPercento({ ids: [], percento: '5' })).toMatchObject({ ok: false, sprava: 'Vyberte aspoň jednu položku.' })

    const p = ok(await presunDoSekcie([s, bez], 'Ostatné práce'))
    expect(p.zmenene).toBe(2)
    expect(ok(await presunDoSekcie([s], 'Ostatné práce')).preskocene).toEqual([{ id: s, nazov: '', dovod: 'už je v tejto sekcii' }])
    expect(ok(await detailPolozkyCennika(bez)).polozka.sekcia).toBe('Ostatné práce')
  })
})

describe('konfigurátor', () => {
  it('cenník modulu: sekcie v poradí šablóny (aj prázdne), ceny a predaj pri prirážke zákazky, dodávatelia', async () => {
    const c = ok(await cennikModulu('dvere'))
    // bez položiek, ktoré pridalo naplnenie konfigurátora 11 (k17)
    const nove = await polozkyZNaplnenia(db(), 'dvere')
    expect(c.sekcie.map((s) => [s.nazov, s.polozky.filter((p) => !nove.has(p.id)).length])).toEqual([
      ['Vstupné dvere bezpečnostné', 5],
      ['Bezobložkové stavebné púzdro', 1],
      ['Interiérové dvere', 3],
      ['Interiérové dvere posuvné do púzdra', 1],
      ['Kovanie', 2],
    ])
    expect(c.pocetPoloziek).toBe(12 + nove.size)
    const zarubna = c.sekcie[2]!.polozky.find((p) => p.nazov === 'ZÁRUBŇA OBLÔŽKOVÁ')!
    expect(zarubna).toMatchObject({ modulKod: 'dvere', rezim: 'inherit', cenaPlatiOd: expect.any(String), udaje: { vyrobca: 'Solodoor' } })
    const s25 = ok(await cennikModulu('dvere', { prirazka: '0.25' }))
    const z25 = s25.sekcie[2]!.polozky.find((p) => p.id === zarubna.id)!
    expect(z25.predajMj).toBe(String(Number(zarubna.nakupMj) * 1.25))
    expect(c.dodavatelia.map((d) => d.nazov)).toEqual([...c.dodavatelia.map((d) => d.nazov)].sort((a, b) => a.localeCompare(b, 'sk')))
    expect(c.dodavatelia.every((d) => d.aktivny)).toBe(true)
    // dodávateľ deaktivovaný v Správe, ktorý má položky, ostane vo filtri označený a na konci
    const prvy = c.dodavatelia[0]!
    await db().update(dodavatel).set({ aktivny: false }).where(eq(dodavatel.id, prvy.id))
    try {
      const bez = ok(await cennikModulu('dvere')).dodavatelia
      expect(bez.at(-1)).toEqual({ id: prvy.id, nazov: prvy.nazov, aktivny: false })
      expect(bez.slice(0, -1).every((d) => d.aktivny)).toBe(true)
    } finally {
      await db().update(dodavatel).set({ aktivny: true }).where(eq(dodavatel.id, prvy.id))
    }
    expect(await cennikModulu('nic')).toMatchObject({ ok: false, dovod: 'neexistuje' })
    expect(await cennikModulu('dvere', { prirazka: '-1' })).toMatchObject({ ok: false, dovod: 'neplatne' })
    // archivovaná položka v konfigurátore nie je
    await archivujPolozkyCennika([zarubna.id])
    expect(ok(await cennikModulu('dvere')).pocetPoloziek).toBe(11 + nove.size)
    await archivujPolozkyCennika([zarubna.id], false)
  })

  it('výber z cenníka = platná operácia polozka.pridaj s odkazom na cenník, ktorú ukladanie zapíše do DB', async () => {
    const z = await db().transaction((tx) => zalozZakazkuZoVzoruDb(tx, { nazov: 'Konfigurátor' }, pouzivatelia.admin.id))
    const stav = (await nacitajVerziu(db(), z.verziaId))!
    const m = stav.rozpocet.moduly.find((x) => x.kod === 'stavba-praca')!
    const c = ok(await cennikModulu('stavba-praca', { prirazka: m.prirazka }))
    const p = c.sekcie.flatMap((s) => s.polozky).find((x) => x.predvolenaVazba === 'steny')!
    const nova = polozkaZCennika(p, { id: crypto.randomUUID(), vymery: stav.rozpocet.vymery })
    expect(nova).toMatchObject({ vazba: 'steny', katalogPolozkaId: p.id })
    const davka: Davka = {
      id: crypto.randomUUID(),
      verziaRozpoctuId: z.verziaId,
      operacie: pridajPolozku('stavba-praca', m.sekcie[0]!.id, nova),
      ocakavaneVerzie: { [`sekcia:${m.sekcie[0]!.id}`]: stav.verzieRiadkov[`sekcia:${m.sekcie[0]!.id}`] ?? null, [`polozka:${nova.id}`]: null },
      zdroj: 'rucne',
      spatZnova: null,
      navrhId: null,
    }
    expect((await ulozDavkuDb(db(), davka, pouzivatelia.admin.id)).ok).toBe(true)
    const po = (await nacitajVerziu(db(), z.verziaId))!
    expect(po.riadky.polozky.find((r) => r.id === nova.id)?.katalogPolozkaId).toBe(p.id)

    // odkaz na neexistujúcu položku cenníka sa odmietne (bez chyby databázy)
    const zly = await ulozDavkuDb(
      db(),
      { ...davka, id: crypto.randomUUID(), operacie: [{ typ: 'polozka.uprav', modul: 'stavba-praca', id: nova.id, zmeny: { katalogPolozkaId: '00000000-0000-4000-8000-000000000000' } }], ocakavaneVerzie: { [`polozka:${nova.id}`]: po.verzieRiadkov[`polozka:${nova.id}`] ?? null } },
      pouzivatelia.admin.id,
    )
    expect(zly).toMatchObject({ ok: false, dovod: 'neplatne', sprava: expect.stringContaining('Položka cenníka') })
  })

  it('hľadanie v celom cenníku: bez diakritiky, položky modulu prvé, limit; prázdny dotaz = nič', async () => {
    const v = ok(await hladajVCenniku('dver', { modulKod: 'stavba-praca', limit: 50 }))
    expect(v.polozky.length).toBeGreaterThan(3)
    expect(v.polozky[0]!.modulKod).toBe('stavba-praca')
    expect(ok(await hladajVCenniku('dvere', { limit: 2 })).polozky).toHaveLength(2)
    expect(ok(await hladajVCenniku('   ')).polozky).toEqual([])
    expect(ok(await hladajVCenniku('solodoor')).polozky.every((p) => p.udaje.vyrobca === 'Solodoor')).toBe(true)
  })
})

describe('Uložiť do cenníka', () => {
  async function zakazkaSPolozkouMimoCennika() {
    const z = await db().transaction((tx) => zalozZakazkuZoVzoruDb(tx, { nazov: 'Mimo cenníka' }, pouzivatelia.admin.id))
    const stav = (await nacitajVerziu(db(), z.verziaId))!
    const m = stav.rozpocet.moduly.find((x) => x.kod === 'podlaha')!
    const id = crypto.randomUUID()
    const davka: Davka = {
      id: crypto.randomUUID(),
      verziaRozpoctuId: z.verziaId,
      operacie: pridajPolozku('podlaha', m.sekcie[0]!.id, {
        ...polozkaZCennika({ id: '0b0e8a52-2f3c-4c55-9d6a-1d2e3f405162', nazov: 'Vinyl Click 5 mm', mj: 'm2', udaje: { vyrobca: 'Tarkett', miestnost: '1.02' }, dodavatel: null, predvoleneMnozstvo: '30', predvolenaVazba: null, cena: { nakupMj: '18.9', cennikovaCena: null, rabat: null } }, { id }),
        katalogPolozkaId: null,
      }),
      ocakavaneVerzie: { [`sekcia:${m.sekcie[0]!.id}`]: stav.verzieRiadkov[`sekcia:${m.sekcie[0]!.id}`] ?? null, [`polozka:${id}`]: null },
      zdroj: 'rucne',
      spatZnova: null,
      navrhId: null,
    }
    const u = await ulozDavkuDb(db(), davka, pouzivatelia.admin.id)
    if (!u.ok) throw new Error(JSON.stringify(u))
    return { verziaId: z.verziaId, polozkaId: id, verzia: u.verzie[`polozka:${id}`] as number, sekcia: m.sekcie[0]!.nazov }
  }

  it('nová položka cenníka s cenou (zdroj zákazka), údaje bez miestnosti, operácia na odkaz; opakovanie s rovnakým id nič nezduplikuje', async () => {
    const z = await zakazkaSPolozkouMimoCennika()
    const katalogPolozkaId = crypto.randomUUID()
    const v = ok(await ulozDoCennika({ verziaId: z.verziaId, modulKod: 'podlaha', polozkaId: z.polozkaId, ciel: { druh: 'nova', katalogPolozkaId } }))
    expect(v).toMatchObject({ katalogPolozkaId, novaPolozka: true, cenaId: expect.any(String), ulozenie: null })
    expect(v.operacie).toEqual([{ typ: 'polozka.uprav', modul: 'podlaha', id: z.polozkaId, zmeny: { katalogPolozkaId } }])
    const d = ok(await detailPolozkyCennika(katalogPolozkaId)).polozka
    expect(d).toMatchObject({ nazov: 'Vinyl Click 5 mm', mj: 'm2', modulKod: 'podlaha', sekcia: z.sekcia, udaje: { vyrobca: 'Tarkett' } })
    expect(d.cena).toMatchObject({ nakupMj: '18.9', zdroj: 'zakazka', zdrojZakazka: { nazov: 'Mimo cenníka' }, zdrojPopis: 'zákazka „Mimo cenníka“, verzia 1' })
    const znova = ok(await ulozDoCennika({ verziaId: z.verziaId, modulKod: 'podlaha', polozkaId: z.polozkaId, ciel: { druh: 'nova', katalogPolozkaId } }))
    expect(znova).toMatchObject({ novaPolozka: false, cenaId: null })
    expect(await db().select().from(katalogCena).where(eq(katalogCena.katalogPolozkaId, katalogPolozkaId))).toHaveLength(1)
  })

  it('so zapisatOdkaz: odkaz zapíše server riadnou dávkou (audit, verzia riadku); konflikt vráti všetko späť', async () => {
    const z = await zakazkaSPolozkouMimoCennika()
    const konflikt = await ulozDoCennika({
      verziaId: z.verziaId,
      modulKod: 'podlaha',
      polozkaId: z.polozkaId,
      ciel: { druh: 'nova' },
      zapisatOdkaz: { davkaId: crypto.randomUUID(), ocakavanaVerziaPolozky: z.verzia + 5 },
    })
    expect(konflikt).toMatchObject({ ok: false, dovod: 'konflikt', sprava: expect.stringContaining('Test admin') })
    expect(ok(await zoznamCennika({ hladat: 'Vinyl Click', naStranu: 50 })).spolu).toBe(1)
    const v = ok(
      await ulozDoCennika({ verziaId: z.verziaId, modulKod: 'podlaha', polozkaId: z.polozkaId, ciel: { druh: 'nova' }, zapisatOdkaz: { davkaId: crypto.randomUUID(), ocakavanaVerziaPolozky: z.verzia } }),
    )
    expect(v.ulozenie).toMatchObject({ ok: true })
    const po = (await nacitajVerziu(db(), z.verziaId))!
    expect(po.riadky.polozky.find((p) => p.id === z.polozkaId)?.katalogPolozkaId).toBe(v.katalogPolozkaId)
    const [a] = await db().select().from(auditLog).where(and(eq(auditLog.entitaId, z.polozkaId), eq(auditLog.pole, 'katalogPolozkaId')))
    expect(a).toMatchObject({ zdroj: 'rucne', operacia: 'polozka.uprav', ktoId: pouzivatelia.admin.id })
  })

  it('existujúca položka cenníka: nová cena iba pri zmene; bez ceny → chyba', async () => {
    const z = await zakazkaSPolozkouMimoCennika()
    const cielId = await idPodlaNazvu('Penetrácia hĺbková')
    const v = ok(await ulozDoCennika({ verziaId: z.verziaId, modulKod: 'podlaha', polozkaId: z.polozkaId, ciel: { druh: 'existujuca', katalogPolozkaId: cielId } }))
    expect(v).toMatchObject({ katalogPolozkaId: cielId, novaPolozka: false, cenaId: expect.any(String) })
    expect(ok(await detailPolozkyCennika(cielId)).polozka.cena).toMatchObject({ nakupMj: '18.9', zdroj: 'zakazka' })
    expect(ok(await ulozDoCennika({ verziaId: z.verziaId, modulKod: 'podlaha', polozkaId: z.polozkaId, ciel: { druh: 'existujuca', katalogPolozkaId: cielId } })).cenaId).toBeNull()
    expect(await ulozDoCennika({ verziaId: z.verziaId, modulKod: 'podlaha', polozkaId: crypto.randomUUID(), ciel: { druh: 'nova' } })).toMatchObject({ ok: false, dovod: 'neexistuje' })
    const vzor = (await poslednaVerzia(db(), VZOR_ZAKAZKA_ID))!
    const bezCeny = (await nacitajVerziu(db(), vzor.id))!.rozpocet.moduly.flatMap((m) => m.polozky.map((p) => ({ m: m.kod, p }))).find((x) => x.p.nakupMj === null && x.p.cennikovaCena === null)!
    expect(await ulozDoCennika({ verziaId: vzor.id, modulKod: bezCeny.m, polozkaId: bezCeny.p.id, ciel: { druh: 'existujuca', katalogPolozkaId: cielId } })).toMatchObject({ ok: false, dovod: 'neplatne' })
  })

  it('Rozpočtár smie uložiť do cenníka (nová položka aj nová cena, audit na jeho meno); Čitateľ nie; ostatná správa cenníka ostáva Adminovi', async () => {
    const z = await zakazkaSPolozkouMimoCennika()
    ako('rozpoctar')
    const v = ok(
      await ulozDoCennika({ verziaId: z.verziaId, modulKod: 'podlaha', polozkaId: z.polozkaId, ciel: { druh: 'nova' }, zapisatOdkaz: { davkaId: crypto.randomUUID(), ocakavanaVerziaPolozky: z.verzia } }),
    )
    expect(v).toMatchObject({ novaPolozka: true, cenaId: expect.any(String), ulozenie: { ok: true } })
    const d = ok(await detailPolozkyCennika(v.katalogPolozkaId)).polozka
    expect(d.cena).toMatchObject({ zdroj: 'zakazka', vytvoril: 'Test rozpoctar' })
    expect(d.zmenene.kto).toBe('Test rozpoctar')
    const audit = await db().select().from(auditLog).where(and(eq(auditLog.entitaId, v.katalogPolozkaId), eq(auditLog.operacia, 'cennik.zZakazky')))
    expect(audit.map((a) => [a.pole, a.ktoId])).toEqual([
      [null, pouzivatelia.rozpoctar.id],
      ['cena', pouzivatelia.rozpoctar.id],
    ])
    const cielId = await idPodlaNazvu('Samonivelizačná hmota')
    expect(ok(await ulozDoCennika({ verziaId: z.verziaId, modulKod: 'podlaha', polozkaId: z.polozkaId, ciel: { druh: 'existujuca', katalogPolozkaId: cielId } })).cenaId).toEqual(expect.any(String))
    // ostatná správa cenníka ostáva Adminovi
    expect(await novaCenaPolozky(cielId, { nakupMj: '1' })).toMatchObject({ ok: false, dovod: 'pristup' })
    expect(await upravPolozkuCennika(v.katalogPolozkaId, { nazov: 'Iný' })).toMatchObject({ ok: false, dovod: 'pristup' })
    ako('citatel')
    expect(await ulozDoCennika({ verziaId: z.verziaId, modulKod: 'podlaha', polozkaId: z.polozkaId, ciel: { druh: 'nova' } })).toEqual({
      ok: false,
      dovod: 'pristup',
      sprava: 'Máte prístup len na čítanie – položku ani cenu do cenníka uložiť nemôžete.',
    })
  })
})
