/**
 * Skripty a materiál z prác (kolo k13, docs/KONFIGURATOR-MATERIAL.md §4.3, §9): krok `rychlyStart` v 02 preskočí
 * skupinu bez práce s dôvodom, rozvinie „Materiál ku všetkým prácam“ nad aktuálnymi prácami, zapnutie 01 krokom
 * `konfiguratory` prepočíta 02 v tej istej dávke; „Uložiť zákazku ako skript“ so skupinami 02 a „Uložiť ako skript –
 * nabudúce bez AI“ pri návrhu v 01, ktorý prepočítal riadky 02. Každá dávka prejde strážcom generovaných riadkov.
 */
import { describe, expect, it } from 'vitest'

import type { Rozpocet } from '@/lib/kalkulacia'
import type { Vyskyt } from '@/lib/kalkulacia/konfigurator/typy'
import { chybaStrazcu } from '@/lib/konfigurator/dynamicky/overenie'
import { pridajPrace } from '@/lib/konfigurator/dynamicky/prace'
import { doplnZavisle, operacieKonfiguratora } from '@/lib/konfigurator/dynamicky/zosuladenie'
import { aplikujDavku, type Operacia } from '@/lib/operacie'
import { DEFINICIA_01_ID } from '@/lib/testy/konfigurator'
import { DEFINICIA_02_ID, definicie0102, konfig01, konfig02, rozpocet0102, snimka02, vyskyt } from '@/lib/testy/material'

import type { KrokSkriptu } from './kroky'
import { spustiSkript, type KontextSpustenia } from './spustenie'
import { textDovodu, vetyVysledku } from './texty'
import { krokyZOperacii, skriptZoZakazky } from './zo-zakazky'

const DEF = definicie0102()
const AKTIVNE = { 'stavba-praca': DEFINICIA_01_ID, 'stavba-material': DEFINICIA_02_ID }
const bez = (t: string) => t.replace(/ /g, ' ')

let n = 0
const noveId = () => `00000000-0000-4000-8013-${String(++n).padStart(12, '0')}`

function aplikuj(r: Rozpocet, ops: readonly Operacia[]): Rozpocet {
  const v = aplikujDavku(r, ops)
  if (!v.ok) throw new Error(v.chyba.sprava)
  return v.rozpocet
}

function kontext(zmena: Partial<KontextSpustenia> = {}): KontextSpustenia {
  return {
    cenniky: {},
    zostavy: {},
    archivovane: new Set(),
    definicie: DEF,
    aktivneDefinicie: AKTIVNE,
    cenyDefinicii: { 'stavba-material': snimka02() },
    bezneVymery: [],
    noveId,
    ...zmena,
  }
}

const m = (r: Rozpocet, kod: string) => r.moduly.find((x) => x.kod === kod) as Rozpocet['moduly'][number]
const skupiny02 = (r: Rozpocet) => Object.entries(m(r, 'stavba-material').konfig?.dlazdice ?? {}).filter(([, s]) => s.zapnuta).map(([id]) => id)
const riadky02 = (r: Rozpocet) => m(r, 'stavba-material').polozky.filter((p) => p.konfigKluc !== null).map((p) => p.predmet)
const nazov = (r: Rozpocet) => (kod: string) => m(r, kod)?.nazov ?? kod

/** 01 s obkladom v kúpeľni a nivelizáciou v obývačke (zosúladené), 02 bez volieb. */
function s01(zmena: { k02?: ReturnType<typeof konfig02> | null; zapnuty01?: boolean } = {}): Rozpocet {
  const prace: Record<string, Vyskyt[]> = {
    obklad: [vyskyt('o1', { miestnosti: ['m5'] })],
    nivelizacia: [vyskyt('n1', { miestnosti: ['m1'], parametre: { hr: 'h3' } })],
  }
  const r0 = rozpocet0102()
  let r = aplikuj(r0, operacieKonfiguratora(r0, DEF, { modul: 'stavba-praca', konfig: konfig01(prace) }, noveId))
  if (zmena.k02) r = aplikuj(r, operacieKonfiguratora(r, DEF, { modul: 'stavba-material', konfig: zmena.k02 }, noveId))
  if (zmena.zapnuty01 === false) r = aplikuj(r, doplnZavisle(r, DEF, [{ typ: 'modul.uprav', modul: 'stavba-praca', zmeny: { zapnuty: false } }], noveId))
  return r
}

