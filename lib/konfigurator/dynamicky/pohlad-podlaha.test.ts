/**
 * Pohľad konfigurátora 05 Podlaha (docs/KONFIGURATOR-PODLAHA.md §5, schválená ukážka 05): karty volieb (cena, štítok,
 * údaje položky, pridaná karta s m² a sumou), čipy „Kam pôjde“ s vlastníkom, „Naraz:“, pás návrhu z 01 (texty),
 * blok výskytu, veta rezervy, hlavný riadok (aj vypnutý), poznámky, veta podložky s m² a rozpis, veta líšt s dvoma
 * číslami, čipy „Kde“, veta návrhu prechodov, hlavička doplnku, „odkiaľ“, rozpočet po sekciách, rýchle štarty
 * (aj „ako pokládka“ s `ine`) a odporúčanie „Pridať všetky tri“. Čísla zo zlatej sady §3.5 – na cent.
 */
import { describe, expect, it } from 'vitest'
import { vypocitajModul, type Rozpocet } from '@/lib/kalkulacia'
import { generujModul } from '@/lib/kalkulacia/konfigurator'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { Dlazdica, KonfigModulu, Krok, PolozkaDefinicie, Uuid, Vyskyt } from '@/lib/kalkulacia/konfigurator/typy'
import { najdiDlazdicu } from '@/lib/kalkulacia/konfigurator/volby'
import { NOVE_POLOZKY_05 } from '@/lib/data/jadro/definicie/podlaha'
import { aplikujDavku } from '@/lib/operacie'
import { idVyskytov } from '@/lib/testy/konfigurator'
import { CENNIK_05, DEFINICIA_05_ID, definicia05, doplnok05, idKatalogu05, ine01, konfig05, miestnosti05, podlaha05, prazdnyKonfig05, PRIRAZKA_05, rozpocet05, snimka05 } from '@/lib/testy/podlaha'
import { odoberRiadok, pridajVlastnuKartu, prepniHlavnyRiadok, rychlyStart, type KontextAkcie } from './akcie'
import {
  blokKarty,
  cipyKamPojde,
  cipyVynechania,
  hlavickaDoplnku,
  hlavnyRiadok,
  idPodlaKluca,
  jePocetSNavrhom,
  kartyVolieb,
  navrhyKarty,
  odkialRiadku,
  odporucaniaKroku,
  pasPrepojenia,
  poznamkyVyskytu,
  rozpisZDlazdic,
  rychleStarty,
  suhrny,
  teloHned,
  textPrazdnehoRozpoctu,
  textRozmeruPolozky,
  udajePolozky,
  ukazanieZmeny,
  vetaDelitela,
  vetaHlavneho,
  vetaNavrhu,
  vetaRezervy,
  zakladSum,
  zoznamRozpoctu,
  type ZakladPohladu,
} from './pohlad'
import { operacieKonfiguratora } from './zosuladenie'

const DEF = definicia05()
const DEFINICIE = { [DEFINICIA_05_ID]: DEF }
const M = miestnosti05()
const IZBY = ['m1', 'm3', 'm4']
const n = (s: string) => s.replace(/[  ]/g, ' ')
const dl = (id: string) => najdiDlazdicu(DEF, id) as Dlazdica
const krok = (id: string) => DEF.kroky.find((k) => k.id === id) as Krok
const kontext = (ine = ine01()): KontextAkcie => ({ definicia: DEF, miestnosti: M, vypocet: { ...V }, noveId: idVyskytov('n'), ine })
const z = (konfig: KonfigModulu, x: Partial<ZakladPohladu> = {}): ZakladPohladu => ({ definicia: DEF, konfig, miestnosti: M, vypocet: { ...V }, prirazka: PRIRAZKA_05, cenyDefinicie: snimka05(), ine: ine01(), ...x })

/** Položky definície tak, ako ich dá `cenyKatalogovDb` (názov, MJ, údaje karty – výrobca, popis, rozmer). */
const POLOZKY: Record<Uuid, PolozkaDefinicie> = Object.fromEntries([
  ...Object.entries(CENNIK_05).map(([nazov, p]) => {
    const { vyrobca, popis, rozmer } = p.udaje
    return [idKatalogu05(nazov), { nazov, mj: p.mj, aktivna: true, udaje: { ...(vyrobca ? { vyrobca } : {}), ...(popis ? { popis } : {}), ...(rozmer ? { rozmer } : {}) } }]
  }),
  ...NOVE_POLOZKY_05.map((p) => [idKatalogu05(p.nazov), { nazov: p.nazov, mj: p.mj, aktivna: true, udaje: { popis: p.udaje.popis as string, rozmer: p.udaje.rozmer as string } }]),
])

