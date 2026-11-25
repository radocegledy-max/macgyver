import { describe, expect, it } from 'vitest'

import { NAZVY_NASTROJOV } from './nastroje'
import { CINNOSTI_NASTROJOV, jeBezpecneId, obsahujeInternyKod, obsahujeNazovNastroja, obsahujeSumu, ocistiText, ocistiZoznam, ocistovacPrudu } from './ocista'

describe('poistka textu modelu – názvy nástrojov a interné kódy', () => {
  it('každý nástroj má vecnú činnosť', () => {
    expect(Object.keys(CINNOSTI_NASTROJOV).sort()).toEqual([...NAZVY_NASTROJOV].sort())
  })

  it('„spustiť <nástroj>“ v kroku plánu → vecná činnosť (prípad z ostrého volania)', () => {
    expect(ocistiText('Spustiť skontroluj_modul a doplniť chýbajúce ceny.')).toBe('Skontrolovať konfigurátor a doplniť chýbajúce ceny.')
    expect(ocistiText('Po zameraní spustiť `prepocitaj_scenar()`.')).toBe('Po zameraní prepočítať scenár.')
    expect(ocistiText('Najprv použiť nástroj „hladaj_v_katalogu“.')).toBe('Najprv vyhľadať v katalógu.')
  })

  it('odkaz na nástroj sa vynechá, veta ostane', () => {
    expect(ocistiText('Cenu som navrhol nástrojom navrhni_cenu z posledného katalógu.')).toBe('Cenu som navrhol z posledného katalógu.')
    expect(ocistiText('Odhad som overil (prepocitaj_scenar).')).toBe('Odhad som overil.')
    expect(ocistiText('Položky som našiel pomocou hladaj_v_katalogu.')).toBe('Položky som našiel.')
  })

  it('veta, v ktorej názov nástroja ostal, sa vynechá celá', () => {
    expect(ocistiText('Pridal som hydroizoláciu. Výsledok vrátil skontroluj_modul bez chýb. Množstvo je 4,5 m².')).toBe('Pridal som hydroizoláciu. Množstvo je 4,5 m².')
    expect(ocistiText('Spustím navrhni_polozky.')).toBe('')
    expect(ocistiZoznam(['Obhliadka a zameranie.', 'navrhni_vymery podľa zamerania', 'Spustiť skontroluj_modul.'])).toEqual(['Obhliadka a zameranie.', 'Skontrolovať konfigurátor.'])
  })

  it('odrážky a odseky ostanú, vynechaný riadok nezanechá prázdny', () => {
    expect(ocistiText('- Prvá zmena.\n- Druhú vrátil citaj_zakazku.\n- Tretia zmena.')).toBe('- Prvá zmena.\n- Tretia zmena.')
    expect(ocistiText('Odsek jeden.\n\nOdsek dva.')).toBe('Odsek jeden.\n\nOdsek dva.')
  })

  it('kódy konfigurátorov a výmer → názvy, UUID a zdrojId vypadnú', () => {
    expect(ocistiText('Zapnutý je stavba-praca aj `rezijne-naklady`.')).toBe('Zapnutý je „Stavba – práca“ aj „Režijné náklady“.')
    expect(ocistiText('Výmera „podlaha_laminat“ je odhad 58,5 m².')).toBe('Výmera „Podlaha – laminát“ je odhad 58,5 m².')
    expect(ocistiText('Položka (id 0a1b2c3d-1111-4222-8333-444455556666) nemá cenu.')).toBe('Položka nemá cenu.')
    expect(ocistiText('Cena je z katalógu (zdrojId K3).')).toBe('Cena je z katalógu.')
    // bežné slová, ktoré sú zároveň kódom bez spojovníka, ostanú
    expect(ocistiText('Podlaha a dvere sa menia, steny sa maľujú.')).toBe('Podlaha a dvere sa menia, steny sa maľujú.')
    expect(ocistiText('Svietidla do okna a zdravotechnika ostávajú.')).toBe('Svietidla do okna a zdravotechnika ostávajú.')
    // kódy modulov 2 – 18 bez diakritiky (nie sú slovom) → názov; so spojovníkom vždy
    expect(ocistiText('V module mobiliar a calunenie chýba doprava, v baterie-sanita-obklad-dlazba-radiatory nie.')).toBe(
      'V module „Mobiliár“ a „Čalúnenie“ chýba doprava, v „Batérie / sanita / obklad / dlažba / radiátory“ nie.',
    )
    expect(ocistiText('Mobiliár a Elektroinštalácia sú v poriadku.')).toBe('Mobiliár a Elektroinštalácia sú v poriadku.')
    expect(obsahujeInternyKod('montáž v module elektroinstalacia')).toBe(true)
  })

  it('značky tučného písma vypadnú – rozhranie text neformátuje (prípad z ostrého volania, kolo k11)', () => {
    expect(ocistiText('Návrh nechávam bez zmeny: - **Dlažba:** formát 100 × 100 v konfigurátore nie je.')).toBe('Návrh nechávam bez zmeny: - Dlažba: formát 100 × 100 v konfigurátore nie je.')
    const prud = ocistovacPrudu()
    expect(prud.pridaj('**Maľovanie:** miestnosť „Terasa“ v zákazke nie je. ') + prud.dokonci()).toBe('Maľovanie: miestnosť „Terasa“ v zákazke nie je. ')
  })

  it('text bez nástrojov a kódov sa nemení', () => {
    const t = 'Navrhujem pridať hydroizoláciu sprchového kúta (4,5 m²) do sekcie Práce obkladačské.'
    expect(ocistiText(t)).toBe(t)
  })

  it('detekcia pre evaluácie', () => {
    expect(obsahujeNazovNastroja('spustiť skontroluj_modul')).toBe(true)
    expect(obsahujeNazovNastroja('skontrolovať modul')).toBe(false)
    expect(obsahujeInternyKod('modul stavba-material')).toBe(true)
    expect(obsahujeInternyKod('modul Stavba – materiál')).toBe(false)
    expect(obsahujeSumu('predaj 9 000 €')).toBe(true)
    expect(obsahujeSumu('odhad 20,5 tis. €')).toBe(true)
    expect(obsahujeSumu('cena 150 EUR')).toBe(true)
    expect(obsahujeSumu('obklad 24 m² a 3 kusy')).toBe(false)
  })
})

