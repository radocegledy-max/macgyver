import { describe, expect, it } from 'vitest'
import type { SablonaMiestnosti } from '@/lib/kalkulacia/konfigurator'
import type { PohladPorovnania } from '@/lib/pohlady/zakazky'
import { cielePrechodov } from '@/lib/agent/obrazovky'
import { rozpoznajPrikaz, type KontextPrikazu } from '@/lib/agent/prikaz'
import { dlazdicePrikazu } from '@/lib/konfigurator/dynamicky/prace'
import { miestnostiVzoru } from '@/lib/testy/konfigurator'
import { definicia03, konfig03, prazdnyKonfig03, vec } from '@/lib/testy/zdravotechnika'
import { pridanieMiestnosti, prikladPrace, rezimAgenta, rezimSkriptov, textZhrnutiaZmien, vetaBezPrava, vetaZakazane, vetaBezSkriptov, vetaMimoZakazky, vetaSkriptovMimoZakazky, vetyDlazdic, vetyMiestnosti, volbyPraceCiKonfiguratora, zmenaKonfiguratorov } from './pohlad'

const NB = ' '

describe('panel Agent – skripty podľa obrazovky a roly', () => {
  it('v zákazke spustiť, na Zákazkách Nová zákazka, v Správe odkaz pre Admina, Čitateľ nič', () => {
    expect(rezimSkriptov('skladanie', 'rozpoctar')).toBe('spustit')
    expect(rezimSkriptov('ponuka', 'admin')).toBe('spustit')
    expect(rezimSkriptov('zakazky', 'rozpoctar')).toBe('novaZakazka')
    expect(rezimSkriptov('sprava', 'admin')).toBe('odkaz')
    expect(rezimSkriptov('ucet', 'rozpoctar')).toBe('nic')
    expect(rezimSkriptov('vymery', 'citatel')).toBe('nic')
  })

  it('prázdna firma: krátka veta, čo s tým', () => {
    expect(vetaBezSkriptov('spustit', true)).toContain('Uložte túto zákazku ako skript')
    expect(vetaBezSkriptov('novaZakazka', false)).toContain('Uložte hotovú zákazku ako skript')
    expect(vetaSkriptovMimoZakazky(0)).toBe('Firma zatiaľ nemá skripty.')
    expect(vetaSkriptovMimoZakazky(3)).toBe(`Firma má 3${NB}skripty – spúšťajú sa v otvorenej zákazke alebo pri novej zákazke.`)
  })

  it('bez práva a mimo zákazky pokojnou vetou', () => {
    expect(vetaBezPrava('uprava', true)).toBeNull()
    expect(vetaBezPrava('zamknute', true)).toContain('odoslaná')
    expect(vetaBezPrava('stara', true)).toContain('staršia verzia')
    expect(vetaBezPrava('iba-citanie', false)).toContain('len na čítanie')
    expect(vetaBezPrava('uprava', false)).toContain('len na čítanie')
    expect(vetaZakazane('zamknute')).toMatch(/^Verzia je odoslaná/)
    expect(vetaZakazane('stara')).toMatch(/staršia verzia/)
    expect(vetaZakazane('iba-citanie')).toMatch(/len na čítanie/)
    for (const co of ['konfiguratory', 'miestnosti', 'ulozitSkript', 'skript'] as const) expect(vetaMimoZakazky(co)).toMatch(/zákazk/)
  })

  it('fáza C k22: odoslaná verzia s novšou neposiela vytvoriť ďalšiu (ako pás B3); Čitateľ ani v staršej verzii nedostane nemožný čin', () => {
    expect(vetaBezPrava('zamknute', true)).toBe('Verzia je odoslaná – agent ju nemení. Pre zmeny vytvorte novú verziu.')
    expect(vetaBezPrava('zamknute', true, true)).toBe('Verzia je odoslaná – agent ju nemení. Zmeny sa robia v najnovšej verzii.')
    expect(vetaZakazane('zamknute')).toBe('Verzia je odoslaná – túto zmenu nespravím. Vytvorte novú verziu.')
    expect(vetaZakazane('zamknute', true)).toBe('Verzia je odoslaná – túto zmenu nespravím. Zmeny sa robia v najnovšej verzii.')
    expect(vetaZakazane('stara', true)).toBe('Toto je staršia verzia – túto zmenu nespravím. Zmeny robte v poslednej verzii.')
    expect(rezimAgenta('zamknute', 'citatel')).toBe('iba-citanie')
    expect(rezimAgenta('stara', 'citatel')).toBe('iba-citanie')
    expect(rezimAgenta('stara', 'rozpoctar')).toBe('stara')
    expect(rezimAgenta('zamknute', 'admin')).toBe('zamknute')
  })
})

