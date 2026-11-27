/**
 * Skript s podlahami 05 nad testovacou databázou (kolo k16 B3, docs/KONFIGURATOR-PODLAHA.md §8.1): zákazka so 7
 * miestnosťami vzoru, v Stavbe – práca plávajúca podlaha (predvolené miestnosti) a v 05 podlaha „ako pokládka“ + tri
 * doplnky (1 688,32 € – štart C zlatej sady nad DB) → „Uložiť zákazku ako skript“ (server action) → skript pustený
 * v inej zákazke s inými miestnosťami (spustiSkriptAkcia nad uloženým stavom): pokládka 01 podľa jej značiek a podlaha
 * do tých istých miestností (podľa jej 01); jedna dávka prejde strážcom generovaných riadkov pri uložení.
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
import { najdiDlazdicu, pridajZoStartu, startZOdporucania, zdrojeGenerovania } from '@/lib/kalkulacia/konfigurator'
import type { KonfigModulu } from '@/lib/kalkulacia/konfigurator/typy'
import { prazdnyKonfig, pridajPodlaPrepojenia, zapniDlazdicu, type KontextAkcie } from '@/lib/konfigurator/dynamicky/akcie'
import { katalogyDefinicie } from '@/lib/konfigurator/dynamicky/definicia'
import { operacieKonfiguratora } from '@/lib/konfigurator/dynamicky/zosuladenie'
import { aplikujDavku, dotknuteEntity, type Operacia } from '@/lib/operacie'
import { miestnosti05 } from '@/lib/testy/podlaha'
import { ok, pripravSpravu, type Rola } from '../data/sprava/testy'

vi.mock('next/headers', async () => (await import('@/lib/data/testy/poziadavka')).nextHeaders)

let ako: (rola: Rola) => void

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

/** Voľby modulu `kod` (zapne ho, ak je vypnutý) – jedna dávka so zosúladenými riadkami a snímkou cien z DB. */
async function nastav(a: AktivnyRozpocet, kod: string, konfig: KonfigModulu): Promise<void> {
  const definicia = a.definicie[konfig.definiciaId]!
  const { ceny } = await cenyKatalogovDb(db(), katalogyDefinicie(definicia))
  const zapnut: Operacia[] = a.rozpocet.moduly.find((m) => m.kod === kod)?.zapnuty ? [] : [{ typ: 'modul.uprav', modul: kod, zmeny: { zapnuty: true } }]
  const zapnuty = aplikujDavku(a.rozpocet, zapnut)
  if (!zapnuty.ok) throw new Error(zapnuty.chyba.sprava)
  await uloz(a, [...zapnut, ...operacieKonfiguratora(zapnuty.rozpocet, a.definicie, { modul: kod, konfig }, () => crypto.randomUUID(), { ceny })])
}

/** Iný byt: izba, kuchyňa, kúpeľňa, chodba bez značky, pracovňa – iné rozmery a iný počet miestností. */
const INY_BYT: Omit<Miestnost, 'poradie'>[] = [
  { kod: 'm1', nazov: 'Izba', dlzka: '4', sirka: '4', vyska: null, dvere: 1, okna: 2, znacky: ['izba'] },
  { kod: 'm2', nazov: 'Kuchyňa', dlzka: '3', sirka: '3', vyska: null, dvere: 1, okna: 1, znacky: ['kuchyna', 'izba'] },
  { kod: 'm3', nazov: 'Kúpeľňa', dlzka: '2', sirka: '2', vyska: null, dvere: 1, okna: 0, znacky: ['mokra', 'kupelna', 'izba'] },
  { kod: 'm4', nazov: 'Chodba', dlzka: '3', sirka: '1', vyska: null, dvere: 3, okna: 0, znacky: [] },
  { kod: 'm5', nazov: 'Pracovňa', dlzka: '3', sirka: '3', vyska: null, dvere: 1, okna: 1, znacky: ['izba'] },
]

