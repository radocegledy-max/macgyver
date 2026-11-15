import { describe, expect, it } from 'vitest'

import { vypocitajZakazku } from '@/lib/kalkulacia'
import { polozka } from '@/lib/testy/data'
import { POVODNA, zakazkaSVolbami } from '@/lib/testy/integracie'
import { vzorovaZakazka } from '@/lib/testy/operacie'

import { novyKontextBehu, type DataAi } from './beh'
import { ChybaNastroja, NASTROJE } from './nastroje'
import { definicieNastrojov } from './slucka'

const data: DataAi = {
  katalog: async () => [
    {
      id: 'k1',
      nazov: 'Hydroizolácia sprchového kúta',
      mj: 'm2',
      modulKod: 'stavba-praca',
      ceny: [{ id: 'c1', platnostOd: '2026-01-01', nakupMj: '18', cennikovaCena: null, rabat: null, zdroj: 'cennik', zdrojPopis: '' }],
    },
  ],
  historiaCien: async () => [
    { zakazka: 'z1', predmet: 'Montáž kovania', mj: 'ks', nakupMj: '12', kedy: '2026-10-01' },
    { zakazka: 'z2', predmet: 'Montáž kovania', mj: 'ks', nakupMj: '14', kedy: '2026-09-01' },
  ],
  podobneZakazky: async () => [{ oznacenie: 'Zákazka 1', vytvorena: '2026-10-01', plocha: '36.64', zapnuteModuly: ['stavba-praca'], bezDph: '8893.58', naM2: '242.73', moduly: [] }],
  vzor: async () => null,
}

let n = 0
const kontext = () => novyKontextBehu({ rozpocet: vzorovaZakazka(), modulKod: 'stavba-praca', data, dnes: '2026-11-11', noveId: () => `id-${++n}` })
const nastroj = (nazov: string) => NASTROJE.find((x) => x.nazov === nazov)!
async function spusti(nazov: string, vstup: unknown, k = kontext()) {
  const t = nastroj(nazov)
  return { vysledok: (await t.spusti(t.schema.parse(vstup), k)) as Record<string, unknown>, k }
}