describe('zapnutie konfigurátorov z príkazu', () => {
  const moduly = [
    { kod: 'podlaha', nazov: 'Podlaha', zapnuty: false },
    { kod: 'elektro', nazov: 'Elektroinštalácia', zapnuty: false },
    { kod: 'dvere', nazov: 'Dvere', zapnuty: true },
  ]

  it('mení iba to, čo treba – jedna dávka a vety', () => {
    const z = zmenaKonfiguratorov({ zapnut: ['podlaha', 'elektro', 'dvere'], vypnut: [], nenajdene: ['xyz'] }, moduly)
    expect(z.operacie).toEqual([
      { typ: 'modul.uprav', modul: 'podlaha', zmeny: { zapnuty: true } },
      { typ: 'modul.uprav', modul: 'elektro', zmeny: { zapnuty: true } },
    ])
    expect(z.vety.hlavna).toBe('Zapnuté: Podlaha a Elektroinštalácia.')
    expect(z.vety.dalsie).toEqual(['Už zapnutý: Dvere.', 'Nenašiel som: „xyz“.'])
  })

  it('vypnutie a nič na zmenu', () => {
    const z = zmenaKonfiguratorov({ zapnut: [], vypnut: ['dvere', 'podlaha', 'elektro'], nenajdene: [] }, moduly)
    expect(z.operacie).toEqual([{ typ: 'modul.uprav', modul: 'dvere', zmeny: { zapnuty: false } }])
    expect(z.vety.hlavna).toBe('Vypnuté: Dvere.')
    expect(z.vety.dalsie).toEqual(['Už vypnuté: Podlaha a Elektroinštalácia.'])
    const nic = zmenaKonfiguratorov({ zapnut: ['dvere'], vypnut: [], nenajdene: [] }, moduly)
    expect(nic.operacie).toEqual([])
    expect(nic.vety.hlavna).toBe('Už zapnutý: Dvere.')
    expect(zmenaKonfiguratorov({ zapnut: [], vypnut: [], nenajdene: [] }, moduly).vety.hlavna).toBe('Nič sa nezmenilo.')
    expect(zmenaKonfiguratorov({ zapnut: ['neznamy'], vypnut: [], nenajdene: [] }, moduly).operacie).toEqual([])
  })

  it('fáza C k22: vypnutý konfigurátor s položkami povie, že ostávajú uložené (ako oznam kroku 1)', () => {
    const sPolozkami = (n: number) => [{ kod: 'kamenarstvo', nazov: 'Kamenárstvo', zapnuty: true, polozky: n }]
    const veta = (n: number) => zmenaKonfiguratorov({ zapnut: [], vypnut: ['kamenarstvo'], nenajdene: [] }, sPolozkami(n)).vety
    expect(veta(3).hlavna).toBe('Vypnuté: Kamenárstvo.')
    expect(veta(3).dalsie).toEqual([`V konfigurátore Kamenárstvo ostávajú uložené 3${NB}položky – do ponuky nepôjdu, kým ho nezapnete.`])
    expect(veta(1).dalsie).toEqual([`V konfigurátore Kamenárstvo ostáva uložená 1${NB}položka – do ponuky nepôjde, kým ho nezapnete.`])
    expect(veta(5).dalsie).toEqual([`V konfigurátore Kamenárstvo ostáva uložených 5${NB}položiek – do ponuky nepôjde, kým ho nezapnete.`])
    expect(veta(0).dalsie).toEqual([])
  })
})

