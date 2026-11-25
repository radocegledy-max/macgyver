import { describe, expect, it, vi } from 'vitest'
import { resolve } from 'node:path'
import { normalizujIcDph, overenePre, textIcDph } from './normalizuj'
import { LIMIT_MS, overVoVies, vysledokZOdpovede } from './sluzba'
import { adresaZVies, datumOverenia, prevzatieZVies, textNeplatneho, textPlatneho } from './texty'
import { naUlozenie } from './typy'
import { viesPreIcDph } from './vstupy'

/** Živá odpoveď VIES z 24. 11. 2026 (verejne známe číslo Google Ireland) – mapovanie musí na ňu sedieť. */
const ZIVA_PLATNA = {
  isValid: true,
  requestDate: '2026-11-24T21:35:52.814Z',
  userError: 'VALID',
  name: 'GOOGLE IRELAND LIMITED',
  address: '3RD FLOOR, GORDON HOUSE, BARROW STREET, DUBLIN 4',
  requestIdentifier: '',
  originalVatNumber: '6388047V',
  vatNumber: '6388047V',
  viesApproximate: { name: '---', street: '---' },
}
const ZIVA_NEPLATNA = { isValid: false, requestDate: '2026-11-24T21:35:52.902Z', userError: 'INVALID', name: '---', address: '---' }

const odpoved = (telo: unknown, status = 200) => new Response(JSON.stringify(telo), { status, headers: { 'content-type': 'application/json' } })

describe('normalizácia IČ DPH', () => {
  it('medzery, bodky, malé písmená, „SK 2020…“, iba 10 číslic = SK, GR → EL, XI', () => {
    expect(textIcDph(' sk 2020 123 456 ')).toBe('SK2020123456')
    expect(textIcDph('2020123456')).toBe('SK2020123456')
    expect(textIcDph('GR-123.456.789')).toBe('EL123456789')
    expect(textIcDph('')).toBe('')
    expect(normalizujIcDph('sk2020123456')).toEqual({ ok: true, icDph: 'SK2020123456', krajina: 'SK', cislo: '2020123456' })
    expect(normalizujIcDph('XI 123456789')).toMatchObject({ ok: true, krajina: 'XI' })
    expect(normalizujIcDph('ie6388047v')).toMatchObject({ ok: true, icDph: 'IE6388047V' })
    expect(normalizujIcDph('ATU12345678')).toMatchObject({ ok: true })
    expect(normalizujIcDph('NL123456789B01')).toMatchObject({ ok: true })
  })

  it('zlý tvar sa do VIES neposiela: prázdne, neznáma krajina, zlý počet číslic', () => {
    expect(normalizujIcDph('  ')).toMatchObject({ ok: false, dovod: 'prazdne' })
    expect(normalizujIcDph('US123456789')).toMatchObject({ ok: false, dovod: 'krajina' })
    expect(normalizujIcDph('12345')).toMatchObject({ ok: false, dovod: 'krajina' })
    expect(normalizujIcDph('SK12345')).toMatchObject({ ok: false, dovod: 'tvar', sprava: expect.stringContaining('krajinu SK') })
    expect(normalizujIcDph('EL12')).toMatchObject({ ok: false, sprava: expect.stringContaining('Grécko (EL)') })
    expect(normalizujIcDph('XI1')).toMatchObject({ ok: false, sprava: expect.stringContaining('Severné Írsko') })
  })

  it('uložený výsledok platí iba pre to isté číslo', () => {
    const v = { icDph: 'SK2020123456' }
    expect(overenePre(v, 'sk 2020 123 456')).toBe(true)
    expect(overenePre(v, 'SK2020123457')).toBe(false)
    expect(overenePre(v, '')).toBe(false)
    expect(overenePre(null, 'SK2020123456')).toBe(false)
    expect(viesPreIcDph(undefined, 'SK1')).toBeUndefined()
    expect(viesPreIcDph(null, 'SK1')).toBeNull()
    expect(viesPreIcDph({ icDph: 'SK2020123456' }, 'SK2020123456')).toEqual({ icDph: 'SK2020123456' })
    expect(viesPreIcDph({ icDph: 'SK2020123456' }, 'SK2020999999')).toBeNull()
    expect(viesPreIcDph({ icDph: '' }, '')).toBeNull()
  })
})