describe('nástroje modelu', () => {
  it('10 nástrojov so slovenským popisom a JSON schémou vstupu (bez $schema)', () => {
    const d = definicieNastrojov(NASTROJE)
    expect(d.map((x) => x.name)).toEqual([
      'citaj_zakazku', 'hladaj_v_katalogu', 'historia_podobnych_zakaziek', 'navrhni_moduly', 'navrhni_vymery',
      'navrhni_polozky', 'navrhni_cenu', 'navrhni_zmenu_prirazky', 'skontroluj_modul', 'prepocitaj_scenar',
    ])
    for (const t of d) {
      expect(t.description!.length).toBeGreaterThan(40)
      expect(t.input_schema).toMatchObject({ type: 'object', additionalProperties: false })
      expect(t.input_schema).not.toHaveProperty('$schema')
    }
  })

  it('navrhni_polozky: cena iba zo zdrojId (rovnaká MJ), väzba na výmeru, nová sekcia; nič neuloží', async () => {
    const k = kontext()
    await spusti('hladaj_v_katalogu', { dotaz: 'hydroizolácia' }, k)
    const { vysledok } = await spusti(
      'navrhni_polozky',
      { modul: 'stavba-praca', novaSekcia: 'Hydroizolácie', polozky: [{ predmet: 'Hydroizolácia sprchového kúta', mj: 'm2', mnozstvo: '4', zdrojId: 'K1' }, { predmet: 'Penetrácia', mj: 'm2', vazba: 'steny' }], dovod: 'test' },
      k,
    )
    expect(vysledok.polozky).toEqual([
      { id: 'id-2', predmet: 'Hydroizolácia sprchového kúta', cena: '18', zdroj: expect.stringContaining('katalógu') },
      { id: 'id-3', predmet: 'Penetrácia', cena: null, zdroj: null },
    ])
    expect(k.operacie.map((o) => o.typ)).toEqual(['sekcia.pridaj', 'polozka.pridaj', 'polozka.pridaj'])
    expect(vypocitajZakazku(k.pracovny).moduly['stavba-praca']!.polozky['id-3']!.mnozstvo).toBe('72.8')
    expect(k.rozpocet).toBe(vzorovaZakazka())
    await expect(spusti('navrhni_polozky', { modul: 'stavba-praca', polozky: [{ predmet: 'Kus', mj: 'ks', zdrojId: 'K1' }], dovod: '' }, k)).rejects.toThrow(ChybaNastroja)
    await expect(spusti('navrhni_polozky', { modul: 'stavba-praca', polozky: [{ predmet: 'Kus', vazba: 'neexistuje' }], dovod: '' }, k)).rejects.toThrow('najprv ju navrhni')
  })

  it('história: priemer zo zákaziek so zdrojId; prehľad podobných zákaziek', async () => {
    const k = kontext()
    const { vysledok } = await spusti('historia_podobnych_zakaziek', { predmet: 'montáž kovania', mj: 'ks', zakazky: true }, k)
    expect(vysledok.ceny).toEqual([{ zdrojId: 'H1', predmet: 'Montáž kovania', mj: 'ks', nakupMj: '13', popis: 'priemer z 2 zákaziek za 12 mesiacov', pocetZakaziek: 2, min: '12', max: '14' }])
    expect(vysledok.zakazky).toHaveLength(1)
    const kov = polozka(vzorovaZakazka(), 'stavba-praca', 40)
    const c = await spusti('navrhni_cenu', { polozkaId: kov.id, zdrojId: 'H1' }, k)
    expect(c.vysledok).toMatchObject({ nakupMj: '13', predajMj: '15.6', predajRiadku: '46.8', zdroj: 'priemer z 2 zákaziek za 12 mesiacov' })
    await expect(spusti('navrhni_cenu', { polozkaId: kov.id, zdrojId: 'H1' }, k)).rejects.toThrow('už nákupnú cenu má')
    await expect(spusti('historia_podobnych_zakaziek', {}, k)).rejects.toThrow('Zadaj predmet')
  })

  it('navrhni_vymery, navrhni_moduly, navrhni_zmenu_prirazky a prepocitaj_scenar počíta engine', async () => {
    const k = kontext()
    const v = await spusti('navrhni_vymery', { vymery: [{ kod: 'steny', hodnota: '80', dovod: 'odhad' }] }, k)
    expect((v.vysledok.vymery as { kod: string; hodnota: string }[]).find((x) => x.kod === 'malba_biela')?.hodnota).toBe('102.8')
    const m = await spusti('navrhni_moduly', { moduly: [{ kod: 'klimatizacie', zapnuty: false, dovod: 'bez klimatizácie' }] }, k)
    expect(m.vysledok).toMatchObject({ zmenene: 1 })
    const p = await spusti('navrhni_zmenu_prirazky', { modul: 'stavba-praca', ciel: 'predaj', hodnota: 9500 }, k)
    expect((p.vysledok.riadky as { popis: string; po: string }[])[1]).toEqual({ popis: 'predaj', pred: expect.any(String), po: '9500.00', format: 'eur' })
    expect(k.operacie.map((o) => o.typ)).toEqual(['vymera.uprav', 'modul.uprav', 'modul.uprav'])
    const pred = k.pracovny
    const s = await spusti('prepocitaj_scenar', { zmeny: [{ typ: 'prirazka', modul: 'stavba-praca', percent: '30' }, { typ: 'vymera', kod: 'stropy', hodnota: 40 }] }, k)
    expect(k.pracovny).toBe(pred)
    expect(k.operacie).toHaveLength(3)
    expect(s.vysledok.moduly).toEqual(expect.arrayContaining([expect.objectContaining({ kod: 'stavba-praca', predajPo: expect.any(String) })]))
    await expect(spusti('navrhni_vymery', { vymery: [{ kod: 'steny', hodnota: '-1', dovod: '' }] }, k)).rejects.toThrow('nezáporné číslo')
    await expect(spusti('navrhni_vymery', { vymery: [{ kod: 'malba_zelena', hodnota: '500', dovod: '' }] }, k)).rejects.toThrow('malba_biela by bola záporná')
    expect(k.operacie).toHaveLength(3)
    await expect(spusti('prepocitaj_scenar', { zmeny: [{ typ: 'vymera', kod: 'malba_biela', hodnota: 1 }] }, k)).rejects.toThrow('Zadaná výmera')
  })

  it('skontroluj_modul a citaj_zakazku', async () => {
    const s = await spusti('skontroluj_modul', { modul: 'stavba-praca' })
    expect(s.vysledok.upozornenia).toHaveLength(4)
    expect(s.vysledok.suvislosti).toContainEqual({ text: 'Sprchový kút nemá hydroizoláciu', stav: 'chyba', poznamka: null })
    const c = await spusti('citaj_zakazku', { modul: 'stavba-praca' })
    expect(c.vysledok).toHaveProperty('zakazka.sucty.predaj', '66131.21')
    expect(c.vysledok).toHaveProperty('modul.kod', 'stavba-praca')
  })

  it('navrhni_cenu: položka bez MJ s množstvom (Stavba – materiál) cenu z inej MJ nedostane; bez množstva áno', async () => {
    const r = vzorovaZakazka()
    const k = novyKontextBehu({ rozpocet: r, modulKod: 'stavba-material', data, dnes: '2026-11-11' })
    await spusti('hladaj_v_katalogu', { dotaz: 'hydroizolácia' }, k)
    const lepidlo = polozka(r, 'stavba-material', 15)
    expect(lepidlo).toMatchObject({ mj: '', mnozstvo: '200', nakupMj: null })
    await expect(spusti('navrhni_cenu', { polozkaId: lepidlo.id, zdrojId: 'K1' }, k)).rejects.toThrow('nemá MJ, ale má množstvo')
    expect(k.operacie).toHaveLength(0)
  })

  it('hľadanie v katalógu podľa kódu produktu; história s kódom produktu má prednosť', async () => {
    const sKodom: DataAi = {
      ...data,
      katalog: async () => [
        {
          id: 'kb',
          nazov: 'Drezová batéria, nerez',
          mj: 'ks',
          modulKod: 'drez-bateria-a-vybavenie-kuchyne',
          kod: '523118',
          popis: 'Nerez, leštený',
          ceny: [{ id: 'cb', platnostOd: '2026-05-01', nakupMj: '149.9', cennikovaCena: null, rabat: null, zdroj: 'cennik', zdrojPopis: '' }],
        },
      ],
      historiaCien: async () => [
        { zakazka: 'z1', predmet: 'Batéria drezová pákova', mj: 'ks', nakupMj: '90', kedy: '2026-10-01' },
        { zakazka: 'z2', predmet: 'Drezová batéria nerez', mj: 'ks', nakupMj: '150', kedy: '2026-10-01', kodProduktu: '523118' },
      ],
    }
    const k = novyKontextBehu({ rozpocet: vzorovaZakazka(), modulKod: 'vstavany-nabytok', data: sKodom, dnes: '2026-11-11' })
    const { vysledok } = await spusti('hladaj_v_katalogu', { dotaz: '523118' }, k)
    expect(vysledok.vysledky).toEqual([expect.objectContaining({ zdrojId: 'K1', kodProduktu: '523118', popis: 'Nerez, leštený', nakupMj: '149.9' })])
    const h = await spusti('historia_podobnych_zakaziek', { predmet: 'BATÉRIA BLANCO AMBIS', mj: 'ks', kodProduktu: '523118' }, k)
    expect((h.vysledok.ceny as { predmet: string; rovnakyKodProduktu?: boolean }[])[0]).toMatchObject({ predmet: 'Drezová batéria nerez', rovnakyKodProduktu: true })
  })
})

