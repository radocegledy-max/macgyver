/**
 * Zostavy konfigurátorov nad testovacou databázou (server actions lib/sprava/akcie.ts): zoznam s bežnými výmerami,
 * založenie s kontrolou položiek a názvu, úprava celej zostavy (aj položiek) s AuditLogom a súbežnou úpravou, kópia,
 * poradie, zmazanie, „Uložiť výber ako zostavu“ z konfigurátora, položka cenníka v zostave (zmazanie nie, archivácia
 * áno), obmedzenia schémy a oprávnenia Admin / Rozpočtár / Čitateľ.
 */
import { and, asc, eq, sql } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, zatvorDb } from '@/lib/db/klient'
import { auditLog, katalogPolozka, zostava, zostavaPolozka } from '@/lib/db/schema'
import {
  archivujPolozkyCennika,
  detailPolozkyCennika,
  duplikujZostavu,
  ulozVyberAkoZostavu,
  upravZostavu,
  zalozPolozkuCennika,
  zalozZostavu,
  zmazPolozkuCennika,
  zmazZostavu,
  zoradZostavy,
  zostavyKonfiguratora,
  zoznamCennika,
} from '@/lib/sprava/akcie'
import type { VstupPolozkyZostavy } from '@/lib/sprava/vstupy'
import { ok, pripravSpravu, type PouzivateliaTestu, type Rola } from './testy'

vi.mock('next/headers', async () => (await import('@/lib/data/testy/poziadavka')).nextHeaders)

let pouzivatelia: PouzivateliaTestu
let ako: (rola: Rola) => void
const MODUL = 'podlaha'

const kp = async (nazov: string, modulKod = MODUL) => {
  const [k] = await db()
    .select()
    .from(katalogPolozka)
    .where(and(eq(katalogPolozka.nazov, nazov), eq(katalogPolozka.modulKod, modulKod)))
  if (!k) throw new Error(`Položka cenníka „${nazov}“ nie je.`)
  return k
}
const auditZostavy = (id: string) =>
  db()
    .select({ pole: auditLog.pole, operacia: auditLog.operacia, stara: auditLog.staraHodnota, nova: auditLog.novaHodnota, kto: auditLog.ktoId })
    .from(auditLog)
    .where(and(eq(auditLog.entita, 'zostava'), eq(auditLog.entitaId, id)))
    .orderBy(asc(auditLog.id))

beforeAll(async () => {
  ;({ pouzivatelia, ako } = await pripravSpravu())
})

beforeEach(() => ako('admin'))

afterAll(async () => {
  await zatvorDb()
})

describe('zoznam a bežné výmery', () => {
  it('zostavy konfigurátora (úvodná z naplnenia) a bežné výmery: výmery vzoru s názvom, potom kódy cenníka', async () => {
    const v = ok(await zostavyKonfiguratora(MODUL))
    expect(v.zostavy.map((z) => z.nazov)).toEqual(['Laminátová podlaha – materiál'])
    const laminat = v.zostavy[0]!.polozky[0]!
    expect(laminat).toMatchObject({ nazov: 'Podlaha laminátová HOME Classic, klik sys.', mj: 'm2', sekcia: 'Materiál', aktivna: true, modulKod: MODUL })
    expect(laminat.pravidlo).toEqual({ druh: 'vymera', kod: 'podlaha_laminat', koeficient: '1.1' })
    expect(v.bezneVymery.slice(0, 2)).toEqual([
      { kod: 'steny', nazov: 'Plocha stien', mj: 'm2', vyraz: null, moduly: ['stavba-praca'] },
      { kod: 'stropy', nazov: 'Plocha stropov', mj: 'm2', vyraz: null, moduly: ['stavba-praca'] },
    ])
    expect(v.bezneVymery.map((b) => b.kod)).toEqual(expect.arrayContaining(['podlahy_spolu', 'malba_biela', 'dlazba']))
    // odvodené výmery vzoru nesú výraz – krok 2 ich nedá ako pole, vzniknú samy
    expect(v.bezneVymery.find((b) => b.kod === 'malba_biela')?.vyraz).toBe('steny + stropy - malba_zelena')
    // konfigurátory, ktoré výmeru potrebujú: laminát aj zostava Podlahy, ostatné iba cenník a zostavy 01
    expect(v.bezneVymery.find((b) => b.kod === 'podlaha_laminat')?.moduly).toEqual(['podlaha', 'stavba-praca'])
    expect(v.bezneVymery.filter((b) => b.kod !== 'podlaha_laminat').every((b) => b.moduly?.join() === 'stavba-praca')).toBe(true)
    ako('rozpoctar')
    expect(ok(await zostavyKonfiguratora(MODUL, { ibaAktivne: true })).zostavy).toHaveLength(1)
    ako('citatel')
    expect(await zostavyKonfiguratora(MODUL)).toMatchObject({ ok: false, dovod: 'pristup' })
    ako('admin')
    expect(await zostavyKonfiguratora('neznamy')).toMatchObject({ ok: false, dovod: 'neexistuje' })
  })
})

