/**
 * Súvislosti prepojenia po miestnostiach (kolo k16 B3, docs/KONFIGURATOR-PODLAHA.md §8.2): podlaha 05 v miestnosti,
 * kde sa v Stavbe – práca neráta pokládka (odkaz na krok podláh 01), a pokládka 01 v miestnosti bez podlahy (tlačidlo
 * pásu návrhu). Iba zapnuté moduly s voľbami; pokládka s vlastným množstvom sa nehlási; 01 – 04 žiadne.
 */
import { describe, expect, it } from 'vitest'

import { vyhodnotSuvislosti } from '@/lib/ai/suvislosti'
import type { Rozpocet } from '@/lib/kalkulacia'
import { VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { KonfigModulu, Vyskyt } from '@/lib/kalkulacia/konfigurator/typy'
import { aplikujDavku } from '@/lib/operacie'
import { DEFINICIA_01_ID, definicia01, idVyskytov, prazdnyKonfig, rozpocet01 } from '@/lib/testy/konfigurator'
import { DEFINICIA_05_ID, definicia05, konfig05, miestnosti05, podlaha05, rozpocet05 } from '@/lib/testy/podlaha'
import { zapniDlazdice } from './prace'
import { praceSuvislosti, suvislostiPrepojenia } from './suvislosti'
import { operacieKonfiguratora } from './zosuladenie'

const DEFINICIE = { [DEFINICIA_01_ID]: definicia01(), [DEFINICIA_05_ID]: definicia05() }
const pl = (miestnosti: string[], x: Partial<Vyskyt> = {}): Vyskyt => ({ id: 'pl1', parametre: { typ: 'lam' }, miestnosti, vlastne: null, kusy: null, rozmer: null, sucasti: {}, ...x })

/** Zákazka s 01 (plávajúca podlaha `vyskyty`) a 05 (`konfig`); `zapnuty01` = 01 zapnutý. */
function zakazka(konfig: KonfigModulu | null, vyskyty: Vyskyt[] | null, zapnuty01 = true): Rozpocet {
  const m01 = rozpocet01(null).moduly[0]!
  const k01 = vyskyty ? prazdnyKonfig({ definiciaId: DEFINICIA_01_ID, dlazdice: { plavajuca: { zapnuta: true, vyskyty } } }) : null
  return { ...rozpocet05(konfig), moduly: [{ ...m01, zapnuty: zapnuty01, konfig: k01 }, rozpocet05(konfig).moduly[0]!] }
}

describe('suvislostiPrepojenia – podlaha a pokládka po miestnostiach', () => {
  it('podlaha v kuchyni bez pokládky (odkaz na krok podláh 01) a pokládka v chodbe bez podlahy (pás návrhu)', () => {
    const c = konfig05({ podlaha: [podlaha05('p1', 'laminat', ['m1', 'm3', 'm4']), podlaha05('p2', 'vinyl', ['m2'])] })
    expect(suvislostiPrepojenia(zakazka(c, [pl(['m1', 'm3', 'm4', 'm7'])]), DEFINICIE, 'podlaha')).toEqual([
      {
        kod: 'prepojenie:podlaha:bezPokladky',
        text: 'V miestnosti Kuchyňa je nová podlaha, ale v Stavbe – práca sa tam plávajúca podlaha neráta.',
        cin: { druh: 'odkaz', href: '/modul/stavba-praca?krok=4', text: 'Otvoriť Stavbu – práca' },
      },
      {
        kod: 'prepojenie:podlaha:bezPodlahy',
        text: 'V Stavbe – práca sa kladie plávajúca podlaha v miestnosti Chodba, ale podlaha pre ňu nie je.',
        cin: { druh: 'prepojenie', dlazdica: 'podlaha', text: 'Laminát do tých istých miestností' },
      },
    ])
  })

  it('viac miestností (množné číslo), dve voľby v návrhu; všetko sedí = nič; 01 vypnutý alebo bez volieb = nič', () => {
    const c = konfig05({ podlaha: [podlaha05('p1', 'laminat', ['m1'])] })
    const r = suvislostiPrepojenia(zakazka(c, [pl(['m3', 'm4']), pl(['m2', 'm7'], { id: 'pl2', parametre: { typ: 'vin' } })]), DEFINICIE, 'podlaha')
    expect(r.map((x) => x.text)).toEqual([
      'V miestnosti Obývačka je nová podlaha, ale v Stavbe – práca sa tam plávajúca podlaha neráta.',
      'V Stavbe – práca sa kladie plávajúca podlaha v miestnostiach Kuchyňa, Spálňa, Detská izba a Chodba, ale podlaha pre ne nie je.',
    ])
    expect(r[1]?.cin).toEqual({ druh: 'prepojenie', dlazdica: 'podlaha', text: 'Laminát a vinyl do tých istých miestností' })
    const sedi = konfig05({ podlaha: [podlaha05('p1', 'laminat', ['m1', 'm3', 'm4', 'm7'])] })
    expect(suvislostiPrepojenia(zakazka(sedi, [pl(['m1', 'm3', 'm4', 'm7'])]), DEFINICIE, 'podlaha')).toEqual([])
    expect(suvislostiPrepojenia(zakazka(c, [pl(['m3'])], false), DEFINICIE, 'podlaha')).toEqual([])
    expect(suvislostiPrepojenia(zakazka(c, null), DEFINICIE, 'podlaha')).toEqual([])
  })

  it('pokládka s vlastným množstvom: podlaha bez pokládky sa nehlási (miestnosti nevedno); 05 bez volieb a 01 – 04 nič', () => {
    const c = konfig05({ podlaha: [podlaha05('p1', 'laminat', ['m1', 'm2'])] })
    expect(suvislostiPrepojenia(zakazka(c, [pl([], { vlastne: '30' })]), DEFINICIE, 'podlaha')).toEqual([])
    // 01 má plávajúcu podlahu, 05 nič – návrh z prepojenia
    expect(suvislostiPrepojenia(zakazka(konfig05({}), [pl(['m1'])]), DEFINICIE, 'podlaha').map((x) => x.kod)).toEqual(['prepojenie:podlaha:bezPodlahy'])
    expect(suvislostiPrepojenia(zakazka(null, [pl(['m1'])]), DEFINICIE, 'podlaha')).toEqual([])
    expect(suvislostiPrepojenia(zakazka(c, [pl(['m3'])]), DEFINICIE, 'stavba-praca')).toEqual([])
  })
})

describe('„Laminátová podlaha nemá podložku a soklovú lištu“ v 05 – Pridať prácu, nie ručná položka (kolo k16 C)', () => {
  const DEF = definicia05()
  /** Rozpočet 05 so zosúladenými riadkami z volieb (ako v aplikácii). */
  function sVolbami(konfig: KonfigModulu): Rozpocet {
    const r = rozpocet05()
    let n = 0
    const a = aplikujDavku(r, operacieKonfiguratora(r, { [DEFINICIA_05_ID]: DEF }, { modul: 'podlaha', konfig }, () => `id-${++n}`))
    if (!a.ok) throw new Error(a.chyba.dovod)
    return a.rozpocet
  }
  const prace = (r: Rozpocet) => praceSuvislosti({ rozpocet: r, modulKod: 'podlaha', definicia: DEF, definiciaId: DEFINICIA_05_ID })
  const stav = (r: Rozpocet) => vyhodnotSuvislosti(r, 'podlaha', { noveId: () => 'n' }).find((k) => k.pravidlo === 'laminat-podlozka-lista-pokladka')
  /** id výskytov naprieč testom jedinečné (dva výskyty s rovnakým id generátor odmietne) */
  const noveId = idVyskytov('z')
  const zapni = (konfig: KonfigModulu, ids: string[]) => zapniDlazdice({ definicia: DEF, miestnosti: miestnosti05(), vypocet: { ...VYCHODZI_VYPOCET_MIESTNOSTI }, noveId }, konfig, ids).konfig

  it('laminát v izbách: riadok ponúkne prácu Podložka pod podlahu (krok 2), po nej Soklové lišty; pokládka patrí do 01', () => {
    const r = sVolbami(konfig05({ podlaha: [podlaha05('p1', 'laminat', ['m1', 'm3', 'm4'])] }))
    expect(stav(r)).toMatchObject({ stav: 'chyba', text: 'Laminátová podlaha nemá podložku, soklovú lištu a pokládku' })
    expect(prace(r).prace.get('laminat-podlozka-lista-pokladka')).toEqual({ dlazdica: 'podlozka', nazov: 'Podložka pod podlahu', krok: 'Podložka a lišty', poziadavky: ['podlozka'] })
    // klik = zapnutie dlaždice ako v kroku 2: podložka z enginu (4 bal), žiadna ručná položka
    const po = sVolbami(zapni(r.moduly[0]!.konfig!, ['podlozka']))
    expect(po.moduly[0]!.polozky.every((p) => p.konfigKluc !== null)).toBe(true)
    expect(po.moduly[0]!.polozky.map((p) => [p.predmet, p.mnozstvo])).toEqual([
      ['Podlaha laminátová HOME Classic, klik sys. – Obývačka, Spálňa, Detská izba', '48.55'],
      ['Podložka', '4'],
    ])
    expect(prace(po).prace.get('laminat-podlozka-lista-pokladka')).toEqual({ dlazdica: 'sokel', nazov: 'Soklové lišty', krok: 'Podložka a lišty', poziadavky: ['lista'] })
    const vsetko = sVolbami(zapni(po.moduly[0]!.konfig!, ['sokel']))
    expect(stav(vsetko)).toMatchObject({ text: 'Laminátová podlaha nemá pokládku', novyNavrh: null })
    expect(prace(vsetko).prace.size).toBe(0)
  })

  it('vinyl SPC (podložku má v sebe) pravidlo laminátu nespustí', () => {
    const r = sVolbami(konfig05({ podlaha: [podlaha05('p1', 'vinyl', ['m2', 'm7'])] }))
    expect(stav(r)).toBeUndefined()
    expect(prace(r).prace.size).toBe(0)
  })
})
