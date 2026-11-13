import { describe, expect, it } from 'vitest'
import { NB } from '@/lib/kalkulacia/format'
import type { ZaznamHistorie } from '@/lib/sprava/typy'
import { adresaHistorie, dostupneDruhy, druhZmeny, hodnotaHistorie, jeFiltrovane, popisOperacie, popisPola, predmetZaznamu, riadokHistorie, textStrany } from './popisy'

const t = (x: string | null) => (x === null ? null : x.replaceAll(NB, ' '))

const zaznam = (z: Partial<ZaznamHistorie>): ZaznamHistorie => ({
  id: 1,
  kedy: '2026-11-12T20:05:00.000Z',
  kto: { id: 'u1', meno: 'Eva Nováková' },
  zdroj: 'rucne',
  zakazka: null,
  verziaCislo: null,
  entita: 'polozka',
  entitaId: 'a',
  nazovEntity: null,
  pole: null,
  stara: null,
  nova: null,
  operacia: null,
  davkaId: null,
  aiNavrhId: null,
  spatZnova: null,
  ...z,
})

describe('popis operácie', () => {
  it('známe operácie ľudsky, nie technický kľúč', () => {
    expect(popisOperacie(zaznam({ operacia: 'polozka.uprav', pole: 'mnozstvo' }))).toBe('Upravená položka')
    expect(popisOperacie(zaznam({ operacia: 'cennik.cena', entita: 'katalog_polozka', pole: 'cena' }))).toBe('Nová cena v cenníku')
    expect(popisOperacie(zaznam({ operacia: 'dodavatel.deaktivuj', entita: 'dodavatel', pole: 'aktivny' }))).toBe('Deaktivovaný dodávateľ')
    expect(popisOperacie(zaznam({ operacia: 'sablonaSekcie.zorad', entita: 'sablona_sekcie', pole: 'poradie' }))).toBe('Poradie sekcií konfigurátora')
    expect(popisOperacie(zaznam({ operacia: 'konfigurator.uprav', entita: 'nastavenie_modulu', pole: 'skryty' }))).toBe('Nastavenie konfigurátora')
    expect(popisOperacie(zaznam({ operacia: 'nastavenia.ponuka', entita: 'nastavenia', pole: 'ponukaUvod' }))).toBe('Texty ponuky')
    expect(popisOperacie(zaznam({ operacia: 'pouzivatel.reset_hesla', entita: 'pouzivatel', pole: 'heslo' }))).toBe('Reset hesla')
  })

  it('úprava zákazky podľa poľa a údaje klienta', () => {
    expect(popisOperacie(zaznam({ operacia: 'zakazka.uprav', entita: 'zakazka', pole: 'stav' }))).toBe('Zmenený stav zákazky')
    expect(popisOperacie(zaznam({ operacia: 'zakazka.uprav', entita: 'zakazka', pole: 'nazov' }))).toBe('Premenovaná zákazka')
    expect(popisOperacie(zaznam({ operacia: 'zakazka.uprav', entita: 'zakazka_klient', pole: null }))).toBe('Upravené údaje klienta')
    expect(popisOperacie(zaznam({ operacia: 'zakazka.uprav', entita: 'zakazka', pole: 'aiPovolene' }))).toBe('Upravená zákazka')
  })

  it('neznáma operácia podľa entity (založenie, zmazanie, zmena)', () => {
    expect(popisOperacie(zaznam({ operacia: 'nieco.nove', entita: 'dodavatel', pole: null, stara: null, nova: { nazov: 'X' } }))).toBe('Založené – dodávateľ')
    expect(popisOperacie(zaznam({ operacia: null, entita: 'katalog_polozka', pole: null, stara: { nazov: 'X' }, nova: null }))).toBe('Zmazané – položka cenníka')
    expect(popisOperacie(zaznam({ operacia: null, entita: 'nieco', pole: 'x' }))).toBe('Zmena – nieco')
  })
})