describe('konfigurátory, ktoré bežnú výmeru potrebujú (krok 2)', () => {
  const laminat = async () => ok(await zostavyKonfiguratora(MODUL)).bezneVymery.find((b) => b.kod === 'podlaha_laminat')?.moduly
  const kodVazby = 'k8_obvod'

  it('iba aktívna položka cenníka a aktívna zostava s aktívnou položkou vlastného cenníka; kód archivovanej ostáva v zozname', async () => {
    const [z] = await db().select().from(zostava).where(and(eq(zostava.modulKod, MODUL), eq(zostava.nazov, 'Laminátová podlaha – materiál')))
    const material = await kp('Podlaha laminátová HOME Classic, klik sys.')
    const lista = await kp('Soklová lišta')
    try {
      expect(await laminat()).toEqual(['podlaha', 'stavba-praca'])
      // neaktívna zostava výmeru nepotrebuje
      await db().update(zostava).set({ aktivna: false }).where(eq(zostava.id, z!.id))
      expect(await laminat()).toEqual(['stavba-praca'])
      await db().update(zostava).set({ aktivna: true }).where(eq(zostava.id, z!.id))
      // archivovanú položku zostava pri použití vynechá – jej výmera sa nepotrebuje
      await db().update(katalogPolozka).set({ aktivna: false }).where(eq(katalogPolozka.id, material.id))
      expect(await laminat()).toEqual(['stavba-praca'])
      await db().update(katalogPolozka).set({ aktivna: true }).where(eq(katalogPolozka.id, material.id))
      // položka zostavy z cenníka iného konfigurátora sa vynechá tiež
      await db().update(katalogPolozka).set({ modulKod: 'okna' }).where(eq(katalogPolozka.id, material.id))
      expect(await laminat()).toEqual(['stavba-praca'])
      await db().update(katalogPolozka).set({ modulKod: MODUL }).where(eq(katalogPolozka.id, material.id))
      expect(await laminat()).toEqual(['podlaha', 'stavba-praca'])

      // predvolená väzba: archivovaná položka kód v zozname nechá (výber kódu v Správe), ale nepotrebuje ho
      await db().update(katalogPolozka).set({ predvolenaVazba: kodVazby, aktivna: false }).where(eq(katalogPolozka.id, lista.id))
      expect(ok(await zostavyKonfiguratora(MODUL)).bezneVymery.find((b) => b.kod === kodVazby)).toEqual({ kod: kodVazby, nazov: 'K8 obvod', mj: 'm2', moduly: [] })
      await db().update(katalogPolozka).set({ aktivna: true }).where(eq(katalogPolozka.id, lista.id))
      expect(ok(await zostavyKonfiguratora(MODUL)).bezneVymery.find((b) => b.kod === kodVazby)?.moduly).toEqual([MODUL])
    } finally {
      await db().update(zostava).set({ aktivna: z!.aktivna }).where(eq(zostava.id, z!.id))
      await db().update(katalogPolozka).set({ aktivna: material.aktivna, modulKod: material.modulKod }).where(eq(katalogPolozka.id, material.id))
      await db().update(katalogPolozka).set({ aktivna: lista.aktivna, predvolenaVazba: lista.predvolenaVazba }).where(eq(katalogPolozka.id, lista.id))
    }
  })
})

