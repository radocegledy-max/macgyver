/**
 * Veci konfigurátora 03 v agentovi (kolo k14 B3, docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §8): pravidlo bez AI „pridaj 4
 * radiátory“ / „pridaj umývadlo do kúpeľne“ (`pridajZPrikazu`), AI `pridajPrace` s vecami (miestnosti = kde, kusy =
 * počet v každej, „navrh“), výskyt veci slovami (`popisVyskytu`) a karta návrhu s kusmi do existujúceho výskytu
 * (`praceNavrhu`). Nič sa nepočíta mimo enginu – sumy z generátora nad uloženými voľbami.
 */
import { describe, expect, it } from 'vitest'
import { generujModul } from '@/lib/kalkulacia/konfigurator'
import { NB } from '@/lib/kalkulacia/format'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { DefiniciaKonfiguratora, KonfigModulu } from '@/lib/kalkulacia/konfigurator/typy'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { definicia01, idVyskytov, miestnostiVzoru, prazdnyKonfig } from '@/lib/testy/konfigurator'
import { DEFINICIA_03_ID, definicia03, konfig03, prazdnyKonfig03, rozpocet03, vec, vstup03 } from '@/lib/testy/zdravotechnika'
import { vetyVeci } from '@/lib/agent/texty'
import { aplikujDavku } from '@/lib/operacie'
import type { KontextAkcie } from './akcie'
import { ChybaPrace, dlazdicePrikazu, popisVyskytu, praceNavrhu, pridajPrace, pridajZPrikazu } from './prace'
import { overGenerovaneRiadky } from './overenie'
import { operacieKonfiguratora } from './zosuladenie'

const DEF = definicia03()
const M = miestnostiVzoru()
const k = (x: Partial<KontextAkcie> = {}): KontextAkcie => ({ definicia: DEF, miestnosti: M, vypocet: V, noveId: idVyskytov('n'), ...x })
const t = (x: string) => x.replaceAll(NB, ' ')
const rozm = (c: KonfigModulu, id: string) => c.dlazdice[id]?.vyskyty.map((v) => v.rozmiestnenie)
const chyba = (f: () => unknown) => {
  try {
    f()
  } catch (e) {
    if (e instanceof ChybaPrace) return e.message
    throw e
  }
  throw new Error('čakala sa ChybaPrace')
}
/** Predaj modulu 03 z enginu (riadky z generátora nad voľbami). */
function predaj(konfig: KonfigModulu, miestnosti = M): string {
  const r = rozpocet03(null, miestnosti)
  const ops = operacieKonfiguratora(r, { [DEFINICIA_03_ID]: DEF }, { modul: 'zdravotechnika', konfig }, idVyskytov('r'))
  const a = aplikujDavku(r, ops)
  if (!a.ok) throw new Error(a.chyba.dovod)
  return vypocitajZakazku(a.rozpocet).moduly.zdravotechnika?.predaj.zaokruhlene ?? '0.00'
}
const dlazdice = dlazdicePrikazu(DEF, prazdnyKonfig03())
const vety = (v: ReturnType<typeof pridajZPrikazu>, r: Parameters<typeof vetyVeci>[1] = { uzZapnute: [], nenajdene: [], nejasne: [] }) => {
  const x = vetyVeci(v, r, dlazdice, M, 'Inde')
  return [x.hlavna, ...x.dalsie].map(t)
}

describe('dlaždice pre pravidlo príkazu – veci a kusové dlaždice', () => {
  it('vec má návrh (text čipu), kusová dlaždica značku kusy; ostatné bez zmeny tvaru', () => {
    expect(dlazdice.find((d) => d.id === 'radiator')).toEqual({ id: 'radiator', nazov: 'Radiátor', krok: 'Kúrenie', zapnuta: false, vec: { navrh: 'Do každej miestnosti s oknom' } })
    expect(dlazdice.find((d) => d.id === 'wc')).toEqual({ id: 'wc', nazov: 'WC závesné', krok: 'Kúpeľňa a WC', zapnuta: false, vec: { navrh: null } })
    expect(dlazdice.find((d) => d.id === 'merace')).toEqual({ id: 'merace', nazov: 'Presun meračov', krok: 'Rozvody', zapnuta: false, kusy: true })
    expect(dlazdice.find((d) => d.id === 'rozvody')).toEqual({ id: 'rozvody', nazov: 'Nové rozvody vody a kanalizácie', krok: 'Rozvody', zapnuta: false })
  })
})

