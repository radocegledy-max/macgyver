/**
 * Zvyklosti nad testovacou databázou (lib/data/agent/zvyklosti.ts, server actions lib/agent/akcie-zvyklosti.ts):
 * podklady rozboru iba z poslednej odoslanej verzie nearchivovaných zákaziek (bez vzorovej, bez rozpracovaných),
 * veta pri malom počte ponúk, prepočet (nové čakajú, neplatné sa vrátia, zamietnuté a prijaté sa nemenia), prijatie
 * skriptu, pravidla „zvyčajne aj“ a predvolenej prirážky s AuditLogom, Upraviť a prijať, Vrátiť, prepínač pravidla,
 * prepočet po odoslaní verzie, štatistika mesiaca a oprávnenia (iba Admin).
 */
import { and, asc, eq, inArray, sql } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, zatvorDb } from '@/lib/db/klient'
import { agentNavrh, agentPravidlo, agentSkript, agentUloha, aiSpotreba, auditLog, katalogPolozka, modul, nastavenieModulu, polozka, sekcia, zakazka } from '@/lib/db/schema'
import { pravidlaModulu } from '@/lib/ai/suvislosti'
import {
  navrhNaUpravu,
  nastavPravidlo,
  podkladyEditoraSkriptov,
  prepocitajZvyklosti,
  prijmiNavrh,
  statistikaAgenta,
  vratRozhodnutie,
  zamietniNavrh,
  zvyklosti,
} from '@/lib/agent/akcie-zvyklosti'
import { praceKroku } from '@/components/sprava/agent/texty'
import { MODULY } from '@/lib/moduly'
import { RYCHLE_STARTY_01 } from '../jadro/definicie/stavba-praca'
import { archivujZakazkuDb, odosliVerziuDb, poslednaVerzia, zalozPrazdnuZakazkuDb } from '../jadro/zakazky'
import { ok, pripravSpravu, type PouzivateliaTestu, type Rola } from '../sprava/testy'
import { odosliVerziu } from '../verzie'
import { predvoleneKonfiguratorovDb } from './predvolene'
import { ponukyNaRozborDb } from './zvyklosti'

vi.mock('next/headers', async () => (await import('@/lib/data/testy/poziadavka')).nextHeaders)

let pouzivatelia: PouzivateliaTestu
let ako: (rola: Rola) => void
/** konfigurátor bez pravidiel súvislostí v kóde s aspoň 5 aktívnymi položkami cenníka */
let KOD = ''
let A = { id: '', nazov: '' }
let B = { id: '', nazov: '' }
let C = { id: '', nazov: '' }
let E = { id: '', nazov: '' }

type PolozkaTestu = { id: string; nazov: string; mnozstvo?: string; vazba?: string }

/** Zákazka s položkami cenníka v konfigurátore `KOD` (zapnutý), voliteľne odoslaná; vráti id zákazky a verzie. */
async function ponuka(nazov: string, polozky: readonly PolozkaTestu[], m: { prirazka?: string; odoslat?: boolean } = {}): Promise<{ zakazkaId: string; verziaId: string }> {
  return db().transaction(async (tx) => {
    const z = await zalozPrazdnuZakazkuDb(tx, { nazov }, pouzivatelia.admin.id)
    const v = (await poslednaVerzia(tx, z.zakazkaId))!
    const [mo] = await tx.select().from(modul).where(and(eq(modul.verziaId, v.id), eq(modul.kod, KOD)))
    await tx.update(modul).set({ zapnuty: true, ...(m.prirazka ? { prirazka: m.prirazka } : {}) }).where(eq(modul.id, mo!.id))
    let [s] = await tx.select().from(sekcia).where(eq(sekcia.modulId, mo!.id)).limit(1)
    if (!s) [s] = await tx.insert(sekcia).values({ modulId: mo!.id, nazov: 'Test', poradie: 1 }).returning()
    let poradie = 1
    for (const p of polozky) {
      await tx.insert(polozka).values({
        modulId: mo!.id,
        sekciaId: s!.id,
        poradie: poradie++,
        predmet: p.nazov,
        mj: 'ks',
        mnozstvo: p.mnozstvo ?? '1',
        vazba: p.vazba ?? null,
        katalogPolozkaId: p.id,
      })
    }
    if (m.odoslat !== false) await odosliVerziuDb(tx, v.id, pouzivatelia.admin.id)
    return { zakazkaId: z.zakazkaId, verziaId: v.id }
  })
}

