/**
 * Kolo k23, balík B4 – Správa nad testovacou DB (docs/KOLO-K23.md R8):
 * - b-A1 – import porovnáva s dnešnou cenou: starý export (staršie „Platí od“) cenu vráti od dnes s vetou, rovnaká
 *   cena = bez zmeny, prázdny dátum = dnes; história cien sa neprepisuje;
 * - b-B1 – náhľad ukáže predaj pred a po (vlastná prirážka) a „Predaj / MJ“ zo súboru, ktorý sa neimportuje;
 * - b-C6 – ukážkové riadky vzoru sa vynechajú;
 * - b-B4 – „Vrátiť“ pri cene, prirážke aj importe (ceny, polia, nové položky a dodávatelia dávky preč), koho sa zmena
 *   týka (rozpracované zákazky bez vzoru) a kto si novú cenu medzitým načítal; iba admin a iba svoju dávku;
 * - b-A2 – premenovanie sekcie premenuje aj krok aktívnej definície (nová revízia, stará zákazka ostane na svojej).
 */
import { and, eq, like } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { aktualnaCena, dnesnyDatum } from '@/lib/cennik'
import { db, zatvorDb } from '@/lib/db/klient'
import { dodavatel, katalogCena, katalogPolozka, konfiguratorDefinicia, modul, nastavenieModulu, polozka, zakazka } from '@/lib/db/schema'
import { d } from '@/lib/kalkulacia/desatinne'
import { fd } from '@/lib/kalkulacia/format'
import { definiciaSchema } from '@/lib/konfigurator/dynamicky/definicia'
import {
  detailPolozkyCennika,
  nahladImportuCennika,
  novaCenaPolozky,
  pouziImportCennika,
  upravPolozkuCennika,
  upravSablonuSekcie,
  vratZmenuCennika,
  zalozPolozkuCennika,
  zoznamSablonSekcii,
} from '@/lib/sprava/akcie'
import { VZOR_ZAKAZKA_ID, zalozZakazkuZoVzoruDb } from '../jadro/zakazky'
import { ok, pripravSpravu, type PouzivateliaTestu, type Rola } from './testy'

vi.mock('next/headers', async () => (await import('@/lib/data/testy/poziadavka')).nextHeaders)

let ako: (rola: Rola) => void
let pouzivatelia: PouzivateliaTestu
const P = 'K23B4'
const MINULE = '15. 1. 2026'
const dnes = dnesnyDatum()

function formular(data: string, nazov = 'cennik.csv'): FormData {
  const f = new FormData()
  f.set('subor', new File([data], nazov))
  return f
}

const csv = (hlavicka: string[], riadky: (string | number)[][]) => [hlavicka, ...riadky].map((r) => r.join(';')).join('\r\n')

async function cenyPolozky(id: string) {
  return (await db().select().from(katalogCena).where(eq(katalogCena.katalogPolozkaId, id))).map((c) => ({ ...c, vytvorene: c.vytvorene.toISOString() }))
}

const platnaDnes = async (id: string) => aktualnaCena(await cenyPolozky(id), dnes)

async function zaloz(nazov: string, nakupMj: string, modulKod = 'dvere', sekcia = 'Interiérové dvere'): Promise<string> {
  return ok(await zalozPolozkuCennika({ nazov: `${P} ${nazov}`, modulKod, sekcia, mj: 'ks', cena: { nakupMj, platnostOd: MINULE } })).polozka.id
}

beforeAll(async () => {
  ;({ ako, pouzivatelia } = await pripravSpravu())
})

beforeEach(() => ako('admin'))

afterAll(async () => {
  await zatvorDb()
})

