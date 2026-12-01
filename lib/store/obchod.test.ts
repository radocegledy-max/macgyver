import { describe, expect, it } from 'vitest'

import type { Modul, Rozpocet } from '@/lib/kalkulacia'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import type { Davka, Operacia, Ulozit } from '@/lib/operacie'
import { cielovaPrirazka, doplnCenu, novaPolozka, zapisBunku } from '@/lib/operacie'
import { malyRozpocet, vzorovaZakazka } from '@/lib/testy/operacie'
import { dobehni, rucnyTransport, simulovanyServer, verzieRozpoctu } from '@/lib/testy/server'

import type { MoznostiObchodu, Obchod, PociatocnyStav } from './obchod'
import { aplikujIsto, vytvorObchod } from './obchod'
import { TEXTY } from './texty'
import { vytvorVypocet } from './vypocet'

const S = 'stavba-praca'
const r = (riadok: number) => `${S}-r${riadok}`
const VZOR = vzorovaZakazka()
const M = malyRozpocet()

/** falošné hodiny */
function hodiny(start = 0) {
  let t = start
  return { cas: () => t, posun: (ms: number) => (t += ms) }
}

function idcka() {
  let i = 0
  return () => `d${++i}`
}

function obchod(rozpocet: Rozpocet, ulozit: Ulozit, moznosti: Partial<MoznostiObchodu> & Partial<PociatocnyStav> = {}): Obchod {
  const { rezim, verzie, ...ostatne } = moznosti
  return vytvorObchod(
    { rozpocet, verziaRozpoctuId: 'v1', verzie: verzie ?? verzieRozpoctu(rozpocet), rezim },
    { ulozit, noveId: idcka(), hodiny: hodiny().cas, ...ostatne },
  )
}

const predajStavby = (o: Obchod) => o.stav().vysledok.moduly[S]?.predaj.zaokruhlene
const pol = (rozpocet: Rozpocet, id: string) => rozpocet.moduly.flatMap((m) => m.polozky).find((p) => p.id === id)
const mnozstvo = (o: Obchod, id: string, q: string): Operacia[] => [
  { typ: 'polozka.uprav', modul: o.stav().rozpocet.moduly.find((m) => m.polozky.some((p) => p.id === id))?.kod as string, id, zmeny: { mnozstvo: q } },
]

function ok(v: { ok: boolean; chyba?: string }) {
  if (!v.ok) throw new Error(v.chyba)
}

// ---------------------------------------------------------------------------------------------------------------

describe('história', () => {
  it('81 zmien → 80 krokov; najstarší krok sa zahodí', async () => {
    const server = simulovanyServer(M)
    const o = obchod(M, server.ulozit)
    for (let i = 1; i <= 81; i++) ok(o.vykonaj(mnozstvo(o, 'p1', String(i))))
    expect(o.stav().historia).toEqual({ spat: 80, znova: 0 })
    for (let i = 0; i < 80; i++) ok(o.spat())
    expect(pol(o.stav().rozpocet, 'p1')?.mnozstvo).toBe('1')
    expect(o.spat()).toEqual({ ok: false, chyba: TEXTY.nicNaVratenie })
    expect(o.stav().historia).toEqual({ spat: 0, znova: 80 })
    await o.cakajNaUlozenie()
    expect(pol(server.stav().rozpocet, 'p1')?.mnozstvo).toBe('1')
  })

  it('posuvník: dve zmeny so značkou do 900 ms = 1 krok, po 1 s ďalší krok; iná zmena medzi tým preruší zlúčenie', () => {
    const h = hodiny()
    const o = obchod(VZOR, simulovanyServer(VZOR).ulozit, { hodiny: h.cas })
    const posuvnik = (percenta: string) => ok(o.vykonaj(zapisBunku(o.stav().rozpocet, S, 'mk:m', percenta), { znacka: 'mk' }))
    posuvnik('21')
    h.posun(400)
    posuvnik('22')
    h.posun(400)
    posuvnik('22,5')
    expect(o.stav().historia.spat).toBe(1)
    h.posun(1000)
    posuvnik('25')
    expect(o.stav().historia.spat).toBe(2)
    ok(o.spat())
    expect(o.stav().rozpocet.moduly[0]?.prirazka).toBe('0.225')
    ok(o.spat())
    expect(o.stav().rozpocet).toEqual(VZOR)
    ok(o.znova())
    expect(o.stav().rozpocet.moduly[0]?.prirazka).toBe('0.225')
    // po Späť sa nová zmena posuvníka nezlúči s krokom pred ním
    posuvnik('30')
    expect(o.stav().historia).toEqual({ spat: 2, znova: 0 })
    // posuvník tam a späť v jednom kroku: Späť nič nezmení a nič sa nepošle
    h.posun(1000)
    posuvnik('35')
    h.posun(100)
    posuvnik('30')
    expect(o.stav().historia.spat).toBe(3)
    const pred = o.stav().rozpocet
    const cakajuce = o.stav().ukladanie.cakajuce
    ok(o.spat())
    expect([o.stav().rozpocet, o.stav().historia, o.stav().ukladanie.cakajuce]).toEqual([pred, { spat: 2, znova: 1 }, cakajuce])
    ok(o.znova())
    // zmena bez značky medzi dvoma zmenami posuvníka
    h.posun(100)
    ok(o.vykonaj(mnozstvo(o, r(28), '5')))
    h.posun(100)
    posuvnik('31')
    expect(o.stav().historia.spat).toBe(5)
    // iná značka
    h.posun(100)
    ok(o.vykonaj(zapisBunku(o.stav().rozpocet, S, 'pl:0', '40'), { znacka: 'pl' }))
    expect(o.stav().historia.spat).toBe(6)
  })

  it('Späť / Znova cez viac modulov a výmeru; nová zmena vyprázdni Znova', () => {
    const o = obchod(VZOR, simulovanyServer(VZOR).ulozit)
    ok(o.vykonaj(zapisBunku(VZOR, S, `q:${r(28)}`, '3')))
    ok(o.vykonaj(zapisBunku(o.stav().rozpocet, 'dvere', 'mk:m', '30')))
    ok(o.vykonaj(zapisBunku(o.stav().rozpocet, S, 'v:steny', '80')))
    const konecny = o.stav().rozpocet
    expect(predajStavby(o)).not.toBe('8893.58')
    for (let i = 0; i < 3; i++) ok(o.spat())
    expect(o.stav().rozpocet).toEqual(VZOR)
    for (let i = 0; i < 3; i++) ok(o.znova())
    expect(o.stav().rozpocet).toEqual(konecny)
    expect(o.znova()).toEqual({ ok: false, chyba: TEXTY.nicNaZopakovanie })
    ok(o.spat())
    ok(o.spat())
    expect(o.stav().historia).toEqual({ spat: 1, znova: 2 })
    ok(o.vykonaj(mnozstvo(o, r(39), '4')))
    expect(o.stav().historia).toEqual({ spat: 2, znova: 0 })
  })

  it('príkaz cieľ 9 000 € = jedna dávka, predaj presne 9 000,00 €, jedno Späť vráti 8 893,58 €', async () => {
    const server = simulovanyServer(VZOR)
    const o = obchod(VZOR, server.ulozit)
    const c = cielovaPrirazka(VZOR, S, { typ: 'predaj', hodnota: '9000' })
    if (!c.ok) throw new Error(c.chyba)
    ok(o.vykonaj(c.operacie))
    expect(predajStavby(o)).toBe('9000.00')
    expect(o.stav().historia.spat).toBe(1)
    ok(o.spat())
    expect(predajStavby(o)).toBe('8893.58')
    await o.cakajNaUlozenie()
    expect(server.prijate.map((d) => [d.operacie.length, d.spatZnova])).toEqual([
      [1, null],
      [1, 'spat'],
    ])
  })

  it('dávka bez zmeny ani prázdna dávka nevytvorí krok; chybná dávka sa odmietne', () => {
    const o = obchod(M, simulovanyServer(M).ulozit)
    expect(o.vykonaj([])).toEqual({ ok: true })
    expect(o.vykonaj(mnozstvo(o, 'p1', '2'))).toEqual({ ok: true })
    const zla = o.vykonaj([{ typ: 'polozka.odstran', modul: 'm1', id: 'nie' }])
    expect(zla).toEqual({ ok: false, chyba: 'Operácia 1 z 1 (polozka.odstran): Položka „nie“ v module „m1“ neexistuje.' })
    expect(o.stav().historia.spat).toBe(0)
    expect(o.stav().ukladanie.cakajuce).toBe(0)
  })

  it('id kroku navrchu (kolo k18 R4): nový krok nové id, zlúčená zmena to isté, Späť / Znova ho posunú, nahradenie ho zmaže', () => {
    const h = hodiny()
    const o = obchod(VZOR, simulovanyServer(VZOR).ulozit, { hodiny: h.cas })
    expect([o.poslednyKrok(), o.stav().poslednyKrok]).toEqual([null, null])
    ok(o.vykonaj(mnozstvo(o, r(28), '3')))
    const prvy = o.poslednyKrok()
    expect(prvy).not.toBeNull()
    ok(o.vykonaj(zapisBunku(o.stav().rozpocet, S, 'mk:m', '21'), { znacka: 'mk' }))
    const druhy = o.poslednyKrok()
    expect(druhy).not.toBe(prvy)
    // posuvník v tom istom kroku – id ostane, snímka ho má tiež
    h.posun(300)
    ok(o.vykonaj(zapisBunku(o.stav().rozpocet, S, 'mk:m', '22'), { znacka: 'mk' }))
    expect([o.poslednyKrok(), o.stav().poslednyKrok]).toEqual([druhy, druhy])
    // dávka bez zmeny krok nepridá
    ok(o.vykonaj([]))
    expect(o.poslednyKrok()).toBe(druhy)
    // Späť = navrchu predchádzajúci krok, Znova ho vráti s tým istým id
    ok(o.spat())
    expect(o.poslednyKrok()).toBe(prvy)
    ok(o.znova())
    expect(o.poslednyKrok()).toBe(druhy)
    ok(o.spat())
    ok(o.spat())
    expect(o.poslednyKrok()).toBeNull()
    // nový krok po Späť má nové id (nie id vráteného kroku)
    ok(o.vykonaj(mnozstvo(o, r(28), '4')))
    const treti = o.poslednyKrok()
    expect([treti === prvy, treti === druhy]).toEqual([false, false])
    o.nahradStav({ rozpocet: VZOR, verziaRozpoctuId: 'v2', verzie: verzieRozpoctu(VZOR) })
    expect(o.poslednyKrok()).toBeNull()
  })
})

