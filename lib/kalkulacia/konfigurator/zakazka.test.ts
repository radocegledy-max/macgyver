/**
 * Väzba dlaždice na obsah zákazky (docs/KONFIGURATOR-REZIA.md J-N6-1 – J-N6-3, docs/KOLO-K17.md U11): obsah ostatných
 * konfigurátorov, vyhodnotenie väzby, štart „Podľa zákazky“ (iba pridáva) a dlaždice na doplnenie.
 */
import { describe, expect, it } from 'vitest'
import type { Rozpocet } from '../typy'
import { novaPolozka, novyModul, novyRozpocet } from '@/lib/testy/tvorba'
import { idVyskytov, miestnostiVzoru } from '@/lib/testy/konfigurator'
import { definiciaK17, konfigK17, vyskytK17 } from '@/lib/testy/jadro-k17'
import { VYCHODZI_VYPOCET_MIESTNOSTI } from './miestnosti'
import { pridajZoStartu } from './volby'
import { dlazdiceNaDoplnenie, modulyVazieb, normalizujSlovo, obsahDefinicie, obsahZakazky, platiVazba, startDoplnenia, zodpovedaZaciatku } from './zakazka'

/** Zákazka: Stavba – práca s pokládkou dlažby a demontážou okien, Okná s oknom, vypnuté Dvere s dverami. */
function rozpocet(zmena: Partial<Rozpocet> = {}): Rozpocet {
  return novyRozpocet({
    vymery: [{ kod: 'plocha', nazov: 'Plocha', mj: 'm²', poradie: 1, hodnota: '4', vyraz: null }],
    moduly: [
      novyModul({
        kod: 'stavba-praca',
        nazov: 'Stavba – práca',
        sekcie: [
          { id: 's1', nazov: 'Obklady a dlažby', poradie: 1 },
          { id: 's2', nazov: 'Búracie práce', poradie: 2 },
        ],
        polozky: [
          novaPolozka({ id: 'a', predmet: 'Pokládka dlažby 60 × 60 – Kúpeľňa', mnozstvo: '5.67' }),
          novaPolozka({ id: 'b', sekciaId: 's2', predmet: 'Demontáž okien', mnozstvo: '3' }),
          novaPolozka({ id: 'c', predmet: 'Obklad mimo súčtu', zapocitana: false }),
          novaPolozka({ id: 'd', predmet: 'Montáž zárubní', mnozstvo: '0' }),
          novaPolozka({ id: 'e', predmet: 'Penetrácia', mnozstvo: null, vazba: 'plocha' }),
          novaPolozka({ id: 'f', predmet: 'Sadrokartón', mnozstvo: null, vazba: 'nic' }),
        ],
      }),
      novyModul({ kod: 'okna', nazov: 'Okná', poradie: 7, polozky: [novaPolozka({ id: 'o', predmet: 'Okno 2-krídlové', mnozstvo: '2' })] }),
      novyModul({ kod: 'dvere', nazov: 'Dvere', poradie: 11, zapnuty: false, polozky: [novaPolozka({ id: 'x', predmet: 'Dvere otočné' })] }),
      novyModul({ kod: 'mobiliar', nazov: 'Mobiliár', poradie: 16, polozky: [] }),
    ],
    ...zmena,
  })
}

