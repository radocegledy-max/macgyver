/**
 * Konfigurátor 03 Zdravotechnika nad jadrom (docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §2.4, §4): pravidlá `overDefiniciu`,
 * akcie nad kusmi (pridaj / uber kus, posledný kus vypne dlaždicu, návrh, zlúčenie zaniknutých, „pridaj …“), rýchly
 * štart iba pridáva, vlastná položka veci, snímka cien všetkých súčastí, zosúladenie, strážca a zmena miestností.
 */
import { describe, expect, it } from 'vitest'
import { generujModul } from '@/lib/kalkulacia/konfigurator'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { DefiniciaKonfiguratora, Dlazdica, KonfigModulu, Odporucanie } from '@/lib/kalkulacia/konfigurator/typy'
import { najdiDlazdicu } from '@/lib/kalkulacia/konfigurator/volby'
import { aplikujDavku, type Operacia } from '@/lib/operacie'
import { definicia01, idVyskytov, miestnostiVzoru } from '@/lib/testy/konfigurator'
import { definicia02 } from '@/lib/testy/material'
import { DEFINICIA_03_ID, definicia03, idKatalogu03, konfig03, prazdnyKonfig03, rozpocet03, snimka03, vec, vstup03 } from '@/lib/testy/zdravotechnika'
import {
  jeZlozita,
  pridajKus,
  pridajKusy,
  pridajVlastnuPracu,
  rozmiestniPodlaNavrhu,
  rychlyStart,
  uberKus,
  type KontextAkcie,
} from './akcie'
import { overDefiniciu } from './definicia'
import { overGenerovaneRiadky } from './overenie'
import { operacieKonfiguratora, pouziteKatalogy, zosuladModul } from './zosuladenie'

const def = definicia03()
const M = miestnostiVzoru()
const kopia = (): DefiniciaKonfiguratora => structuredClone(def)
const dl = (d: DefiniciaKonfiguratora, id: string) => najdiDlazdicu(d, id) as Dlazdica
const chyby = (d: unknown, zdroje?: Record<string, DefiniciaKonfiguratora>) => {
  const v = overDefiniciu(d, zdroje ? { zdroje } : {})
  return v.ok ? [] : v.chyby.map((c) => c.sprava)
}
const k = (x: Partial<KontextAkcie> = {}): KontextAkcie => ({ definicia: def, miestnosti: M, vypocet: V, noveId: idVyskytov('n'), ...x })
const rozm = (konfig: KonfigModulu, id: string) => konfig.dlazdice[id]?.vyskyty.map((v) => v.rozmiestnenie)