const navrhy = async () => ok(await zvyklosti()).stav.navrhy
const vsetkyNavrhy = () => db().select().from(agentNavrh).orderBy(asc(agentNavrh.vytvorene))
const audit = (entita: string) =>
  db().select({ operacia: auditLog.operacia, pole: auditLog.pole, nova: auditLog.novaHodnota, stara: auditLog.staraHodnota }).from(auditLog).where(eq(auditLog.entita, entita)).orderBy(asc(auditLog.id))

beforeAll(async () => {
  ;({ pouzivatelia, ako } = await pripravSpravu())
  const pocty = await db()
    .select({ kod: katalogPolozka.modulKod, n: sql<number>`count(*)::int` })
    .from(katalogPolozka)
    .where(eq(katalogPolozka.aktivna, true))
    .groupBy(katalogPolozka.modulKod)
  const kod = MODULY.find((m) => pravidlaModulu(m.kod).length === 0 && (pocty.find((p) => p.kod === m.kod)?.n ?? 0) >= 5)?.kod
  if (!kod) throw new Error('V cenníku vzoru chýba konfigurátor s 5 položkami bez pravidiel súvislostí.')
  KOD = kod
  const polozky = await db().select({ id: katalogPolozka.id, nazov: katalogPolozka.nazov }).from(katalogPolozka).where(and(eq(katalogPolozka.modulKod, KOD), eq(katalogPolozka.aktivna, true))).orderBy(asc(katalogPolozka.nazov)).limit(4)
  ;[A, B, C, E] = polozky as [typeof A, typeof A, typeof A, typeof A]
})

beforeEach(() => ako('admin'))

afterAll(async () => {
  await zatvorDb()
})

describe('podklady a málo ponúk', () => {
  it('iba posledná odoslaná verzia nearchivovaných zákaziek (bez vzorovej a rozpracovaných); pri 2 ponukách veta, žiadny návrh', async () => {
    await ponuka('Z1', [A, B], { prirazka: '0.3' })
    await ponuka('Z2', [A, B], { prirazka: '0.3' })
    // rozpracovaná sa nepočíta
    await ponuka('Rozpracovaná', [A, B], { odoslat: false })
    const p = await ponukyNaRozborDb(db())
    expect(p.map((x) => x.nazov).sort()).toEqual(['Z1', 'Z2'])
    const m = p[0]!.moduly.find((x) => x.kod === KOD)!
    expect(m).toMatchObject({ zapnuty: true, prirazka: '0.3' })
    expect(m.polozky.map((x) => [x.katalogPolozkaId, x.mnozstvo, x.generovana])).toEqual([
      [A.id, '1', false],
      [B.id, '1', false],
    ])

    const v = ok(await prepocitajZvyklosti())
    expect(v.prepocet).toMatchObject({ nove: 0, pocetPonuk: 2 })
    expect(v.stav.navrhy).toEqual([])
    expect(v.stav.pocetPonuk).toBe(2)
    expect(v.stav.vetaMalaPonuk).toBe('Agent sa učí z odoslaných ponúk. Zatiaľ sú 2 – návrhy pribudnú od 3.')
  })
})