describe('obsah zákazky', () => {
  it('iba zapnuté moduly z kódov, započítané položky s kladným množstvom (aj naviazaným na výmeru), predmet a sekcia', () => {
    const o = obsahZakazky(rozpocet(), ['stavba-praca', 'okna', 'dvere', 'mobiliar', 'nic'])
    expect(Object.keys(o)).toEqual(['stavba-praca', 'okna', 'mobiliar'])
    expect(o['stavba-praca']).toEqual({
      nazov: 'Stavba – práca',
      polozky: [
        { predmet: 'Pokládka dlažby 60 × 60 – Kúpeľňa', sekcia: 'Obklady a dlažby' },
        { predmet: 'Demontáž okien', sekcia: 'Búracie práce' },
        { predmet: 'Penetrácia', sekcia: 'Obklady a dlažby' },
      ],
    })
    expect(o.mobiliar?.polozky).toEqual([])
    const bezSekcie = rozpocet()
    ;(bezSekcie.moduly[1] as Rozpocet['moduly'][number]).sekcie = []
    expect(obsahZakazky(bezSekcie, ['okna']).okna?.polozky).toEqual([{ predmet: 'Okno 2-krídlové', sekcia: '' }])
  })

  it('začiatky slov bez diakritiky: „dlazb“ sedí na „Pokládka dlažby“, „montaz“ nesedí na „Demontáž“', () => {
    expect(normalizujSlovo('  Pokládka – DLAŽBY!  ')).toBe('pokladka dlazby')
    expect(zodpovedaZaciatku('Pokládka dlažby', ['dlazb'])).toBe(true)
    expect(zodpovedaZaciatku('Demontáž okien', ['montaz'])).toBe(false)
    expect(zodpovedaZaciatku('Demontáž okien', ['demont', 'x'])).toBe(true)
    expect(zodpovedaZaciatku('Okno', ['–'])).toBe(false)
  })

  it('väzba: vždy; modul s hocijakou položkou; predmet, sekcia, „okrem“; OR cez obsahy a zdroje v poradí', () => {
    const o = obsahZakazky(rozpocet(), ['stavba-praca', 'okna', 'dvere', 'mobiliar'])
    expect(platiVazba({ vzdy: true }, o)).toEqual({ plati: true, zdroje: [] })
    expect(platiVazba({ obsah: [{ modul: 'okna', co: 'okná' }] }, o)).toEqual({ plati: true, zdroje: [{ modul: 'okna', co: 'okná' }] })
    expect(platiVazba({ obsah: [{ modul: 'dvere', co: 'dvere' }] }, o).plati).toBe(false)
    expect(platiVazba({ obsah: [{ modul: 'mobiliar', co: 'nábytok' }] }, o).plati).toBe(false)
    // „okn“ nie je začiatok slova „okien“ – väzba vymenuje tvary
    expect(platiVazba({ obsah: [{ modul: 'stavba-praca', predmet: ['okn'], co: 'okná' }] }, o).plati).toBe(false)
    expect(platiVazba({ obsah: [{ modul: 'stavba-praca', predmet: ['okn', 'okien'], co: 'okná' }] }, o).plati).toBe(true)
    expect(platiVazba({ obsah: [{ modul: 'stavba-praca', predmet: ['okien'], okrem: ['demont'], co: 'okná' }] }, o).plati).toBe(false)
    expect(platiVazba({ obsah: [{ modul: 'stavba-praca', sekcia: ['burac'], co: 'búranie' }] }, o).plati).toBe(true)
    expect(platiVazba({ obsah: [{ modul: 'stavba-praca', sekcia: ['burac'], predmet: ['dlazb'], co: 'x' }] }, o).plati).toBe(false)
    expect(
      platiVazba(
        {
          obsah: [
            { modul: 'dvere', co: 'dvere' },
            { modul: 'stavba-praca', predmet: ['dlazb', 'obklad'], co: 'dlažba alebo obklad' },
            { modul: 'okna', co: 'okná' },
          ],
        },
        o,
      ),
    ).toEqual({
      plati: true,
      zdroje: [
        { modul: 'stavba-praca', co: 'dlažba alebo obklad' },
        { modul: 'okna', co: 'okná' },
      ],
    })
  })

  it('moduly väzieb definície bez duplicít (aj v detailoch) a obsah pre definíciu', () => {
    const d = definiciaK17()
    expect(modulyVazieb(d)).toEqual(['okna'])
    const k = d.kroky[3]!
    k.detaily = { nazov: 'Detaily', podmienka: { krok: 'rezia' }, dlazdice: [{ ...k.dlazdice[0]!, id: 'dohlad2', kZakazke: { obsah: [{ modul: 'okna', co: 'okná' }, { modul: 'dvere', co: 'dvere' }] } }] }
    expect(modulyVazieb(d)).toEqual(['okna', 'dvere'])
    expect(Object.keys(obsahDefinicie(rozpocet(), d))).toEqual(['okna'])
  })
})

