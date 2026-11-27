/**
 * Skript so zvyčajnými počtami mriežky 04 nad testovacou databázou (kolo k15 B3,
 * docs/KONFIGURATOR-ELEKTROINSTALACIA.md §8.1 bod 4): zákazka so 7 miestnosťami a Kompletnou elektroinštaláciou
 * (zvyčajné počty, zlúčené riadky, ceny „príklad“) → „Uložiť zákazku ako skript“ (server action) → skript pustený
 * v inej zákazke s inými miestnosťami (spustiSkriptAkcia nad uloženým stavom): kusy podľa jej značiek, jedna dávka
 * prejde strážcom generovaných riadkov pri uložení.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { navrhSkriptuZoZakazky, spustiSkriptAkcia, ulozSkript } from '@/lib/agent/akcie'
import { cenyKatalogovDb } from '@/lib/data/jadro/definicie'
import { nacitajAktivnyRozpocetAkJe, type AktivnyRozpocet } from '@/lib/data/rozpocet'
import { ulozDavku } from '@/lib/data/ukladanie'
import { zalozZakazku } from '@/lib/data/zakazky'
import { db, zatvorDb } from '@/lib/db/klient'
import type { Miestnost } from '@/lib/kalkulacia'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { prazdnyKonfig, rychlyStart, type KontextAkcie } from '@/lib/konfigurator/dynamicky/akcie'
import { katalogyDefinicie } from '@/lib/konfigurator/dynamicky/definicia'
import { operacieKonfiguratora } from '@/lib/konfigurator/dynamicky/zosuladenie'
import { aplikujDavku, dotknuteEntity, type Operacia } from '@/lib/operacie'
import { miestnostiSablony04 } from '@/lib/testy/elektroinstalacia'
import { ok, pripravSpravu, type Rola } from '../data/sprava/testy'

vi.mock('next/headers', async () => (await import('@/lib/data/testy/poziadavka')).nextHeaders)

let ako: (rola: Rola) => void
const KOD = 'elektroinstalacia'

beforeAll(async () => {
  ;({ ako } = await pripravSpravu())
})

afterAll(async () => {
  await zatvorDb()
})

async function aktivny(): Promise<AktivnyRozpocet> {
  const a = await nacitajAktivnyRozpocetAkJe()
  if (!a) throw new Error('Aktívna zákazka nie je.')
  return a
}

/** Uloží dávku nad aktívnou verziou (ako obchod po kliku) – strážca generovaných riadkov ju musí prijať. */
async function uloz(a: AktivnyRozpocet, operacie: Operacia[]): Promise<void> {
  const v = await ulozDavku({
    id: crypto.randomUUID(),
    verziaRozpoctuId: a.verzia.id,
    operacie,
    ocakavaneVerzie: Object.fromEntries(dotknuteEntity(operacie).map((k) => [k, a.verzieRiadkov[k] ?? null])),
    zdroj: 'rucne',
    spatZnova: null,
    navrhId: null,
  })
  if (!v.ok) throw new Error(`Dávku sa nepodarilo uložiť: ${JSON.stringify(v)}`)
}

const pridanieMiestnosti = (m: readonly Omit<Miestnost, 'poradie'>[]): Operacia[] =>
  m.map((x) => ({ typ: 'miestnost.pridaj', miestnost: { kod: x.kod, nazov: x.nazov, dlzka: x.dlzka, sirka: x.sirka, vyska: x.vyska, dvere: x.dvere, okna: x.okna, znacky: [...x.znacky] } }))

/** Iný byt: kuchyňa, dve izby, kúpeľňa, chodba (značky ako šablóny, s `chodba` po seede 04), bez obývačky a WC. */
const INY_BYT: Omit<Miestnost, 'poradie'>[] = [
  { kod: 'm1', nazov: 'Kuchyňa', dlzka: '3', sirka: '3', vyska: null, dvere: 1, okna: 1, znacky: ['kuchyna', 'izba'] },
  { kod: 'm2', nazov: 'Izba', dlzka: '4', sirka: '4', vyska: null, dvere: 1, okna: 2, znacky: ['izba'] },
  { kod: 'm3', nazov: 'Kúpeľňa', dlzka: '2', sirka: '2', vyska: null, dvere: 1, okna: 0, znacky: ['mokra', 'kupelna', 'izba'] },
  { kod: 'm4', nazov: 'Chodba', dlzka: '3', sirka: '1', vyska: null, dvere: 3, okna: 0, znacky: ['chodba'] },
  { kod: 'm5', nazov: 'Pracovňa', dlzka: '3', sirka: '3', vyska: null, dvere: 1, okna: 1, znacky: ['izba'] },
]

