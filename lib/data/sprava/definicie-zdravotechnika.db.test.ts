/**
 * Správa → Dlaždice a voľby konfigurátora 03 Zdravotechnika nad testovacou DB (docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §6):
 * načítanie so zoznamom ostatných konfigurátorov (odporúčanie „Iba keď v inom konfigurátore“), uloženie vecí
 * (kam ide prvý kus, počet na kus, iba pri voľbe, počet kusov dlaždíc so značkou, odporúčanie z iného konfigurátora)
 * s copy-on-write revízií, odmietnutia servera ľudskou vetou a „Uložiť do Správy“ zo zákazky: kľúč `k-<uuid položky>`
 * (nová cena položky), cena a vlastná voľba nad cenou podľa voľby (vlastný radiátor → nová voľba + položka cenníka
 * v mape súčasti), vlastná položka veci (nová súčasť – vypnutá, s čipom), práva.
 */
import { and, desc, eq } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, zatvorDb } from '@/lib/db/klient'
import { katalogCena, katalogPolozka } from '@/lib/db/schema'
import { klucPolozky } from '@/lib/kalkulacia/konfigurator'
import type { DefiniciaKonfiguratora, Dlazdica, KonfigModulu, ParameterCeny, Sucast, VolbaCeny } from '@/lib/kalkulacia/konfigurator/typy'
import { overDefiniciu } from '@/lib/konfigurator/dynamicky/definicia'
import { operacieKonfiguratora } from '@/lib/konfigurator/dynamicky/zosuladenie'
import { dotknuteEntity } from '@/lib/operacie'
import { nacitajDefiniciuSpravy, ulozDefiniciu, ulozVolbuDoSpravy } from '@/lib/sprava/akcie-definicie'
import { nastavKrat } from '@/lib/sprava/definicia/formular'
import { miestoDlazdice, nahradDlazdicu, novaSucast, novyParameter } from '@/lib/sprava/definicia/upravy'
import { cenyKatalogovDb } from '../jadro/definicie'
import { nacitajVerziu, type NacitanaVerzia } from '../jadro/riadky'
import { ulozDavkuDb } from '../jadro/ukladanie'
import { poslednaVerzia, zalozZakazkuZoVzoruDb } from '../jadro/zakazky'
import { katalogyDefinicie } from '@/lib/konfigurator/dynamicky/definicia'
import { bezDefinicie } from '@/lib/db/testy/bez-definicie'
import { bezRegistra, registraVPoradi } from '@/lib/testy/naplnenie'
import { ok, pripravSpravu, type PouzivateliaTestu, type Rola } from './testy'

vi.mock('next/headers', async () => (await import('@/lib/data/testy/poziadavka')).nextHeaders)

const KOD = 'zdravotechnika'
let pouzivatelia: PouzivateliaTestu
let ako: (rola: Rola) => void

const nacitaj = async (kod = KOD) => ok(await nacitajDefiniciuSpravy(kod)).data
const dl = (def: DefiniciaKonfiguratora, id: string): Dlazdica => miestoDlazdice(def, id)!.dlazdica
const sucast = (d: Dlazdica, id: string): Sucast => d.sucasti.find((s) => s.id === id)!
const typRadiatora = (def: DefiniciaKonfiguratora) => dl(def, 'radiator').parametre.find((p) => p.id === 'typ') as ParameterCeny
const idPolozky = async (nazov: string, kod = KOD) => (await db().select({ id: katalogPolozka.id }).from(katalogPolozka).where(and(eq(katalogPolozka.nazov, nazov), eq(katalogPolozka.modulKod, kod))))[0]!.id
const polozka = async (id: string) => (await db().select().from(katalogPolozka).where(eq(katalogPolozka.id, id)))[0]!
const cenyPolozky = (id: string) =>
  db().select({ nakup: katalogCena.nakupMj, predaj: katalogCena.predajMj, zdroj: katalogCena.zdroj }).from(katalogCena).where(eq(katalogCena.katalogPolozkaId, id)).orderBy(desc(katalogCena.vytvorene))

async function stavZakazky(zakazkaId: string): Promise<NacitanaVerzia> {
  const v = await poslednaVerzia(db(), zakazkaId)
  return (await nacitajVerziu(db(), v!.id)) as NacitanaVerzia
}