/** Rozpočet po kliknutí (voľby + zosúladené riadky ako `vykonaj` v rozhraní) a výsledok modulu. */
function poKliku(konfig: KonfigModulu) {
  const r0: Rozpocet = rozpocet05(null, M)
  r0.moduly[0]!.sekcie = [{ id: 's1', nazov: 'Materiál', poradie: 1 }]
  const ops = operacieKonfiguratora(r0, DEFINICIE, { modul: 'podlaha', konfig }, idVyskytov('p'), { ceny: snimka05() })
  const v = aplikujDavku(r0, ops)
  if (!v.ok) throw new Error(v.chyba.sprava)
  const modul = v.rozpocet.moduly[0]!
  const vm = vypocitajModul(modul, { vymery: null, sadzbaDph: '0.23' })
  const gen = generujModul({ definicia: DEF, konfig: modul.konfig!, miestnosti: M, vypocet: { ...V }, zdroje: {} })
  const ids = idPodlaKluca(modul.polozky)
  const sumy = zakladSum(gen, ids, vm, modul.prirazka)
  return { modul, vm, gen, ids, sumy, konfig: modul.konfig!, suhrny: suhrny(DEF, gen, sumy.ids, sumy.vm) }
}

/** Laminát v izbách + vinyl v Kuchyni a Chodbe a tri doplnky (kombinácia ukážky). */
const kombinacia = (x: { podlozka?: Partial<Vyskyt>; sokel?: Partial<Vyskyt>; prechod?: Partial<Vyskyt>; laminat?: Partial<Vyskyt> } = {}) =>
  konfig05({
    podlaha: [podlaha05('p1', 'laminat', IZBY, x.laminat), podlaha05('p2', 'vinyl', ['m2', 'm7'])],
    podlozka: [doplnok05('d1', x.podlozka)],
    sokel: [doplnok05('d2', x.sokel)],
    prechod: [doplnok05('d3', x.prechod)],
  })

describe('rýchle štarty – stav iného konfigurátora (`ine`) ide do odhadu (SPRAVA-A „Pre B1“)', () => {
  it('„4 položky · 1 474 €“, „4 položky · 2 026 €“, „4 položky · 1 688 €“; bez 01 je tretí stíšený s vetou', () => {
    const s = rychleStarty(z(prazdnyKonfig05()))
    expect(s.map((x) => [x.id, n(x.popis), x.nedostupny])).toEqual([
      ['izby', '4 položky · 1 474 €', null],
      ['byt', '4 položky · 2 026 €', null],
      ['pokladka', '4 položky · 1 688 €', null],
    ])
    const bez = rychleStarty(z(prazdnyKonfig05(), { ine: undefined }))
    expect(bez.find((x) => x.id === 'pokladka')?.nedostupny).toBe('V Stavbe – práca sa podlaha nekladie.')
    // akcia s `ine` v kontexte pridá podlahu podľa pokládky (55,90 m² … 1 688,32 €)
    const k = poKliku(rychlyStart(kontext(), prazdnyKonfig05(), 'pokladka'))
    expect(k.vm.predaj.zaokruhlene).toBe('1688.32')
  })
})