describe('prepočet, prijatie a zamietnutie', () => {
  it('6 ponúk: skript (A, B), zvyčajne aj (C ↔ E), prirážka; dôkaz a zákazky', async () => {
    await ponuka('Z3', [A, B, C, E], { prirazka: '0.3' })
    await ponuka('Z4', [A, B, C, E], { prirazka: '0.3' })
    await ponuka('Z5', [A, B, C, E])
    await ponuka('Z6', [A, B])
    const v = ok(await prepocitajZvyklosti())
    expect(v.prepocet.pocetPonuk).toBe(6)
    expect(v.stav.vetaMalaPonuk).toBeNull()
    const druhy = v.stav.navrhy.map((n) => n.druh)
    // skript A + B (v každej ponuke); C a E sú v 3 ponukách vždy spolu → zvyčajne aj C → E a E → C (A, B sú v ponukách
    // tak či tak – v skripte – a zvyčajne aj k nim nevznikne)
    expect(druhy).toEqual(['skript', 'zvycajne', 'zvycajne', 'prirazka'])
    const skript = v.stav.navrhy[0]
    const zvycajne = v.stav.navrhy.filter((n) => n.druh === 'zvycajne')
    const ce = zvycajne.find((n) => (n.obsah as { ak: { id: string } }).ak.id === C.id && (n.obsah as { pridat: { id: string } }).pridat.id === E.id)
    const prirazka = v.stav.navrhy.at(-1)
    expect(skript!.obsah).toMatchObject({ druh: 'skript', kroky: [{ druh: 'konfiguratory', kody: [KOD] }, { druh: 'polozky', modul: KOD }] })
    const polozky = (skript!.obsah as { kroky: { druh: string; polozky?: { katalogPolozkaId: string; pravidlo: unknown }[] }[] }).kroky[1]!.polozky!
    expect(polozky.map((p) => p.katalogPolozkaId)).toEqual([A.id, B.id])
    expect(polozky[0]!.pravidlo).toEqual({ druh: 'pevne', mnozstvo: '1' })
    expect(skript!.dokaz).toMatchObject({ pocet: 6, z: 6 })
    expect(skript!.textDokazu).toBe('v 6 zo 6 ponúk')
    expect(skript!.veta).toMatch(/dávate do ponuky spolu/)
    expect(skript!.dokaz.zakazky.map((z) => z.nazov).sort()).toEqual(['Z1', 'Z2', 'Z3', 'Z4', 'Z5', 'Z6'])
    expect(ce!.obsah).toMatchObject({ druh: 'zvycajne', modul: KOD, ak: { id: C.id, nazov: C.nazov }, pridat: { id: E.id, nazov: E.nazov } })
    expect(ce!.dokaz).toMatchObject({ pocet: 3, z: 3 })
    expect(ce!.dokaz.zakazky.map((z) => z.nazov).sort()).toEqual(['Z3', 'Z4', 'Z5'])
    const predvolena = (await predvoleneKonfiguratorovDb(db()))[KOD]!.prirazka
    expect(prirazka!.obsah).toEqual({ druh: 'prirazka', modul: KOD, prirazka: '0.3', predvolena })
    expect(prirazka!.dokaz).toMatchObject({ pocet: 4, z: 6 })
    // položky cenníka pre texty obrazovky
    expect(v.stav.polozky[A.id]).toMatchObject({ nazov: A.nazov, aktivna: true, modulKod: KOD })

    // druhý prepočet: tie isté odtlačky – nič nové, žiadne zdvojenie
    const v2 = ok(await prepocitajZvyklosti())
    expect(v2.prepocet).toMatchObject({ nove: 0, obnovene: 0, neplatne: 0 })
    expect((await vsetkyNavrhy()).length).toBe(4)
    expect(v2.stav.prepocitane).not.toBeNull()
  })

  it('Prijať skript: skript zo zvyklostí v Skriptoch (AuditLog), návrh prijatý; Vrátiť ho zmaže a návrh čaká', async () => {
    const n = (await navrhy()).find((x) => x.druh === 'skript')!
    const v = ok(await prijmiNavrh(n.id))
    expect(v.vysledok).toMatchObject({ druh: 'skript', nazov: `Zvyčajné položky – ${MODULY.find((m) => m.kod === KOD)!.nazov}` })
    const skriptId = (v.vysledok as { skriptId: string }).skriptId
    const [s] = await db().select().from(agentSkript).where(eq(agentSkript.id, skriptId))
    expect(s).toMatchObject({ povod: 'zvyklost', aktivny: true, popis: 'Zo zvyklostí – v 6 zo 6 ponúk.' })
    const [r] = await db().select().from(agentNavrh).where(eq(agentNavrh.id, n.id))
    expect(r).toMatchObject({ stav: 'prijaty', rozhodolId: pouzivatelia.admin.id, vysledokId: skriptId })
    expect(r!.rozhodnute).not.toBeNull()
    expect(v.stav.navrhy.some((x) => x.id === n.id)).toBe(false)
    expect((await audit('agent_skript')).at(-1)).toMatchObject({ operacia: 'agent_skript.zvyklost', pole: null })

    // Vrátiť: skript zmizne, návrh znova čaká
    ok(await vratRozhodnutie(n.id))
    expect(await db().select().from(agentSkript).where(eq(agentSkript.id, skriptId))).toEqual([])
    expect((await db().select().from(agentNavrh).where(eq(agentNavrh.id, n.id)))[0]).toMatchObject({ stav: 'caka', rozhodnute: null, vysledokId: null })
    expect((await audit('agent_skript')).at(-1)).toMatchObject({ operacia: 'agent_skript.zmaz', nova: null })
    // a znova prijať (ďalšie testy počítajú s prijatým skriptom)
    ok(await prijmiNavrh(n.id))
    expect(await prijmiNavrh(n.id)).toMatchObject({ ok: false, dovod: 'konflikt' })
  })

  it('Prijať „zvyčajne aj“ → aktívne pravidlo s dôkazom (AuditLog); Zamietnuť opačné – po prepočte sa nevráti', async () => {
    const zvycajne = (await navrhy()).filter((x) => x.druh === 'zvycajne')
    const dvojica = (ak: string, pridat: string) => zvycajne.find((n) => n.obsah.druh === 'zvycajne' && n.obsah.ak.id === ak && n.obsah.pridat.id === pridat)
    const ce = dvojica(C.id, E.id)
    const ec = dvojica(E.id, C.id)
    const v = ok(await prijmiNavrh(ce!.id))
    expect(v.vysledok.druh).toBe('pravidlo')
    const [p] = await db().select().from(agentPravidlo)
    expect(p).toMatchObject({ modulKod: KOD, pocet: 3, z: 3, aktivne: true, navrhId: ce!.id })
    expect(v.stav.pravidla).toHaveLength(1)
    expect(v.stav.pravidla[0]).toMatchObject({ aktivne: true, pocet: 3, z: 3 })
    expect(v.stav.pravidla[0]!.akNazov).toBe((ce!.obsah as { ak: { nazov: string } }).ak.nazov)
    expect((await audit('agent_pravidlo')).at(-1)).toMatchObject({ operacia: 'agent_pravidlo.zaloz', pole: null })

    ok(await zamietniNavrh(ec!.id))
    const po = ok(await prepocitajZvyklosti())
    expect(po.stav.navrhy.map((x) => x.id)).not.toContain(ec!.id)
    expect((await db().select().from(agentNavrh).where(eq(agentNavrh.id, ec!.id)))[0]!.stav).toBe('zamietnuty')
    expect(await zamietniNavrh(ec!.id)).toMatchObject({ ok: false, dovod: 'konflikt' })
  })

  it('prepínač pravidla (AuditLog, súbežná úprava); Vrátiť prijaté pravidlo ho zmaže', async () => {
    const [p] = await db().select().from(agentPravidlo)
    const v = ok(await nastavPravidlo(p!.id, false, p!.verziaRiadku))
    expect(v.stav.pravidla[0]!.aktivne).toBe(false)
    expect((await audit('agent_pravidlo')).at(-1)).toMatchObject({ operacia: 'agent_pravidlo.uprav', pole: 'aktivne', stara: true, nova: false })
    expect(await nastavPravidlo(p!.id, true, p!.verziaRiadku)).toMatchObject({ ok: false, dovod: 'konflikt' })
    ok(await nastavPravidlo(p!.id, true))
    expect((await db().select().from(agentPravidlo))[0]!.aktivne).toBe(true)
  })

  it('Prijať prirážku → predvolená prirážka konfigurátora v Správe (AuditLog); Vrátiť vráti pôvodnú', async () => {
    const n = (await navrhy()).find((x) => x.druh === 'prirazka')!
    const pred = (await db().select().from(nastavenieModulu).where(eq(nastavenieModulu.modulKod, KOD)))[0]?.predvolenaPrirazka ?? null
    ok(await prijmiNavrh(n.id))
    const [r] = await db().select().from(nastavenieModulu).where(eq(nastavenieModulu.modulKod, KOD))
    expect(Number(r!.predvolenaPrirazka)).toBe(0.3)
    const zaznam = (await audit('nastavenie_modulu')).at(-1)
    expect(zaznam).toMatchObject({ operacia: 'konfigurator.zvyklost', pole: 'predvolenaPrirazka' })
    expect(Number(zaznam!.nova)).toBe(0.3)
    ok(await vratRozhodnutie(n.id))
    const [r2] = await db().select().from(nastavenieModulu).where(eq(nastavenieModulu.modulKod, KOD))
    expect(r2!.predvolenaPrirazka === null ? null : Number(r2!.predvolenaPrirazka)).toBe(pred === null ? null : Number(pred))
    expect((await navrhy()).some((x) => x.id === n.id)).toBe(true)
    // prijať znova – predvolená je 30 % a ďalší prepočet už návrh prirážky nemá (rovná sa predvolenej)
    ok(await prijmiNavrh(n.id))
    const po = ok(await prepocitajZvyklosti())
    expect(po.stav.navrhy.filter((x) => x.druh === 'prirazka')).toEqual([])
  })

  it('čakajúci návrh, ktorý rozbor prestal nachádzať, je neplatný a skrytý; nájdený znova čaká (obnovený)', async () => {
    // ďalšie 3 ponuky s C a E → C a E sú v 6 z 9 ponúk → nový skript A, B, C, E (iný odtlačok) čaká
    for (const n of ['Z7', 'Z8', 'Z9']) await ponuka(n, [C, E])
    const v1 = ok(await prepocitajZvyklosti())
    expect(v1.prepocet.nove).toBe(1)
    expect(v1.stav.navrhy.map((n) => n.druh)).toEqual(['skript'])
    const novy = v1.stav.navrhy[0]!
    expect(novy.dokaz.z).toBe(9)
    // dôkaz = ponuky so všetkými štyrmi položkami spolu (Z3 – Z5), rovnaké číslo ako „v 3 z 9 ponúk“
    expect(novy.dokaz.pocet).toBe(3)
    expect(novy.dokaz.zakazky.map((x) => x.nazov).sort()).toEqual(['Z3', 'Z4', 'Z5'])
    const z = await db().select({ id: zakazka.id }).from(zakazka).where(inArray(zakazka.nazov, ['Z7', 'Z8', 'Z9']))
    // archivované zákazky sa nerátajú → skript A, B, C, E rozbor nenájde → neplatný (skrytý); rozhodnuté sa nemenia
    await db().transaction(async (tx) => {
      for (const x of z) await archivujZakazkuDb(tx, x.id, null)
    })
    const v2 = ok(await prepocitajZvyklosti())
    expect(v2.prepocet).toMatchObject({ neplatne: 1, pocetPonuk: 6 })
    expect(v2.stav.navrhy).toEqual([])
    expect((await db().select().from(agentNavrh).where(eq(agentNavrh.id, novy.id)))[0]!.stav).toBe('neplatny')
    expect((await vsetkyNavrhy()).map((n) => n.stav).sort()).toEqual(['neplatny', 'prijaty', 'prijaty', 'prijaty', 'zamietnuty'])
    // zákazky späť → neplatný čaká znova (obnovený)
    await db().transaction(async (tx) => {
      for (const x of z) await archivujZakazkuDb(tx, x.id, null, false)
    })
    const v3 = ok(await prepocitajZvyklosti())
    expect(v3.prepocet).toMatchObject({ nove: 0, obnovene: 1, neplatne: 0 })
    expect(v3.stav.navrhy.map((n) => n.id)).toEqual([novy.id])
  })

  it('Upraviť a prijať: koncept s krokmi návrhu, uložený skript s iným názvom a frázou; podklady editora', async () => {
    const n = (await navrhy()).find((x) => x.druh === 'skript')!
    expect(n.dokaz.z).toBe(9)
    const u = ok(await navrhNaUpravu(n.id)).navrh
    expect(u.kroky).toEqual((n.obsah as { kroky: unknown }).kroky)
    expect(u.nazov).toMatch(/^Zvyčajné položky – .+ 2$/)
    const v = ok(await prijmiNavrh(n.id, { nazov: 'Moja sada', popis: '', frazy: ['moja sada'], kroky: u.kroky }))
    expect(v.vysledok).toMatchObject({ druh: 'skript', nazov: 'Moja sada' })
    const [s] = await db().select().from(agentSkript).where(eq(agentSkript.nazov, 'Moja sada'))
    expect(s).toMatchObject({ povod: 'zvyklost', frazy: ['moja sada'] })
    expect(await navrhNaUpravu(n.id)).toMatchObject({ ok: false, dovod: 'neexistuje' })
    // neplatný koncept sa neuloží
    expect(await prijmiNavrh(crypto.randomUUID(), { nazov: 'X', kroky: [] })).toMatchObject({ ok: false })

    const p = ok(await podkladyEditoraSkriptov()).podklady
    expect(p.konfiguratory.map((k) => k.kod)).toEqual(MODULY.map((m) => m.kod))
    expect(p.polozky[A.id]).toMatchObject({ nazov: A.nazov, modulKod: KOD })
    expect(p.bezneVymery.length).toBeGreaterThan(0)

    // kolo k20 C3: dlaždice aj z detailov kroku (Silikónovanie), voľby na odlíšenie výskytov, šablóna miestností
    const k01 = p.konfiguratory.find((k) => k.kod === 'stavba-praca')!
    expect(k01.dlazdice.silikon).toBe('Silikónovanie')
    expect(k01.textyMiestnosti).toEqual({ vsetky: 'celý byt', ziadne: 'bez miestnosti' })
    expect(k01.parametreDlazdic.malba?.map((x) => x.id)).toEqual(['farba', 'rozsah', 'co'])
    expect(p.miestnosti.find((m) => m.nazov === 'Obývačka')?.znacky).toContain('obyvacka')
    // štart „Kompletná rekonštrukcia bytu“ ako kroky skriptu: dve maľby sa rozlíšia, žiadny riadok „práca“
    const kompletna = RYCHLE_STARTY_01.find((s) => s.id === 'kompletna')!
    const prace = praceKroku(kompletna.vyskyty, k01, p.miestnosti)
    expect(prace.preskocene).toBe(0)
    expect(prace.prace).toHaveLength(kompletna.vyskyty.length)
    expect(prace.prace).toContain('Silikónovanie')
    expect(prace.prace.filter((x) => x.startsWith('Maľba'))).toEqual(['Maľba – Biela · celý byt', 'Maľba – Farebná · 1 stena · Obývačka'])
  })
})

