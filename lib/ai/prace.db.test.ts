/**
 * Práce z voľného textu v dynamickom konfigurátore (kolo k11, docs/AGENT.md §10) nad testovacou DB s mock AI:
 * Skladanie (poradca) a agent vo Výmerach navrhnú práce nástrojom `navrhni_prace` (v agentovi spolu s miestnosťou),
 * návrh prejde strážcom generovaných riadkov pri uložení a voľby sú presne tie, ktoré by naklikal používateľ.
 * Nič sa nevymýšľa (neznáma voľba je chyba pre model), cachovaná predpona ostatných konfigurátorov sa nemení.
 */
import { sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { prihlas, zalozTestovacieho } from '@/lib/auth/testy/pomocky'
import { COOKIE_AKTIVNEJ, hodnotaVolby } from '@/lib/data/jadro/aktivna'
import { BEZ_DOPLNENIA, naplnSpravu } from '@/lib/data/jadro/naplnenie-spravy'
import { nacitajVerziu } from '@/lib/data/jadro/riadky'
import { SUBOR_VZORU, seedVzorovejZakazky } from '@/lib/data/jadro/seed'
import { zalozZakazkuZoVzoruDb } from '@/lib/data/jadro/zakazky'
import { cookiesAplikacie, prihlasenyAko } from '@/lib/data/testy/poziadavka'
import { ulozDavku } from '@/lib/data/ukladanie'
import { db, zatvorDb } from '@/lib/db/klient'
import { bezDefinicie } from '@/lib/db/testy/bez-definicie'
import { vycistiDatabazu } from '@/lib/db/testy/pomocky'
import { praceNavrhu } from '@/lib/konfigurator/dynamicky/prace'
import { dotknuteEntity, type Operacia } from '@/lib/operacie'
import { citajSubor } from '@/lib/testy/data'

import { vykonajPrikazAgenta } from './agent'
import { podkladyPracDb } from './data'
import { nastavTransport } from './klient'
import { vytvorMock } from './mock'
import { NASTROJE } from './nastroje'
import { NASTROJE_DYNAMICKEHO, vykonajPrikaz } from './poradca'
import { kontextAktivnejZakazky } from './poziadavka'
import type { VysledokPrikazu } from './typy'

vi.mock('next/headers', async () => (await import('@/lib/data/testy/poziadavka')).nextHeaders)

let verziaId: string
const NB = /[ ]/g

beforeAll(async () => {
  await vycistiDatabazu()
  await db().execute(sql`insert into nastavenia (id, ai_zapnute) values (1, true) on conflict (id) do update set ai_zapnute = true`)
  await seedVzorovejZakazky(db(), citajSubor(SUBOR_VZORU))
  await naplnSpravu(db(), BEZ_DOPLNENIA)
  const u = await zalozTestovacieho('rozpoctar')
  prihlasenyAko((await prihlas(u.email, u.heslo)).cookie)
  const z = await db().transaction((tx) => zalozZakazkuZoVzoruDb(tx, { nazov: 'Byt s prácami', klient: { meno: 'Peter Tajný', adresa: 'Skrytá 2' } }, u.id))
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

/** Prijatie návrhu = dávka so zdrojom ai a id návrhu (ako obchod po „Prijať“) – strážca ju musí prijať. */
async function prijmi(v: VysledokPrikazu) {
  if (v.stav !== 'navrh') throw new Error(`čakal sa návrh: ${JSON.stringify(v)}`)
  const s = (await nacitajVerziu(db(), verziaId))!
  return ulozDavku({
    id: crypto.randomUUID(),
    verziaRozpoctuId: verziaId,
    operacie: v.navrh.operacie,
    ocakavaneVerzie: Object.fromEntries(dotknuteEntity(v.navrh.operacie).map((k) => [k, s.verzieRiadkov[k] ?? null])),
    zdroj: 'ai',
    spatZnova: null,
    navrhId: v.navrh.id,
  })
}

describe('práce z voľného textu (mock AI)', () => {
  it('Skladanie dynamického konfigurátora: návrh prác → uloženie prejde strážcom; voľby ako po kliku', async () => {
    const p = await kontext()
    const miestnosti = p.k.rozpocet!.miestnosti
    expect(miestnosti.map((m) => m.nazov)).toEqual(expect.arrayContaining(['Obývačka', 'Spálňa', 'Kúpeľňa']))
    const m = vytvorMock([
      {
        ucel: 'poradca',
        obsahuje: ['(kód pre nástroje: stavba-praca)', '<prikaz>vymaľuj obývačku'],
        kroky: [
          {
            nastroje: [
              { nazov: 'navrhni_prace', vstup: { modul: 'stavba-praca', prace: [{ dlazdica: 'dlazba', miestnosti: ['Kúpeľňa'], volby: { format: 'f100x100' } }], dovod: 'x' } },
              {
                nazov: 'navrhni_prace',
                vstup: {
                  modul: 'stavba-praca',
                  prace: [
                    { dlazdica: 'malba', miestnosti: ['Obývačka', 'Spálňa'], volby: { farba: 'biela' } },
                    { dlazdica: 'dlazba', miestnosti: ['Kúpeľňa'], volby: { format: 'f30x30' } },
                  ],
                  dovod: 'Maľba a dlažba podľa príkazu.',
                },
              },
            ],
          },
          { text: 'Navrhujem bielu maľbu v obývačke a spálni a dlažbu 30 × 30 (f30x30) v kúpeľni; kladenie ostalo rovno.' },
        ],
      },
    ])
    nastavTransport(m)
    const podklady = await podkladyPracDb(p.k.db, p.aktivny, ['stavba-praca'])
    expect(Object.keys(podklady.dynamicke)).toEqual(['stavba-praca'])
    const v = await vykonajPrikaz(p.k, 'stavba-praca', 'vymaľuj obývačku a spálňu na bielo, v kúpeľni dlažba 30 × 30', podklady)
    expect(v.stav).toBe('navrh')
    if (v.stav !== 'navrh') return
    expect(v.ai).toBe(true)
    // prvé volanie s neznámou voľbou model dostal ako chybu s tým, čo je na výber (nič sa nevymyslelo)
    const vysledky = m.volania[1]!.params.messages.at(-1)!.content as { is_error?: boolean; content: string }[]
    expect(vysledky[0]).toMatchObject({ is_error: true })
    expect(vysledky[0]!.content).toContain('nemá voľbu „f100x100“. Na výber: f30x30 (30 × 30)')
    expect(vysledky[1]!.is_error).toBeUndefined()
    expect(vysledky[1]!.content).toContain('Maľba – Obývačka, Spálňa · biela')
    // práce majú cenu z cenníka (snímka cien nových volieb) – nástroj modelu nehlási „bez ceny“
    expect(vysledky[1]!.content).not.toContain('bezCeny')
    expect(vysledky[1]!.content).toMatch(/"predajPo":"[1-9]/)
    // poistka textu: interné id voľby sa v texte nahradí názvom
    expect(v.odovodnenie).toContain('dlažbu 30 × 30 („30 × 30“) v kúpeľni')
    expect(v.odovodnenie).not.toContain('f30x30')
    // nástroje a cache: dynamický konfigurátor má navyše miestnosti a práce, tretí cachovaný blok s dlaždicami
    const prva = m.volania[0]!.params
    expect(prva.tools?.map((x) => (x as { name: string }).name)).toEqual(NASTROJE_DYNAMICKEHO.map((n) => n.nazov))
    expect((prva.system as { text: string }[]).map((b) => b.text.slice(0, 22))).toEqual([expect.any(String), expect.stringMatching(/^## Katalóg/), '<konfiguratory_prac>[{'])
    expect(JSON.stringify(prva.messages[0])).toContain('<miestnosti_zakazky>')
    expect(JSON.stringify(m.volania.map((x) => x.params))).not.toContain('Peter Tajný')
    // karta návrhu: práce slovami
    const r = (await nacitajVerziu(db(), verziaId))!.rozpocet
    expect(praceNavrhu(r, p.aktivny.definicie, v.navrh.operacie).prace.map((x) => x.replace(NB, ' '))).toEqual(['Dlažba – Kúpeľňa · 30 × 30', 'Maľba – Obývačka, Spálňa · biela'])
    // prijatie prejde strážcom; v module sú výskyty presne ako po kliku a výbere
    expect((await prijmi(v)).ok).toBe(true)
    const po = (await nacitajVerziu(db(), verziaId))!.rozpocet
    const konfig = po.moduly.find((x) => x.kod === 'stavba-praca')!.konfig!
    const kod = (nazov: string) => po.miestnosti.find((x) => x.nazov === nazov)!.kod
    expect(konfig.dlazdice.malba?.vyskyty).toMatchObject([{ miestnosti: [kod('Obývačka'), kod('Spálňa')], parametre: { farba: 'biela', co: 'oboje' } }])
    expect(konfig.dlazdice.dlazba?.vyskyty).toMatchObject([{ miestnosti: [kod('Kúpeľňa')], parametre: { format: 'f30x30', klad: 'rovno' } }])
    expect(po.moduly.find((x) => x.kod === 'stavba-praca')!.polozky.filter((x) => x.konfigKluc !== null).length).toBeGreaterThan(0)
  })

  it('iný konfigurátor bez dlaždíc: zoznam nástrojov a systém sa nemenia (cache ostatných modulov)', async () => {
    // od k17 má definíciu každý modul – test si ju na Dverách zruší
    const obnov = await bezDefinicie(db(), ['dvere'])
    try {
      const p = await kontext()
      const m = vytvorMock([{ ucel: 'poradca', kroky: [{ text: 'Nič nemením.' }] }])
      nastavTransport(m)
      const v = await vykonajPrikaz(p.k, 'dvere', 'ako to vyzerá?', await podkladyPracDb(p.k.db, p.aktivny, ['dvere']))
      expect(v).toEqual({ stav: 'odpoved', text: 'Nič nemením.' })
      const prva = m.volania[0]!.params
      expect(prva.tools?.map((x) => (x as { name: string }).name)).toEqual(NASTROJE.map((n) => n.nazov))
      expect(prva.system).toHaveLength(2)
      expect(JSON.stringify(prva.messages[0])).not.toContain('<miestnosti_zakazky>')
    } finally {
      await obnov()
    }
  })

  it('agent vo Výmerach: nová miestnosť s rozmermi (značky zo šablóny) a práca v nej v jednom návrhu', async () => {
    const p = await kontext()
    const m = vytvorMock([
      {
        ucel: 'agent',
        obsahuje: '<prikaz>pribudne druhá kúpeľňa',
        kroky: [
          { nastroje: [{ nazov: 'navrhni_miestnosti', vstup: { miestnosti: [{ nazov: 'Kúpeľňa 2', dlzka: 2, sirka: '2.5' }], dovod: 'Druhá kúpeľňa.' } }] },
          { nastroje: [{ nazov: 'navrhni_prace', vstup: { modul: 'stavba-praca', prace: [{ dlazdica: 'dlazba', miestnosti: ['Kúpeľňa 2'] }], dovod: 'Dlažba v novej kúpeľni.' } }] },
          { text: 'Pridávam druhú kúpeľňu 2 × 2,5 m a dlažbu v nej; formát ostal predvolený 60 × 60.' },
        ],
      },
    ])
    nastavTransport(m)
    const zapnute = p.aktivny.rozpocet.moduly.filter((x) => x.zapnuty).map((x) => x.kod)
    const v = await vykonajPrikazAgenta(p.k, 'vymery', 'pribudne druhá kúpeľňa 2 × 2,5 m, daj do nej dlažbu', await podkladyPracDb(p.k.db, p.aktivny, zapnute))
    expect(v.stav).toBe('navrh')
    if (v.stav !== 'navrh') return
    const ops = v.navrh.operacie
    const miestnost = ops.find((o): o is Extract<Operacia, { typ: 'miestnost.pridaj' }> => o.typ === 'miestnost.pridaj')!
    expect(miestnost.miestnost).toMatchObject({ nazov: 'Kúpeľňa 2', dlzka: '2', sirka: '2.5', znacky: expect.arrayContaining(['mokra', 'kupelna']) })
    expect(ops.some((o) => o.typ === 'konfig.nastav')).toBe(true)
    expect(v.riadky.map((r) => r.popis)).toEqual(expect.arrayContaining(['predaj zákazky', 'miestnosti']))
    expect(m.volania[0]!.params.tools?.map((x) => (x as { name: string }).name)).toContain('navrhni_prace')
    // výsledok miestností vráti modelu aj kódy (na odkaz v navrhni_prace)
    expect(JSON.stringify(m.volania[1]!.params.messages.at(-1))).toContain(`\\"kod\\":\\"${miestnost.miestnost.kod}\\"`)
    expect((await prijmi(v)).ok).toBe(true)
    const po = (await nacitajVerziu(db(), verziaId))!.rozpocet
    const dlazba = po.moduly.find((x) => x.kod === 'stavba-praca')!.konfig!.dlazdice.dlazba!.vyskyty
    expect(dlazba.at(-1)).toMatchObject({ miestnosti: [miestnost.miestnost.kod] })
  })

  it('veci 03 (kolo k14): „wc a umývadlo do kúpeľne, radiátory do izieb“ – kusy po miestnostiach, návrh, strážca prijme', async () => {
    const p = await kontext()
    const r0 = p.k.rozpocet!
    const kod = (nazov: string) => r0.miestnosti.find((x) => x.nazov === nazov)!.kod
    const sOknom = [...r0.miestnosti].sort((a, b) => a.poradie - b.poradie).filter((x) => x.okna > 0).map((x) => x.kod)
    expect(sOknom.length).toBeGreaterThan(0)
    const m = vytvorMock([
      {
        ucel: 'poradca',
        obsahuje: ['(kód pre nástroje: zdravotechnika)', '<prikaz>wc a umývadlo do kúpeľne'],
        kroky: [
          {
            nastroje: [
              // vec bez návrhu – chyba pre model s tým, čo treba (nič sa nehádá)
              { nazov: 'navrhni_prace', vstup: { modul: 'zdravotechnika', prace: [{ dlazdica: 'wc', miestnosti: ['navrh'] }], dovod: 'x' } },
              {
                nazov: 'navrhni_prace',
                vstup: {
                  modul: 'zdravotechnika',
                  prace: [
                    { dlazdica: 'wc', miestnosti: ['Kúpeľňa'] },
                    { dlazdica: 'umyvadlo', miestnosti: ['Kúpeľňa'], volby: { bat: 'podom' } },
                    { dlazdica: 'radiator', miestnosti: ['navrh'] },
                  ],
                  dovod: 'WC a umývadlo v kúpeľni, radiátory do miestností s oknom.',
                },
              },
            ],
          },
          { text: 'Pridávam WC a umývadlo s podomietkovou batériou do kúpeľne a radiátory do miestností s oknom.' },
        ],
      },
    ])
    nastavTransport(m)
    const podklady = await podkladyPracDb(p.k.db, p.aktivny, ['zdravotechnika'])
    expect(Object.keys(podklady.dynamicke)).toEqual(['zdravotechnika'])
    const v = await vykonajPrikaz(p.k, 'zdravotechnika', 'wc a umývadlo do kúpeľne, radiátory do izieb', podklady)
    expect(v.stav).toBe('navrh')
    if (v.stav !== 'navrh') return
    const vysledky = m.volania[1]!.params.messages.at(-1)!.content as { is_error?: boolean; content: string }[]
    expect(vysledky[0]).toMatchObject({ is_error: true })
    expect(vysledky[0]!.content).toContain('„WC závesné“ nemá návrh miestností – zadaj miestnosti')
    expect(vysledky[1]!.is_error).toBeUndefined()
    // výsledok pre model: kde a koľko, ceny z cenníka (riadky veci nie sú „bez ceny“)
    expect(vysledky[1]!.content).toContain('"pribudlo":"Kúpeľňa 1"')
    expect(vysledky[1]!.content).toContain(`"mnozstvo":"${sOknom.length} ks"`)
    expect(vysledky[1]!.content).not.toContain('bezCeny')
    // cachovaný blok s vecami (skrátený), stav prác a miestností v správe
    const prva = m.volania[0]!.params
    expect(prva.tools?.map((x) => (x as { name: string }).name)).toEqual(NASTROJE_DYNAMICKEHO.map((n) => n.nazov))
    const blok = (prva.system as { text: string }[])[2]!.text
    expect(blok).toContain('"veci":"Dlaždica s „kde“ je vec')
    expect(blok).toContain('"kde":"okno>kazda>inde","navrh":"Do každej miestnosti s oknom"')
    expect(JSON.stringify(m.volania.map((x) => x.params))).not.toContain('Peter Tajný')
    // karta návrhu slovami
    const r = (await nacitajVerziu(db(), verziaId))!.rozpocet
    const karta = praceNavrhu(r, p.aktivny.definicie, v.navrh.operacie).prace.map((x) => x.replace(NB, ' '))
    expect(karta[0]).toBe('WC závesné – Kúpeľňa · 1 ks')
    expect(karta[1]).toBe('Umývadlo – Kúpeľňa · 1 ks · podomietková batéria')
    expect(karta[2]).toMatch(new RegExp(`^Radiátor – .* · ${sOknom.length} ks · výmena za nový$`))
    // prijatie prejde strážcom generovaných riadkov; pôvodné položky 03 ostanú
    const povodne = r.moduly.find((x) => x.kod === 'zdravotechnika')!.polozky.filter((x) => x.konfigKluc === null).length
    expect((await prijmi(v)).ok).toBe(true)
    const po = (await nacitajVerziu(db(), verziaId))!.rozpocet
    const z = po.moduly.find((x) => x.kod === 'zdravotechnika')!
    expect(z.konfig!.dlazdice.wc?.vyskyty).toMatchObject([{ rozmiestnenie: { miestnosti: { [kod('Kúpeľňa')]: '1' }, inde: '0' } }])
    expect(z.konfig!.dlazdice.umyvadlo?.vyskyty).toMatchObject([{ parametre: { bat: 'podom' }, rozmiestnenie: { miestnosti: { [kod('Kúpeľňa')]: '1' }, inde: '0' } }])
    expect(Object.keys(z.konfig!.dlazdice.radiator!.vyskyty[0]!.rozmiestnenie!.miestnosti)).toEqual(sOknom)
    expect(z.polozky.filter((x) => x.konfigKluc === null)).toHaveLength(povodne)
    // WC 5 riadkov, umývadlo s podomietkovou batériou 3, radiátor (výmena) 8
    expect(z.polozky.filter((x) => x.konfigKluc !== null).length).toBe(5 + 3 + 8)
  })

  it('mriežka 04 (kolo k15): „v kuchyni 8 zásuviek a indukcia, inde zvyčajne“ – zvyčajné počty, cieľový počet 7 → 8, strážca prijme', async () => {
    const p = await kontext()
    const r0 = p.k.rozpocet!
    const kod = (nazov: string) => r0.miestnosti.find((x) => x.nazov === nazov)!.kod
    const m = vytvorMock([
      {
        ucel: 'poradca',
        obsahuje: ['(kód pre nástroje: elektroinstalacia)', '<prikaz>v kuchyni 8 zásuviek'],
        kroky: [
          {
            nastroje: [
              // vec v mriežke bez miestností – chyba pre model (nič sa nehádá)
              { nazov: 'navrhni_prace', vstup: { modul: 'elektroinstalacia', prace: [{ dlazdica: 'zasuvky', kusy: 8 }], dovod: 'x' } },
              {
                nazov: 'navrhni_prace',
                vstup: {
                  modul: 'elektroinstalacia',
                  prace: [
                    { dlazdica: 'zasuvky', miestnosti: ['zvycajne'] },
                    { dlazdica: 'zasuvky', miestnosti: ['Kuchyňa'], kusy: 8 },
                    { dlazdica: 'doska', miestnosti: ['Kuchyňa'] },
                  ],
                  dovod: 'Zásuvky podľa zvyčajných počtov, v kuchyni 8 a indukčná doska.',
                },
              },
            ],
          },
          { text: 'Zásuvky sú podľa zvyčajných počtov, v kuchyni 8, a pribudla indukčná doska.' },
        ],
      },
    ])
    nastavTransport(m)
    const podklady = await podkladyPracDb(p.k.db, p.aktivny, ['elektroinstalacia'])
    expect(Object.keys(podklady.dynamicke)).toEqual(['elektroinstalacia'])
    const v = await vykonajPrikaz(p.k, 'elektroinstalacia', 'v kuchyni 8 zásuviek a indukcia, inde zvyčajne', podklady)
    expect(v.stav).toBe('navrh')
    if (v.stav !== 'navrh') return
    const vysledky = m.volania[1]!.params.messages.at(-1)!.content as { is_error?: boolean; content: string }[]
    expect(vysledky[0]).toMatchObject({ is_error: true })
    expect(vysledky[0]!.content).toContain('„Zásuvky“ je v mriežke miestností a nemá predvolené miesto – zadaj miestnosti')
    expect(vysledky[1]!.is_error).toBeUndefined()
    // cieľový počet: kuchyňa 7 (zvyčajne) → 8, nie 15
    expect(vysledky[1]!.content).toContain('"pocty":"Kuchyňa 7→8"')
    // cachovaný blok 04: krok s mriežkou a veta o cieľovom počte
    const blok = (m.volania[0]!.params.system as { text: string }[])[2]!.text
    expect(blok).toContain('"krok":"Miestnosti","mriezka":true')
    expect(blok).toContain('"mriezka":"V kroku s „mriezka“ je kusy cieľový počet')
    expect(JSON.stringify(m.volania.map((x) => x.params))).not.toContain('Peter Tajný')
    // prijatie prejde strážcom generovaných riadkov (zlúčené riadky 04); pôvodné položky ostanú
    const r = (await nacitajVerziu(db(), verziaId))!.rozpocet
    const povodne = r.moduly.find((x) => x.kod === 'elektroinstalacia')!.polozky.filter((x) => x.konfigKluc === null).length
    expect(praceNavrhu(r, p.aktivny.definicie, v.navrh.operacie).prace.map((x) => x.replace(NB, ' '))).toEqual([
      expect.stringMatching(/^Zásuvky – .*Kuchyňa 8×.* ks$/),
      'Indukčná varná doska (400 V) – Kuchyňa · 1 ks',
    ])
    expect((await prijmi(v)).ok).toBe(true)
    const po = (await nacitajVerziu(db(), verziaId))!.rozpocet
    const e = po.moduly.find((x) => x.kod === 'elektroinstalacia')!
    expect(e.konfig!.dlazdice.zasuvky?.vyskyty).toHaveLength(1)
    expect(e.konfig!.dlazdice.zasuvky!.vyskyty[0]!.rozmiestnenie!.miestnosti[kod('Kuchyňa')]).toBe('8')
    expect(e.konfig!.dlazdice.doska?.vyskyty).toMatchObject([{ rozmiestnenie: { miestnosti: { [kod('Kuchyňa')]: '1' }, inde: '0' } }])
    expect(e.polozky.filter((x) => x.konfigKluc === null)).toHaveLength(povodne)
    expect(e.polozky.some((x) => x.konfigKluc?.startsWith('k-'))).toBe(true)
  })

  it('karty 05 (kolo k16): „laminát do obývačky a spálne, vinyl do kuchyne, podložka a lišty“ – jedna voľba = jedna podlaha, strážca prijme', async () => {
    const p = await kontext()
    const r0 = p.k.rozpocet!
    const kod = (nazov: string) => r0.miestnosti.find((x) => x.nazov === nazov)!.kod
    const m = vytvorMock([
      {
        ucel: 'poradca',
        obsahuje: ['(kód pre nástroje: podlaha)', '<prikaz>laminát do obývačky'],
        kroky: [
          {
            nastroje: [
              // podlaha bez miestností – chyba pre model (nič sa nehádá)
              { nazov: 'navrhni_prace', vstup: { modul: 'podlaha', prace: [{ dlazdica: 'podlaha', volby: { vyrobok: 'laminat' } }], dovod: 'x' } },
              {
                nazov: 'navrhni_prace',
                vstup: {
                  modul: 'podlaha',
                  prace: [
                    { dlazdica: 'podlaha', miestnosti: ['Obývačka'], volby: { vyrobok: 'laminat' } },
                    { dlazdica: 'podlaha', miestnosti: ['Kuchyňa'], volby: { vyrobok: 'vinyl', rezerva: 8 } },
                    // tá istá karta druhýkrát = miestnosti do nej (nie druhý laminát); Kuchyňa má vinyl – nepresúva sa
                    { dlazdica: 'podlaha', miestnosti: ['Spálňa', 'Kuchyňa'], volby: { vyrobok: 'laminat' } },
                    { dlazdica: 'podlozka' },
                    { dlazdica: 'sokel' },
                    { dlazdica: 'prechod' },
                  ],
                  dovod: 'Laminát do obývačky a spálne, vinyl do kuchyne, podložka a lišty.',
                },
              },
            ],
          },
          { text: 'Laminát pôjde do obývačky a spálne, vinyl do kuchyne; pribudne podložka a lišty.' },
        ],
      },
    ])
    nastavTransport(m)
    const podklady = await podkladyPracDb(p.k.db, p.aktivny, ['podlaha'])
    expect(Object.keys(podklady.dynamicke)).toEqual(['podlaha'])
    const v = await vykonajPrikaz(p.k, 'podlaha', 'laminát do obývačky a spálne, vinyl do kuchyne, podložka a lišty', podklady)
    expect(v.stav).toBe('navrh')
    if (v.stav !== 'navrh') return
    const vysledky = m.volania[1]!.params.messages.at(-1)!.content as { is_error?: boolean; content: string }[]
    expect(vysledky[0]).toMatchObject({ is_error: true })
    expect(vysledky[0]!.content).toContain('„Podlaha“ potrebuje miestnosti')
    expect(vysledky[1]!.is_error).toBeUndefined()
    expect(vysledky[1]!.content).toContain('Kuchyňa už má inú podlahu (Vinyl SPC, klik)')
    // dlaždicu s hlavnou súčasťou nesie riadok súčasti: model dostane balenia a kusy, nie m² podláh ani obvod
    const pridane = (JSON.parse(vysledky[1]!.content) as { pridane: { praca: string; mnozstvo?: string }[] }).pridane
    const mnozstvo = (praca: string) => pridane.find((x) => x.praca.startsWith(praca))?.mnozstvo ?? ''
    expect(mnozstvo('Podložka pod podlahu')).toMatch(/^\d+ bal$/)
    expect(mnozstvo('Soklové lišty')).toMatch(/^\d+ ks$/)
    expect(mnozstvo('Prechodové lišty')).toMatch(/^\d+ ks$/)
    expect(mnozstvo('Podlaha')).toMatch(/ m²$/)
    // cachovaný blok 05: veta o kartách a jedenVyskytNaVolbu
    const blok = (m.volania[0]!.params.system as { text: string }[])[2]!.text
    expect(blok).toContain('"jedenVyskytNaVolbu":"vyrobok"')
    expect(JSON.stringify(m.volania.map((x) => x.params))).not.toContain('Peter Tajný')
    const r = (await nacitajVerziu(db(), verziaId))!.rozpocet
    const povodne = r.moduly.find((x) => x.kod === 'podlaha')!.polozky.filter((x) => x.konfigKluc === null).length
    expect(praceNavrhu(r, p.aktivny.definicie, v.navrh.operacie).prace.map((x) => x.replace(NB, ' '))).toEqual([
      'Podlaha – Obývačka, Spálňa · laminát',
      'Podlaha – Kuchyňa · vinyl, 8 %',
      'Podložka pod podlahu',
      'Soklové lišty',
      'Prechodové lišty',
    ])
    expect((await prijmi(v)).ok).toBe(true)
    const po = (await nacitajVerziu(db(), verziaId))!.rozpocet
    const modul = po.moduly.find((x) => x.kod === 'podlaha')!
    expect(modul.konfig!.dlazdice.podlaha!.vyskyty.map((x) => [x.parametre.vyrobok, x.miestnosti, x.parametre.rezerva])).toEqual([
      ['laminat', [kod('Obývačka'), kod('Spálňa')], 'r5'],
      ['vinyl', [kod('Kuchyňa')], '8'],
    ])
    // generované riadky (podlahy, podložka, lišty) vedľa pôvodných položiek; údaje výrobku v riadku laminátu
    expect(modul.polozky.filter((x) => x.konfigKluc === null)).toHaveLength(povodne)
    const laminat = modul.polozky.find((x) => x.konfigKluc !== null && x.predmet.startsWith('Podlaha laminátová HOME Classic'))
    expect(laminat?.predmet).toBe('Podlaha laminátová HOME Classic, klik sys. – Obývačka, Spálňa')
    expect(laminat?.udaje).toMatchObject({ vyrobca: expect.any(String) })
  })

  it('agent bez zapnutého dynamického konfigurátora: nástroj prác nemá; neznámy konfigurátor v nástroji = chyba pre model', async () => {
    const p = await kontext()
    const m = vytvorMock([{ ucel: 'agent', kroky: [{ nastroje: [{ nazov: 'navrhni_prace', vstup: { modul: 'dvere', prace: [{ dlazdica: 'x' }], dovod: 'x' } }] }, { text: 'Dvere nemajú dlaždice prác.' }] }])
    nastavTransport(m)
    const bez = await vykonajPrikazAgenta(p.k, 'ponuka', 'dvere', { definicie: p.aktivny.definicie })
    expect(bez).toEqual({ stav: 'odpoved', text: 'Dvere nemajú dlaždice prác.' })
    expect(m.volania[0]!.params.tools?.map((x) => (x as { name: string }).name)).not.toContain('navrhni_prace')
    const s = await vykonajPrikazAgenta(p.k, 'ponuka', 'dvere', await podkladyPracDb(p.k.db, p.aktivny, ['stavba-praca']))
    expect(s).toMatchObject({ stav: 'odpoved' })
    const chyba = JSON.stringify(m.volania.at(-1)!.params.messages.at(-1))
    expect(chyba).toContain('nemá dlaždice prác (dlaždice má stavba-praca)')
  })
})
