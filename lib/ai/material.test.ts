/**
 * AI a materiál z prác (kolo k13, docs/KONFIGURATOR-MATERIAL.md §4.3, §9): návrh zapnutia / vypnutia 01
 * (`navrhni_moduly`) prepočíta riadky 02 v tej istej dávke, scenár „čo ak“ ich započíta, `navrhni_prace` najprv zapne
 * modul a až potom zosúladí (02 vidí práce zapnutého 01) a do 02 AI práce nenavrhne. Každý návrh prejde strážcom.
 */
import { describe, expect, it } from 'vitest'

import type { Rozpocet } from '@/lib/kalkulacia'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { chybaStrazcu } from '@/lib/konfigurator/dynamicky/overenie'
import { doplnZavisle, operacieKonfiguratora } from '@/lib/konfigurator/dynamicky/zosuladenie'
import { vysledokPrikazu } from '@/lib/asistent/pohlad'
import { eur } from '@/lib/kalkulacia/format'
import { aplikujDavku, rozdielDavky, type Operacia } from '@/lib/operacie'
import { DEFINICIA_01_ID, definicia01, snimka01 } from '@/lib/testy/konfigurator'
import { DEFINICIA_02_ID, definicie0102, konfig01, konfig02, rozpocet0102, vyskyt } from '@/lib/testy/material'

import { novyKontextBehu, type DataAi, type KontextBehu } from './beh'
import { ChybaNastroja, NASTROJE } from './nastroje'
import { navrhniPrace } from './prace'

const DEF = definicie0102()
const AKTIVNE = { 'stavba-praca': DEFINICIA_01_ID, 'stavba-material': DEFINICIA_02_ID }
const data: DataAi = { katalog: async () => [], historiaCien: async () => [], podobneZakazky: async () => [], vzor: async () => null }

let n = 0
const noveId = () => `00000000-0000-4000-8113-${String(++n).padStart(12, '0')}`

function aplikuj(r: Rozpocet, ops: readonly Operacia[]): Rozpocet {
  const v = aplikujDavku(r, ops)
  if (!v.ok) throw new Error(v.chyba.sprava)
  return v.rozpocet
}

const m02 = (r: Rozpocet) => r.moduly.find((m) => m.kod === 'stavba-material') as Rozpocet['moduly'][number]
const riadky02 = (r: Rozpocet) => m02(r).polozky.map((p) => p.predmet)

/** 01 s nivelizáciou v obývačke, 02 so skupinou materiálu na nivelizáciu a na dlažbu (dlažba v 01 zatiaľ nie je). */
function zakazka(zapnuty01 = true): Rozpocet {
  const r0 = rozpocet0102()
  const r1 = aplikuj(r0, operacieKonfiguratora(r0, DEF, { modul: 'stavba-praca', konfig: konfig01({ nivelizacia: [vyskyt('n1', { miestnosti: ['m1'], parametre: { hr: 'h3' } })] }) }, noveId))
  const r2 = aplikuj(r1, operacieKonfiguratora(r1, DEF, { modul: 'stavba-material', konfig: konfig02({ matNivelizacia: [vyskyt('g1')], matDlazba: [vyskyt('g2')] }) }, noveId))
  return zapnuty01 ? r2 : aplikuj(r2, doplnZavisle(r2, DEF, [{ typ: 'modul.uprav', modul: 'stavba-praca', zmeny: { zapnuty: false } }], noveId))
}

function kontext(r: Rozpocet, s: { definicie?: boolean; modulKod?: string | null } = {}): KontextBehu {
  const k = novyKontextBehu({ rozpocet: r, modulKod: s.modulKod ?? null, data, dnes: '2026-11-25', noveId })
  if (s.definicie !== false) k.definicie = DEF
  k.dynamicke = { 'stavba-praca': { kod: 'stavba-praca', nazov: 'Stavba – práca', definiciaId: DEFINICIA_01_ID, definicia: definicia01(), ceny: snimka01() } }
  return k
}

const nastroj = (nazov: string) => NASTROJE.find((x) => x.nazov === nazov)!
async function spusti(nazov: string, vstup: unknown, k: KontextBehu) {
  const t = nastroj(nazov)
  return (await t.spusti(t.schema.parse(vstup), k)) as Record<string, unknown>
}