describe('poistka streamu', () => {
  it('posiela po celých vetách a vynechá vetu s nástrojom aj keď prišla po kúskoch', () => {
    const o = ocistovacPrudu()
    const kusy = ['Pridám hydro', 'izoláciu. Potom spus', 'tím skontroluj', '_modul. Hotovo', '.']
    const vystup = kusy.map((k) => o.pridaj(k)).join('') + o.dokonci()
    expect(vystup).toBe('Pridám hydroizoláciu. Hotovo.')
  })

  it('dlhý text bez bodky sa posiela po slovách', () => {
    const o = ocistovacPrudu()
    const dlhy = 'slovo '.repeat(80)
    expect(o.pridaj(dlhy).length).toBeGreaterThan(0)
    expect(o.dokonci()).toBe('')
  })

  it('interné id dynamického konfigurátora (kolo k11): iba také, čo sa v texte nevyskytne, sa nahradí názvom', () => {
    const kody = new Map([
      ['f60x60', '60 × 60'],
      ['intDvere', 'Interiérové dvere'],
      ['biela', 'Biela'],
      ['h10', 'do 10 cm'],
    ])
    expect(jeBezpecneId('f60x60')).toBe(true)
    expect(jeBezpecneId('intDvere')).toBe(true)
    expect(jeBezpecneId('biela')).toBe(false)
    expect(jeBezpecneId('m2')).toBe(false)
    expect(ocistiText('Dlažba f60x60 a intDvere, maľba biela.', kody)).toBe('Dlažba „60 × 60“ a „Interiérové dvere“, maľba biela.')
    expect(ocistiText('Dlažba f60x60.')).toBe('Dlažba f60x60.')
    const prud = ocistovacPrudu(kody)
    expect(prud.pridaj('Hrúbka h10 ostala. ') + prud.dokonci()).toBe('Hrúbka „do 10 cm“ ostala. ')
    expect(obsahujeInternyKod('Formát f60x60.', kody)).toBe(true)
    expect(obsahujeInternyKod('Maľba biela.', kody)).toBe(false)
    expect(obsahujeInternyKod('Formát f60x60.')).toBe(false)
    expect(ocistiText('Navrhol som to nástrojom navrhni_prace.')).toBe('Navrhol som to.')
    expect(ocistiText('Spustiť navrhni_miestnosti.')).toBe('Navrhnúť miestnosti.')
    expect(ocistiZoznam(['f60x60', ''])).toEqual(['f60x60'])
    expect(ocistiText('Bez kódov.', new Map([['biela', 'Biela']]))).toBe('Bez kódov.')
  })
})