describe('pravidlo „pridaj …“ s počtom a miestnosťou (pridajZPrikazu)', () => {
  it('„pridaj 4 radiátory“: návrh má presne 4 miestnosti s oknom → po jednom; veta povie kam; suma z enginu', () => {
    const v = pridajZPrikazu(k(), prazdnyKonfig03(), { zapnut: [], kusy: [{ id: 'radiator', pocet: 4, miestnosti: null }] })
    expect(rozm(v.konfig, 'radiator')).toEqual([{ miestnosti: { m1: '1', m2: '1', m3: '1', m4: '1' }, inde: '0' }])
    expect(v.veci).toMatchObject([{ id: 'radiator', novy: true, spolu: '4', pridane: [{ kod: 'm1', kusy: '1' }, { kod: 'm2', kusy: '1' }, { kod: 'm3', kusy: '1' }, { kod: 'm4', kusy: '1' }] }])
    expect(v.ukaz).toEqual({ dlazdica: 'radiator', vyskyt: v.veci[0]!.vyskyt })
    expect(vety(v)).toEqual(['Pridané: Radiátor – Obývačka, Kuchyňa, Spálňa, Detská izba.', 'Predvolené voľby ostali: Čo sa s ním robí – výmena za nový, Radiátor – doskový typ 21, 600 × 1600. Zmeníte ich v konfigurátore.'])
    expect(predaj(v.konfig)).toBe('1411.52')
  })

  it('počet, ktorý nesedí s návrhom, ide na predvolené miesto; počet do miestností rovnako do každej, inak veta', () => {
    const tri = pridajZPrikazu(k(), prazdnyKonfig03(), { zapnut: [], kusy: [{ id: 'radiator', pocet: 3, miestnosti: null }] })
    expect(rozm(tri.konfig, 'radiator')).toEqual([{ miestnosti: { m1: '3' }, inde: '0' }])
    expect(vety(tri)[0]).toBe('Pridané: Radiátor – Obývačka 3×.')
    const styri = pridajZPrikazu(k(), prazdnyKonfig03(), { zapnut: [], kusy: [{ id: 'radiator', pocet: 4, miestnosti: ['m3', 'm1'] }] })
    expect(rozm(styri.konfig, 'radiator')).toEqual([{ miestnosti: { m1: '2', m3: '2' }, inde: '0' }])
    expect(vety(styri)[0]).toBe('Pridané: Radiátor – Obývačka 2×, Spálňa 2×.')
    const nerozdelene = pridajZPrikazu(k(), prazdnyKonfig03(), { zapnut: [], kusy: [{ id: 'radiator', pocet: 3, miestnosti: ['m1', 'm3'] }] })
    expect(nerozdelene.konfig).toEqual(prazdnyKonfig03())
    expect(vety(nerozdelene)).toEqual(['3 kusy „Radiátor“ neviem rovnako rozdeliť do 2 miestností – napíšte počet pre každú miestnosť zvlášť.'])
    // návrh a „všetky miestnosti“ z koncovky
    const navrh = pridajZPrikazu(k(), prazdnyKonfig03(), { zapnut: [], kusy: [{ id: 'radiator', pocet: 8, miestnosti: 'navrh' }] })
    expect(rozm(navrh.konfig, 'radiator')).toEqual([{ miestnosti: { m1: '2', m2: '2', m3: '2', m4: '2' }, inde: '0' }])
    const vsetky = pridajZPrikazu(k(), prazdnyKonfig03(), { zapnut: [], kusy: [{ id: 'radiator', pocet: null, miestnosti: 'vsetky' }] })
    expect(Object.keys(rozm(vsetky.konfig, 'radiator')![0]!.miestnosti)).toEqual(['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7'])
    // vec bez návrhu: „do každej miestnosti s oknom“ nemá kam ísť – veta
    const bez = pridajZPrikazu(k(), prazdnyKonfig03(), { zapnut: [], kusy: [{ id: 'wc', pocet: null, miestnosti: 'navrh' }] })
    expect(vety(bez)).toEqual(['„WC závesné“: v zákazke nie je miestnosť pre návrh – napíšte, do ktorej miestnosti.'])
  })

  it('„pridaj umývadlo do kúpeľne“, „pridaj wc“ zapnutej veci pridá kus (spolu 2 ks); kusová dlaždica s počtom', () => {
    const u = pridajZPrikazu(k(), prazdnyKonfig03(), { zapnut: [], kusy: [{ id: 'umyvadlo', pocet: null, miestnosti: ['m5'] }] })
    expect(rozm(u.konfig, 'umyvadlo')).toEqual([{ miestnosti: { m5: '1' }, inde: '0' }])
    expect(vety(u)).toEqual(['Pridané: Umývadlo – Kúpeľňa.', 'Predvolené voľby ostali: Batéria – stojanková. Zmeníte ich v konfigurátore.'])
    const wc = konfig03({ wc: [vec('w1', { m6: 1 })] })
    const druhy = pridajZPrikazu(k(), wc, { zapnut: [], kusy: [{ id: 'wc', pocet: null, miestnosti: null }] })
    expect(rozm(druhy.konfig, 'wc')).toEqual([{ miestnosti: { m6: '2' }, inde: '0' }])
    expect(druhy.veci).toMatchObject([{ novy: false, spolu: '2' }])
    expect(vety(druhy)).toEqual(['Pridané: WC závesné – WC (spolu 2 ks).'])
    expect(predaj(druhy.konfig)).toBe('283.14')
    // „spolu“ = kusy veci v zákazke cez všetky výskyty (Kúpeľňa 1 ks + druhý výskyt „Inde“ 1 ks → po pridaní 3 ks)
    const dve = konfig03({ umyvadlo: [vec('u1', { m5: 1 }), vec('u2', {}, 1, { parametre: { bat: 'podom' } })] })
    const tretie = pridajZPrikazu(k(), dve, { zapnut: [], kusy: [{ id: 'umyvadlo', pocet: null, miestnosti: ['m5'] }] })
    expect(tretie.veci).toMatchObject([{ vyskyt: 'u1', novy: false, spolu: '3' }])
    expect(vety(tretie)).toEqual(['Pridané: Umývadlo – Kúpeľňa (spolu 3 ks).'])
    // kusová dlaždica (Presun meračov) s počtom: zapne ako klik a nastaví kusy; s ňou aj práca bez počtu
    const m = pridajZPrikazu(k(), prazdnyKonfig03(), { zapnut: ['pomocny'], kusy: [{ id: 'merace', pocet: 2, miestnosti: null }] })
    expect(m.konfig.dlazdice.merace?.vyskyty).toMatchObject([{ kusy: '2' }])
    expect(m.zapnute).toEqual(['pomocny', 'merace'])
    expect(vety(m)).toEqual(['Pridané práce: Pomocný materiál (Na záver) a Presun meračov (Rozvody) · 2 ks.'])
    // zapnutú kusovú pravidlo nemení (rozpoznanie ju dá medzi už zapnuté)
    expect(pridajZPrikazu(k(), m.konfig, { zapnut: [], kusy: [{ id: 'merace', pocet: 5, miestnosti: null }] }).konfig).toBe(m.konfig)
  })

  it('01: „pridaj 3 parapety“ – kusová dlaždica s počtom (všeobecné, bez vetvy podľa konfigurátora)', () => {
    const d01 = definicia01()
    const v = pridajZPrikazu({ definicia: d01, miestnosti: M, vypocet: V, noveId: idVyskytov('p') }, prazdnyKonfig(), { zapnut: [], kusy: [{ id: 'parapety', pocet: 3, miestnosti: null }] })
    expect(v.konfig.dlazdice.parapety?.vyskyty).toMatchObject([{ kusy: '3' }])
    const x = vetyVeci(v, { uzZapnute: [], nenajdene: [], nejasne: [] }, dlazdicePrikazu(d01, prazdnyKonfig()), M, 'Inde')
    expect(t(x.hlavna)).toMatch(/^Pridaná práca: Parapety \([^)]+\) · 3 ks\.$/)
  })

  it('zákazka bez miestností: kus ide pod „Inde“; viac vecí naraz = jedna zmena, predvolené voľby s názvom', () => {
    const v = pridajZPrikazu(k({ miestnosti: [] }), prazdnyKonfig03(), {
      zapnut: [],
      kusy: [
        { id: 'wc', pocet: null, miestnosti: null },
        { id: 'umyvadlo', pocet: 2, miestnosti: null },
      ],
    })
    expect(rozm(v.konfig, 'wc')).toEqual([{ miestnosti: {}, inde: '1' }])
    expect(rozm(v.konfig, 'umyvadlo')).toEqual([{ miestnosti: {}, inde: '2' }])
    expect(vety(v)).toEqual(['Pridané: WC závesné – Inde; Umývadlo – Inde 2×.', 'Predvolené voľby ostali: Umývadlo: Batéria – stojanková. Zmeníte ich v konfigurátore.'])
    expect(predaj(v.konfig, [])).toBe('349.25')
  })

  it('vety: už zapnuté, nepoužitý počet, nenájdené a nejasné časti; bez zmeny „Nič sa nezmenilo.“', () => {
    const v = pridajZPrikazu(k(), prazdnyKonfig03(), { zapnut: [], kusy: [] })
    expect(v.konfig).toEqual(prazdnyKonfig03())
    expect(vety(v, { uzZapnute: ['merace'], nenajdene: ['xyz'], nejasne: [{ cast: 'ventil', ids: ['wc', 'drez'] }], pocetNepouzity: [{ id: 'merace', dovod: 'zapnuta' }, { id: 'pomocny', dovod: 'nieKusy' }] })).toEqual([
      'Už je v zákazke: Presun meračov (Rozvody).',
      'Počet pri „Presun meračov“ som nezmenil – zmeníte ho v konfigurátore.',
      'Počet pri „Pomocný materiál“ som nepoužil – množstvo sa tam ráta inak než na kusy.',
      'Nenašiel som: „xyz“.',
      'Pri „ventil“ neviem, ktorú prácu myslíte: WC závesné alebo Drez – napíšte celý názov.',
    ])
    expect(vety(v)).toEqual(['Nič sa nezmenilo.'])
  })
})