describe('overDefiniciu – definícia 03 a pravidlá §2.4', () => {
  it('definícia 03 prejde sama aj s aktívnymi definíciami 01 a 02; odporúčanie overí dlaždice 01', () => {
    const v = overDefiniciu(def, { zdroje: { 'stavba-praca': definicia01(), 'stavba-material': definicia02() } })
    expect(v.ok).toBe(true)
    if (v.ok) expect(v.definicia).toEqual(def)
    expect(chyby(def)).toEqual([])
    expect(chyby(def, {})).toEqual(['Konfigurátor „stavba-praca“ nemá dlaždice – odporúčanie by sa neukázalo.'])
    const bezMalby = structuredClone(definicia01())
    bezMalby.kroky = bezMalby.kroky.map((kr) => ({ ...kr, dlazdice: kr.dlazdice.filter((x) => x.id !== 'malba') }))
    expect(chyby(def, { 'stavba-praca': bezMalby })).toEqual(['Podmienka odkazuje na neznámu dlaždicu „malba“ v konfigurátore „stavba-praca“.'])
    const naSeba = kopia()
    ;(naSeba.kroky[3]!.odporucania[0] as Odporucanie).zKonfiguratora = { modul: 'zdravotechnika', podmienka: { krok: 'nie' } }
    expect(chyby(naSeba)).toEqual(['Odporúčanie z iného konfigurátora musí odkazovať na iný konfigurátor.'])
    const zlyKrok = kopia()
    ;(zlyKrok.kroky[3]!.odporucania[0] as Odporucanie).zKonfiguratora = { modul: 'stavba-praca', podmienka: { nie: { krok: 'nie' } } }
    expect(chyby(zlyKrok, { 'stavba-praca': definicia01() })).toEqual(['Podmienka odkazuje na neznámy krok „nie“ v konfigurátore „stavba-praca“.'])
  })

  it('kusy po miestnostiach: bez skupiny miestností a odpočtov, kritériá miesta bez duplicít', () => {
    const d = kopia()
    const wc = dl(d, 'wc')
    wc.skupinaMiestnosti = 'podlaha'
    wc.odpocty = [{ ak: null, clen: 'x', odcitaj: { dlazdica: 'wc', ak: null, cleny: ['x'] }, popis: 'x' }]
    wc.mnozstvo = { druh: 'kusyVMiestnostiach', predvolene: [{ okno: true }, { okno: true }, { kazda: true }, { kazda: true }, { znacka: 'wc' }] }
    expect(chyby(d)).toEqual(
      expect.arrayContaining([
        'Kusy po miestnostiach nemajú skupinu miestností.',
        'Kusy po miestnostiach nemajú odpočty.',
        'Miesto prvého kusu „miestnosť s oknom“ je v definícii dvakrát.',
        'Miesto prvého kusu „ktorákoľvek miestnosť“ je v definícii dvakrát.',
      ]),
    )
    expect(chyby({ ...kopia(), kroky: [{ ...def.kroky[0]!, dlazdice: [{ ...dl(def, 'wc'), mnozstvo: { druh: 'kusyVMiestnostiach', predvolene: [{ okno: false }] } }] }] })).toEqual(['Neplatná podoba hodnoty.'])
  })

  it('bez hlavného riadku: cena žiadna, aspoň jedna súčasť, nie pri materiáli k práci; id v tvare kľúča položky', () => {
    const d = kopia()
    dl(d, 'wc').cena = { druh: 'katalog', katalog: idKatalogu03('Ventil rohový') }
    dl(d, 'sprcha').sucasti = []
    dl(d, 'vana').id = `k-${idKatalogu03('Montáž vane')}`
    expect(chyby(d)).toEqual([
      'Dlaždica bez hlavného riadku nemá cenu hlavného riadku – ceny majú súčasti.',
      'Dlaždica bez hlavného riadku potrebuje aspoň jednu súčasť.',
      `Id dlaždice „k-${idKatalogu03('Montáž vane')}“ má tvar kľúča ceny položky cenníka – zvoľte iné.`,
    ])
    const d2 = structuredClone(definicia02())
    dl(d2, 'matSilikon').bezHlavnehoRiadku = true
    expect(chyby(d2)).toEqual(['Materiál k práci hlavný riadok nemá – voľba „bez hlavného riadku“ k nemu nepatrí.'])
  })

  it('súčasť iba pri voľbe: podmienka nad parametrami vlastnej dlaždice; cena podľa voľby bez položky pri voľbách', () => {
    const d = kopia()
    dl(d, 'umyvadlo').sucasti[1]!.podmienka = { parameter: 'bat', je: ['nie'] }
    dl(d, 'umyvadlo').sucasti[2]!.podmienka = { parameter: 'farba', zapnuty: true }
    ;(dl(d, 'radiator').parametre[1] as Extract<Dlazdica['parametre'][number], { typ: 'cena' }>).volby[0]!.katalog = idKatalogu03('Ventil rohový')
    expect(chyby(d)).toEqual([
      'Parameter „Batéria“ nemá voľbu „nie“.',
      'Podmienka odkazuje na neznámy parameter „farba“ dlaždice „Umývadlo“.',
      'Voľby parametra „Radiátor“ nemajú mať položku cenníka – cenu nesie súčasť „Radiátor“.',
    ])
  })

  it('kusy dlaždíc so značkou: značku má iná dlaždica, nie sama (kruh), označené sa rátajú na kusy', () => {
    const kruh = kopia()
    dl(kruh, 'rozvody').znacky = ['pripojenie']
    expect(chyby(kruh)).toEqual(['Dlaždica „Nové rozvody vody a kanalizácie“ nesmie rátať kusy dlaždíc so svojou vlastnou značkou „pripojenie“.'])
    const nikto = kopia()
    for (const krok of nikto.kroky) for (const x of krok.dlazdice) delete x.znacky
    expect(chyby(nikto)).toEqual(['Značku „pripojenie“ nemá žiadna dlaždica – nie je čo rátať.'])
    const plocha = kopia()
    dl(plocha, 'wc').mnozstvo = { druh: 'rucne', predvolene: '1' }
    expect(chyby(plocha)).toEqual(['Dlaždica „WC závesné“ so značkou „pripojenie“ sa neráta na kusy – počet kusov z nej nevznikne.'])
  })

  it('odporúčanie s výskytom: tá istá dlaždica, voľby parametrov, návrh; výskyt štartu „podľa návrhu“ potrebuje návrh', () => {
    const d = kopia()
    const o = d.kroky[3]!.odporucania[0] as Odporucanie
    o.vyskyt = { dlazdica: 'rebrik', miestnosti: null, parametre: { co: 'zlozit' }, mnozstvo: { druh: 'navrh' } }
    expect(chyby(d)).toEqual([
      'Odporúčanie musí pridávať tú istú dlaždicu, ktorú odporúča.',
      'Dlaždica „Elektrický rebríkový radiátor“ nemá parameter „co“.',
      'Dlaždica „Elektrický rebríkový radiátor“ nemá návrh množstva – „podľa návrhu“ sa nedá použiť.',
    ])
    const s = kopia()
    s.rychleStarty[1]!.vyskyty[0]!.mnozstvo = { druh: 'navrh' }
    o.vyskyt = { dlazdica: 'nie', miestnosti: null, parametre: {}, mnozstvo: null }
    expect(chyby(s)).toEqual(['Dlaždica „WC závesné“ nemá návrh množstva – „podľa návrhu“ sa nedá použiť.'])
    // rýchle štarty 01 „podľa návrhu“ majú návrh (definícia 01 prejde)
    expect(chyby(definicia01())).toEqual([])
  })
})

