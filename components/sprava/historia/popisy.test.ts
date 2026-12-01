import { describe, expect, it } from 'vitest'
import { NB } from '@/lib/kalkulacia/format'
import type { ZaznamHistorie } from '@/lib/sprava/typy'
import {
  adresaHistorie,
  dostupneDruhy,
  druhZmeny,
  hodnotaHistorie,
  jeFiltrovane,
  popisOperacie,
  popisPola,
  predmetZaznamu,
  riadokHistorie,
  rozdielCastiDefinicie,
  textStrany,
  zmeneneVCasti,
} from './popisy'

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
    expect(popisOperacie(zaznam({ operacia: 'cennik.vratit', entita: 'katalog_polozka', pole: 'cena' }))).toBe('Vrátená zmena cenníka')
    expect(popisOperacie(zaznam({ operacia: 'dodavatel.deaktivuj', entita: 'dodavatel', pole: 'aktivny' }))).toBe('Deaktivovaný dodávateľ')
    expect(popisOperacie(zaznam({ operacia: 'sablonaSekcie.zorad', entita: 'sablona_sekcie', pole: 'poradie' }))).toBe('Poradie sekcií konfigurátora')
    expect(popisOperacie(zaznam({ operacia: 'konfigurator.uprav', entita: 'nastavenie_modulu', pole: 'skryty' }))).toBe('Nastavenie konfigurátora')
    expect(popisOperacie(zaznam({ operacia: 'nastavenia.ponuka', entita: 'nastavenia', pole: 'ponukaUvod' }))).toBe('Texty ponuky')
    expect(popisOperacie(zaznam({ operacia: 'pouzivatel.reset_hesla', entita: 'pouzivatel', pole: 'heslo' }))).toBe('Reset hesla')
  })

  it('doplnenie k25 povie, čo pribudlo (nie všeobecné „Zmena – …“)', () => {
    const doplnenie = (entita: string, pole: string | null) => popisOperacie(zaznam({ operacia: 'sprava.doplnenie', entita, pole }))
    expect(doplnenie('konfigurator_definicia', 'dlazdice')).toBe('Doplnenie podľa pripomienok (k25) – dlaždice a voľby')
    expect(doplnenie('katalog_polozka', null)).toBe('Doplnenie podľa pripomienok (k25) – nová položka cenníka')
    expect(doplnenie('katalog_polozka', 'cena')).toBe('Doplnenie podľa pripomienok (k25) – cena v cenníku')
    expect(doplnenie('katalog_polozka', 'mj')).toBe('Doplnenie podľa pripomienok (k25) – MJ položky cenníka')
    expect(doplnenie('nastavenia', 'x')).toBe('Doplnenie podľa pripomienok (k25) – nastavenia')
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
    // zmazaná položka cenníka (aj tá, ktorú „Zahodiť zmeny“ v Dlaždiciach a voľbách zmazalo – k21 B1) ľudsky, nie „Zmazané – …“
    expect(popisOperacie(zaznam({ operacia: 'cennik.zmaz', entita: 'katalog_polozka', pole: null, stara: { nazov: 'X' }, nova: null }))).toBe('Zmazaná položka cenníka')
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

describe('firmy a VIES (kolo k9)', () => {
  it('operácie firiem ľudsky, druh zmeny „Firmy a ponuka“', () => {
    for (const [operacia, text] of [
      ['firma.zaloz', 'Nová firma'],
      ['firma.udaje', 'Údaje firmy'],
      ['firma.ponuka', 'Texty ponuky firmy'],
      ['firma.logo', 'Logo firmy'],
      ['firma.kopia', 'Kópia firmy'],
      ['firma.predvolena', 'Predvolená firma'],
      ['firma.deaktivuj', 'Deaktivovaná firma'],
      ['firma.aktivuj', 'Aktivovaná firma'],
      ['firma.zmaz', 'Zmazaná firma'],
      ['firma.migracia', 'Firma z doterajších Nastavení'],
    ] as const) {
      expect(popisOperacie(zaznam({ operacia, entita: 'firma', pole: null }))).toBe(text)
    }
    expect(druhZmeny('firmy')).toMatchObject({ nazov: 'Firmy a ponuka', operacia: 'firma.' })
    expect(popisOperacie(zaznam({ operacia: 'zakazka.uprav', entita: 'zakazka', pole: 'firmaId' }))).toBe('Zmenená firma, ktorá vystavuje ponuku')
    expect(popisOperacie(zaznam({ operacia: 'zakazka.uprav', entita: 'zakazka', pole: 'cislo' }))).toBe('Nové číslo zákazky z radu firmy')
  })

  it('polia firmy a dodávateľa: DIČ, IČ DPH, adresa, overenie VIES, logo, predvolená, texty ponuky', () => {
    expect(popisPola('firma', 'dic')).toBe('DIČ')
    expect(popisPola('firma', 'icDph')).toBe('IČ DPH')
    expect(popisPola('dodavatel', 'icDph')).toBe('IČ DPH')
    expect(popisPola('dodavatel', 'adresa')).toBe('Adresa')
    expect(popisPola('dodavatel', 'vies')).toBe('Overenie vo VIES')
    expect(popisPola('firma', 'logo')).toBe('Logo')
    expect(popisPola('firma', 'predvolena')).toBe('Predvolená')
    expect(popisPola('firma', 'ponukaUvod')).toBe('Úvod ponuky')
    expect(popisPola('firma', 'ponukaPlatnostDni')).toBe('Platnosť ponuky')
    expect(popisPola('zakazka', 'firmaId')).toBe('Firma')
    // kolo k10: číslo zákazky z radu firmy, platiteľ DPH a predpona firmy
    expect(popisPola('zakazka', 'cislo')).toBe('Číslo zákazky')
    expect(popisPola('firma', 'platitelDph')).toBe('Platiteľ DPH')
    expect(popisPola('firma', 'predponaCisla')).toBe('Predpona čísla ponuky')
  })

  it('hodnoty: výsledok VIES, logo firmy, platnosť, predvolená, firma zákazky', () => {
    const kedy = '2026-11-24T10:00:00.000Z'
    expect(t(hodnotaHistorie('firma', 'vies', { stav: 'platne', icDph: 'SK2020000001', kedy, nazov: 'VZOROVÁ STAVEBNÁ s. r. o.', adresa: 'X' }))).toBe(
      'platné · VZOROVÁ STAVEBNÁ s. r. o. · 24. 11. 2026 o 11:00',
    )
    expect(t(hodnotaHistorie('dodavatel', 'vies', { stav: 'neplatne', icDph: 'SK2020000002', kedy, nazov: '', adresa: '' }))).toBe('neplatné · 24. 11. 2026 o 11:00')
    expect(hodnotaHistorie('dodavatel', 'vies', null)).toBe('—')
    expect(hodnotaHistorie('firma', 'logo', { typ: 'image/jpeg', bajtov: 10, sha256: 'x' })).toBe('logo (JPEG)')
    expect(t(hodnotaHistorie('firma', 'ponukaPlatnostDni', 14))).toBe('14 dní')
    expect(hodnotaHistorie('firma', 'predvolena', true)).toBe('áno')
    expect(hodnotaHistorie('zakazka', 'firmaId', { id: 'f1', nazov: 'Druhá firma a. s.' })).toBe('Druhá firma a. s.')
    expect(hodnotaHistorie('zakazka', 'firmaId', { id: 'f1', nazov: ' ' })).toBe('firma bez názvu')
    expect(hodnotaHistorie('firma', 'predponaCisla', '')).toBe('bez predpony')
    expect(hodnotaHistorie('firma', 'predponaCisla', 'AB')).toBe('AB')
    expect(hodnotaHistorie('firma', 'platitelDph', false)).toBe('nie')
  })

  it('predmet: názov firmy zo servera, pri založení a zmazaní z hodnoty', () => {
    expect(predmetZaznamu(zaznam({ entita: 'firma', entitaId: 'f1', pole: 'ico', nazovEntity: 'MacGuyver s. r. o.' }))).toBe('MacGuyver s. r. o.')
    expect(predmetZaznamu(zaznam({ entita: 'firma', entitaId: 'f1', pole: null, stara: { nazov: 'Zmazaná s. r. o.', ico: '' }, nova: null }))).toBe('Zmazaná s. r. o.')
  })
})

describe('predmet a riadok histórie', () => {
  it('predmet z hodnoty založenia, z čitateľného id alebo z mien stránky', () => {
    expect(predmetZaznamu(zaznam({ entita: 'polozka', pole: null, nova: { predmet: 'Demontáž stien', mj: 'm2' } }))).toBe('Demontáž stien')
    expect(predmetZaznamu(zaznam({ entita: 'sablona_miestnosti', pole: null, nova: { kod: '1.01', nazov: 'Chodba' } }))).toBe('1.01 Chodba')
    // technický kód = názov bez diakritiky sa nepíše (naplnenie Správy – fáza C k20)
    expect(predmetZaznamu(zaznam({ entita: 'sablona_miestnosti', pole: null, nova: { kod: 'spalna', nazov: 'Spálňa' } }))).toBe('Spálňa')
    expect(predmetZaznamu({ ...zaznam({ entita: 'sablona_miestnosti', pole: 'znacky' }), nazovEntity: 'detska-izba Detská izba' })).toBe('Detská izba')
    expect(predmetZaznamu({ ...zaznam({ entita: 'sablona_miestnosti', pole: 'znacky' }), nazovEntity: '9.98 Komora' })).toBe('9.98 Komora')
    expect(predmetZaznamu({ ...zaznam({ entita: 'sablona_miestnosti', pole: 'znacky' }), nazovEntity: 'Komora' })).toBe('Komora')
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
    expect(druhZmeny('rozpocet')?.operacie).toEqual(['polozka.', 'sekcia.', 'vymera.', 'modul.', 'rozpocet.', 'konfig.', 'miestnost.'])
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

describe('dynamický konfigurátor v histórii (definícia, voľby zákazky, miestnosti)', () => {
  it('úprava definície: časť ľudsky s názvom a rozdielom (k21 B10), nová podoba s konfigurátorom', () => {
    const formaty = [
      { id: 'a', nazov: '60 × 60' },
      { id: 'b', nazov: '30 × 30' },
    ]
    const r = riadokHistorie(
      zaznam({
        entita: 'konfigurator_definicia',
        entitaId: 'd1',
        nazovEntity: 'Stavba – práca · revízia 2',
        operacia: 'definicia.uloz',
        pole: 'dlazdica:dlazba',
        stara: { id: 'dlazba', nazov: 'Dlažba', parametre: [{ id: 'format', nazov: 'Formát', volby: formaty, predvolena: 'a' }], sucasti: [{ id: 's', nazov: 'Špárovanie' }] },
        nova: { id: 'dlazba', nazov: 'Dlažba', parametre: [{ id: 'format', nazov: 'Formát', volby: formaty.slice(0, 1), predvolena: 'a' }], sucasti: [{ id: 's', nazov: 'Špárovanie' }] },
      }),
    )
    expect(r).toMatchObject({ co: 'Upravené dlaždice a voľby', predmet: 'Stavba – práca · podoba 2', pole: 'Dlaždica Dlažba – odstránená voľba 30 × 30', stara: '60 × 60, 30 × 30', nova: '60 × 60' })
    // časť bez id (neúplný starý záznam) – súhrn ako doteraz
    expect(
      riadokHistorie(zaznam({ entita: 'konfigurator_definicia', pole: 'dlazdica:x', stara: { nazov: 'Dlažba', parametre: [{}, {}], sucasti: [{}] }, nova: { nazov: 'Dlažba', parametre: [{}, {}, {}], sucasti: [{}] } })),
    ).toMatchObject({ pole: 'Dlaždica – parametre a voľby', stara: 'Dlažba · 2\u00a0parametre · 1\u00a0súčasť', nova: 'Dlažba · 3\u00a0parametre · 1\u00a0súčasť' })
    expect(popisPola('konfigurator_definicia', 'krok:podlahy')).toBe('Krok')
    expect(zmeneneVCasti({ id: 'a', nazov: 'A', cena: 1, x: 1 }, { id: 'b', nazov: 'B', cena: 1, y: 2 })).toEqual(['názov', 'iné', 'iné'])
    expect(zmeneneVCasti(null, { nazov: 'A' })).toEqual([])
    expect(riadokHistorie(zaznam({ entita: 'konfigurator_definicia', pole: 'dlazdica:d', stara: null, nova: { nazov: 'Nová' } })).pole).toBe('Dlaždica Nová – pridaná')
    expect(popisPola('konfigurator_definicia', 'poradie')).toBe('Poradie krokov a rýchlych štartov')
    expect(popisPola('konfigurator_definicia', 'iné')).toBe('Časť definície')
    expect(hodnotaHistorie('konfigurator_definicia', 'poradie', { kroky: ['a', 'b'], rychleStarty: ['c'] })).toBe('2\u00a0kroky, 1\u00a0rýchly štart')
    expect(hodnotaHistorie('konfigurator_definicia', 'texty', { vsetkyMiestnosti: 'celý byt', vlastneMnozstvo: 'vlastné množstvo', bezMiestnosti: 'bez miestnosti' })).toBe('celý byt · vlastné množstvo · bez miestnosti')
    expect(hodnotaHistorie('konfigurator_definicia', 'krok:a', { nazov: 'Búranie', dlazdice: ['x'], odporucania: [] })).toBe('Búranie · 1\u00a0dlaždica · 0\u00a0odporúčaní')
    expect(hodnotaHistorie('konfigurator_definicia', 'rychlyStart:a', { nazov: 'Kúpeľňa', vyskyty: [1, 2] })).toBe('Kúpeľňa · 2\u00a0výskyty')
    const nova = riadokHistorie(zaznam({ entita: 'konfigurator_definicia', entitaId: 'd2', operacia: 'definicia.zoZakazky', pole: null, nova: { modulKod: 'stavba-praca', revizia: 2, zdrojovaRevizia: 1 } }))
    expect(nova).toMatchObject({ co: 'Uložené do Správy zo zákazky', predmet: 'Stavba – práca · podoba 2', pole: null })
    expect(popisOperacie(zaznam({ operacia: null, entita: 'konfigurator_definicia', pole: 'texty', stara: {}, nova: {} }))).toBe('Zmena – dlaždice a voľby')
  })

  it('box „Ceny a riadky v zákazke“ (časť `volby`, k15): ľudský názov časti, čo sa zmenilo a zapnuté voľby', () => {
    const r = riadokHistorie(
      zaznam({
        entita: 'konfigurator_definicia',
        entitaId: 'd4',
        nazovEntity: 'Elektroinštalácia · revízia 3',
        operacia: 'definicia.uloz',
        pole: 'volby',
        stara: { prepisPodlaPolozky: true, zlucitRiadky: true, predajZCennika: true },
        nova: { prepisPodlaPolozky: true, zlucitRiadky: false, predajZCennika: true },
      }),
    )
    expect(r).toMatchObject({
      pole: 'Ceny a riadky v zákazke – rovnaké položky v jednom riadku',
      stara: 'prepísaná cena pre položku v celom konfigurátore · rovnaké položky v jednom riadku · predaj podľa cenníka',
      nova: 'prepísaná cena pre položku v celom konfigurátore · predaj podľa cenníka',
    })
    expect(popisPola('konfigurator_definicia', 'volby')).toBe('Ceny a riadky v zákazke')
    expect(hodnotaHistorie('konfigurator_definicia', 'volby', { prepisPodlaPolozky: false, zlucitRiadky: false, predajZCennika: false })).toBe('nič zapnuté')
    expect(zmeneneVCasti({ predajZCennika: false }, { predajZCennika: true })).toEqual(['predaj podľa cenníka'])
  })

  it('05 Podlaha (k16): údaje výrobku do ponuky a rozpočet po sekciách v časti `volby`, nové časti dlaždice ľudsky (nie „iné“)', () => {
    const r = riadokHistorie(
      zaznam({
        entita: 'konfigurator_definicia',
        entitaId: 'd5',
        nazovEntity: 'Podlaha · revízia 2',
        operacia: 'definicia.uloz',
        pole: 'volby',
        stara: { prepisPodlaPolozky: true, zlucitRiadky: false, predajZCennika: true, rozpocetPoSekciach: true, udajeDoRiadku: true },
        nova: { prepisPodlaPolozky: true, zlucitRiadky: false, predajZCennika: true, rozpocetPoSekciach: true },
      }),
    )
    expect(r).toMatchObject({
      pole: 'Ceny a riadky v zákazke – údaje výrobku do ponuky',
      stara: 'prepísaná cena pre položku v celom konfigurátore · predaj podľa cenníka · rozpočet naživo po sekciách cenníka · údaje výrobku do ponuky',
      nova: 'prepísaná cena pre položku v celom konfigurátore · predaj podľa cenníka · rozpočet naživo po sekciách cenníka',
    })
    const pred = { id: 'podlaha', nazov: 'Podlaha', kartyVolieb: { parameter: 'vyrobok', nadpis: 'Pridané podlahy' }, navrhyMiestnosti: [], prepojenie: { modul: 'stavba-praca' }, poznamky: [] }
    const po = { ...pred, kartyVolieb: { parameter: 'vyrobok', nadpis: 'Podlahy' }, navrhyMiestnosti: [{ id: 'izby' }], prepojenie: { modul: 'x' }, poznamky: [{ text: 'a' }] }
    expect(zmeneneVCasti(pred, po)).toEqual(['karty výrobkov', 'návrhy „Naraz:“', 'návrh z iného konfigurátora', 'vety v bloku'])
    expect(zmeneneVCasti({ skryta: true, bezHlavnehoRiadku: true, tvary: [] }, { tvary: ['a'] })).toEqual(['skrytie v nových zákazkách', 'bez hlavného riadku', 'ako sa to volá'])
    // k21 B10: s názvom dlaždice; polia bez vlastnej vety „zmenené: …“ a hodnoty pôvodné → upravené
    expect(riadokHistorie(zaznam({ entita: 'konfigurator_definicia', entitaId: 'd5', operacia: 'definicia.uloz', pole: 'dlazdica:podlaha', stara: pred, nova: po }))).toMatchObject({
      pole: 'Dlaždica Podlaha – zmenené: karty výrobkov, návrhy „Naraz:“, návrh z iného konfigurátora, vety v bloku',
      stara: 'pôvodné',
      nova: 'upravené',
    })
  })

  it('voľby v zákazke: iba konfigurátor (bez interných kľúčov), stav dlaždice, prepis a snímka ceny', () => {
    const r = riadokHistorie(
      zaznam({ entita: 'konfig', entitaId: 'stavba-praca/dlazba', operacia: 'konfig.nastav', pole: 'dlazdica', stara: null, nova: { zapnuta: true, vyskyty: [{}, {}] }, zakazka: { id: 'z', nazov: 'Byt', cislo: '2026-001' } }),
    )
    expect(r).toMatchObject({ co: 'Voľby v konfigurátore', predmet: 'Stavba – práca', pole: 'Dlaždica', stara: null, nova: 'zapnutá · 2\u00a0výskyty' })
    expect(t(hodnotaHistorie('konfig', 'prepisCeny', { predajMj: '50', nakupMj: '41.6667' }))).toBe('50,00 € (nákup 41,6667 €)')
    expect(hodnotaHistorie('konfig', 'vlastneVolby', [{ nazov: '90 × 90' }, { nazov: 'Rybia kosť' }])).toBe('90 × 90, Rybia kosť')
    expect(hodnotaHistorie('konfig', 'vlastnaDlazdica', { nazov: 'Montáž lišty' })).toBe('Montáž lišty')
    expect(t(hodnotaHistorie('konfig', 'cena', { nakupMj: '35', cennikovaCena: null, rabat: null, platnostOd: '2026-11-14', priklad: false }))).toBe('nákup 35,00 € · od 14. 11. 2026')
    expect(hodnotaHistorie('konfig', 'definiciaId', 'abc')).toBe('podoba zo Správy')
    expect(hodnotaHistorie('konfig', 'dlazdica', { zapnuta: false, vyskyty: [] })).toBe('vypnutá · 0\u00a0výskytov')
    // zákazka zmazaná
    expect(riadokHistorie(zaznam({ entita: 'konfig', entitaId: 'stavba-praca', pole: 'definiciaId', stara: null, nova: 'x' })).zakazka).toEqual({ id: null, text: 'zákazka už neexistuje' })
  })

  it('miestnosti zákazky a šablóna miestností: rozmery, značky, výpočet plôch', () => {
    const r = riadokHistorie(zaznam({ entita: 'miestnost', entitaId: 'm5', nazovEntity: 'Kúpeľňa', operacia: 'miestnost.uprav', pole: 'dlzka', stara: '2.4', nova: '2.6', zakazka: { id: 'z', nazov: 'Byt', cislo: '' } }))
    expect(r).toMatchObject({ co: 'Upravená miestnosť', predmet: 'Kúpeľňa', pole: 'Dĺžka', stara: '2,4 m', nova: '2,6 m' })
    expect(popisPola('sablona_miestnosti', 'znacky')).toBe('Značky')
    expect(hodnotaHistorie('sablona_miestnosti', 'znacky', ['mokra', 'kupelna'])).toBe('mokrá miestnosť, kúpeľňa')
    expect(hodnotaHistorie('sablona_miestnosti', 'znacky', [])).toBe('bez značiek')
    expect(hodnotaHistorie('sablona_miestnosti', 'vNovejZakazke', true)).toBe('áno')
    expect(popisPola('nastavenia', 'vypocetMiestnosti')).toBe('Výpočet plôch')
    expect(hodnotaHistorie('nastavenia', 'vypocetMiestnosti', { plochaDveri: '1.6', plochaOkna: '1.8', sirkaDveri: '0.8', vyskaDveri: '2', vyskaMiestnosti: '2.6' })).toBe(
      'dvere 1,6 m², okno 1,8 m², šírka dverí 0,8 m, výška dverí 2 m, výška miestnosti 2,6 m',
    )
    expect(predmetZaznamu({ entita: 'miestnost', entitaId: 'm7', stara: null, nova: null, pole: 'okna' })).toBe('m7')
    expect(hodnotaHistorie('nastavenie_modulu', 'definiciaId', 'abc')).toBe('iná podoba')
  })

  it('druhy zmien vo filtri: voľby a miestnosti zákazky v rozpočte, dlaždice a voľby v Správe', () => {
    expect(druhZmeny('definicie')).toMatchObject({ skupina: 'Správa', operacia: 'definicia.' })
    expect(dostupneDruhy(['konfig.nastav', 'miestnost.pridaj', 'definicia.uloz']).map((s) => [s.skupina, s.druhy.map((d) => d.kluc)])).toEqual([
      ['Rozpočet zákazky', ['rozpocet', 'volby', 'miestnosti-zakazky']],
      ['Správa', ['definicie']],
    ])
  })
})

describe('História definície – rozdiel z uložených hodnôt (kolo k21 B10)', () => {
  const VOLBY = [
    { id: 'laminat', nazov: 'Laminát', katalog: 'k1' },
    { id: 'vinyl', nazov: 'Vinyl', katalog: 'k2' },
  ]
  const podlaha = (z: Record<string, unknown> = {}) => ({ id: 'podlaha', nazov: 'Plávajúca podlaha', parametre: [{ id: 'typ', nazov: 'Typ', volby: VOLBY, predvolena: 'laminat' }], sucasti: [], ...z })

  it('odstránená predvolená voľba: obe zmeny v poli, hodnoty prvej (nie „z X → na X“)', () => {
    const r = riadokHistorie(
      zaznam({
        entita: 'konfigurator_definicia',
        operacia: 'definicia.uloz',
        pole: 'dlazdica:podlaha',
        stara: podlaha(),
        nova: podlaha({ parametre: [{ id: 'typ', nazov: 'Typ', volby: VOLBY.slice(1), predvolena: null }] }),
      }),
    )
    expect(r).toMatchObject({ pole: 'Dlaždica Plávajúca podlaha – odstránená voľba Laminát, bez predvolenej voľby', stara: 'Laminát, Vinyl', nova: 'Vinyl' })
    expect(r.stara).not.toBe(r.nova)
  })

  it('skrytie a znova ponúknutie, premenovanie dlaždice, voľby a súčasti, iná položka cenníka a predvolená voľba', () => {
    expect(rozdielCastiDefinicie('dlazdica:podlaha', podlaha(), podlaha({ skryta: true }))).toEqual({ pole: 'Dlaždica Plávajúca podlaha – skrytá v nových zákazkách', stara: 'ponúka sa', nova: 'skrytá' })
    expect(rozdielCastiDefinicie('dlazdica:podlaha', podlaha({ skryta: true }), podlaha())).toMatchObject({ pole: 'Dlaždica Plávajúca podlaha – znova sa ponúka v nových zákazkách' })
    expect(rozdielCastiDefinicie('dlazdica:podlaha', podlaha(), podlaha({ nazov: 'Podlaha' }))).toEqual({ pole: 'Dlaždica Plávajúca podlaha – premenovaná na Podlaha', stara: 'Plávajúca podlaha', nova: 'Podlaha' })
    const premenovana = [{ ...VOLBY[0], nazov: 'Laminát AC4' }, VOLBY[1]]
    expect(rozdielCastiDefinicie('dlazdica:podlaha', podlaha(), podlaha({ parametre: [{ id: 'typ', nazov: 'Typ', volby: premenovana, predvolena: 'laminat' }] }))).toEqual({
      pole: 'Dlaždica Plávajúca podlaha – premenovaná voľba Laminát',
      stara: 'Laminát',
      nova: 'Laminát AC4',
    })
    const ina = [{ ...VOLBY[0], katalog: 'k9' }, VOLBY[1]]
    expect(rozdielCastiDefinicie('dlazdica:podlaha', podlaha(), podlaha({ parametre: [{ id: 'typ', nazov: 'Typ', volby: ina, predvolena: 'vinyl' }] }))?.pole).toBe(
      'Dlaždica Plávajúca podlaha – iná položka cenníka pri voľbe Laminát, predvolená voľba Vinyl',
    )
    const pridana = [...VOLBY, { id: 'parkety', nazov: 'Parkety', katalog: null }]
    expect(rozdielCastiDefinicie('dlazdica:podlaha', podlaha(), podlaha({ parametre: [{ id: 'typ', nazov: 'Typ', volby: pridana, predvolena: 'laminat' }] }))).toEqual({
      pole: 'Dlaždica Plávajúca podlaha – pridaná voľba Parkety',
      stara: 'Laminát, Vinyl',
      nova: 'Laminát, Vinyl, Parkety',
    })
    expect(rozdielCastiDefinicie('dlazdica:podlaha', podlaha({ sucasti: [{ id: 's', nazov: 'Podložka' }] }), podlaha({ sucasti: [] }))?.pole).toBe('Dlaždica Plávajúca podlaha – odstránená súčasť Podložka')
    expect(rozdielCastiDefinicie('dlazdica:podlaha', podlaha({ mj: 'm²' }), podlaha({ mj: 'bm' }))).toEqual({ pole: 'Dlaždica Plávajúca podlaha – zmenené: jednotka', stara: 'm²', nova: 'bm' })
    expect(rozdielCastiDefinicie('dlazdica:podlaha', podlaha({ mnozstvo: { druh: 'a' } }), podlaha({ mnozstvo: { druh: 'b' } }))).toEqual({ pole: 'Dlaždica Plávajúca podlaha – zmenené: množstvo', stara: 'pôvodné', nova: 'upravené' })
    expect(rozdielCastiDefinicie('dlazdica:podlaha', podlaha(), podlaha({ parametre: [{ id: 'typ', nazov: 'Typ', volby: VOLBY, predvolena: 'laminat', podmienka: { x: 1 } }] }))?.pole).toBe(
      'Dlaždica Plávajúca podlaha – upravený parameter Typ',
    )
    // odstránená dlaždica, nič rozpoznateľné, neznáma časť
    expect(rozdielCastiDefinicie('dlazdica:podlaha', podlaha(), null)?.pole).toBe('Dlaždica Plávajúca podlaha – odstránená')
    expect(rozdielCastiDefinicie('dlazdica:podlaha', podlaha(), podlaha())).toBeNull()
    expect(rozdielCastiDefinicie('texty', { a: 'x' }, { a: 'y' })).toBeNull()
    expect(rozdielCastiDefinicie('krok:a', null, null)).toBeNull()
  })

  it('posunutý krok a dlaždica v kroku s menami zo zápisu; bez mien (staršie záznamy) poradie a počet', () => {
    const nazvyKrokov = { buranie: 'Búranie', obklady: 'Obklady', malovanie: 'Maľovanie', zaver: 'Na záver' }
    const r = riadokHistorie(
      zaznam({
        entita: 'konfigurator_definicia',
        operacia: 'definicia.uloz',
        pole: 'poradie',
        stara: { kroky: ['buranie', 'obklady', 'malovanie', 'zaver'], rychleStarty: ['s'], nazvyKrokov, nazvyStartov: { s: 'Kúpeľňa' } },
        nova: { kroky: ['buranie', 'malovanie', 'obklady', 'zaver'], rychleStarty: ['s'], nazvyKrokov, nazvyStartov: { s: 'Kúpeľňa' } },
      }),
    )
    expect(r).toMatchObject({ pole: 'Poradie – posunutý krok Maľovanie', stara: '3. z 4', nova: '2. z 4' })
    // posun na koniec a viac posunov naraz
    expect(rozdielCastiDefinicie('poradie', { kroky: ['a', 'b', 'c'], nazvyKrokov: { a: 'A', b: 'B', c: 'C' } }, { kroky: ['b', 'c', 'a'], nazvyKrokov: { a: 'A', b: 'B', c: 'C' } })).toMatchObject({
      pole: 'Poradie – posunutý krok A',
      stara: '1. z 3',
      nova: '3. z 3',
    })
    expect(rozdielCastiDefinicie('poradie', { kroky: ['a', 'b', 'c', 'd'], nazvyKrokov: { a: 'A', b: 'B', c: 'C', d: 'D' } }, { kroky: ['b', 'a', 'd', 'c'], nazvyKrokov: { a: 'A', b: 'B', c: 'C', d: 'D' } })).toEqual({
      pole: 'Poradie – zmenené poradie krokov',
      stara: 'A, B, C, D',
      nova: 'B, A, D, C',
    })
    // pridaný rýchly štart; záznam pred k21 bez mien
    expect(rozdielCastiDefinicie('poradie', { kroky: ['a'], rychleStarty: ['s'], nazvyStartov: { s: 'Kúpeľňa' } }, { kroky: ['a'], rychleStarty: ['s', 't'], nazvyStartov: { s: 'Kúpeľňa', t: 'Byt' } })?.pole).toBe(
      'Poradie – pridaný rýchly štart Byt',
    )
    expect(rozdielCastiDefinicie('poradie', { kroky: ['a', 'b'] }, { kroky: ['b', 'a'] })).toEqual({ pole: 'Poradie – posunutý krok', stara: '2. z 2', nova: '1. z 2' })
    expect(t(rozdielCastiDefinicie('poradie', { kroky: ['a'] }, { kroky: ['a', 'b'] })?.nova ?? null)).toBe('2 kroky')
    // dlaždica v kroku a premenovaný krok
    const krok = (dlazdice: string[], z: Record<string, unknown> = {}) => ({ id: 'podlahy', nazov: 'Podlahy', otazka: 'Aké podlahy?', dlazdice, nazvyDlazdic: { l: 'Laminát', d: 'Dlažba' }, ...z })
    expect(rozdielCastiDefinicie('krok:podlahy', krok(['l', 'd']), krok(['d', 'l']))).toEqual({ pole: 'Krok Podlahy – posunutá dlaždica Dlažba', stara: '2. z 2', nova: '1. z 2' })
    expect(rozdielCastiDefinicie('krok:podlahy', krok(['l']), krok(['l'], { nazov: 'Podlaha' }))).toMatchObject({ pole: 'Krok Podlahy – premenovaný na Podlaha', stara: 'Podlahy', nova: 'Podlaha' })
    expect(rozdielCastiDefinicie('krok:podlahy', krok(['l']), krok(['l'], { otazka: 'Čo sa bude klásť?' }))).toEqual({ pole: 'Krok Podlahy – zmenené: otázka', stara: 'Aké podlahy?', nova: 'Čo sa bude klásť?' })
    // zápis názvov sám zmenou nie je
    expect(rozdielCastiDefinicie('krok:podlahy', krok(['l']), krok(['l'], { nazvyDlazdic: { l: 'Iný' } }))).toBeNull()
    expect(zmeneneVCasti(krok(['l']), krok(['l'], { nazvyDlazdic: {} }))).toEqual([])
  })

  it('rýchly štart: premenovanie a výskyty; pridaný štart', () => {
    const start = (z: Record<string, unknown> = {}) => ({ id: 'k', nazov: 'Kúpeľňa', ikona: 'x', vyskyty: [{}, {}], ...z })
    expect(rozdielCastiDefinicie('rychlyStart:k', start(), start({ nazov: 'Kúpeľňa komplet' }))).toEqual({ pole: 'Rýchly štart Kúpeľňa – premenovaný na Kúpeľňa komplet', stara: 'Kúpeľňa', nova: 'Kúpeľňa komplet' })
    expect(t(rozdielCastiDefinicie('rychlyStart:k', start(), start({ vyskyty: [{}] }))?.pole ?? null)).toBe('Rýchly štart Kúpeľňa – zmenené výskyty')
    expect(t(rozdielCastiDefinicie('rychlyStart:k', start(), start({ vyskyty: [{}] }))?.nova ?? null)).toBe('1 výskyt')
    expect(rozdielCastiDefinicie('rychlyStart:k', null, start())?.pole).toBe('Rýchly štart Kúpeľňa – pridaný')
    // pridaná časť: stará hodnota nie je – História ukáže iba novú, bez „— →“ (fáza C k21)
    expect(rozdielCastiDefinicie('rychlyStart:k', null, start())?.stara).toBeNull()
    expect(rozdielCastiDefinicie('krok:k', { nazov: 'Búranie', dlazdice: [] }, null)?.pole).toBe('Krok Búranie – odstránený')
  })

  it('podoba dlaždíc a volieb ľudsky: v Správe pre nové zákazky, v zákazke zo Správy; automatická snímka ceny', () => {
    const sprava = riadokHistorie(zaznam({ entita: 'nastavenie_modulu', entitaId: 'stavba-praca', operacia: 'definicia.uloz', pole: 'definiciaId', stara: 'r3', nova: 'r4' }))
    expect(sprava).toMatchObject({ pole: 'Dlaždice a voľby pre nové zákazky', stara: 'doterajšia podoba – zákazky si ju nechali', nova: 'upravená podoba' })
    expect(riadokHistorie(zaznam({ entita: 'nastavenie_modulu', entitaId: 'okna', pole: 'definiciaId', stara: null, nova: 'r1' }))).toMatchObject({ stara: null, nova: 'prvá podoba' })
    const zakazka = riadokHistorie(zaznam({ entita: 'konfig', entitaId: 'stavba-praca', operacia: 'konfig.nastav', pole: 'definiciaId', stara: null, nova: 'r4', zakazka: { id: 'z', nazov: 'Byt', cislo: '' } }))
    expect(zakazka).toMatchObject({ pole: 'Dlaždice a voľby zo Správy', stara: null, nova: 'podoba k tomuto dňu' })
    expect(riadokHistorie(zaznam({ entita: 'konfig', entitaId: 'stavba-praca', pole: 'definiciaId', stara: 'r3', nova: 'r4' }))).toMatchObject({ stara: 'predošlá podoba' })
    expect(JSON.stringify([sprava, zakazka])).not.toMatch(/revízi|pripnut/)
    const cena = riadokHistorie(
      zaznam({ entita: 'konfig', entitaId: 'stavba-praca/k1', operacia: 'konfig.nastav', pole: 'cena', stara: null, nova: { nakupMj: '4', cennikovaCena: null, rabat: null, platnostOd: '2026-11-29', nazov: 'Biela farba' } }),
    )
    expect(cena).toMatchObject({ co: 'Cena z cenníka zapamätaná automaticky', predmet: 'Stavba – práca · Biela farba', pole: 'Cena v zákazke', stara: null })
    expect(t(cena.nova)).toBe('nákup 4,00 € · od 29. 11. 2026')
    expect(riadokHistorie(zaznam({ entita: 'konfig', entitaId: 'stavba-praca/k1', operacia: 'konfig.nastav', pole: 'cena', stara: { nakupMj: '4' }, nova: null })).predmet).toBe('Stavba – práca')
  })
})

describe('agent – skripty a pravidlá „zvyčajne aj“ (kolo k10)', () => {
  it('operácie, entity, polia a filter „Agent“', () => {
    expect(popisOperacie({ operacia: 'agent_skript.rucne', entita: 'agent_skript', pole: null, stara: null, nova: { nazov: 'Kúpeľňa' } })).toBe('Nový skript')
    expect(popisOperacie({ operacia: 'agent_skript.zvyklost', entita: 'agent_skript', pole: null, stara: null, nova: {} })).toBe('Skript zo zvyklostí')
    expect(popisOperacie({ operacia: 'agent_skript.uprav', entita: 'agent_skript', pole: 'kroky', stara: [], nova: [] })).toBe('Upravený skript')
    expect(popisOperacie({ operacia: 'agent_pravidlo.zaloz', entita: 'agent_pravidlo', pole: null, stara: null, nova: {} })).toBe('Prijaté pravidlo „zvyčajne aj“')
    expect(popisOperacie({ operacia: 'konfigurator.zvyklost', entita: 'nastavenie_modulu', pole: 'predvolenaPrirazka', stara: '0.2', nova: '0.25' })).toBe('Predvolená hodnota zo zvyklostí')
    expect(popisOperacie({ operacia: null, entita: 'agent_pravidlo', pole: null, stara: { x: 1 }, nova: null })).toBe('Zmazané – pravidlo „zvyčajne aj“')
    expect(popisPola('agent_skript', 'frazy')).toBe('Spúšťacie frázy')
    expect(popisPola('agent_skript', 'kroky')).toBe('Kroky')
    expect(popisPola('agent_pravidlo', 'aktivne')).toBe('Aktívne')
    expect(druhZmeny('agent')?.operacie).toEqual(['agent_skript.', 'agent_pravidlo.', 'konfigurator.zvyklost'])
    expect(dostupneDruhy(['agent_pravidlo.uprav']).flatMap((s) => s.druhy.map((d) => d.kluc))).toEqual(['agent'])
  })

  it('hodnoty skriptu: kroky ako vety, frázy, pôvod; predmet z názvu', () => {
    expect(t(hodnotaHistorie('agent_skript', 'kroky', [{ druh: 'konfiguratory', kody: ['okna', 'dvere'] }, { druh: 'prirazka', modul: 'okna', prirazka: '0.25' }]))).toBe(
      '2 kroky: Zapnúť konfigurátory: Okná a Dvere · Prirážka Okná: 25 %',
    )
    expect(t(hodnotaHistorie('agent_skript', 'kroky', [{ druh: 'neznamy' }]))).toBe('1 krok')
    // veci konfigurátora dodá stránka (`veci:<kód>`) – „1 prácu a 2 veci“ ako panel Agent (fáza C k20); bez nich práce
    const start = [{ druh: 'rychlyStart', modul: 'zdravotechnika', nazov: 'Z', start: { druh: 'vyskyty', vyskyty: ['merace', 'wc', 'umyvadlo'].map((dlazdica) => ({ dlazdica, miestnosti: null, parametre: {}, mnozstvo: null })) } }]
    expect(t(hodnotaHistorie('agent_skript', 'kroky', start, { 'veci:zdravotechnika': 'wc umyvadlo sprcha' }))).toBe('1 krok: Zvoliť 1 prácu a 2 veci v konfigurátore Zdravotechnika')
    expect(t(hodnotaHistorie('agent_skript', 'kroky', start))).toBe('1 krok: Zvoliť 3 práce v konfigurátore Zdravotechnika')
    // položky (materiál, výrobky – `polozky:<kód>`) ako editor skriptu a panel Agent, nie „práce“ (fáza C k21, C12)
    const material = [{ druh: 'rychlyStart', modul: 'stavba-material', nazov: '', start: { druh: 'vyskyty', vyskyty: ['matDlazba', 'matObklad', 'pur'].map((dlazdica) => ({ dlazdica, miestnosti: null, parametre: {}, mnozstvo: null })) } }]
    expect(t(hodnotaHistorie('agent_skript', 'kroky', material, { 'polozky:stavba-material': 'matDlazba matObklad pur matPodlaha' }))).toBe('1 krok: Zvoliť 3 položky v Stavbe – materiál')
    expect(hodnotaHistorie('agent_skript', 'frazy', ['kúpeľňa', 'wc'])).toBe('„kúpeľňa“, „wc“')
    expect(hodnotaHistorie('agent_skript', 'frazy', [])).toBe('bez fráz')
    expect(hodnotaHistorie('agent_skript', 'povod', 'zakazka')).toBe('zo zákazky')
    expect(hodnotaHistorie('agent_skript', 'aktivny', false)).toBe('nie')
    expect(predmetZaznamu({ entita: 'agent_skript', entitaId: 's1', pole: null, stara: null, nova: { nazov: 'Kúpeľňa štandard', kroky: [] } })).toBe('Kúpeľňa štandard')
  })
})

describe('kolo k25 R1 – ceny s DPH v Histórii zmien', () => {
  it('nastavenie „Cenníkové ceny dodávateľov zadávam“ ľudsky: s DPH / bez DPH', () => {
    expect(popisPola('nastavenia', 'zadanieCienSDph')).toBe('Cenníkové ceny dodávateľov zadávam')
    expect(hodnotaHistorie('nastavenia', 'zadanieCienSDph', true)).toBe('s DPH')
    expect(hodnotaHistorie('nastavenia', 'zadanieCienSDph', false)).toBe('bez DPH')
  })
  it('cena zadaná s DPH: uložená bez DPH a „zadané 4,10 € s DPH“', () => {
    const sDph = { sadzba: '0.23', nakupMj: null, cennikovaCena: '4.1' }
    expect(t(hodnotaHistorie('katalog_polozka', 'cena', { platnostOd: '2026-12-01', nakupMj: null, cennikovaCena: '3.3333', rabat: null, sDph }))).toBe(
      'cenník 3,3333 € · zadané 4,10 € s DPH · od 1. 12. 2026',
    )
    expect(t(hodnotaHistorie('katalog_polozka', 'cena', { platnostOd: '2026-12-01', nakupMj: '10', cennikovaCena: null, rabat: null, sDph: { sadzba: '0.23', nakupMj: '12.3', cennikovaCena: null } }))).toBe(
      'nákup 10,00 € · zadané 12,30 € s DPH · od 1. 12. 2026',
    )
    // bez dátumu aj bez zadanej ceny ako doteraz
    expect(t(hodnotaHistorie('katalog_polozka', 'cena', { nakupMj: '10', cennikovaCena: null, rabat: null, sDph: 'nie' }))).toBe('nákup 10,00 €')
  })
})
