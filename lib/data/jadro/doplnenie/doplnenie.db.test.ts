/**
 * Doplnenie k25 nad testovacou DB (docs/KOLO-K25.md R9, R10): nová inštalácia dostane doplnenie s naplnením, druhý beh
 * nič nezmení; nad čerstvým seedom so zákazkou na revízii 1 vznikne revízia 2 s obsahom z pripomienok, hodnotu zmenenú
 * správcom nechá, zákazka s obsahom ostane na revízii 1 so svojimi súčtami, prázdny konfigurátor vezme novú podobu,
 * čo správca zmaže alebo archivuje, sa nevráti.
 */
import { and, asc, eq, sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { zalozTestovacieho } from '@/lib/auth/testy/pomocky'
import { db, zatvorDb } from '@/lib/db/klient'
import { auditLog, katalogCena, katalogPolozka, konfiguratorDefinicia, nastavenieModulu } from '@/lib/db/schema'
import { vycistiDatabazu } from '@/lib/db/testy/pomocky'
import { vypocitajZakazku } from '@/lib/kalkulacia/zakazka'
import type { DefiniciaKonfiguratora, Dlazdica, KonfigModulu, PravidloSpotreby, Uuid, Vyskyt } from '@/lib/kalkulacia/konfigurator/typy'
import { katalogyDefinicie } from '@/lib/konfigurator/dynamicky/definicia'
import { podobaKonfiguratora } from '@/lib/konfigurator/dynamicky/podoba'
import { operacieKonfiguratora } from '@/lib/konfigurator/dynamicky/zosuladenie'
import { dotknuteEntity, type Operacia } from '@/lib/operacie'
import { citajSubor } from '@/lib/testy/data'
import { ulozDefiniciuDb } from '../../sprava/definicie'
import { aktivneDefinicieDb, cenyKatalogovDb, nacitajDefinicie, POPIS_PRIKLADU_CENY } from '../definicie'
import { naplnSpravu } from '../naplnenie-spravy'
import { nacitajVerziu, type NacitanaVerzia } from '../riadky'
import { SUBOR_VZORU, seedVzorovejZakazky } from '../seed'
import { ulozDavkuDb } from '../ukladanie'
import { poslednaVerzia, VZOR_ZAKAZKA_ID, zalozZakazkuZoVzoruDb } from '../zakazky'
import { doplnObsah, nicNebolo, popisDoplnenia } from './doplnenie'
import { OPERACIA_DOPLNENIA } from './k25'
import type { VysledokDoplnenia } from './typy'

vi.mock('next/headers', async () => (await import('../../testy/poziadavka')).nextHeaders)

const KODY = ['stavba-praca', 'stavba-material', 'zdravotechnika', 'baterie-sanita-obklad-dlazba-radiatory'] as const
const [K01, K02, K03, K09] = KODY
let ktoId: string

async function cistaDatabaza(): Promise<void> {
  await vycistiDatabazu()
  await db().execute(sql`insert into nastavenia (id) values (1) on conflict (id) do nothing`)
  ktoId = (await zalozTestovacieho('rozpoctar')).id
  await seedVzorovejZakazky(db(), citajSubor(SUBOR_VZORU))
}

const dopln = () => db().transaction((tx) => doplnObsah(tx))
const modul = (v: VysledokDoplnenia, kod: string) => v.moduly.find((m) => m.kod === kod)!

async function aktivne(): Promise<Record<string, { id: Uuid; revizia: number; def: DefiniciaKonfiguratora }>> {
  const ids = await aktivneDefinicieDb(db(), [...KODY])
  const defs = await nacitajDefinicie(db(), Object.values(ids))
  const out: Record<string, { id: Uuid; revizia: number; def: DefiniciaKonfiguratora }> = {}
  for (const [kod, id] of Object.entries(ids)) {
    const [r] = await db().select({ revizia: konfiguratorDefinicia.revizia }).from(konfiguratorDefinicia).where(eq(konfiguratorDefinicia.id, id))
    out[kod] = { id, revizia: r!.revizia, def: defs[id]! }
  }
  return out
}

const dlazdica = (d: DefiniciaKonfiguratora, id: string) => d.kroky.flatMap((k) => [...k.dlazdice, ...(k.detaily?.dlazdice ?? [])]).find((x) => x.id === id) as Dlazdica

async function snimka() {
  return {
    katalog: await db().select().from(katalogPolozka).orderBy(asc(katalogPolozka.id)),
    ceny: await db().select().from(katalogCena).orderBy(asc(katalogCena.id)),
    definicie: await db().select().from(konfiguratorDefinicia).orderBy(asc(konfiguratorDefinicia.id)),
    moduly: await db().select().from(nastavenieModulu).orderBy(asc(nastavenieModulu.modulKod)),
    audit: (await db().execute<{ n: number }>(sql`select count(*)::int n from audit_log where operacia = ${OPERACIA_DOPLNENIA}`)).rows[0]!.n,
  }
}

async function uloz(s: NacitanaVerzia, operacie: Operacia[]): Promise<void> {
  const v = await ulozDavkuDb(
    db(),
    { id: crypto.randomUUID(), verziaRozpoctuId: s.verzia.id, operacie, ocakavaneVerzie: Object.fromEntries(dotknuteEntity(operacie).map((k) => [k, s.verzieRiadkov[k] ?? null])), zdroj: 'rucne', spatZnova: null, navrhId: null },
    ktoId,
  )
  if (!v.ok) throw new Error(`Dávka sa neuložila: ${v.dovod}`)
}

const vyskyt = (x: Partial<Vyskyt> = {}): Vyskyt => ({ id: crypto.randomUUID(), parametre: {}, miestnosti: [], vlastne: null, kusy: null, rozmer: null, sucasti: {}, ...x })
const konfig = (definiciaId: Uuid, dlazdice: Record<string, Vyskyt[]>): KonfigModulu => ({
  definiciaId,
  dlazdice: Object.fromEntries(Object.entries(dlazdice).map(([id, v]) => [id, { zapnuta: true, vyskyty: v }])),
  vlastneVolby: {},
  vlastneDlazdice: [],
  prepisyCien: {},
  ceny: {},
})

/** Zákazka zo vzoru s voľbami konfigurátorov (v poradí – 02 až po 01). */
async function zakazka(nazov: string, volby: [string, (id: Uuid) => KonfigModulu][]): Promise<string> {
  const z = await db().transaction((tx) => zalozZakazkuZoVzoruDb(tx, { nazov }, ktoId))
  const a = await aktivne()
  const definicie = Object.fromEntries(Object.values(a).map((x) => [x.id, x.def]))
  for (const [kod, k] of volby) {
    const s = (await nacitajVerziu(db(), z.verziaId)) as NacitanaVerzia
    const id = a[kod]!.id
    const { ceny } = await cenyKatalogovDb(db(), katalogyDefinicie(a[kod]!.def))
    await uloz(s, operacieKonfiguratora(s.rozpocet, definicie, { modul: kod, konfig: k(id) }, () => crypto.randomUUID(), { ceny }))
  }
  return z.verziaId
}

afterAll(async () => {
  await zatvorDb()
})

describe('nová inštalácia (založenie novej firmy)', () => {
  it('naplnenie Správy dá aj doplnenie k25; druhé naplnenie nič nezmení a povie to', async () => {
    await cistaDatabaza()
    const prve = await naplnSpravu(db())
    expect(prve.doplnenie).not.toBeNull()
    const v = prve.doplnenie as VysledokDoplnenia
    expect(v.moduly.map((m) => [m.kod, m.pozor])).toEqual(KODY.map((k) => [k, []]))
    expect(popisDoplnenia(v)[0]).toMatch(/^doplnenie k25: 01 Stavba – práca revízia 1: \+2 dlaždice, \+3 voľby, 1 hodnota zmenená, 4 nové položky cenníka, ceny „príklad“: 4$/)
    const a = await aktivne()
    expect(dlazdica(a[K01]!.def, 'k25-poter')).toMatchObject({ nazov: 'Poter', parametre: [{ typ: 'cislo', id: 'hrubka', min: '3', max: '8', predvolene: '5' }] })
    // nivelák: platná je cena zadávateľa, nie „príklad“ z toho istého behu (rovnaký čas transakcie)
    const niv = (await db().select({ id: katalogPolozka.id }).from(katalogPolozka).where(eq(katalogPolozka.nazov, 'Samonivelizačná hmota')))[0]!.id
    expect((await cenyKatalogovDb(db(), [niv])).ceny[niv]).toMatchObject({ nakupMj: null, cennikovaCena: '11.5366', rabat: '0', priklad: false })
    // História zmien: cena zadávateľa aj s tým, čo zadal s DPH (ako cena zadaná s DPH v Správe)
    const [a1] = await db().select({ nova: auditLog.novaHodnota }).from(auditLog).where(and(eq(auditLog.entitaId, niv), eq(auditLog.pole, 'cena'), eq(auditLog.operacia, OPERACIA_DOPLNENIA)))
    expect(a1?.nova).toMatchObject({ cennikovaCena: '11.5366', sDph: { sadzba: '0.23', nakupMj: null, cennikovaCena: '14.19' } })
    const pred = await snimka()
    const druhe = await naplnSpravu(db())
    expect(nicNebolo(druhe.doplnenie as VysledokDoplnenia)).toBe(true)
    expect(popisDoplnenia(druhe.doplnenie as VysledokDoplnenia)).toEqual(['doplnenie k25: nič nebolo treba doplniť'])
    expect(await snimka()).toEqual(pred)
    // bez doplnenia (testy naplnenia 01 – 18)
    expect((await naplnSpravu(db(), { doplnenie: false })).doplnenie).toBeNull()
  })
})

describe('čerstvý seed so zákazkou na revízii 1', () => {
  let zakazkaS: string
  let prazdna: string
  let povodne: Awaited<ReturnType<typeof aktivne>>
  let pred: { rozpocet: string; sucty: string; vzor: string }
  let vysledok: VysledokDoplnenia

  beforeAll(async () => {
    await cistaDatabaza()
    await naplnSpravu(db(), { doplnenie: false })
    povodne = await aktivne()
    zakazkaS = await zakazka('K25 s obsahom', [
      [K01, (id) => konfig(id, { nivelizacia: [vyskyt({ parametre: { hr: 'h3' }, miestnosti: ['m1'] })], sdkStrop: [vyskyt({ miestnosti: ['m1'] })] })],
      [K02, (id) => konfig(id, { matNivelizacia: [vyskyt()], matSdkStrop: [vyskyt()] })],
      [K03, (id) => konfig(id, { radiator: [vyskyt({ rozmiestnenie: { miestnosti: { m1: '1' }, inde: '0' } })] })],
      [K09, (id) => konfig(id, { sprcha: [vyskyt({ rozmiestnenie: { miestnosti: { m5: '1' }, inde: '0' } })] })],
    ])
    prazdna = await zakazka('K25 prázdna 03', [[K03, (id) => konfig(id, {})]])
    const s = (await nacitajVerziu(db(), zakazkaS)) as NacitanaVerzia
    const vzor = (await nacitajVerziu(db(), (await poslednaVerzia(db(), VZOR_ZAKAZKA_ID))!.id)) as NacitanaVerzia
    pred = { rozpocet: JSON.stringify(s.rozpocet), sucty: JSON.stringify(vypocitajZakazku(s.rozpocet)), vzor: JSON.stringify(vypocitajZakazku(vzor.rozpocet)) }
    // správca medzitým zmenil spotrebu nivelačky (1,6 → 1,8) – 02 tým dostal revíziu 2 (revíziu 1 používa zákazka)
    const d02 = structuredClone(povodne[K02]!.def)
    ;(dlazdica(d02, 'matNivelizacia').sucasti.find((x) => x.id === 'hmota')!.mnozstvo as PravidloSpotreby).spotreba = '1.8'
    await db().transaction((tx) => ulozDefiniciuDb(tx, K02, d02, { ktoId, zdroj: 'rucne', operacia: 'definicia.uloz' }))
    vysledok = await dopln()
  })

  it('nová revízia všetkých štyroch konfigurátorov – aj 02, ktorého správcovu revíziu 2 zákazka nepoužíva (vznikla pred doplnením, návrat na k24 bez obnovy DB)', async () => {
    expect(vysledok.moduly.map((m) => [m.kod, m.reviziaPred, m.reviziaPo, m.novaRevizia, m.pozor])).toEqual([
      [K01, 1, 2, true, []],
      [K02, 2, 3, true, []],
      [K03, 1, 2, true, []],
      [K09, 1, 2, true, []],
    ])
    const a = await aktivne()
    expect(KODY.map((k) => a[k]!.revizia)).toEqual([2, 3, 2, 2])
    // správcova revízia 2 ostala bez obsahu k25 (návrat ju vráti ako aktívnu)
    const r2 = (await db().select({ dokument: konfiguratorDefinicia.dokument }).from(konfiguratorDefinicia).where(and(eq(konfiguratorDefinicia.modulKod, K02), eq(konfiguratorDefinicia.revizia, 2))))[0]!
    expect((r2.dokument as unknown as DefiniciaKonfiguratora).cennikAkoNakup).toBeUndefined()
    expect(popisDoplnenia(vysledok).filter((r) => r.startsWith('doplnenie k25:'))).toEqual([
      'doplnenie k25: 01 Stavba – práca revízia 1 → 2: +2 dlaždice, +3 voľby, 1 hodnota zmenená, 4 nové položky cenníka, ceny „príklad“: 4',
      'doplnenie k25: 02 Stavba – materiál revízia 2 → 3: +2 dlaždice, +1 parameter, +16 riadkov, +1 nastavenie, 11 hodnôt zmenených, 1 nechaná (zmenil správca), 17 nových položiek cenníka, ceny „príklad“: 15, ceny zo zadávateľovho cenníka: 4, doplnené MJ: 1',
      'doplnenie k25: 03 Zdravotechnika revízia 1 → 2: +1 krok, +4 dlaždice, +2 parametre, +5 volieb, +6 riadkov, +1 nastavenie, 6 hodnôt zmenených, 99 nových položiek cenníka, ceny „príklad“: 26',
      'doplnenie k25: 09 Batérie / sanita / obklad / dlažba / radiátory revízia 1 → 2: +1 parameter, +2 riadky, 2 hodnoty zmenené, 6 nových položiek cenníka, ceny „príklad“: 6',
    ])
  })

  it('obsah novej revízie: poter a omietka v 01, priečky, SDK strop, sieťka a nivelačka v 02, kúrenie v 03, žľab v 09', async () => {
    const a = await aktivne()
    const d01 = a[K01]!.def
    expect(d01.kroky.find((k) => k.id === 'murovanie')!.dlazdice.map((x) => x.id)).toEqual(['novePriecky', 'sdkStrop', 'k25-omietka', 'stierkovanie', 'k25-poter', 'nivelizacia', 'otvorDv', 'spalety', 'drazky', 'vzt'])
    const d02 = a[K02]!.def
    expect(d02.cennikAkoNakup).toBe(true)
    const pravidlo = (dl: string, s: string) => dlazdica(d02, dl).sucasti.find((x) => x.id === s)?.mnozstvo as PravidloSpotreby | undefined
    expect(pravidlo('matNivelizacia', 'hmota')?.spotreba).toBe('1.8')
    expect(pravidlo('matPriecky', 'ytong100')?.spotreba).toBe('8')
    expect(dlazdica(d02, 'matSdkStrop').sucasti.map((x) => x.id)).toEqual(['platneB', 'platneZ', 'ud30', 'k25-paska', 'k25-cd-hlavne', 'k25-cd-priecne', 'k25-zavesy', 'tmel', 'paska', 'spoj'])
    expect(dlazdica(d02, 'k25-mat-poter').mnozstvo).toEqual({ druh: 'zPrace', modul: K01, dlazdica: 'k25-poter', ak: null })
    expect(modul(vysledok, K02).nechane).toEqual(['spotreba nivelačnej hmoty 1,6 → 1,7 kg na m² a mm'])
    const d03 = a[K03]!.def
    expect(d03.vykonNaM3?.predvolene).toBe('40')
    expect(d03.kroky.map((k) => k.id)).toContain('k25-podlahove')
    expect(dlazdica(a[K09]!.def, 'sprcha').parametre.map((p) => p.id)).toEqual(['zastena', 'odtok', 'k25-dlzka-zlabu', 'bat'])
    // AuditLog: zdroj systém, operácia doplnenia (definície aj cenník)
    const audit = await db().select({ entita: auditLog.entita, zdroj: auditLog.zdroj }).from(auditLog).where(eq(auditLog.operacia, OPERACIA_DOPLNENIA))
    expect(new Set(audit.map((x) => x.zdroj))).toEqual(new Set(['system']))
    expect(new Set(audit.map((x) => x.entita))).toEqual(new Set(['konfigurator_definicia', 'nastavenie_modulu', 'katalog_polozka']))
  })

  it('cenník: ceny zadávateľa bez DPH a rabat 0, nivelák nová cena popri príklade, tvarovky bez ceny', async () => {
    const polozka = async (nazov: string) => (await db().select().from(katalogPolozka).where(eq(katalogPolozka.nazov, nazov)))[0]!
    const ceny = async (nazov: string) => db().select().from(katalogCena).where(eq(katalogCena.katalogPolozkaId, (await polozka(nazov)).id)).orderBy(asc(katalogCena.vytvorene))
    expect((await ceny('Baumit Estrich – poter')).map((c) => [c.nakupMj, c.cennikovaCena, c.rabat])).toEqual([[null, '3.3333', '0.0000000000']])
    const niv = await ceny('Samonivelizačná hmota')
    expect(niv.map((c) => [c.cennikovaCena, c.zdrojPopis === POPIS_PRIKLADU_CENY])).toEqual([
      [null, true],
      ['11.5366', false],
    ])
    const tvarovky = await db().select({ id: katalogPolozka.id }).from(katalogPolozka).where(and(eq(katalogPolozka.modulKod, K03), eq(katalogPolozka.sekcia, 'Kanalizácia – tvarovky')))
    expect(tvarovky).toHaveLength(73)
    const sCenou = await db().select({ id: katalogCena.id }).from(katalogCena).where(sql`${katalogCena.katalogPolozkaId} in (select id from katalog_polozka where sekcia = 'Kanalizácia – tvarovky')`)
    expect(sCenou).toEqual([])
    expect((await polozka('Omietka jadrova jednovrstvová')).mj).toBe('vrece')
  })

  it('zákazka s obsahom ostane na revízii 1 so svojimi riadkami a súčtami; VZOR bez zmeny', async () => {
    const s = (await nacitajVerziu(db(), zakazkaS)) as NacitanaVerzia
    for (const kod of KODY) expect(s.rozpocet.moduly.find((m) => m.kod === kod)?.konfig?.definiciaId).toBe(povodne[kod]!.id)
    expect(JSON.stringify(s.rozpocet)).toBe(pred.rozpocet)
    expect(JSON.stringify(vypocitajZakazku(s.rozpocet))).toBe(pred.sucty)
    const vzor = (await nacitajVerziu(db(), (await poslednaVerzia(db(), VZOR_ZAKAZKA_ID))!.id)) as NacitanaVerzia
    expect(JSON.stringify(vypocitajZakazku(vzor.rozpocet))).toBe(pred.vzor)
  })

  it('prázdny konfigurátor (bez obsahu z dlaždíc) vezme revíziu 2', async () => {
    const s = (await nacitajVerziu(db(), prazdna)) as NacitanaVerzia
    const k03 = s.rozpocet.moduly.find((m) => m.kod === K03)!.konfig!
    expect(k03.definiciaId).toBe(povodne[K03]!.id)
    const a = await aktivne()
    const defs = { [povodne[K03]!.id]: povodne[K03]!.def, [a[K03]!.id]: a[K03]!.def }
    expect(podobaKonfiguratora(k03, a[K03]!.id, a[K03]!.id, true, defs)).toBe(a[K03]!.id)
    // zákazka s obsahom si nechá revíziu 1
    const z = (await nacitajVerziu(db(), zakazkaS)) as NacitanaVerzia
    expect(podobaKonfiguratora(z.rozpocet.moduly.find((m) => m.kod === K03)!.konfig!, a[K03]!.id, a[K03]!.id, true, defs)).toBe(povodne[K03]!.id)
  })

  it('druhý beh nič nezmení; čo správca zmaže alebo archivuje, sa nevráti', async () => {
    const pred2 = await snimka()
    const druhe = await dopln()
    expect(popisDoplnenia(druhe)).toEqual(['doplnenie k25: nič nebolo treba doplniť'])
    expect(await snimka()).toEqual(pred2)
    // správca zmaže lepidlo na sieťku v 02 a archivuje tvarovku
    const a = await aktivne()
    const d02 = structuredClone(a[K02]!.def)
    const st = dlazdica(d02, 'matStierkovanie')
    st.sucasti = st.sucasti.filter((x) => x.id !== 'k25-lepidlo-sietka')
    await db().transaction((tx) => ulozDefiniciuDb(tx, K02, d02, { ktoId, zdroj: 'rucne', operacia: 'definicia.uloz' }))
    await db().update(katalogPolozka).set({ aktivna: false }).where(eq(katalogPolozka.nazov, 'HT 50 koleno 87°'))
    const tretie = await dopln()
    expect(nicNebolo(tretie)).toBe(true)
    expect(modul(tretie, K02).zmazane).toEqual(['Lepidlo na sieťku (Materiál na stierkovanie)'])
    expect(dlazdica((await aktivne())[K02]!.def, 'matStierkovanie').sucasti.some((x) => x.id === 'k25-lepidlo-sietka')).toBe(false)
    expect(await db().select({ id: katalogPolozka.id }).from(katalogPolozka).where(eq(katalogPolozka.nazov, 'HT 50 koleno 87°'))).toHaveLength(1)
  })
})
