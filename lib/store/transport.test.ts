import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { PrihlasenyPouzivatel } from '@/lib/auth/straz'
import type { Davka } from '@/lib/operacie'

import { TEXTY } from './texty'

const stav = vi.hoisted(() => ({ pouzivatel: null as PrihlasenyPouzivatel | null, smie: false }))

vi.mock('@/lib/auth/straz', () => ({
  ziskajPouzivatela: async () => stav.pouzivatel,
  smieUpravovat: async () => stav.smie,
}))

const { ulozit } = await import('./transport')

const ROZPOCTAR: PrihlasenyPouzivatel = {
  id: 'u1',
  meno: 'Eva',
  email: 'eva@test.sk',
  rola: 'rozpoctar',
  dvojfaktor: false,
  musiZmenitHeslo: false,
  relaciaId: 'r1',
}

function davka(zmena: Partial<Davka> = {}): Davka {
  return {
    id: '7f0c9a52-5d0e-4f41-9a55-1d6f1c1b2a33',
    verziaRozpoctuId: 'vzor-1',
    operacie: [
      { typ: 'polozka.uprav', modul: 'stavba-praca', id: 'stavba-praca-r7', zmeny: { mnozstvo: '4' } },
      { typ: 'polozka.odstran', modul: 'stavba-praca', id: 'stavba-praca-r8' },
    ],
    ocakavaneVerzie: { 'polozka:stavba-praca-r7': 3, 'polozka:stavba-praca-r8': 1 },
    zdroj: 'rucne',
    spatZnova: null,
    navrhId: null,
    ...zmena,
  }
}

describe('transport ukladania (dočasná server action)', () => {
  beforeEach(() => {
    stav.pouzivatel = ROZPOCTAR
    stav.smie = true
  })

  it('platná dávka: nové verzie dotknutých entít, odstránená entita null, nová entita od 1', async () => {
    expect(await ulozit(davka())).toEqual({ ok: true, verzie: { 'polozka:stavba-praca-r7': 4, 'polozka:stavba-praca-r8': null } })
    const nova = davka({ operacie: [davka().operacie[0]!], ocakavaneVerzie: { 'polozka:stavba-praca-r7': null } })
    expect(await ulozit(nova)).toEqual({ ok: true, verzie: { 'polozka:stavba-praca-r7': 1 } })
  })

  it('neplatná dávka → „neplatne“', async () => {
    expect(await ulozit(davka({ id: 'nie je id!' }))).toEqual({ ok: false, dovod: 'neplatne', sprava: TEXTY.neplatne })
  })

  it('bez prihlásenia alebo bez práva meniť → „pristup“', async () => {
    stav.smie = false
    expect(await ulozit(davka())).toEqual({ ok: false, dovod: 'pristup', sprava: TEXTY.ibaCitanie })
    stav.pouzivatel = null
    expect(await ulozit(davka())).toEqual({ ok: false, dovod: 'pristup', sprava: TEXTY.ibaCitanie })
  })
})