describe('ukladanie', () => {
  it('dávky idú v poradí, naraz letí jedna, s očakávanými verziami; po úspechu sa verzie aktualizujú', async () => {
    const t = rucnyTransport()
    const o = obchod(M, t.ulozit)
    ok(o.vykonaj(mnozstvo(o, 'p1', '3')))
    ok(o.vykonaj(mnozstvo(o, 'x1', '4')))
    ok(o.vykonaj(mnozstvo(o, 'p2', '5')))
    expect(t.volania).toHaveLength(1)
    expect(o.stav().ukladanie).toEqual({ stav: 'uklada', cakajuce: 3, zmeny: 3, sprava: TEXTY.uklada })
    expect(t.volania[0]?.davka).toEqual({
      id: 'd1',
      verziaRozpoctuId: 'v1',
      operacie: mnozstvo(o, 'p1', '3'),
      ocakavaneVerzie: { 'polozka:p1': 1 },
      zdroj: 'rucne',
      spatZnova: null,
      navrhId: null,
    })
    t.volania[0]?.vyries({ ok: true, verzie: { 'polozka:p1': 2 } })
    await dobehni()
    expect(t.volania.map((v) => v.davka.id)).toEqual(['d1', 'd2'])
    t.volania[1]?.vyries({ ok: true, verzie: { 'polozka:x1': 2 } })
    await dobehni()
    t.volania[2]?.vyries({ ok: true, verzie: { 'polozka:p2': 2 } })
    await o.cakajNaUlozenie()
    expect(o.stav().ukladanie).toEqual({ stav: 'ulozene', cakajuce: 0, zmeny: 0, sprava: TEXTY.ulozene })
    ok(o.vykonaj(mnozstvo(o, 'p1', '6')))
    expect(t.volania[3]?.davka.ocakavaneVerzie).toEqual({ 'polozka:p1': 2 })
  })

  it('rýchle zmeny tej istej bunky sa pred odoslaním zlúčia do jednej dávky', async () => {
    const server = simulovanyServer(M)
    const o = obchod(M, server.ulozit)
    for (const q of ['1', '2', '3', '4']) ok(o.vykonaj(mnozstvo(o, 'p1', q)))
    await o.cakajNaUlozenie()
    expect(server.prijate.map((d) => d.operacie)).toEqual([mnozstvo(o, 'p1', '1'), mnozstvo(o, 'p1', '4')])
    expect(pol(server.stav().rozpocet, 'p1')?.mnozstvo).toBe('4')
    expect(o.stav().historia.spat).toBe(4)
  })

  it('nová entita: očakávaná verzia null, po uložení verzia zo servera; odstránená entita verziu stratí', async () => {
    const server = simulovanyServer(M)
    const o = obchod(M, server.ulozit)
    ok(o.vykonaj([{ typ: 'polozka.pridaj', modul: 'm1', sekciaId: 's3', polozka: novaPolozka('n1', { predmet: 'Nová' }) }]))
    await o.cakajNaUlozenie()
    ok(o.vykonaj(mnozstvo(o, 'n1', '2')))
    await o.cakajNaUlozenie()
    ok(o.spat())
    ok(o.spat())
    await o.cakajNaUlozenie()
    ok(o.znova())
    await o.cakajNaUlozenie()
    expect(server.prijate.map((d) => [d.spatZnova, d.ocakavaneVerzie])).toEqual([
      [null, { 'polozka:n1': null }],
      [null, { 'polozka:n1': 1 }],
      ['spat', { 'polozka:n1': 2 }],
      ['spat', { 'polozka:n1': 3 }],
      ['znova', { 'polozka:n1': null }],
    ])
    expect(server.stav().rozpocet).toEqual(o.stav().rozpocet)
  })

  it('chyba siete: stav „chyba“, dávka ostane vo fronte a opakuje sa s tým istým id; do odoslanej dávky sa nezlučuje', async () => {
    const server = simulovanyServer(M)
    const o = obchod(M, server.ulozit)
    server.vypadok(2)
    ok(o.vykonaj(mnozstvo(o, 'p1', '3')))
    await o.cakajNaUlozenie()
    expect(o.stav().ukladanie).toEqual({ stav: 'chyba', cakajuce: 1, zmeny: 1, sprava: TEXTY.chyba })
    // v stave chyby čakanie skončí hneď
    await o.cakajNaUlozenie()
    // nová zmena tej istej bunky: nová dávka (prvá už odišla) a zároveň nový pokus o prvú
    ok(o.vykonaj(mnozstvo(o, 'p1', '4')))
    await o.cakajNaUlozenie()
    expect(o.stav().ukladanie.cakajuce).toBe(2)
    o.zopakujUlozenie()
    await o.cakajNaUlozenie()
    expect(o.stav().ukladanie).toEqual({ stav: 'ulozene', cakajuce: 0, zmeny: 0, sprava: TEXTY.ulozene })
    expect(server.prijate.map((d) => d.id)).toEqual(['d1', 'd1', 'd1', 'd2'])
    expect(pol(server.stav().rozpocet, 'p1')?.mnozstvo).toBe('4')
  })

  it('opakovanie dávky, ktorú server už uložil (stratená odpoveď), je idempotentné', async () => {
    const t = rucnyTransport()
    const o = obchod(M, t.ulozit)
    ok(o.vykonaj(mnozstvo(o, 'p1', '3')))
    t.volania[0]?.zlyhaj(new Error('timeout'))
    await dobehni()
    o.zopakujUlozenie()
    expect(t.volania.map((v) => v.davka.id)).toEqual(['d1', 'd1'])
    t.volania[1]?.vyries({ ok: true, verzie: { 'polozka:p1': 2 } })
    await o.cakajNaUlozenie()
    expect(o.stav().ukladanie.stav).toBe('ulozene')
    // zopakovanie bez čakajúcich dávok nič nepošle
    o.zopakujUlozenie()
    expect(t.volania).toHaveLength(2)
  })

  it('konflikt: prevezme stav servera, zahodí dávku aj neuložené zmeny tej entity, vyčistí neplatnú históriu', async () => {
    const server = simulovanyServer(M)
    const o = obchod(M, server.ulozit)
    ok(o.vykonaj(mnozstvo(o, 'p2', '7')))
    await o.cakajNaUlozenie()
    // iný používateľ zmení p1
    server.inyPouzivatel([{ typ: 'polozka.uprav', modul: 'm1', id: 'p1', zmeny: { predmet: 'Zmenil iný' } }])
    ok(o.vykonaj(mnozstvo(o, 'p1', '5')))
    ok(o.vykonaj(mnozstvo(o, 'x1', '9')))
    ok(o.vykonaj([{ typ: 'polozka.uprav', modul: 'm1', id: 'p1', zmeny: { mj: 'm2' } }]))
    await o.cakajNaUlozenie()
    const s = o.stav()
    expect(pol(s.rozpocet, 'p1')).toMatchObject({ predmet: 'Zmenil iný', mnozstvo: '2', mj: 'ks' })
    expect(pol(s.rozpocet, 'x1')?.mnozstvo).toBe('9')
    expect(pol(s.rozpocet, 'p2')?.mnozstvo).toBe('7')
    expect(s.hlaska).toEqual({
      druh: 'konflikt',
      text: 'Položku „Zmenil iný“ medzitým zmenil používateľ Eva Nováková 11. 11. 2026 o 22:05. Zobrazuje sa aktuálny stav, vaša posledná zmena sa neuložila. Ak ju ešte chcete, spravte ju znova.',
      entita: 'polozka:p1',
      kto: 'Eva Nováková',
      kedy: '2026-11-11T21:05:00Z',
    })
    expect(s.ukladanie).toEqual({ stav: 'konflikt', cakajuce: 0, zmeny: 0, sprava: s.hlaska?.text })
    // história: kroky p2 a x1 ostali, kroky p1 zmizli
    expect(s.historia).toEqual({ spat: 2, znova: 0 })
    expect(server.stav().rozpocet).toEqual(s.rozpocet)
    ok(o.spat())
    ok(o.spat())
    await o.cakajNaUlozenie()
    expect(server.stav().rozpocet).toEqual({
      ...M,
      moduly: M.moduly.map((m) => (m.kod === 'm1' ? { ...m, polozky: m.polozky.map((p) => (p.id === 'p1' ? { ...p, predmet: 'Zmenil iný' } : p)) } : m)),
    })
    // ďalšia zmena zruší stav konfliktu aj hlášku – oznam pri lište platí, kým používateľ niečo nezmení (kolo k23 a-A3);
    // inak ju zavrie UI
    ok(o.vykonaj(mnozstvo(o, 'p2', '8')))
    await o.cakajNaUlozenie()
    expect([o.stav().ukladanie.stav, o.stav().hlaska]).toEqual(['ulozene', null])
    o.zavriHlasku()
    expect(o.stav().hlaska).toBeNull()
  })

  it('konflikt: čakajúca dávka, ktorá sa po prevzatí stavu nedá aplikovať, sa zahodí', async () => {
    const t = rucnyTransport()
    const o = obchod(M, t.ulozit)
    ok(o.vykonaj(mnozstvo(o, 'x1', '9')))
    ok(o.vykonaj([{ typ: 'polozka.uprav', modul: 'm1', id: 'q1', zmeny: { mj: 'bm' } }]))
    // server: niekto odstránil q1 (iná verzia) a zmenil x1
    const bezQ1 = aplikujIsto(M, [
      { typ: 'polozka.odstran', modul: 'm1', id: 'q1' },
      { typ: 'polozka.uprav', modul: 'm2', id: 'x1', zmeny: { mnozstvo: '1' } },
    ])
    const verzie = verzieRozpoctu(bezQ1)
    verzie['polozka:x1'] = 2
    t.volania[0]?.vyries({ ok: false, dovod: 'konflikt', entita: 'polozka:x1', kto: 'Eva', kedy: 'neplatné', aktualnyStav: { rozpocet: bezQ1, verzie } })
    await o.cakajNaUlozenie()
    expect(o.stav().rozpocet).toBe(bezQ1)
    expect(o.stav().hlaska?.text).toBe('Položku „X1“ medzitým zmenil používateľ Eva. Zobrazuje sa aktuálny stav, vaša posledná zmena sa neuložila. Ak ju ešte chcete, spravte ju znova.')
    expect(o.stav().historia).toEqual({ spat: 0, znova: 0 })
    expect(t.volania).toHaveLength(1)
  })

  it('konflikt: krok, ktorý sa už nedá vrátiť, ohlási hlášku a zmizne z histórie', async () => {
    const server = simulovanyServer(M)
    const o = obchod(M, server.ulozit)
    ok(o.vykonaj([{ typ: 'polozka.presun', modul: 'm1', id: 'p2', sekciaId: 's2' }]))
    await o.cakajNaUlozenie()
    // iný používateľ odstráni p1 (predchodcu p2 v pôvodnej sekcii) a zmení x1
    server.inyPouzivatel([
      { typ: 'polozka.odstran', modul: 'm1', id: 'p1' },
      { typ: 'polozka.uprav', modul: 'm2', id: 'x1', zmeny: { mj: 'm2' } },
    ])
    ok(o.vykonaj(mnozstvo(o, 'x1', '3')))
    await o.cakajNaUlozenie()
    expect(o.stav().historia.spat).toBe(1)
    expect(o.spat()).toEqual({ ok: false, chyba: TEXTY.krokNeplatny })
    expect(o.stav().hlaska).toEqual({ druh: 'chyba', text: TEXTY.krokNeplatny })
    expect(o.stav().historia.spat).toBe(0)
  })

  it('zamknutá verzia: zmeny sa vrátia, front a história sa vyprázdnia, ďalšie úpravy sa odmietnu', async () => {
    const t = rucnyTransport()
    const o = obchod(M, t.ulozit)
    ok(o.vykonaj(mnozstvo(o, 'p1', '3')))
    ok(o.vykonaj(mnozstvo(o, 'x1', '4')))
    t.volania[0]?.vyries({ ok: false, dovod: 'zamknute', sprava: 'Verzia 1 bola odoslaná klientovi.' })
    await o.cakajNaUlozenie()
    const s = o.stav()
    expect(s.rozpocet).toBe(M)
    expect([s.rezim, s.ukladanie, s.historia]).toEqual(['zamknute', { stav: 'zamknute', cakajuce: 0, zmeny: 0, sprava: TEXTY.zamknute }, { spat: 0, znova: 0 }])
    expect(s.hlaska).toEqual({ druh: 'zamietnute', text: 'Verzia 1 bola odoslaná klientovi.', dovod: 'zamknute' })
    expect(o.vykonaj(mnozstvo(o, 'p1', '5'))).toEqual({ ok: false, chyba: TEXTY.zamknute })
    expect(o.spat()).toEqual({ ok: false, chyba: TEXTY.zamknute })
    expect(t.volania).toHaveLength(1)
  })

  it('bez práva meniť (rola): odpoveď „pristup“ aj počiatočný režim iba na čítanie', async () => {
    const server = simulovanyServer(M)
    server.nastavOdpoved({ ok: false, dovod: 'pristup', sprava: 'Rola Len na čítanie nemôže meniť rozpočet.' })
    const o = obchod(M, server.ulozit)
    ok(o.vykonaj(mnozstvo(o, 'p1', '3')))
    await o.cakajNaUlozenie()
    expect([o.stav().rezim, o.stav().ukladanie.stav, o.stav().rozpocet]).toEqual(['iba-citanie', 'iba-citanie', M])
    const citanie = obchod(M, server.ulozit, { rezim: 'iba-citanie' })
    expect(citanie.stav().ukladanie).toEqual({ stav: 'iba-citanie', cakajuce: 0, zmeny: 0, sprava: TEXTY.ibaCitanie })
    expect(citanie.vykonaj(mnozstvo(citanie, 'p1', '3'))).toEqual({ ok: false, chyba: TEXTY.ibaCitanie })
    await citanie.cakajNaUlozenie()
  })

  it('staršia verzia zákazky (prezeranie): iba na čítanie s vlastným textom, Späť nič nevráti', () => {
    const server = simulovanyServer(M)
    const stara = obchod(M, server.ulozit, { rezim: 'stara' })
    expect(stara.stav().ukladanie).toEqual({ stav: 'stara', cakajuce: 0, zmeny: 0, sprava: TEXTY.stara })
    expect(stara.vykonaj(mnozstvo(stara, 'p1', '3'))).toEqual({ ok: false, chyba: TEXTY.stara })
    expect(stara.spat()).toEqual({ ok: false, chyba: TEXTY.stara })
    expect(server.prijate).toHaveLength(0)
  })

  it('neplatná dávka (server ju odmietne): zmena sa vráti, krok zmizne, ostatné čakajúce sa uložia', async () => {
    const t = rucnyTransport()
    const o = obchod(M, t.ulozit)
    ok(o.vykonaj(mnozstvo(o, 'p1', '3')))
    ok(o.vykonaj(mnozstvo(o, 'x1', '4')))
    t.volania[0]?.vyries({ ok: false, dovod: 'neplatne', sprava: 'Množstvo je mimo povoleného rozsahu.' })
    await dobehni()
    expect(pol(o.stav().rozpocet, 'p1')?.mnozstvo).toBe('2')
    expect(pol(o.stav().rozpocet, 'x1')?.mnozstvo).toBe('4')
    expect(o.stav().hlaska).toEqual({ druh: 'zamietnute', text: 'Množstvo je mimo povoleného rozsahu.', dovod: 'neplatne' })
    expect(o.stav().historia.spat).toBe(1)
    expect(t.volania.map((v) => v.davka.id)).toEqual(['d1', 'd2'])
    t.volania[1]?.vyries({ ok: true, verzie: { 'polozka:x1': 2 } })
    await o.cakajNaUlozenie()
    expect(o.stav().ukladanie.stav).toBe('ulozene')
  })

  it('nahradenie stavu zahodí históriu, front a návrhy; neskorá odpoveď na starú požiadavku sa ignoruje', async () => {
    const t = rucnyTransport()
    const o = obchod(M, t.ulozit)
    ok(o.vykonaj(mnozstvo(o, 'p1', '3')))
    ok(o.pridajNavrh({ id: 'n1', zdroj: 'ai', nazov: 'Cena', operacie: mnozstvo(o, 'p2', '1') }))
    o.nahradStav({ rozpocet: VZOR, verziaRozpoctuId: 'v2', verzie: verzieRozpoctu(VZOR) })
    t.volania[0]?.zlyhaj(new Error('neskoro'))
    await dobehni()
    expect([o.stav().rozpocet, o.stav().historia, o.stav().ukladanie.stav, o.stav().navrhy]).toEqual([VZOR, { spat: 0, znova: 0 }, 'ulozene', []])
    ok(o.vykonaj(zapisBunku(VZOR, S, 'mk:m', '25')))
    t.volania[0]?.vyries({ ok: true, verzie: {} })
    await dobehni()
    expect(t.volania.map((v) => v.davka.verziaRozpoctuId)).toEqual(['v1', 'v2'])
    t.volania[1]?.vyries({ ok: true, verzie: { [`modul:${S}`]: 2 } })
    await o.cakajNaUlozenie()
    expect(o.stav().ukladanie.stav).toBe('ulozene')
  })

  it('neskorá úspešná odpoveď po nahradení stavu sa ignoruje', async () => {
    const t = rucnyTransport()
    const o = obchod(M, t.ulozit)
    ok(o.vykonaj(mnozstvo(o, 'p1', '3')))
    o.nahradStav({ rozpocet: M, verziaRozpoctuId: 'v1', verzie: verzieRozpoctu(M), rezim: 'zamknute' })
    t.volania[0]?.vyries({ ok: true, verzie: { 'polozka:p1': 2 } })
    await dobehni()
    expect([o.stav().rozpocet, o.stav().rezim, o.stav().ukladanie.cakajuce]).toEqual([M, 'zamknute', 0])
    expect(t.volania).toHaveLength(1)
  })

  it('aplikujIsto: chybná potvrdená dávka je vnútorná chyba', () => {
    expect(() => aplikujIsto(M, [{ typ: 'polozka.odstran', modul: 'm1', id: 'nie' }])).toThrow('Obchod: potvrdená dávka sa nedá aplikovať')
  })
})