describe('polia a hodnoty', () => {
  it('názvy polí rozpočtu aj Správy', () => {
    expect(popisPola('polozka', 'mnozstvo')).toBe('Množstvo')
    expect(popisPola('polozka', 'nakupMj')).toBe('Nákup / MJ')
    expect(popisPola('nastavenie_modulu', 'predvolenaPrirazka')).toBe('Predvolená prirážka')
    expect(popisPola('nastavenia', 'ponukaPlatnostDni')).toBe('Platnosť ponuky')
    expect(popisPola('zakazka', 'stav')).toBe('Stav')
    expect(popisPola('dodavatel', 'ico')).toBe('IČO')
  })

  it('ceny, percentá, áno / nie, MJ, konfigurátor, stav zákazky, rola, dodávateľ', () => {
    expect(t(hodnotaHistorie('polozka', 'nakupMj', '18'))).toBe('18,00 €')
    expect(t(hodnotaHistorie('nastavenie_modulu', 'predvolenaPrirazka', '0.25'))).toBe('25,0 %')
    expect(hodnotaHistorie('nastavenie_modulu', 'skryty', true)).toBe('áno')
    expect(hodnotaHistorie('dodavatel', 'aktivny', false)).toBe('nie')
    expect(hodnotaHistorie('katalog_polozka', 'mj', 'm2')).toBe('m²')
    // predvolené texty konfigurátora a pravidlá cien čitateľne, nie „2 záznamy“ ani technický kľúč
    expect(popisPola('nastavenie_modulu', 'predvolenePlatby')).toBe('Predvolené splátky')
    expect(t(hodnotaHistorie('nastavenie_modulu', 'predvolenePlatby', [{ podiel: '0.5', udalost: 'po podpise ZoD' }, { podiel: '0.5', udalost: '' }]))).toBe(
      '50,0 % po podpise ZoD, 50,0 %',
    )
    expect(hodnotaHistorie('nastavenie_modulu', 'predvolenePlatby', [])).toBe('bez splátok')
    expect(hodnotaHistorie('nastavenie_modulu', 'predvolenePoznamky', ['Bez demontáže.', 'Cena platí 30 dní.'])).toBe('Bez demontáže. · Cena platí 30 dní.')
    expect(hodnotaHistorie('nastavenie_modulu', 'predvolenePoznamky', [])).toBe('—')
    expect(hodnotaHistorie('nastavenie_modulu', 'predvolenyTermin', { rezim: 'dohodou', text: 'cca 5 týždňov' })).toBe('cca 5 týždňov')
    expect(hodnotaHistorie('nastavenie_modulu', 'predvolenyTermin', { rezim: 'dohodou', text: '' })).toBe('dohodou')
    expect(popisPola('nastavenia', 'staraCenaMesiacov')).toBe('Upozornenie na starú cenu')
    expect(t(hodnotaHistorie('nastavenia', 'staraCenaMesiacov', 6))).toBe('po 6 mesiacoch')
    expect(t(hodnotaHistorie('dodavatel', 'predvolenyRabat', '0.1'))).toBe('10,0 %')
    expect(hodnotaHistorie('katalog_polozka', 'modulKod', 'stavba-praca')).toBe('Stavba – práca')
    expect(hodnotaHistorie('zakazka', 'stav', 'schvalene')).toBe('Schválená')
    expect(hodnotaHistorie('pouzivatel', 'rola', 'rozpoctar')).toBe('Rozpočtár')
    expect(hodnotaHistorie('katalog_polozka', 'dodavatelId', 'd1', { 'dodavatel:d1': 'SIKO' })).toBe('SIKO')
    expect(hodnotaHistorie('katalog_polozka', 'dodavatelId', 'd2')).toBe('iný dodávateľ')
    expect(t(hodnotaHistorie('nastavenia', 'ponukaPlatnostDni', 30))).toBe('30 dní')
    expect(hodnotaHistorie('polozka', 'mnozstvo', null)).toBe('—')
    expect(hodnotaHistorie('dodavatel', 'web', '')).toBe('—')
  })

  it('cena cenníka, údaje, logo a dlhý text', () => {
    expect(t(hodnotaHistorie('katalog_polozka', 'cena', { platnostOd: '2026-12-01', nakupMj: '12.5', cennikovaCena: null, rabat: null }))).toBe('nákup 12,50 € · od 1. 12. 2026')
    expect(t(hodnotaHistorie('katalog_polozka', 'cena', { platnostOd: '2026-11-12', nakupMj: null, cennikovaCena: '20', rabat: '0.1' }))).toBe(
      'cenník 20,00 €, rabat 10,0 % · od 12. 11. 2026',
    )
    expect(hodnotaHistorie('katalog_polozka', 'udaje', { vyrobca: 'Grohe', rozmer: '60 × 40' })).toBe('výrobca: Grohe, rozmer: 60 × 40')
    expect(hodnotaHistorie('katalog_polozka', 'udaje', {})).toBe('—')
    expect(hodnotaHistorie('nastavenia', 'firmaLogo', { typ: 'image/png', sha256: 'x' })).toBe('logo (PNG)')
    // obrázok položky cenníka: AuditLog má iba súhrn bez dát
    expect(t(hodnotaHistorie('katalog_polozka', 'obrazok', { id: 'a'.repeat(64), typ: 'image/webp', sirka: 1200, vyska: 800, velkost: 188_416 }))).toBe(
      'obrázok WebP 1 200 × 800 px, 184 kB',
    )
    expect(hodnotaHistorie('katalog_polozka', 'obrazok', {})).toBe('obrázok')
    expect(hodnotaHistorie('katalog_polozka', 'obrazok', null)).toBe('—')
    expect(popisOperacie(zaznam({ operacia: 'cennik.obrazok', entita: 'katalog_polozka', pole: 'obrazok' }))).toBe('Obrázok položky cenníka')
    expect(popisPola('katalog_polozka', 'obrazok')).toBe('Obrázok')
    const dlhy = hodnotaHistorie('nastavenia', 'ponukaUvod', 'a'.repeat(300))
    expect(dlhy.length).toBe(140)
    expect(dlhy.endsWith('…')).toBe(true)
  })
})

