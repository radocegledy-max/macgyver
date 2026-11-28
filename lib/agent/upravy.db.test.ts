/**
 * Odobratie a zmena z príkazu agenta nad testovacou databázou (kolo k18, R1): zákazka s mriežkou 04 (Kompletná
 * elektroinštalácia) a s klimatizáciami 17 po miestnostiach → príkaz rozpoznaný ako v paneli (`rozpoznajPrikaz` nad
 * dlaždicami a parametrami otvoreného konfigurátora) → zmena volieb (`odoberZPrikazu`, `zmenZPrikazu`) → jedna dávka
 * zosúladenia, ktorú strážca generovaných riadkov pri uložení prijme; uložený stav a sumy z enginu.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { cielePrechodov } from '@/lib/agent/obrazovky'
import { rozpoznajPrikaz, type KontextPrikazu } from '@/lib/agent/prikaz'
import { odoberZPrikazu, zmenyPrikazu, zmenZPrikazu } from '@/lib/agent/upravy'
import { cenyKatalogovDb } from '@/lib/data/jadro/definicie'
import { nacitajAktivnyRozpocetAkJe, type AktivnyRozpocet } from '@/lib/data/rozpocet'
import { ulozDavku } from '@/lib/data/ukladanie'
import { zalozZakazku } from '@/lib/data/zakazky'
import { db, zatvorDb } from '@/lib/db/klient'
import type { Miestnost } from '@/lib/kalkulacia'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import type { KonfigModulu } from '@/lib/kalkulacia/konfigurator/typy'
import { konfigModulu, prazdnyKonfig, pridajKusy, rychlyStart, type KontextAkcie } from '@/lib/konfigurator/dynamicky/akcie'
import { katalogyDefinicie } from '@/lib/konfigurator/dynamicky/definicia'
import { dlazdicePrikazu } from '@/lib/konfigurator/dynamicky/prace'
import { operacieKonfiguratora } from '@/lib/konfigurator/dynamicky/zosuladenie'
import { aplikujDavku, dotknuteEntity, type Operacia } from '@/lib/operacie'
import { miestnostiSablony04 } from '@/lib/testy/elektroinstalacia'
import { miestnosti17 } from '@/lib/testy/klimatizacie'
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

/** Zákazka s miestnosťami a zapnutým konfigurátorom s voľbami z `volby` (uložená ako klik). */
async function zakazka(nazov: string, miestnosti: Miestnost[], kod: string, volby: (k: KontextAkcie, prazdny: KonfigModulu) => KonfigModulu): Promise<void> {
  ok(await zalozZakazku({ nazov }))
  await uloz(await aktivny(), pridanieMiestnosti(miestnosti))
  const a = await aktivny()
  const definiciaId = a.aktivneDefinicie[kod] as string
  const definicia = a.definicie[definiciaId]!
  const { ceny } = await cenyKatalogovDb(db(), katalogyDefinicie(definicia))
  const k: KontextAkcie = { definicia, miestnosti: a.rozpocet.miestnosti, vypocet: a.rozpocet.vypocetMiestnosti, noveId: () => crypto.randomUUID() }
  const zapnut: Operacia[] = a.rozpocet.moduly.find((m) => m.kod === kod)?.zapnuty ? [] : [{ typ: 'modul.uprav', modul: kod, zmeny: { zapnuty: true } }]
  const zapnuty = aplikujDavku(a.rozpocet, zapnut)
  if (!zapnuty.ok) throw new Error(zapnuty.chyba.sprava)
  await uloz(a, [...zapnut, ...operacieKonfiguratora(zapnuty.rozpocet, a.definicie, { modul: kod, konfig: volby(k, prazdnyKonfig(definiciaId)) }, () => crypto.randomUUID(), { ceny })])
}

/** Príkaz v Skladaní otvoreného konfigurátora ako v paneli: rozpoznanie → voľby → dávka → uloženie. */
async function prikaz(kod: string, text: string): Promise<{ vety: string[]; konfig: KonfigModulu; predaj: string }> {
  const a = await aktivny()
  const definiciaId = a.aktivneDefinicie[kod] as string
  const definicia = a.definicie[definiciaId]!
  const modul = a.rozpocet.moduly.find((m) => m.kod === kod)!
  const konfig = konfigModulu(modul, definiciaId)
  const miestnosti = [...a.rozpocet.miestnosti].sort((x, y) => x.poradie - y.poradie)
  const kp: KontextPrikazu = {
    obrazovka: 'skladanie',
    vZakazke: true,
    skripty: [],
    konfiguratory: a.rozpocet.moduly.map((m) => ({ kod: m.kod, nazov: m.nazov, zapnuty: m.zapnuty })),
    miestnosti: [],
    ciele: cielePrechodov('rozpoctar', { prvyKonfigurator: kod }),
    dlazdice: dlazdicePrikazu(definicia, konfig, null, miestnosti),
    miestnostiZakazky: miestnosti.map((m) => ({ kod: m.kod, nazov: m.nazov })),
    otvoreny: kod,
    zmeny: zmenyPrikazu(definicia, konfig),
  }
  const r = rozpoznajPrikaz(text, kp)
  const k: KontextAkcie = { definicia, miestnosti: a.rozpocet.miestnosti, vypocet: a.rozpocet.vypocetMiestnosti, noveId: () => crypto.randomUUID() }
  const v = r.druh === 'odobrat' ? odoberZPrikazu(k, konfig, r) : r.druh === 'zmenit' ? zmenZPrikazu(k, konfig, r) : null
  if (!v) throw new Error(`„${text}“: ${JSON.stringify(r)}`)
  if (v.konfig !== konfig) {
    const { ceny } = await cenyKatalogovDb(db(), katalogyDefinicie(definicia))
    await uloz(a, operacieKonfiguratora(a.rozpocet, a.definicie, { modul: kod, konfig: v.konfig }, () => crypto.randomUUID(), { ceny }))
  }
  const po = await aktivny()
  return { vety: v.vety, konfig: po.rozpocet.moduly.find((m) => m.kod === kod)!.konfig!, predaj: vypocitajZakazku(po.rozpocet).moduly[kod]?.predaj.zaokruhlene ?? '0.00' }
}