describe('krok rýchly štart v 02 (skript)', () => {
  it('skupina bez práce sa preskočí s dôvodom „práca v Stavbe – práca nie je“; ostatné sa pridajú s riadkami', () => {
    const r = s01()
    const kroky: KrokSkriptu[] = [
      {
        druh: 'rychlyStart',
        modul: 'stavba-material',
        nazov: 'Materiál',
        start: { druh: 'vyskyty', vyskyty: ['matObklad', 'matDlazba', 'matNivelizacia'].map((dlazdica) => ({ dlazdica, miestnosti: null, parametre: {}, mnozstvo: null })) },
      },
    ]
    const v = spustiSkript(r, kroky, kontext())
    const po = aplikuj(r, v.operacie)
    expect(skupiny02(po)).toEqual(['matNivelizacia', 'matObklad'])
    expect(riadky02(po)).toContain('Samonivelizačná hmota – nivelizácia')
    expect(v.preskocene).toEqual([{ dovod: 'bezPrace', nazov: 'Materiál na dlažbu', modul: 'stavba-material', zdroj: 'stavba-praca' }])
    expect(v.vyskyty).toEqual([{ modul: 'stavba-material', pocet: 2 }])
    expect(chybaStrazcu(r, po, DEF, AKTIVNE)).toBeNull()
    const vety = vetyVysledku(v, nazov(r), null)
    expect(vety.preskocene).toEqual(['Materiál na dlažbu – práca v Stavbe – práca nie je'])
    // kolo k21 C12: materiál k práci nie je „práca“
    expect(bez(vety.hlavna)).toBe('Zvolené 2 položky v Stavbe – materiál.')
  })

  it('„Materiál ku všetkým prácam“ sa rozvinie nad aktuálnymi prácami; skupina, ktorú zákazka má, ostane', () => {
    // 02 už má materiál na obklad s flexibilným lepidlom (vlastná voľba zákazky) – skript ho nezmení
    const r = s01({ k02: konfig02({ matObklad: [vyskyt('g-obklad', { parametre: { lepidlo: 'flex' } })] }) })
    const kroky: KrokSkriptu[] = [{ druh: 'rychlyStart', modul: 'stavba-material', nazov: 'Všetko', start: { druh: 'definicia', id: 'vsetko' } }]
    const v = spustiSkript(r, kroky, kontext())
    const po = aplikuj(r, v.operacie)
    expect(skupiny02(po)).toEqual(['matNivelizacia', 'matObklad'])
    expect(m(po, 'stavba-material').konfig?.dlazdice.matObklad?.vyskyty).toEqual([vyskyt('g-obklad', { parametre: { lepidlo: 'flex' } })])
    expect(v.preskocene).toEqual([{ dovod: 'materialUzPridany', nazov: 'Materiál na obklad stien', modul: 'stavba-material' }])
    expect(textDovodu('materialUzPridany')).toBe('materiál už je pridaný – skript ho nemení')
    expect(v.vyskyty).toEqual([{ modul: 'stavba-material', pocet: 1 }])
    expect(chybaStrazcu(r, po, DEF, AKTIVNE)).toBeNull()
    // bez prác (01 vypnutý) štart nepridá nič a nič nehlási
    const vypnuty = s01({ zapnuty01: false })
    const nic = spustiSkript(vypnuty, kroky, kontext())
    expect(nic.operacie).toEqual([])
    expect(nic.preskocene).toEqual([])
  })

  it('zapnutie 01 krokom „konfigurátory“ prepočíta 02 v tej istej dávke (doplnZavisle na konci); idempotentné', () => {
    const r = s01({ k02: konfig02({ matNivelizacia: [vyskyt('g-niv')] }), zapnuty01: false })
    expect(riadky02(r)).toEqual([])
    const v = spustiSkript(r, [{ druh: 'konfiguratory', kody: ['stavba-praca'] }], kontext())
    expect(v.zapnute).toEqual(['stavba-praca'])
    const po = aplikuj(r, v.operacie)
    expect(riadky02(po)).toEqual(['Samonivelizačná hmota – nivelizácia', 'Penetrácia hĺbková – nivelizácia'])
    expect(chybaStrazcu(r, po, DEF, AKTIVNE)).toBeNull()
    expect(doplnZavisle(r, DEF, v.operacie, noveId)).toEqual(v.operacie)
    // nová práca v 01 krokom skriptu: 02 sa zosúladí už v kroku (riadky sedia), záverečné doplnenie nič nepridá
    const k01: KrokSkriptu = {
      druh: 'rychlyStart',
      modul: 'stavba-praca',
      nazov: 'Dlažba',
      start: { druh: 'vyskyty', vyskyty: [{ dlazdica: 'dlazba', miestnosti: { druh: 'vsetky' }, parametre: {}, mnozstvo: null }] },
    }
    const r2 = s01({ k02: konfig02({ matDlazba: [vyskyt('g-dl')] }) })
    expect(riadky02(r2)).toEqual([])
    const v2 = spustiSkript(r2, [k01], kontext({ cenyDefinicii: {} }))
    const po2 = aplikuj(r2, v2.operacie)
    expect(riadky02(po2)).toEqual(['Lepidlo S-line LSTAN20 standard – dlažba', 'Penetrácia hĺbková – dlažba'])
    expect(chybaStrazcu(r2, po2, DEF, AKTIVNE)).toBeNull()
  })

  it('texty dôvodu bez práce', () => {
    expect(textDovodu('bezPrace', 'Stavba – práca')).toBe('práca v Stavbe – práca nie je')
    expect(textDovodu('bezPrace', 'Okná')).toBe('práca v konfigurátore Okná nie je')
    expect(textDovodu('bezPrace')).toBe('práca, z ktorej sa materiál počíta, v zákazke nie je')
  })
})

