/**
 * Správa → Dlaždice a voľby konfigurátora 02 Stavba – materiál nad testovacou DB (docs/KONFIGURATOR-MATERIAL.md §7):
 * načítanie so zdrojmi materiálu, uloženie zmenenej spotreby a odmietnutia servera ľudskou vetou (neznáma práca,
 * hĺbka 1, MJ mimo číselníka), „Uložiť aj do Správy“ zo zákazky – druh `spotreba` (pravidlo aj variant, nová revízia
 * copy-on-write, zákazka ostáva na svojej) a cena variantu s kľúčom `<dlaždica>.<variant>.<voľba>` (položka z mapy
 * ceny riadku, nová položka do mapy, vlastný variant ako nový variant), práva.
 */
import { and, desc, eq } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, zatvorDb } from '@/lib/db/klient'
import { katalogCena, katalogPolozka, konfiguratorDefinicia, modul } from '@/lib/db/schema'
import type { DefiniciaKonfiguratora, Dlazdica, KonfigModulu, ParameterCeny, PravidloSpotreby, VolbaCeny } from '@/lib/kalkulacia/konfigurator/typy'
import { operacieKonfiguratora } from '@/lib/konfigurator/dynamicky/zosuladenie'
import { dotknuteEntity } from '@/lib/operacie'
import { nacitajDefiniciuSpravy, ulozDefiniciu, ulozVolbuDoSpravy } from '@/lib/sprava/akcie-definicie'
import { miestoDlazdice, nahradDlazdicu, nahradParameter, novaDlazdicaZPrace, pridajDlazdicu } from '@/lib/sprava/definicia/upravy'
import { nacitajVerziu, type NacitanaVerzia } from '../jadro/riadky'
import { ulozDavkuDb } from '../jadro/ukladanie'
import { poslednaVerzia, zalozZakazkuZoVzoruDb } from '../jadro/zakazky'
import { bezDefinicie } from '@/lib/db/testy/bez-definicie'
import { bezRegistra } from '@/lib/testy/naplnenie'
import { ok, pripravSpravu, type PouzivateliaTestu, type Rola } from './testy'

vi.mock('next/headers', async () => (await import('@/lib/data/testy/poziadavka')).nextHeaders)

const KOD = 'stavba-material'
let pouzivatelia: PouzivateliaTestu
let ako: (rola: Rola) => void

const nacitaj = async (kod = KOD) => ok(await nacitajDefiniciuSpravy(kod)).data
const skupina = (def: DefiniciaKonfiguratora, id: string): Dlazdica => miestoDlazdice(def, id)!.dlazdica
const lepidlo = (def: DefiniciaKonfiguratora) => skupina(def, 'matObklad').parametre.find((p) => p.id === 'lepidlo') as ParameterCeny
const pravidlo = (def: DefiniciaKonfiguratora, dl: string, s: string) => skupina(def, dl).sucasti.find((x) => x.id === s)!.mnozstvo as PravidloSpotreby
const idPolozky = async (nazov: string) => (await db().select({ id: katalogPolozka.id }).from(katalogPolozka).where(and(eq(katalogPolozka.nazov, nazov), eq(katalogPolozka.modulKod, KOD))))[0]!.id
const cenyPolozky = (id: string) =>
  db().select({ nakup: katalogCena.nakupMj, predaj: katalogCena.predajMj, zdroj: katalogCena.zdroj }).from(katalogCena).where(eq(katalogCena.katalogPolozkaId, id)).orderBy(desc(katalogCena.vytvorene))

async function stavZakazky(zakazkaId: string): Promise<NacitanaVerzia> {
  const v = await poslednaVerzia(db(), zakazkaId)
  return (await nacitajVerziu(db(), v!.id)) as NacitanaVerzia
}

/** Vlastný variant lepidla v zákazke (názov, balenie a spotreba zadané rozpočtárom). */
const MAPEI: VolbaCeny = { id: 'x-mapei', nazov: 'Lepidlo Mapei', kratko: null, nazovVRiadku: null, neutralna: false, znacky: [], katalog: null, rozmer: null, spotreba: '5', balenie: '20' }
const CERESIT: VolbaCeny = { ...MAPEI, id: 'x-ceresit', nazov: 'Lepidlo Ceresit', spotreba: '4.5', balenie: '25' }