describe('navrhni_moduly a scenár so závislým konfigurátorom', () => {
  it('vypnutie 01 = riadky 02 preč v tej istej dávke (skupiny ostanú stíšené); zapnutie ich vráti; strážca prijme', async () => {
    const r = zakazka()
    expect(riadky02(r)).toEqual(['Samonivelizačná hmota – nivelizácia', 'Penetrácia hĺbková – nivelizácia'])
    const k = kontext(r)
    await spusti('navrhni_moduly', { moduly: [{ kod: 'stavba-praca', zapnuty: false, dovod: 'Bez stavebných prác.' }] }, k)
    expect(k.operacie.map((o) => o.typ)).toEqual(['modul.uprav', 'polozka.odstran', 'polozka.odstran'])
    expect(riadky02(k.pracovny)).toEqual([])
    expect(m02(k.pracovny).konfig?.dlazdice.matNivelizacia?.zapnuta).toBe(true)
    expect(chybaStrazcu(r, k.pracovny, DEF, AKTIVNE)).toBeNull()

    const vypnuta = zakazka(false)
    const k2 = kontext(vypnuta)
    await spusti('navrhni_moduly', { moduly: [{ kod: 'stavba-praca', zapnuty: true, dovod: 'Stavebné práce.' }] }, k2)
    expect(riadky02(k2.pracovny)).toEqual(['Samonivelizačná hmota – nivelizácia', 'Penetrácia hĺbková – nivelizácia'])
    expect(chybaStrazcu(vypnuta, k2.pracovny, DEF, AKTIVNE)).toBeNull()
  })

  it('bez definícií behu (sprievodca novej zákazky) sa nedopĺňa nič; generovaný riadok ostáva chránený', async () => {
    const r = zakazka()
    const k = kontext(r, { definicie: false })
    await spusti('navrhni_moduly', { moduly: [{ kod: 'stavba-praca', zapnuty: false, dovod: 'x' }] }, k)
    expect(k.operacie).toEqual([{ typ: 'modul.uprav', modul: 'stavba-praca', zmeny: { zapnuty: false } }])
    // strážca by takú dávku odmietol ako konflikt závislého modulu – preto ju agent a poradca dopĺňajú
    expect(chybaStrazcu(r, k.pracovny, DEF, AKTIVNE)).toMatchObject({ modul: 'stavba-material', zavisla: true })
  })

  it('scenár „čo ak“ s vypnutím 01 započíta aj materiál z jeho prác', async () => {
    const r = zakazka()
    const predaj02 = vypocitajZakazku(r).moduly['stavba-material']!.predaj.zaokruhlene
    expect(Number(predaj02)).toBeGreaterThan(0)
    const v = (await spusti('prepocitaj_scenar', { zmeny: [{ typ: 'zapnuty', modul: 'stavba-praca', zapnuty: false }] }, kontext(r))) as { moduly: { kod: string; predajPred: string; predajPo: string }[] }
    expect(v.moduly.find((x) => x.kod === 'stavba-material')).toEqual({ kod: 'stavba-material', predajPred: predaj02, predajPo: '0.00' })
  })
})

describe('navrhni_prace so závislým konfigurátorom', () => {
  it('vypnutý 01: najprv zapnutie, potom zosúladenie – riadky 02 nových prác sú v tej istej dávke; strážca prijme', async () => {
    const r = zakazka(false)
    expect(riadky02(r)).toEqual([])
    const k = kontext(r)
    const v = (await navrhniPrace.spusti({ modul: 'stavba-praca', prace: [{ dlazdica: 'dlazba', miestnosti: ['Kúpeľňa'] }], dovod: 'Dlažba v kúpeľni.' }, k)) as { poznamka?: string }
    expect(v.poznamka).toBe('Konfigurátor Stavba – práca bol vypnutý – návrh ho zapne.')
    expect(k.operacie[0]).toEqual({ typ: 'modul.uprav', modul: 'stavba-praca', zmeny: { zapnuty: true } })
    // materiál ku všetkým prácam zapnutého 01: nivelizácia (bola) aj dlažba (nová)
    expect(riadky02(k.pracovny)).toEqual([
      'Samonivelizačná hmota – nivelizácia',
      'Penetrácia hĺbková – nivelizácia',
      'Lepidlo S-line LSTAN20 standard – dlažba',
      'Penetrácia hĺbková – dlažba',
    ])
    expect(chybaStrazcu(r, k.pracovny, DEF, AKTIVNE)).toBeNull()
  })

  it('zapnutý 01: nová práca prepočíta skupinu 02 v tej istej dávke; karta návrhu: predaj materiálu a rozdiel zákazky', async () => {
    const r = zakazka()
    const k = kontext(r)
    await navrhniPrace.spusti({ modul: 'stavba-praca', prace: [{ dlazdica: 'dlazba', miestnosti: ['Kúpeľňa', 'WC'] }], dovod: 'x' }, k)
    expect(riadky02(k.pracovny)).toContain('Lepidlo S-line LSTAN20 standard – dlažba')
    expect(chybaStrazcu(r, k.pracovny, DEF, AKTIVNE)).toBeNull()
    // karta návrhu v Skladaní 01 (lib/asistent/pohlad.ts): riadok materiálu naživo z rozdielu, rozdiel = celá zákazka
    const rozdiel = rozdielDavky(r, k.operacie)
    if (!rozdiel.ok) throw new Error(rozdiel.chyba.sprava)
    const m02r = rozdiel.rozdiel.moduly.find((x) => x.kod === 'stavba-material')!
    const v = vysledokPrikazu({
      riadky: [
        { popis: 'predaj', pred: '0', po: '0', format: 'eur' },
        { popis: 'predaj Stavba – materiál', pred: '0', po: '0', format: 'eur' },
      ],
      kod: 'stavba-praca',
      navrh: { rozdiel: rozdiel.rozdiel, operacie: k.operacie },
      nazovSekcie: () => undefined,
      predmet: () => undefined,
    })
    expect(v.riadky[1]).toEqual({ popis: 'predaj Stavba – materiál', pred: eur(m02r.pred.predaj), po: eur(m02r.po.predaj) })
    expect(v.rozdiel).toBe(`+${eur(rozdiel.rozdiel.zakazka.rozdiel.predaj)}`)
    expect(rozdiel.rozdiel.zakazka.rozdiel.predaj).not.toBe(rozdiel.rozdiel.moduly.find((x) => x.kod === 'stavba-praca')!.rozdiel.predaj)
  })

  it('02 nie je medzi dynamickými – práce do neho AI nenavrhne (chyba pre model)', async () => {
    const k = kontext(zakazka())
    await expect(navrhniPrace.spusti({ modul: 'stavba-material', prace: [{ dlazdica: 'matObklad' }], dovod: 'x' }, k)).rejects.toThrow(ChybaNastroja)
    await expect(navrhniPrace.spusti({ modul: 'stavba-material', prace: [{ dlazdica: 'matObklad' }], dovod: 'x' }, k)).rejects.toThrow('nemá dlaždice prác (dlaždice má stavba-praca)')
  })
})