describe('karty volieb', () => {
  it('cena ako v poli (predaj z cenníka), presná cena v bublinke, štítok, údaje položky; pridaná karta s m² a sumou', () => {
    const prazdne = kartyVolieb(z(prazdnyKonfig05()), dl('podlaha'), { vyskyty: {} }, {}, POLOZKY)
    expect(prazdne.map((k) => [k.volba, k.nazov, n(k.popis), n(k.cena), k.presne && n(k.presne), k.stitok.text, k.vyskyt, k.suma])).toEqual([
      ['laminat', 'Laminát HOME Classic', 'EGGER · Dub Lausanne svetlý · 1292 × 193 × 10 mm', '21,71 € / m²', 'Presne 21,708 € / m²', 'z cenníka', null, null],
      ['vinyl', 'Vinyl SPC, klik', 'Dub prírodný · 1220 × 180 × 5 mm', '28,80 € / m²', null, 'príklad', null, null],
      ['drevena', 'Drevená trojvrstvová', 'Dub · 2200 × 180 × 14 mm', '49,20 € / m²', null, 'príklad', null, null],
    ])
    expect(prazdne.every((k) => k.obrazok === null && !k.vlastna)).toBe(true)
    const izby = poKliku(rychlyStart(kontext(), prazdnyKonfig05(), 'izby'))
    const k = kartyVolieb(z(izby.konfig), dl('podlaha'), izby.gen, izby.suhrny.vyskyty, POLOZKY)
    expect(n(k[0]?.suma ?? '')).toBe('48,55 m² · 1 053,92 €')
    expect(k[0]?.vyskyt).not.toBeNull()
  })

  it('karta bez miestností „pridaná · zatiaľ bez miestností“, vypnutý riadok „neráta sa“, obrázok položky, vlastná karta', () => {
    const bez = poKliku(konfig05({ podlaha: [podlaha05('p1', 'laminat', [])] }))
    expect(kartyVolieb(z(bez.konfig), dl('podlaha'), bez.gen, bez.suhrny.vyskyty, POLOZKY)[0]?.suma).toBe('pridaná · zatiaľ bez miestností')
    const vyp = poKliku(konfig05({ podlaha: [podlaha05('p1', 'laminat', IZBY, { hlavnyVypnuty: true })] }))
    expect(n(kartyVolieb(z(vyp.konfig), dl('podlaha'), vyp.gen, vyp.suhrny.vyskyty, POLOZKY)[0]?.suma ?? '')).toBe('48,55 m² · neráta sa')
    const sObrazkom = { ...POLOZKY, [idKatalogu05('Podlaha laminátová HOME Classic, klik sys.')]: { ...POLOZKY[idKatalogu05('Podlaha laminátová HOME Classic, klik sys.')]!, obrazok: 'abc' } }
    expect(kartyVolieb(z(prazdnyKonfig05()), dl('podlaha'), { vyskyty: {} }, {}, sObrazkom)[0]?.obrazok).toBe('abc')
    // „+ Iná podlaha“ Korok 35 €: karta so štítkom „vlastná“, cena z prepisu
    const r = pridajVlastnuKartu(kontext(), prazdnyKonfig05(), 'podlaha', { nazov: 'Korok', a: null, b: null, cena: '35', percento: null, vyska: null }, { snimka: undefined, prirazka: PRIRAZKA_05 })
    if (!r.ok) throw new Error(r.chyba)
    const korok = kartyVolieb(z(r.konfig), dl('podlaha'), { vyskyty: {} }, {}, POLOZKY).at(-1)
    expect([korok?.nazov, n(korok?.popis ?? ''), n(korok?.cena ?? ''), korok?.stitok.text, korok?.vlastna]).toEqual(['Korok', 'vlastná podlaha · zadaná v tejto zákazke', '35,00 € / m²', 'vlastná', true])
  })

  it('údaje položky: rozmer „1292x193x10“ → „1292 × 193 × 10 mm“, iný text ostane; prázdne časti vypadnú', () => {
    expect(n(textRozmeruPolozky('1292x193x10'))).toBe('1292 × 193 × 10 mm')
    expect(textPrazdnehoRozpoctu(DEF, false)).toBe('Vyberte z kariet a ťuknite na miestnosti – hneď uvidíte cenu.')
    expect(textRozmeruPolozky('veľký')).toBe('veľký')
    expect(udajePolozky(undefined)).toBe('')
    expect(udajePolozky({ nazov: 'x', mj: 'ks', aktivna: true, udaje: { vyrobca: 'EGGER' } })).toBe('EGGER')
  })
})