/** Zákazka zo vzoru s voľbami modulu 02 (pripne aktívnu revíziu 02) a vlastnými variantmi lepidla. */
async function zakazka02(nazov: string): Promise<{ zakazkaId: string; verziaId: string; definiciaId: string }> {
  const kto = pouzivatelia.admin.id
  const zakazkaId = (await db().transaction((tx) => zalozZakazkuZoVzoruDb(tx, { nazov }, kto))).zakazkaId
  const s = await stavZakazky(zakazkaId)
  const d = await nacitaj()
  const konfig: KonfigModulu = { definiciaId: d.definiciaId!, dlazdice: {}, vlastneVolby: { 'matObklad.lepidlo': [MAPEI, CERESIT] }, vlastneDlazdice: [], prepisyCien: {}, ceny: {} }
  const ops = operacieKonfiguratora(s.rozpocet, { [d.definiciaId!]: d.definicia! }, { modul: KOD, konfig }, () => crypto.randomUUID(), { ceny: {} })
  const v = await ulozDavkuDb(
    db(),
    { id: crypto.randomUUID(), verziaRozpoctuId: s.verzia.id, operacie: ops, ocakavaneVerzie: Object.fromEntries(dotknuteEntity(ops).map((k) => [k, s.verzieRiadkov[k] ?? null])), zdroj: 'rucne', spatZnova: null, navrhId: null },
    kto,
  )
  if (!v.ok) throw new Error(`Voľby 02 sa neuložili: ${v.dovod}`)
  return { zakazkaId, verziaId: s.verzia.id, definiciaId: d.definiciaId! }
}

beforeAll(async () => {
  ;({ pouzivatelia, ako } = await pripravSpravu())
})

beforeEach(() => ako('admin'))

afterAll(async () => {
  await zatvorDb()
})

