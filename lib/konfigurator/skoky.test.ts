import { describe, expect, it } from 'vitest'
import type { Rozpocet } from '@/lib/kalkulacia'
import { aplikujDavku, novaPolozka } from '@/lib/operacie'
import { DEFINICIA_01_ID, definicia01, prazdnyKonfig, rozpocet01 } from '@/lib/testy/konfigurator'
import { operacieKonfiguratora } from './dynamicky/zosuladenie'
import { cielPolozky } from './skoky'

const DEF = { [DEFINICIA_01_ID]: definicia01() }
let n = 0
const noveId = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`
const vyskyt = (id: string) => ({ id, parametre: {}, miestnosti: ['m5'], vlastne: null, kusy: null, rozmer: null, sucasti: {} })

function pripravene(): Rozpocet {
  const r0 = rozpocet01()
  const konfig = prazdnyKonfig({
    dlazdice: { dlazba: { zapnuta: true, vyskyty: [vyskyt('d1')] }, 'x-1': { zapnuta: true, vyskyty: [vyskyt('v1')] } },
    vlastneDlazdice: [{ id: 'x-1', krok: 'zaver', nazov: 'Moja', mj: 'ks', katalog: null, mnozstvo: 'kusy' }],
  })
  const ops = operacieKonfiguratora(r0, DEF, { modul: 'stavba-praca', konfig }, noveId)
  const v = aplikujDavku(r0, ops)
  if (!v.ok) throw new Error(v.chyba.sprava)
  const sekcia = v.rozpocet.moduly[0]!.sekcie[0]!.id
  const s = aplikujDavku(v.rozpocet, [{ typ: 'polozka.pridaj', modul: 'stavba-praca', sekciaId: sekcia, polozka: novaPolozka('rucna', { predmet: 'Ručná' }) }])
  if (!s.ok) throw new Error(s.chyba.sprava)
  return s.rozpocet
}

describe('cieľ skoku na položku', () => {
  const r = pripravene()
  const id = (kluc: string) => r.moduly[0]!.polozky.find((p) => p.konfigKluc === kluc)!.id

  it('generovaný riadok → výskyt a krok (definícia, vlastná práca); súčasť; pole ceny', () => {
    expect(cielPolozky(r, 'stavba-praca', id('d1:hl'), { definicie: DEF })).toEqual({
      druh: 'vyskyt',
      vyskyt: 'd1',
      dlazdica: 'dlazba',
      krok: 'podlahy',
      sucast: null,
      ziadost: { druh: 'vyskyt', vyskyt: 'd1' },
    })
    expect(cielPolozky(r, 'stavba-praca', id('d1:spar'), { definicie: DEF, pole: 'cena' })).toMatchObject({
      sucast: 'spar',
      ziadost: { druh: 'vyskyt', vyskyt: 'd1', pole: 'cena' },
    })
    expect(cielPolozky(r, 'stavba-praca', id('v1:hl'))).toMatchObject({ druh: 'vyskyt', dlazdica: 'x-1', krok: 'zaver' })
    expect(cielPolozky(r, 'stavba-praca', id('d1:hl'))).toMatchObject({ krok: null })
  })

  it('pôvodná položka → tabuľka; neznáma položka alebo modul → null; výskyt, ktorý už nie je → tabuľka', () => {
    expect(cielPolozky(r, 'stavba-praca', 'rucna', { pole: 'cena' })).toEqual({ druh: 'tabulka', polozkaId: 'rucna', ziadost: { druh: 'polozka', id: 'rucna', fokus: true } })
    expect(cielPolozky(r, 'stavba-praca', 'nie')).toBeNull()
    expect(cielPolozky(r, 'nie', 'rucna')).toBeNull()
    const bezVyskytu: Rozpocet = { ...r, moduly: [{ ...r.moduly[0]!, konfig: { ...r.moduly[0]!.konfig!, dlazdice: {} } }] }
    expect(cielPolozky(bezVyskytu, 'stavba-praca', id('d1:hl'))).toMatchObject({ druh: 'tabulka', ziadost: { druh: 'polozka', fokus: false } })
  })
})
