import { describe, expect, it } from 'vitest'
import type { KartaZakazky } from '@/lib/pohlady/zakazky'
import { zhrnutieDashboardu } from './zhrnutie'

function karta(overrides: Partial<KartaZakazky> = {}): KartaZakazky {
  return {
    id: 'z-1',
    cislo: '2026-001',
    nazov: 'Byt 3+1',
    popis: 'verzia 1',
    verziaId: 'v-1',
    cisloVerzie: 1,
    pocetVerzii: 1,
    bezDph: '10000.00',
    sDph: '12300.00',
    zisk: '2000.00',
    odznak: '',
    ton: 'profit',
    aktivna: false,
    odoslana: false,
    zmenene: '1. 12. 2026',
    zmeneneKedy: '2026-12-01T10:00:00.000Z',
    zmeneneKto: 'Radovan Ceglédy',
    stav: 'rozpracovane',
    klient: { meno: 'Klient', adresa: 'Rimavská Sobota', email: null, telefon: null, ico: null, dic: null, icDph: null, vies: null },
    firma: { id: 'f-1', nazov: 'Správcovia' },
    verziaRiadku: 1,
    archivovana: false,
    aiPovolene: true,
    ...overrides,
  }
}

describe('zhrnutieDashboardu', () => {
  it('presne spočíta aktívne, rozpracované, odoslané a zoradí posledné zákazky', () => {
    const z = zhrnutieDashboardu([
      karta({ id: '1', stav: 'rozpracovane', bezDph: '12500.50', zmeneneKedy: '2026-12-01T08:00:00Z' }),
      karta({ id: '2', stav: 'odoslane', bezDph: '40000.25', zmeneneKedy: '2026-12-01T12:00:00Z' }),
      karta({ id: '3', stav: 'schvalene', bezDph: '20000.00', zmeneneKedy: '2026-12-01T09:00:00Z' }),
      karta({ id: '4', stav: 'ukoncene', bezDph: '99999.00', zmeneneKedy: '2026-11-20T09:00:00Z' }),
    ])
    expect(z.pocetAktivnych).toBe(3)
    expect(z.pocetRozpracovanych).toBe(1)
    expect(z.pocetOdoslanych).toBe(1)
    expect(z.pocetSchvalenychARealizacie).toBe(1)
    expect(z.pocetUkoncenych).toBe(1)
    expect(z.objemAktivnychBezDph).toBe('72500.75')
    expect(z.objemOdoslanychBezDph).toBe('60000.25')
    expect(z.posledne.map((k) => k.id)).toEqual(['2', '3', '1', '4'])
  })

  it('prázdny zoznam vráti nuly bez chýb', () => {
    const z = zhrnutieDashboardu([])
    expect(z.pocetAktivnych).toBe(0)
    expect(z.objemAktivnychBezDph).toBe('0.00')
    expect(z.posledne).toEqual([])
  })
})