describe('predmet a riadok histórie', () => {
  it('predmet z hodnoty založenia, z čitateľného id alebo z mien stránky', () => {
    expect(predmetZaznamu(zaznam({ entita: 'polozka', pole: null, nova: { predmet: 'Demontáž stien', mj: 'm2' } }))).toBe('Demontáž stien')
    expect(predmetZaznamu(zaznam({ entita: 'sablona_miestnosti', pole: null, nova: { kod: '1.01', nazov: 'Chodba' } }))).toBe('1.01 Chodba')
    expect(predmetZaznamu(zaznam({ entita: 'merna_jednotka', entitaId: 'm²', pole: 'nazov', nova: 'meter' }))).toBe('meter')
    expect(predmetZaznamu(zaznam({ entita: 'merna_jednotka', entitaId: 'm²', pole: 'poradie', stara: 1, nova: 2 }))).toBe('m²')
    expect(predmetZaznamu(zaznam({ entita: 'nastavenie_modulu', entitaId: 'klimatizacie', pole: 'skryty' }))).toBe('Klimatizácie')
    expect(predmetZaznamu(zaznam({ entita: 'dodavatel', entitaId: 'd1', pole: 'ico' }), { 'dodavatel:d1': 'SIKO' })).toBe('SIKO')
    expect(predmetZaznamu(zaznam({ entita: 'polozka', entitaId: 'x', pole: 'mnozstvo' }))).toBeNull()
  })

  it('riadok: kedy v Bratislave, kto, zdroj, Späť, zákazka s verziou, stará → nová', () => {
    const r = riadokHistorie(
      zaznam({
        zdroj: 'ai',
        spatZnova: 'spat',
        zakazka: { id: 'z1', nazov: 'Byt Ružinov', cislo: '2026-004' },
        verziaCislo: 2,
        operacia: 'polozka.uprav',
        pole: 'mnozstvo',
        stara: '12.5',
        nova: '14',
      }),
    )
    expect(r).toMatchObject({ kedy: '12. 11. 2026 o 21:05', kto: 'Eva Nováková', zdroj: 'AI', spatZnova: 'Vrátená zmena', co: 'Upravená položka', pole: 'Množstvo', predmet: null })
    expect(r.zakazka).toEqual({ id: 'z1', text: '2026-004 · Byt Ružinov · verzia 2' })
    expect([t(r.stara), t(r.nova)]).toEqual(['12,5', '14'])
  })

  it('založenie bez poľa a bez stará → nová; systém a import bez používateľa', () => {
    const r = riadokHistorie(zaznam({ kto: null, zdroj: 'system', entita: 'sablona_sekcie', operacia: 'sprava.naplnenie', nova: { nazov: 'Práce búracie' } }))
    expect(r).toMatchObject({ kto: 'Systém', zdroj: null, co: 'Naplnenie Správy zo vzoru', predmet: 'Sekcia konfigurátora: Práce búracie', pole: null, stara: null, nova: null })
    expect(r.zakazka).toBeNull()
    expect(riadokHistorie(zaznam({ kto: null, zdroj: 'import' })).kto).toBe('Import')
  })
})

describe('druh predmetu a zmazaná zákazka', () => {
  it('iná entita v dávke operácie dostane druh; hlavná entita nie', () => {
    const sekcia = riadokHistorie(zaznam({ operacia: 'zakazka.zaloz', entita: 'sekcia', zakazka: { id: 'z', nazov: 'Byt', cislo: '' }, nova: { nazov: 'Práca' } }))
    expect(sekcia.co).toBe('Založená zákazka')
    expect(sekcia.predmet).toBe('Sekcia: Práca')
    expect(riadokHistorie(zaznam({ operacia: 'zakazka.zaloz', entita: 'zakazka', nova: { nazov: 'Byt' } })).predmet).toBe('Byt')
    expect(riadokHistorie(zaznam({ operacia: 'polozka.uprav', entita: 'polozka', pole: 'mnozstvo' })).predmet).toBeNull()
    expect(riadokHistorie(zaznam({ operacia: 'zakazka.zaloz', entita: 'modul', entitaId: 'okna' })).predmet).toBe('Konfigurátor zákazky: Okná')
  })

  it('záznam zákazky bez zákazky = zákazka už neexistuje; Správa bez zákazky', () => {
    expect(riadokHistorie(zaznam({ entita: 'polozka', zakazka: null })).zakazka).toEqual({ id: null, text: 'zákazka už neexistuje' })
    expect(riadokHistorie(zaznam({ entita: 'dodavatel', zakazka: null })).zakazka).toBeNull()
  })
})