describe('b-A1 – import porovnáva s dnešnou cenou', () => {
  it('starý export vráti cenu od dnes s vetou; rovnaká cena bez zmeny; prázdny dátum = dnes; história ostane', async () => {
    const stara = await zaloz('Okno A1', '520')
    const rovnaka = await zaloz('Okno A1 rovnaké', '300')
    const bezDatumu = await zaloz('Okno A1 bez dátumu', '100')
    // admin zmenil ceny po exporte (platia od dnes)
    for (const [id, nakupMj] of [
      [stara, '560'],
      [rovnaka, '330'],
      [bezDatumu, '110'],
    ] as const) {
      ok(await novaCenaPolozky(id, { nakupMj }))
    }
    // starý export: „Platí od“ 15. 1. 2026 a ceny spred zmeny; jedna položka už má cenu zo súboru (rovnaká)
    const subor = csv(
      ['Názov', 'Konfigurátor', 'MJ', 'Nákup / MJ', 'Platí od'],
      [
        [`${P} Okno A1`, 'Dvere', 'ks', '520', '2026-01-15'],
        [`${P} Okno A1 rovnaké`, 'Dvere', 'ks', '330', '2026-01-15'],
        [`${P} Okno A1 bez dátumu`, 'Dvere', 'ks', '100', ''],
      ],
    )
    const n = ok(await nahladImportuCennika(formular(subor))).nahlad
    const zmena = (id: string) => n.zmenene.find((r) => r.katalogPolozkaId === id)
    expect(zmena(stara)?.rozdiel).toEqual([{ pole: 'cena', popis: `Cena (od ${fd(dnes)})`, stara: 'nákup 560,00 €', nova: 'nákup 520,00 €' }])
    expect(zmena(stara)?.upozornenia).toEqual(['V súbore je staršia cena (platí od 15. 1. 2026) – nahradí dnešnú.'])
    expect(n.bezZmeny.map((r) => r.katalogPolozkaId)).toEqual([rovnaka])
    expect(zmena(bezDatumu)?.rozdiel).toEqual([{ pole: 'cena', popis: `Cena (od ${fd(dnes)})`, stara: 'nákup 110,00 €', nova: 'nákup 100,00 €' }])
    expect(zmena(bezDatumu)?.upozornenia).toEqual([])

    const v = ok(await pouziImportCennika(formular(subor), n.odtlacok))
    expect(v).toMatchObject({ zmenene: 2, bezZmeny: 1, noveCeny: 2 })
    // cena platí od dnes (nová), história: 15. 1. 520 → dnes 560 (ručne) → dnes 520 (import) – minulosť sa neprepísala
    expect((await platnaDnes(stara))?.nakupMj).toBe('520.0000')
    const historia = (await cenyPolozky(stara)).map((c) => [c.platnostOd, c.nakupMj, c.zdroj]).sort()
    expect(historia).toEqual(
      [
        ['2026-01-15', '520.0000', 'rucne'],
        [dnes, '560.0000', 'rucne'],
        [dnes, '520.0000', 'import'],
      ].sort(),
    )
    // druhý náhľad toho istého súboru: všetko bez zmeny
    const n2 = ok(await nahladImportuCennika(formular(subor))).nahlad
    expect(n2.zmenene).toEqual([])
    expect(n2.bezZmeny).toHaveLength(3)
    await db().delete(katalogPolozka).where(like(katalogPolozka.nazov, `${P} Okno A1%`))
  })
})

describe('b-B1 – predaj v náhľade importu', () => {
  it('vlastná prirážka: predaj pred a po; „Predaj / MJ“ zo súboru sa neimportuje a náhľad to povie', async () => {
    const okno = await zaloz('Plastové okno 2-krídlové', '520', 'okna', '')
    ok(await upravPolozkuCennika(okno, { vlastnaPrirazka: '14' }))
    const subor = csv(
      ['Názov', 'Konfigurátor', 'MJ', 'Nákup / MJ', 'Predaj / MJ'],
      [
        [`${P} Plastové okno 2-krídlové`, 'Okná', 'ks', '560', '650'],
        // predaj, ktorý aj vznikne – bez vety
        [`${P} Nové okno`, 'Okná', 'ks', '100', ''],
      ],
    )
    const n = ok(await nahladImportuCennika(formular(subor))).nahlad
    const r = n.zmenene.find((x) => x.katalogPolozkaId === okno)!
    expect(d(r.predaj!.stary!).eq('592.8')).toBe(true)
    expect(d(r.predaj!.novy!).eq('638.4')).toBe(true)
    expect(n.predajZoSuboru).toHaveLength(1)
    expect(n.predajZoSuboru![0]).toMatchObject({ riadok: 2, nazov: `${P} Plastové okno 2-krídlové` })
    expect(d(n.predajZoSuboru![0]!.vSubore).eq('650')).toBe(true)
    expect(d(n.predajZoSuboru![0]!.bude!).eq('638.4')).toBe(true)
    // „Predaj / MJ“ nie je medzi ignorovanými stĺpcami (je to stĺpec exportu)
    expect(n.stlpce.ignorovane).toEqual([])
    ok(await pouziImportCennika(formular(subor), n.odtlacok))
    const detail = ok(await detailPolozkyCennika(okno)).polozka
    expect(d(detail.predajMj!).eq('638.4')).toBe(true)
    expect(detail.vlastnaPrirazka).toBe('0.14')
    // bez zmeny ceny: iba iný predaj v súbore – „bude“ = dnešný predaj
    const n2 = ok(await nahladImportuCennika(formular(csv(['Názov', 'Konfigurátor', 'Nákup / MJ', 'Predaj / MJ'], [[`${P} Plastové okno 2-krídlové`, 'Okná', '560', '700']])))).nahlad
    expect(n2.bezZmeny).toHaveLength(1)
    expect(d(n2.predajZoSuboru![0]!.bude!).eq('638.4')).toBe(true)
    await db().delete(katalogPolozka).where(like(katalogPolozka.nazov, `${P}%`))
  })
})