const bezMedzier = (x: readonly string[]) => x.map((s) => s.replace(/[  ]/g, ' '))

describe('odobratie a zmena z príkazu – uložené cez strážcu', () => {
  it('04 mriežka: „odober 2 zásuvky z kuchyne“ (o 2 menej, predaj klesne), „zmeň zásuvky v kuchyni na sadrokartón“ (nový stĺpec)', async () => {
    ako('rozpoctar')
    const M = miestnostiSablony04()
    await zakazka('K18 agent – 04', M, 'elektroinstalacia', (k, c) => rychlyStart(k, c, 'kompletna'))
    const kuchyna = M.find((m) => m.nazov === 'Kuchyňa')!.kod
    const pred = (await aktivny()).rozpocet.moduly.find((m) => m.kod === 'elektroinstalacia')!.konfig!
    const v0 = pred.dlazdice.zasuvky!.vyskyty[0]!
    const n = Number(v0.rozmiestnenie!.miestnosti[kuchyna])
    const predaj = vypocitajZakazku((await aktivny()).rozpocet).moduly.elektroinstalacia!.predaj.zaokruhlene

    const a = await prikaz('elektroinstalacia', 'odober 2 zásuvky z kuchyne')
    expect(bezMedzier(a.vety)).toEqual([`Odobraté: 2 zásuvky – Kuchyňa (${n - 2 >= 2 && n - 2 <= 4 ? 'zostávajú' : 'zostáva'} ${n - 2}).`])
    expect(a.konfig.dlazdice.zasuvky!.vyskyty[0]!.rozmiestnenie!.miestnosti[kuchyna]).toBe(String(n - 2))
    expect(Number(a.predaj)).toBeLessThan(Number(predaj))

    const b = await prikaz('elektroinstalacia', 'zmeň zásuvky v kuchyni na sadrokartón')
    const stlpce = b.konfig.dlazdice.zasuvky!.vyskyty
    expect(stlpce).toHaveLength(2)
    expect(stlpce[0]!.rozmiestnenie!.miestnosti[kuchyna]).toBeUndefined()
    expect([stlpce[1]!.parametre.stena, stlpce[1]!.rozmiestnenie!.miestnosti]).toEqual(['sdk', { [kuchyna]: String(n - 2) }])
    expect(b.vety[0]).toMatch(/^Zásuvky – Kuchyňa: do čoho sa osádza .* → sadrokartón\.$/)
  })

  it('17 klimatizácie: „odober klimatizáciu zo spálne“, „zmeň výkon klimatizácie v obývačke na 5 kW“', async () => {
    ako('rozpoctar')
    const M = miestnosti17()
    const kod = (nazov: string) => M.find((m) => m.nazov === nazov)!.kod
    await zakazka('K18 agent – 17', M, 'klimatizacie', (k, c) => {
      const r = pridajKusy(k, c, 'klima', { miestnosti: [kod('Obývačka'), kod('Spálňa')] })
      if (!r.ok) throw new Error(r.dovod)
      return r.konfig
    })
    const a = await prikaz('klimatizacie', 'odober klimatizáciu zo spálne')
    expect(a.vety).toEqual(['Odobraté: Klimatizácia – Spálňa.'])
    expect(a.konfig.dlazdice.klima!.vyskyty.map((v) => v.rozmiestnenie!.miestnosti)).toEqual([{ [kod('Obývačka')]: '1' }])

    const b = await prikaz('klimatizacie', 'zmeň výkon klimatizácie v obývačke na 5 kW')
    expect(b.konfig.dlazdice.klima!.vyskyty.map((v) => v.parametre.vykon)).toEqual(['k5'])
    expect(bezMedzier(b.vety)[0]).toMatch(/^Klimatizácia – Obývačka: výkon .* → do 5 kW\.$/)
    expect(Number(b.predaj)).toBeGreaterThan(Number(a.predaj))
  })
})