describe('založenie a úprava', () => {
  it('založí zostavu s pravidlami (vstupy ako v poliach), AuditLog; rovnaký názov, cudzia, archivovaná, dvakrát tá istá a chybné pravidlo odmietne', async () => {
    const lista = await kp('Soklová lišta')
    const podlozka = await kp('Podložka Silenzio Duo')
    const polozky: VstupPolozkyZostavy[] = [
      { katalogPolozkaId: lista.id, pravidlo: { druh: 'pevne', mnozstvo: '7,5' }, predvolene: true, skupina: '  Lišty   biele ' },
      { katalogPolozkaId: podlozka.id, pravidlo: { druh: 'vymera', kod: ' podlaha_laminat ', koeficient: '' }, predvolene: false },
    ]
    const v = ok(await zalozZostavu({ modulKod: MODUL, nazov: '  Podlaha   do izby ', popis: ' Bez   laminátu ', polozky }))
    const z = v.zostava!
    expect(z).toMatchObject({ nazov: 'Podlaha do izby', popis: 'Bez laminátu', poradie: 2, aktivna: true, verziaRiadku: 1, zmenene: { kto: 'Test admin' } })
    expect(z.polozky.map((p) => [p.poradie, p.nazov, p.pravidlo, p.predvolene, p.skupina])).toEqual([
      [1, 'Soklová lišta', { druh: 'pevne', mnozstvo: '7.5' }, true, 'Lišty biele'],
      [2, 'Podložka Silenzio Duo', { druh: 'vymera', kod: 'podlaha_laminat', koeficient: '1' }, false, ''],
    ])
    expect(v.zostavy.map((x) => x.nazov)).toEqual(['Laminátová podlaha – materiál', 'Podlaha do izby'])
    const a = await auditZostavy(z.id)
    expect(a).toEqual([
      {
        pole: null,
        operacia: 'zostava.zaloz',
        stara: null,
        nova: expect.objectContaining({ nazov: 'Podlaha do izby', modulKod: MODUL, polozky: [expect.objectContaining({ nazov: 'Soklová lišta', pravidlo: { druh: 'pevne', mnozstvo: '7.5' } }), expect.anything()] }),
        kto: pouzivatelia.admin.id,
      },
    ])

    expect(await zalozZostavu({ modulKod: MODUL, nazov: 'PODLAHA DO IZBY' })).toMatchObject({ ok: false, dovod: 'konflikt', konflikt: 'duplicita', pole: 'nazov' })
    const cudzia = await kp('Zakrývanie', 'stavba-praca')
    expect(await zalozZostavu({ modulKod: MODUL, nazov: 'Cudzia', polozky: [{ katalogPolozkaId: cudzia.id, pravidlo: { druh: 'cennik' } }] })).toMatchObject({
      ok: false,
      dovod: 'neplatne',
      pole: 'polozky.0.katalogPolozkaId',
      sprava: 'Položka „Zakrývanie“ nie je v cenníku tohto konfigurátora.',
    })
    expect(await zalozZostavu({ modulKod: MODUL, nazov: 'Dvakrát', polozky: [polozky[0]!, { ...polozky[0]!, pravidlo: { druh: 'cennik' } }] })).toMatchObject({
      ok: false,
      pole: 'polozky.1.katalogPolozkaId',
    })
    expect(await zalozZostavu({ modulKod: MODUL, nazov: 'Bez množstva', polozky: [{ katalogPolozkaId: lista.id, pravidlo: { druh: 'pevne', mnozstvo: '0' } }] })).toMatchObject({
      ok: false,
      pole: 'polozky.0.pravidlo.mnozstvo',
    })
    expect(await zalozZostavu({ modulKod: MODUL, nazov: 'Zlý kód', polozky: [{ katalogPolozkaId: lista.id, pravidlo: { druh: 'vymera', kod: 'Steny 1', koeficient: '1' } }] })).toMatchObject({
      ok: false,
      pole: 'polozky.0.pravidlo.kod',
    })
    expect(await zalozZostavu({ modulKod: MODUL, nazov: 'Veľký koeficient', polozky: [{ katalogPolozkaId: lista.id, pravidlo: { druh: 'vymera', kod: 'steny', koeficient: '100,5' } }] })).toMatchObject({
      ok: false,
      pole: 'polozky.0.pravidlo.koeficient',
    })
    expect(await zalozZostavu({ modulKod: MODUL, nazov: '   ' })).toMatchObject({ ok: false, pole: 'nazov' })
    expect(await zalozZostavu({ modulKod: MODUL, nazov: 'x', popis: 'p'.repeat(301) })).toMatchObject({ ok: false, pole: 'popis' })
    expect(await zalozZostavu({ modulKod: MODUL, nazov: 'x', polozky: [{ katalogPolozkaId: '00000000-0000-4000-8000-000000000000', pravidlo: { druh: 'cennik' } }] })).toMatchObject({
      ok: false,
      dovod: 'neexistuje',
    })

    ako('rozpoctar')
    expect(await zalozZostavu({ modulKod: MODUL, nazov: 'Rozpočtár' })).toMatchObject({ ok: false, dovod: 'pristup' })
    expect(await upravZostavu(z.id, { nazov: 'Rozpočtár' })).toMatchObject({ ok: false, dovod: 'pristup' })
  })

  it('úprava názvu, popisu, aktivity a celého zoznamu položiek: AuditLog po poliach, verzia riadku, súbežná úprava, bez zmeny nič', async () => {
    const lista = await kp('Soklová lišta')
    const prechod = await kp('Lišta prechodová')
    const z = ok(await zalozZostavu({ modulKod: MODUL, nazov: 'Na úpravu', polozky: [{ katalogPolozkaId: lista.id, pravidlo: { druh: 'cennik' } }] })).zostava!
    const u = ok(
      await upravZostavu(
        z.id,
        {
          nazov: 'Upravená',
          popis: 'Nový popis',
          aktivna: false,
          polozky: [
            { katalogPolozkaId: prechod.id, pravidlo: { druh: 'pevne', mnozstvo: '2' } },
            { katalogPolozkaId: lista.id, pravidlo: { druh: 'vymera', kod: 'obvod', koeficient: '1,05' }, skupina: 'A' },
          ],
        },
        z.verziaRiadku,
      ),
    ).zostava!
    expect(u).toMatchObject({ nazov: 'Upravená', popis: 'Nový popis', aktivna: false, verziaRiadku: 2 })
    expect(u.polozky.map((p) => [p.nazov, p.pravidlo])).toEqual([
      ['Lišta prechodová', { druh: 'pevne', mnozstvo: '2' }],
      ['Soklová lišta', { druh: 'vymera', kod: 'obvod', koeficient: '1.05' }],
    ])
    const a = (await auditZostavy(z.id)).filter((x) => x.operacia === 'zostava.uprav')
    expect(a.map((x) => x.pole)).toEqual(['nazov', 'popis', 'aktivna', 'polozky'])
    expect(a[3]).toMatchObject({ stara: [expect.objectContaining({ nazov: 'Soklová lišta', pravidlo: { druh: 'cennik' } })], nova: [expect.objectContaining({ nazov: 'Lišta prechodová' }), expect.objectContaining({ skupina: 'A' })] })

    // súbežná úprava: stará verzia → konflikt s menom
    const k = await upravZostavu(z.id, { popis: 'Iný' }, z.verziaRiadku)
    expect(k).toMatchObject({ ok: false, dovod: 'konflikt', konflikt: 'subezna', sprava: expect.stringContaining('Test admin') })
    // bez zmeny: ani audit, ani verzia
    const bez = ok(await upravZostavu(z.id, { nazov: 'Upravená', polozky: u.polozky.map((p) => ({ katalogPolozkaId: p.katalogPolozkaId, pravidlo: p.pravidlo, predvolene: p.predvolene, skupina: p.skupina })) }, u.verziaRiadku)).zostava!
    expect(bez.verziaRiadku).toBe(2)
    expect((await auditZostavy(z.id)).length).toBe(1 + 4)
    // neaktívna sa rozpočtárovi neponúka
    ako('rozpoctar')
    expect(ok(await zostavyKonfiguratora(MODUL, { ibaAktivne: true })).zostavy.map((x) => x.nazov)).not.toContain('Upravená')
    ako('admin')
    expect(await upravZostavu('00000000-0000-4000-8000-000000000000', { nazov: 'x' })).toMatchObject({ ok: false, dovod: 'neexistuje' })
    expect(await upravZostavu(z.id, {})).toMatchObject({ ok: false, dovod: 'neplatne' })
    expect(await upravZostavu(z.id, { nazov: 'x' }, 0)).toMatchObject({ ok: false, dovod: 'neplatne' })
  })

  it('kópia „(kópia)“, „(kópia 2)“; poradie Hore / Dole; zmazanie s AuditLogom (položky zákaziek sa nemenia)', async () => {
    const z = ok(await zostavyKonfiguratora(MODUL)).zostavy.find((x) => x.nazov === 'Laminátová podlaha – materiál')!
    const k1 = ok(await duplikujZostavu(z.id)).zostava!
    const k2 = ok(await duplikujZostavu(z.id)).zostava!
    expect([k1.nazov, k2.nazov]).toEqual(['Laminátová podlaha – materiál (kópia)', 'Laminátová podlaha – materiál (kópia 2)'])
    expect(k1.polozky.map((p) => p.pravidlo)).toEqual(z.polozky.map((p) => p.pravidlo))
    expect((await auditZostavy(k1.id))[0]).toMatchObject({ operacia: 'zostava.duplikuj', nova: expect.objectContaining({ kopiaZ: z.id }) })

    const zoradene = ok(await zoradZostavy(MODUL, [k2.id, z.id])).zostavy
    expect(zoradene.slice(0, 2).map((x) => x.id)).toEqual([k2.id, z.id])
    expect((await auditZostavy(k2.id)).at(-1)).toMatchObject({ operacia: 'zostava.zorad', pole: 'poradie' })
    expect(await zoradZostavy(MODUL, ['00000000-0000-4000-8000-000000000000'])).toMatchObject({ ok: false, dovod: 'neplatne' })

    const k1po = zoradene.find((x) => x.id === k1.id)!
    expect(k1po.verziaRiadku).toBe(2)
    expect(await zmazZostavu(k1.id, k1.verziaRiadku)).toMatchObject({ ok: false, konflikt: 'subezna' })
    const po = ok(await zmazZostavu(k1.id, k1po.verziaRiadku)).zostavy
    expect(po.some((x) => x.id === k1.id)).toBe(false)
    expect(await db().select().from(zostavaPolozka).where(eq(zostavaPolozka.zostavaId, k1.id))).toEqual([])
    expect((await auditZostavy(k1.id)).at(-1)).toMatchObject({ operacia: 'zostava.zmaz', pole: null, nova: null, stara: expect.objectContaining({ nazov: k1.nazov }) })
    expect(await zmazZostavu(k1.id)).toMatchObject({ ok: false, dovod: 'neexistuje' })
  })
})