const VYSKYT_UMYVADLA = '0b1a7a52-62a1-4b77-9a1e-1f2b3c4d5e01'
/** Vlastný radiátor zákazky (bez položky cenníka) a vlastná položka umývadla. */
const KORADO: VolbaCeny = { id: 'x-korado', nazov: 'Korado 22 600 × 1000', kratko: null, nazovVRiadku: null, neutralna: false, znacky: [], katalog: null, rozmer: null }
const VOGEL: VolbaCeny = { ...KORADO, id: 'x-vogel', nazov: 'Vogel 33 600 × 800' }

/** Zákazka zo vzoru s voľbami 03 (pripne aktívnu revíziu): umývadlo v kúpeľni s vlastnou položkou, vlastné radiátory. */
async function zakazka03(nazov: string): Promise<{ zakazkaId: string; verziaId: string; definiciaId: string }> {
  const kto = pouzivatelia.admin.id
  const zakazkaId = (await db().transaction((tx) => zalozZakazkuZoVzoruDb(tx, { nazov }, kto))).zakazkaId
  const s = await stavZakazky(zakazkaId)
  const d = await nacitaj()
  const kupelna = s.rozpocet.miestnosti.find((m) => m.znacky.includes('kupelna'))?.kod ?? s.rozpocet.miestnosti[0]!.kod
  const konfig: KonfigModulu = {
    definiciaId: d.definiciaId!,
    dlazdice: {
      umyvadlo: { zapnuta: true, vyskyty: [{ id: VYSKYT_UMYVADLA, parametre: {}, miestnosti: [], vlastne: null, kusy: null, rozmer: null, sucasti: {}, rozmiestnenie: { miestnosti: { [kupelna]: '1' }, inde: '0' } }] },
    },
    vlastneVolby: { 'radiator.typ': [KORADO, VOGEL] },
    vlastneDlazdice: [{ id: 'x-zrkadlo', krok: 'kupelna', nazov: 'Zrkadlo s osvetlením', mj: 'ks', katalog: null, mnozstvo: 'kusyVeci', skupina: 'umyvadlo', vyskyt: VYSKYT_UMYVADLA }],
    prepisyCien: {},
    ceny: {},
  }
  const { ceny } = await cenyKatalogovDb(db(), katalogyDefinicie(d.definicia!))
  const ops = operacieKonfiguratora(s.rozpocet, { [d.definiciaId!]: d.definicia! }, { modul: KOD, konfig }, () => crypto.randomUUID(), { ceny })
  const v = await ulozDavkuDb(
    db(),
    { id: crypto.randomUUID(), verziaRozpoctuId: s.verzia.id, operacie: ops, ocakavaneVerzie: Object.fromEntries(dotknuteEntity(ops).map((k) => [k, s.verzieRiadkov[k] ?? null])), zdroj: 'rucne', spatZnova: null, navrhId: null },
    kto,
  )
  if (!v.ok) throw new Error(`Voľby 03 sa neuložili: ${v.dovod}`)
  return { zakazkaId, verziaId: s.verzia.id, definiciaId: d.definiciaId! }
}

beforeAll(async () => {
  ;({ pouzivatelia, ako } = await pripravSpravu())
})

beforeEach(() => ako('admin'))

afterAll(async () => {
  await zatvorDb()
})