describe('služba VIES (bez siete – vstreknutý fetch)', () => {
  it('živá platná odpoveď → názov, adresa, čas; volá sa iba overované číslo s Accept: application/json', async () => {
    const f = vi.fn(async () => odpoved(ZIVA_PLATNA))
    const v = await overVoVies('ie 6388047v', { fetch: f as unknown as typeof fetch })
    expect(v).toEqual({ stav: 'platne', icDph: 'IE6388047V', kedy: '2026-11-24T21:35:52.814Z', nazov: 'GOOGLE IRELAND LIMITED', adresa: '3RD FLOOR, GORDON HOUSE, BARROW STREET, DUBLIN 4' })
    expect(f).toHaveBeenCalledTimes(1)
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://ec.europa.eu/taxation_customs/vies/rest-api/ms/IE/vat/6388047V')
    expect(init.headers).toEqual({ Accept: 'application/json' })
    expect(init.signal).toBeInstanceOf(AbortSignal)
    expect(naUlozenie(v)).toEqual({ stav: 'platne', icDph: 'IE6388047V', kedy: '2026-11-24T21:35:52.814Z', nazov: 'GOOGLE IRELAND LIMITED', adresa: '3RD FLOOR, GORDON HOUSE, BARROW STREET, DUBLIN 4' })
  })

  it('neplatné, „---“ = bez údaja, adresa po riadkoch, chýbajúci čas = teraz', () => {
    expect(vysledokZOdpovede(ZIVA_NEPLATNA, 'SK1')).toEqual({ stav: 'neplatne', icDph: 'SK1', kedy: '2026-11-24T21:35:52.902Z', nazov: '', adresa: '' })
    const teraz = () => new Date('2026-11-24T10:00:00Z')
    expect(vysledokZOdpovede({ isValid: true, name: '---', address: 'Hlavná 1\n\n 811 01 Bratislava ' }, 'SK1', teraz)).toEqual({
      stav: 'platne',
      icDph: 'SK1',
      kedy: '2026-11-24T10:00:00.000Z',
      nazov: '',
      adresa: 'Hlavná 1\n811 01 Bratislava',
    })
    expect(vysledokZOdpovede({ isValid: false, userError: 'INVALID_INPUT' }, 'SK1')).toMatchObject({ stav: 'zly-tvar' })
    for (const chyba of ['MS_UNAVAILABLE', 'MS_MAX_CONCURRENT_REQ', 'GLOBAL_MAX_CONCURRENT_REQ', 'SERVICE_UNAVAILABLE', 'TIMEOUT', undefined]) {
      expect(vysledokZOdpovede({ isValid: false, userError: chyba }, 'SK1')).toEqual({ stav: 'nedostupne', sprava: 'VIES práve neodpovedá, skúste to o chvíľu.' })
    }
    expect(naUlozenie({ stav: 'nedostupne', sprava: 'x' })).toBeNull()
  })

  it('okamžitá sieťová chyba → druhý pokus; dvakrát = nedostupné (nie neplatné); HTTP chyba a zlé JSON = nedostupné', async () => {
    const raz = vi.fn().mockRejectedValueOnce(new TypeError('fetch failed')).mockResolvedValueOnce(odpoved(ZIVA_PLATNA))
    expect(await overVoVies('IE6388047V', { fetch: raz })).toMatchObject({ stav: 'platne' })
    expect(raz).toHaveBeenCalledTimes(2)
    // oba pokusy majú ten istý limit (8 s na celé overenie, nie 8 s na pokus)
    const [[, init1], [, init2]] = raz.mock.calls as unknown as [[string, RequestInit], [string, RequestInit]]
    expect(init2.signal).toBe(init1.signal)
    const dvakrat = vi.fn().mockRejectedValue(new TypeError('fetch failed'))
    expect(await overVoVies('IE6388047V', { fetch: dvakrat })).toEqual({ stav: 'nedostupne', sprava: expect.any(String) })
    expect(dvakrat).toHaveBeenCalledTimes(2)
    expect(await overVoVies('IE6388047V', { fetch: vi.fn(async () => odpoved({}, 503)) })).toMatchObject({ stav: 'nedostupne' })
    expect(await overVoVies('IE6388047V', { fetch: vi.fn(async () => new Response('<html>', { status: 200 })) })).toMatchObject({ stav: 'nedostupne' })
    expect(LIMIT_MS).toBe(8000)
  })

  it('časový limit → jediný pokus a hneď nedostupné (používateľ nečaká 2 × 8 s)', async () => {
    for (const chyba of [new DOMException('časový limit', 'TimeoutError'), new DOMException('prerušené', 'AbortError')]) {
      const f = vi.fn().mockRejectedValue(chyba)
      expect(await overVoVies('IE6388047V', { fetch: f })).toEqual({ stav: 'nedostupne', sprava: 'VIES práve neodpovedá, skúste to o chvíľu.' })
      expect(f).toHaveBeenCalledTimes(1)
    }
    // sieťová chyba až po vypršaní limitu (pomalé spojenie) sa tiež neopakuje
    const vyprsany = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(AbortSignal.abort(new DOMException('časový limit', 'TimeoutError')))
    try {
      const f = vi.fn().mockRejectedValue(new TypeError('fetch failed'))
      expect(await overVoVies('IE6388047V', { fetch: f })).toMatchObject({ stav: 'nedostupne' })
      expect(f).toHaveBeenCalledTimes(1)
      expect(vyprsany).toHaveBeenCalledWith(LIMIT_MS)
    } finally {
      vyprsany.mockRestore()
    }
  })

  it('zlý tvar sa neposiela; bez vstreknutého fetch a mocku test skončí chybou (žiadna skutočná služba)', async () => {
    const f = vi.fn()
    expect(await overVoVies('SK123', { fetch: f })).toMatchObject({ stav: 'zly-tvar' })
    expect(f).not.toHaveBeenCalled()
    const mock = process.env.VIES_MOCK_SUBOR
    delete process.env.VIES_MOCK_SUBOR
    await expect(overVoVies('IE6388047V')).rejects.toThrow('Testy nesmú volať skutočný VIES')
    if (mock !== undefined) process.env.VIES_MOCK_SUBOR = mock
  })

  it('mock zo súboru (E2E): platné, neplatné, nedostupné, sieť', async () => {
    const povodny = process.env.VIES_MOCK_SUBOR
    process.env.VIES_MOCK_SUBOR = 'e2e/vies-mock.json'
    try {
      expect(await overVoVies('SK2020000001')).toMatchObject({ stav: 'platne', nazov: 'VZOROVÁ STAVEBNÁ s. r. o.', adresa: 'Skúšobná 12\n811 01 Bratislava' })
      expect(await overVoVies('SK2020000002')).toMatchObject({ stav: 'neplatne' })
      expect(await overVoVies('SK2020999999')).toMatchObject({ stav: 'neplatne' })
      expect(await overVoVies('SK2020000003')).toMatchObject({ stav: 'nedostupne' })
      expect(await overVoVies('SK2020000004')).toMatchObject({ stav: 'nedostupne' })
      expect(await overVoVies('DE123456789')).toMatchObject({ stav: 'platne', nazov: '', adresa: '' })
      // absolútna cesta (standalone server mení pracovný priečinok – relatívnu hľadá aj od PWD)
      process.env.VIES_MOCK_SUBOR = resolve('e2e/vies-mock.json')
      expect(await overVoVies('SK2020000006')).toMatchObject({ stav: 'platne', nazov: 'ODBERATEĽ VZOR a. s.' })
    } finally {
      if (povodny === undefined) delete process.env.VIES_MOCK_SUBOR
      else process.env.VIES_MOCK_SUBOR = povodny
    }
  })
})

