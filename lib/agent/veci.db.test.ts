/**
 * Skript s vecami 03 nad testovacou databázou (kolo k14 B3, docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §8): zákazka so 7
 * miestnosťami vzoru a vecami (Kompletná zdravotechnika + druhé umývadlo) → „Uložiť zákazku ako skript“ (server
 * action) → skript pustený v inej zákazke s inými miestnosťami (spustiSkriptAkcia nad uloženým stavom): kusy podľa
 * značiek a okien tej zákazky, jedna dávka prejde strážcom generovaných riadkov pri uložení.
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
import { pridajPrace } from '@/lib/konfigurator/dynamicky/prace'
import { operacieKonfiguratora } from '@/lib/konfigurator/dynamicky/zosuladenie'
import { aplikujDavku, dotknuteEntity, type Operacia } from '@/lib/operacie'
import { miestnostiVzoru } from '@/lib/testy/konfigurator'
import { ok, pripravSpravu, type Rola } from '../data/sprava/testy'

vi.mock('next/headers', async () => (await import('@/lib/data/testy/poziadavka')).nextHeaders)

let ako: (rola: Rola) => void
const KOD = 'zdravotechnika'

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

/** Iný byt: bez WC, kuchyňa a dve izby s oknom, šatník bez okna, kúpeľňa (značky ako šablóny). */
const INY_BYT: Omit<Miestnost, 'poradie'>[] = [
  { kod: 'm1', nazov: 'Kuchyňa', dlzka: '3', sirka: '3', vyska: null, dvere: 1, okna: 1, znacky: ['kuchyna', 'izba'] },
  { kod: 'm2', nazov: 'Izba', dlzka: '4', sirka: '4', vyska: null, dvere: 1, okna: 2, znacky: ['izba'] },
  { kod: 'm3', nazov: 'Šatník', dlzka: '2', sirka: '2', vyska: null, dvere: 1, okna: 0, znacky: ['izba'] },
  { kod: 'm4', nazov: 'Kúpeľňa', dlzka: '2', sirka: '2', vyska: null, dvere: 1, okna: 0, znacky: ['mokra', 'kupelna', 'izba'] },
  { kod: 'm5', nazov: 'Spálňa', dlzka: '4', sirka: '3', vyska: null, dvere: 1, okna: 1, znacky: ['izba'] },
]

describe('skript s vecami 03 v zákazke s inými miestnosťami', () => {
  it('Uložiť zákazku ako skript → spustiť v inom byte: kusy podľa značiek a okien, strážca dávku prijme', async () => {
    ako('rozpoctar')
    ok(await zalozZakazku({ nazov: 'K14 veci – zdroj' }))
    await uloz(await aktivny(), pridanieMiestnosti(miestnostiVzoru()))
    // 03: Kompletná zdravotechnika bytu + druhé umývadlo s podomietkovou batériou (ako klik – do WC)
    let a = await aktivny()
    const definiciaId = a.aktivneDefinicie[KOD] as string
    const definicia = a.definicie[definiciaId]!
    const { ceny } = await cenyKatalogovDb(db(), katalogyDefinicie(definicia))
    const k: KontextAkcie = { definicia, miestnosti: a.rozpocet.miestnosti, vypocet: a.rozpocet.vypocetMiestnosti, noveId: () => crypto.randomUUID() }
    const konfig = pridajPrace(k, rychlyStart(k, prazdnyKonfig(definiciaId), 'kompletna'), [{ dlazdica: 'umyvadlo', volby: { bat: 'podom' } }]).konfig
    const zapnut: Operacia[] = a.rozpocet.moduly.find((m) => m.kod === KOD)?.zapnuty ? [] : [{ typ: 'modul.uprav', modul: KOD, zmeny: { zapnuty: true } }]
    const zapnuty = aplikujDavku(a.rozpocet, zapnut)
    if (!zapnuty.ok) throw new Error(zapnuty.chyba.sprava)
    await uloz(a, [...zapnut, ...operacieKonfiguratora(zapnuty.rozpocet, a.definicie, { modul: KOD, konfig }, () => crypto.randomUUID(), { ceny })])
    a = await aktivny()
    const zdroj = a.rozpocet.moduly.find((m) => m.kod === KOD)!
    expect(zdroj.konfig!.dlazdice.umyvadlo!.vyskyty.map((v) => v.rozmiestnenie)).toEqual([
      { miestnosti: { m5: '1' }, inde: '0' },
      { miestnosti: { m6: '1' }, inde: '0' },
    ])

    // Uložiť zákazku ako skript: výskyty vecí bez kódov miestností, nič nezahrnuté
    const n = ok(await navrhSkriptuZoZakazky())
    expect(n.navrh.nezahrnute).toEqual([])
    const start = n.navrh.kroky.find((x) => x.druh === 'rychlyStart' && x.modul === KOD)
    expect(start?.druh === 'rychlyStart' && start.start.druh === 'vyskyty' && start.start.vyskyty.length).toBe(11)
    expect(JSON.stringify(start)).not.toMatch(/"m\d"/)
    const s = ok(await ulozSkript({ nazov: 'K14 veci – zdravotechnika bytu', kroky: n.navrh.kroky }, 'zakazka'))

    // iná zákazka s inými miestnosťami (bez WC, iné okná): skript nad uloženým stavom = jedna dávka
    ok(await zalozZakazku({ nazov: 'K14 veci – iný byt' }))
    await uloz(await aktivny(), pridanieMiestnosti(INY_BYT))
    const pred = await aktivny()
    const v = ok(await spustiSkriptAkcia(s.skript.id, { obrazovka: 'skladanie', text: 'K14 veci – zdravotechnika bytu' }))
    expect(v.vety.hlavna.replace(/\u00a0/g, ' ')).toBe('Zvolené 2 práce a 9 vecí v konfigurátore Zdravotechnika, +2 766,39 €.')
    await uloz(pred, v.operacie)
    const po = (await aktivny()).rozpocet
    const ciel = po.moduly.find((m) => m.kod === KOD)!
    const rozm = (id: string) => ciel.konfig!.dlazdice[id]?.vyskyty.map((x) => x.rozmiestnenie)
    expect(rozm('wc')).toEqual([{ miestnosti: { m4: '1' }, inde: '0' }]) // bez WC → kúpeľňa
    expect(rozm('radiator')).toEqual([{ miestnosti: { m1: '1', m2: '1', m5: '1' }, inde: '0' }]) // miestnosti s oknom
    expect(rozm('drez')).toEqual([{ miestnosti: { m1: '1' }, inde: '0' }])
    // druhé umývadlo: byt nemá ďalšiu kúpeľňu ani WC → „Inde“ (nič sa nestratí)
    expect(rozm('umyvadlo')).toEqual([
      { miestnosti: { m4: '1' }, inde: '0' },
      { miestnosti: {}, inde: '1' },
    ])
    // riadky z generátora: názov s miestnosťami tejto zákazky
    expect(ciel.polozky.find((p) => p.predmet.startsWith('Montáž vykurovacieho telesa –'))?.predmet).toBe('Montáž vykurovacieho telesa – Kuchyňa, Izba, Spálňa')
    // 880 + 141,57 + 103,84 + 111,10 + 154 + 55 + 69,74 + 55 + 3 × 352,88 + 55 + 82,50 = 2 766,39
    expect(vypocitajZakazku(po).moduly[KOD]?.predaj.zaokruhlene).toBe('2766.39')
  })
})