describe('návrhy (AI, príkaz, plán sprievodcu)', () => {
  it('návrh ceny: rozdiel +126,00 €, prijatie = dávka so zdrojom AI a id návrhu, jedno Späť', async () => {
    const server = simulovanyServer(VZOR)
    const o = obchod(VZOR, server.ulozit)
    ok(o.pridajNavrh({ id: 'ai-1', zdroj: 'ai', nazov: 'Cena r39', operacie: doplnCenu(VZOR, S, r(39), '35') }))
    const n = o.stav().navrhy[0]
    expect([n?.entity, n?.rozdiel?.moduly[0]?.rozdiel.predaj, n?.chyba]).toEqual([[`polozka:${r(39)}`], '126.00', null])
    ok(o.prijmiNavrh('ai-1'))
    expect([o.stav().navrhy, predajStavby(o)]).toEqual([[], '9019.58'])
    ok(o.spat())
    expect(predajStavby(o)).toBe('8893.58')
    await o.cakajNaUlozenie()
    expect(server.prijate.map((d) => [d.zdroj, d.navrhId, d.spatZnova])).toEqual([
      ['ai', 'ai-1', null],
      ['rucne', null, 'spat'],
    ])
  })

  it('plán sprievodcu: veľa operácií = jedna dávka a jedno Späť', () => {
    const o = obchod(VZOR, simulovanyServer(VZOR).ulozit)
    const plan: Operacia[] = [
      { typ: 'modul.uprav', modul: 'klimatizacie', zmeny: { zapnuty: false } },
      { typ: 'vymera.uprav', kod: 'steny', zmeny: { hodnota: '80' } },
      { typ: 'vymera.pridaj', vymera: { kod: 'kupelna', nazov: 'Kúpeľňa', mj: 'm2', hodnota: '6', vyraz: null } },
      { typ: 'polozka.pridaj', modul: S, sekciaId: `${S}-s5`, polozka: novaPolozka('h1', { predmet: 'Hydroizolácia sprchového kúta', mj: 'm2', vazba: 'kupelna' }) },
    ]
    ok(o.pridajNavrh({ id: 'plan', zdroj: 'ai', nazov: 'AI plán', operacie: plan }))
    ok(o.prijmiNavrh('plan'))
    expect(o.stav().historia.spat).toBe(1)
    ok(o.spat())
    expect(o.stav().rozpocet).toEqual(VZOR)
  })

  it('„Prijať všetky“: návrhy so značkou = jeden krok Späť, ale každý vlastnou dávkou so svojím id', async () => {
    const server = simulovanyServer(VZOR)
    const o = obchod(VZOR, server.ulozit)
    ok(o.pridajNavrh({ id: 'c39', zdroj: 'ai', nazov: 'r39', operacie: doplnCenu(VZOR, S, r(39), '35') }))
    ok(o.pridajNavrh({ id: 'c40', zdroj: 'ai', nazov: 'r40', operacie: doplnCenu(VZOR, S, r(40), '12') }))
    ok(o.prijmiNavrh('c39', { znacka: 'vsetky-1' }))
    ok(o.prijmiNavrh('c40', { znacka: 'vsetky-1' }))
    expect([o.stav().navrhy, o.stav().historia.spat, predajStavby(o)]).toEqual([[], 1, '9062.78'])
    await o.cakajNaUlozenie()
    expect(server.prijate.map((d) => [d.zdroj, d.navrhId])).toEqual([
      ['ai', 'c39'],
      ['ai', 'c40'],
    ])
    ok(o.spat())
    expect(predajStavby(o)).toBe('8893.58')
  })

  it('zamietnutie, neznámy návrh, chybný návrh, návrh, ktorý prestal platiť', () => {
    const o = obchod(M, simulovanyServer(M).ulozit)
    expect(o.pridajNavrh({ id: 'zly', zdroj: 'ai', nazov: 'x', operacie: [{ typ: 'polozka.odstran', modul: 'm1', id: 'nie' }] })).toEqual({
      ok: false,
      chyba: 'Operácia 1 z 1 (polozka.odstran): Položka „nie“ v module „m1“ neexistuje.',
    })
    ok(o.pridajNavrh({ id: 'a', zdroj: 'ai', nazov: 'Cena p2', operacie: [{ typ: 'polozka.uprav', modul: 'm1', id: 'p2', zmeny: { nakupMj: '3' } }] }))
    ok(o.pridajNavrh({ id: 'b', zdroj: 'rucne', nazov: 'Prirážka', operacie: [{ typ: 'modul.uprav', modul: 'm1', zmeny: { prirazka: '0.3' } }] }))
    // ten istý id nahradí návrh
    ok(o.pridajNavrh({ id: 'b', zdroj: 'rucne', nazov: 'Prirážka 25 %', operacie: [{ typ: 'modul.uprav', modul: 'm1', zmeny: { prirazka: '0.25' } }] }))
    expect(o.stav().navrhy.map((n) => n.nazov)).toEqual(['Cena p2', 'Prirážka 25 %'])
    o.zamietniNavrh('b')
    expect(o.prijmiNavrh('b')).toEqual({ ok: false, chyba: TEXTY.navrhNeexistuje })
    // položka návrhu zmizne → návrh má chybu a nedá sa prijať
    ok(o.vykonaj([{ typ: 'polozka.odstran', modul: 'm1', id: 'p2' }]))
    expect(o.stav().navrhy[0]).toMatchObject({ id: 'a', rozdiel: null, chyba: 'Položka „p2“ v module „m1“ neexistuje.' })
    expect(o.prijmiNavrh('a').ok).toBe(false)
    expect(o.stav().navrhy.map((n) => n.id)).toEqual(['a'])
    // po Späť je návrh znova platný
    ok(o.spat())
    expect(o.stav().navrhy[0]?.chyba).toBeNull()
    // návrh, ktorý už nič nemení
    ok(o.vykonaj([{ typ: 'polozka.uprav', modul: 'm1', id: 'p2', zmeny: { nakupMj: '3' } }]))
    const pred = o.stav().historia.spat
    ok(o.prijmiNavrh('a'))
    expect([o.stav().navrhy, o.stav().historia.spat]).toEqual([[], pred])
  })
})

