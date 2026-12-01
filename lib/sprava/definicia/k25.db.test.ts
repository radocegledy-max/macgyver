/**
 * Kolo k25 (balík B2) nad testovacou DB: uloženie, ktoré mení iba nastavenie konfigurátora – cena z cenníka dodávateľa
 * ako nákup (`cennikAkoNakup`, R3) alebo potrebný výkon na m³ (`vykonNaM3`, R7) – sa zapíše (časť definície sa líši),
 * vytvorí novú revíziu, keď aktívnu používa zákazka, a História zmien ho ukáže ľudsky. Bez týchto častí by
 * `ulozDefiniciuDb` zmenu ticho zahodil (žiadna časť sa nelíšila).
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { riadokHistorie } from '@/components/sprava/historia/popisy'
import { nacitajVerziu, type NacitanaVerzia } from '@/lib/data/jadro/riadky'
import { ulozDavkuDb } from '@/lib/data/jadro/ukladanie'
import { poslednaVerzia, zalozZakazkuZoVzoruDb } from '@/lib/data/jadro/zakazky'
import { ok, pripravSpravu, type PouzivateliaTestu, type Rola } from '@/lib/data/sprava/testy'
import { db, zatvorDb } from '@/lib/db/klient'
import type { DefiniciaKonfiguratora, KonfigModulu } from '@/lib/kalkulacia/konfigurator/typy'
import { operacieKonfiguratora } from '@/lib/konfigurator/dynamicky/zosuladenie'
import { dotknuteEntity } from '@/lib/operacie'
import { historiaZmien } from '@/lib/sprava/akcie'
import { nacitajDefiniciuSpravy, ulozDefiniciu } from '@/lib/sprava/akcie-definicie'
import { nastavCenuZCennika, nastavVykonNaM3, VYKON_NA_M3_PREDVOLENY, zmenVykonNaM3 } from './k25'

vi.mock('next/headers', async () => (await import('@/lib/data/testy/poziadavka')).nextHeaders)

let ako: (rola: Rola) => void
let pouzivatelia: PouzivateliaTestu
const nacitaj = async (kod: string) => ok(await nacitajDefiniciuSpravy(kod)).data
const nb = (t: string | null) => (t ?? '').replace(/[  ]/g, ' ')

/** Zákazka zo vzoru s modulom `kod` pripnutým na revíziu `definiciaId` (prázdne voľby – ako prvý klik v zákazke). */
async function zakazkaNaRevizii(kod: string, definiciaId: string, definicia: DefiniciaKonfiguratora): Promise<void> {
  const kto = pouzivatelia.admin.id
  const zakazkaId = (await db().transaction((tx) => zalozZakazkuZoVzoruDb(tx, { nazov: `K25 B2 ${kod}` }, kto))).zakazkaId
  const v = await poslednaVerzia(db(), zakazkaId)
  const s = (await nacitajVerziu(db(), v!.id)) as NacitanaVerzia
  const konfig: KonfigModulu = { definiciaId, dlazdice: {}, vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny: {} }
  const ops = operacieKonfiguratora(s.rozpocet, { [definiciaId]: definicia }, { modul: kod, konfig }, () => crypto.randomUUID(), { ceny: {} })
  const davka = { id: crypto.randomUUID(), verziaRozpoctuId: s.verzia.id, operacie: ops, ocakavaneVerzie: Object.fromEntries(dotknuteEntity(ops).map((k) => [k, s.verzieRiadkov[k] ?? null])), zdroj: 'rucne' as const, spatZnova: null, navrhId: null }
  const r = await ulozDavkuDb(db(), davka, kto)
  if (!r.ok) throw new Error(`Voľby ${kod} sa neuložili: ${r.dovod}`)
}

/** Riadky Histórie zmien definície konfigurátora (najnovší prvý) pre časť `pole`. */
async function historia(pole: string) {
  const s = ok(await historiaZmien({ mimoZakaziek: true }))
  return s.polozky.filter((z) => z.entita === 'konfigurator_definicia' && z.pole === pole).map((z) => riadokHistorie(z))
}

beforeAll(async () => {
  ;({ pouzivatelia, ako } = await pripravSpravu())
})

beforeEach(() => ako('admin'))