describe('načítanie a uloženie definície 03', () => {
  it('editor 03 dostane všetky ostatné konfigurátory s dlaždicami (odporúčanie) a zdroje materiálu (01, 04)', async () => {
    const d = await nacitaj()
    expect(d).toMatchObject({ modulKod: KOD, revizia: 1, pouziva: 0, prirazka: '0.1' })
    expect(d.definicia?.kroky.map((k) => k.nazov)).toEqual(['Rozvody', 'Kúpeľňa a WC', 'Kuchyňa', 'Kúrenie', 'Na záver'])
    // konfigurátory 06 – 18 z registra naplnení (k17) sú za nimi v poradí modulov – tu sa rátajú iba 01 – 05
    expect(d.ine.filter((z) => bezRegistra([z.kod]).length > 0).map((z) => [z.kod, z.nazov])).toEqual([
      ['stavba-praca', 'Stavba – práca'],
      ['stavba-material', 'Stavba – materiál'],
      // od kola k15 aj 04 Elektroinštalácia, od k16 aj 05 Podlaha
      ['elektroinstalacia', 'Elektroinštalácia'],
      ['podlaha', 'Podlaha'],
    ])
    expect(d.ine.map((z) => z.kod).slice(4)).toEqual(registraVPoradi(KOD))
    expect(miestoDlazdice(d.ine[0]!.definicia, 'malba')?.dlazdica.nazov).toBeTruthy()
    // zdroj materiálu = konfigurátor, ktorý sám nepočíta z iného (od kola k15 aj 04)
    expect(bezRegistra(d.zdroje.map((z) => z.kod))).toEqual(['stavba-praca', 'elektroinstalacia', 'podlaha'])
    expect(d.polozky[await idPolozky('Montáž vane')]).toMatchObject({ priklad: true, nakupMj: '86.3636' })
    // editor 01 vidí 02 – 05, konfigurátor bez dlaždíc všetkých päť (od k16 aj 05 Podlaha)
    expect(bezRegistra((await nacitaj('stavba-praca')).ine.map((z) => z.kod))).toEqual(['stavba-material', 'zdravotechnika', 'elektroinstalacia', 'podlaha'])
    const obnov = await bezDefinicie(db(), ['okna'])
    try {
      expect(bezRegistra((await nacitaj('okna')).ine.map((z) => z.kod))).toEqual(['stavba-praca', 'stavba-material', 'zdravotechnika', 'elektroinstalacia', 'podlaha'])
    } finally {
      await obnov()
    }
  })

  it('WC: kam ide prvý kus, nový riadok s počtom na kus 2 iba pri voľbe – uloží sa (nepoužitá revízia na mieste)', async () => {
    const d = await nacitaj()
    const wc = dl(d.definicia!, 'wc')
    const pripojka = { ...novyParameter(wc, 'info', 'Prípojka'), id: 'pripojka' }
    if (pripojka.typ !== 'info') throw new Error('typ')
    const parameter = { ...pripojka, volby: [{ ...pripojka.volby[0]!, id: 'jedna', nazov: 'Jedna' }, { ...pripojka.volby[0]!, id: 'bidet', nazov: 'S bidetom' }], predvolena: 'jedna' }
    const riadok: Sucast = {
      ...novaSucast(wc, 'Rohový ventil – bidet'),
      cena: { druh: 'katalog', katalog: await idPolozky('Ventil rohový') },
      mnozstvo: nastavKrat({ druh: 'hlavne' }, '2'),
      podmienka: { parameter: 'pripojka', je: ['bidet'] },
    }
    const nova = nahradDlazdicu(d.definicia!, { ...wc, mnozstvo: { druh: 'kusyVMiestnostiach', predvolene: [{ znacka: 'kupelna' }, { znacka: 'wc' }] }, parametre: [parameter], sucasti: [...wc.sucasti, riadok] })
    const v = ok(await ulozDefiniciu(KOD, nova, d.verziaRiadku!))
    expect(v).toMatchObject({ revizia: 1, novaRevizia: false, zmeny: 1, varovania: [] })
    const po = dl((await nacitaj()).definicia!, 'wc')
    expect(po.mnozstvo).toEqual({ druh: 'kusyVMiestnostiach', predvolene: [{ znacka: 'kupelna' }, { znacka: 'wc' }] })
    expect(sucast(po, riadok.id)).toMatchObject({ mnozstvo: { druh: 'hlavne', krat: '2' }, podmienka: { parameter: 'pripojka', je: ['bidet'] } })
  })

  it('Rozvody: počet kusov dlaždíc so značkou; odporúčanie z 02 (iný konfigurátor) – uloží sa', async () => {
    const d = await nacitaj()
    const rozvody = dl(d.definicia!, 'rozvody')
    const novaRozvody = { ...rozvody, sucasti: rozvody.sucasti.map((s) => (s.id === 'pripojenia' ? { ...s, mnozstvo: { druh: 'kusyDlazdic' as const, znacka: 'pripojenie', tvary: ['bod', 'body', 'bodov'] as [string, string, string] } } : s)) }
    const d02 = d.ine.find((z) => z.kod === 'stavba-material')!.definicia
    const prva02 = d02.kroky[0]!.dlazdice[0]!.id
    const kroky = d.definicia!.kroky.map((k) => (k.id === 'zaver' ? { ...k, odporucania: [...k.odporucania, { podmienka: { krok: 'zaver' }, text: 'Hodí sa aj', dlazdica: 'doprava', zKonfiguratora: { modul: 'stavba-material', podmienka: { dlazdica: prva02 } }, tlacidlo: 'Pridať dopravu' }] } : k))
    ok(await ulozDefiniciu(KOD, nahradDlazdicu({ ...d.definicia!, kroky }, novaRozvody), d.verziaRiadku!))
    const po = (await nacitaj()).definicia!
    expect(sucast(dl(po, 'rozvody'), 'pripojenia').mnozstvo).toEqual({ druh: 'kusyDlazdic', znacka: 'pripojenie', tvary: ['bod', 'body', 'bodov'] })
    expect(po.kroky.find((k) => k.id === 'zaver')!.odporucania.at(-1)).toMatchObject({ zKonfiguratora: { modul: 'stavba-material' }, tlacidlo: 'Pridať dopravu' })
  })

  it('server odmietne zrozumiteľnou vetou: cena hlavného riadku vo veci, neznáma značka, iný konfigurátor bez dlaždíc, dvakrát to isté miesto', async () => {
    const d = await nacitaj()
    const def = d.definicia!
    const wc = dl(def, 'wc')
    const sCenou = nahradDlazdicu(def, { ...wc, cena: { druh: 'katalog', katalog: await idPolozky('Ventil rohový') } })
    expect(await ulozDefiniciu(KOD, sCenou, d.verziaRiadku!)).toMatchObject({ ok: false, dovod: 'neplatne', sprava: 'Kúpeľňa a WC › WC závesné › cena: Dlaždica bez hlavného riadku nemá cenu hlavného riadku – ceny majú súčasti.' })
    const rozvody = dl(def, 'rozvody')
    const zlaZnacka = nahradDlazdicu(def, { ...rozvody, sucasti: rozvody.sucasti.map((s) => (s.id === 'pripojenia' ? { ...s, mnozstvo: { druh: 'kusyDlazdic' as const, znacka: 'elektro', tvary: ['a', 'b', 'c'] as [string, string, string] } } : s)) })
    expect(await ulozDefiniciu(KOD, zlaZnacka, d.verziaRiadku!)).toMatchObject({ ok: false, sprava: 'Rozvody › Nové rozvody vody a kanalizácie › súčasť Pripojenia: Značku „elektro“ nemá žiadna dlaždica – nie je čo rátať.' })
    const kroky = def.kroky.map((k) => (k.id === 'kurenie' ? { ...k, odporucania: k.odporucania.map((o) => ({ ...o, zKonfiguratora: { modul: 'okna', podmienka: { krok: 'x' } } })) } : k))
    // konfigurátor bez dlaždíc (od k17 má definíciu každý modul – test si ju na Oknách zruší)
    const obnov = await bezDefinicie(db(), ['okna'])
    try {
      expect(await ulozDefiniciu(KOD, { ...def, kroky }, d.verziaRiadku!)).toMatchObject({ ok: false, sprava: 'Kúrenie › odporúčanie 1 › iba keď v inom konfigurátore: Konfigurátor „Okná“ nemá dlaždice – odporúčanie by sa neukázalo.' })
    } finally {
      await obnov()
    }
    const dvakrat = nahradDlazdicu(def, { ...wc, mnozstvo: { druh: 'kusyVMiestnostiach', predvolene: [{ okno: true }, { okno: true }] } })
    expect(await ulozDefiniciu(KOD, dvakrat, d.verziaRiadku!)).toMatchObject({ ok: false, sprava: 'Kúpeľňa a WC › WC závesné › množstvo: V „Kam ide prvý kus“ je „miestnosť s oknom“ dvakrát – jedno odoberte.' })
    // nič sa neuložilo
    expect((await nacitaj()).revizia).toBe(1)
  })
})

