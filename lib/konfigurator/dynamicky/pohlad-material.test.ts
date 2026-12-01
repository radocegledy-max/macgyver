/**
 * Pohľad konfigurátora 02 Stavba – materiál (docs/KONFIGURATOR-MATERIAL.md §6): viditeľné kroky, ponuka skupiny, pás
 * prác, hlavička skupiny, riadky skupiny („Ešte sa hodí“, rezerva, varianty, „Ako sa to ráta“), výpočet slovami,
 * rýchle štarty so zdrojmi a texty prázdneho stavu.
 */
import { describe, expect, it } from 'vitest'
import { NB } from '@/lib/kalkulacia/format'
import { generujModul } from '@/lib/kalkulacia/konfigurator'
import { VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { Dlazdica, KonfigModulu, VypocetSpotreby } from '@/lib/kalkulacia/konfigurator/typy'
import { definicia01, miestnostiVzoru } from '@/lib/testy/konfigurator'
import { definicia02, konfig01, konfig02, PRIRAZKA_02, snimka02, vstup02, vyskyt, zdroj01 } from '@/lib/testy/material'
import {
  adresaPrace,
  cenyVariantov,
  hlavickaSkupiny,
  jednotkaPoctu,
  padyZdroja,
  pasPrac,
  ponukaDlazdicu,
  praceZakladu,
  prazdnyKrokMaterialu,
  rychleStarty,
  skupinaPohladu,
  suhrny,
  textMnozstvaRiadku,
  textPrace,
  textVypoctu,
  vetaStisenejSkupiny,
  viditelneKroky,
  type CastTextu,
  type ZakladPohladu,
} from './pohlad'

const D2 = definicia02()
const D1 = definicia01()
const s = (x: string) => x.replaceAll(NB, ' ')
const text = (casti: readonly CastTextu[]) => s(casti.map((c) => (c.tucne ? `**${c.text}**` : c.text)).join(''))
const dl = (id: string): Dlazdica => {
  const x = D2.kroky.flatMap((k) => k.dlazdice).find((d) => d.id === id)
  if (!x) throw new Error(id)
  return x
}
const zaklad = (k02: KonfigModulu, k01: KonfigModulu | null, zapnuty01 = true): ZakladPohladu => ({
  definicia: D2,
  konfig: k02,
  miestnosti: miestnostiVzoru(),
  vypocet: { ...VYCHODZI_VYPOCET_MIESTNOSTI },
  prirazka: PRIRAZKA_02,
  cenyDefinicie: snimka02(),
  zdroje: zdroj01(k01, zapnuty01),
})
/** 01: obklad 120 × 60 v kúpeľni, biela maľba v obývačke a farebná stena v obývačke */
const K01 = konfig01({
  obklad: [vyskyt('o1', { miestnosti: ['m5'], parametre: { format: 'f120x60' } })],
  malba: [vyskyt('mb', { miestnosti: ['m1'] }), vyskyt('mf', { miestnosti: ['m1'], parametre: { farba: 'far', rozsah: 'stena', stena: '4' } })],
})
const krokObkladov01 = D1.kroky.findIndex((k) => k.dlazdice.some((d) => d.id === 'obklad'))

describe('viditeľné kroky a ponuka skupiny', () => {
  it('kroky iba s prácami + Ostatný materiál + otvorený krok; bez prác (01) všetky', () => {
    const z = zaklad(konfig02({}), K01)
    const prace = praceZakladu(z)
    expect(D2.kroky.map((k) => k.id)).toEqual(['buranie', 'murovanie', 'podlahy', 'obklady', 'malovanie', 'ostatne'])
    expect(viditelneKroky(D2, z.konfig, true, 0, prace)).toEqual([0, 3, 4, 5])
    expect(viditelneKroky(D2, z.konfig, true, 3, prace)).toEqual([3, 4, 5])
    // Čitateľ: iba kroky so zapnutou skupinou (a ostatný materiál)
    expect(viditelneKroky(D2, z.konfig, false, 5, prace)).toEqual([5])
    expect(viditelneKroky(D2, konfig02({ matObklad: [vyskyt('g')] }), false, 5, prace)).toEqual([3, 5])
    expect(viditelneKroky(D2, z.konfig, true, 0, null)).toEqual([0, 1, 2, 3, 4, 5])
    expect(praceZakladu({ ...z, zdroje: undefined })).toBeNull()
    expect(praceZakladu({ ...z, definicia: D1 })).toBeNull()
  })

  it('skupina sa ponúkne iba s prácou; zapnutá vždy (aj stíšená); dlaždica bez väzby vždy; bez prác (01) ako doteraz', () => {
    const z = zaklad(konfig02({ matNivelizacia: [vyskyt('g')] }), K01)
    const prace = praceZakladu(z)
    expect(ponukaDlazdicu(z.konfig, dl('matObklad'), true, prace)).toBe(true)
    expect(ponukaDlazdicu(z.konfig, dl('matDlazba'), true, prace)).toBe(false)
    expect(ponukaDlazdicu(z.konfig, dl('matNivelizacia'), true, prace)).toBe(true)
    expect(ponukaDlazdicu(z.konfig, dl('vodoinst'), true, prace)).toBe(true)
    expect(ponukaDlazdicu(z.konfig, dl('matDlazba'), true)).toBe(true)
    expect(ponukaDlazdicu(z.konfig, dl('matObklad'), false, prace)).toBe(false)
  })
})

describe('pás prác', () => {
  it('čip za zdrojovú dlaždicu (maľba biela + farebná = jeden čip so súčtom), súhrn a „Upraviť práce“ na krok prvej práce', () => {
    const [pas] = pasPrac(zaklad(konfig02({}), K01), praceZakladu(zaklad(konfig02({}), K01)))
    expect(pas?.nadpis).toBe('Práce zo Stavby – práca')
    expect(pas?.cipy.map((c) => [c.kluc, c.nazov, s(c.mnozstvo), c.material])).toEqual([
      ['obklad', 'Obklad stien', '20,24 m²', false],
      ['malba', 'Maľba', '65,72 m²', false],
    ])
    expect(text(pas?.suhrn ?? [])).toBe('2 práce · materiál zatiaľ nepridaný')
    expect(pas?.upravit).toBe(`/modul/stavba-praca?krok=${krokObkladov01 + 1}`)
    expect(pas?.prazdne).toBeNull()
    const jedna = zaklad(konfig02({ matObklad: [vyskyt('g')] }), K01)
    expect(text(pasPrac(jedna, praceZakladu(jedna))[0]?.suhrn ?? [])).toBe('2 práce · materiál pri **1** z 2')
    const vsetky = zaklad(konfig02({ matObklad: [vyskyt('g')], matMalbaFarebna: [vyskyt('f')] }), K01)
    expect(text(pasPrac(vsetky, praceZakladu(vsetky))[0]?.suhrn ?? [])).toBe('2 práce · materiál pri všetkých')
  })

  it('bez prác veta; vypnutý 01 iná veta; definícia bez zdrojov nemá pás', () => {
    const bez = zaklad(konfig02({}), konfig01({}))
    expect(pasPrac(bez, praceZakladu(bez))[0]).toMatchObject({ cipy: [], suhrn: null, prazdne: 'V Stavbe – práca zatiaľ nie je zvolená práca, ku ktorej sa ráta materiál (napríklad Stará omietka, Nové priečky alebo Sadrokartónový strop). Materiál sa poskladá z prác, ktoré tam zvolíte – pôvodné ani ručne pridané položky sa nerátajú.', upravit: '/modul/stavba-praca' })
    const vyp = zaklad(konfig02({}), K01, false)
    expect(pasPrac(vyp, praceZakladu(vyp))[0]?.prazdne).toBe('Konfigurátor Stavba – práca je v tejto zákazke vypnutý – materiál z prác sa neráta.')
    expect(pasPrac(bez, null)).toEqual([])
    expect(padyZdroja('podlaha')).toEqual({ nazov: 'Podlaha', genitiv: 'z konfigurátora Podlaha', lokal: 'v konfigurátore Podlaha' })
    expect(padyZdroja('neznamy').nazov).toBe('neznamy')
    expect(prazdnyKrokMaterialu(D2)).toEqual({ text: 'V Stavbe – práca nie sú práce, ku ktorým by sem patril materiál.', upravit: '/modul/stavba-praca' })
    expect(prazdnyKrokMaterialu(D1)).toBeNull()
    expect(adresaPrace(bez, dl('matObklad'))).toBe(`/modul/stavba-praca?krok=${krokObkladov01 + 1}`)
    expect(adresaPrace({ zdroje: {} }, dl('matObklad'))).toBe('/modul/stavba-praca')
    expect(adresaPrace(bez, dl('vodoinst'))).toBeNull()
    // stíšená skupina: práca zmizla vs. zdrojový konfigurátor vypnutý (práca v ňom ostala)
    expect(vetaStisenejSkupiny(bez, dl('matObklad'))).toBe('Táto práca už v zákazke nie je – materiál sa neráta.')
    expect(vetaStisenejSkupiny(vyp, dl('matObklad'))).toBe('Konfigurátor Stavba – práca je v tejto zákazke vypnutý – materiál sa neráta.')
    expect(vetaStisenejSkupiny(vyp, dl('vodoinst'))).toBe('Táto práca už v zákazke nie je – materiál sa neráta.')
  })
})

describe('hlavička a riadky skupiny', () => {
  it('vypnutá „asi …“ s krátkym popisom práce, zapnutá „spolu …“, stíšená „neráta sa“', () => {
    const z = zaklad(konfig02({}), K01)
    const prace = praceZakladu(z)!
    const h = hlavickaSkupiny(z, dl('matObklad'), prace, null)
    expect(h.stisena).toBe(false)
    expect(s(h.text)).toBe('20,24 m² · 120 × 60 · Po strop · Kúpeľňa · asi 130 €')
    expect(s(hlavickaSkupiny(z, dl('matObklad'), prace, { presne: '144.2', zaokruhlene: '144.2' }).text)).toMatch(/· spolu 144,20 €$/)
    expect(hlavickaSkupiny(z, dl('matDlazba'), prace, null)).toEqual({ text: 'neráta sa', stisena: true })
    // dva výskyty práce: počet namiesto popisu
    const dva = zaklad(konfig02({}), konfig01({ obklad: [vyskyt('a', { miestnosti: ['m5'] }), vyskyt('b', { miestnosti: ['m6'], parametre: { format: 'f30x60' } })] }))
    expect(s(hlavickaSkupiny(dva, dl('matObklad'), praceZakladu(dva)!, null).text)).toMatch(/ m² · 2× · asi /)
  })

  it('obklad 120 × 60: riadky s položkou, variant s cenami a odporúčaním, výpočet slovami, „Ako sa to ráta“; bez Ešte sa hodí', () => {
    const k02 = konfig02({ matObklad: [vyskyt('g', { parametre: { lepidlo: 'flex' } })] })
    const z = zaklad(k02, K01)
    const g = generujModul(vstup02(k02, K01))
    const sk = skupinaPohladu(z, dl('matObklad'), k02.dlazdice.matObklad!.vyskyty[0]!, g.vyskyty.g!)
    expect(sk.riadky.map((r) => [r.id, r.nazov, r.polozka, r.zapnuta, r.navyse])).toEqual([
      ['lepidlo', 'Lepidlo na obklad', 'Lepidlo S-line LFLEX20 flex', true, false],
      ['pen', 'Penetrácia', 'Penetrácia hĺbková', true, false],
      ['hydro', 'Hydroizolácia', 'Stierka hydroizolačná', true, false],
      ['paska', 'Tesniaca páska', 'Hydroizolačná páska 12cm', true, false],
    ])
    expect(sk.esteSaHodi).toEqual([])
    expect(sk.rezerva?.id).toBe('rezerva')
    const lep = sk.riadky[0]!
    expect(lep.variant?.parameter.id).toBe('lepidlo')
    expect(Object.fromEntries(Object.entries(lep.variant?.ceny ?? {}).map(([k, v]) => [k, s(v)]))).toEqual({ stan: '6,93 €', flex: '13,86 €' })
    expect(lep.variant?.odporucane).toEqual([{ volba: 'flex', text: 'odporúčané pre veľký formát' }])
    expect(lep.ako).toMatchObject({ kluc: 'flex', variant: 'flex', spotreba: '5.5', predvolene: { spotreba: '5.5', balenie: '25' }, jednotka: 'kg', jednotkaSpotreby: 'kg na m²', jednotkaBalenia: 'kg vo vreci', upravene: false })
    // kolo k25: „vychádza X € na m²“ = suma riadku ÷ základ (5 vriec × predaj ÷ 20,24 m²)
    expect(text(lep.vypocet ?? [])).toBe('20,24 m² × 5,5 kg = 111,32 kg + 10 % rezerva → **5 vriec** po 25 kg · vychádza 3,42 € na m²')
    expect(lep.cena).toMatchObject({ kluc: 'matObklad.lepidlo.flex', zdroj: 'priklad' })
    expect(s(lep.mnozstvoText)).toBe('5 vriec')
    // penetrácia bez variantu, balenie v kanistri
    expect(sk.riadky[1]?.ako).toMatchObject({ kluc: '-', variant: null, jednotkaSpotreby: 'l na m²', jednotkaBalenia: 'l v kanistri' })
    // ďalší riadok s tým istým variantom by čipy nemal; vypnutý riadok má „+ …“
    const vyp = konfig02({ matObklad: [vyskyt('g', { parametre: { lepidlo: 'flex' }, sucasti: { paska: { zapnuta: false } } })] })
    const g2 = generujModul(vstup02(vyp, K01))
    const paska = skupinaPohladu(zaklad(vyp, K01), dl('matObklad'), vyp.dlazdice.matObklad!.vyskyty[0]!, g2.vyskyty.g!).riadky[3]!
    expect([paska.zapnuta, s(paska.suma)]).toEqual([false, expect.stringMatching(/^\+ \d+,\d\d €$/)])
  })

  it('priečka: Ešte sa hodí (vypnuté súčasti) ako čipy s cenou, zapnutá „navyše“ je riadok; ceny variantov s prepisom a bez ceny', () => {
    const k01 = konfig01({ novePriecky: [vyskyt('n', { parametre: { mat: 'mur', hr: 'h10' }, rozmer: { dlzka: '3.5', vyska: '2.6' } })] })
    const k02 = konfig02({ matPriecky: [vyskyt('g', { sucasti: { pur: { zapnuta: true } } })] })
    const g = generujModul(vstup02(k02, k01))
    const sk = skupinaPohladu(zaklad(k02, k01), dl('matPriecky'), k02.dlazdice.matPriecky!.vyskyty[0]!, g.vyskyty.g!)
    expect(sk.riadky.map((r) => [r.id, r.navyse, r.upravitelna])).toEqual([
      ['ytong100', false, false],
      ['lepidlo', false, false],
      ['pur', true, true],
    ])
    expect(sk.esteSaHodi.map((e) => [e.id, e.nazov, e.cena === null ? null : s(e.cena)])).toEqual([['rohovnik', 'Rohovník', '1,21 €']])
    // tvárnice: balenie 1 ks – pole balenia sa neukáže
    expect(sk.riadky[0]?.ako).toMatchObject({ jednotkaBalenia: null, jednotkaSpotreby: 'ks na m²' })
    expect(sk.riadky[1]?.ako?.jednotkaSpotreby).toBe('kg na m² a cm')
    // cena variantu: prepis vlastného variantu, položka bez ceny sa neukáže
    const obklad = dl('matObklad')
    const lepidlo = obklad.sucasti.find((x) => x.id === 'lepidlo')!
    const variant = obklad.parametre.find((p) => p.id === 'lepidlo') as Parameters<typeof cenyVariantov>[3]
    const sVlastnym = zaklad(
      konfig02({}, { vlastneVolby: { 'matObklad.lepidlo': [{ id: 'x-m', nazov: 'Mapei', kratko: null, nazovVRiadku: null, neutralna: false, znacky: [], katalog: null, rozmer: null }] }, prepisyCien: { 'matObklad.lepidlo.x-m': { predajMj: '11', nakupMj: '10' } } }),
      K01,
    )
    expect(Object.values(cenyVariantov({ ...sVlastnym, cenyDefinicie: {} , konfig: { ...sVlastnym.konfig, ceny: {} } }, obklad, lepidlo, variant)).map(s)).toEqual(['11,00 €'])
  })

  it('stojky: výpočet s delením a navyše, bez rezervy v skupine s rezervou; zakrývanie: rovnaký výsledok bez šípky', () => {
    const k01 = konfig01({ novePriecky: [vyskyt('n', { parametre: { mat: 'sdk' }, rozmer: { dlzka: '3.5', vyska: '2.6' } })], zakryvanie: [vyskyt('z', { kusy: '1' })] })
    const k02 = konfig02({ matPriecky: [vyskyt('g')], matZakryvanie: [vyskyt('zk')] })
    const g = generujModul(vstup02(k02, k01))
    const sk = skupinaPohladu(zaklad(k02, k01), dl('matPriecky'), k02.dlazdice.matPriecky!.vyskyty[0]!, g.vyskyty.g!)
    expect(text(sk.riadky.find((r) => r.id === 'cd')?.vypocet ?? [])).toBe('3,5 m ÷ 0,6 m + 1 = 6,83 ks → **7 ks** · bez rezervy')
    expect(text(sk.riadky.find((r) => r.id === 'platne')?.vypocet ?? [])).toBe('9,1 m² × 1 m² × 2 strany = 18,2 m² + 10 % rezerva → **9 platní** po 2,4 m² · vychádza 7,07 € na m²')
    const zk = skupinaPohladu(zaklad(k02, k01), dl('matZakryvanie'), k02.dlazdice.matZakryvanie!.vyskyty[0]!, g.vyskyty.zk!)
    expect(zk.rezerva).toBeNull()
    expect(text(zk.riadky[0]?.vypocet ?? [])).toBe('1 ks × 6 ks = **6 ks**')
    // ručne upravený počet
    const rucne = konfig02({ matZakryvanie: [vyskyt('zk', { sucasti: { folia: { mnozstvo: '8' } } })] })
    const g2 = generujModul(vstup02(rucne, k01))
    const r = skupinaPohladu(zaklad(rucne, k01), dl('matZakryvanie'), rucne.dlazdice.matZakryvanie!.vyskyty[0]!, g2.vyskyty.zk!).riadky[0]!
    expect([r.rucne, text(r.vypocet ?? [])]).toEqual([true, 'Upravené ručne na **8 ks** · podľa práce 1 ks × 6 ks = 6 ks'])
  })
})

describe('výpočet slovami', () => {
  const v = (x: Partial<VypocetSpotreby>): VypocetSpotreby => ({
    prispevky: [],
    spotreba: '1.6',
    delit: false,
    jednotka: 'kg',
    potreba: '0',
    rezerva: null,
    sRezervou: '0',
    balenie: '25',
    mnozstvo: '0',
    mj: 'vrece',
    rucne: false,
    upravene: false,
    ...x,
  })
  const p = (kde: string, zaklad: string, nasobky: { hodnota: string; popis: string }[] = [], poznamka: 'bezMiestnosti' | 'bezRozmeru' | 'bezHodnoty' | null = null) => ({
    vyskyt: kde,
    kde,
    zaklad,
    jednotkaZakladu: 'm²',
    nasobky,
    navyse: null,
    potreba: '0',
    balenia: null,
    poznamka,
  })
  const o: Parameters<typeof textVypoctu>[1] = { bezRezervy: false, praca: 'Obklad stien', zaklad: { druh: 'miestnosti', velicina: 'podlaha', vyber: { druh: 'soZnackou', znacky: ['mokra'] } } }

  it('jeden výskyt so zlatým príkladom ukážky', () => {
    expect(text(textVypoctu(v({ prispevky: [p('Kúpeľňa', '38.2')], spotreba: '5.5', potreba: '210.1', rezerva: '10', mnozstvo: '10' }), o))).toBe(
      '38,2 m² × 5,5 kg = 210,1 kg + 10 % rezerva → **10 vriec** po 25 kg',
    )
  })

  it('dva výskyty s rôznou hrúbkou – popis výskytu pred každým', () => {
    const x = v({ prispevky: [p('Kúpeľňa, WC', '5.67', [{ hodnota: '3', popis: 'mm' }]), p('Obývačka', '21.84', [{ hodnota: '10', popis: 'mm' }])], potreba: '376.656', rezerva: '10', mnozstvo: '17' })
    expect(text(textVypoctu(x, o))).toBe('Kúpeľňa, WC 5,67 m² × 1,6 kg × 3 mm + Obývačka 21,84 m² × 1,6 kg × 10 mm = 376,66 kg + 10 % rezerva → **17 vriec** po 25 kg')
  })

  it('poznámky: vlastné množstvo práce, bez rozmeru, voľba bez spotreby', () => {
    expect(text(textVypoctu(v({ prispevky: [p('Kúpeľňa', '0', [], 'bezMiestnosti')], spotreba: '1.2', balenie: '7', mj: 'vedro' }), o))).toBe(
      '0 m² × 1,2 kg = 0 kg → **0 vedier** po 7 kg · Obklad stien má zadané vlastné množstvo – podlahu vybraných miestností nevieme zistiť.',
    )
    expect(text(textVypoctu(v({ prispevky: [p('A', '0', [], 'bezMiestnosti'), p('B', '0', [], 'bezRozmeru'), p('9 cm', '0', [], 'bezHodnoty')] }), { ...o, zaklad: null }))).toContain(
      ' · A: Obklad stien má zadané vlastné množstvo – plochu miestností nevieme zistiť. · B: Obklad stien nemá rozmer – dĺžku nevieme zistiť. · „9 cm“ nemá v Správe spotrebu – materiál sa zaň neráta.',
    )
    expect(text(textVypoctu(v({ prispevky: [p('Kúpeľňa', '0', [], 'bezMiestnosti')] }), { ...o, zaklad: { druh: 'miestnosti', velicina: 'obvod', vyber: null } }))).toContain('obvod miestností nevieme zistiť')
  })
})

describe('rýchle štarty, súhrny a texty množstva', () => {
  it('so zdrojmi: štart ku všetkým prácam s odhadom; zákazka bez prác štart neponúkne', () => {
    const z = zaklad(konfig02({}), K01)
    const st = rychleStarty(z)
    expect(st.map((x) => x.id)).toEqual(['vsetko', 'hmoty'])
    expect(st[0]?.pocet).toBeGreaterThan(st[1]?.pocet ?? 0)
    expect(rychleStarty(zaklad(konfig02({}), konfig01({})))).toEqual([])
  })

  it('súhrn kroku pri materiáli = počet riadkov kroku', () => {
    const k02 = konfig02({ matObklad: [vyskyt('g')] })
    const g = generujModul(vstup02(k02, K01))
    const ids = new Map(g.riadky.map((r, i) => [r.konfigKluc, `p${i}`]))
    const vm = { polozky: {}, poradiePoloziek: [] } as unknown as Parameters<typeof suhrny>[3]
    const vyskyty = suhrny(D2, g, ids, { ...vm, polozky: Object.fromEntries([...ids.values()].map((id) => [id, { predaj: '1', predajZaokruhleny: '1' }])) } as never)
    const riadky = suhrny(D2, g, ids, { ...vm, polozky: Object.fromEntries([...ids.values()].map((id) => [id, { predaj: '1', predajZaokruhleny: '1' }])) } as never, { riadky: true })
    expect(vyskyty.kroky.obklady?.pocet).toBe(1)
    expect(riadky.kroky.obklady?.pocet).toBe(g.vyskyty.g!.riadky.length)
  })

  it('množstvo riadku a jednotka počítadla skloňujú balenia; ostatné MJ ako doteraz', () => {
    expect(s(textMnozstvaRiadku('10', 'vrece'))).toBe('10 vriec')
    expect(s(textMnozstvaRiadku('2', 'kanister'))).toBe('2 kanistre')
    expect(s(textMnozstvaRiadku('5.6', 'm2'))).toBe('5,60 m²')
    expect(s(textMnozstvaRiadku('4', 'ks'))).toBe('4 ks')
    expect(jednotkaPoctu('2', 'vrece')).toBe('vrecia')
    expect(jednotkaPoctu('1', 'rol')).toBe('rolka')
    expect(jednotkaPoctu('2.5', 'vrece')).toBe('vrece')
    expect(jednotkaPoctu('3', 'm2')).toBe('m²')
    expect(s(textPrace('38.2', 'm2'))).toBe('38,2 m²')
    expect(s(textPrace('1', 'ks'))).toBe('1 ks')
  })
})
