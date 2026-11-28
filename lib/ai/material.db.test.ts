/**
 * AI a materiál z prác nad testovacou DB s mock AI (kolo k13, docs/KONFIGURATOR-MATERIAL.md §9): 02 Stavba – materiál
 * sa nedostane medzi dynamické konfigurátory AI (poradca v 02 má nástroje a cachovanú predponu klasického modulu),
 * návrh prác v 01 so skupinami 02 nesie aj riadky 02 a jeho prijatie prejde strážcom; návrh agenta vypnúť / zapnúť 01
 * prepočíta 02 v tej istej dávke.
 */
import { sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { prihlas, zalozTestovacieho } from '@/lib/auth/testy/pomocky'
import { COOKIE_AKTIVNEJ, hodnotaVolby } from '@/lib/data/jadro/aktivna'
import { cenyKatalogovDb } from '@/lib/data/jadro/definicie'
import { naplnSpravu } from '@/lib/data/jadro/naplnenie-spravy'
import { nacitajVerziu } from '@/lib/data/jadro/riadky'
import { SUBOR_VZORU, seedVzorovejZakazky } from '@/lib/data/jadro/seed'
import { zalozZakazkuZoVzoruDb } from '@/lib/data/jadro/zakazky'
import { cookiesAplikacie, prihlasenyAko } from '@/lib/data/testy/poziadavka'
import { ulozDavku } from '@/lib/data/ukladanie'
import { db, zatvorDb } from '@/lib/db/klient'
import { vycistiDatabazu } from '@/lib/db/testy/pomocky'
import type { Rozpocet } from '@/lib/kalkulacia'
import { katalogyDefinicie } from '@/lib/konfigurator/dynamicky/definicia'
import { operacieKonfiguratora } from '@/lib/konfigurator/dynamicky/zosuladenie'
import { dotknuteEntity, type Operacia } from '@/lib/operacie'
import { citajSubor } from '@/lib/testy/data'
import { bezDefinicie } from '@/lib/db/testy/bez-definicie'
import { KODY_REGISTRA } from '@/lib/testy/naplnenie'

import { vykonajPrikazAgenta } from './agent'
import { podkladyPracDb } from './data'
import { nastavTransport } from './klient'
import { vytvorMock } from './mock'
import { NASTROJE } from './nastroje'
import { vykonajPrikaz } from './poradca'
import { kontextAktivnejZakazky } from './poziadavka'
import type { VysledokPrikazu } from './typy'

vi.mock('next/headers', async () => (await import('@/lib/data/testy/poziadavka')).nextHeaders)

let verziaId: string

beforeAll(async () => {
  await vycistiDatabazu()
  await db().execute(sql`insert into nastavenia (id, ai_zapnute) values (1, true) on conflict (id) do update set ai_zapnute = true`)
  await seedVzorovejZakazky(db(), citajSubor(SUBOR_VZORU))
  await naplnSpravu(db())
  const u = await zalozTestovacieho('rozpoctar')
  prihlasenyAko((await prihlas(u.email, u.heslo)).cookie)
  const z = await db().transaction((tx) => zalozZakazkuZoVzoruDb(tx, { nazov: 'Byt s materiálom' }, u.id))
  verziaId = z.verziaId
  cookiesAplikacie().set(COOKIE_AKTIVNEJ, hodnotaVolby({ zakazkaId: z.zakazkaId, verziaId: null }))
})

afterAll(async () => {
  nastavTransport(null)
  await zatvorDb()
})

async function kontext() {
  const p = await kontextAktivnejZakazky({ zapis: true })
  if (!p.ok) throw new Error(p.sprava)
  return p
}

/** Uloží dávku ako obchod (ručne, alebo prijatie návrhu s jeho id) – strážca na serveri ju musí prijať. */
async function uloz(operacie: Operacia[], navrhId: string | null = null) {
  const s = (await nacitajVerziu(db(), verziaId))!
  return ulozDavku({
    id: crypto.randomUUID(),
    verziaRozpoctuId: verziaId,
    operacie,
    ocakavaneVerzie: Object.fromEntries(dotknuteEntity(operacie).map((k) => [k, s.verzieRiadkov[k] ?? null])),
    zdroj: navrhId ? 'ai' : 'rucne',
    spatZnova: null,
    navrhId,
  })
}

async function prijmi(v: VysledokPrikazu) {
  if (v.stav !== 'navrh') throw new Error(`čakal sa návrh: ${JSON.stringify(v)}`)
  return uloz(v.navrh.operacie, v.navrh.id)
}

const modul = (r: Rozpocet, kod: string) => r.moduly.find((m) => m.kod === kod)!
const riadky02 = (r: Rozpocet) => modul(r, 'stavba-material').polozky.filter((p) => p.konfigKluc !== null).map((p) => p.predmet)
const stav = async () => (await nacitajVerziu(db(), verziaId))!.rozpocet

describe('AI a 02 Stavba – materiál (mock AI)', () => {
  it('02 nie je medzi dynamickými konfigurátormi AI; poradca v 02 má nástroje a systém ako klasický modul', async () => {
    const p = await kontext()
    const podklady = await podkladyPracDb(p.k.db, p.aktivny, ['stavba-praca', 'stavba-material'])
    expect(Object.keys(podklady.dynamicke)).toEqual(['stavba-praca'])
    // definície ostávajú všetky (zosúladenie 02 pri zmene 01; od kola k15 aj 04, od k16 aj 05 Podlaha, od k17 aj 06 – 18
    // z registra naplnení)
    expect(Object.values(podklady.definicie).map((d) => d.modulKod).sort()).toEqual(['elektroinstalacia', 'podlaha', 'stavba-material', 'stavba-praca', 'zdravotechnika', ...KODY_REGISTRA].sort())
    const m = vytvorMock([{ ucel: 'poradca', kroky: [{ text: 'Nič nemením.' }] }])
    nastavTransport(m)
    expect(await vykonajPrikaz(p.k, 'stavba-material', 'ako to vyzerá?', await podkladyPracDb(p.k.db, p.aktivny, ['stavba-material']))).toEqual({ stav: 'odpoved', text: 'Nič nemením.' })
    // klasický modul = konfigurátor bez definície (od k17 má definíciu každý modul – test si ju na Dverách zruší)
    const obnov = await bezDefinicie(db(), ['dvere'])
    try {
      const bezDveri = await kontext()
      expect(await vykonajPrikaz(bezDveri.k, 'dvere', 'ako to vyzerá?', await podkladyPracDb(bezDveri.k.db, bezDveri.aktivny, ['dvere']))).toEqual({ stav: 'odpoved', text: 'Nič nemením.' })
    } finally {
      await obnov()
    }
    const [v02, vDvere] = m.volania.map((x) => x.params)
    expect(v02!.tools?.map((x) => (x as { name: string }).name)).toEqual(NASTROJE.map((n) => n.nazov))
    // cachovaná predpona (nástroje a systémové bloky) bajtovo rovnaká ako v inom klasickom module
    expect(JSON.stringify(v02!.tools)).toBe(JSON.stringify(vDvere!.tools))
    expect(JSON.stringify(v02!.system)).toBe(JSON.stringify(vDvere!.system))
    expect(JSON.stringify(v02!.messages[0])).not.toContain('<konfiguratory_prac>')
  })

  it('návrh prác v 01 so skupinami 02 nesie aj riadky 02; prijatie prejde strážcom', async () => {
    // 02: materiál na maľbu bielu, na dlažbu a na obklad (01 zatiaľ nemá voľby – skupiny sú stíšené, bez riadkov)
    let p = await kontext()
    const id02 = p.aktivny.aktivneDefinicie['stavba-material']!
    const def02 = p.aktivny.definicie[id02]!
    const ceny = (await cenyKatalogovDb(db(), katalogyDefinicie(def02))).ceny
    const skupina = () => ({ zapnuta: true, vyskyty: [{ id: crypto.randomUUID(), parametre: {}, miestnosti: [], vlastne: null, kusy: null, rozmer: null, sucasti: {} }] })
    const konfig02 = { definiciaId: id02, dlazdice: { matMalbaBiela: skupina(), matDlazba: skupina(), matObklad: skupina() }, vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny: {} }
    const ops02 = operacieKonfiguratora(p.aktivny.rozpocet, p.aktivny.definicie, { modul: 'stavba-material', konfig: konfig02 }, () => crypto.randomUUID(), { ceny })
    expect((await uloz(ops02)).ok).toBe(true)
    expect(riadky02(await stav())).toEqual([])

    p = await kontext()
    const m = vytvorMock([
      {
        ucel: 'poradca',
        obsahuje: ['(kód pre nástroje: stavba-praca)', '<prikaz>vymaľuj'],
        kroky: [
          {
            nastroje: [
              {
                nazov: 'navrhni_prace',
                vstup: { modul: 'stavba-praca', prace: [{ dlazdica: 'malba', miestnosti: ['Obývačka', 'Spálňa'], volby: { farba: 'biela' } }, { dlazdica: 'dlazba', miestnosti: ['Kúpeľňa'] }], dovod: 'x' },
              },
            ],
          },
          { text: 'Navrhujem bielu maľbu a dlažbu v kúpeľni.' },
        ],
      },
    ])
    nastavTransport(m)
    const v = await vykonajPrikaz(p.k, 'stavba-praca', 'vymaľuj obývačku a spálňu na bielo, v kúpeľni dlažba', await podkladyPracDb(p.k.db, p.aktivny, ['stavba-praca']))
    if (v.stav !== 'navrh') throw new Error(JSON.stringify(v))
    // návrh nesie aj riadky materiálu (02) – sumy návrhu ich zahrnú
    expect(v.navrh.operacie.some((o) => o.typ === 'polozka.pridaj' && o.modul === 'stavba-material')).toBe(true)
    expect(v.navrh.rozdiel.moduly.map((x) => x.kod)).toEqual(expect.arrayContaining(['stavba-praca', 'stavba-material']))
    // karta návrhu: predaj 01 a k nemu predaj materiálu 02 (pred → po; 02 vzoru má aj pôvodné položky)
    expect(v.riadky.map((r) => r.popis)).toEqual(['predaj', 'zisk', 'predaj Stavba – materiál'])
    const material = v.riadky.at(-1)!
    expect(material.format).toBe('eur')
    expect(Number(material.po)).toBeGreaterThan(Number(material.pred))
    expect((await prijmi(v)).ok).toBe(true)
    const po = await stav()
    // materiál na obklad je stíšený (obklad v 01 nie je)
    expect(riadky02(po)).toEqual(['Lepidlo S-line LSTAN20 standard – dlažba', 'Penetrácia hĺbková – dlažba', 'Farba na steny biela Dulux – maľba biela', 'Penetrácia hĺbková – maľba biela'])
  })

  it('agent: návrh vypnúť 01 zmaže riadky 02 (skupiny ostanú), zapnúť ich vráti – oba prijaté strážcom', async () => {
    const pred = riadky02(await stav())
    expect(pred.length).toBeGreaterThan(0)
    const navrh = async (zapnuty: boolean) => {
      const p = await kontext()
      nastavTransport(
        vytvorMock([{ ucel: 'agent', kroky: [{ nastroje: [{ nazov: 'navrhni_moduly', vstup: { moduly: [{ kod: 'stavba-praca', zapnuty, dovod: 'x' }] } }] }, { text: 'Hotovo.' }] }]),
      )
      const zapnute = p.aktivny.rozpocet.moduly.filter((x) => x.zapnuty).map((x) => x.kod)
      return vykonajPrikazAgenta(p.k, 'konfiguratory', zapnuty ? 'zapni stavbu prácu' : 'vypni stavbu prácu', await podkladyPracDb(p.k.db, p.aktivny, zapnute))
    }
    const vypni = await navrh(false)
    expect((await prijmi(vypni)).ok).toBe(true)
    const vypnute = await stav()
    expect(modul(vypnute, 'stavba-praca').zapnuty).toBe(false)
    expect(riadky02(vypnute)).toEqual([])
    expect(Object.keys(modul(vypnute, 'stavba-material').konfig!.dlazdice).sort()).toEqual(['matDlazba', 'matMalbaBiela', 'matObklad'])
    const zapni = await navrh(true)
    expect((await prijmi(zapni)).ok).toBe(true)
    expect(riadky02(await stav())).toEqual(pred)
  })
})
