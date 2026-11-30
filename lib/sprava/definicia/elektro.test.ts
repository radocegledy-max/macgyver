/**
 * Správa → Dlaždice a voľby pri konfigurátore 04 Elektroinštalácia (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §6):
 * matica zvyčajných počtov (typy miestností, bunky, poradie pre všetky veci kroku naraz, nový a odobratý typ), náhľad
 * 25 / 12 / 16 / 3 nad šablónou, súčasti (deliteľ, riadky, ktoré vzniknú, značky riadku), odporúčanie „Pridá aj“,
 * výskyt štartu „podľa zvyčajných počtov“ a „Pridať iba keď“, texty, ľudské hlášky overenia a upozornenia, „Uložiť do
 * Správy“ čísla pravidla – a že 01 – 03 nové polia ani texty nedostanú.
 */
import { describe, expect, it } from 'vitest'
import { VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator'
import type { DefiniciaKonfiguratora, Dlazdica, Krok, PravidloSucasti, SablonaMiestnosti, Sucast } from '@/lib/kalkulacia/konfigurator/typy'
import { overDefiniciu } from '@/lib/konfigurator/dynamicky/definicia'
import { definicia04, miestnostiSablony04, PRIRAZKA_04, snimka04 } from '@/lib/testy/elektroinstalacia'
import { definicia01 } from '@/lib/testy/konfigurator'
import { definicia02 } from '@/lib/testy/material'
import { definicia03 } from '@/lib/testy/zdravotechnika'
import { chybyDefinicie, textChyby, upozorneniaDefinicie } from './chyby'
import {
  bunkaZvycajnych,
  kdeStartu,
  nastavAkVyskytu,
  nastavBezMiesta,
  nastavBunkuZvycajnych,
  nastavDelitel,
  nastavKusyStartu,
  nastavSuhrnRiadkov,
  nastavTvaryVeci,
  nastavZnackyRiadku,
  nastavZobrazenie,
  nastavZRiadkov,
  odoberTypZvycajnych,
  posunTypZvycajnych,
  pridajAj,
  pridajTypZvycajnych,
  rataZnackyRiadkov,
  sucastiSoZnackouRiadku,
  typyZvycajnych,
  veciMriezky,
  zmenAj,
  zmenKdeStartu,
  znackyRiadkovDefinicie,
} from './formular'
import { cenaDlazdice, nahladStartu, nahladVyskytuStartu, nahladZvycajnych } from './nahlad'
import { jednoduchyStav, zJednoduchehoStavu } from './podmienky'
import { miestnostiSoZnackou, textDelitela, textNaKus, textPodmienkyStavu, textPravidla, textSucastiVeci } from './texty'
import { miestoDlazdice, nahradKrok, ulozPravidloDoDefinicie } from './upravy'

const def = definicia04()
const krok = (id: string, d: DefiniciaKonfiguratora = def) => d.kroky.find((k) => k.id === id) as Krok
const dl = (id: string, d: DefiniciaKonfiguratora = def) => miestoDlazdice(d, id)?.dlazdica as Dlazdica
const sucast = (d: Dlazdica, id: string) => d.sucasti.find((s) => s.id === id) as Sucast
const nb = (t: string) => t.replace(/[  ]/g, ' ')
/** Šablóna miestností po seede 04: 7 miestností (Chodba so značkou chodba). */
const sablona = (vNovej = true): SablonaMiestnosti[] =>
  miestnostiSablony04().map((m) => ({ id: m.kod, kod: m.kod, nazov: m.nazov, poradie: m.poradie, dlzka: m.dlzka, sirka: m.sirka, dvere: m.dvere, okna: m.okna, znacky: m.znacky, vNovejZakazke: vNovej }))
const POCTY = (k: Krok) => Object.fromEntries(veciMriezky(k).map((v) => [v.id, v.zvycajne?.pravidla.map((p) => `${p.znacka}=${p.pocet}`).join(' ') + ` / ${v.zvycajne?.inak}`]))

describe('matica zvyčajných počtov (krok s mriežkou)', () => {
  const miestnosti = krok('miestnosti')

  it('riadky = typy v poradí pravidiel, stĺpce = veci kroku; bunka = počet, „Iná miestnosť“ = inak', () => {
    expect(veciMriezky(miestnosti).map((v) => v.id)).toEqual(['zasuvky', 'vypinace', 'svetla', 'internet'])
    expect(typyZvycajnych(miestnosti)).toEqual(['wc', 'kupelna', 'mokra', 'kuchyna', 'obyvacka', 'izba', 'chodba'])
    expect(bunkaZvycajnych(dl('zasuvky'), 'kuchyna')).toBe('7')
    expect(bunkaZvycajnych(dl('zasuvky'), null)).toBe('1')
    expect(bunkaZvycajnych(dl('internet'), null)).toBe('0')
    expect(bunkaZvycajnych(dl('zasuvky'), 'pracovna')).toBeNull()
    // vec bez zvyčajných počtov (Spotrebiče) = prázdne bunky
    expect(bunkaZvycajnych(dl('doska'), null)).toBeNull()
    // poradie riadkov editora: najprv jeho poradie (aj typ bez čísla), potom ostatné typy pravidiel
    expect(typyZvycajnych(miestnosti, ['pracovna', 'kuchyna'])).toEqual(['pracovna', 'kuchyna', 'wc', 'kupelna', 'mokra', 'obyvacka', 'izba', 'chodba'])
  })

  it('kuchyňa 7 → 9 zásuviek: zmení sa iba bunka; prázdna bunka pravidlo odoberie, číslo ho vráti na to isté miesto', () => {
    const typy = typyZvycajnych(miestnosti)
    const k9 = nastavBunkuZvycajnych(miestnosti, 'zasuvky', 'kuchyna', '9', typy)
    expect(POCTY(k9).zasuvky).toBe('wc=0 kupelna=2 mokra=0 kuchyna=9 obyvacka=6 izba=4 chodba=2 / 1')
    expect(POCTY(k9).vypinace).toBe(POCTY(miestnosti).vypinace)
    const bez = nastavBunkuZvycajnych(k9, 'zasuvky', 'kuchyna', null, typy)
    expect(bunkaZvycajnych(dl('zasuvky', nahradKrok(def, bez)), 'kuchyna')).toBeNull()
    expect(POCTY(nastavBunkuZvycajnych(bez, 'zasuvky', 'kuchyna', '7', typy))).toEqual(POCTY(miestnosti))
    // „Iná miestnosť“
    expect(bunkaZvycajnych(dl('svetla', nahradKrok(def, nastavBunkuZvycajnych(miestnosti, 'svetla', null, '2', typy))), null)).toBe('2')
  })

  it('vec bez zvyčajných počtov ich dostane prvým číslom; vec bez pravidiel ich prázdnou „Inou miestnosťou“ stratí', () => {
    const bezInternetu: Krok = { ...miestnosti, dlazdice: miestnosti.dlazdice.map((d) => (d.id === 'internet' ? { ...d, zvycajne: undefined } : d)) }
    const jeden = nastavBunkuZvycajnych(bezInternetu, 'internet', 'obyvacka', '2', typyZvycajnych(bezInternetu))
    expect(veciMriezky(jeden).find((v) => v.id === 'internet')?.zvycajne).toEqual({ pravidla: [{ znacka: 'obyvacka', pocet: '2' }], inak: '0' })
    const lenIna = nastavBunkuZvycajnych(bezInternetu, 'internet', null, '1', [])
    expect(veciMriezky(lenIna).find((v) => v.id === 'internet')?.zvycajne).toEqual({ pravidla: [], inak: '1' })
    expect('zvycajne' in veciMriezky(nastavBunkuZvycajnych(lenIna, 'internet', null, null, [])).find((v) => v.id === 'internet')!).toBe(false)
    // vec s pravidlami si „inak“ prázdnou bunkou nezruší (formulár povie „Doplňte číslo“)
    expect(nastavBunkuZvycajnych(miestnosti, 'zasuvky', null, null, [])).toEqual(miestnosti)
    // vec mimo kroku sa nemení
    expect(nastavBunkuZvycajnych(miestnosti, 'doska', 'kuchyna', '3', [])).toEqual(miestnosti)
  })

  it('poradie typov platí pre všetky veci kroku naraz; nový typ dostane počty „Iná miestnosť“; odobratý zmizne zo všetkých', () => {
    const x = posunTypZvycajnych(miestnosti, 'chodba', -1)!
    expect(x.poradie).toEqual(['wc', 'kupelna', 'mokra', 'kuchyna', 'obyvacka', 'chodba', 'izba'])
    for (const v of veciMriezky(x.krok)) expect(v.zvycajne!.pravidla.map((p) => p.znacka)).toEqual(x.poradie)
    expect(posunTypZvycajnych(miestnosti, 'wc', -1)).toBeNull()
    expect(posunTypZvycajnych(miestnosti, 'chodba', 1)).toBeNull()
    const s = pridajTypZvycajnych(miestnosti, 'pracovna')
    expect(veciMriezky(s).map((v) => bunkaZvycajnych(v, 'pracovna'))).toEqual(['1', '1', '1', '0'])
    expect(pridajTypZvycajnych(s, 'pracovna')).toEqual(s)
    expect(veciMriezky(odoberTypZvycajnych(s, 'pracovna')).map((v) => v.zvycajne)).toEqual(veciMriezky(miestnosti).map((v) => v.zvycajne))
    // typ bez čísla v žiadnej veci sa dá posunúť (iba poradie riadkov editora)
    const y = posunTypZvycajnych(miestnosti, 'pracovna', -1, [...typyZvycajnych(miestnosti), 'pracovna'])!
    expect(y.poradie.slice(-2)).toEqual(['pracovna', 'chodba'])
    // nové pravidlo v bunke sa zaradí podľa poradia riadkov
    const z = nastavBunkuZvycajnych(miestnosti, 'zasuvky', 'pracovna', '3', ['wc', 'pracovna', 'kupelna'])
    expect(veciMriezky(z)[0]!.zvycajne!.pravidla.slice(0, 3).map((p) => p.znacka)).toEqual(['wc', 'pracovna', 'kupelna'])
    // upravená matica prejde overením
    expect(overDefiniciu(nahradKrok(def, x.krok)).ok).toBe(true)
  })

  it('náhľad nad šablónou: 25 zásuviek, 12 vypínačov, 16 svetiel a 3 internetové zásuvky; kuchyňa 9 → 27 zásuviek', () => {
    expect(nb(nahladZvycajnych(miestnosti, sablona(), def).text)).toBe('V novej zákazke so 7 miestnosťami: 25 zásuviek, 12 vypínačov, 16 svetiel a 3 internetové zásuvky.')
    expect(nahladZvycajnych(miestnosti, sablona(), def).veci.map((v) => v.kusy)).toEqual([25, 12, 16, 3])
    const k9 = nastavBunkuZvycajnych(miestnosti, 'zasuvky', 'kuchyna', '9', typyZvycajnych(miestnosti))
    expect(nb(nahladZvycajnych(k9, sablona(), def).text)).toMatch(/^V novej zákazke so 7 miestnosťami: 27 zásuviek,/)
    // šablóna bez „v novej zákazke“ – všetky miestnosti šablóny (pri veciach aj bez rozmerov)
    expect(nb(nahladZvycajnych(miestnosti, sablona(false), def).text)).toMatch(/^Na 7 miestnostiach zo šablóny: 25 zásuviek/)
    expect(nb(nahladZvycajnych(miestnosti, sablona().slice(0, 1), def).text)).toBe('V novej zákazke s 1 miestnosťou: 6 zásuviek, 2 vypínače, 2 svetlá a 1 internetová zásuvka.')
    expect(nahladZvycajnych(miestnosti, [], def).text).toMatch(/^Šablóna miestností je prázdna/)
    // vec bez tvarov: „Názov počet“; krok bez zvyčajných počtov
    const bezTvarov: Krok = { ...miestnosti, dlazdice: [{ ...dl('zasuvky'), tvary: undefined }] }
    expect(nb(nahladZvycajnych(bezTvarov, sablona(), def).text)).toBe('V novej zákazke so 7 miestnosťami: Zásuvky 25.')
    expect(nahladZvycajnych(krok('spotrebice'), sablona(), def).text).toMatch(/zatiaľ nič/)
  })

  it('predložka pred počtom miestností: so 4, so 6, so 17, s 9, s 20, so 40, so 100, s 200', () => {
    const miestnosti04 = sablona()
    const n = (pocet: number) => {
      const s = Array.from({ length: pocet }, (_, i) => ({ ...miestnosti04[i % 7]!, id: `x${i}`, kod: `x${i}` }))
      return nb(nahladZvycajnych({ dlazdice: [dl('zasuvky')] }, s, def).text).split(':')[0]
    }
    expect([4, 6, 17, 9, 20, 40, 100, 200].map(n)).toEqual([
      'V novej zákazke so 4 miestnosťami',
      'V novej zákazke so 6 miestnosťami',
      'V novej zákazke so 17 miestnosťami',
      'V novej zákazke s 9 miestnosťami',
      'V novej zákazke s 20 miestnosťami',
      'V novej zákazke so 40 miestnosťami',
      'V novej zákazke so 100 miestnosťami',
      'V novej zákazke s 200 miestnosťami',
    ])
  })
})

describe('krok, vec, súčasti', () => {
  it('zobrazenie kroku a súhrn riadkov pod krokom', () => {
    expect(nastavZobrazenie(krok('spotrebice'), true).zobrazenie).toBe('mriezka')
    expect('zobrazenie' in nastavZobrazenie(krok('miestnosti'), false)).toBe(false)
    expect(nastavSuhrnRiadkov(krok('miestnosti'), true, 'kabel').suhrnRiadkov).toEqual({ znacka: 'kabel', nadpis: 'Rátajú sa samy', veta: '' })
    expect(nastavSuhrnRiadkov(krok('sekanie'), true).suhrnRiadkov).toEqual(krok('sekanie').suhrnRiadkov)
    expect('suhrnRiadkov' in nastavSuhrnRiadkov(krok('sekanie'), false)).toBe(false)
  })

  it('„Ako sa to volá“ veci – všetky tri prázdne = pole preč', () => {
    expect(nastavTvaryVeci(dl('zasuvky'), ['zásuvka', 'zásuvky', 'zásuviek']).tvary).toEqual(['zásuvka', 'zásuvky', 'zásuviek'])
    expect('tvary' in nastavTvaryVeci(dl('zasuvky'), ['', ' ', ''])).toBe(false)
  })

  it('deliteľ, riadky, ktoré vzniknú, značky riadku', () => {
    const b16 = sucast(dl('rozvadzac'), 'b16').mnozstvo as Extract<PravidloSucasti, { druh: 'kusyDlazdic' }>
    expect(nastavDelitel(b16, '5').delitel).toBe('5')
    expect('delitel' in nastavDelitel(b16, null)).toBe(false)
    expect(nastavZRiadkov(b16, true).zRiadkov).toBe(true)
    expect('zRiadkov' in nastavZRiadkov(nastavZRiadkov(b16, true), false)).toBe(false)
    const krab = sucast(dl('zasuvky'), 'krabica')
    expect(nastavZnackyRiadku(krab, ['krabica', 'kabel']).znacky).toEqual(['krabica', 'kabel'])
    expect('znacky' in nastavZnackyRiadku(krab, [])).toBe(false)
    expect(znackyRiadkovDefinicie(def)).toEqual(['kabel', 'krabica'])
    expect(sucastiSoZnackouRiadku(def, 'krabica')).toEqual(['Krabica (Zásuvky, Vypínače, Internet, TV zásuvka)'])
    expect(rataZnackyRiadkov(def)).toBe(true)
    // 01 – 03 nič neráta podľa značiek riadkov (pole „Značky riadku“ neuvidia)
    expect([definicia01(), definicia02(), definicia03()].map(rataZnackyRiadkov)).toEqual([false, false, false])
    expect(znackyRiadkovDefinicie(definicia03())).toEqual([])
  })

  it('texty súčastí: „4 m na kus“, „15 m“, „2 ks“, deliteľ; 03 bez zmeny', () => {
    const z = dl('zasuvky')
    expect(nb(textPravidla(sucast(z, 'kabel').mnozstvo, z, sucast(z, 'kabel').mj))).toBe('4 m na kus')
    expect(textPravidla(sucast(z, 'kryt').mnozstvo, z, sucast(z, 'kryt').mj)).toBe('1 na kus')
    const r = dl('rozvadzac')
    expect(textPravidla(sucast(r, 'rcd').mnozstvo, r, sucast(r, 'rcd').mj)).toBe('2 ks')
    expect(textPravidla(sucast(r, 'b16').mnozstvo, r)).toBe('1 na každé 4 · kusy so značkou zasuvka')
    expect(textPravidla(sucast(r, 'b10').mnozstvo, r)).toBe('1 na každých 6 · kusy so značkou svetlo')
    expect(textPravidla(sucast(dl('pomocny'), 'sadra').mnozstvo, dl('pomocny'))).toBe('1 na každé 3 · riadky so značkou krabica')
    expect(textPravidla(sucast(dl('privod'), 'kabel').mnozstvo, dl('privod'), 'm')).toBe('15 m')
    expect(textPravidla({ druh: 'kusyDlazdic', znacka: 'krabica', tvary: ['a', 'b', 'c'], zRiadkov: true }, dl('pomocny'))).toBe('počet riadkov so značkou krabica')
    expect(textPravidla({ druh: 'kusyDlazdic', znacka: 'x', tvary: ['a', 'b', 'c'], delitel: '1' }, dl('pomocny'))).toBe('1 na 1 · kusy so značkou x')
    expect(nb(textSucastiVeci(sucast(z, 'kabel'), z))).toBe('4 m na kus · iba keď Čo sa robí je Nový vývod · položka cenníka')
    expect([textDelitela('2'), textDelitela('4'), textDelitela('5'), textDelitela('12')]).toEqual(['1 na každé 2', '1 na každé 4', '1 na každých 5', '1 na každých 12'])
    expect([textNaKus('2', null), textNaKus('2', 'ks'), nb(textNaKus('0.5', 'm'))]).toEqual(['2 na kus', '2 na kus', '0,5 m na kus'])
    // 03: „2 na kus“ a „počet kusov dlaždíc so značkou pripojenie“ ako doteraz
    const d03 = definicia03()
    const umyvadlo = miestoDlazdice(d03, 'umyvadlo')!.dlazdica
    expect(textPravidla(sucast(umyvadlo, 'rv').mnozstvo, umyvadlo, sucast(umyvadlo, 'rv').mj)).toBe('2 na kus')
    const rozvody = miestoDlazdice(d03, 'rozvody')!.dlazdica
    expect(rozvody.sucasti.map((s) => textPravidla(s.mnozstvo, rozvody, s.mj)).filter((t) => t.includes('značkou'))).toEqual(['počet kusov dlaždíc so značkou pripojenie'])
  })

  it('typ miestnosti so šablónou („kupelna · Kúpeľňa“)', () => {
    expect(miestnostiSoZnackou('kupelna', sablona())).toBe('Kúpeľňa')
    expect(miestnostiSoZnackou('izba', sablona())).toBe('Obývačka, Kuchyňa, Spálňa …')
    expect(miestnostiSoZnackou('pracovna', sablona())).toBe('')
  })
})

describe('odporúčania a rýchle štarty', () => {
  it('„Pridá aj“: pridať ďalšiu dlaždicu, zmeniť, odobrať (posledná = pole preč)', () => {
    const o = krok('sekanie').odporucania[0]!
    expect(o.aj?.map((x) => x.dlazdica)).toEqual(['pokladka'])
    const dlazdice = krok('sekanie').dlazdice
    const s2 = pridajAj(o, dlazdice)
    expect(s2.aj?.map((x) => x.dlazdica)).toEqual(['pokladka', 'prierazy'])
    expect(zmenAj(s2, 1, 'demontaz').aj?.map((x) => x.dlazdica)).toEqual(['pokladka', 'demontaz'])
    expect('aj' in zmenAj(o, 0, null)).toBe(false)
    expect(pridajAj(o, [{ id: 'drazkovanie' }, { id: 'pokladka' }])).toBe(o)
  })

  it('podmienka „dlaždica je pridaná a jej voľba je …“ – jednoduchý tvar s voľbou a veta', () => {
    const o = krok('rozvadzac').odporucania[0]!
    const s = jednoduchyStav(o.podmienka)!
    expect(s.je.map((p) => [p.id, 'ak' in p ? JSON.stringify(p.ak) : null])).toEqual([
      ['zasuvky', JSON.stringify({ parameter: 'co', je: ['novy'] })],
      ['vypinace', JSON.stringify({ parameter: 'co', je: ['novy'] })],
      ['svetla', null],
      ['internet', null],
      ['tv', null],
    ])
    expect(zJednoduchehoStavu(s)).toEqual(o.podmienka)
    expect(textPodmienkyStavu(def, o.podmienka)).toBe(
      'je vybraná dlaždica Zásuvky (Čo sa robí je Nový vývod) alebo je vybraná dlaždica Vypínače (Čo sa robí je Nový vývod) alebo je vybraná dlaždica Svetlá alebo je vybraná dlaždica Internet alebo je vybraná dlaždica TV zásuvka a nie je vybraná dlaždica Nový rozvádzač',
    )
  })

  it('výskyt štartu „podľa zvyčajných počtov“ (všetky miestnosti alebo výber), „Pridať iba keď“, veta bez miesta', () => {
    const [kompletna, , kuchyna] = def.rychleStarty
    const zas = kompletna!.vyskyty[0]!
    expect(kdeStartu(zas)).toBe('zvycajne')
    expect(kdeStartu(kuchyna!.vyskyty[0]!)).toBe('zvycajne')
    expect(zmenKdeStartu(zas, 'predvolene', [])).toEqual({ ...zas, mnozstvo: null })
    expect(zmenKdeStartu({ ...zas, mnozstvo: null }, 'zvycajne', [])).toEqual(zas)
    // výber miestností ostáva
    expect(zmenKdeStartu({ ...kuchyna!.vyskyty[0]!, mnozstvo: null }, 'zvycajne', []).miestnosti).toEqual({ druh: 'soZnackou', znacky: ['kuchyna'] })
    expect(zmenKdeStartu(zas, 'vybrane', ['kuchyna'])).toEqual({ ...zas, miestnosti: { druh: 'soZnackou', znacky: ['kuchyna'] }, mnozstvo: null })
    expect(nastavKusyStartu(zas, '3')).toBe(zas)
    const skrinka = kompletna!.vyskyty.find((v) => v.dlazdica === 'skrinka')!
    expect(skrinka.ak).toEqual({ dlazdica: 'internet' })
    expect('ak' in nastavAkVyskytu(skrinka, null)).toBe(false)
    expect(nastavAkVyskytu(zas, { dlazdica: 'internet' }).ak).toEqual({ dlazdica: 'internet' })
    expect(nastavBezMiesta(kuchyna!, '').bezMiesta).toBeUndefined()
    expect(nastavBezMiesta(kompletna!, 'Zákazka nemá miestnosti.').bezMiesta).toBe('Zákazka nemá miestnosti.')
  })

  it('náhľad rýchlych štartov nad 7 miestnosťami šablóny: zlúčené položky a suma (34 · 2 969 €, 8 · 452 €, 21 · 718 €)', () => {
    const miestnosti = miestnostiSablony04()
    const n = (id: string) => {
      const x = nahladStartu(def, def.rychleStarty.find((r) => r.id === id)!, { ceny: snimka04(), prirazka: PRIRAZKA_04, miestnosti, vypocet: VYCHODZI_VYPOCET_MIESTNOSTI })
      return [x.pocetRiadkov, x.predaj.zaokruhlene]
    }
    expect([n('kompletna'), n('vymena'), n('kuchyna')]).toEqual([
      [34, '2969.40'],
      [8, '451.69'],
      [21, '717.73'],
    ])
  })
})

describe('overenie – ľudské hlášky a upozornenia', () => {
  it('duplicitný typ, značka riadku bez súčasti, značka riadku, ktorú nič neráta, zlučovanie bez prepisu', () => {
    const m = krok('miestnosti')
    const dup = nahradKrok(def, { ...m, dlazdice: m.dlazdice.map((d) => (d.id === 'zasuvky' ? { ...d, zvycajne: { pravidla: [...d.zvycajne!.pravidla, { znacka: 'wc', pocet: '1' }], inak: '1' } } : d)) })
    expect(chybyDefinicie(dup, def).map(textChyby)).toContain('Miestnosti › Zásuvky › zvyčajné počty: Typ miestnosti „wc“ je v zvyčajných počtoch dvakrát – jeden riadok odoberte.')
    const pomocny = dl('pomocny')
    const bezZnacky = { ...pomocny, sucasti: pomocny.sucasti.map((s) => (s.id === 'sadra' ? { ...s, mnozstvo: { ...(s.mnozstvo as object), znacka: 'sadrokarton' } as PravidloSucasti } : s)) }
    const d1 = nahradKrok(def, { ...krok('zaver'), dlazdice: krok('zaver').dlazdice.map((d) => (d.id === 'pomocny' ? bezZnacky : d)) })
    expect(chybyDefinicie(d1, def).map(textChyby)).toContain('Na záver › Pomocný materiál › súčasť Sadra: Značku riadku „sadrokarton“ nemá žiadna súčasť – pridajte ju pri súčasti v „Značky riadku“ (napríklad krabici), inak nie je čo rátať.')
    const z = dl('zasuvky')
    const s3 = nahradKrok(def, { ...krok('miestnosti'), dlazdice: krok('miestnosti').dlazdice.map((d) => (d.id === 'zasuvky' ? { ...z, sucasti: z.sucasti.map((s) => (s.id === 'kryt' ? { ...s, znacky: ['kryt'] } : s)) } : d)) })
    expect(chybyDefinicie(s3, def).map(textChyby)).toContain(
      'Miestnosti › Zásuvky › súčasť Kryt zásuvky: Značku riadku tu nič neráta – ráta ju pravidlo „Rátať riadky, ktoré vzniknú“ alebo súhrn riadkov pod krokom. Pridajte ho, alebo značku odoberte.',
    )
    expect(chybyDefinicie({ ...def, prepisPodlaPolozky: false }, def).map(textChyby)).toEqual(['rovnaké položky v jednom riadku: Zlučovanie riadkov potrebuje, aby prepísaná cena platila pre položku v celom konfigurátore.'])
    expect(chybyDefinicie(def, def)).toEqual([])
  })

  it('upozornenia (neblokujú): mriežka bez veci, vec v mriežke bez „+ Pridať ďalšie …“', () => {
    expect(upozorneniaDefinicie(def)).toEqual([])
    const m = krok('miestnosti')
    const bezOpakovania = nahradKrok(def, { ...m, dlazdice: m.dlazdice.map((d) => (d.id === 'internet' ? { ...d, opakovanie: null } : d)) })
    expect(upozorneniaDefinicie(bezOpakovania).map(textChyby)).toEqual(['Miestnosti › Internet › viac výskytov: Vec „Internet“ v mriežke nemá „+ Pridať ďalšie …“ – iné nastavenie v ďalšom stĺpci sa nedá pridať.'])
    expect(chybyDefinicie(bezOpakovania)).toEqual([])
    const prazdna = nahradKrok(def, nastavZobrazenie(krok('zaver'), true))
    expect(upozorneniaDefinicie(prazdna).map(textChyby)).toEqual(['Na záver › ako sa ukážu veci: Krok „Na záver“ nemá žiadnu vec po miestnostiach – mriežka bude prázdna.'])
    // pri chybách iba chyby
    expect(upozorneniaDefinicie({ ...bezOpakovania, prepisPodlaPolozky: false })).toEqual([])
    // 01 – 03 upozornenia nemajú
    expect([definicia01(), definicia02(), definicia03()].map((d) => upozorneniaDefinicie(d))).toEqual([[], [], []])
  })
})

describe('„Uložiť do Správy“ čísla pravidla zo zákazky', () => {
  const ulozit = (dlazdica: string, sucastId: string, krat: string | null, delitel: string | null) => ulozPravidloDoDefinicie(def, { dlazdica, sucast: sucastId, krat, delitel })
  const pravidlo = (v: ReturnType<typeof ulozit>, dlazdica: string, sucastId: string) => ('definicia' in v ? sucast(dl(dlazdica, v.definicia), sucastId).mnozstvo : v)

  it('kábel 4 → 5 m na kus, ističe 1 na každé 4 → 5, RCD 2 → 3, „1“ = pole preč', () => {
    expect(pravidlo(ulozit('zasuvky', 'kabel', '5', null), 'zasuvky', 'kabel')).toEqual({ druh: 'hlavne', krat: '5' })
    expect(pravidlo(ulozit('rozvadzac', 'b16', null, '5'), 'rozvadzac', 'b16')).toMatchObject({ druh: 'kusyDlazdic', znacka: 'zasuvka', delitel: '5' })
    expect(pravidlo(ulozit('rozvadzac', 'rcd', '3', null), 'rozvadzac', 'rcd')).toEqual({ druh: 'hlavne', krat: '3' })
    expect(pravidlo(ulozit('zasuvky', 'kabel', '1', null), 'zasuvky', 'kabel')).toEqual({ druh: 'hlavne' })
    // ostatné súčasti a dlaždice bez zmeny
    const v = ulozit('zasuvky', 'kabel', '5', null)
    expect('definicia' in v && v.definicia.kroky.slice(1)).toEqual(def.kroky.slice(1))
  })

  it('pevné množstvo; chyby: riadok už nie je, ráta sa inak, nič na uloženie', () => {
    const d2 = nahradKrok(def, { ...krok('zaver'), dlazdice: krok('zaver').dlazdice.map((d) => (d.id === 'pomocny' ? { ...d, sucasti: d.sucasti.map((s) => (s.id === 'pena' ? { ...s, mnozstvo: { druh: 'pevne', mnozstvo: '1' } } : s)) } : d)) })
    const v = ulozPravidloDoDefinicie(d2, { dlazdica: 'pomocny', sucast: 'pena', krat: '2', delitel: null })
    expect('definicia' in v && sucast(dl('pomocny', v.definicia), 'pena').mnozstvo).toEqual({ druh: 'pevne', mnozstvo: '2' })
    expect(ulozit('zasuvky', 'neznama', '5', null)).toEqual({ chyba: 'Tento riadok už v Správe nie je – upravte ho v Správe › Konfigurátory.' })
    expect(ulozit('zasuvky', 'kabel', null, '5')).toEqual({ chyba: 'Riadok „Kábel k zásuvke“ sa v Správe ráta inak – číslo upravte v Správe › Konfigurátory.' })
    expect(ulozit('rozvadzac', 'b16', '2', null)).toEqual({ chyba: 'Riadok „Ističe zásuvkových okruhov“ sa v Správe ráta inak – číslo upravte v Správe › Konfigurátory.' })
    expect(ulozit('zasuvky', 'kabel', null, null)).toEqual({ chyba: 'Číslo sa nezmenilo – nie je čo uložiť.' })
  })
})

describe('karta dlaždice 04 (cena ako v zákazke)', () => {
  it('vec s predajom z cenníka: „od 10,71 € za kus“ (výmena prístroja, kryt 1,2112 €); bez predaja z cenníka nižšia cena pri prirážke 10 %', () => {
    const k = { ceny: snimka04(), prirazka: PRIRAZKA_04, texty: def.texty }
    expect(nb(cenaDlazdice(dl('zasuvky'), { ...k, predajZCennika: true }).text)).toBe('od 10,71 € za kus · 8 riadkov')
    expect(nb(cenaDlazdice(dl('zasuvky'), k).text)).toBe('od 9,63 € za kus · 8 riadkov')
    expect(nb(cenaDlazdice(dl('svetla'), { ...k, predajZCennika: true }).text)).toBe('od 4,68 € za kus · 2 riadky')
  })
})

describe('náhľad výskytu štartu nad šablónou s miestnosťou bez názvu', () => {
  it('miestnosť bez názvu (import zo vzoru) sa volá kódom', () => {
    const miestnosti = [{ ...miestnostiSablony04()[1]!, kod: '1.01', nazov: '' }]
    expect(nahladVyskytuStartu(def, def.rychleStarty[0]!.vyskyty[0]!, { miestnosti, vypocet: VYCHODZI_VYPOCET_MIESTNOSTI })).toEqual({ kusy: '7', kde: '1.01 7×' })
  })
})
