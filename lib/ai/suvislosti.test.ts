import { describe, expect, it } from 'vitest'

import type { Rozpocet } from '@/lib/kalkulacia'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { operacieKonfiguratora } from '@/lib/konfigurator/dynamicky/zosuladenie'
import { aplikujDavku } from '@/lib/operacie'
import { polozka, upravModul, upravPolozku } from '@/lib/testy/data'
import { zakazkaSVolbami } from '@/lib/testy/integracie'
import { vzorovaZakazka } from '@/lib/testy/operacie'

import { PRAVIDLA, pravidlaModulu, vyhodnotSuvislosti, zodpoveda } from './suvislosti'

const noveId = () => 'nova-polozka'
const SANITA = 'baterie-sanita-obklad-dlazba-radiatory'

function texty(r: Rozpocet, kod = 'stavba-praca') {
  return vyhodnotSuvislosti(r, kod, { noveId }).map((k) => [k.stav, k.text])
}

const modulPolozky = (r: Rozpocet, kod: string) => r.moduly.find((m) => m.kod === kod)?.polozky ?? []

function kontrola(r: Rozpocet, kod: string, pravidlo: string) {
  const k = vyhodnotSuvislosti(r, kod, { noveId }).find((x) => x.pravidlo === pravidlo)
  if (!k) throw new Error(`pravidlo ${pravidlo} sa nespustilo`)
  return k
}

/** Vzor bez položiek (riadky Excelu) modulu. */
function bez(r: Rozpocet, kod: string, riadky: number[]): Rozpocet {
  const a = aplikujDavku(
    r,
    riadky.map((x) => ({ typ: 'polozka.odstran' as const, modul: kod, id: polozka(r, kod, x).id })),
  )
  if (!a.ok) throw new Error(a.chyba.dovod)
  return a.rozpocet
}