describe('načítanie a uloženie definície 02', () => {
  it('editor 02 dostane zdroj Stavba – práca s jej definíciou; editor 01 zdroje nemá (počíta z neho 02)', async () => {
    const d = await nacitaj()
    expect(d).toMatchObject({ modulKod: KOD, revizia: 1, pouziva: 0, prirazka: '0.1' })
    expect(d.definicia?.kroky.map((k) => k.nazov)).toEqual(['Búranie', 'Murovanie a omietky', 'Podlahy', 'Obklady', 'Maľovanie', 'Ostatný materiál'])
    // zdroje = aktívne definície iných konfigurátorov, ktoré samy nepočítajú z iného (od kola k14 aj 03 Zdravotechnika,
    // od kola k15 aj 04 Elektroinštalácia, od k16 aj 05 Podlaha)
    // (+ konfigurátory 06 – 18 z registra naplnení, k17 – tu sa rátajú iba 01 – 05)
    expect(d.zdroje.filter((z) => bezRegistra([z.kod]).length > 0).map((z) => [z.kod, z.nazov])).toEqual([
      ['stavba-praca', 'Stavba – práca'],
      ['zdravotechnika', 'Zdravotechnika'],
      ['elektroinstalacia', 'Elektroinštalácia'],
      ['podlaha', 'Podlaha'],
    ])
    expect(miestoDlazdice(d.zdroje[0]!.definicia, 'obklad')?.dlazdica.nazov).toBe('Obklad stien')
    expect(d.polozky[await idPolozky('Lepidlo S-line LFLEX20 flex')]).toMatchObject({ priklad: true })
    expect((await nacitaj('stavba-praca')).zdroje).toEqual([])
    // konfigurátor bez dlaždíc by mohol počítať z 01 aj 03 (z nich nepočíta nikto); od k17 má Okná definíciu – test si ju zruší
    const obnov = await bezDefinicie(db(), ['okna'])
    try {
      expect(bezRegistra((await nacitaj('okna')).zdroje.map((z) => z.kod))).toEqual(['stavba-praca', 'zdravotechnika', 'elektroinstalacia', 'podlaha'])
    } finally {
      await obnov()
    }
  })

  it('zmenená spotreba flexibilného lepidla a balenie sa uložia (nepoužitá revízia na mieste, audit dlaždice)', async () => {
    const d = await nacitaj()
    const p = lepidlo(d.definicia!)
    const nova = nahradDlazdicu(d.definicia!, nahradParameter(skupina(d.definicia!, 'matObklad'), { ...p, volby: p.volby.map((v) => (v.id === 'flex' ? { ...v, spotreba: '6', balenie: '20' } : v)) }))
    const v = ok(await ulozDefiniciu(KOD, nova, d.verziaRiadku!))
    expect(v).toMatchObject({ revizia: 1, novaRevizia: false, zmeny: 1, varovania: [] })
    expect(lepidlo((await nacitaj()).definicia!).volby.find((x) => x.id === 'flex')).toMatchObject({ spotreba: '6', balenie: '20' })
  })

  it('nová skupina „Materiál k práci“ pre plávajúcu podlahu sa uloží; overenie so zdrojom', async () => {
    const d = await nacitaj()
    const zdroj01 = d.zdroje[0]!.definicia
    const dl = novaDlazdicaZPrace(d.definicia!, 'stavba-praca', skupina(zdroj01, 'plavajuca'))
    ok(await ulozDefiniciu(KOD, pridajDlazdicu(d.definicia!, 'podlahy', 'dlazdice', dl), d.verziaRiadku!))
    expect(skupina((await nacitaj()).definicia!, dl.id)).toMatchObject({ nazov: 'Materiál na plávajúcu podlahu', mnozstvo: { druh: 'zPrace', dlazdica: 'plavajuca' } })
  })

  it('server odmietne zrozumiteľnou vetou: neznáma práca, hĺbka 1, MJ mimo číselníka', async () => {
    const d = await nacitaj()
    const obklad = skupina(d.definicia!, 'matObklad')
    const zPrace = obklad.mnozstvo as Extract<Dlazdica['mnozstvo'], { druh: 'zPrace' }>
    const neznama = nahradDlazdicu(d.definicia!, { ...obklad, mnozstvo: { ...zPrace, dlazdica: 'nieje' } })
    expect(await ulozDefiniciu(KOD, neznama, d.verziaRiadku!)).toMatchObject({ ok: false, dovod: 'neplatne', sprava: 'Obklady › Materiál na obklad stien › práca: Konfigurátor „Stavba – práca“ nemá prácu „nieje“.' })
    // MJ riadku bez balenia = jednotka spotreby „l“, ktorú číselník nemá
    const pen = obklad.sucasti.find((s) => s.id === 'pen')!
    const bezBalenia = nahradDlazdicu(d.definicia!, { ...obklad, sucasti: obklad.sucasti.map((s) => (s.id === 'pen' ? { ...pen, mj: 'l', mnozstvo: { ...(pen.mnozstvo as PravidloSpotreby), balenie: null } } : s)) })
    expect(await ulozDefiniciu(KOD, bezBalenia, d.verziaRiadku!)).toMatchObject({ ok: false, sprava: 'Jednotka „l“ nie je v Správe › Jednotky a miestnosti – pridajte ju tam alebo vyberte inú.' })
    // hĺbka 1: do 01 (z ktorej počíta 02) materiál k práci nepatrí
    const d01 = await nacitaj('stavba-praca')
    const zavisla = pridajDlazdicu(d01.definicia!, 'zaver', 'dlazdice', novaDlazdicaZPrace(d01.definicia!, KOD, skupina(d.definicia!, 'rohVentil')))
    const v = await ulozDefiniciu('stavba-praca', zavisla, d01.verziaRiadku!)
    expect(v).toMatchObject({ ok: false, dovod: 'neplatne' })
    expect(!v.ok && v.sprava).toMatch(/Stavba – materiál.*(sám počíta z iného|počíta materiál)/)
    // 02 nesmie počítať samo zo seba
    const sam = nahradDlazdicu(d.definicia!, { ...obklad, mnozstvo: { ...zPrace, modul: KOD } })
    expect(await ulozDefiniciu(KOD, sam, d.verziaRiadku!)).toMatchObject({ ok: false, sprava: 'Obklady › Materiál na obklad stien › práca: Materiál k práci musí počítať z iného konfigurátora.' })
  })
})

