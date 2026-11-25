import { describe, expect, it } from 'vitest'
import { NB } from '@/lib/kalkulacia/format'
import { VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { KonfigModulu } from '@/lib/kalkulacia/konfigurator/typy'
import { aplikujDavku } from '@/lib/operacie'
import { DEFINICIA_01_ID, definicia01, idVyskytov, miestnostiVzoru, prazdnyKonfig, rozpocet01, snimka01 } from '@/lib/testy/konfigurator'
import { definicia02, konfig01, prazdnyKonfig02, vyskyt, zdroj01 } from '@/lib/testy/material'
import { praceZdrojov } from '@/lib/kalkulacia/konfigurator/praca'
import { prepniDlazdicu, zapniDlazdicu, type KontextAkcie } from './akcie'
import { ChybaPrace, dlazdicePrikazu, najdiMiestnost, podmienkaSlovami, popisVyskytu, praceNavrhu, predvoleneVolbyVyskytu, pridajPrace, zapniDlazdice } from './prace'
import { operacieKonfiguratora } from './zosuladenie'

const DEF = definicia01()
const DEFINICIE = { [DEFINICIA_01_ID]: DEF }
const kontext = (miestnosti = miestnostiVzoru()): KontextAkcie => ({ definicia: DEF, miestnosti, vypocet: { ...VYCHODZI_VYPOCET_MIESTNOSTI }, noveId: idVyskytov('v') })
const t = (x: string) => x.replaceAll(NB, ' ')
const vyskyty = (k: KonfigModulu, dl: string) => k.dlazdice[dl]?.vyskyty ?? []
const chyba = (f: () => unknown) => {
  try {
    f()
  } catch (e) {
    if (e instanceof ChybaPrace) return e.message
    throw e
  }
  throw new Error('čakala sa ChybaPrace')
}

describe('práce z príkazu – skladanie volieb prechodmi z akcie.ts', () => {
  it('maľba v pomenovaných miestnostiach na bielo, obklad a dlažba v kúpeľni (predvolené voľby ostanú ako po kliku)', () => {
    const v = pridajPrace(kontext(), prazdnyKonfig(), [
      { dlazdica: 'malba', miestnosti: ['Obývačka', 'spalna'], volby: { farba: 'biela' } },
      { dlazdica: 'obklad', miestnosti: ['m5'] },
      { dlazdica: 'dlazba', miestnosti: ['Kúpeľňa'], volby: { format: '30 × 30' } },
    ])
    expect(v.pridane.map((p) => [p.dlazdica, p.krok])).toEqual([
      ['malba', 'Maľovanie'],
      ['obklad', 'Obklady'],
      ['dlazba', 'Podlahy'],
    ])
    expect(vyskyty(v.konfig, 'malba')).toMatchObject([{ miestnosti: ['m1', 'm3'], parametre: { farba: 'biela' } }])
    expect(vyskyty(v.konfig, 'obklad')).toMatchObject([{ miestnosti: ['m5'] }])
    expect(vyskyty(v.konfig, 'dlazba')).toMatchObject([{ miestnosti: ['m5'], parametre: { format: 'f30x30' } }])
    // nepovedané voľby: tak, ako ich nechal klik (predvolené), a veta ich povie
    expect(v.ponechane).toEqual(['Maľba: Čo – Steny aj stropy', 'Obklad stien: Formát – 120 × 60, Výška – Po strop', 'Dlažba: Kladenie – Rovno'])
    expect(v.vynechane).toEqual([])
    // slovami ako v konfigurátore
    const r = miestnostiVzoru()
    expect(t(popisVyskytu(DEF, v.konfig, 'malba', vyskyty(v.konfig, 'malba')[0]!, r))).toBe('Maľba – Obývačka, Spálňa · biela')
    expect(t(popisVyskytu(DEF, v.konfig, 'obklad', vyskyty(v.konfig, 'obklad')[0]!, r))).toBe('Obklad stien – Kúpeľňa · 120 × 60, po strop')
    expect(t(popisVyskytu(DEF, v.konfig, 'dlazba', vyskyty(v.konfig, 'dlazba')[0]!, r))).toBe('Dlažba – Kúpeľňa · 30 × 30')
  })

  it('ďalší výskyt zapnutej dlaždice (ako „+ Pridať ďalšiu“) – existujúci výskyt sa nemení', () => {
    const k = kontext()
    const pred = zapniDlazdicu(k, prazdnyKonfig(), 'malba').konfig
    const prvy = vyskyty(pred, 'malba')[0]!
    const v = pridajPrace(k, pred, [{ dlazdica: 'malba', miestnosti: ['Spálňa'], volby: { farba: 'far', odtien: 'modrá' } }])
    expect(vyskyty(v.konfig, 'malba')[0]).toEqual(prvy)
    expect(vyskyty(v.konfig, 'malba')[1]).toMatchObject({ miestnosti: ['m3'], parametre: { farba: 'far', rozsah: 'stena', odtien: 'modrá' } })
    expect(t(popisVyskytu(DEF, v.konfig, 'malba', vyskyty(v.konfig, 'malba')[1]!, miestnostiVzoru()))).toBe('Maľba – Spálňa · farebná, 1 stena, modrá, stena 4 m')
    // ďalší výskyt bez miestností nič nevyrobí → treba povedať, kde
    expect(chyba(() => pridajPrace(k, pred, [{ dlazdica: 'malba', volby: { farba: 'biela' } }]))).toMatch(/ďalší výskyt potrebuje miestnosti/)
    // dlaždica s jedným výskytom, ktorá už je – agent ju nemení
    const s = zapniDlazdicu(k, prazdnyKonfig(), 'stierkovanie').konfig
    expect(chyba(() => pridajPrace(k, s, [{ dlazdica: 'stierkovanie', miestnosti: 'vsetky' }]))).toMatch(/už v zákazke je/)
  })

  it('nič nehádať: neznáma dlaždica, voľba, parameter, miestnosť, súčasť – chyba s tým, čo je na výber', () => {
    const k = kontext()
    expect(chyba(() => pridajPrace(k, prazdnyKonfig(), [{ dlazdica: 'terasa' }]))).toMatch(/Dlaždica „terasa“ v konfigurátore nie je/)
    expect(chyba(() => pridajPrace(k, prazdnyKonfig(), [{ dlazdica: 'dlazba', miestnosti: ['Kúpeľňa'], volby: { format: '100 × 100' } }]))).toBe(
      'Pri „Dlažba“ parameter „Formát“ nemá voľbu „100 × 100“. Na výber: f30x30 (30 × 30), f60x60 (60 × 60), f80x80 (80 × 80), f120x60 (120 × 60), f120x120 (120 × 120). Inú voľbu nevymýšľaj ani nenahrádzaj – povedz rozpočtárovi, čo je na výber.',
    )
    expect(chyba(() => pridajPrace(k, prazdnyKonfig(), [{ dlazdica: 'malba', miestnosti: ['Terasa'] }]))).toMatch(/Miestnosť „Terasa“ v zákazke nie je\. Miestnosti zákazky: Obývačka, .*Novú miestnosť pridaj iba vtedy/)
    expect(chyba(() => pridajPrace(k, prazdnyKonfig(), [{ dlazdica: 'malba', volby: { lesk: 'mat' } }]))).toMatch(/nemá parameter „lesk“\. Parametre: farba \(Farba\)/)
    expect(chyba(() => pridajPrace(k, prazdnyKonfig(), [{ dlazdica: 'dlazba', sucasti: { lepidlo: true } }]))).toMatch(/nemá súčasť „lepidlo“\. Súčasti: spar \(Špárovanie\)/)
    expect(chyba(() => pridajPrace(k, prazdnyKonfig(), [{ dlazdica: 'zakryvanie', sucasti: { x: true } }]))).toBe('„Zakrývanie“ nemá súčasť „x“.')
    expect(chyba(() => pridajPrace(k, prazdnyKonfig(), [{ dlazdica: 'zakryvanie', volby: { x: '1' } }]))).toBe('„Zakrývanie“ nemá parameter „x“. Nemá žiadne voľby.')
    // parameter, ktorý by sa pri ostatných voľbách neuplatnil (jedna stena iba pri farebnej)
    expect(chyba(() => pridajPrace(k, prazdnyKonfig(), [{ dlazdica: 'malba', volby: { farba: 'biela', rozsah: 'stena' } }]))).toBe(
      'Pri „Maľba“ sa „Rozsah“ uplatní iba pri inej voľbe (Farba = Farebná) – takto by nič nezmenil.',
    )
    // typy hodnôt
    expect(chyba(() => pridajPrace(k, prazdnyKonfig(), [{ dlazdica: 'omietka', volby: { stropy: 'áno' } }]))).toMatch(/je prepínač/)
    expect(chyba(() => pridajPrace(k, prazdnyKonfig(), [{ dlazdica: 'malba', volby: { farba: 'far', rozsah: 'stena', stena: '-2' } }]))).toMatch(/musí byť kladné číslo/)
    expect(chyba(() => pridajPrace(k, prazdnyKonfig(), [{ dlazdica: 'malba', volby: { farba: 'far', rozsah: 'stena', stena: true } }]))).toMatch(/je číslo v m/)
    expect(chyba(() => pridajPrace(k, prazdnyKonfig(), [{ dlazdica: 'malba', volby: { farba: 'far', odtien: 5 } }]))).toMatch(/je text/)
    expect(chyba(() => pridajPrace(k, prazdnyKonfig(), [{ dlazdica: 'malba', volby: { farba: 'far', vzorka: 'modrá' } }]))).toMatch(/#RRGGBB/)
    // vstupy, ktoré dlaždica nemá
    expect(chyba(() => pridajPrace(k, prazdnyKonfig(), [{ dlazdica: 'malba', kusy: '2' }]))).toMatch(/nepočíta na kusy/)
    expect(chyba(() => pridajPrace(k, prazdnyKonfig(), [{ dlazdica: 'malba', rozmer: { dlzka: '2' } }]))).toMatch(/nemá rozmer/)
    expect(chyba(() => pridajPrace(k, prazdnyKonfig(), [{ dlazdica: 'zakryvanie', mnozstvo: '2' }]))).toMatch(/nemá vlastné množstvo – zadaj kusy/)
    expect(chyba(() => pridajPrace(k, prazdnyKonfig(), [{ dlazdica: 'priecky', mnozstvo: '2' }]))).toBe('„Priečky“ nemá vlastné množstvo.')
    expect(chyba(() => pridajPrace(k, prazdnyKonfig(), [{ dlazdica: 'malba', miestnosti: ['m1'], mnozstvo: '20' }]))).toMatch(/buď miestnosti, alebo vlastné množstvo/)
    expect(chyba(() => pridajPrace(k, prazdnyKonfig(), [{ dlazdica: 'zakryvanie', kusy: '0' }]))).toMatch(/kladné číslo/)
  })

  it('kusy, rozmer, vlastné množstvo, súčasti, všetky miestnosti; miestnosti pri kusoch sa iba povedia', () => {
    const v = pridajPrace(kontext(), prazdnyKonfig(), [
      { dlazdica: 'intDvere', kusy: '4', miestnosti: ['Obývačka'] },
      { dlazdica: 'priecky', rozmer: { dlzka: '3,5' }, volby: { hr: 'do 15 cm' } },
      { dlazdica: 'novePriecky', rozmer: { dlzka: '2', vyska: '2.5' } },
      { dlazdica: 'jolly', mnozstvo: '6' },
      { dlazdica: 'dlazba', miestnosti: 'vsetky', sucasti: { sokel: true } },
    ])
    expect(vyskyty(v.konfig, 'intDvere')).toMatchObject([{ kusy: '4' }])
    expect(vyskyty(v.konfig, 'priecky')).toMatchObject([{ rozmer: { dlzka: '3.5', vyska: '2.6' }, parametre: { hr: 'h15' } }])
    expect(vyskyty(v.konfig, 'novePriecky')).toMatchObject([{ rozmer: { dlzka: '2', vyska: '2.5' } }])
    expect(vyskyty(v.konfig, 'jolly')).toMatchObject([{ vlastne: '6' }])
    expect(vyskyty(v.konfig, 'dlazba')).toMatchObject([{ miestnosti: ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7'], sucasti: { sokel: { zapnuta: true } } }])
    expect(v.vynechane).toEqual(['Pri „Interiérové dvere“ sa miestnosti nezadávajú (množstvo sú kusy).'])
    const r = miestnostiVzoru()
    expect(t(popisVyskytu(DEF, v.konfig, 'intDvere', vyskyty(v.konfig, 'intDvere')[0]!, r))).toBe('Interiérové dvere · 4 ks')
    expect(t(popisVyskytu(DEF, v.konfig, 'priecky', vyskyty(v.konfig, 'priecky')[0]!, r))).toBe('Priečky · 3,50 × 2,60 m · do 15 cm')
    expect(t(popisVyskytu(DEF, v.konfig, 'jolly', vyskyty(v.konfig, 'jolly')[0]!, r))).toBe('Jolly hrana · 6 m')
    expect(t(popisVyskytu(DEF, v.konfig, 'dlazba', vyskyty(v.konfig, 'dlazba')[0]!, r))).toBe('Dlažba – celý byt · 60 × 60')
    expect(popisVyskytu(DEF, v.konfig, 'neznama', vyskyty(v.konfig, 'dlazba')[0]!, r)).toBe('neznama')
    // vlastné množstvo z miestností, vypínač, odvodené
    const w = pridajPrace(kontext(), prazdnyKonfig(), [{ dlazdica: 'plavajuca', mnozstvo: '40' }, { dlazdica: 'doprava' }, { dlazdica: 'obklad' }, { dlazdica: 'silikon' }])
    expect(t(popisVyskytu(DEF, w.konfig, 'plavajuca', vyskyty(w.konfig, 'plavajuca')[0]!, r))).toBe('Plávajúca podlaha – vlastné množstvo 40 m² · laminát')
    expect(popisVyskytu(DEF, w.konfig, 'doprava', vyskyty(w.konfig, 'doprava')[0]!, r)).toBe('Doprava a odvoz odpadu')
    expect(popisVyskytu(DEF, w.konfig, 'silikon', vyskyty(w.konfig, 'silikon')[0]!, r)).toBe('Silikónovanie')
    // miestnosť bez výberu (zákazka bez miestností)
    const bez = pridajPrace(kontext([]), prazdnyKonfig(), [{ dlazdica: 'malba' }])
    expect(popisVyskytu(DEF, bez.konfig, 'malba', vyskyty(bez.konfig, 'malba')[0]!, [])).toBe('Maľba – bez miestnosti · biela')
  })

  it('podlaha: miestnosť z inej podlahy sa nepresúva – povie sa to; skrytá a vypnutá s pamäťou dlaždica sa nenavrhne', () => {
    const k = kontext()
    // plávajúca podlaha predvolene v miestnostiach bez mokrých, kuchyne a balkóna (obývačka, spálňa, detská, chodba)
    const pred = zapniDlazdicu(k, prazdnyKonfig(), 'plavajuca').konfig
    const v = pridajPrace(k, pred, [{ dlazdica: 'dlazba', miestnosti: ['Kúpeľňa', 'Obývačka'] }])
    expect(vyskyty(v.konfig, 'dlazba')).toMatchObject([{ miestnosti: ['m5'] }])
    expect(vyskyty(v.konfig, 'plavajuca')).toEqual(vyskyty(pred, 'plavajuca'))
    expect(v.vynechane).toEqual(['Obývačka už má prácu „Plávajúca podlaha“ – do „Dlažba“ sa nepridala (presun treba spraviť v konfigurátore).'])
    // všetky zadané miestnosti má iná podlaha → prázdna práca (bez miestností, bez riadka) sa nenavrhne
    expect(chyba(() => pridajPrace(k, pred, [{ dlazdica: 'dlazba', miestnosti: ['Obývačka', 'Spálňa'] }]))).toMatch(/všetky zadané miestnosti už majú inú prácu/)
    // vypnutá dlaždica si pamätá výskyty – zapnutím by sa vrátili, agent ju nenavrhne
    const vypnuta = prepniDlazdicu(k, pred, 'plavajuca').konfig
    expect(chyba(() => pridajPrace(k, vypnuta, [{ dlazdica: 'plavajuca' }]))).toMatch(/je vypnutá a pamätá si predošlé voľby/)
    // skrytá v Správe sa v novej voľbe neponúka
    const skryta = { ...DEF, kroky: DEF.kroky.map((x) => ({ ...x, dlazdice: x.dlazdice.map((d) => (d.id === 'malba' ? { ...d, skryta: true } : d)) })) }
    expect(chyba(() => pridajPrace({ ...k, definicia: skryta }, prazdnyKonfig(), [{ dlazdica: 'malba' }]))).toMatch(/neponúka/)
  })

  it('miestnosť podľa kódu alebo presného názvu; dve rovnaké mená = chyba s kódmi', () => {
    const m = miestnostiVzoru()
    expect(najdiMiestnost(m, 'm2').nazov).toBe('Kuchyňa')
    expect(najdiMiestnost(m, ' detska  izba ').kod).toBe('m4')
    const dve = [...m, { ...m[4]!, kod: 'm8', poradie: 8 }]
    expect(chyba(() => najdiMiestnost(dve, 'Kúpeľňa'))).toBe('Miestnosť „Kúpeľňa“ je v zákazke viackrát (Kúpeľňa = m5, Kúpeľňa = m8) – zadaj jej kód.')
    expect(chyba(() => najdiMiestnost([], 'Kúpeľňa'))).toMatch(/Zákazka zatiaľ nemá miestnosti/)
  })

  it('podmienka parametra slovami (kontext pre model)', () => {
    const dl = (id: string) => DEF.kroky.flatMap((x) => x.dlazdice).find((x) => x.id === id)!
    const p = (d: string, id: string) => dl(d).parametre.find((x) => x.id === id)!
    expect(podmienkaSlovami(prazdnyKonfig(), dl('novePriecky'), p('novePriecky', 'hr'))).toBe('Materiál = Murovaná')
    expect(podmienkaSlovami(prazdnyKonfig(), dl('malba'), p('malba', 'stena'))).toBe('Farba = Farebná a Rozsah = Jedna stena')
    expect(podmienkaSlovami(prazdnyKonfig(), dl('malba'), p('malba', 'co'))).toBe('nie (Farba = Farebná a Rozsah = Jedna stena)')
    expect(podmienkaSlovami(prazdnyKonfig(), dl('malba'), p('malba', 'farba'))).toBe('')
    const umela = { ...dl('omietka'), parametre: [...dl('omietka').parametre, { typ: 'text' as const, id: 'x', nazov: 'X', placeholder: '', podmienka: { niektora: [{ parameter: 'stropy', zapnuty: true }, { parameter: 'stropy', zapnuty: false }, { parameter: 'iny', znacka: 'z' }] } }] }
    expect(podmienkaSlovami(prazdnyKonfig(), umela, umela.parametre[1]!)).toBe('Stropy zapnuté alebo Stropy vypnuté alebo iny = z')
  })
})

describe('práce návrhu slovami (karta) a pravidlo bez AI', () => {
  it('praceNavrhu: nové miestnosti a nové výskyty z dávky (aj s miestnosťou, ktorú návrh pridáva)', () => {
    const r = rozpocet01(prazdnyKonfig())
    const miestnost = { typ: 'miestnost.pridaj' as const, miestnost: { kod: 'm8', nazov: 'Kúpeľňa 2', dlzka: '2', sirka: '2.5', vyska: null, dvere: 1, okna: 0, znacky: ['mokra', 'kupelna'] } }
    const sMiestnostou = aplikujDavku(r, [miestnost])
    if (!sMiestnostou.ok) throw new Error(sMiestnostou.chyba.dovod)
    const k = kontext(sMiestnostou.rozpocet.miestnosti)
    const v = pridajPrace(k, prazdnyKonfig(), [{ dlazdica: 'dlazba', miestnosti: ['Kúpeľňa 2'] }, { dlazdica: 'malba', miestnosti: 'vsetky' }])
    const ops = [miestnost, ...operacieKonfiguratora(sMiestnostou.rozpocet, DEFINICIE, { modul: 'stavba-praca', konfig: v.konfig }, idVyskytov('r'), { ceny: snimka01() })]
    const p = praceNavrhu(r, DEFINICIE, ops)
    expect(p.miestnosti.map(t)).toEqual(['Kúpeľňa 2 (2 × 2,5 m)'])
    expect(p.prace.map(t)).toEqual(['Dlažba – Kúpeľňa 2 · 60 × 60', 'Maľba – celý byt · biela'])
    // existujúci výskyt sa neráta; bez volieb a miestností nič; dávka, ktorá nejde, nič; neznáma definícia nič
    const s = aplikujDavku(r, ops)
    if (!s.ok) throw new Error(s.chyba.dovod)
    const dalsia = pridajPrace({ ...kontext(s.rozpocet.miestnosti), noveId: idVyskytov('w') }, s.rozpocet.moduly[0]!.konfig!, [{ dlazdica: 'zakryvanie' }])
    const ops2 = operacieKonfiguratora(s.rozpocet, DEFINICIE, { modul: 'stavba-praca', konfig: dalsia.konfig }, idVyskytov('s'), { ceny: snimka01() })
    expect(praceNavrhu(s.rozpocet, DEFINICIE, ops2).prace.map(t)).toEqual(['Zakrývanie · 1 ks'])
    expect(praceNavrhu(r, DEFINICIE, [{ typ: 'modul.uprav', modul: 'stavba-praca', zmeny: { prirazka: '0.3' } }])).toEqual({ miestnosti: [], prace: [] })
    expect(praceNavrhu(r, DEFINICIE, [{ typ: 'miestnost.odstran', kod: 'neznama' }, { typ: 'miestnost.pridaj', miestnost: { ...miestnost.miestnost, kod: 'm1' } }])).toEqual({ miestnosti: [], prace: [] })
    expect(praceNavrhu(r, {}, ops).prace).toEqual([])
    const bezRozmeru = { typ: 'miestnost.pridaj' as const, miestnost: { ...miestnost.miestnost, dlzka: null } }
    expect(praceNavrhu(r, DEFINICIE, [bezRozmeru]).miestnosti).toEqual(['Kúpeľňa 2'])
  })

  it('pravidlo bez AI: dlaždice príkazu a zapnutie ako klik (zapnutá ostane, vypnutá s pamäťou sa vráti)', () => {
    const k = kontext()
    const zap = zapniDlazdicu(k, prazdnyKonfig(), 'malba').konfig
    const zoznam = dlazdicePrikazu(DEF, zap)
    expect(zoznam.find((x) => x.id === 'malba')).toEqual({ id: 'malba', nazov: 'Maľba', krok: 'Maľovanie', zapnuta: true })
    expect(zoznam.find((x) => x.id === 'jolly')).toMatchObject({ krok: 'Obklady', zapnuta: false })
    const skryta = { ...DEF, kroky: DEF.kroky.map((x) => ({ ...x, dlazdice: x.dlazdice.map((d) => (d.id === 'garniza' ? { ...d, skryta: true } : d)) })) }
    expect(dlazdicePrikazu(skryta, zap).some((x) => x.id === 'garniza')).toBe(false)
    const z = zapniDlazdice(k, zap, ['malba', 'plavajuca', 'neznama'])
    expect(z.zapnute).toEqual(['plavajuca'])
    expect(vyskyty(z.konfig, 'malba')).toEqual(vyskyty(zap, 'malba'))
    expect(predvoleneVolbyVyskytu(DEF, z.konfig, 'plavajuca', z.vyskyty[0]!)).toEqual(['Typ – laminát'])
    expect(predvoleneVolbyVyskytu(DEF, z.konfig, 'neznama', 'x')).toEqual([])
    const vyp = prepniDlazdicu(k, z.konfig, 'plavajuca').konfig
    const znova = zapniDlazdice(k, vyp, ['plavajuca'])
    expect(vyskyty(znova.konfig, 'plavajuca')).toEqual(vyskyty(z.konfig, 'plavajuca'))
  })
})

describe('materiál z prác (02, kolo k13): pravidlo „pridaj <práca>“ a poistka nástroja prác', () => {
  const D02 = definicia02()
  const k02: KontextAkcie = { definicia: D02, miestnosti: miestnostiVzoru(), vypocet: { ...VYCHODZI_VYPOCET_MIESTNOSTI }, noveId: idVyskytov('g') }
  const prace = (k01: KonfigModulu | null, zapnuty = true) => praceZdrojov(D02, zdroj01(k01, zapnuty), miestnostiVzoru(), { ...VYCHODZI_VYPOCET_MIESTNOSTI }).prace
  const obklad = konfig01({ obklad: [vyskyt('o1', { miestnosti: ['m5'] })] })

  it('v 02 iba skupiny, ktorých práca v zákazke je, a dlaždice Ostatného materiálu; bez prác ani jedna skupina', () => {
    const ids = (p: ReturnType<typeof prace> | null) => dlazdicePrikazu(D02, prazdnyKonfig02(), p).map((x) => x.id)
    const ostatny = ['vodoinst', 'rohVentil', 'rohVentilPr', 'sifon', 'kurenar', 'pur', 'vrtaky', 'zrkadlo']
    expect(ids(prace(obklad))).toEqual(['matObklad', ...ostatny])
    // vypnutý 01, 01 bez volieb a volajúci bez prác: iba Ostatný materiál
    expect(ids(prace(obklad, false))).toEqual(ostatny)
    expect(ids(prace(null))).toEqual(ostatny)
    expect(ids(null)).toEqual(ostatny)
    // 01 bez zmeny (bez prác zdroja)
    expect(dlazdicePrikazu(DEF, prazdnyKonfig(), null)).toEqual(dlazdicePrikazu(DEF, prazdnyKonfig()))
  })

  it('pridajPrace do skupiny materiálu = ChybaPrace (AI 02 nedostane, poistka)', () => {
    expect(chyba(() => pridajPrace(k02, prazdnyKonfig02(), [{ dlazdica: 'matObklad' }]))).toBe(
      '„Materiál na obklad stien“ sa počíta z prác iného konfigurátora – navrhni prácu tam, materiál sa prepočíta sám.',
    )
    // Ostatný materiál (kusy) ide ako pri 01
    expect(pridajPrace(k02, prazdnyKonfig02(), [{ dlazdica: 'pur', kusy: '2' }]).pridane).toMatchObject([{ dlazdica: 'pur', nazov: 'PUR pena', krok: 'Ostatný materiál' }])
  })
})