describe('akcie nad kusmi', () => {
  it('pridaj kus: +1 v miestnosti alebo „Inde“, najprv zlúči zaniknuté miestnosti; neznáma miestnosť a nie vec bez zmeny', () => {
    const konfig = konfig03({ wc: [vec('w', { m6: 1, m9: 2 })] })
    const a = pridajKus(k(), konfig, 'wc', 'w', 'm5')
    expect(rozm(a, 'wc')).toEqual([{ miestnosti: { m5: '1', m6: '1' }, inde: '2' }])
    expect(rozm(pridajKus(k(), a, 'wc', 'w', null), 'wc')).toEqual([{ miestnosti: { m5: '1', m6: '1' }, inde: '3' }])
    expect(rozm(pridajKus(k(), a, 'wc', 'w', 'm6'), 'wc')).toEqual([{ miestnosti: { m5: '1', m6: '2' }, inde: '2' }])
    expect(pridajKus(k(), konfig, 'wc', 'w', 'm99')).toBe(konfig)
    expect(pridajKus(k(), konfig, 'merace', 'w', null)).toBe(konfig)
    const plne = konfig03({ wc: [vec('w', { m6: 9999 })] })
    expect(rozm(pridajKus(k(), plne, 'wc', 'w', 'm6'), 'wc')).toEqual([{ miestnosti: { m6: '9999' }, inde: '0' }])
    // výskyt veci bez rozmiestnenia (skript, AI) dostane prvý kus
    const bez = konfig03({ wc: [{ ...vec('w', {}), rozmiestnenie: undefined }] })
    expect(rozm(pridajKus(k(), bez, 'wc', 'w', null), 'wc')).toEqual([{ miestnosti: {}, inde: '1' }])
  })

  it('uber kus: −1; posledný kus vypne dlaždicu bez ubratia, z viacerých výskytov výskyt odoberie; miesto bez kusu bez zmeny', () => {
    const konfig = konfig03({ umyvadlo: [vec('u1', { m5: 2 }, 1), vec('u2', { m6: 1 })] })
    const a = uberKus(k(), konfig, 'umyvadlo', 'u1', 'm5')
    expect([a.odobrate, rozm(a.konfig, 'umyvadlo')]).toEqual([null, [{ miestnosti: { m5: '1' }, inde: '1' }, { miestnosti: { m6: '1' }, inde: '0' }]])
    const b = uberKus(k(), a.konfig, 'umyvadlo', 'u1', 'm5')
    expect(rozm(b.konfig, 'umyvadlo')?.[0]).toEqual({ miestnosti: {}, inde: '1' })
    expect(uberKus(k(), b.konfig, 'umyvadlo', 'u1', 'm5')).toEqual({ konfig: b.konfig, odobrate: null })
    const c = uberKus(k(), b.konfig, 'umyvadlo', 'u2', 'm6')
    expect(c.odobrate).toBe('vyskyt')
    expect(c.konfig.dlazdice.umyvadlo!.vyskyty.map((v) => v.id)).toEqual(['u1'])
    const posledny = uberKus(k(), c.konfig, 'umyvadlo', 'u1', null)
    expect(posledny.odobrate).toBe('dlazdica')
    expect(posledny.konfig.dlazdice.umyvadlo).toEqual({ zapnuta: false, vyskyty: [vec('u1', {}, 1)] })
    // zaniknutá miestnosť: kusy sa zlúčia do „Inde“, „−“ na „Inde“ uberie
    const zan = uberKus(k(), konfig03({ wc: [vec('w', { m9: 2 })] }), 'wc', 'w', null)
    expect([zan.odobrate, rozm(zan.konfig, 'wc')]).toEqual([null, [{ miestnosti: {}, inde: '1' }]])
    expect(uberKus(k(), konfig, 'umyvadlo', 'nie', null).odobrate).toBeNull()
    expect(uberKus(k(), konfig, 'merace', 'u1', null).konfig).toBe(konfig)
  })

  it('návrh „Do každej miestnosti s oknom“: +1 v miestnostiach návrhu, kde ešte nie je kus v žiadnom výskyte; splnený = bez zmeny', () => {
    const konfig = konfig03({ radiator: [vec('r1', { m1: 1 }), vec('r2', { m3: 1 }, 0, { parametre: { co: 'zlozit' } })] })
    const a = rozmiestniPodlaNavrhu(k(), konfig, 'radiator', 'r1')
    expect(rozm(a, 'radiator')).toEqual([{ miestnosti: { m1: '1', m2: '1', m4: '1' }, inde: '0' }, { miestnosti: { m3: '1' }, inde: '0' }])
    expect(rozmiestniPodlaNavrhu(k(), a, 'radiator', 'r1')).toBe(a)
    expect(rozmiestniPodlaNavrhu(k(), konfig, 'wc', 'r1')).toBe(konfig)
    expect(rozmiestniPodlaNavrhu(k(), konfig, 'nie', 'r1')).toBe(konfig)
  })

  it('pridaj kusy: do miestností, podľa návrhu, do predvoleného miesta; zapnutá vec, ďalší výskyt s inou voľbou, chyby', () => {
    const prazdne = prazdnyKonfig03()
    const a = pridajKusy(k(), prazdne, 'radiator', { kusy: '1', miestnosti: 'navrh' })
    expect(a).toMatchObject({ ok: true, novyVyskyt: true, pridane: [{ kod: 'm1', kusy: '1' }, { kod: 'm2', kusy: '1' }, { kod: 'm3', kusy: '1' }, { kod: 'm4', kusy: '1' }] })
    if (!a.ok) throw new Error('ok')
    expect(rozm(a.konfig, 'radiator')).toEqual([{ miestnosti: { m1: '1', m2: '1', m3: '1', m4: '1' }, inde: '0' }])
    // zapnutá vec bez inej voľby: kusy do existujúceho výskytu (aj predvolené miesto)
    const b = pridajKusy(k(), a.konfig, 'radiator', { kusy: '2' })
    expect(b).toMatchObject({ ok: true, novyVyskyt: false, vyskyt: a.vyskyt, pridane: [{ kod: 'm1', kusy: '2' }] })
    if (!b.ok) throw new Error('ok')
    expect(rozm(b.konfig, 'radiator')).toEqual([{ miestnosti: { m1: '3', m2: '1', m3: '1', m4: '1' }, inde: '0' }])
    // iná voľba + opakovanie = nový výskyt (ďalšia neobsadená miestnosť); vybrané miestnosti v poradí miestností
    const c = pridajKusy(k(), b.konfig, 'radiator', { volby: { co: 'zlozit' } })
    expect(c).toMatchObject({ ok: true, novyVyskyt: true, pridane: [{ kod: 'm5', kusy: '1' }] })
    if (!c.ok) throw new Error('ok')
    expect(c.konfig.dlazdice.radiator!.vyskyty[1]).toMatchObject({ parametre: { co: 'zlozit', typ: 'd21' } })
    const d = pridajKusy(k(), c.konfig, 'radiator', { volby: { co: 'zlozit' }, miestnosti: ['m7', 'm5', 'm7'] })
    expect(d).toMatchObject({ ok: true, novyVyskyt: false, pridane: [{ kod: 'm5', kusy: '1' }, { kod: 'm7', kusy: '1' }] })
    // voľba zhodná s predvolenou hodnotou (výskyt ju nemá zapísanú) – ten istý výskyt
    expect(pridajKusy(k(), a.konfig, 'radiator', { volby: { co: 'vymena' } })).toMatchObject({ ok: true, novyVyskyt: false })
    // bez opakovania a s inou voľbou = chyba; WC bez opakovania dostane kusy do svojho výskytu
    const wc = pridajKusy(k(), prazdne, 'wc', { miestnosti: [] })
    expect(wc).toMatchObject({ ok: true, pridane: [{ kod: 'm6', kusy: '1' }] })
    if (!wc.ok) throw new Error('ok')
    expect(pridajKusy(k(), wc.konfig, 'wc', { volby: { nie: 'x' } })).toEqual({ ok: false, dovod: 'inaVolba' })
    expect(pridajKusy(k(), prazdne, 'nie')).toEqual({ ok: false, dovod: 'neznamaDlazdica' })
    expect(pridajKusy(k(), prazdne, 'merace')).toEqual({ ok: false, dovod: 'nieJeVec' })
    expect(pridajKusy(k(), prazdne, 'wc', { kusy: '0' })).toEqual({ ok: false, dovod: 'zlyPocet' })
    expect(pridajKusy(k(), prazdne, 'wc', { kusy: '1.5' })).toEqual({ ok: false, dovod: 'zlyPocet' })
    expect(pridajKusy(k(), prazdne, 'wc', { miestnosti: ['m99'] })).toEqual({ ok: false, dovod: 'neznamaMiestnost', kod: 'm99' })
    expect(pridajKusy(k(), prazdne, 'wc', { miestnosti: 'navrh' })).toEqual({ ok: false, dovod: 'bezNavrhu' })
    expect(pridajKusy(k({ miestnosti: M.map((m) => ({ ...m, okna: 0 })) }), prazdne, 'radiator', { miestnosti: 'navrh' })).toEqual({ ok: false, dovod: 'bezNavrhu' })
    // vypnutá vec so zapamätaným výskytom: nový výskyt namiesto zapamätaného; zákazka bez miestností = „Inde“
    const vyp: KonfigModulu = { ...prazdne, dlazdice: { wc: { zapnuta: false, vyskyty: [vec('w0', { m5: 5 })] } } }
    const e = pridajKusy(k({ miestnosti: [] }), vyp, 'wc', { kusy: '2' })
    expect(e).toMatchObject({ ok: true, novyVyskyt: true, pridane: [{ kod: null, kusy: '2' }] })
    if (!e.ok) throw new Error('ok')
    expect(e.konfig.dlazdice.wc).toMatchObject({ zapnuta: true, vyskyty: [{ rozmiestnenie: { miestnosti: {}, inde: '2' } }] })
    // zapnutá vec, ktorej predvolené miesto v zákazke nie je – kusy pod „Inde“
    const f = pridajKusy(k({ miestnosti: M.filter((m) => m.kod !== 'm2') }), konfig03({ drez: [vec('d', {}, 1)] }), 'drez')
    expect(f).toMatchObject({ ok: true, pridane: [{ kod: null, kusy: '1' }] })
  })

  it('rýchly štart iba pridáva; jeZlozita pre vec a dlaždicu bez hlavného riadku; vlastná položka veci patrí výskytu', () => {
    const konfig = konfig03({ wc: [vec('w0', { m5: 3 })] })
    const po = rychlyStart(k(), konfig, 'kompletna')
    expect(po.dlazdice.wc!.vyskyty).toEqual(konfig.dlazdice.wc!.vyskyty)
    expect(Object.keys(po.dlazdice)).toEqual(['wc', 'rozvody', 'umyvadlo', 'sprcha', 'pracka', 'drez', 'umyvacka', 'radiator', 'rebrik', 'pomocny'])
    expect(rychlyStart(k(), konfig, 'nie')).toBe(konfig)
    expect(jeZlozita(dl(def, 'wc'))).toBe(true)
    expect(jeZlozita({ ...dl(def, 'pomocny'), bezHlavnehoRiadku: true })).toBe(true)
    expect(jeZlozita(dl(def, 'pomocny'))).toBe(false)
    expect(jeZlozita({ ...dl(def, 'wc'), opakovanie: null })).toBe(true)
    const u = konfig03({ umyvadlo: [vec('u1', { m5: 2 })] })
    const v = pridajVlastnuPracu(k(), u, { krok: 'kupelna', nazov: 'Zrkadlo', mj: 'ks', cena: '20', zdroj: 'kusyVeci', katalog: null, vyskyt: 'u1' }, { prirazka: '0.1', predajKatalogu: null })
    if (!v.ok) throw new Error('ok')
    expect(v.konfig.vlastneDlazdice).toEqual([{ id: v.dlazdica, krok: 'kupelna', nazov: 'Zrkadlo', mj: 'ks', katalog: null, mnozstvo: 'kusyVeci', skupina: 'umyvadlo', vyskyt: 'u1' }])
    const g = generujModul(vstup03(v.konfig))
    expect(g.riadky.find((r) => r.dlazdica === v.dlazdica)).toMatchObject({ predmet: 'Zrkadlo – Kúpeľňa 2×', mnozstvo: '2', pevnaCena: '20' })
    const nezname = pridajVlastnuPracu(k(), u, { krok: 'kupelna', nazov: 'Zrkadlo', mj: 'ks', cena: '20', zdroj: 'kusy', katalog: null, vyskyt: 'nie' }, { prirazka: '0.1', predajKatalogu: null })
    expect(nezname.ok && nezname.konfig.vlastneDlazdice[0]).toEqual({ id: expect.any(String), krok: 'kupelna', nazov: 'Zrkadlo', mj: 'ks', katalog: null, mnozstvo: 'kusy' })
  })
})