describe('miestnosti z príkazu', () => {
  const sablony: SablonaMiestnosti[] = [{ id: 's1', kod: 'kupelna', nazov: 'Kúpeľňa', poradie: 1, dlzka: null, sirka: null, dvere: 1, okna: 0, znacky: ['mokra', 'kupelna'], vNovejZakazke: true }]

  it('kód a názov bez duplicity, dvere, okná a značky zo šablóny s rovnakým názvom, inak 1 dvere', () => {
    const ops = pridanieMiestnosti(
      [
        { nazov: 'Obývačka', dlzka: '4', sirka: '5', vyska: null },
        { nazov: 'kúpeľňa', dlzka: '2', sirka: '2.5', vyska: '2.6' },
        { nazov: 'Obývačka', dlzka: '3', sirka: '3', vyska: null },
      ],
      [{ kod: 'm1', nazov: 'Obývačka' }],
      sablony,
    )
    expect(ops.map((o) => (o.typ === 'miestnost.pridaj' ? [o.miestnost.kod, o.miestnost.nazov, o.miestnost.dvere, o.miestnost.okna, o.miestnost.znacky] : null))).toEqual([
      ['m2', 'Obývačka 2', 1, 0, []],
      ['m3', 'kúpeľňa', 1, 0, ['mokra', 'kupelna']],
      ['m4', 'Obývačka 3', 1, 0, []],
    ])
    // kód odobratej miestnosti, na ktorý odkazujú voľby konfigurátorov, sa neopakuje
    const sPouzitymi = pridanieMiestnosti([{ nazov: 'Komora', dlzka: '2', sirka: '1', vyska: null }], [{ kod: 'm1', nazov: 'Obývačka' }], sablony, new Set(['m2']))
    expect(sPouzitymi[0]?.typ === 'miestnost.pridaj' && sPouzitymi[0].miestnost.kod).toBe('m3')
    const v = vetyMiestnosti(ops)
    expect(v.hlavna).toBe(`Pridané miestnosti: Obývačka 2 (4${NB}×${NB}5${NB}m), kúpeľňa (2${NB}×${NB}2,5${NB}m, výška 2,6${NB}m) a Obývačka 3 (3${NB}×${NB}3${NB}m).`)
    expect(vetyMiestnosti(ops.slice(0, 1)).hlavna).toMatch(/^Pridaná miestnosť: /)
    expect(vetyMiestnosti([{ typ: 'miestnost.pridaj', miestnost: { kod: 'm9', nazov: 'X', dlzka: null, sirka: null, vyska: null, dvere: 1, okna: 0, znacky: [] } }, { typ: 'vymera.pridaj' } as never]).hlavna).toBe(
      `Pridaná miestnosť: X (0${NB}×${NB}0${NB}m).`,
    )
  })
})

describe('zhrnutie zmien bez AI', () => {
  const p: PohladPorovnania = {
    bezZmien: false,
    sucty: [
      { popis: 'Spolu bez DPH', stara: '100', nova: '150', rozdiel: '+50,00 €', zmenene: true },
      { popis: 'DPH', stara: '23', nova: '34.5', rozdiel: '+11,50 €', zmenene: true },
      { popis: 'Spolu s DPH', stara: '123', nova: '184.5', rozdiel: '+61,50 €', zmenene: true },
      { popis: 'Zisk', stara: '10', nova: '20', rozdiel: '+10,00 €', zmenene: true },
    ],
    moduly: [{ kod: 'dvere', cislo: 4, nazov: 'Dvere', stara: '0', nova: '50', rozdiel: '+50,00 €', polozky: '+1', zmeny: [] }],
    pridane: Array.from({ length: 9 }, (_, i) => ({ id: `p${i}`, predmet: `Položka ${i + 1}`, modul: 'Dvere', predaj: '1,00 €' })),
    odobrate: [{ id: 'o', predmet: 'Stará', modul: 'Dvere', predaj: '1,00 €' }],
    zmenene: [],
    prepocitane: 0,
    vymery: [{ nazov: 'Plocha podlahy', zmeny: [] }],
    sekcie: [],
    zakazka: [],
  }

  it('súčty bez zisku a DPH, konfigurátory, položky a výmery', () => {
    const t = textZhrnutiaZmien(p, { stara: 'verzia 1', nova: 'Verzia 2' })
    expect(t.split('\n')).toEqual([
      'Zmeny oproti verzii verzia 1:',
      '- Spolu bez DPH: +50,00 €',
      '- Spolu s DPH: +61,50 €',
      '- Dvere: +50,00 € (položky +1)',
      '- Pridané: Položka 1, Položka 2, Položka 3, Položka 4, Položka 5, Položka 6, Položka 7 a Položka 8 a ďalšie (1)',
      '- Odobraté: Stará',
      '- Zmenené výmery: Plocha podlahy',
    ])
    expect(textZhrnutiaZmien({ ...p, bezZmien: true }, { stara: 'verzia 1', nova: 'Verzia 2' })).toBe('Verzia 2 sa od verzie verzia 1 nelíši.')
    expect(textZhrnutiaZmien({ ...p, moduly: [{ ...p.moduly[0]!, polozky: '' }], pridane: [], odobrate: [], vymery: [], sucty: [] }, { stara: 'v1', nova: 'v2' })).toBe('Zmeny oproti verzii v1:\n- Dvere: +50,00 €')
  })
})