describe('skript so zvyčajnými počtami 04 v zákazke s inými miestnosťami', () => {
  it('Uložiť zákazku ako skript → spustiť v inom byte: zvyčajné počty podľa jeho značiek, strážca dávku prijme', async () => {
    ako('rozpoctar')
    ok(await zalozZakazku({ nazov: 'K15 mriežka – zdroj' }))
    await uloz(await aktivny(), pridanieMiestnosti(miestnostiSablony04()))
    let a = await aktivny()
    const definiciaId = a.aktivneDefinicie[KOD] as string
    const definicia = a.definicie[definiciaId]!
    const { ceny } = await cenyKatalogovDb(db(), katalogyDefinicie(definicia))
    const k: KontextAkcie = { definicia, miestnosti: a.rozpocet.miestnosti, vypocet: a.rozpocet.vypocetMiestnosti, noveId: () => crypto.randomUUID() }
    const konfig = rychlyStart(k, prazdnyKonfig(definiciaId), 'kompletna')
    const zapnut: Operacia[] = a.rozpocet.moduly.find((m) => m.kod === KOD)?.zapnuty ? [] : [{ typ: 'modul.uprav', modul: KOD, zmeny: { zapnuty: true } }]
    const zapnuty = aplikujDavku(a.rozpocet, zapnut)
    if (!zapnuty.ok) throw new Error(zapnuty.chyba.sprava)
    await uloz(a, [...zapnut, ...operacieKonfiguratora(zapnuty.rozpocet, a.definicie, { modul: KOD, konfig }, () => crypto.randomUUID(), { ceny })])
    a = await aktivny()
    expect(vypocitajZakazku(a.rozpocet).moduly[KOD]?.predaj.zaokruhlene).toBe('2969.40')

    // Uložiť zákazku ako skript: veci mriežky „podľa zvyčajných počtov“ bez kódov miestností, nič nezahrnuté
    const n = ok(await navrhSkriptuZoZakazky())
    expect(n.navrh.nezahrnute).toEqual([])
    const start = n.navrh.kroky.find((x) => x.druh === 'rychlyStart' && x.modul === KOD)
    const vyskyty = start?.druh === 'rychlyStart' && start.start.druh === 'vyskyty' ? start.start.vyskyty : []
    expect(vyskyty.filter((x) => x.mnozstvo?.druh === 'zvycajne').map((x) => x.dlazdica)).toEqual(['internet', 'svetla', 'vypinace', 'zasuvky'])
    expect(JSON.stringify(start)).not.toMatch(/"m\d"/)
    const s = ok(await ulozSkript({ nazov: 'K15 mriežka – elektroinštalácia bytu', kroky: n.navrh.kroky }, 'zakazka'))

    // iná zákazka s inými miestnosťami: skript nad uloženým stavom = jedna dávka, strážca ju prijme
    ok(await zalozZakazku({ nazov: 'K15 mriežka – iný byt' }))
    await uloz(await aktivny(), pridanieMiestnosti(INY_BYT))
    const pred = await aktivny()
    const v = ok(await spustiSkriptAkcia(s.skript.id, { obrazovka: 'skladanie', text: 'K15 mriežka – elektroinštalácia bytu' }))
    await uloz(pred, v.operacie)
    const po = (await aktivny()).rozpocet
    const ciel = po.moduly.find((m) => m.kod === KOD)!
    const rozm = (id: string) => ciel.konfig!.dlazdice[id]?.vyskyty.map((x) => x.rozmiestnenie)
    // kuchyňa 7, izby 4, kúpeľňa 2, chodba 2 (zvyčajné počty tohto bytu); internet v izbách bez kuchyne
    expect(rozm('zasuvky')).toEqual([{ miestnosti: { m1: '7', m2: '4', m3: '2', m4: '2', m5: '4' }, inde: '0' }])
    expect(rozm('vypinace')).toEqual([{ miestnosti: { m1: '2', m2: '2', m3: '1', m4: '2', m5: '2' }, inde: '0' }])
    expect(rozm('svetla')).toEqual([{ miestnosti: { m1: '3', m2: '2', m3: '3', m4: '3', m5: '2' }, inde: '0' }])
    expect(rozm('internet')).toEqual([{ miestnosti: { m2: '1', m5: '1' }, inde: '0' }])
    // zlúčené riadky (jeden riadok na položku cenníka a sekciu)
    expect(ciel.polozky.filter((p) => p.konfigKluc !== null).every((p) => p.konfigKluc!.startsWith('k-'))).toBe(true)
    expect(Number(vypocitajZakazku(po).moduly[KOD]?.predaj.zaokruhlene)).toBeGreaterThan(0)
  })
})