describe('filter druhu zmeny a stránkovanie', () => {
  it('iba druhy, ktoré v AuditLogu sú, zoskupené', () => {
    const s = dostupneDruhy(['polozka.uprav', 'seed', 'cennik.cena', 'cennik.zaloz', 'sprava.naplnenie', 'dodavatel.zaloz'])
    expect(s.map((x) => [x.skupina, x.druhy.map((d) => d.kluc)])).toEqual([
      // celý rozpočet jedným druhom (stačí jedna operácia rozpočtu), aj po častiach
      ['Rozpočet zákazky', ['rozpocet', 'polozky']],
      ['Správa', ['cennik', 'dodavatelia']],
      ['Systém', ['naplnenie', 'seed']],
    ])
    expect(druhZmeny('cennik')?.operacia).toBe('cennik.')
    expect(druhZmeny('rozpocet')?.operacie).toEqual(['polozka.', 'sekcia.', 'vymera.', 'modul.', 'rozpocet.'])
    expect(dostupneDruhy(['vymera.uprav']).map((x) => x.druhy.map((d) => d.kluc))).toEqual([['rozpocet', 'vymery']])
    expect(druhZmeny('nie')).toBeNull()
    expect(dostupneDruhy([])).toEqual([])
  })

  it('text strany', () => {
    expect(t(textStrany({ strana: 2, pocetStran: 14, spolu: 680 }))).toBe('Strana 2 z 14 · 680 záznamov')
    expect(t(textStrany({ strana: 1, pocetStran: 1, spolu: 3 }))).toBe('3 záznamy')
    expect(t(textStrany({ strana: 1, pocetStran: 1, spolu: 0 }))).toBe('0 záznamov')
  })
})

describe('zostavy konfigurátorov', () => {
  it('operácie, entita, pole položiek a filter Správy', () => {
    expect(popisOperacie(zaznam({ operacia: 'zostava.zKonfiguratora', entita: 'zostava' }))).toBe('Výber uložený ako zostava')
    expect(popisOperacie(zaznam({ operacia: 'zostava.zmaz', entita: 'zostava', stara: { nazov: 'X' } }))).toBe('Zmazaná zostava')
    expect(popisOperacie(zaznam({ operacia: null, entita: 'zostava', pole: 'nazov', stara: 'a', nova: 'b' }))).toBe('Zmena – zostava')
    expect(popisPola('zostava', 'polozky')).toBe('Položky zostavy')
    expect(t(hodnotaHistorie('zostava', 'polozky', [{ nazov: 'Penetrácia' }, { nazov: 'Maľba' }, {}]))).toBe('3 položky: Penetrácia, Maľba, ?')
    expect(hodnotaHistorie('zostava', 'polozky', [])).toBe('bez položiek')
    expect(druhZmeny('zostavy')?.operacia).toBe('zostava.')
    expect(dostupneDruhy(['zostava.uprav']).map((s) => s.skupina)).toEqual(['Správa'])
  })
})

describe('filter v adrese', () => {
  const BEZ = { zakazka: '', kto: '', druh: '', od: '', do: '' }
  it('prázdne hodnoty a prvá strana sa vynechajú', () => {
    expect(adresaHistorie('/sprava/historia', BEZ)).toBe('/sprava/historia')
    expect(adresaHistorie('/sprava/historia', BEZ, 1)).toBe('/sprava/historia')
    expect(adresaHistorie('/sprava/historia', { ...BEZ, druh: 'cennik', od: '2026-01-01' }, 3)).toBe('/sprava/historia?druh=cennik&od=2026-01-01&strana=3')
    expect(adresaHistorie('/sprava/historia', { ...BEZ, zakazka: 'mimo', kto: 'a b' })).toBe('/sprava/historia?zakazka=mimo&kto=a+b')
  })
  it('filtrované, keď je zapnutý aspoň jeden filter', () => {
    expect(jeFiltrovane(BEZ)).toBe(false)
    expect(jeFiltrovane({ ...BEZ, do: '2026-12-31' })).toBe(true)
  })
})