describe('snímka stavu, prihlásenie a lenivý výpočet', () => {
  it('stabilná snímka a jej časti, posluchači a odhlásenie', async () => {
    const o = obchod(M, simulovanyServer(M).ulozit)
    const s0 = o.stav()
    expect(o.stav()).toBe(s0)
    let pocet = 0
    const odhlas = o.prihlas(() => pocet++)
    ok(o.vykonaj(mnozstvo(o, 'p1', '3')))
    await o.cakajNaUlozenie()
    const s1 = o.stav()
    expect(s1).not.toBe(s0)
    expect(pocet).toBeGreaterThanOrEqual(2)
    ok(o.pridajNavrh({ id: 'n', zdroj: 'ai', nazov: 'x', operacie: mnozstvo(o, 'p1', '4') }))
    const s2 = o.stav()
    expect([s2.historia, s2.ukladanie]).toEqual([s1.historia, s1.ukladanie])
    expect(s2.historia).toBe(s1.historia)
    expect(s2.ukladanie).toBe(s1.ukladanie)
    odhlas()
    const predOdhlasenim = pocet
    o.zamietniNavrh('n')
    expect(pocet).toBe(predOdhlasenim)
  })

  it('výsledok sa počíta až pri čítaní; po zmene jednej bunky sa prepočíta iba jej modul', () => {
    const prepocitane: string[] = []
    const o = obchod(VZOR, simulovanyServer(VZOR).ulozit, { vypocitaj: vytvorVypocet(null, (kod) => prepocitane.push(kod)) })
    expect(prepocitane).toEqual([])
    expect(o.stav().vysledok.predaj.zaokruhlene).toBe('66131.21')
    expect(prepocitane).toHaveLength(18)
    prepocitane.length = 0
    ok(o.vykonaj(zapisBunku(VZOR, 'dvere', 'mk:m', '30')))
    expect(prepocitane).toEqual([])
    expect(o.vysledokModulu('dvere')?.prirazkaModulu).toBe('0.3')
    expect(prepocitane).toEqual(['dvere'])
    // výsledok je rovnaký ako úplný výpočet enginu
    expect(o.stav().vysledok).toEqual(vypocitajZakazku(o.stav().rozpocet))
    // zmena výmery: prepočíta sa iba modul s väzbami (Stavba)
    prepocitane.length = 0
    ok(o.vykonaj(zapisBunku(o.stav().rozpocet, S, 'v:steny', '80')))
    expect(predajStavby(o)).not.toBe('8893.58')
    expect(prepocitane).toEqual([S])
    // sadzba DPH zmení všetky moduly
    prepocitane.length = 0
    ok(o.vykonaj([{ typ: 'rozpocet.uprav', zmeny: { sadzbaDph: '0.2' } }]))
    void o.stav().vysledok
    expect(prepocitane).toHaveLength(18)
    expect(o.stav().vysledok).toEqual(vypocitajZakazku(o.stav().rozpocet))
  })

  it('minimálna prirážka z možností ide do enginu; predvolené hodiny a id', async () => {
    const prijate: Davka[] = []
    const o = vytvorObchod(
      { rozpocet: M, verziaRozpoctuId: 'v', verzie: verzieRozpoctu(M) },
      {
        ulozit: async (d) => {
          prijate.push(d)
          return { ok: true, verzie: {} }
        },
        minimalnaPrirazka: '0.5',
      },
    )
    expect((o.stav().vysledok.moduly.m1 as { upozornenia: { kod: string }[] }).upozornenia.map((u) => u.kod)).toContain('prirazkaModuluPodMinimom')
    ok(o.vykonaj(mnozstvo(o, 'p1', '3')))
    await o.cakajNaUlozenie()
    expect(prijate[0]?.id).toMatch(/^[0-9a-f-]{36}$/)
  })

  it('platiteľ DPH (kolo k10): z možností do enginu, zmena prepočíta súčty v tom istom obchode – história a návrhy ostanú', () => {
    const prepocitane: string[] = []
    const o = obchod(VZOR, simulovanyServer(VZOR).ulozit, { vypocitaj: vytvorVypocet(null, (kod) => prepocitane.push(kod)), platitelDph: false })
    expect(o.stav().vysledok).toEqual(vypocitajZakazku(VZOR, { platitelDph: false }))
    expect([o.stav().vysledok.platitelDph, o.stav().vysledok.dph.sDph]).toEqual([false, '66131.21'])
    ok(o.vykonaj(zapisBunku(VZOR, 'dvere', 'mk:m', '30')))
    const prva = VZOR.moduly.find((m) => m.kod === S)?.polozky[0]?.id as string
    ok(o.pridajNavrh({ id: 'n', zdroj: 'ai', nazov: 'Cieľ', operacie: mnozstvo(o, prva, '9') }))
    let pocet = 0
    o.prihlas(() => pocet++)
    // rovnaká hodnota nič nezmení (ani poslucháčov nezavolá)
    o.nastavPlatitelaDph(false)
    expect(pocet).toBe(0)
    const pred = o.stav()
    prepocitane.length = 0
    o.nastavPlatitelaDph(true)
    expect(pocet).toBe(1)
    expect(o.stav()).not.toBe(pred)
    expect(o.stav().rozpocet).toBe(pred.rozpocet)
    expect(o.stav().historia).toEqual({ spat: 1, znova: 0 })
    expect(o.stav().vysledok).toEqual(vypocitajZakazku(o.stav().rozpocet))
    // sadzba sa zmenila → prepočítajú sa všetky moduly (podpis obsahuje sadzbu)
    expect(new Set(prepocitane).size).toBe(18)
    expect(o.stav().navrhy[0]?.rozdiel?.zakazka.sDph.pred).toBe(o.stav().vysledok.dph.sDph)
    // späť na neplatiteľa: zapamätaný výsledok pre rozpočet sa neprevezme so starým platiteľom
    o.nastavPlatitelaDph(false)
    expect(o.stav().vysledok.dph.dph).toBe('0.00')
    expect(o.stav().navrhy[0]?.rozdiel?.zakazka.sDph.pred).toBe(o.stav().vysledok.dph.zaklad)
  })

  it('výmera bez hodnoty a väzba na neexistujúcu výmeru: podpis modulu zachytí zmenu', () => {
    const prepocitane: string[] = []
    const vypocitaj = vytvorVypocet(null, (kod) => prepocitane.push(kod))
    const zla = aplikujIsto(M, [{ typ: 'polozka.uprav', modul: 'm2', id: 'x1', zmeny: { vazba: 'a' } }])
    const zla2 = { ...zla, vymery: zla.vymery.filter((v) => v.kod !== 'a') }
    expect(vypocitaj(zla2).moduly.m2?.polozky.x1?.chybaVazby?.kod).toBe('vazbaNeexistuje')
    const opat = aplikujIsto(zla2, [{ typ: 'vymera.pridaj', vymera: { kod: 'a', nazov: 'A', mj: 'm2', hodnota: null, vyraz: null } }])
    prepocitane.length = 0
    expect(vypocitaj(opat).moduly.m2?.polozky.x1?.bezMnozstva).toBe(true)
    expect(prepocitane.sort()).toEqual(['m1', 'm2'])
    expect((opat.moduly[1] as Modul).polozky[0]?.vazba).toBe('a')
  })
})