describe('blok výskytu, Kam pôjde, Naraz:, rezerva, hlavný riadok, poznámky', () => {
  const k = poKliku(kombinacia())
  const vys = (id: string) => k.konfig.dlazdice.podlaha!.vyskyty.find((v) => v.id === id) as Vyskyt

  it('zbalený riadok „Vinyl SPC, klik · Kuchyňa, Chodba · 17,35 m² · 499,68 €“, otvorený „17,35 m² · spolu 499,68 €“', () => {
    const b = blokKarty(z(k.konfig), dl('podlaha'), vys('p2'), k.gen.vyskyty.p2!, k.suhrny.vyskyty.p2, POLOZKY)
    expect([b.nazov, b.kde, b.mnozstvo && n(b.mnozstvo), n(b.suma), n(b.meta), b.maMiestnost]).toEqual(['Vinyl SPC, klik', 'Kuchyňa, Chodba', '17,35 m²', '499,68 €', '17,35 m² · spolu 499,68 €', true])
    const bez = poKliku(konfig05({ podlaha: [podlaha05('p1', 'laminat', [])] }))
    const bb = blokKarty(z(bez.konfig), dl('podlaha'), bez.konfig.dlazdice.podlaha!.vyskyty[0]!, bez.gen.vyskyty.p1!, bez.suhrny.vyskyty.p1, POLOZKY)
    expect([bb.kde, bb.mnozstvo, bb.suma, bb.meta, bb.maMiestnost]).toEqual(['', null, '', 'zatiaľ bez miestností', false])
  })

  it('čipy „Kam pôjde“: plocha, miestnosť inej podlahy tlmená s jej menom („Obývačka · laminát“), prístupný názov', () => {
    const c = cipyKamPojde(z(k.konfig), dl('podlaha'), vys('p2'))
    expect(c.map((x) => [x.nazov, n(x.doplnok), x.vybrana, x.inde?.nazov ?? null])).toEqual([
      ['Obývačka', '· laminát', false, 'Laminát HOME Classic'],
      ['Kuchyňa', '9,52 m²', true, null],
      ['Spálňa', '· laminát', false, 'Laminát HOME Classic'],
      ['Detská izba', '· laminát', false, 'Laminát HOME Classic'],
      ['Kúpeľňa', '4,32 m²', false, null],
      ['WC', '1,35 m²', false, null],
      ['Chodba', '7,00 m²', true, null],
    ])
    expect(n(c[0]!.nazovPristupny)).toBe('Obývačka, 21,84 m², teraz laminát – presunúť sem')
    expect(n(c[1]!.nazovPristupny)).toBe('Kuchyňa, 9,52 m²')
    // miestnosť bez rozmeru
    const bez = cipyKamPojde(z(k.konfig, { miestnosti: M.map((m) => (m.kod === 'm6' ? { ...m, dlzka: null } : m)) }), dl('podlaha'), vys('p2'))
    expect(bez[5]!.doplnok).toBe('bez rozmeru')
  })

  it('„Naraz:“ – Izby · 3, Celý byt okrem kúpeľne a WC · 5, Ako pokládka · 4 (bez 01 bez tretieho); aria-pressed, keď sú všetky', () => {
    const nv = navrhyKarty(z(k.konfig), dl('podlaha'), vys('p1'))
    expect(nv.map((x) => [x.text, x.kody, x.zapnuty])).toEqual([
      ['Izby · 3', ['m1', 'm3', 'm4'], true],
      ['Celý byt okrem kúpeľne a WC · 5', ['m1', 'm2', 'm3', 'm4', 'm7'], false],
      ['Ako pokládka v Stavbe – práca · 4', ['m1', 'm3', 'm4', 'm7'], false],
    ])
    expect(navrhyKarty(z(k.konfig, { ine: undefined }), dl('podlaha'), vys('p1')).map((x) => x.id)).toEqual(['izby', 'byt'])
  })

  it('veta rezervy „46,24 m² + 5 % = 48,55 m²“; hlavný riadok – položka, suma, vypnutý „+ 1 053,92 €“ a veta', () => {
    expect(vetaRezervy(k.gen.vyskyty.p1!)?.map((c) => [n(c.text), c.tucne])).toEqual([
      ['46,24 m² + 5 % = ', false],
      ['48,55 m²', true],
    ])
    expect(vetaRezervy(k.gen.vyskyty.d3!)).toBeNull()
    const h = hlavnyRiadok(z(k.konfig), dl('podlaha'), vys('p1'), k.gen.vyskyty.p1!, k.suhrny.vyskyty.p1, POLOZKY)
    expect([h.nazov, h.polozka, h.zapnuty, n(h.suma), h.nerata, h.cena.stitok.text]).toEqual(['Podlaha', 'Podlaha laminátová HOME Classic, klik sys.', true, '1 053,92 €', null, 'z cenníka'])
    const vyp = poKliku(prepniHlavnyRiadok(k.konfig, 'podlaha', 'p1'))
    const hv = hlavnyRiadok(z(vyp.konfig), dl('podlaha'), vyp.konfig.dlazdice.podlaha!.vyskyty[0]!, vyp.gen.vyskyty.p1!, vyp.suhrny.vyskyty.p1, POLOZKY)
    expect([hv.zapnuty, n(hv.suma), hv.nerata]).toEqual([false, '+ 1 053,92 €', 'Neráta sa – napríklad keď to kupuje klient sám. Podložka pod podlahu, soklové lišty a prechodové lišty sa rátajú ďalej.'])
    // podložka a lišty sa rátajú ďalej (riadok podlahy zmizol)
    expect(vyp.gen.riadky.map((r) => r.konfigKluc)).toEqual(['p2:hl', 'd1:podlozka', 'd2:lista', 'd3:hl'])
  })

  it('poznámky: laminát bez podložky „Pod túto podlahu patrí podložka …“ (s podložkou nič), vinyl „Podložka je súčasťou podlahy.“', () => {
    const bezPodlozky = konfig05({ podlaha: [podlaha05('p1', 'laminat', IZBY), podlaha05('p2', 'vinyl', ['m2'])] })
    expect(poznamkyVyskytu(z(bezPodlozky), dl('podlaha'), bezPodlozky.dlazdice.podlaha!.vyskyty[0]!)).toEqual(['Pod túto podlahu patrí podložka – pridáte ju v ďalšom kroku.'])
    expect(poznamkyVyskytu(z(k.konfig), dl('podlaha'), vys('p1'))).toEqual([])
    expect(poznamkyVyskytu(z(k.konfig), dl('podlaha'), vys('p2'))).toEqual(['Podložka je súčasťou podlahy.'])
  })
})