describe('b-C6 – ukážkové riadky vzoru', () => {
  it('riadky s kódom UKAZKA-… import vynechá; s iným kódom sa pridajú', async () => {
    const subor = csv(
      ['Kód', 'Názov', 'Konfigurátor', 'MJ', 'Nákup / MJ'],
      [
        ['UKAZKA-001', 'Penetračný náter (ukážka)', 'Stavba – materiál', 'm²', '1,85'],
        ['ukazka-002', 'Zásuvka (ukážka)', 'Elektroinštalácia', 'ks', '6'],
        [`${P}-1`, `${P} Vlastná`, 'Dvere', 'ks', '6'],
      ],
    )
    const n = ok(await nahladImportuCennika(formular(subor))).nahlad
    expect(n.ukazky).toEqual([
      { riadok: 2, nazov: 'Penetračný náter (ukážka)' },
      { riadok: 3, nazov: 'Zásuvka (ukážka)' },
    ])
    expect(n.nove.map((r) => r.nazov)).toEqual([`${P} Vlastná`])
    expect(ok(await pouziImportCennika(formular(subor), n.odtlacok))).toMatchObject({ nove: 1 })
    expect(await db().select().from(katalogPolozka).where(like(katalogPolozka.kod, 'UKAZKA%'))).toEqual([])
    await db().delete(katalogPolozka).where(like(katalogPolozka.nazov, `${P}%`))
  })
})