describe('AI navrhni_prace s vecami (pridajPrace)', () => {
  it('miestnosti = kde, kusy = počet v každej, „navrh“; voľby z ponuky; nové výskyty prejdú strážcom', () => {
    const v = pridajPrace(k(), prazdnyKonfig03(), [
      { dlazdica: 'radiator', miestnosti: 'navrh', volby: { co: 'zlozit' } },
      { dlazdica: 'wc', miestnosti: ['WC'] },
      { dlazdica: 'umyvadlo', miestnosti: ['Kúpeľňa'], kusy: '2', volby: { bat: 'Podomietková' } },
      { dlazdica: 'pracka', sucasti: { rv: true } },
    ])
    expect(rozm(v.konfig, 'radiator')).toEqual([{ miestnosti: { m1: '1', m2: '1', m3: '1', m4: '1' }, inde: '0' }])
    expect(v.konfig.dlazdice.radiator?.vyskyty[0]?.parametre).toMatchObject({ co: 'zlozit' })
    expect(rozm(v.konfig, 'wc')).toEqual([{ miestnosti: { m6: '1' }, inde: '0' }])
    expect(v.konfig.dlazdice.umyvadlo?.vyskyty).toMatchObject([{ parametre: { bat: 'podom' }, rozmiestnenie: { miestnosti: { m5: '2' }, inde: '0' } }])
    // čip „Ešte sa hodí“ s rovnakým textom zapne oba riadky (montáž ventilu aj ventil) – ako klik
    expect(v.konfig.dlazdice.pracka?.vyskyty[0]?.sucasti).toEqual({ rvMont: { zapnuta: true }, rv: { zapnuta: true } })
    expect(v.pridane.map((p) => [p.dlazdica, p.krok, p.novy, p.kusy])).toEqual([
      ['radiator', 'Kúrenie', true, [{ kod: 'm1', kusy: '1' }, { kod: 'm2', kusy: '1' }, { kod: 'm3', kusy: '1' }, { kod: 'm4', kusy: '1' }]],
      ['wc', 'Kúpeľňa a WC', true, [{ kod: 'm6', kusy: '1' }]],
      ['umyvadlo', 'Kúpeľňa a WC', true, [{ kod: 'm5', kusy: '2' }]],
      ['pracka', 'Kúpeľňa a WC', true, [{ kod: 'm5', kusy: '1' }]],
    ])
    // zložiť a vrátiť: typ radiátora sa neuplatní (nepovie sa); ostatné nepovedané voľby
    expect(v.ponechane).toEqual([])
    // 4 × 93,50 + 141,57 + 2 × 111,10 + 55,00 + 12,87 = 805,64
    expect(predaj(v.konfig)).toBe('805.64')
    const r = rozpocet03(null)
    const ops = operacieKonfiguratora(r, { [DEFINICIA_03_ID]: DEF }, { modul: 'zdravotechnika', konfig: v.konfig }, idVyskytov('g'))
    const a = aplikujDavku(r, ops)
    expect(a.ok).toBe(true)
    if (a.ok) expect(overGenerovaneRiadky(r, a.rozpocet, { [DEFINICIA_03_ID]: DEF }, { zdravotechnika: DEFINICIA_03_ID })).toBeNull()
  })

  it('zapnutá vec s rovnakými voľbami dostane kusy; s opakovaním a inou voľbou nový výskyt (ďalšie miesto); bez opakovania chyba', () => {
    const umyvadlo = konfig03({ umyvadlo: [vec('u1', { m5: 1 })] })
    const rovnake = pridajPrace(k(), umyvadlo, [{ dlazdica: 'umyvadlo', volby: { bat: 'stoj' } }])
    expect(rozm(rovnake.konfig, 'umyvadlo')).toEqual([{ miestnosti: { m5: '2' }, inde: '0' }])
    expect(rovnake.pridane).toMatchObject([{ vyskyt: 'u1', novy: false, kusy: [{ kod: 'm5', kusy: '1' }] }])
    // podomietková = ďalší výskyt; prvý kus do miestnosti, kde umývadlo ešte nie je (WC)
    const ine = pridajPrace(k(), umyvadlo, [{ dlazdica: 'umyvadlo', volby: { bat: 'podom' } }])
    expect(ine.konfig.dlazdice.umyvadlo?.vyskyty.map((x) => [x.parametre.bat ?? 'stoj', x.rozmiestnenie])).toEqual([
      ['stoj', { miestnosti: { m5: '1' }, inde: '0' }],
      ['podom', { miestnosti: { m6: '1' }, inde: '0' }],
    ])
    // vec bez opakovania s inou voľbou (radiátor bez „+ Pridať ďalší“): chyba, nič sa nemení
    const jeden: DefiniciaKonfiguratora = { ...DEF, kroky: DEF.kroky.map((x) => ({ ...x, dlazdice: x.dlazdice.map((d) => (d.id === 'radiator' ? { ...d, opakovanie: null } : d)) })) }
    const rad = konfig03({ radiator: [vec('r1', { m1: 1 })] })
    expect(t(chyba(() => pridajPrace(k({ definicia: jeden }), rad, [{ dlazdica: 'radiator', volby: { co: 'zlozit' } }])))).toBe(
      '„Radiátor“ už v zákazke je s inou voľbou (Radiátor – Obývačka · 1 ks · výmena za nový) a ďalší výskyt mať nemôže – kusy s inou voľbou agent nepridá; zmenu treba spraviť v konfigurátore.',
    )
    expect(pridajPrace(k({ definicia: jeden }), rad, [{ dlazdica: 'radiator', miestnosti: ['Spálňa'] }]).konfig.dlazdice.radiator?.vyskyty[0]?.rozmiestnenie).toEqual({ miestnosti: { m1: '1', m3: '1' }, inde: '0' })
    // súčasti existujúceho výskytu sa nemenia (iba kusy)
    const pracka = konfig03({ pracka: [vec('p1', { m5: 1 })] })
    expect(chyba(() => pridajPrace(k(), pracka, [{ dlazdica: 'pracka', sucasti: { rv: true } }]))).toMatch(/kusy sa pridajú k nemu; zapnutie riadku „Rohový ventil“ treba spraviť v konfigurátore/)
    expect(pridajPrace(k(), pracka, [{ dlazdica: 'pracka', sucasti: { rv: false } }]).konfig.dlazdice.pracka?.vyskyty[0]?.sucasti).toEqual({})
  })

  it('nič nehádať: rozmer, množstvo, necelé kusy, návrh bez miestnosti, neznáma miestnosť, voľba ktorá sa neuplatní', () => {
    const c = prazdnyKonfig03()
    expect(chyba(() => pridajPrace(k(), c, [{ dlazdica: 'wc', rozmer: { dlzka: '2' } }]))).toMatch(/nemá rozmer – ráta sa na kusy po miestnostiach/)
    expect(chyba(() => pridajPrace(k(), c, [{ dlazdica: 'wc', mnozstvo: '2' }]))).toMatch(/namiesto množstva zadaj miestnosti a kusy/)
    expect(chyba(() => pridajPrace(k(), c, [{ dlazdica: 'wc', kusy: '1.5' }]))).toBe('Kusy „WC závesné“ musia byť celé číslo (počet v každej miestnosti).')
    expect(chyba(() => pridajPrace(k(), c, [{ dlazdica: 'wc', miestnosti: 'navrh' }]))).toBe('„WC závesné“ nemá návrh miestností – zadaj miestnosti (kódy alebo názvy).')
    expect(chyba(() => pridajPrace(k({ miestnosti: M.filter((m) => m.okna === 0) }), c, [{ dlazdica: 'radiator', miestnosti: 'navrh' }]))).toBe(
      'Pri „Radiátor“ návrh „Do každej miestnosti s oknom“ v tejto zákazke nemá žiadnu miestnosť – zadaj miestnosti (kódy alebo názvy).',
    )
    expect(chyba(() => pridajPrace(k(), c, [{ dlazdica: 'wc', miestnosti: ['Terasa'] }]))).toMatch(/Miestnosť „Terasa“ v zákazke nie je/)
    expect(chyba(() => pridajPrace(k(), c, [{ dlazdica: 'radiator', volby: { co: 'zlozit', typ: 'klient' } }]))).toBe(
      'Pri „Radiátor“ sa „Radiátor“ uplatní iba pri inej voľbe (nie (Čo sa s ním robí = Zložiť a vrátiť späť)) – takto by nič nezmenil.',
    )
    expect(chyba(() => pridajPrace(k(), c, [{ dlazdica: 'umyvadlo', volby: { bat: 'zlatá' } }]))).toMatch(/nemá voľbu „zlatá“\. Na výber: stoj \(Stojanková\)/)
    // „navrh“ pri dlaždici, ktorá nie je vec
    expect(chyba(() => pridajPrace(k(), c, [{ dlazdica: 'merace', miestnosti: 'navrh' }]))).toBe('„Presun meračov“ nemá návrh miestností – zadaj miestnosti (kódy alebo názvy).')
  })
})