describe('pás návrhu zo Stavby – práca', () => {
  it('veta s miestnosťami a plochou 53,24 m², tlačidlo „Laminát do tých istých miestností“; „aj v miestnosti Chodba“; všetky = null', () => {
    const p = pasPrepojenia(z(prazdnyKonfig05()), krok('podlaha'))
    expect(p && [p.dlazdica, n(p.veta), p.tlacidlo]).toEqual(['podlaha', 'V Stavbe – práca sa kladie plávajúca podlaha v miestnostiach Obývačka, Spálňa, Detská izba a Chodba (53,24 m²).', 'Laminát do tých istých miestností'])
    const izby = konfig05({ podlaha: [podlaha05('p1', 'laminat', IZBY)] })
    expect(n(pasPrepojenia(z(izby), krok('podlaha'))?.veta ?? '')).toBe('V Stavbe – práca sa kladie plávajúca podlaha aj v miestnosti Chodba (7,00 m²).')
    expect(pasPrepojenia(z(konfig05({ podlaha: [podlaha05('p1', 'laminat', ['m1', 'm3', 'm4', 'm7'])] })), krok('podlaha'))).toBeNull()
    expect(pasPrepojenia(z(prazdnyKonfig05(), { ine: undefined }), krok('podlaha'))).toBeNull()
    expect(pasPrepojenia(z(prazdnyKonfig05()), krok('doplnky'))).toBeNull()
  })

  it('laminát aj vinyl v 01 → „Laminát a vinyl do tých istých miestností“', () => {
    const ine = ine01([
      { id: 'a', parametre: { typ: 'lam' }, miestnosti: ['m1'], vlastne: null, kusy: null, rozmer: null, sucasti: {} },
      { id: 'b', parametre: { typ: 'vin' }, miestnosti: ['m2'], vlastne: null, kusy: null, rozmer: null, sucasti: {} },
    ])
    const p = pasPrepojenia(z(prazdnyKonfig05(), { ine }), krok('podlaha'))
    expect(p && [n(p.veta), p.tlacidlo]).toEqual(['V Stavbe – práca sa kladie plávajúca podlaha v miestnostiach Obývačka a Kuchyňa (31,36 m²).', 'Laminát a vinyl do tých istých miestností'])
  })
})