afterAll(async () => {
  await zatvorDb()
})

describe('nastavenia konfigurátora k25 sa uložia samy osebe', () => {
  it('cena z cenníka dodávateľa (02): uloží sa sama, časť „volby“ a História „cenník − rabat je nákup“', async () => {
    const d = await nacitaj('stavba-material')
    expect(d.definicia).not.toHaveProperty('cennikAkoNakup')
    const u = ok(await ulozDefiniciu('stavba-material', nastavCenuZCennika(d.definicia!, 'nakup'), d.verziaRiadku!))
    expect(u.zmeny).toBe(1)
    const po = await nacitaj('stavba-material')
    expect(po.definicia!.cennikAkoNakup).toBe(true)
    const [r] = await historia('volby')
    expect(r).toBeDefined()
    expect(r!.pole).toContain('Ceny a riadky v zákazke')
    expect(nb(r!.nova)).toContain('cenník − rabat je nákup a pridám prirážku')
    expect(nb(r!.stara)).not.toContain('cenník − rabat')
    // späť na „predávam za cenníkovú“ = pole preč, opäť zmena
    expect(ok(await ulozDefiniciu('stavba-material', nastavCenuZCennika(po.definicia!, 'predaj'), po.verziaRiadku!)).zmeny).toBe(1)
    expect((await nacitaj('stavba-material')).definicia).not.toHaveProperty('cennikAkoNakup')
  })

  it('potrebný výkon na m³ (03): zákazka na revízii → nová revízia; zmena predvolenej hodnoty – História ľudsky', async () => {
    const d = await nacitaj('zdravotechnika')
    expect(d.definicia).not.toHaveProperty('vykonNaM3')
    // rozpracovaná zákazka používa aktívnu revíziu 03 – uloženie musí vytvoriť novú (copy-on-write)
    await zakazkaNaRevizii('zdravotechnika', d.definiciaId!, d.definicia!)
    const u = ok(await ulozDefiniciu('zdravotechnika', nastavVykonNaM3(d.definicia!, true), d.verziaRiadku!))
    expect(u).toMatchObject({ zmeny: 1, novaRevizia: true })
    const po = await nacitaj('zdravotechnika')
    expect(po.revizia).toBe((d.revizia ?? 0) + 1)
    expect(po.definiciaId).not.toBe(d.definiciaId)
    expect(po.definicia!.vykonNaM3).toEqual(VYKON_NA_M3_PREDVOLENY)
    let [r] = await historia('vykonNaM3')
    expect(r!.pole).toBe('Potrebný výkon na m³')
    expect(nb(r!.nova)).toBe('40 W na m³ · novostavba 25 · zateplený 35 · nezateplený 45')
    // iba predvolená hodnota a návrhy – opäť zmena, História povie čo
    const zmena = zmenVykonNaM3(po.definicia!, { predvolene: '35', navrhy: [{ hodnota: '25', popis: 'novostavba' }] })
    expect(ok(await ulozDefiniciu('zdravotechnika', zmena, po.verziaRiadku!)).zmeny).toBe(1)
    expect((await nacitaj('zdravotechnika')).definicia!.vykonNaM3).toEqual({ predvolene: '35', navrhy: [{ hodnota: '25', popis: 'novostavba' }] })
    ;[r] = await historia('vykonNaM3')
    expect(r!.pole).toMatch(/^Potrebný výkon na m³ – /)
    expect(r!.pole).toContain('predvolený výkon')
    expect(r!.pole).toContain('návrhy pri poli')
    expect(nb(r!.stara)).toBe('40 W na m³ · novostavba 25 · zateplený 35 · nezateplený 45')
    expect(nb(r!.nova)).toBe('35 W na m³ · novostavba 25')
  })

  it('uloženie bez zmeny nových polí nič nezapíše', async () => {
    const d = await nacitaj('stavba-praca')
    expect(ok(await ulozDefiniciu('stavba-praca', nastavCenuZCennika(d.definicia!, 'predaj'), d.verziaRiadku!)).zmeny).toBe(0)
    expect(ok(await ulozDefiniciu('stavba-praca', nastavVykonNaM3(d.definicia!, false), d.verziaRiadku!)).zmeny).toBe(0)
  })
})