describe('b-B4 – Vrátiť a koho sa zmena týka', () => {
  it('uloženie ceny: rozpracované zákazky (bez vzoru), Vrátiť vráti doterajšiu cenu; kto si ju načítal, nechá si ju', async () => {
    const [zarubna] = await db().select().from(katalogPolozka).where(eq(katalogPolozka.nazov, 'ZÁRUBŇA OBLÔŽKOVÁ'))
    const pred = await platnaDnes(zarubna!.id)
    await db().transaction((tx) => zalozZakazkuZoVzoruDb(tx, { nazov: `${P} R` }, pouzivatelia.admin.id))
    const o = await db().transaction((tx) => zalozZakazkuZoVzoruDb(tx, { nazov: `${P} O` }, pouzivatelia.admin.id))
    try {
      const v = ok(await novaCenaPolozky(zarubna!.id, { nakupMj: '999' }))
      expect(v.davka).toMatch(/^\d{4}-\d{2}-\d{2} /)
      expect(v.zakazky!.map((z) => [z.nazov, z.verzia]).sort()).toEqual([
        [`${P} O`, 1],
        [`${P} R`, 1],
      ])
      expect(v.zakazky!.some((z) => z.id === VZOR_ZAKAZKA_ID)).toBe(false)
      // zákazka O si novú cenu medzitým načítala
      const modulyO = (await db().select({ id: modul.id }).from(modul).where(eq(modul.verziaId, o.verziaId))).map((m) => m.id)
      for (const m of modulyO) await db().update(polozka).set({ nakupMj: '999.0000' }).where(and(eq(polozka.modulId, m), eq(polozka.katalogPolozkaId, zarubna!.id)))

      // iný admin dávku nevráti (iba svoju); Rozpočtár vôbec
      ako('rozpoctar')
      expect(await vratZmenuCennika(v.davka!)).toMatchObject({ ok: false, dovod: 'pristup' })
      ako('admin')
      expect(await vratZmenuCennika('nie je dávka')).toMatchObject({ ok: false, dovod: 'neplatne' })

      const x = ok(await vratZmenuCennika(v.davka!))
      expect(x).toMatchObject({ ceny: 1, polozky: 0, nove: 0, dodavatelia: 0, ostali: 0 })
      expect(x.nacitali.map((z) => z.nazov)).toEqual([`${P} O`])
      expect((await platnaDnes(zarubna!.id))?.id).toBe(pred?.id)
      // druhé Vrátiť: nie je čo
      expect(ok(await vratZmenuCennika(v.davka!))).toMatchObject({ ceny: 0, polozky: 0, nove: 0, nacitali: [] })
    } finally {
      await db().delete(zakazka).where(like(zakazka.nazov, `${P} %`))
    }
  })

  it('uloženie prirážky: Vrátiť vráti doterajšiu (aj keď ju medzitým nikto nezmenil)', async () => {
    const id = await zaloz('Prirážka', '100', 'okna', '')
    const v = ok(await upravPolozkuCennika(id, { vlastnaPrirazka: '30' }))
    expect(v.polozka.vlastnaPrirazka).toBe('0.3')
    ok(await vratZmenuCennika(v.davka!))
    expect(ok(await detailPolozkyCennika(id)).polozka.vlastnaPrirazka).toBeNull()
    // zmenené medzitým: ostane a výsledok to povie
    const v2 = ok(await upravPolozkuCennika(id, { vlastnaPrirazka: '30' }))
    ok(await upravPolozkuCennika(id, { vlastnaPrirazka: '40' }))
    expect(ok(await vratZmenuCennika(v2.davka!))).toMatchObject({ polozky: 0, ostali: 1 })
    expect(ok(await detailPolozkyCennika(id)).polozka.vlastnaPrirazka).toBe('0.4')
    await db().delete(katalogPolozka).where(eq(katalogPolozka.id, id))
  })

  it('import: Vrátiť import zmaže ceny, nové položky a nového dodávateľa a vráti polia – cenník je ako pred importom', async () => {
    const a = await zaloz('Import A', '10')
    const b = await zaloz('Import B', '20')
    const predA = await platnaDnes(a)
    const subor = csv(
      ['Názov', 'Konfigurátor', 'MJ', 'Nákup / MJ', 'Výrobca', 'Dodávateľ'],
      [
        [`${P} Import A`, 'Dvere', 'ks', '11', 'Sapeli', ''],
        [`${P} Import B`, 'Dvere', 'ks', '22', '', ''],
        [`${P} Import nová`, 'Dvere', 'ks', '5', '', `${P} Nový dodávateľ`],
      ],
    )
    const n = ok(await nahladImportuCennika(formular(subor))).nahlad
    const v = ok(await pouziImportCennika(formular(subor), n.odtlacok))
    expect(v).toMatchObject({ nove: 1, zmenene: 2, noveCeny: 3, noviDodavatelia: 1 })
    expect(v.davka).toMatch(/^\d{4}-\d{2}-\d{2} /)
    // položky A a B nie sú v žiadnej rozpracovanej zákazke
    expect(v.zakazky).toEqual([])
    expect((await db().select().from(katalogPolozka).where(eq(katalogPolozka.id, a)))[0]!.udaje).toMatchObject({ vyrobca: 'Sapeli' })

    const x = ok(await vratZmenuCennika(v.davka!))
    expect(x).toMatchObject({ ceny: 3, polozky: 1, nove: 1, archivovane: 0, dodavatelia: 1, ostali: 0, nacitali: [] })
    expect((await platnaDnes(a))?.id).toBe(predA?.id)
    expect((await platnaDnes(b))?.nakupMj).toBe('20.0000')
    expect((await db().select().from(katalogPolozka).where(eq(katalogPolozka.id, a)))[0]!.udaje).not.toHaveProperty('vyrobca')
    expect(await db().select().from(katalogPolozka).where(eq(katalogPolozka.nazov, `${P} Import nová`))).toEqual([])
    expect(await db().select().from(dodavatel).where(eq(dodavatel.nazov, `${P} Nový dodávateľ`))).toEqual([])
    // import bez zmien – nie je čo vrátiť
    const n2 = ok(await nahladImportuCennika(formular(csv(['Názov', 'Konfigurátor', 'Nákup / MJ'], [[`${P} Import A`, 'Dvere', '10']])))).nahlad
    expect(ok(await pouziImportCennika(formular(csv(['Názov', 'Konfigurátor', 'Nákup / MJ'], [[`${P} Import A`, 'Dvere', '10']])), n2.odtlacok)).davka).toBeNull()
    await db().delete(katalogPolozka).where(like(katalogPolozka.nazov, `${P}%`))
  })

  it('import: novú položku medzitým použila zákazka – Vrátiť import ju archivuje, riadok zákazky aj jeho cena ostanú (fáza C)', async () => {
    const subor = csv(['Názov', 'Konfigurátor', 'MJ', 'Nákup / MJ'], [[`${P} Import použitá`, 'Dvere', 'ks', '30']])
    const n = ok(await nahladImportuCennika(formular(subor))).nahlad
    const v = ok(await pouziImportCennika(formular(subor), n.odtlacok))
    const [nova] = await db().select().from(katalogPolozka).where(eq(katalogPolozka.nazov, `${P} Import použitá`))
    const z = await db().transaction((tx) => zalozZakazkuZoVzoruDb(tx, { nazov: `${P} Použitá` }, pouzivatelia.admin.id))
    try {
      // rozpočtár ju pridal do zákazky (riadok s cenou z importu)
      const [m] = await db().select({ id: modul.id }).from(modul).where(and(eq(modul.verziaId, z.verziaId), eq(modul.kod, 'dvere')))
      const [r] = await db().update(polozka).set({ katalogPolozkaId: nova!.id, nakupMj: '30.0000', zmenene: new Date() }).where(eq(polozka.id, (await db().select({ id: polozka.id }).from(polozka).where(eq(polozka.modulId, m!.id)).limit(1))[0]!.id)).returning()
      const x = ok(await vratZmenuCennika(v.davka!))
      // archivovaná, nie zmazaná; veta o archivácii, nie „si novú cenu medzitým načítala“
      expect(x).toMatchObject({ ceny: 1, nove: 0, archivovane: 1, nacitali: [] })
      expect((await db().select().from(katalogPolozka).where(eq(katalogPolozka.id, nova!.id)))[0]!.aktivna).toBe(false)
      const [poVrateni] = await db().select().from(polozka).where(eq(polozka.id, r!.id))
      expect(poVrateni).toMatchObject({ katalogPolozkaId: nova!.id, nakupMj: '30.0000' })
    } finally {
      await db().delete(zakazka).where(like(zakazka.nazov, `${P} %`))
      await db().delete(katalogPolozka).where(like(katalogPolozka.nazov, `${P}%`))
    }
  })
})