describe('Uložiť zákazku ako skript so skupinami 02', () => {
  it('skupina = výskyt rýchleho štartu s variantom a rezervou; prepnuté riadky, „Ako sa to ráta“ a vlastný variant sa nedostanú (vlastne)', () => {
    const k02 = konfig02(
      {
        matObklad: [
          vyskyt('g1', {
            parametre: { lepidlo: 'flex', rezerva: 'r5' },
            sucasti: { paska: { zapnuta: false }, lepidlo: { ako: { flex: { spotreba: '5' } } } },
          }),
        ],
        matNivelizacia: [vyskyt('g2', { parametre: { rezerva: 'x-vlastna' } })],
      },
      { vlastneVolby: { 'matNivelizacia.rezerva': [{ id: 'x-vlastna', nazov: '7 %', kratko: null, nazovVRiadku: null, percento: '7', neutralna: false, znacky: [] }] } },
    )
    const r = s01({ k02 })
    const navrh = skriptZoZakazky(r, { cenniky: {}, predvolene: {}, definicie: DEF })
    const krok02 = navrh.kroky.find((k) => k.druh === 'rychlyStart' && k.modul === 'stavba-material')
    expect(krok02).toEqual({
      druh: 'rychlyStart',
      modul: 'stavba-material',
      nazov: 'Stavba – materiál',
      start: {
        druh: 'vyskyty',
        vyskyty: [
          { dlazdica: 'matNivelizacia', miestnosti: null, parametre: {}, mnozstvo: null },
          { dlazdica: 'matObklad', miestnosti: null, parametre: { lepidlo: 'flex', rezerva: 'r5' }, mnozstvo: null },
        ],
      },
    })
    // 01 pred 02 (poradie konfigurátorov); skupina obkladu s upravenými riadkami (1 práca) + 1 vlastná voľba rezervy
    expect(navrh.kroky.map((k) => (k.druh === 'rychlyStart' ? k.modul : k.druh))).toEqual(['konfiguratory', 'stavba-praca', 'stavba-material'])
    expect(navrh.nezahrnute).toEqual([{ modul: 'stavba-material', mimoCennika: 0, opakovane: 0, vlastne: 1, upravy: 1 }])

    // ten istý skript v novej zákazke s rovnakými prácami vyrobí tie isté skupiny (bez úprav riadkov) – strážca prijme
    const nova = rozpocet0102()
    const v = spustiSkript(nova, navrh.kroky, kontext())
    const po = aplikuj(nova, v.operacie)
    expect(skupiny02(po)).toEqual(['matNivelizacia', 'matObklad'])
    expect(m(po, 'stavba-material').konfig?.dlazdice.matObklad?.vyskyty[0]?.parametre).toEqual({ lepidlo: 'flex', rezerva: 'r5' })
    expect(chybaStrazcu(nova, po, DEF, AKTIVNE)).toBeNull()
    // skupina, ktorej práca v novej zákazke nie je (01 bez nivelizácie), sa preskočí s dôvodom
    const bezNivelizacie = navrh.kroky.map((k) =>
      k.druh === 'rychlyStart' && k.modul === 'stavba-praca' && k.start.druh === 'vyskyty' ? { ...k, start: { ...k.start, vyskyty: k.start.vyskyty.filter((x) => x.dlazdica !== 'nivelizacia') } } : k,
    )
    const v2 = spustiSkript(nova, bezNivelizacie, kontext())
    expect(v2.preskocene).toEqual([{ dovod: 'bezPrace', nazov: 'Materiál na nivelizáciu', modul: 'stavba-material', zdroj: 'stavba-praca' }])
    expect(chybaStrazcu(nova, aplikuj(nova, v2.operacie), DEF, AKTIVNE)).toBeNull()
  })
})