describe('Uložiť výber ako zostavu', () => {
  it('Rozpočtár aj Admin; prázdny výber odmietne; Čitateľ nie', async () => {
    const lista = await kp('Soklová lišta')
    ako('rozpoctar')
    const v = ok(await ulozVyberAkoZostavu({ modulKod: MODUL, nazov: 'Z výberu', polozky: [{ katalogPolozkaId: lista.id, pravidlo: { druh: 'pevne', mnozstvo: '12.5' } }] }))
    expect(v.zostava).toMatchObject({ nazov: 'Z výberu', zmenene: { kto: 'Test rozpoctar' } })
    expect((await auditZostavy(v.zostava!.id))[0]).toMatchObject({ operacia: 'zostava.zKonfiguratora', kto: pouzivatelia.rozpoctar.id })
    expect(await ulozVyberAkoZostavu({ modulKod: MODUL, nazov: 'Prázdna' })).toMatchObject({ ok: false, dovod: 'neplatne', sprava: 'Vyberte aspoň jednu položku z cenníka.' })
    expect(await ulozVyberAkoZostavu({ modulKod: MODUL, nazov: 'z výberu', polozky: [{ katalogPolozkaId: lista.id, pravidlo: { druh: 'cennik' } }] })).toMatchObject({ ok: false, konflikt: 'duplicita' })
    ako('citatel')
    expect(await ulozVyberAkoZostavu({ modulKod: MODUL, nazov: 'Čitateľ', polozky: [{ katalogPolozkaId: lista.id, pravidlo: { druh: 'cennik' } }] })).toMatchObject({ ok: false, dovod: 'pristup' })
  })
})