describe('krok 2 – podložka, lišty, prechody', () => {
  const k = poKliku(kombinacia({ sokel: { vynechane: ['m7'] } }))
  const pravidlo = (d: string, s: string) => dl(d).sucasti.find((x) => x.id === s)!.mnozstvo

  it('veta podložky „4 bal – jedno vystačí na [15] m² · podlaha 48,55 m²“ a rozpis „Laminát HOME Classic 48,55 m² · Vinyl SPC, klik má podložku v sebe“', () => {
    const s = k.gen.vyskyty.d1!.sucasti[0]!
    const v = vetaDelitela(s, pravidlo('podlozka', 'podlozka'))
    expect(v && [n(v.pocet ?? ''), v.pred, v.delitel, v.po, n(v.mate), v.nula, v.upravene, v.povodne, v.desatinne]).toEqual(['4 bal', 'jedno vystačí na', '15', 'm²', 'podlaha 48,55 m²', null, false, 'pôvodne 15', true])
    expect(n(rozpisZDlazdic(z(k.konfig), s, pravidlo('podlozka', 'podlozka')) ?? '')).toBe('Laminát HOME Classic 48,55 m² · Vinyl SPC, klik má podložku v sebe')
    // iba vinyl: nula a rozpis s vinylom
    const vinyl = poKliku(konfig05({ podlaha: [podlaha05('p2', 'vinyl', ['m2', 'm7'])], podlozka: [doplnok05('d1')] }))
    const sv = vinyl.gen.vyskyty.d1!.sucasti[0]!
    expect(vetaDelitela(sv, pravidlo('podlozka', 'podlozka'))?.nula).toBe('Zatiaľ nie je z čoho rátať – dopočíta sa samo.')
    expect(rozpisZDlazdic(z(vinyl.konfig), sv, pravidlo('podlozka', 'podlozka'))).toBe('Vinyl SPC, klik má podložku v sebe')
    // 12 m² v balení – „upravené · pôvodne 15“
    const upr = poKliku(kombinacia({ podlozka: { sucasti: { podlozka: { delitel: '12' } } } }))
    const vu = vetaDelitela(upr.gen.vyskyty.d1!.sucasti[0]!, pravidlo('podlozka', 'podlozka'))
    expect([vu?.pocet && n(vu.pocet), vu?.delitel, vu?.upravene]).toEqual(['5 bal', '12', true])
  })

  it('veta líšt „28 ks – obvod miestností bez dverí 64,00 m + [5] % · lišta má [2,4] m“; bez Chodby 55,20 m → 25 ks', () => {
    const full = poKliku(kombinacia())
    const v = vetaHlavneho(dl('sokel'), full.gen.vyskyty.d2!.sucasti[0]!, pravidlo('sokel', 'lista'))
    expect(v && [n(v.pocet), n(v.zaklad), v.rezerva?.hodnota, v.rezerva?.upravene, v.delitel?.hodnota, v.delitel?.pred, v.delitel?.jednotka, n(v.delitel?.povodneText ?? '')]).toEqual([
      '28 ks',
      'obvod miestností bez dverí 64,00 m',
      '5',
      false,
      '2.4',
      'lišta má',
      'm',
      'pôvodne 2,4 m',
    ])
    const bez = vetaHlavneho(dl('sokel'), k.gen.vyskyty.d2!.sucasti[0]!, pravidlo('sokel', 'lista'))
    expect([bez && n(bez.pocet), bez && n(bez.zaklad)]).toEqual(['25 ks', 'obvod miestností bez dverí 55,20 m'])
    expect(vetaHlavneho(dl('podlozka'), k.gen.vyskyty.d1!.sucasti[0]!, pravidlo('podlozka', 'podlozka'))).toBeNull()
  })

  it('čipy „Kde“ v poradí miestností, Chodba vypnutá', () => {
    expect(cipyVynechania(z(k.konfig), dl('sokel'), k.gen.vyskyty.d2!).map((c) => [c.nazov, n(c.hodnota), c.zapnuta])).toEqual([
      ['Obývačka', '17,20 m', true],
      ['Kuchyňa', '11,60 m', true],
      ['Spálňa', '14,00 m', true],
      ['Detská izba', '12,40 m', true],
      ['Chodba', '8,80 m', false],
    ])
  })

  it('veta návrhu prechodov: „Návrh: 4 – o jednu menej …“, upravené „návrh 4“, jedna miestnosť, žiadna', () => {
    expect(jePocetSNavrhom(dl('prechod'))).toBe(true)
    expect(jePocetSNavrhom(dl('sokel'))).toBe(false)
    expect(vetaNavrhu(DEF, dl('prechod'), k.gen.vyskyty.d3!)).toEqual({ upravene: false, text: 'Návrh: 4 – o jednu menej než miestností s novou podlahou' })
    const upr = poKliku(kombinacia({ prechod: { vlastne: '5' } }))
    expect(vetaNavrhu(DEF, dl('prechod'), upr.gen.vyskyty.d3!)).toEqual({ upravene: true, text: 'návrh 4' })
    const jedna = poKliku(konfig05({ podlaha: [podlaha05('p1', 'drevena', ['m1'])], prechod: [doplnok05('d3')] }))
    expect(vetaNavrhu(DEF, dl('prechod'), jedna.gen.vyskyty.d3!)?.text).toBe('Jedna miestnosť – prechodová lišta zvyčajne netreba.')
    const ziadna = poKliku(konfig05({ prechod: [doplnok05('d3')] }))
    expect(vetaNavrhu(DEF, dl('prechod'), ziadna.gen.vyskyty.d3!)?.text).toBe('Zatiaľ žiadna miestnosť v dlaždici „Podlaha“.')
    expect(vetaNavrhu(DEF, dl('sokel'), k.gen.vyskyty.d2!)).toBeNull()
  })

  it('hlavička: zapnutá „4 bal · 197,78 €“ / „28 ks · 225,80 €“ / „4 ks · 122,10 €“, pri nule „zatiaľ 0 bal“; vypnutá cena položky', () => {
    const full = poKliku(kombinacia())
    const h = (id: string, v: string) => hlavickaDoplnku(z(full.konfig), dl(id), full.gen.vyskyty[v], full.suhrny.vyskyty[v])
    expect([h('podlozka', 'd1'), h('sokel', 'd2'), h('prechod', 'd3')].map((x) => n(x?.text ?? ''))).toEqual(['4 bal · 197,78 €', '28 ks · 225,80 €', '4 ks · 122,10 €'])
    const vinyl = poKliku(konfig05({ podlaha: [podlaha05('p2', 'vinyl', ['m2', 'm7'])], podlozka: [doplnok05('d1')] }))
    expect(n(hlavickaDoplnku(z(vinyl.konfig), dl('podlozka'), vinyl.gen.vyskyty.d1, vinyl.suhrny.vyskyty.d1)?.text ?? '')).toBe('zatiaľ 0 bal')
    const vyp = (id: string) => n(hlavickaDoplnku(z(prazdnyKonfig05()), dl(id), undefined, undefined)?.text ?? '')
    expect([vyp('podlozka'), vyp('sokel')]).toEqual(['49,45 € / bal', '8,06 € / ks'])
    expect(hlavickaDoplnku(z(prazdnyKonfig05()), dl('prechod'), undefined, undefined)).toBeNull()
    expect(hlavickaDoplnku(z(prazdnyKonfig05()), dl('podlaha'), undefined, undefined)).toBeNull()
    expect(hlavickaDoplnku(z(prazdnyKonfig05({ ceny: {} }), { cenyDefinicie: null }), dl('podlozka'), undefined, undefined)).toEqual({ text: 'bez ceny', bezCeny: true })
    expect([teloHned(dl('podlozka')), teloHned(dl('sokel')), teloHned(dl('prechod')), teloHned(dl('podlaha'))]).toEqual([true, true, false, false])
  })

  it('odporúčanie „Pridať všetky tri · 420,12 €“ pri izbách, „· 545,69 €“ pri kombinácii; podlaha bez miestnosti nič', () => {
    const izby = konfig05({ podlaha: [podlaha05('p1', 'laminat', IZBY)] })
    expect(odporucaniaKroku(z(izby), krok('doplnky')).map((o) => [o.tlacidlo, n(o.odhad), o.oznam])).toEqual([['Pridať všetky tri', '420,12 €', 'Pridané: Podložka pod podlahu, Soklové lišty a Prechodové lišty']])
    const komb = konfig05({ podlaha: [podlaha05('p1', 'laminat', IZBY), podlaha05('p2', 'vinyl', ['m2', 'm7'])] })
    expect(odporucaniaKroku(z(komb), krok('doplnky')).map((o) => n(o.odhad))).toEqual(['545,69 €'])
    expect(odporucaniaKroku(z(konfig05({ podlaha: [podlaha05('p1', 'laminat', [])] })), krok('doplnky'))).toEqual([])
  })
})