describe('panel Agent – práce dynamického konfigurátora (kolo k11)', () => {
  const D = [
    { id: 'malba', nazov: 'Maľba', krok: 'Maľovanie', zapnuta: true },
    { id: 'zarubne', nazov: 'Oceľové zárubne', krok: 'Búranie', zapnuta: false },
    { id: 'vchodDem', nazov: 'Vchodové dvere so zárubňou', krok: 'Búranie', zapnuta: false },
    { id: 'stierkovanie', nazov: 'Stierkovanie', krok: 'Murovanie a omietky', zapnuta: false },
    { id: 'plavajuca', nazov: 'Plávajúca podlaha', krok: 'Podlahy', zapnuta: false },
  ]
  const k: KontextPrikazu = { obrazovka: 'skladanie', vZakazke: true, skripty: [], konfiguratory: [{ kod: 'podlaha', nazov: 'Podlaha', zapnuty: true }], miestnosti: [], ciele: cielePrechodov('rozpoctar', { prvyKonfigurator: 'stavba-praca' }) }

  it('vety: pridané práce s krokom, predvolené voľby, už zapnuté, nenájdené a nejasné', () => {
    const r = { uzZapnute: ['malba'], nenajdene: ['xyz'], nejasne: [{ cast: 'zárubňu', ids: ['zarubne', 'vchodDem'] }] }
    expect(vetyDlazdic(r, D, [D[4]!], ['Typ – laminát'])).toEqual({
      hlavna: 'Pridaná práca: Plávajúca podlaha (Podlahy).',
      dalsie: [
        'Predvolené voľby ostali: Typ – laminát. Zmeníte ich pri práci v konfigurátore.',
        'Už je v zákazke: Maľba (Maľovanie).',
        'Nenašiel som: „xyz“.',
        'Pri „zárubňu“ neviem, ktorú prácu myslíte: Oceľové zárubne alebo Vchodové dvere so zárubňou – napíšte celý názov.',
      ],
      preskocene: [],
    })
    expect(vetyDlazdic({ uzZapnute: [], nenajdene: [], nejasne: [] }, D, [D[3]!, D[4]!], []).hlavna).toBe('Pridané práce: Stierkovanie (Murovanie a omietky) a Plávajúca podlaha (Podlahy).')
    expect(vetyDlazdic({ uzZapnute: ['malba', 'stierkovanie'], nenajdene: [], nejasne: [] }, D, [], []).hlavna).toBe('Už sú v zákazke: Maľba (Maľovanie) a Stierkovanie (Murovanie a omietky).')
    expect(vetyDlazdic({ uzZapnute: [], nenajdene: [], nejasne: [] }, D, [], []).hlavna).toBe('Nič sa nezmenilo.')
    // materiál z prác (02): „Pridaný materiál“, „ktorý materiál myslíte“
    const m = vetyDlazdic({ uzZapnute: [], nenajdene: [], nejasne: [{ cast: 'zárubňu', ids: ['zarubne', 'vchodDem'] }] }, D, [D[3]!, D[4]!], [], { material: true })
    expect(m.hlavna).toBe('Pridaný materiál: Stierkovanie (Murovanie a omietky) a Plávajúca podlaha (Podlahy).')
    expect(m.dalsie).toEqual(['Pri „zárubňu“ neviem, ktorý materiál myslíte: Oceľové zárubne alebo Vchodové dvere so zárubňou – napíšte celý názov.'])
  })

  it('príklad pod poľom: prvá nezapnutá dlaždica, ktorú pravidlo naozaj zapne (nie konfigurátor, nie nejasná)', () => {
    // Oceľové zárubne: „pridaj oceľové zárubne“ sedí iba na ňu → príklad
    expect(prikladPrace(D, k)).toBe('pridaj oceľové zárubne')
    // „Plávajúca podlaha“ nesedí celá na konfigurátor Podlaha → príklad (v úvodzovkách – koncovka by sa menila)
    expect(prikladPrace([D[0]!, D[4]!, D[3]!], k)).toBe('pridaj „Plávajúca podlaha“')
    // dlaždica s názvom konfigurátora – panel by sa musel spýtať (práca, alebo konfigurátor?) → vynechá sa; Stierkovanie áno
    expect(prikladPrace([D[0]!, { id: 'p', nazov: 'Podlaha', krok: 'Podlahy', zapnuta: false }, D[3]!], k)).toBe('pridaj stierkovanie')
    expect(prikladPrace([D[0]!], k)).toBeNull()
  })

  it('príklad pri veciach (03): vec s návrhom a počtom kusov návrhu v zákazke, bez miestností vec bez počtu; pravidlo ho naozaj spraví', () => {
    const M = miestnostiVzoru()
    const s03 = (miestnosti: typeof M, konfig = prazdnyKonfig03()) => {
      const dlazdice = dlazdicePrikazu(definicia03(), konfig, null, miestnosti)
      const kk: KontextPrikazu = { ...k, konfiguratory: [{ kod: 'zdravotechnika', nazov: 'Zdravotechnika', zapnuty: true }], miestnostiZakazky: miestnosti.map((m) => ({ kod: m.kod, nazov: m.nazov })) }
      return { dlazdice, kk }
    }
    // 7 miestností, 4 s oknom: „pridaj 4× radiátor“ = návrh (pravidlo: počet sedí na návrh → do miestností s oknom)
    const a = s03(M)
    expect(a.dlazdice.find((x) => x.id === 'radiator')?.vec).toEqual({ navrh: 'Do každej miestnosti s oknom', kusyNavrhu: 4 })
    expect(prikladPrace(a.dlazdice, a.kk)).toBe('pridaj 4× radiátor')
    expect(rozpoznajPrikaz('pridaj 4× radiátor', { ...a.kk, dlazdice: a.dlazdice })).toMatchObject({ druh: 'dlazdice', kusy: [{ id: 'radiator', pocet: 4, miestnosti: null }] })
    // zákazka bez miestností: návrh nemá kusy – prvá nezapnutá vec bez počtu (Rozvody nie sú vec)
    const b = s03([])
    expect(prikladPrace(b.dlazdice, b.kk)).toBe('pridaj wc závesné')
    // zapnutý radiátor sa neponúka; jediná miestnosť s oknom (1 kus návrhu) = bez počtu
    const c = s03(M, konfig03({ radiator: [vec('r1', { m1: 1 })] }))
    expect(prikladPrace(c.dlazdice, c.kk)).toBe('pridaj wc závesné')
    const d = s03(M.map((m, i) => ({ ...m, okna: i === 0 ? 1 : 0 })))
    expect(prikladPrace(d.dlazdice, d.kk)).toBe('pridaj wc závesné')
    // všetky veci zapnuté → práca ako doteraz (Rozvody)
    const vsetky = s03(M, konfig03(Object.fromEntries(a.dlazdice.filter((x) => x.vec).map((x) => [x.id, [vec(`${x.id}1`, { m1: 1 })]]))))
    expect(prikladPrace(vsetky.dlazdice, vsetky.kk)).toBe('pridaj „Nové rozvody vody a kanalizácie“')
  })

  it('práca, alebo konfigurátor? – dva čipy, každý príkaz zopakuje so slovom, ktoré to povie', () => {
    const moduly = [
      { kod: 'podlaha', nazov: 'Podlaha' },
      { kod: 'dvere', nazov: 'Dvere' },
    ]
    expect(volbyPraceCiKonfiguratora({ zvysok: 'podlahu', dlazdice: ['plavajuca'], konfiguratory: ['podlaha'] }, D, moduly)).toEqual({
      text: 'Myslíte pri „podlahu“ prácu v tomto konfigurátore, alebo konfigurátor?',
      volby: [
        { kluc: 'praca', nazov: 'Práca: Plávajúca podlaha', popis: 'Podlahy', prikaz: 'pridaj prácu podlahu' },
        { kluc: 'konfigurator', nazov: 'Konfigurátor: Podlaha', prikaz: 'zapni konfigurátor podlahu' },
      ],
    })
    // viac kandidátov → čip bez názvu (ďalší krok sa opýta, ktorú prácu / ktorý konfigurátor)
    expect(volbyPraceCiKonfiguratora({ zvysok: 'dvere', dlazdice: ['zarubne', 'vchodDem'], konfiguratory: ['dvere', 'podlaha'] }, D, moduly).volby.map((o) => o.nazov)).toEqual(['Práca v tomto konfigurátore', 'Konfigurátor'])
    // čipy vedú na jednoznačné príkazy
    const kk = { ...k, dlazdice: D }
    expect(rozpoznajPrikaz('pridaj podlahu', kk)).toMatchObject({ druh: 'pracaCiKonfigurator' })
    expect(rozpoznajPrikaz('pridaj prácu podlahu', kk)).toMatchObject({ druh: 'dlazdice', zapnut: ['plavajuca'] })
    expect(rozpoznajPrikaz('zapni konfigurátor podlahu', kk)).toMatchObject({ druh: 'konfiguratory', zapnut: ['podlaha'] })
  })
})