describe('kontrola súvislostí – pravidlá ako dáta (bez AI)', () => {
  it('vzorová Stavba: tri pravidlá splnené, sprchovému kútu chýba hydroizolácia (texty podľa dizajnu)', () => {
    expect(texty(vzorovaZakazka())).toEqual([
      ['splnene', 'Stierkovanie má penetráciu'],
      ['splnene', 'Obklad má špárovanie a silikón'],
      ['splnene', 'Dlažba má niveláciu'],
      ['chyba', 'Sprchový kút nemá hydroizoláciu'],
    ])
  })

  it('návrh „Pridať položku“: Hydroizolácia sprchového kúta bez množstva, MJ a ceny na koniec sekcie obkladačských prác', () => {
    const r = vzorovaZakazka()
    const k = vyhodnotSuvislosti(r, 'stavba-praca', { noveId }).find((x) => x.pravidlo === 'sprcha-hydroizolacia')!
    const sekcia = polozka(r, 'stavba-praca', 64).sekciaId
    expect(k.spustace.map((s) => s.predmet)).toEqual(['Osadenie poličiek pod obklad sprch kút 1 ks'])
    expect(k.novyNavrh?.operacie).toEqual([
      {
        typ: 'polozka.pridaj',
        modul: 'stavba-praca',
        sekciaId: sekcia,
        polozka: expect.objectContaining({ id: 'nova-polozka', predmet: 'Hydroizolácia sprchového kúta', mj: '', mnozstvo: null, nakupMj: null, rezim: 'inherit' }),
      },
    ])
    expect(k.novyNavrh?.rozdiel.moduly[0]?.bezCeny).toEqual({ pred: 4, po: 5 })
    const po = aplikujDavku(r, k.novyNavrh!.operacie)
    if (!po.ok) throw new Error('aplikovanie')
    // po pridaní je pravidlo splnené (položka bez množstva → upozornenie)
    expect(texty(po.rozpocet).at(-1)).toEqual(['upozornenie', 'Sprchový kút má hydroizoláciu'])
  })

  it('nájde chýbajúcu penetráciu po jej odstránení (maliarska penetrácia sa neráta)', () => {
    const r = vzorovaZakazka()
    const p = polozka(r, 'stavba-praca', 25)
    const po = aplikujDavku(r, [{ typ: 'polozka.odstran', modul: 'stavba-praca', id: p.id }])
    if (!po.ok) throw new Error('aplikovanie')
    const k = vyhodnotSuvislosti(po.rozpocet, 'stavba-praca', { noveId })[0]!
    expect([k.stav, k.text]).toEqual(['chyba', 'Stierkovanie nemá penetráciu'])
    expect(k.novyNavrh?.operacie[0]).toMatchObject({ typ: 'polozka.pridaj', polozka: { predmet: 'Penetrovanie stien pod stierku' } })
  })

  it('položka mimo súčtu požiadavku nespĺňa; bez množstva je upozornenie; spúšťač mimo súčtu pravidlo nespustí', () => {
    const r = vzorovaZakazka()
    const mimo = upravPolozku(r, 'stavba-praca', 29, { zapocitana: false })
    const k = vyhodnotSuvislosti(mimo, 'stavba-praca', { noveId }).find((x) => x.pravidlo === 'dlazba-nivelizacia')!
    expect(k).toMatchObject({ stav: 'chyba', text: 'Dlažba nemá niveláciu', poznamka: 'Nivelácia je iba v položke mimo súčtu – v ponuke nebude.', novyNavrh: null })

    const bezQ = upravPolozku(r, 'stavba-praca', 62, { mnozstvo: null })
    const s = vyhodnotSuvislosti(bezQ, 'stavba-praca', { noveId }).find((x) => x.pravidlo === 'obklad-sparovanie')!
    expect(s).toMatchObject({ stav: 'upozornenie', text: 'Obklad má špárovanie a silikón', poznamka: 'Silikón nemá zadané množstvo.' })

    const bezSprchy = upravPolozku(r, 'stavba-praca', 64, { zapocitana: false })
    expect(vyhodnotSuvislosti(bezSprchy, 'stavba-praca', { noveId }).map((x) => x.pravidlo)).not.toContain('sprcha-hydroizolacia')
  })

  it('vzor je začiatok slova: „montáž“ nie je „demontáž“, „sifón“ nie je „polsifón“; skupina „aj“ a vylúčenie', () => {
    expect(zodpoveda('Montáž a demontáž okien', { vzory: ['montaz'] })).toBe(true)
    expect(zodpoveda('Demontáž pôvodných vchodových dverí', { vzory: ['montaz'] })).toBe(false)
    expect(zodpoveda('Polsifón nábytkový', { vzory: ['sifon'] })).toBe(false)
    expect(zodpoveda('Polsifón nábytkový', { vzory: ['sifon', 'polsifon'] })).toBe(true)
    expect(zodpoveda('Závesné WC', { vzory: ['wc'], aj: ['zaves'] })).toBe(true)
    expect(zodpoveda('WC kombi', { vzory: ['wc'], aj: ['zaves'] })).toBe(false)
    expect(zodpoveda('Modul podom. pre umývadlo', { vzory: ['modul'], vylucit: ['umyvadl'] })).toBe(false)
    expect(zodpoveda('01_CHODBOVÁ SKRINKA', { vzory: ['skrin'] })).toBe(true)
    expect(zodpoveda('montáž a zapojenie Led pásu', { vzory: ['montaz'], aj: ['led pas'] })).toBe(true)
  })
})