describe('Uložiť ako skript – nabudúce bez AI pri návrhu v 01 so skupinami 02', () => {
  it('generované riadky 02, ktoré návrh v 01 prepočítal, sa preskočia – krok rýchly štart 01 ostane', () => {
    const r = s01({ k02: konfig02({ matDlazba: [vyskyt('g-dl')], matMalbaBiela: [vyskyt('g-mal')] }) })
    const k01 = m(r, 'stavba-praca').konfig!
    const akcia = { definicia: DEF[DEFINICIA_01_ID]!, miestnosti: r.miestnosti, vypocet: r.vypocetMiestnosti, noveId }
    const prace = pridajPrace(akcia, k01, [{ dlazdica: 'dlazba', miestnosti: 'vsetky' }])
    const ops = operacieKonfiguratora(r, DEF, { modul: 'stavba-praca', konfig: prace.konfig }, noveId)
    // návrh nesie aj nové riadky materiálu na dlažbu (02)
    expect(ops.some((o) => o.typ === 'polozka.pridaj' && o.modul === 'stavba-material')).toBe(true)
    const kroky = krokyZOperacii(ops, { rozpocet: r, definicie: DEF })
    expect(kroky).toEqual([
      { druh: 'rychlyStart', modul: 'stavba-praca', nazov: 'Stavba – práca', start: { druh: 'vyskyty', vyskyty: [expect.objectContaining({ dlazdica: 'dlazba', miestnosti: { druh: 'vsetky' } })] } },
    ])
    // skript z krokov vyrobí tú istú zákazku (01 aj riadky 02)
    const v = spustiSkript(r, kroky!, kontext({ cenyDefinicii: {} }))
    const po = aplikuj(r, v.operacie)
    expect(riadky02(po)).toEqual(riadky02(aplikuj(r, ops)))
    expect(chybaStrazcu(r, po, DEF, AKTIVNE)).toBeNull()
  })

  it('zapnutie 01 (s prepočítanými riadkami 02) = krok „konfigurátory“; úprava generovaného riadku bez zmeny volieb = null', () => {
    const r = s01({ k02: konfig02({ matNivelizacia: [vyskyt('g-niv')] }), zapnuty01: false })
    const ops = doplnZavisle(r, DEF, [{ typ: 'modul.uprav', modul: 'stavba-praca', zmeny: { zapnuty: true } }], noveId)
    expect(ops.length).toBeGreaterThan(1)
    expect(krokyZOperacii(ops, { rozpocet: r, definicie: DEF })).toEqual([{ druh: 'konfiguratory', kody: ['stavba-praca'] }])
    const zapnute = aplikuj(r, ops)
    const riadok = m(zapnute, 'stavba-material').polozky[0]!
    expect(krokyZOperacii([{ typ: 'polozka.uprav', modul: 'stavba-material', id: riadok.id, zmeny: { mnozstvo: '3' } }], { rozpocet: zapnute, definicie: DEF })).toBeNull()
  })
})