describe('prepočet po odoslaní, štatistika a oprávnenia', () => {
  it('odoslanie verzie (server action) prepočíta zvyklosti mimo transakcie odoslania', async () => {
    const pred = (await db().select({ kedy: sql<string>`max(${agentNavrh.prepocitane})::text` }).from(agentNavrh))[0]!.kedy
    const z = await ponuka('Z14', [A, B], { odoslat: false })
    ako('rozpoctar')
    ok(await odosliVerziu(z.verziaId))
    ako('admin')
    const po = (await db().select({ kedy: sql<string>`max(${agentNavrh.prepocitane})::text` }).from(agentNavrh))[0]!.kedy
    expect(po > pred).toBe(true)
  })

  it('štatistika mesiaca: skripty a pravidlá bez AI, AI zvlášť; nerozpoznané príkazy sa nerátajú', async () => {
    await db().delete(agentUloha)
    const kto = pouzivatelia.admin.id
    await db()
      .insert(agentUloha)
      .values([
        { ktoId: kto, obrazovka: 'skladanie', druh: 'skript', vysledok: 'hotovo' },
        { ktoId: kto, obrazovka: 'zakazky', druh: 'pravidlo', vysledok: 'hotovo' },
        { ktoId: kto, obrazovka: 'zakazky', druh: 'pravidlo', vysledok: 'nic' },
        { ktoId: kto, obrazovka: 'skladanie', druh: 'ai', vysledok: 'prijaty' },
        { ktoId: kto, obrazovka: 'skladanie', druh: 'ai', vysledok: 'nic' },
        // minulý mesiac
        { ktoId: kto, obrazovka: 'skladanie', druh: 'skript', vysledok: 'hotovo', kedy: new Date(Date.now() - 40 * 24 * 3600 * 1000) },
      ])
    // bez spotreby AI tento mesiac: 0
    await db().delete(aiSpotreba)
    expect(ok(await statistikaAgenta()).statistika).toEqual({ bezAi: 2, sAi: 2, skripty: 1, pravidla: 1, nakladUsd: '0' })
    // náklad AI: súčet všetkých použití tohto mesiaca (aj sprievodca a texty, aj bez používateľa), minulý mesiac nie
    await db()
      .insert(aiSpotreba)
      .values([
        { pouzivatelId: kto, model: 'claude-sonnet-5-5', ucel: 'agent', nakladUsd: '0.123456' },
        { pouzivatelId: null, model: 'claude-sonnet-5-5', ucel: 'sprievodca', nakladUsd: '0.08' },
        { pouzivatelId: kto, model: 'claude-sonnet-5-5', ucel: 'text_ponuky', nakladUsd: '0.006544' },
        { pouzivatelId: kto, model: 'claude-sonnet-5-5', ucel: 'poradca', nakladUsd: '5', kedy: new Date(Date.now() - 40 * 24 * 3600 * 1000) },
      ])
    expect(ok(await statistikaAgenta()).statistika.nakladUsd).toBe('0.21')
    await db().delete(aiSpotreba)
  })

  it('iba Admin: Rozpočtár a Čitateľ dostanú „pristup“', async () => {
    for (const rola of ['rozpoctar', 'citatel'] as const) {
      ako(rola)
      expect(await zvyklosti()).toMatchObject({ ok: false, dovod: 'pristup' })
      expect(await prepocitajZvyklosti()).toMatchObject({ ok: false, dovod: 'pristup' })
      expect(await statistikaAgenta()).toMatchObject({ ok: false, dovod: 'pristup' })
      expect(await podkladyEditoraSkriptov()).toMatchObject({ ok: false, dovod: 'pristup' })
      expect(await prijmiNavrh(crypto.randomUUID())).toMatchObject({ ok: false, dovod: 'pristup' })
    }
    ako('admin')
    expect(await prijmiNavrh('nie-je-id')).toMatchObject({ ok: false, dovod: 'neexistuje' })
  })
})