describe('doplnenie dávky (závislé konfigurátory, docs/KONFIGURATOR-MATERIAL.md §4.2)', () => {
  /** hák: zmena zapnutia modulu m2 pripojí úpravu riadku p1 (ako zosúladenie závislého konfigurátora) */
  function hak() {
    const volania: Operacia[][] = []
    const fn = (_r: Rozpocet, ops: readonly Operacia[]): Operacia[] => {
      volania.push([...ops])
      return ops.some((x) => x.typ === 'modul.uprav') ? [...ops, { typ: 'polozka.uprav', modul: 'm1', id: 'p1', zmeny: { mnozstvo: '7' } }] : [...ops]
    }
    return { fn, volania }
  }
  const vypni: Operacia[] = [{ typ: 'modul.uprav', modul: 'm2', zmeny: { zapnuty: false } }]

  it('pri modul.uprav doplní dávku: jeden krok Vrátiť, jedna dávka na server; Späť a Znova hák nevolajú', async () => {
    const server = simulovanyServer(M)
    const h = hak()
    const o = obchod(M, server.ulozit, { doplnDavku: h.fn })
    ok(o.vykonaj(vypni))
    expect(pol(o.stav().rozpocet, 'p1')?.mnozstvo).toBe('7')
    expect(o.stav().rozpocet.moduly.find((m) => m.kod === 'm2')?.zapnuty).toBe(false)
    expect(o.stav().historia).toEqual({ spat: 1, znova: 0 })
    await dobehni()
    expect(server.prijate.map((d) => d.operacie.map((x) => x.typ))).toEqual([['modul.uprav', 'polozka.uprav']])
    ok(o.spat())
    expect(pol(o.stav().rozpocet, 'p1')?.mnozstvo).toBe('2')
    expect(o.stav().rozpocet.moduly.find((m) => m.kod === 'm2')?.zapnuty).toBe(true)
    ok(o.znova())
    expect(pol(o.stav().rozpocet, 'p1')?.mnozstvo).toBe('7')
    expect(h.volania).toHaveLength(1)
    // iná zmena prejde hákom bez doplnenia
    ok(o.vykonaj(mnozstvo(o, 'p2', '3')))
    expect(h.volania).toHaveLength(2)
    await dobehni()
    expect(server.prijate.at(-1)?.operacie).toEqual(mnozstvo(o, 'p2', '3'))
  })

  it('prijatie návrhu (navrhId) nesie presne operácie návrhu; hák sa dá vypnúť a zapnúť', async () => {
    const server = simulovanyServer(M)
    const h = hak()
    const o = obchod(M, server.ulozit)
    o.nastavDoplnenieDavky(h.fn)
    ok(o.pridajNavrh({ id: 'n1', zdroj: 'ai', nazov: 'Vypnúť', operacie: vypni }))
    ok(o.prijmiNavrh('n1'))
    expect(h.volania).toHaveLength(0)
    expect(pol(o.stav().rozpocet, 'p1')?.mnozstvo).toBe('2')
    await dobehni()
    expect(server.prijate[0]).toMatchObject({ navrhId: 'n1', operacie: vypni })
    o.nastavDoplnenieDavky(null)
    ok(o.vykonaj([{ typ: 'modul.uprav', modul: 'm2', zmeny: { zapnuty: true } }]))
    expect([h.volania.length, pol(o.stav().rozpocet, 'p1')?.mnozstvo]).toEqual([0, '2'])
    o.nastavDoplnenieDavky(h.fn)
    ok(o.vykonaj(vypni))
    expect([h.volania.length, pol(o.stav().rozpocet, 'p1')?.mnozstvo]).toEqual([1, '7'])
  })
})