describe('zosúladenie, snímka cien, strážca a miestnosti', () => {
  const DEF = { [DEFINICIA_03_ID]: def }
  let n = 0
  const noveId = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`
  const aplikuj = (r: ReturnType<typeof rozpocet03>, ops: Operacia[]) => {
    const v = aplikujDavku(r, ops)
    if (!v.ok) throw new Error(v.chyba.sprava)
    return v.rozpocet
  }

  it('snímka cien má položky všetkých súčastí bez ohľadu na voľbu (prepnutie batérie nenechá riadok bez ceny)', () => {
    const bez = konfig03({ umyvadlo: [vec('u', { m5: 1 }, 0, { parametre: { bat: 'bez' } })] })
    const p = pouziteKatalogy(def, bez)
    for (const n of ['Montáž nábytkového umývadla', 'Montáž batérie umývadlovej podomietkovej a drezovej stojankovej, pákovej', 'Ventil rohový', 'Montáž podomietkového modulu pre umývadlo']) expect(p.has(idKatalogu03(n))).toBe(true)
    const r0 = rozpocet03(null)
    const ops = operacieKonfiguratora(r0, DEF, { modul: 'zdravotechnika', konfig: { ...bez, ceny: {} } }, noveId, { ceny: snimka03() })
    const r1 = aplikuj(r0, ops)
    const podom = operacieKonfiguratora(r1, DEF, { modul: 'zdravotechnika', konfig: { ...(r1.moduly[0]!.konfig as KonfigModulu), dlazdice: { umyvadlo: { zapnuta: true, vyskyty: [vec('u', { m5: 1 }, 0, { parametre: { bat: 'podom' } })] } } } }, noveId)
    const r2 = aplikuj(r1, podom)
    expect(r2.moduly[0]!.polozky.map((x) => [x.predmet, x.nakupMj])).toEqual([
      ['Montáž nábytkového umývadla – Kúpeľňa', '56'],
      ['Montáž batérie umývadlovej podomietkovej a drezovej stojankovej, pákovej – Kúpeľňa', '15'],
      ['Montáž podomietkového modulu pre umývadlo – Kúpeľňa', '30'],
    ])
    expect(overGenerovaneRiadky(r1, r2, DEF, { zdravotechnika: DEFINICIA_03_ID })).toBeNull()
  })

  it('Kompletná zdravotechnika: 28 riadkov v 5 sekciách cenníka; odobratie miestnosti s kusmi – riadky pod „Inde“, suma rovnaká; vrátenie miestnosti s tým istým kódom', () => {
    const r0 = rozpocet03(null)
    const k0 = rychlyStart(k(), prazdnyKonfig03(), 'kompletna')
    const r1 = aplikuj(r0, operacieKonfiguratora(r0, DEF, { modul: 'zdravotechnika', konfig: k0 }, noveId))
    const m1 = r1.moduly[0]!
    expect(m1.polozky).toHaveLength(28)
    expect(m1.sekcie.map((s) => s.nazov)).toEqual([
      'Izolácie tepelné, zdravotechnika - vnútorná kanalizácia, zdravotechnika - vnútorný vodovod',
      'Zdravotechnika - zariaďovacie predmety',
      'Hodinové zúčtovacie sadzby',
      'Ústredné kúrenie - vykurovacie telesá',
      'Ústredné kúrenie - armatúry',
    ])
    expect(zosuladModul(r1, DEF, 'zdravotechnika', noveId)).toEqual([])
    const bezWc = aplikuj(r1, operacieKonfiguratora(r1, DEF, { miestnosti: [{ typ: 'miestnost.odstran', kod: 'm6' }] }, noveId))
    const wc = bezWc.moduly[0]!.polozky.filter((p) => p.predmet.startsWith('Montáž záchodovej misy'))
    expect(wc.map((p) => [p.predmet, p.mnozstvo])).toEqual([['Montáž záchodovej misy keramickej zavesenej s rovným odpadom – Inde', '1']])
    expect(overGenerovaneRiadky(r1, bezWc, DEF, { zdravotechnika: DEFINICIA_03_ID })).toBeNull()
    const spat = aplikuj(bezWc, operacieKonfiguratora(bezWc, DEF, { miestnosti: [{ typ: 'miestnost.pridaj', miestnost: { kod: 'm6', nazov: 'WC', dlzka: '1.5', sirka: '0.9', vyska: null, dvere: 1, okna: 0, znacky: M[5]!.znacky } }] }, noveId))
    expect(spat.moduly[0]!.polozky.find((p) => p.predmet.startsWith('Montáž záchodovej misy'))?.predmet).toBe('Montáž záchodovej misy keramickej zavesenej s rovným odpadom – WC')
    expect(generujModul({ ...vstup03(bezWc.moduly[0]!.konfig as KonfigModulu, bezWc.miestnosti) }).vyskyty[k0.dlazdice.wc!.vyskyty[0]!.id]?.inde).toEqual({ kusy: '1', zOdobratych: '1' })
  })
})