describe('b-A2 – premenovanie sekcie aj v definícii', () => {
  it('krok Na záver dostane nový názov novou revíziou; stará zákazka ostane na svojej; veta povie kde', async () => {
    const sablona = ok(await zoznamSablonSekcii('stavba-praca')).sablony.find((s) => s.nazov === 'Ostatné práce')!
    const [n] = await db().select().from(nastavenieModulu).where(eq(nastavenieModulu.modulKod, 'stavba-praca'))
    const stara = n!.definiciaId!
    // stará zákazka s 01 na aktívnej revízii
    const z = await db().transaction((tx) => zalozZakazkuZoVzoruDb(tx, { nazov: `${P} stará` }, pouzivatelia.admin.id))
    const [m01] = await db().select().from(modul).where(and(eq(modul.verziaId, z.verziaId), eq(modul.kod, 'stavba-praca')))
    await db()
      .update(modul)
      .set({ definiciaId: stara, volby: { dlazdice: {}, vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny: {} } as never })
      .where(eq(modul.id, m01!.id))
    try {
      const v = ok(await upravSablonuSekcie(sablona.id, { nazov: 'Upratovanie a doprava' }, sablona.verziaRiadku))
      expect(v.kroky).toEqual(['Na záver'])
      expect(v.premenovanePolozky).toBeGreaterThan(0)
      const [po] = await db().select().from(nastavenieModulu).where(eq(nastavenieModulu.modulKod, 'stavba-praca'))
      expect(po!.definiciaId).not.toBe(stara)
      const nova = definiciaSchema.parse((await db().select().from(konfiguratorDefinicia).where(eq(konfiguratorDefinicia.id, po!.definiciaId!)))[0]!.dokument)
      const povodna = definiciaSchema.parse((await db().select().from(konfiguratorDefinicia).where(eq(konfiguratorDefinicia.id, stara)))[0]!.dokument)
      expect(nova.kroky.find((k) => k.nazov === 'Na záver')!.sekcia).toBe('Upratovanie a doprava')
      expect(povodna.kroky.find((k) => k.nazov === 'Na záver')!.sekcia).toBe('Ostatné práce')
      // stará zákazka ostala na svojej revízii
      expect((await db().select().from(modul).where(eq(modul.id, m01!.id)))[0]!.definiciaId).toBe(stara)
      // druhé uloženie bez premenovania (iba aktívna) definíciu nemení
      const sablony = ok(await zoznamSablonSekcii('stavba-praca')).sablony
      const s2 = sablony.find((s) => s.id === sablona.id)!
      expect(ok(await upravSablonuSekcie(s2.id, { aktivna: true }, s2.verziaRiadku)).kroky).toEqual([])
      // späť pre ostatné testy
      ok(await upravSablonuSekcie(s2.id, { nazov: 'Ostatné práce' }, s2.verziaRiadku))
    } finally {
      await db().delete(zakazka).where(like(zakazka.nazov, `${P} %`))
    }
  })
})