describe('kolo k23 – bez signálu a dvaja naraz', () => {
  it('snímka nesie id verzie; „Neuložené (N)“ ráta zmeny aj Späť a Znova', async () => {
    const t = rucnyTransport()
    const o = obchod(M, t.ulozit)
    expect(o.stav().verziaRozpoctuId).toBe('v1')
    ok(o.vykonaj(mnozstvo(o, 'p1', '3')))
    ok(o.vykonaj(mnozstvo(o, 'x1', '4')))
    // rýchla ďalšia zmena tej istej bunky sa zlúči do čakajúcej dávky – ráta sa zmena, nie dávka
    ok(o.vykonaj(mnozstvo(o, 'x1', '5')))
    ok(o.spat())
    ok(o.znova())
    expect([o.stav().ukladanie.cakajuce, o.stav().ukladanie.zmeny]).toEqual([4, 5])
    t.volania[0]?.zlyhaj(new Error('offline'))
    await dobehni()
    expect(o.stav().ukladanie).toMatchObject({ stav: 'chyba', zmeny: 5 })
  })

  it('písanie do jedného poľa (rovnaká značka = jeden krok) je jedna zmena; čakajúca dávka bez nového kroku ráta aspoň 1', async () => {
    const t = rucnyTransport()
    const h = hodiny()
    const o = obchod(M, t.ulozit, { hodiny: h.cas })
    // prvý znak odíde hneď, ďalšie dva sa zlúčia do druhej dávky aj do toho istého kroku
    for (const q of ['1', '12', '123']) {
      ok(o.vykonaj(mnozstvo(o, 'p1', q), { znacka: 'pole' }))
      h.posun(100)
    }
    expect([o.stav().historia.spat, o.stav().ukladanie.cakajuce, o.stav().ukladanie.zmeny]).toEqual([1, 2, 1])
    t.volania[0]?.vyries({ ok: true, verzie: { 'polozka:p1': 2 } })
    await dobehni()
    // ostala druhá dávka bez nového kroku – stále „Neuložené (1)“
    expect([o.stav().ukladanie.cakajuce, o.stav().ukladanie.zmeny]).toEqual([1, 1])
    // nové pole = nová zmena aj v dávke, ktorá už čaká
    ok(o.vykonaj(mnozstvo(o, 'p1', '7')))
    expect(o.stav().ukladanie.zmeny).toBe(1)
    ok(o.vykonaj(mnozstvo(o, 'p1', '8')))
    expect(o.stav().ukladanie.zmeny).toBe(2)
  })

  it('oznam s Vrátiť patrí poslednému kroku; ďalšia zmena, Vrátiť aj Zavrieť ho zrušia', () => {
    const o = obchod(M, simulovanyServer(M).ulozit)
    o.ohlas('Bez kroku.')
    expect(o.stav().hlaska).toEqual({ druh: 'oznam', text: 'Bez kroku.', krok: null })
    ok(o.vykonaj([{ typ: 'modul.uprav', modul: 'm2', zmeny: { zapnuty: false } }]))
    o.ohlas('Vypnuté: Modul 2')
    expect(o.stav().hlaska).toEqual({ druh: 'oznam', text: 'Vypnuté: Modul 2', krok: o.poslednyKrok() })
    ok(o.spat())
    expect(o.stav().hlaska).toBeNull()
    ok(o.znova())
    o.ohlas('Znova vypnuté')
    ok(o.vykonaj(mnozstvo(o, 'p1', '3')))
    expect(o.stav().hlaska).toBeNull()
    o.ohlas('Iný oznam')
    o.zavriHlasku()
    expect(o.stav().hlaska).toBeNull()
  })

  it('Vrátiť a Znova pri konflikte povedia pravdu – „Vrátiť sa nedalo: …“', async () => {
    const server = simulovanyServer(M)
    const o = obchod(M, server.ulozit)
    ok(o.vykonaj(mnozstvo(o, 'p1', '3')))
    await o.cakajNaUlozenie()
    server.inyPouzivatel([{ typ: 'polozka.uprav', modul: 'm1', id: 'p1', zmeny: { mnozstvo: '9' } }])
    ok(o.spat())
    await o.cakajNaUlozenie()
    expect(o.stav().hlaska?.text).toBe('Vrátiť sa nedalo: položku „P1“ medzitým zmenil používateľ Eva Nováková 11. 11. 2026 o 22:05. Zobrazuje sa aktuálny stav.')
    expect(pol(o.stav().rozpocet, 'p1')?.mnozstvo).toBe('9')
    expect(o.stav().historia).toEqual({ spat: 0, znova: 0 })
    // Znova po zmene druhého
    ok(o.vykonaj(mnozstvo(o, 'x1', '5')))
    ok(o.spat())
    await o.cakajNaUlozenie()
    server.inyPouzivatel([{ typ: 'polozka.uprav', modul: 'm2', id: 'x1', zmeny: { mnozstvo: '8' } }])
    ok(o.znova())
    await o.cakajNaUlozenie()
    expect(o.stav().hlaska?.text).toMatch(/^Zopakovať sa nedalo: položku „X1“ medzitým zmenil používateľ Eva Nováková/)
  })

  it('čerstvý stav: rovnaké verzie nič nezmenia (tá istá snímka); zmena iného sa prevezme a história ostane, kým sa jej netýka', async () => {
    const server = simulovanyServer(M)
    const o = obchod(M, server.ulozit)
    ok(o.vykonaj(mnozstvo(o, 'p2', '7')))
    await o.cakajNaUlozenie()
    const pred = o.stav()
    expect(o.prevezmiStav(server.stav(), o.znacka(), 'Ján')).toBe('bez-zmeny')
    expect(o.stav()).toBe(pred)
    // iný zmení x1 (história sa ho netýka) – prevzaté bez hlášky, Vrátiť p2 ostáva
    server.inyPouzivatel([{ typ: 'polozka.uprav', modul: 'm2', id: 'x1', zmeny: { mnozstvo: '6' } }])
    expect(o.prevezmiStav(server.stav(), o.znacka(), 'Ján')).toBe('prevzate')
    expect(pol(o.stav().rozpocet, 'x1')?.mnozstvo).toBe('6')
    expect([o.stav().hlaska, o.stav().historia]).toEqual([null, { spat: 1, znova: 0 }])
    // ďalšia vlastná zmena ide s novou verziou x1 – bez konfliktu
    ok(o.vykonaj(mnozstvo(o, 'x1', '2')))
    await o.cakajNaUlozenie()
    expect([o.stav().ukladanie.stav, pol(server.stav().rozpocet, 'x1')?.mnozstvo]).toEqual(['ulozene', '2'])
  })

  it('čerstvý stav: zmena entity z histórie zahodí jej kroky a hláška to povie (s menom aj bez); Znova sa vyprázdni', async () => {
    const server = simulovanyServer(M)
    const o = obchod(M, server.ulozit)
    ok(o.vykonaj(mnozstvo(o, 'p1', '3')))
    ok(o.vykonaj(mnozstvo(o, 'x1', '4')))
    ok(o.vykonaj(mnozstvo(o, 'p1', '5')))
    ok(o.spat())
    await o.cakajNaUlozenie()
    server.inyPouzivatel([{ typ: 'polozka.uprav', modul: 'm1', id: 'p1', zmeny: { predmet: 'P1 iný' } }])
    expect(o.prevezmiStav(server.stav(), o.znacka(), 'Ján')).toBe('prevzate')
    expect(o.stav().hlaska).toEqual({
      druh: 'konflikt',
      text: 'Položku „P1 iný“ medzitým zmenil používateľ Ján. Zobrazuje sa aktuálny stav – vašu predošlú zmenu tam už Vrátiť nevráti.',
      entita: 'polozka:p1',
      kto: 'Ján',
    })
    expect(o.stav().historia).toEqual({ spat: 1, znova: 0 })
    expect(pol(o.stav().rozpocet, 'p1')).toMatchObject({ predmet: 'P1 iný', mnozstvo: '3' })
    // bez mena
    ok(o.vykonaj([{ typ: 'modul.uprav', modul: 'm2', zmeny: { prirazka: '0.3' } }]))
    await o.cakajNaUlozenie()
    server.inyPouzivatel([{ typ: 'modul.uprav', modul: 'm2', zmeny: { prirazka: '0.4' } }])
    o.prevezmiStav(server.stav(), o.znacka())
    expect(o.stav().hlaska?.text).toBe('Konfigurátor „Modul 2“ medzitým zmenil iný používateľ. Zobrazuje sa aktuálny stav – vašu predošlú zmenu tam už Vrátiť nevráti.')
  })

  it('čerstvý stav neskoro: zmena od žiadosti alebo čakajúce uloženie – nič sa neprevezme', async () => {
    const t = rucnyTransport()
    const o = obchod(M, t.ulozit)
    const znacka = o.znacka()
    const iny = aplikujIsto(M, [{ typ: 'polozka.uprav', modul: 'm2', id: 'x1', zmeny: { mnozstvo: '6' } }])
    const verzie = { ...verzieRozpoctu(iny), 'polozka:x1': 2 }
    ok(o.vykonaj(mnozstvo(o, 'p1', '3')))
    // čaká na uloženie
    expect(o.prevezmiStav({ rozpocet: iny, verzie }, o.znacka())).toBe('neskoro')
    t.volania[0]?.vyries({ ok: true, verzie: { 'polozka:p1': 2 } })
    await o.cakajNaUlozenie()
    // od žiadosti sa zmenil stav (uloženie)
    expect(o.prevezmiStav({ rozpocet: iny, verzie }, znacka)).toBe('neskoro')
    expect(pol(o.stav().rozpocet, 'x1')?.mnozstvo).toBe('2')
  })
})

