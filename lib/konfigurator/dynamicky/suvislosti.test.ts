import { describe, expect, it } from 'vitest'

import { PRAVIDLA, vyhodnotSuvislosti } from '@/lib/ai/suvislosti'
import type { Rozpocet } from '@/lib/kalkulacia'
import { VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { DefiniciaKonfiguratora, Dlazdica, KonfigModulu } from '@/lib/kalkulacia/konfigurator/typy'
import { aplikujDavku, novaPolozka } from '@/lib/operacie'
import { DEFINICIA_01_ID, definicia01, idVyskytov, miestnostiVzoru, prazdnyKonfig, rozpocet01 } from '@/lib/testy/konfigurator'
import { prepniSucast, zapniDlazdicu, type KontextAkcie } from './akcie'
import { zapniDlazdice } from './prace'
import { praceSuvislosti, type VstupPracSuvislosti } from './suvislosti'
import { operacieKonfiguratora } from './zosuladenie'

const DEF = definicia01()
/** id výskytov naprieč testom jedinečné (ako UUID v aplikácii – dva výskyty s rovnakým id generátor odmietne) */
const noveId = idVyskytov('v')
const kontext = (definicia: DefiniciaKonfiguratora = DEF): KontextAkcie => ({ definicia, miestnosti: miestnostiVzoru(), vypocet: { ...VYCHODZI_VYPOCET_MIESTNOSTI }, noveId })

/** Rozpočet 01 s voľbami po klikoch (zosúladené riadky ako v aplikácii). */
function sVolbami(konfig: KonfigModulu, definicia: DefiniciaKonfiguratora = DEF): Rozpocet {
  const r = rozpocet01()
  let n = 0
  const a = aplikujDavku(r, operacieKonfiguratora(r, { [DEFINICIA_01_ID]: definicia }, { modul: 'stavba-praca', konfig }, () => `id-${++n}`))
  if (!a.ok) throw new Error(a.chyba.dovod)
  return a.rozpocet
}

/** Voľby po zapnutí dlaždíc ako klik. */
const zapni = (ids: string[], konfig = prazdnyKonfig(), definicia = DEF) => zapniDlazdice(kontext(definicia), konfig, ids).konfig

const prace = (r: Rozpocet, x: Partial<VstupPracSuvislosti> = {}) =>
  praceSuvislosti({ rozpocet: r, modulKod: 'stavba-praca', definicia: DEF, definiciaId: DEFINICIA_01_ID, ...x })

const stav = (r: Rozpocet, pravidlo: string) => vyhodnotSuvislosti(r, 'stavba-praca', { noveId: () => 'n' }).find((k) => k.pravidlo === pravidlo)

describe('„Pridať prácu“ v kontrole súvislostí dynamického konfigurátora (kolo k12)', () => {
  it('Obklad stien bez silikónu → Silikónovanie (Obklady); po zapnutí ako klik je riadok splnený', () => {
    const r = sVolbami(zapni(['obklad']))
    expect(stav(r, 'obklad-sparovanie')).toMatchObject({ stav: 'chyba', text: 'Obklad nemá silikón' })
    const v = prace(r)
    expect([...v.prace]).toEqual([['obklad-sparovanie', { dlazdica: 'silikon', nazov: 'Silikónovanie', krok: 'Obklady', poziadavky: ['silikon'] }]])
    expect(v.viac).toEqual([])
    // klik (to isté zapnutie ako dlaždica) → riadok splnený, žiadna ručná položka
    const po = sVolbami(zapni(['silikon'], r.moduly[0]!.konfig!))
    expect(stav(po, 'obklad-sparovanie')).toMatchObject({ stav: 'splnene', text: 'Obklad má špárovanie a silikón', novyNavrh: null })
    expect(po.moduly[0]!.polozky.every((p) => p.konfigKluc !== null)).toBe(true)
    expect(prace(po).prace.size).toBe(0)
  })

  it('Dlažba bez nivelizácie → Nivelizácia (Murovanie a omietky)', () => {
    const r = sVolbami(zapni(['dlazba']))
    expect(stav(r, 'dlazba-nivelizacia')).toMatchObject({ stav: 'chyba', text: 'Dlažba nemá niveláciu' })
    expect(prace(r).prace.get('dlazba-nivelizacia')).toEqual({ dlazdica: 'nivelizacia', nazov: 'Nivelizácia', krok: 'Murovanie a omietky', poziadavky: ['nivelizacia'] })
  })

  it('pravidlo bez dlaždice ostáva „Pridať položku“: sprchový kút (polička) → hydroizolácia nie je práca', () => {
    const r = sVolbami(zapni(['obklad', 'policka']))
    expect(stav(r, 'sprcha-hydroizolacia')).toMatchObject({ stav: 'chyba', text: 'Sprchový kút nemá hydroizoláciu' })
    const v = prace(r)
    expect(v.prace.has('sprcha-hydroizolacia')).toBe(false)
    expect(v.prace.has('obklad-sparovanie')).toBe(true)
  })

  it('súčasti sa nezapínajú: penetrácia a sieťka (Stierkovanie) aj špárovanie (Obklad) ostávajú „Pridať položku“; Dlažba so súčasťou „Špárovanie dlažby“ sa neponúkne', () => {
    const stierka = zapni(['stierkovanie'])
    const v0 = stierka.dlazdice.stierkovanie!.vyskyty[0]!.id
    const bezSuc = prepniSucast(prepniSucast(stierka, 'stierkovanie', v0, 'pen', false), 'stierkovanie', v0, 'siet', false)
    const r1 = sVolbami(bezSuc)
    expect(stav(r1, 'stierkovanie-penetracia')).toMatchObject({ stav: 'chyba', text: 'Stierkovanie nemá penetráciu a sieťku' })
    expect(prace(r1).prace.size).toBe(0)

    const obklad = zapni(['obklad'])
    const v1 = obklad.dlazdice.obklad!.vyskyty[0]!.id
    const r2 = sVolbami(prepniSucast(obklad, 'obklad', v1, 'spar', false))
    expect(stav(r2, 'obklad-sparovanie')).toMatchObject({ stav: 'chyba', text: 'Obklad nemá špárovanie a silikón' })
    // silikón má prácu, špárovanie nie (súčasť) – riadok ponúkne Silikónovanie, nie Dlažbu
    expect(prace(r2).prace.get('obklad-sparovanie')).toEqual({ dlazdica: 'silikon', nazov: 'Silikónovanie', krok: 'Obklady', poziadavky: ['silikon'] })
    const poSilikone = sVolbami(zapni(['silikon'], prepniSucast(obklad, 'obklad', v1, 'spar', false)))
    expect(stav(poSilikone, 'obklad-sparovanie')).toMatchObject({ stav: 'chyba', text: 'Obklad nemá špárovanie' })
    expect(prace(poSilikone).prace.size).toBe(0)
  })

  it('skrytá dlaždica, zapnutá dlaždica a vlastná práca zákazky nie sú kandidáti; vypnutá s pamäťou áno (klik vráti jej voľby)', () => {
    const skryta: DefiniciaKonfiguratora = { ...DEF, kroky: DEF.kroky.map((k) => ({ ...k, dlazdice: k.dlazdice.map((d) => (d.id === 'nivelizacia' ? { ...d, skryta: true } : d)) })) }
    const r = sVolbami(zapni(['dlazba'], prazdnyKonfig(), skryta), skryta)
    expect(praceSuvislosti({ rozpocet: r, modulKod: 'stavba-praca', definicia: skryta, definiciaId: DEFINICIA_01_ID }).prace.size).toBe(0)

    // vlastná práca „Nivelizácia“ (vypnutá) sa nepočíta – iba dlaždice definície
    const sVlastnou: KonfigModulu = {
      ...zapni(['dlazba']),
      vlastneDlazdice: [{ id: 'x-1', krok: 'murovanie', nazov: 'Nivelizácia vlastná', mj: 'm²', katalog: null, mnozstvo: 'kusy' }],
    }
    const sVlastnouKonfig: KonfigModulu = { ...sVlastnou, dlazdice: { ...sVlastnou.dlazdice, 'x-1': { zapnuta: false, vyskyty: [{ id: 'vl', parametre: {}, miestnosti: [], vlastne: null, kusy: '1', rozmer: null, sucasti: {} }] } } }
    expect(prace(sVolbami(sVlastnouKonfig)).prace.get('dlazba-nivelizacia')?.dlazdica).toBe('nivelizacia')

    // vypnutá nivelizácia s pamäťou volieb (hrúbka do 10 mm) – zapnutie ako klik ju vráti a splní požiadavku
    const k = kontext()
    const zap = zapniDlazdicu(k, zapni(['dlazba']), 'nivelizacia')
    const s10 = { ...zap.konfig, dlazdice: { ...zap.konfig.dlazdice, nivelizacia: { zapnuta: false, vyskyty: [{ ...zap.konfig.dlazdice.nivelizacia!.vyskyty[0]!, parametre: { hr: 'h10' } }] } } }
    expect(prace(sVolbami(s10)).prace.get('dlazba-nivelizacia')?.dlazdica).toBe('nivelizacia')
  })

  it('pôvodná (ručná) položka spustí pravidlo aj v module bez volieb – Nivelizácia sa ponúkne', () => {
    const r0 = rozpocet01()
    const a = aplikujDavku(r0, [
      { typ: 'sekcia.pridaj', modul: 'stavba-praca', sekcia: { id: 's1', nazov: 'Montáž podláh' } },
      { typ: 'polozka.pridaj', modul: 'stavba-praca', sekciaId: 's1', polozka: novaPolozka('00000000-0000-4000-8000-000000000001', { predmet: 'Pokládka dlažby 60 x 60cm', mj: 'm2', mnozstvo: '8' }) },
    ])
    if (!a.ok) throw new Error(a.chyba.dovod)
    expect(a.rozpocet.moduly[0]!.konfig).toBeNull()
    expect(prace(a.rozpocet).prace.get('dlazba-nivelizacia')?.dlazdica).toBe('nivelizacia')
  })

  it('viac vyhovujúcich dlaždíc: v tom istom kroku prvá v poradí konfigurátora, v rôznych krokoch žiadna (zapíše sa do `viac`)', () => {
    const nivelizacia = DEF.kroky.flatMap((k) => k.dlazdice).find((d) => d.id === 'nivelizacia') as Dlazdica
    const druha: Dlazdica = { ...nivelizacia, id: 'nivelizacia2', nazov: 'Nivelizácia samonivelačná' }
    const vKroku = (krok: string): DefiniciaKonfiguratora => ({ ...DEF, kroky: DEF.kroky.map((k) => (k.id === krok ? { ...k, dlazdice: [...k.dlazdice, druha] } : k)) })

    const rovnaky = vKroku('murovanie')
    const r1 = sVolbami(zapni(['dlazba'], prazdnyKonfig(), rovnaky), rovnaky)
    const v1 = praceSuvislosti({ rozpocet: r1, modulKod: 'stavba-praca', definicia: rovnaky, definiciaId: DEFINICIA_01_ID })
    expect(v1.prace.get('dlazba-nivelizacia')?.dlazdica).toBe('nivelizacia')
    expect(v1.viac).toEqual([{ pravidlo: 'dlazba-nivelizacia', poziadavka: 'nivelizacia', dlazdice: ['nivelizacia', 'nivelizacia2'], ponuknuta: 'nivelizacia' }])

    const iny = vKroku('podlahy')
    const r2 = sVolbami(zapni(['dlazba'], prazdnyKonfig(), iny), iny)
    const v2 = praceSuvislosti({ rozpocet: r2, modulKod: 'stavba-praca', definicia: iny, definiciaId: DEFINICIA_01_ID })
    expect(v2.prace.size).toBe(0)
    expect(v2.viac).toEqual([{ pravidlo: 'dlazba-nivelizacia', poziadavka: 'nivelizacia', dlazdice: ['nivelizacia', 'nivelizacia2'], ponuknuta: null }])
  })

  it('bez nesplneného pravidla, mimo vybraných pravidiel alebo bez modulu nič; definícia 01 nemá požiadavku s viacerými prácami', () => {
    expect(prace(rozpocet01()).prace.size).toBe(0)
    const r = sVolbami(zapni(['obklad', 'dlazba', 'policka', 'stierkovanie']))
    expect(prace(r, { pravidla: ['dlazba-nivelizacia'] }).prace.size).toBe(1)
    expect([...prace(r).prace.keys()]).toEqual(['obklad-sparovanie', 'dlazba-nivelizacia'])
    expect(prace(r).viac).toEqual([])
    expect(prace(r, { modulKod: 'podlaha' }).prace.size).toBe(0)
    // pravidlá Stavby – práca sú štyri (zoznam do správy kola)
    expect(PRAVIDLA.filter((p) => p.moduly.includes('stavba-praca')).map((p) => p.kod)).toEqual(['stierkovanie-penetracia', 'obklad-sparovanie', 'dlazba-nivelizacia', 'sprcha-hydroizolacia'])
  })
})
