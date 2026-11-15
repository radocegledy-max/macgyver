import { describe, expect, it } from 'vitest'
import { DEFINICIA_01_ID } from '@/lib/testy/konfigurator'
import { KLASICKA, POVODNA, zakazkaSVolbami } from '@/lib/testy/integracie'
import { adresaKroku, BEZ_KONFIGURATOROV, definiciaModulu, jeDynamicky, skokNaPolozku } from './ciel'

const { rozpocet, konfiguratory, riadok } = zakazkaSVolbami()
const stavba = rozpocet.moduly[0]!
const dlazba = riadok('dlazba')
const vyskytDlazby = stavba.konfig!.dlazdice.dlazba!.vyskyty[0]!.id

describe('modul s novým ovládaním a jeho definícia (§6.1)', () => {
  it('voľby alebo aktívna definícia = dynamický, aj bez volieb; klasický modul nie', () => {
    expect(jeDynamicky(stavba, konfiguratory)).toBe(true)
    expect(jeDynamicky({ kod: 'stavba-praca', konfig: null }, konfiguratory)).toBe(true)
    expect(jeDynamicky({ kod: 'stavba-praca', konfig: null }, BEZ_KONFIGURATOROV)).toBe(false)
    expect(jeDynamicky(stavba, BEZ_KONFIGURATOROV)).toBe(true)
    expect(jeDynamicky({ kod: 'podlaha', konfig: null }, konfiguratory)).toBe(false)
  })

  it('definícia: pripnutá revízia volieb, inak aktívna; chýbajúca = null', () => {
    expect(definiciaModulu(stavba, konfiguratory)?.modulKod).toBe('stavba-praca')
    expect(definiciaModulu({ kod: 'stavba-praca', konfig: null }, konfiguratory)?.modulKod).toBe('stavba-praca')
    expect(definiciaModulu({ kod: 'podlaha', konfig: null }, konfiguratory)).toBeNull()
    expect(definiciaModulu(stavba, { definicie: {}, aktivne: { 'stavba-praca': DEFINICIA_01_ID } })).toBeNull()
  })

  it('adresa kroku: index v definícii, prvý krok bez parametra, neznámy krok = prvý', () => {
    const def = definiciaModulu(stavba, konfiguratory)
    expect(adresaKroku('stavba-praca', def, 'podlahy')).toBe('/modul/stavba-praca?krok=4')
    expect(adresaKroku('stavba-praca', def, 'buranie')).toBe('/modul/stavba-praca')
    expect(adresaKroku('stavba-praca', def, 'nie')).toBe('/modul/stavba-praca')
    expect(adresaKroku('stavba-praca', null, 'podlahy')).toBe('/modul/stavba-praca')
  })
})

describe('skok na položku (§6.5, cez cielPolozky)', () => {
  it('generovaný riadok → výskyt v kroku jeho dlaždice; pole ceny pri „bez ceny“; súčasť na výskyt hlavného riadku', () => {
    expect(skokNaPolozku(rozpocet, 'stavba-praca', dlazba.id, konfiguratory)).toEqual({
      druh: 'vyskyt',
      ziadost: { druh: 'vyskyt', vyskyt: vyskytDlazby },
      adresa: '/modul/stavba-praca?krok=4',
    })
    expect(skokNaPolozku(rozpocet, 'stavba-praca', riadok('dlazba', 'spar').id, konfiguratory, { pole: 'cena' })).toEqual({
      druh: 'vyskyt',
      ziadost: { druh: 'vyskyt', vyskyt: vyskytDlazby, pole: 'cena' },
      adresa: '/modul/stavba-praca?krok=4',
    })
    // detail kroku Obklady a vlastná práca v Závere
    expect(skokNaPolozku(rozpocet, 'stavba-praca', riadok('silikon').id, konfiguratory)?.adresa).toBe('/modul/stavba-praca?krok=5')
    const vlastna = stavba.polozky.find((p) => p.konfigKluc === 'vl-1:hl')!
    expect(skokNaPolozku(rozpocet, 'stavba-praca', vlastna.id, konfiguratory, { pole: 'cena' })).toEqual({
      druh: 'vyskyt',
      ziadost: { druh: 'vyskyt', vyskyt: 'vl-1', pole: 'cena' },
      adresa: '/modul/stavba-praca?krok=7',
    })
  })

  it('pôvodná položka modulu s definíciou → tabuľkový pohľad na riadok (focus do Nákup / MJ iba s poľom ceny)', () => {
    expect(skokNaPolozku(rozpocet, 'stavba-praca', POVODNA, konfiguratory, { pole: 'cena' })).toEqual({
      druh: 'tabulka',
      ziadost: { druh: 'polozka', id: POVODNA, fokus: true },
      adresa: '/modul/stavba-praca?pohlad=tabulka',
    })
    expect(skokNaPolozku(rozpocet, 'stavba-praca', POVODNA, konfiguratory)?.ziadost).toEqual({ druh: 'polozka', id: POVODNA, fokus: false })
  })

  it('klasický konfigurátor → doterajší skok do skladania; neznáma položka alebo modul → null', () => {
    expect(skokNaPolozku(rozpocet, 'podlaha', KLASICKA, konfiguratory)).toEqual({
      druh: 'skladanie',
      ziadost: { druh: 'polozka', id: KLASICKA, fokus: false },
      adresa: '/modul/podlaha',
    })
    expect(skokNaPolozku(rozpocet, 'stavba-praca', 'nie', konfiguratory)).toBeNull()
    expect(skokNaPolozku(rozpocet, 'nie', POVODNA, konfiguratory)).toBeNull()
  })

  it('bez definícií na klientovi (zákazka bez dynamických konfigurátorov) ostane výskyt na prvom kroku', () => {
    expect(skokNaPolozku(rozpocet, 'stavba-praca', dlazba.id, BEZ_KONFIGURATOROV)).toMatchObject({ druh: 'vyskyt', adresa: '/modul/stavba-praca' })
  })
})