describe('kolo k24 a-A3 – prihlásenie skončilo', () => {
  const NEPRIHLASENY = { ok: false as const, dovod: 'neprihlaseny' as const, sprava: 'Prihlásenie skončilo – prihláste sa znova.' }

  it('odpoveď „neprihlaseny“: nič sa nezahodí, stav „neprihlaseny“, ďalšie zmeny sa hromadia a pošle sa znova tá istá dávka', async () => {
    const t = rucnyTransport()
    const o = obchod(M, t.ulozit)
    ok(o.vykonaj(mnozstvo(o, 'p1', '3')))
    t.volania[0]?.vyries(NEPRIHLASENY)
    await dobehni()
    expect(o.stav().ukladanie).toEqual({ stav: 'neprihlaseny', cakajuce: 1, zmeny: 1, sprava: TEXTY.neprihlaseny })
    expect(pol(o.stav().rozpocet, 'p1')?.mnozstvo).toBe('3')
    expect(o.stav().historia.spat).toBe(1)
    expect(o.stav().hlaska).toBeNull()
    // čakanie na uloženie neviazne
    await o.cakajNaUlozenie()
    // ďalšia zmena: ostane v obchode a pokus pošle znova prvú dávku (rovnaké id)
    ok(o.vykonaj(mnozstvo(o, 'x1', '9')))
    expect(t.volania.map((v) => v.davka.id)).toEqual(['d1', 'd1'])
    // ani chyba siete počas toho nezmení stav na „bez pripojenia“ – prihlásiť sa treba aj tak
    t.volania[1]?.zlyhaj(new Error('offline'))
    await dobehni()
    expect(o.stav().ukladanie).toMatchObject({ stav: 'neprihlaseny', cakajuce: 2, zmeny: 2 })
    expect(pol(o.stav().rozpocet, 'x1')?.mnozstvo).toBe('9')
  })

  it('po prihlásení (zopakujUlozenie pri návrate do karty) sa uloží všetko, čo čakalo, v poradí', async () => {
    const server = simulovanyServer(M)
    let prihlaseny = false
    const ulozit: Ulozit = async (d) => (prihlaseny ? server.ulozit(d) : NEPRIHLASENY)
    const o = obchod(M, ulozit)
    ok(o.vykonaj(mnozstvo(o, 'p1', '3')))
    await o.cakajNaUlozenie()
    ok(o.vykonaj(mnozstvo(o, 'x1', '4')))
    await o.cakajNaUlozenie()
    expect(o.stav().ukladanie).toMatchObject({ stav: 'neprihlaseny', cakajuce: 2 })
    prihlaseny = true
    o.zopakujUlozenie()
    await o.cakajNaUlozenie()
    expect(o.stav().ukladanie).toEqual({ stav: 'ulozene', cakajuce: 0, zmeny: 0, sprava: TEXTY.ulozene })
    expect(server.prijate.map((d) => d.id)).toEqual(['d1', 'd2'])
    expect(pol(server.stav().rozpocet, 'p1')?.mnozstvo).toBe('3')
    expect(pol(server.stav().rozpocet, 'x1')?.mnozstvo).toBe('4')
  })

  it('po prihlásení inou rolou (iba na čítanie) platí odpoveď servera; nahradenie stavu „neprihlaseny“ zruší', async () => {
    const t = rucnyTransport()
    const o = obchod(M, t.ulozit)
    ok(o.vykonaj(mnozstvo(o, 'p1', '3')))
    t.volania[0]?.vyries(NEPRIHLASENY)
    await dobehni()
    o.zopakujUlozenie()
    t.volania[1]?.vyries({ ok: false, dovod: 'pristup', sprava: TEXTY.ibaCitanie })
    await dobehni()
    expect(o.stav().ukladanie.stav).toBe('iba-citanie')

    const t2 = rucnyTransport()
    const o2 = obchod(M, t2.ulozit)
    ok(o2.vykonaj(mnozstvo(o2, 'p1', '3')))
    t2.volania[0]?.vyries(NEPRIHLASENY)
    await dobehni()
    o2.nahradStav({ rozpocet: M, verziaRozpoctuId: 'v1', verzie: verzieRozpoctu(M) })
    expect(o2.stav().ukladanie).toEqual({ stav: 'ulozene', cakajuce: 0, zmeny: 0, sprava: TEXTY.ulozene })
  })
})