describe('rozpočet naživo po sekciách bez zlučovania, „odkiaľ“, ✕ hlavnej súčasti', () => {
  it('jedna sekcia „Materiál“ (2 099,29 €), riadky v poradí generátora s „odkiaľ“; hlavná súčasť nie je „súčasť“', () => {
    const k = poKliku(kombinacia())
    expect(k.vm.predaj.zaokruhlene).toBe('2099.29')
    const zr = zoznamRozpoctu(DEF, k.gen, k.modul.polozky, k.vm, { sekcie: k.modul.sekcie, konfig: k.konfig })
    expect(zr.kroky.map((s) => [s.nazov, n(s.suma)])).toEqual([['Materiál', '2 099,29 €']])
    expect(zr.kroky[0]!.riadky.map((r) => [r.predmet, n(r.mnozstvo), r.odkial && n(r.odkial), r.sucast])).toEqual([
      ['Podlaha laminátová HOME Classic, klik sys. – Obývačka, Spálňa, Detská izba', '48,55 m²', '46,24 m² + 5 %', false],
      ['Podlaha vinylová SPC, klik sys. – Kuchyňa, Chodba', '17,35 m²', '16,52 m² + 5 %', false],
      ['Podložka Silenzio Duo', '4 bal', '1 bal na 15 m²', false],
      ['Soklová lišta', '28 ks', 'obvod 64,00 m + 5 %, lišta má 2,4 m', false],
      ['Lišta prechodová', '4 ks', 'návrh', false],
    ])
    // bez kontextu (skok „bez ceny“) po krokoch; 01 – 04 bez zmeny strážia ich testy pohľadu
    expect(zoznamRozpoctu(DEF, k.gen, k.modul.polozky, k.vm).kroky.map((s) => s.nazov)).toEqual(['Podlaha', 'Podložka a lišty'])
    const upr = poKliku(kombinacia({ prechod: { vlastne: '5' } }))
    expect(odkialRiadku(DEF, upr.gen, { vyskyt: 'd3', dlazdica: 'prechod', sucast: null })).toBe('zadané')
    expect(odkialRiadku(DEF, upr.gen, { vyskyt: 'neni', dlazdica: 'prechod', sucast: null })).toBeNull()
    expect(odkialRiadku(DEF, upr.gen, { vyskyt: 'd1', dlazdica: 'podlozka', sucast: 'neni' })).toBeNull()
    // ✕ podložky v rozpočte odoberie celú dlaždicu (definícia ide do `odoberRiadok`)
    const o = odoberRiadok(k.konfig, 'd1:podlozka', undefined, DEF)
    expect([o.dlazdica, o.sucast, o.konfig.dlazdice.podlozka?.zapnuta]).toEqual(['podlozka', 'podlozka', false])
  })

  it('kroky „1 · 1 054 €“ a „3 · 420 €“ po štarte Laminát do izieb (1 474,05 €)', () => {
    const k = poKliku(rychlyStart(kontext(), prazdnyKonfig05(), 'izby'))
    expect(k.vm.predaj.zaokruhlene).toBe('1474.05')
    expect([n(k.suhrny.kroky.podlaha!.text), n(k.suhrny.kroky.doplnky!.text)]).toEqual(['1 · 1 054 €', '3 · 420 €'])
  })
})

describe('háčik `uprav` – blok karty sa otvorí tým istým stavom ako klik', () => {
  it('dlaždica s kartami: krok, otvoriť výskyt a posunúť blok; `rozbalit: false` neotvára', () => {
    expect(ukazanieZmeny(DEF, prazdnyKonfig05(), { dlazdica: 'podlaha', vyskyt: 'p1' })).toEqual({ krok: 0, otvorit: 'p1', mriezka: false, blok: 'p1' })
    expect(ukazanieZmeny(DEF, prazdnyKonfig05(), { dlazdica: 'podlaha', vyskyt: 'p1', rozbalit: false }).otvorit).toBeUndefined()
    expect(ukazanieZmeny(DEF, prazdnyKonfig05(), { dlazdica: 'sokel', vyskyt: 'd2' })).toEqual({ krok: 1, otvorit: 'd2', mriezka: false })
  })
})