describe('generované riadky dynamického konfigurátora (§5.4)', () => {
  const z = zakazkaSVolbami()
  const kontext01 = () => novyKontextBehu({ rozpocet: z.rozpocet, modulKod: 'stavba-praca', data, dnes: '2026-11-11', noveId: () => `id-${++n}` })

  it('navrhni_cenu odmietne generovaný riadok zrozumiteľnou vetou a nič nenavrhne; pôvodná položka cenu dostane', async () => {
    const k = kontext01()
    await spusti('historia_podobnych_zakaziek', { predmet: 'Montáž kovania', mj: 'ks' }, k)
    const kovanie = z.riadok('intDvere', 'kov')
    expect(kovanie.nakupMj).toBeNull()
    await expect(spusti('navrhni_cenu', { polozkaId: kovanie.id, zdrojId: 'H1' }, k)).rejects.toThrow(
      new ChybaNastroja('Riadok vzniká z voľby konfigurátora 01 – navrhnite zmenu voľby v konfigurátore.'),
    )
    expect(k.operacie).toEqual([])
    await spusti('navrhni_cenu', { polozkaId: POVODNA, zdrojId: 'H1' }, k)
    expect(k.operacie).toEqual([{ typ: 'polozka.uprav', modul: 'stavba-praca', id: POVODNA, zmeny: { nakupMj: '13' } }])
  })

  it('citaj_zakazku označí generované riadky; navrhni_polozky pridáva ručné položky (bez konfigKluc)', async () => {
    const k = kontext01()
    const { vysledok } = await spusti('citaj_zakazku', { modul: 'stavba-praca' }, k)
    const polozky = (vysledok.modul as { polozky: { id: string; zKonfiguratora?: true }[] }).polozky
    expect(polozky.find((p) => p.id === z.riadok('dlazba').id)?.zKonfiguratora).toBe(true)
    expect(polozky.find((p) => p.id === POVODNA)).not.toHaveProperty('zKonfiguratora')
    await spusti('navrhni_polozky', { modul: 'stavba-praca', novaSekcia: 'Práce búracie', polozky: [{ predmet: 'Vybúranie kúta' }], dovod: 'test' }, k)
    expect(k.operacie).toEqual([expect.objectContaining({ typ: 'polozka.pridaj', polozka: expect.objectContaining({ konfigKluc: null }) })])
  })
})