describe('skript s podlahami 05 v zákazke s inými miestnosťami', () => {
  it('podlaha ako pokládka + doplnky → Uložiť zákazku ako skript → v inom byte podľa jeho Stavby – práca; strážca prijme', async () => {
    ako('rozpoctar')
    ok(await zalozZakazku({ nazov: 'K16 podlaha – zdroj' }))
    await uloz(await aktivny(), pridanieMiestnosti(miestnosti05()))
    let a = await aktivny()
    const noveId = () => crypto.randomUUID()
    // 01: plávajúca podlaha ako klik (predvolené miestnosti – Obývačka, Spálňa, Detská izba, Chodba)
    const id01 = a.aktivneDefinicie['stavba-praca'] as string
    const k01: KontextAkcie = { definicia: a.definicie[id01]!, miestnosti: a.rozpocet.miestnosti, vypocet: a.rozpocet.vypocetMiestnosti, noveId }
    await nastav(a, 'stavba-praca', zapniDlazdicu(k01, prazdnyKonfig(id01), 'plavajuca').konfig)
    a = await aktivny()
    // 05: pás návrhu „ako pokládka“ a „Pridať všetky tri“ (odporúčanie kroku 2)
    const id05 = a.aktivneDefinicie.podlaha as string
    const def05 = a.definicie[id05]!
    const ine = zdrojeGenerovania(a.rozpocet, a.definicie, def05, ['stavba-praca'])
    const k05: KontextAkcie = { definicia: def05, miestnosti: a.rozpocet.miestnosti, vypocet: a.rozpocet.vypocetMiestnosti, noveId, ine }
    const pas = pridajPodlaPrepojenia(k05, prazdnyKonfig(id05), 'podlaha')
    expect(pas.pridane.map((x) => [x.volba, x.kody])).toEqual([['laminat', ['m1', 'm3', 'm4', 'm7']]])
    const odp = def05.kroky.flatMap((x) => x.odporucania).find((o) => o.dlazdica === 'podlozka')!
    const doplnky = pridajZoStartu(def05, startZOdporucania(odp), pas.konfig, k05.miestnosti, k05.vypocet, noveId, undefined, ine)
    await nastav(a, 'podlaha', doplnky.konfig)
    a = await aktivny()
    // štart C zlatej sady (ako pokládka v Stavbe – práca) nad cenami DB: 55,90 m² · 4 bal · 23 ks · 3 ks
    expect(vypocitajZakazku(a.rozpocet).moduly.podlaha?.predaj.zaokruhlene).toBe('1688.32')

    // Uložiť zákazku ako skript: podlaha „podľa prepojenia“ bez kódov miestností, doplnky s podmienkou, nič nezahrnuté
    const n = ok(await navrhSkriptuZoZakazky())
    expect(n.navrh.nezahrnute.filter((x) => x.modul === 'podlaha')).toEqual([])
    const start = n.navrh.kroky.find((x) => x.druh === 'rychlyStart' && x.modul === 'podlaha')
    const vyskyty = start?.druh === 'rychlyStart' && start.start.druh === 'vyskyty' ? start.start.vyskyty : []
    expect(vyskyty.map((x) => [x.dlazdica, x.podlaPrepojenia ?? false, x.ak ?? null])).toEqual([
      ['podlaha', true, null],
      ['podlozka', false, { dlazdica: 'podlaha' }],
      ['prechod', false, { dlazdica: 'podlaha' }],
      ['sokel', false, { dlazdica: 'podlaha' }],
    ])
    expect(JSON.stringify(start)).not.toMatch(/"m\d"/)
    const s = ok(await ulozSkript({ nazov: 'K16 podlaha – ako pokládka', kroky: n.navrh.kroky }, 'zakazka'))

    // iný byt: skript nad uloženým stavom = jedna dávka (01 aj 05), strážca ju prijme
    ok(await zalozZakazku({ nazov: 'K16 podlaha – iný byt' }))
    await uloz(await aktivny(), pridanieMiestnosti(INY_BYT))
    const pred = await aktivny()
    const v = ok(await spustiSkriptAkcia(s.skript.id, { obrazovka: 'skladanie', text: 'K16 podlaha – ako pokládka' }))
    await uloz(pred, v.operacie)
    const po = (await aktivny()).rozpocet
    // pokládka 01 podľa značiek tohto bytu (bez mokrých a kuchyne) a podlaha do tých istých miestností
    const plavajuca = po.moduly.find((m) => m.kod === 'stavba-praca')!.konfig!.dlazdice.plavajuca!.vyskyty
    expect(plavajuca.map((x) => x.miestnosti)).toEqual([['m1', 'm4', 'm5']])
    const podlaha = po.moduly.find((m) => m.kod === 'podlaha')!
    expect(podlaha.konfig!.dlazdice.podlaha!.vyskyty.map((x) => [x.parametre.vyrobok, x.miestnosti])).toEqual([['laminat', ['m1', 'm4', 'm5']]])
    expect(Object.keys(podlaha.konfig!.dlazdice).sort()).toEqual(['podlaha', 'podlozka', 'prechod', 'sokel'])
    expect(najdiDlazdicu(def05, 'podlaha')?.prepojenie?.modul).toBe('stavba-praca')
    expect(Number(vypocitajZakazku(po).moduly.podlaha?.predaj.zaokruhlene)).toBeGreaterThan(0)
  })
})