describe('texty prvku Overiť vo VIES', () => {
  const v = { stav: 'platne' as const, icDph: 'SK2020000001', kedy: '2026-11-24T22:30:00Z', nazov: 'VZOROVÁ s. r. o.', adresa: 'Skúšobná 12\n811 01 Bratislava' }

  it('riadok výsledku a dátum v Bratislave', () => {
    // 22:30 UTC = 23:30 v Bratislave, ešte 24. 11.
    expect(datumOverenia(v.kedy)).toBe('24. 11. 2026')
    expect(datumOverenia('zly')).toBe('')
    expect(textPlatneho(v)).toBe('Platné IČ DPH · VZOROVÁ s. r. o., Skúšobná 12, 811 01 Bratislava · overené 24. 11. 2026')
    expect(textPlatneho({ ...v, nazov: '', adresa: '' })).toBe('Platné IČ DPH · overené 24. 11. 2026')
    expect(textNeplatneho(v)).toBe('IČ DPH nie je vo VIES platné · overené 24. 11. 2026')
    expect(textNeplatneho({ kedy: '' })).toBe('IČ DPH nie je vo VIES platné')
    expect(adresaZVies('A\n B \n', false)).toBe('A\nB')
  })

  it('Použiť názov a adresu: prázdne polia hneď, vyplnené inak = rozdiel, rovnaké = nič', () => {
    expect(prevzatieZVies(v, { nazov: '', adresa: '' }, true)).toEqual({
      nove: { nazov: 'VZOROVÁ s. r. o.', adresa: 'Skúšobná 12, 811 01 Bratislava' },
      rozdiely: [],
      nic: false,
    })
    const inak = prevzatieZVies(v, { nazov: 'Vzorová', adresa: 'Skúšobná 12, 811 01 Bratislava' }, true)
    expect(inak.rozdiely).toEqual([{ pole: 'nazov', popis: 'Názov', terajsie: 'Vzorová', nove: 'VZOROVÁ s. r. o.' }])
    expect(prevzatieZVies(v, { nazov: 'VZOROVÁ  s. r. o.', adresa: 'Skúšobná 12\n811 01 Bratislava' }, false)).toMatchObject({ rozdiely: [], nic: true })
    // VIES bez údajov (napr. Nemecko) – nič na prevzatie, polia ostanú
    expect(prevzatieZVies({ nazov: '', adresa: '' }, { nazov: 'X', adresa: 'Y' }, true)).toEqual({ nove: { nazov: 'X', adresa: 'Y' }, rozdiely: [], nic: true })
  })
})