describe('výskyt veci slovami a karta návrhu', () => {
  it('„Radiátor – Obývačka, Kuchyňa a 2 ďalšie · 4 ks · výmena za nový“, „Kúpeľňa 2×“, „Inde“, celý byt', () => {
    const c = konfig03({ radiator: [vec('r1', { m1: 1, m2: 1, m3: 1, m4: 1 })], umyvadlo: [vec('u1', { m5: 2 }, 1, { parametre: { bat: 'podom' } })], wc: [vec('w1', {}, 1)] })
    expect(t(popisVyskytu(DEF, c, 'radiator', c.dlazdice.radiator!.vyskyty[0]!, M))).toBe('Radiátor – Obývačka, Kuchyňa a 2 ďalšie · 4 ks · výmena za nový')
    expect(t(popisVyskytu(DEF, c, 'umyvadlo', c.dlazdice.umyvadlo!.vyskyty[0]!, M))).toBe('Umývadlo – Kúpeľňa 2×, Inde · 3 ks · podomietková batéria')
    expect(t(popisVyskytu(DEF, c, 'wc', c.dlazdice.wc!.vyskyty[0]!, M))).toBe('WC závesné – Inde · 1 ks')
    const vsade = vec('r2', Object.fromEntries(M.map((m) => [m.kod, 1])))
    expect(t(popisVyskytu(DEF, c, 'radiator', vsade, M))).toBe('Radiátor – celý byt · 7 ks · výmena za nový')
  })

  it('karta návrhu: nová vec slovami, kusy do existujúceho výskytu „+1 ks“; generované riadky z enginu', () => {
    const pred = konfig03({ wc: [vec('w1', { m6: 1 })] })
    const r = rozpocet03(pred)
    const po = pridajPrace(k(), pred, [{ dlazdica: 'wc', miestnosti: ['Kúpeľňa'] }, { dlazdica: 'radiator', miestnosti: 'navrh' }]).konfig
    const ops = operacieKonfiguratora(r, { [DEFINICIA_03_ID]: DEF }, { modul: 'zdravotechnika', konfig: po }, idVyskytov('p'))
    expect(praceNavrhu(r, { [DEFINICIA_03_ID]: DEF }, ops).prace.map(t)).toEqual(['WC závesné – Kúpeľňa · +1 ks', 'Radiátor – Obývačka, Kuchyňa a 2 ďalšie · 4 ks · výmena za nový'])
    expect(generujModul(vstup03(po)).chyby).toEqual([])
  })
})