describe('položka cenníka v zostave', () => {
  it('nedá sa zmazať (iba archivovať), detail ukáže zostavy; archivovaná ostane v zostave a dá sa uložiť, nová archivovaná nie', async () => {
    const nova = ok(await zalozPolozkuCennika({ nazov: 'Lišta do zostavy', modulKod: MODUL, cena: { nakupMj: '3' } })).polozka
    const z0 = ok(await zostavyKonfiguratora(MODUL)).zostavy.find((x) => x.nazov === 'Laminátová podlaha – materiál')!
    ok(await upravZostavu(z0.id, { polozky: [...z0.polozky.map((p) => ({ katalogPolozkaId: p.katalogPolozkaId, pravidlo: p.pravidlo })), { katalogPolozkaId: nova.id, pravidlo: { druh: 'cennik' } }] }, z0.verziaRiadku))
    const pocet = ok(await zoznamCennika({ modul: MODUL, naStranu: 100 })).polozky.find((p) => p.id === nova.id)!
    expect([pocet.pouzitaVZakazkach, pocet.pouzitaVZostavach]).toEqual([0, 1])
    const detail = ok(await detailPolozkyCennika(nova.id)).polozka
    expect(detail.zostavy).toEqual([{ id: z0.id, nazov: 'Laminátová podlaha – materiál', modulKod: MODUL }])
    const v = await zmazPolozkuCennika(nova.id)
    expect(v).toMatchObject({ ok: false, dovod: 'neplatne', sprava: 'Položku „Lišta do zostavy“ používa 1 zostava – nedá sa zmazať, môžete ju archivovať.' })
    // aj zákazka aj zostava
    const vZakazke = await kp('Soklová lišta')
    const v2 = await zmazPolozkuCennika(vZakazke.id)
    expect(v2.ok ? '' : v2.sprava).toMatch(/^Položku „Soklová lišta“ používa 1 zákazka a \d+ zost(ava|avy|áv) – nedá sa zmazať, môžete ju archivovať\.$/)

    ok(await archivujPolozkyCennika([nova.id]))
    const z = ok(await zostavyKonfiguratora(MODUL)).zostavy.find((x) => x.nazov === 'Laminátová podlaha – materiál')!
    expect(z.polozky.find((p) => p.katalogPolozkaId === nova.id)).toMatchObject({ aktivna: false })
    // existujúca archivovaná ostáva, nová archivovaná do inej zostavy nie
    const polozky = z.polozky.map((p) => ({ katalogPolozkaId: p.katalogPolozkaId, pravidlo: p.pravidlo, predvolene: p.predvolene, skupina: p.skupina }))
    ok(await upravZostavu(z.id, { popis: 'S archivovanou', polozky: [...polozky].reverse() }, z.verziaRiadku))
    expect(await zalozZostavu({ modulKod: MODUL, nazov: 'S archivovanou', polozky: [{ katalogPolozkaId: nova.id, pravidlo: { druh: 'cennik' } }] })).toMatchObject({
      ok: false,
      sprava: 'Položka „Lišta do zostavy“ je v cenníku archivovaná – do zostavy ju pridať nemôžete.',
    })
    ok(await archivujPolozkyCennika([nova.id], false))
  })
})