describe('súvislosti v moduloch 2 – 18 (vzorová zákazka bez falošného poplachu)', () => {
  it('pravidlá podľa modulov; moduly bez vecne istej súvislosti nemajú žiadne', () => {
    const kody = (kod: string) => pravidlaModulu(kod).map((p) => p.kod)
    expect(kody('stavba-praca')).toEqual(['stierkovanie-penetracia', 'obklad-sparovanie', 'dlazba-nivelizacia', 'sprcha-hydroizolacia'])
    expect(kody(SANITA)).toEqual(['umyvadlo-bateria-sifon', 'sprchovy-kut-bateria-odtok', 'zavesne-wc-modul-tlacidlo', 'dlazba-pokladka', 'obklad-montaz'])
    // kolo k17: linka → drez (v 12), čalúnenie → doprava, klimatizácie: potrubie v drážke → drážkovanie (dátami)
    expect(kody('vstavany-nabytok')).toEqual(['drez-bateria', 'nabytok-montaz-doprava', 'linka-drez'])
    expect(kody('calunenie')).toEqual(['calunenie-doprava'])
    expect(kody('klimatizacie')).toEqual(['klimatizacia-drazka'])
    for (const kod of ['stavba-material', 'zdravotechnika', 'kamenarstvo', 'okna', 'kovovyroba', 'rezijne-naklady']) {
      expect(kody(kod)).toEqual([])
      expect(vyhodnotSuvislosti(vzorovaZakazka(), kod)).toEqual([])
    }
    expect(vyhodnotSuvislosti(vzorovaZakazka(), 'neexistuje')).toEqual([])
    // každé pravidlo má jedinečný kód (kľúč návrhu „Pridať položku“ na serveri)
    expect(new Set(PRAVIDLA.map((p) => p.kod)).size).toBe(PRAVIDLA.length)
  })

  it.each([
    ['elektroinstalacia', [['splnene', 'Zásuvky a vypínače majú rámčeky a montáž']]],
    ['podlaha', [['splnene', 'Laminátová podlaha má podložku, soklovú lištu a pokládku']]],
    [
      SANITA,
      [
        ['splnene', 'Umývadlo má batériu a sifón'],
        ['splnene', 'Sprchový kút má batériu a odtok'],
        ['splnene', 'Závesné WC má podomietkový modul a ovládacie tlačidlo'],
        ['splnene', 'Dlažba má pokládku'],
        ['splnene', 'Obklad má montáž'],
      ],
    ],
    ['svietidla', [['splnene', 'Svietidlá majú montáž a zapojenie']]],
    ['dvere', [['splnene', 'Dvere majú zárubňu, kovanie a osadenie']]],
    ['drez-bateria-a-vybavenie-kuchyne', [['splnene', 'Drez má batériu']]],
    [
      'vstavany-nabytok',
      [
        ['splnene', 'Drez má batériu'],
        ['splnene', 'Vstavaný nábytok má montáž a dopravu'],
        ['splnene', 'Kuchynská linka má drez'],
      ],
    ],
    ['elektrospotrebice', [['splnene', 'Spotrebiče majú dopravu']]],
    ['mobiliar', [['splnene', 'Mobiliár má dopravu']]],
    ['calunenie', [['splnene', 'Čalúnenie má dopravu']]],
    // kolo k19 C9: vzor má 36 položiek klimatizácií bez množstva – spúšťač bez množstva súvislosť nespustí (nižšie
    // s množstvom „má drážkovanie“ aj „nemá drážkovanie“)
    ['klimatizacie', []],
  ])('vzor: %s', (kod, ocakavane) => {
    expect(texty(vzorovaZakazka(), kod)).toEqual(ocakavane)
  })

  it('kolo k17 dátami: linka bez drezu (tichý riadok – patrí do 12), čalúnenie bez dopravy (návrh), drážka bez drážkovania', () => {
    const r = vzorovaZakazka()
    const bezDrezu = upravModul(r, 'drez-bateria-a-vybavenie-kuchyne', () => ({ zapnuty: false }))
    expect(kontrola(bezDrezu, 'vstavany-nabytok', 'linka-drez')).toMatchObject({
      stav: 'chyba',
      text: 'Kuchynská linka nemá drez',
      poznamka: 'Drez je iba v konfigurátore „Drez, batéria a vybavenie kuchyne“, ktorý je vypnutý – v ponuke nebude.',
      novyNavrh: null,
    })
    expect(kontrola(bezDrezu, 'vstavany-nabytok', 'linka-drez').spustace.map((x) => x.predmet)).toEqual(['02_KUCHYNSKÁ LINKA', '11_KUCHYNSKÁ LINKA'])
    const doprava = r.moduly.find((m) => m.kod === 'calunenie')?.polozky.find((x) => x.predmet.startsWith('Doprava'))
    const a = aplikujDavku(r, [{ typ: 'polozka.odstran', modul: 'calunenie', id: doprava?.id ?? '' }])
    if (!a.ok) throw new Error(a.chyba.dovod)
    const cal = kontrola(a.rozpocet, 'calunenie', 'calunenie-doprava')
    expect([cal.stav, cal.text, cal.novyNavrh?.nazov]).toEqual(['chyba', 'Čalúnenie nemá dopravu', 'Pridať „Doprava“'])
    // klimatizácie s množstvom (vzor ho nemá – kolo k19 C9)
    const sMnozstvom = upravModul(r, 'klimatizacie', (m) => ({ polozky: m.polozky.map((p) => ({ ...p, mnozstvo: '1' })) }))
    expect(texty(sMnozstvom, 'klimatizacie')).toEqual([['splnene', 'Potrubie klimatizácie v drážke má drážkovanie']])
    const bezDrazky = upravModul(upravModul(sMnozstvom, 'elektroinstalacia', () => ({ zapnuty: false })), 'stavba-praca', () => ({ zapnuty: false }))
    expect(kontrola(bezDrazky, 'klimatizacie', 'klimatizacia-drazka')).toMatchObject({ stav: 'chyba', text: 'Potrubie klimatizácie v drážke nemá drážkovanie', novyNavrh: null })
  })

  it('kolo k19 C9: spúšťač bez množstva alebo s množstvom 0 súvislosť nespustí (aj naviazaný na výmeru s hodnotou 0)', () => {
    const r = vzorovaZakazka()
    const kody = (x: Rozpocet) => vyhodnotSuvislosti(x, 'stavba-praca', { noveId }).map((k) => k.pravidlo)
    expect(kody(r)).toContain('obklad-sparovanie')
    const obklady = modulPolozky(r, 'stavba-praca').filter((p) => /obklad/i.test(p.predmet) && !/sparov|silikon/i.test(p.predmet))
    expect(obklady.length).toBeGreaterThan(0)
    const nula = upravModul(r, 'stavba-praca', (m) => ({ polozky: m.polozky.map((p) => (obklady.some((o) => o.id === p.id) ? { ...p, mnozstvo: '0', vazba: null } : p)) }))
    expect(kody(nula)).not.toContain('obklad-sparovanie')
    const bezMnozstva = upravModul(r, 'stavba-praca', (m) => ({ polozky: m.polozky.map((p) => (obklady.some((o) => o.id === p.id) ? { ...p, mnozstvo: null, vazba: null } : p)) }))
    expect(kody(bezMnozstva)).not.toContain('obklad-sparovanie')
    // jeden obklad s množstvom stačí
    const jeden = upravModul(nula, 'stavba-praca', (m) => ({ polozky: m.polozky.map((p) => (p.id === obklady[0]?.id ? { ...p, mnozstvo: '2' } : p)) }))
    expect(kody(jeden)).toContain('obklad-sparovanie')
  })

  it('spúšťače a splnenie na vzore: správne položky (prístroje, nie kryty; dvere, nie zárubne; svietidlá bez doplnkov)', () => {
    const r = vzorovaZakazka()
    expect(kontrola(r, 'elektroinstalacia', 'zasuvky-vypinace-ramcek-montaz').spustace).toHaveLength(5)
    const dvere = kontrola(r, 'dvere', 'dvere-zarubna-kovanie-osadenie')
    expect(dvere.spustace.map((s) => s.predmet)).toEqual([
      'Vstupné dvere bezpečnostné – plné bezfalcové, DPB 2',
      'Aktive Standard s prípravou na DTDL dvere do SDK priečky',
      'Interiérové dvere',
      'Interiérové dvere',
    ])
    // osadenie hľadá v Stavbe – práca: osadenie dverí áno, osadenie lišty „do dverného prechodu“ nie
    expect(dvere.splnajuce.map((s) => s.predmet)).toContain('Osadenie interiérových dverí')
    expect(dvere.splnajuce.map((s) => s.predmet).some((p) => p.startsWith('Osadenie ukončovac'))).toBe(false)
    const svietidla = kontrola(r, 'svietidla', 'svietidla-montaz')
    expect(svietidla.spustace).toHaveLength(9)
    expect(svietidla.spustace.some((s) => s.predmet.startsWith('Doplnky'))).toBe(false)
  })

  it('Batérie a sanita: chýbajúci sifón → návrh do sekcie umývadiel; batéria sprchy iba mimo súčtu → chyba bez návrhu', () => {
    const r = vzorovaZakazka()
    const k = kontrola(bez(r, SANITA, [21]), SANITA, 'umyvadlo-bateria-sifon')
    expect([k.stav, k.text]).toEqual(['chyba', 'Umývadlo nemá sifón'])
    expect(k.novyNavrh?.operacie).toEqual([
      { typ: 'polozka.pridaj', modul: SANITA, sekciaId: polozka(r, SANITA, 19).sekciaId, polozka: expect.objectContaining({ predmet: 'Sifón umývadlový', mnozstvo: null, nakupMj: null }) },
    ])
    expect(k.novyNavrh?.vysvetlenie).toBe(
      'Umývadlo vyžaduje aj sifón. Položka sa pridá na koniec sekcie „Umývadlá / Batérie“ bez množstva, MJ a ceny – doplňte ich. Zdroj: pravidlo kontroly súvislostí.',
    )

    const sprcha = kontrola(upravPolozku(r, SANITA, 34, { zapocitana: false }), SANITA, 'sprchovy-kut-bateria-odtok')
    expect(sprcha).toMatchObject({ stav: 'chyba', text: 'Sprchový kút nemá batériu', poznamka: 'Batéria je iba v položke mimo súčtu – v ponuke nebude.', novyNavrh: null })

    const wc = kontrola(bez(r, SANITA, [54]), SANITA, 'zavesne-wc-modul-tlacidlo')
    expect([wc.stav, wc.text, wc.novyNavrh?.nazov]).toEqual(['chyba', 'Závesné WC nemá ovládacie tlačidlo', 'Pridať „Ovládacie tlačidlo WC“'])
  })

  it('súvislosť cez dva konfigurátory: pokládka dlažby v Stavbe – práca (chýba, vypnutý modul, bez množstva)', () => {
    const r = vzorovaZakazka()
    const chyba = kontrola(bez(r, 'stavba-praca', [50]), SANITA, 'dlazba-pokladka')
    expect(chyba).toMatchObject({
      stav: 'chyba',
      text: 'Dlažba nemá pokládku',
      poznamka: 'Pokládka patrí do konfigurátora „Stavba – práca“ – doplňte položku tam.',
      // položka by pribudla mimo otvoreného modulu – návrh nie je
      novyNavrh: null,
    })

    const vypnuta = upravModul(r, 'stavba-praca', () => ({ zapnuty: false }))
    expect(kontrola(vypnuta, SANITA, 'obklad-montaz')).toMatchObject({
      stav: 'chyba',
      text: 'Obklad nemá montáž',
      poznamka: 'Montáž je iba v konfigurátore „Stavba – práca“, ktorý je vypnutý – v ponuke nebude.',
      novyNavrh: null,
    })

    // bez množstva v inom module: rovnaké volanie ako v UI (výsledok enginu iba otvoreného modulu)
    const bezQ = upravPolozku(r, 'stavba-praca', 50, { mnozstvo: null, vazba: null })
    const vysledok = vypocitajZakazku(bezQ).moduly[SANITA]
    const k = vyhodnotSuvislosti(bezQ, SANITA, { noveId, vysledok }).find((x) => x.pravidlo === 'dlazba-pokladka')!
    // poznámka menuje konfigurátor – v otvorenom module (Batérie a sanita) rozpočtár pokládku nenájde
    expect(k).toMatchObject({ stav: 'upozornenie', text: 'Dlažba má pokládku', poznamka: 'Pokládka v konfigurátore „Stavba – práca“ nemá zadané množstvo.' })
    // ten istý výsledok s výsledkom celej zákazky (ako server aj panel)
    expect(vyhodnotSuvislosti(bezQ, SANITA, { noveId, vysledok, vysledokZakazky: vypocitajZakazku(bezQ) }).find((x) => x.pravidlo === 'dlazba-pokladka')).toEqual(k)

    // iba mimo súčtu v inom module: chyba, poznámka s konfigurátorom, bez návrhu
    const mimo = upravPolozku(r, 'stavba-praca', 50, { zapocitana: false })
    expect(kontrola(mimo, SANITA, 'dlazba-pokladka')).toMatchObject({
      stav: 'chyba',
      text: 'Dlažba nemá pokládku',
      poznamka: 'Pokládka je iba v položke mimo súčtu v konfigurátore „Stavba – práca“ – v ponuke nebude.',
      novyNavrh: null,
    })
  })

  it('Podlaha: chýba podložka (návrh v Podlahe) aj pokládka (poznámka o Stavbe – práca) naraz', () => {
    const r = bez(bez(vzorovaZakazka(), 'podlaha', [8]), 'stavba-praca', [49])
    const k = kontrola(r, 'podlaha', 'laminat-podlozka-lista-pokladka')
    expect(k).toMatchObject({
      stav: 'chyba',
      text: 'Laminátová podlaha nemá podložku a pokládku',
      poznamka: 'Pokládka patrí do konfigurátora „Stavba – práca“ – doplňte položku tam.',
    })
    expect(k.novyNavrh?.operacie.map((o) => (o.typ === 'polozka.pridaj' ? [o.modul, o.polozka.predmet] : null))).toEqual([['podlaha', 'Podložka pod laminátovú podlahu']])
  })

  it('Elektroinštalácia, Dvere, Svietidlá, kuchyňa, nábytok a doprava: chýbajúca požiadavka sa nájde', () => {
    const r = vzorovaZakazka()
    const el = kontrola(bez(r, 'elektroinstalacia', [45, 46, 47, 48]), 'elektroinstalacia', 'zasuvky-vypinace-ramcek-montaz')
    expect([el.text, el.novyNavrh?.nazov]).toEqual(['Zásuvky a vypínače nemajú rámček', 'Pridať „Rámček“'])

    const dvere = kontrola(bez(r, 'dvere', [7, 27]), 'dvere', 'dvere-zarubna-kovanie-osadenie')
    expect([dvere.text, dvere.novyNavrh?.vysvetlenie.split('.')[0]]).toEqual(['Dvere nemajú kovanie', 'Dvere vyžadujú aj kovanie'])

    const bezElektro = upravModul(r, 'elektroinstalacia', () => ({ zapnuty: false }))
    expect(kontrola(bezElektro, 'svietidla', 'svietidla-montaz')).toMatchObject({
      text: 'Svietidlá nemajú montáž a zapojenie',
      poznamka: 'Montáž a zapojenie je iba v konfigurátore „Elektroinštalácia“, ktorý je vypnutý – v ponuke nebude.',
    })

    expect(kontrola(bez(r, 'vstavany-nabytok', [12, 35]), 'vstavany-nabytok', 'drez-bateria').text).toBe('Drez nemá batériu')
    let n = 0
    const nabytok = vyhodnotSuvislosti(bez(r, 'vstavany-nabytok', [55]), 'vstavany-nabytok', { noveId: () => `nova-${++n}` }).find((x) => x.pravidlo === 'nabytok-montaz-doprava')!
    expect([nabytok.text, nabytok.novyNavrh?.nazov]).toEqual(['Vstavaný nábytok nemá montáž a dopravu', 'Pridať „Montáž nábytku“ a „Doprava a vynáška nábytku“'])
    expect(kontrola(bez(r, 'elektrospotrebice', [23]), 'elektrospotrebice', 'spotrebice-doprava').text).toBe('Spotrebiče nemajú dopravu')
    expect(kontrola(bez(r, 'mobiliar', [27, 28]), 'mobiliar', 'mobiliar-doprava').text).toBe('Mobiliár nemá dopravu')
  })
})