describe('Uložiť aj do Správy zo zákazky', () => {
  let z: { zakazkaId: string; verziaId: string; definiciaId: string }

  beforeAll(async () => {
    ako('admin')
    z = await zakazka02('K13 Správa – materiál do Správy')
  })

  it('spotreba bez variantu → pravidlo riadku v novej revízii (copy-on-write); zákazka ostáva na svojej revízii', async () => {
    const pred = await stavZakazky(z.zakazkaId)
    const m02 = pred.rozpocet.moduly.find((m) => m.kod === KOD)!
    expect(m02.konfig?.definiciaId).toBe(z.definiciaId)
    const v = ok(await ulozVolbuDoSpravy({ druh: 'spotreba', modul: KOD, verziaId: z.verziaId, dlazdica: 'matObklad', sucast: 'pen', variant: null, spotreba: '0.2', balenie: '10' }))
    expect(v).toMatchObject({ revizia: 2, katalogPolozkaId: null, novaPolozka: false, sprava: 'Uložené do Správy – nové zákazky to budú rátať takto, táto zákazka ostáva, ako je.' })
    expect(v.definiciaId).not.toBe(z.definiciaId)
    const aktivna = await nacitaj()
    expect(aktivna).toMatchObject({ revizia: 2, definiciaId: v.definiciaId, pouziva: 0 })
    expect(pravidlo(aktivna.definicia!, 'matObklad', 'pen')).toMatchObject({ spotreba: '0.2', balenie: '10' })
    // stará revízia sa nezmenila a zákazka je na nej
    const [stara] = await db().select().from(konfiguratorDefinicia).where(eq(konfiguratorDefinicia.id, z.definiciaId))
    expect(pravidlo(stara!.dokument as unknown as DefiniciaKonfiguratora, 'matObklad', 'pen')).toMatchObject({ spotreba: '0.15', balenie: '5' })
    const [riadok] = await db().select({ d: modul.definiciaId }).from(modul).where(and(eq(modul.verziaId, z.verziaId), eq(modul.kod, KOD)))
    expect(riadok?.d).toBe(z.definiciaId)
    expect((await stavZakazky(z.zakazkaId)).rozpocet).toEqual(pred.rozpocet)
  })

  it('spotreba variantu → voľba variantu (aktívna revízia nepoužitá – na mieste); rovnaké hodnoty nič nezmenia', async () => {
    const v = ok(await ulozVolbuDoSpravy({ druh: 'spotreba', modul: KOD, verziaId: z.verziaId, dlazdica: 'matObklad', sucast: 'lepidlo', variant: 'stan', spotreba: '4.2', balenie: null }))
    expect(v).toMatchObject({ revizia: 2 })
    const def = (await nacitaj()).definicia!
    expect(lepidlo(def).volby.find((x) => x.id === 'stan')).toMatchObject({ spotreba: '4.2' })
    expect(pravidlo(def, 'matObklad', 'lepidlo')).toMatchObject({ spotreba: '4', balenie: '25' })
    expect(ok(await ulozVolbuDoSpravy({ druh: 'spotreba', modul: KOD, verziaId: z.verziaId, dlazdica: 'matObklad', sucast: 'lepidlo', variant: 'stan', spotreba: '4.2', balenie: null }))).toMatchObject({
      revizia: 2,
      sprava: 'Správa už má tieto hodnoty – nič sa nezmenilo.',
    })
  })

  it('spotreba: vlastný variant, riadok bez balenia a neznámy riadok = veta', async () => {
    expect(await ulozVolbuDoSpravy({ druh: 'spotreba', modul: KOD, verziaId: z.verziaId, dlazdica: 'matObklad', sucast: 'lepidlo', variant: 'x-mapei', spotreba: '5', balenie: null })).toMatchObject({
      ok: false,
      dovod: 'neplatne',
      sprava: 'Vlastný variant najprv uložte do Správy („Uložiť do Správy“ pri jeho cene) – jeho spotrebu potom upravte v Správe.',
    })
    expect(await ulozVolbuDoSpravy({ druh: 'spotreba', modul: KOD, verziaId: z.verziaId, dlazdica: 'matPriecky', sucast: 'pur', variant: null, spotreba: '2', balenie: null })).toMatchObject({
      ok: false,
      sprava: 'Tento riadok materiálu už v Správe nie je – upravte ho v Správe › Konfigurátory.',
    })
  })

  it('cena variantu → nová cena položky z mapy ceny riadku (definícia sa nemení)', async () => {
    const pred = await nacitaj()
    const flex = await idPolozky('Lepidlo S-line LFLEX20 flex')
    const v = ok(await ulozVolbuDoSpravy({ druh: 'cena', modul: KOD, verziaId: z.verziaId, kluc: 'matObklad.lepidlo.flex', predajMj: '15', nakupMj: null }))
    expect(v).toMatchObject({ katalogPolozkaId: flex, novaPolozka: false, definiciaId: null })
    expect((await cenyPolozky(flex))[0]).toMatchObject({ predaj: '15.0000', nakup: '13.6364', zdroj: 'zakazka' })
    expect((await nacitaj()).definicia).toEqual(pred.definicia)
  })

  it('cena variantu bez položky → nová položka cenníka doplnená do mapy riadku', async () => {
    const d = await nacitaj()
    const obklad = skupina(d.definicia!, 'matObklad')
    const lep = obklad.sucasti.find((s) => s.id === 'lepidlo')!
    const cena = lep.cena as Extract<typeof lep.cena, { druh: 'podlaParametra' }>
    const bezFlex = { ...lep, cena: { ...cena, volby: { stan: cena.volby.stan! } } }
    ok(await ulozDefiniciu(KOD, nahradDlazdicu(d.definicia!, { ...obklad, sucasti: obklad.sucasti.map((s) => (s.id === 'lepidlo' ? bezFlex : s)) }), d.verziaRiadku!))
    const v = ok(await ulozVolbuDoSpravy({ druh: 'cena', modul: KOD, verziaId: z.verziaId, kluc: 'matObklad.lepidlo.flex', predajMj: '16.5', nakupMj: '15' }))
    expect(v.novaPolozka).toBe(true)
    const [kp] = await db().select().from(katalogPolozka).where(eq(katalogPolozka.id, v.katalogPolozkaId!))
    expect(kp).toMatchObject({ nazov: 'Lepidlo na obklad – Flexibilné', mj: 'vrece', modulKod: KOD, sekcia: 'Materiál stavebný' })
    const po = skupina((await nacitaj()).definicia!, 'matObklad').sucasti.find((s) => s.id === 'lepidlo')!.cena
    expect(po).toMatchObject({ druh: 'podlaParametra', volby: { flex: v.katalogPolozkaId } })
    expect(lepidlo((await nacitaj()).definicia!).volby.find((x) => x.id === 'flex')?.katalog).toBeNull()
  })

  it('vlastný variant zo zákazky (cena alebo „Uložiť do Správy“ pri názve) → nový variant s balením a spotrebou; druhýkrát duplicita', async () => {
    const v = ok(await ulozVolbuDoSpravy({ druh: 'cena', modul: KOD, verziaId: z.verziaId, kluc: 'matObklad.lepidlo.x-mapei', predajMj: '12', nakupMj: null }))
    expect(v.novaPolozka).toBe(true)
    let def = (await nacitaj()).definicia!
    const mapei = lepidlo(def).volby.find((x) => x.nazov === 'Lepidlo Mapei')!
    expect(mapei).toMatchObject({ katalog: null, spotreba: '5', balenie: '20' })
    expect(skupina(def, 'matObklad').sucasti.find((s) => s.id === 'lepidlo')!.cena).toMatchObject({ volby: { [mapei.id]: v.katalogPolozkaId } })
    const [kp] = await db().select().from(katalogPolozka).where(eq(katalogPolozka.id, v.katalogPolozkaId!))
    expect(kp).toMatchObject({ nazov: 'Lepidlo Mapei', mj: 'vrece' })
    expect(await ulozVolbuDoSpravy({ druh: 'cena', modul: KOD, verziaId: z.verziaId, kluc: 'matObklad.lepidlo.x-mapei', predajMj: '12', nakupMj: null })).toMatchObject({
      ok: false,
      dovod: 'konflikt',
      sprava: 'Variant „Lepidlo Mapei“ už v Správe je – ponúkne sa v ďalších zákazkách.',
    })
    // „Uložiť do Správy“ pri názve vlastného variantu (druh voľba) – bez ceny: variant bez položky
    ok(await ulozVolbuDoSpravy({ druh: 'volba', modul: KOD, verziaId: z.verziaId, dlazdica: 'matObklad', parameter: 'lepidlo', volba: 'x-ceresit', nazov: 'Lepidlo Ceresit', rozmer: null, percento: null, vyska: null, predajMj: null, nakupMj: null }))
    def = (await nacitaj()).definicia!
    const ceresit = lepidlo(def).volby.find((x) => x.nazov === 'Lepidlo Ceresit')!
    expect(ceresit).toMatchObject({ katalog: null, spotreba: '4.5', balenie: '25' })
    expect(skupina(def, 'matObklad').sucasti.find((s) => s.id === 'lepidlo')!.cena).not.toHaveProperty(['volby', ceresit.id])
    // neznámy vlastný variant
    expect(await ulozVolbuDoSpravy({ druh: 'cena', modul: KOD, verziaId: z.verziaId, kluc: 'matObklad.lepidlo.x-nieje', predajMj: '1', nakupMj: null })).toMatchObject({ ok: false, dovod: 'neplatne' })
  })
})

describe('práva', () => {
  it.each(['rozpoctar', 'citatel'] as const)('%s nesmie uložiť spotrebu do Správy', async (rola) => {
    ako(rola)
    expect(await ulozVolbuDoSpravy({ druh: 'spotreba', modul: KOD, verziaId: crypto.randomUUID(), dlazdica: 'matObklad', sucast: 'pen', variant: null, spotreba: '1', balenie: null })).toMatchObject({ ok: false, dovod: 'pristup' })
    expect(await nacitajDefiniciuSpravy(KOD)).toMatchObject({ ok: false, dovod: 'pristup' })
  })
})