describe('copy-on-write a „Uložiť do Správy“ zo zákazky', () => {
  let z: { zakazkaId: string; verziaId: string; definiciaId: string }

  beforeAll(async () => {
    ako('admin')
    z = await zakazka03('K14 Správa – zdravotechnika do Správy')
  })

  it('zmena použitej revízie = nová revízia; zákazka ostáva na svojej (copy-on-write)', async () => {
    const d = await nacitaj()
    expect(d.pouziva).toBe(1)
    const wc = dl(d.definicia!, 'wc')
    const v = ok(await ulozDefiniciu(KOD, nahradDlazdicu(d.definicia!, { ...wc, mnozstvo: { druh: 'kusyVMiestnostiach', predvolene: [{ znacka: 'wc' }, { kazda: true }] } }), d.verziaRiadku!))
    expect(v).toMatchObject({ revizia: 2, novaRevizia: true })
    expect(v.definiciaId).not.toBe(z.definiciaId)
    expect((await stavZakazky(z.zakazkaId)).rozpocet.moduly.find((m) => m.kod === KOD)?.konfig?.definiciaId).toBe(z.definiciaId)
  })

  it('kľúč k-<uuid položky> = nová cena tej položky cenníka; položka mimo konfigurátora sa odmietne', async () => {
    const ventil = await idPolozky('Ventil rohový')
    const v = ok(await ulozVolbuDoSpravy({ druh: 'cena', modul: KOD, verziaId: z.verziaId, kluc: klucPolozky(ventil), predajMj: '6', nakupMj: null }))
    expect(v).toMatchObject({ definiciaId: null, katalogPolozkaId: ventil, novaPolozka: false, sprava: 'Uložené do Správy – ponúkne sa v ďalších zákazkách.' })
    expect((await cenyPolozky(ventil))[0]).toMatchObject({ predaj: '6.0000', nakup: '5.4545', zdroj: 'zakazka' })
    // rovnaká cena znova = bez nového záznamu
    expect(ok(await ulozVolbuDoSpravy({ druh: 'cena', modul: KOD, verziaId: z.verziaId, kluc: klucPolozky(ventil), predajMj: '6', nakupMj: null })).cenaId).toBeNull()
    const cudzia = await idPolozky('Prenájom a odvoz kontajnera na odpad', 'stavba-praca')
    expect(await ulozVolbuDoSpravy({ druh: 'cena', modul: KOD, verziaId: z.verziaId, kluc: klucPolozky(cudzia), predajMj: '1', nakupMj: null })).toMatchObject({
      ok: false,
      dovod: 'neplatne',
      sprava: 'Táto položka cenníka už v konfigurátore nie je – cenu upravte v Správe › Cenník.',
    })
  })

  it('cena vlastného radiátora → nová voľba typu (bez položky) a nová položka cenníka v mape súčasti Radiátor', async () => {
    const pred = (await nacitaj()).revizia!
    const v = ok(await ulozVolbuDoSpravy({ druh: 'cena', modul: KOD, verziaId: z.verziaId, kluc: 'radiator.typ.x-korado', predajMj: '210', nakupMj: null }))
    expect(v).toMatchObject({ novaPolozka: true, sprava: 'Uložené do Správy – ponúkne sa v ďalších zákazkách.' })
    expect(v.revizia).toBeGreaterThanOrEqual(pred)
    const def = (await nacitaj()).definicia!
    const korado = typRadiatora(def).volby.find((x) => x.nazov === 'Korado 22 600 × 1000')!
    expect(korado).toMatchObject({ katalog: null, rozmer: null })
    expect(sucast(dl(def, 'radiator'), 'teleso').cena).toMatchObject({ druh: 'podlaParametra', parameter: 'typ', volby: { [korado.id]: v.katalogPolozkaId } })
    expect(await polozka(v.katalogPolozkaId!)).toMatchObject({ nazov: 'Radiátor Korado 22 600 × 1000', mj: 'ks', modulKod: KOD, sekcia: 'Ústredné kúrenie - vykurovacie telesá' })
    expect((await cenyPolozky(v.katalogPolozkaId!))[0]).toMatchObject({ predaj: '210.0000', zdroj: 'zakazka' })
    expect(overDefiniciu(def).ok).toBe(true)
    // ten istý názov znova = konflikt; zákazka ostáva na svojej revízii
    expect(await ulozVolbuDoSpravy({ druh: 'volba', modul: KOD, verziaId: z.verziaId, dlazdica: 'radiator', parameter: 'typ', volba: 'x-korado', nazov: 'Korado 22 600 × 1000', rozmer: null, percento: null, vyska: null, predajMj: '210', nakupMj: null })).toMatchObject({
      ok: false,
      dovod: 'konflikt',
      sprava: 'Voľba „Korado 22 600 × 1000“ už v Správe je – ponúkne sa v ďalších zákazkách.',
    })
    expect((await stavZakazky(z.zakazkaId)).rozpocet.moduly.find((m) => m.kod === KOD)?.konfig?.definiciaId).toBe(z.definiciaId)
  })

  it('vlastná voľba radiátora pri jej názve (druh volba) a cena doskového typu 21 cez mapu súčasti', async () => {
    const v = ok(await ulozVolbuDoSpravy({ druh: 'volba', modul: KOD, verziaId: z.verziaId, dlazdica: 'radiator', parameter: 'typ', volba: 'x-vogel', nazov: 'Vogel 33 600 × 800', rozmer: null, percento: null, vyska: null, predajMj: '250', nakupMj: null }))
    expect(v).toMatchObject({ novaPolozka: true })
    const def = (await nacitaj()).definicia!
    const vogel = typRadiatora(def).volby.find((x) => x.nazov === 'Vogel 33 600 × 800')!
    expect(sucast(dl(def, 'radiator'), 'teleso').cena).toMatchObject({ volby: { [vogel.id]: v.katalogPolozkaId } })
    // doskový typ 21 má položku v mape súčasti – nová cena tej položky, definícia sa nemení
    const teleso = await idPolozky('Teleso vykurovacie doskové typ 21 600x1600')
    const d21 = ok(await ulozVolbuDoSpravy({ druh: 'cena', modul: KOD, verziaId: z.verziaId, kluc: 'radiator.typ.d21', predajMj: '180', nakupMj: null }))
    expect(d21).toMatchObject({ definiciaId: null, katalogPolozkaId: teleso, novaPolozka: false })
  })

  it('vlastná položka veci → nová súčasť veci (vypnutá, čip s jej názvom, cena do cenníka); znova = konflikt', async () => {
    const v = ok(
      await ulozVolbuDoSpravy({ druh: 'dlazdica', modul: KOD, verziaId: z.verziaId, vlastnaDlazdica: 'x-zrkadlo', krok: 'kupelna', nazov: 'Zrkadlo s osvetlením', mj: 'ks', zdroj: 'kusyVeci', katalog: null, predajMj: '40', nakupMj: null }),
    )
    expect(v).toMatchObject({ novaPolozka: true, sprava: 'Uložené do Správy – v ďalších zákazkách sa pri veci Umývadlo ponúkne v „Ešte sa hodí“.' })
    const def = (await nacitaj()).definicia!
    const s = dl(def, 'umyvadlo').sucasti.find((x) => x.nazov === 'Zrkadlo s osvetlením')!
    expect(s).toMatchObject({ zapnuta: false, cip: 'Zrkadlo s osvetlením', mj: null, mnozstvo: { druh: 'hlavne' }, cena: { druh: 'katalog', katalog: v.katalogPolozkaId } })
    // žiadna nová dlaždica kroku
    expect(def.kroky.find((k) => k.id === 'kupelna')!.dlazdice.map((x) => x.id)).toEqual(['wc', 'umyvadlo', 'sprcha', 'vana', 'pracka'])
    expect(await polozka(v.katalogPolozkaId!)).toMatchObject({ nazov: 'Zrkadlo s osvetlením', mj: 'ks', modulKod: KOD })
    expect(
      await ulozVolbuDoSpravy({ druh: 'dlazdica', modul: KOD, verziaId: z.verziaId, vlastnaDlazdica: 'x-zrkadlo', krok: 'kupelna', nazov: 'Zrkadlo s osvetlením', mj: 'ks', zdroj: 'kusyVeci', katalog: null, predajMj: null, nakupMj: null }),
    ).toMatchObject({ ok: false, dovod: 'konflikt', sprava: 'Riadok „Zrkadlo s osvetlením“ už pri veci Umývadlo v Správe je.' })
    // položka, ktorá v zákazke nie je
    expect(
      await ulozVolbuDoSpravy({ druh: 'dlazdica', modul: KOD, verziaId: z.verziaId, vlastnaDlazdica: 'x-nieje', krok: 'kupelna', nazov: 'Iné', mj: 'ks', zdroj: 'kusyVeci', katalog: null, predajMj: null, nakupMj: null }),
    ).toMatchObject({ ok: false, dovod: 'neplatne', sprava: 'Táto vlastná položka už v zákazke nie je – načítajte stránku znova.' })
  })

  it('Rozpočtár „Uložiť do Správy“ ani uloženie definície nesmie', async () => {
    ako('rozpoctar')
    const ventil = await idPolozky('Ventil rohový')
    expect(await ulozVolbuDoSpravy({ druh: 'cena', modul: KOD, verziaId: z.verziaId, kluc: klucPolozky(ventil), predajMj: '7', nakupMj: null })).toMatchObject({ ok: false, dovod: 'pristup' })
    expect(await nacitajDefiniciuSpravy(KOD)).toMatchObject({ ok: false, dovod: 'pristup' })
  })
})