describe('súvislosti v dynamickom konfigurátore (§5.4)', () => {
  const z = zakazkaSVolbami()

  it('generované riadky sú existujúca práca: Kompletná rekonštrukcia spustí aj splní pravidlá Stavby, nič nenavrhne', () => {
    const k = vyhodnotSuvislosti(z.rozpocet, 'stavba-praca', { noveId })
    expect(k.map((x) => [x.pravidlo, x.stav, x.novyNavrh])).toEqual([
      ['stierkovanie-penetracia', 'splnene', null],
      ['obklad-sparovanie', 'splnene', null],
      ['dlazba-nivelizacia', 'splnene', null],
    ])
    const dlazba = k.find((x) => x.pravidlo === 'dlazba-nivelizacia')!
    expect(dlazba.spustace.map((s) => s.id)).toContain(z.riadok('dlazba').id)
    expect(dlazba.splnajuce.map((s) => s.id)).toEqual([z.riadok('nivelizacia').id])
  })

  it('bez dlaždice Nivelizácia: návrh „Pridať položku“ pridá iba ručnú položku (bez konfigKluc) a generované riadky nemení', () => {
    const konfig = z.rozpocet.moduly[0]!.konfig!
    const bezNivelizacie = { ...konfig, dlazdice: { ...konfig.dlazdice, nivelizacia: { ...konfig.dlazdice.nivelizacia!, zapnuta: false } } }
    const a = aplikujDavku(z.rozpocet, operacieKonfiguratora(z.rozpocet, z.konfiguratory.definicie, { modul: 'stavba-praca', konfig: bezNivelizacie }, () => 'x'))
    if (!a.ok) throw new Error(a.chyba.dovod)
    const k = kontrola(a.rozpocet, 'stavba-praca', 'dlazba-nivelizacia')
    expect(k.stav).toBe('chyba')
    expect(k.novyNavrh?.operacie).toEqual([
      expect.objectContaining({ typ: 'polozka.pridaj', modul: 'stavba-praca', polozka: expect.objectContaining({ predmet: 'Nivelizácia podlahy pod dlažbu', konfigKluc: null }) }),
    ])
    expect(k.novyNavrh?.operacie.every((o) => o.typ === 'polozka.pridaj')).toBe(true)
  })
})