describe('štart „Podľa zákazky“ a doplnenie', () => {
  const m = miestnostiVzoru()
  const start = (konfig = konfigK17(), obsah = obsahDefinicie(rozpocet(), definiciaK17()), d = definiciaK17()) =>
    pridajZoStartu(d, d.rychleStarty[1]!, konfig, m, VYCHODZI_VYPOCET_MIESTNOSTI, idVyskytov(), undefined, undefined, obsah)

  it('pridá dlaždice s platnou väzbou (aj „vždy“) s predvoleným výskytom a povie podľa čoho', () => {
    const r = start()
    expect(r.pridane).toEqual([
      { dlazdica: 'dohlad', vyskyty: 1 },
      { dlazdica: 'koordinacia', vyskyty: 1 },
    ])
    expect(r.konfig.dlazdice.koordinacia?.vyskyty[0]).toMatchObject({ kusy: null })
    expect(r.zdroje).toEqual([{ modul: 'okna', co: 'okná' }])
  })

  it('bez okien iba „vždy“; bez obsahu nič; skrytá sa nepridá; iba pridáva (zapnutá ostane, povie sa)', () => {
    const bezOkien = rozpocet()
    bezOkien.moduly = bezOkien.moduly.filter((x) => x.kod !== 'okna')
    expect(start(konfigK17(), obsahDefinicie(bezOkien, definiciaK17())).pridane.map((x) => x.dlazdica)).toEqual(['koordinacia'])
    const d = definiciaK17()
    expect(pridajZoStartu(d, d.rychleStarty[1]!, konfigK17(), m, VYCHODZI_VYPOCET_MIESTNOSTI, idVyskytov()).pridane).toEqual([])
    const skryta = definiciaK17()
    skryta.kroky[3]!.dlazdice[1]!.skryta = true
    expect(start(konfigK17(), undefined, skryta).pridane.map((x) => x.dlazdica)).toEqual(['dohlad'])
    const uz = konfigK17({ koordinacia: [vyskytK17('r1', { kusy: '8' })] })
    const r = start(uz)
    expect(r.pridane.map((x) => x.dlazdica)).toEqual(['dohlad'])
    expect(r.konfig.dlazdice.koordinacia?.vyskyty[0]?.kusy).toBe('8')
    expect(r.preskocene.map((x) => [x.dlazdica.id, x.dovod])).toEqual([['koordinacia', 'zapnuta']])
    expect(start(konfigK17({ dohlad: [vyskytK17('a')], koordinacia: [vyskytK17('b')] })).pridane).toEqual([])
  })

  it('dlaždice na doplnenie: s platnou väzbou a bez stavu v module (vypnutá ani odobratá sa neponúkne)', () => {
    const d = definiciaK17()
    const o = obsahDefinicie(rozpocet(), d)
    expect(dlazdiceNaDoplnenie(d, konfigK17(), o)).toEqual([
      { id: 'dohlad', nazov: 'Dohľad pri osádzaní okien', zdroje: [{ modul: 'okna', co: 'okná' }] },
      { id: 'koordinacia', nazov: 'Koordinácia', zdroje: [] },
    ])
    const vypnuta = { ...konfigK17(), dlazdice: { dohlad: { zapnuta: false, vyskyty: [] } } }
    expect(dlazdiceNaDoplnenie(d, vypnuta, o).map((x) => x.id)).toEqual(['koordinacia'])
    expect(startDoplnenia(d, vypnuta, o)?.vyskyty).toEqual([{ dlazdica: 'koordinacia', miestnosti: null, parametre: {}, mnozstvo: null }])
    expect(startDoplnenia(d, { dlazdice: { ...vypnuta.dlazdice, koordinacia: { zapnuta: true, vyskyty: [vyskytK17('x')] } } }, o)).toBeNull()
    const skryta = definiciaK17()
    skryta.kroky[3]!.dlazdice[0]!.skryta = true
    expect(dlazdiceNaDoplnenie(skryta, konfigK17(), o).map((x) => x.id)).toEqual(['koordinacia'])
  })
})