describe('obmedzenia schémy', () => {
  const kod = async (akcia: Promise<unknown>) => {
    try {
      await akcia
    } catch (e) {
      const x = e as { code?: string; cause?: { code?: string } }
      return x.cause?.code ?? x.code
    }
    return undefined
  }

  it('pravidlo a jeho stĺpce, koeficient, skupina; položka cenníka v zostave sa zmazať nedá (restrict); zostava sa maže s položkami', async () => {
    const lista = await kp('Soklová lišta')
    const [z] = await db().insert(zostava).values({ modulKod: MODUL, nazov: 'Schéma' }).returning()
    const pridaj = (zmena: Partial<typeof zostavaPolozka.$inferInsert>) => db().insert(zostavaPolozka).values({ zostavaId: z!.id, katalogPolozkaId: lista.id, ...zmena })
    expect(await kod(pridaj({ pravidlo: 'iné' }))).toBe('23514')
    expect(await kod(pridaj({ pravidlo: 'pevne' }))).toBe('23514')
    expect(await kod(pridaj({ pravidlo: 'pevne', mnozstvo: '0' }))).toBe('23514')
    expect(await kod(pridaj({ pravidlo: 'cennik', mnozstvo: '1' }))).toBe('23514')
    expect(await kod(pridaj({ pravidlo: 'vymera', vymera: 'steny' }))).toBe('23514')
    expect(await kod(pridaj({ pravidlo: 'vymera', vymera: 'Steny', koeficient: '1' }))).toBe('23514')
    expect(await kod(pridaj({ pravidlo: 'vymera', vymera: 'steny', koeficient: '101' }))).toBe('23514')
    expect(await kod(pridaj({ skupina: ' A' }))).toBe('23514')
    expect(await kod(db().insert(zostava).values({ modulKod: MODUL, nazov: ' Schéma' }))).toBe('23514')
    expect(await kod(db().insert(zostava).values({ modulKod: MODUL, nazov: 'SCHÉMA' }))).toBe('23505')
    await pridaj({ pravidlo: 'vymera', vymera: 'steny', koeficient: '1.25' })
    expect(await kod(pridaj({}))).toBe('23505')
    expect(await kod(db().delete(katalogPolozka).where(eq(katalogPolozka.id, lista.id)))).toBe('23503')
    // verzia riadku zostavy: trigger
    const [u] = await db().update(zostava).set({ popis: 'x' }).where(eq(zostava.id, z!.id)).returning()
    expect(u?.verziaRiadku).toBe(2)
    await db().delete(zostava).where(eq(zostava.id, z!.id))
    const [p] = await db().execute<{ pocet: number }>(sql`select count(*)::int as pocet from zostava_polozka where zostava_id = ${z!.id}`).then((r) => r.rows)
    expect(p?.pocet).toBe(0)
  })
})
