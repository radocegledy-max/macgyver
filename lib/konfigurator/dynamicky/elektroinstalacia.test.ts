/**
 * Konfigurátor 04 Elektroinštalácia nad jadrom (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §2.5, §3.4, §4): pravidlá
 * `overDefiniciu` (mriežka, zvyčajné počty, riadky so značkou bez cyklov, zlučovanie, výskyty štartu, „pridá aj“,
 * podmienka nad voľbou výskytu), zod round-trip definície, snímka cien volieb, zlúčený kľúč si pri pridaní veci drží id
 * riadku, skok na zlúčený riadok a vstup „Uložiť do Správy“ pre číslo pravidla.
 */
import { describe, expect, it } from 'vitest'
import type { DefiniciaKonfiguratora, Dlazdica, KonfigModulu, Sucast } from '@/lib/kalkulacia/konfigurator/typy'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { VYCHODZI_VYPOCET_MIESTNOSTI as VYPOCET } from '@/lib/kalkulacia/konfigurator/miestnosti'
import { najdiDlazdicu, pridajZoStartu } from '@/lib/kalkulacia/konfigurator/volby'
import { aplikujDavku } from '@/lib/operacie'
import { idVyskytov } from '@/lib/testy/konfigurator'
import { definicia03 } from '@/lib/testy/zdravotechnika'
import { DEFINICIA_04_ID, definicia04, idKatalogu04, konfig04, miestnostiSablony04, prazdnyKonfig04, rozpocet04, snimka04, vec04, vypinac04 } from '@/lib/testy/elektroinstalacia'
import { cielPolozky } from '@/lib/konfigurator/skoky'
import { pridajKus } from './akcie'
import { definiciaSchema, overDefiniciu } from './definicia'
import { overGenerovaneRiadky } from './overenie'
import { vstupUlozeniaDoSpravySchema } from './ulozenie'
import { operacieKonfiguratora, snimkaVolieb, zosuladModul } from './zosuladenie'

const def = definicia04()
const kopia = (): DefiniciaKonfiguratora => structuredClone(def)
const dl = (d: DefiniciaKonfiguratora, id: string) => najdiDlazdicu(d, id) as Dlazdica
const sucast = (d: DefiniciaKonfiguratora, id: string, s: string) => dl(d, id).sucasti.find((x) => x.id === s) as Sucast
const chyby = (d: unknown) => {
  const v = overDefiniciu(d)
  return v.ok ? [] : v.chyby.map((c) => c.sprava)
}

describe('overDefiniciu – definícia 04 a pravidlá §2.5', () => {
  it('definícia 04 prejde bez chýb aj upozornení; zod round-trip cez JSON bez straty', () => {
    const v = overDefiniciu(def)
    expect(v).toEqual({ ok: true, definicia: def })
    expect(definiciaSchema.parse(JSON.parse(JSON.stringify(def)))).toEqual(def)
  })

  it('mriežka: krok bez veci a vec bez „+ Pridať ďalšie …“ = upozornenie (nie chyba)', () => {
    const d = kopia()
    dl(d, 'zasuvky').opakovanie = null
    d.kroky[2]!.zobrazenie = 'mriezka'
    const v = overDefiniciu(d)
    expect(v.ok).toBe(true)
    expect(v.upozornenia?.map((u) => u.sprava)).toEqual([
      'Vec „Zásuvky“ v mriežke nemá „+ Pridať ďalšie …“ – iné nastavenie v ďalšom stĺpci sa nedá pridať.',
      'Krok „Rozvádzač a prívod“ nemá žiadnu vec po miestnostiach – mriežka bude prázdna.',
    ])
    // upozornenia ostanú aj pri chybe
    d.zlucitRiadky = true
    d.prepisPodlaPolozky = false
    const zle = overDefiniciu(d)
    expect(zle.ok).toBe(false)
    expect(zle.upozornenia).toHaveLength(2)
  })

  it('zvyčajné počty iba pri veci, bez duplicitných typov miestnosti, celé 0 – 99', () => {
    const d = kopia()
    dl(d, 'rozvadzac').zvycajne = { pravidla: [], inak: '1' }
    dl(d, 'zasuvky').zvycajne!.pravidla.push({ znacka: 'izba', pocet: '3' })
    expect(chyby(d)).toEqual(['Typ miestnosti „izba“ je v definícii dvakrát.', 'Zvyčajné počty patria iba veci po miestnostiach.'])
    const c = kopia()
    dl(c, 'zasuvky').zvycajne!.inak = '100'
    expect(chyby(c)).toEqual(['Zvyčajný počet musí byť celé číslo 0 – 99.'])
    dl(c, 'zasuvky').zvycajne!.inak = '07'
    expect(chyby(c)).toEqual(['Zvyčajný počet musí byť celé číslo 0 – 99.'])
  })

  it('riadky so značkou: značku musí mať niektorá súčasť a bez cyklov; značky riadku mimo materiálu iba pri „z riadkov“ alebo súhrne', () => {
    const d = kopia()
    sucast(d, 'pomocny', 'sadra').znacky = ['krabica']
    expect(chyby(d)).toEqual(['Riadky so značkou „krabica“ nesmie mať súčasť, ktorá sama ráta riadky – počet by sa zacyklil.'])
    const bez = kopia()
    for (const id of ['zasuvky', 'vypinace', 'internet', 'tv']) delete sucast(bez, id, 'krabica').znacky
    expect(chyby(bez)).toEqual(['Značku riadku „krabica“ nemá žiadna súčasť – nie je čo rátať.'])
    const ina = kopia()
    sucast(ina, 'zasuvky', 'pristroj').znacky = ['ina']
    expect(chyby(ina)).toEqual(['Značky riadku patria iba do materiálu k práci.'])
    // súhrn riadkov kroku pustí značku „kabel“ – bez neho nie
    const bezSuhrnu = kopia()
    delete bezSuhrnu.kroky[3]!.suhrnRiadkov
    expect(chyby(bezSuhrnu)).toEqual(Array(6).fill('Značky riadku patria iba do materiálu k práci.'))
    // deliteľ celé 1 – 999
    const zlyDelitel = kopia()
    ;(sucast(zlyDelitel, 'rozvadzac', 'b16').mnozstvo as { delitel: string }).delitel = '0'
    expect(chyby(zlyDelitel)).toEqual(['Deliteľ musí byť celé číslo 1 – 999.'])
  })

  it('zlučovanie potrebuje prepis podľa položky; výskyt štartu so zvyčajnými počtami iba pri veci s nimi; podmienka štartu a stavu nad definíciou', () => {
    expect(chyby({ ...kopia(), prepisPodlaPolozky: false })).toEqual(['Zlučovanie riadkov potrebuje, aby prepísaná cena platila pre položku v celom konfigurátore.'])
    const d = kopia()
    d.rychleStarty[0]!.vyskyty.push({ dlazdica: 'doska', miestnosti: null, parametre: {}, mnozstvo: { druh: 'zvycajne' }, ak: { dlazdica: 'nie' } })
    d.rychleStarty[0]!.vyskyty[0]!.ak = { dlazdica: 'zasuvky', ak: { parameter: 'co', je: ['zla'] } }
    expect(chyby(d)).toEqual([
      'Parameter „Čo sa robí“ nemá voľbu „zla“.',
      'Dlaždica „Indukčná varná doska (400 V)“ nemá zvyčajné počty – „podľa zvyčajných počtov“ sa nedá použiť.',
      'Podmienka odkazuje na neznámu dlaždicu „nie“.',
    ])
    const p = kopia()
    p.kroky[2]!.odporucania[0]!.podmienka = { dlazdica: 'zasuvky', ak: { parameter: 'nie', je: ['x'] } }
    expect(chyby(p)).toEqual(['Podmienka odkazuje na neznámy parameter „nie“ dlaždice „Zásuvky“.'])
  })

  it('odporúčanie „pridá aj“: dlaždice existujú a sú iné ako odporúčaná, hodnoty a návrh ako výskyt štartu', () => {
    const d = kopia()
    const o = d.kroky[3]!.odporucania[0]!
    o.aj = [
      { dlazdica: 'drazkovanie', miestnosti: null, parametre: {}, mnozstvo: null },
      { dlazdica: 'nie', miestnosti: null, parametre: {}, mnozstvo: null },
      { dlazdica: 'zasuvky', miestnosti: null, parametre: { co: 'x' }, mnozstvo: { druh: 'navrh' } },
    ]
    o.vyskyt = { dlazdica: 'drazkovanie', miestnosti: null, parametre: {}, mnozstvo: { druh: 'zvycajne' } }
    expect(chyby(d)).toEqual([
      'Dlaždica „Drážkovanie do panelu“ nemá zvyčajné počty – „podľa zvyčajných počtov“ sa nedá použiť.',
      'Odporúčanie pridáva túto dlaždicu už samo – „pridá aj“ má byť iná dlaždica.',
      'Odporúčanie pridáva neznámu dlaždicu „nie“.',
      'Parameter „Čo sa robí“ nemá voľbu „x“.',
      'Dlaždica „Zásuvky“ nemá návrh množstva – „podľa návrhu“ sa nedá použiť.',
    ])
  })

  it('podmienka nad voľbou výskytu dlaždice iného konfigurátora sa overí nad jeho dlaždicou', () => {
    const d = structuredClone(definicia03())
    d.kroky[3]!.odporucania[0]!.zKonfiguratora = { modul: 'elektroinstalacia', podmienka: { dlazdica: 'zasuvky', ak: { parameter: 'co', je: ['zle'] } } }
    const v = overDefiniciu(d, { zdroje: { elektroinstalacia: def } })
    expect(v.ok ? [] : v.chyby.map((c) => c.sprava)).toEqual(['Parameter „Čo sa robí“ nemá voľbu „zle“.'])
  })
})

describe('snímka cien, zosúladenie, strážca a skok pri zlúčených riadkoch', () => {
  const definicie = { [DEFINICIA_04_ID]: def }
  const noveId = idVyskytov('r')
  const uloz = (r: ReturnType<typeof rozpocet04>, konfig: KonfigModulu) => {
    const ops = operacieKonfiguratora(r, definicie, { modul: 'elektroinstalacia', konfig }, noveId, { ceny: snimka04() })
    const v = aplikujDavku(r, ops)
    if (!v.ok) throw new Error(v.chyba.sprava)
    // strážca (ten istý ako v `ulozDavkuDb`): riadky zhodné s generátorom
    expect(overGenerovaneRiadky(r, v.rozpocet, definicie, { elektroinstalacia: DEFINICIA_04_ID })).toBeNull()
    return v.rozpocet
  }

  it('snímka volieb 04 nechá predaj aj názov; definícia bez voľieb ich vynechá', () => {
    const k = konfig04({ zasuvky: [vec04('z', { m1: 1 })] }, { ceny: {} })
    const s = snimkaVolieb(def, k, snimka04())
    expect(s[idKatalogu04('Kryt zásuvky s clonkami')]).toMatchObject({ predaj: '1.2112', nazov: 'Kryt zásuvky s clonkami' })
    expect(s[idKatalogu04('krabičky univerzálne')]).toEqual({ nakupMj: '0.3', cennikovaCena: null, rabat: null, platnostOd: '2026-01-01', priklad: false, nazov: 'krabičky univerzálne' })
    const bez = snimkaVolieb({ ...def, predajZCennika: false, zlucitRiadky: false }, k, snimka04())
    expect(bez[idKatalogu04('Kryt zásuvky s clonkami')]).toEqual({ nakupMj: '0.8777', cennikovaCena: null, rabat: null, platnostOd: '2026-01-01', priklad: false })
  })

  it('zlúčený riadok si pri pridaní ďalšej veci drží id (mení sa množstvo); strážca prijme; skok vedie na prvú časť', () => {
    const r1 = uloz(rozpocet04(), konfig04({ zasuvky: [vec04('z', { m1: 2 })] }))
    const m1 = r1.moduly[0]!
    const krabice = m1.polozky.find((p) => p.predmet === 'krabičky univerzálne')!
    expect(krabice).toMatchObject({ mnozstvo: '2', konfigKluc: `k-${idKatalogu04('krabičky univerzálne')}:elektroinstalacny-material` })
    const r2 = uloz(r1, { ...m1.konfig!, dlazdice: { ...m1.konfig!.dlazdice, vypinace: { zapnuta: true, vyskyty: [vec04('v', { m2: 3 })] } } })
    const krabice2 = r2.moduly[0]!.polozky.find((p) => p.predmet === 'krabičky univerzálne')!
    expect([krabice2.id, krabice2.mnozstvo]).toEqual([krabice.id, '5'])
    expect(zosuladModul(r2, definicie, 'elektroinstalacia', idVyskytov('x'))).toEqual([])
    // akcia nad kusmi v zákazke 04 (dnešný editor vecí 03) – jedna dávka, strážca bez rozdielu
    const r3 = uloz(r2, pridajKus({ definicia: def, miestnosti: miestnostiSablony04() }, r2.moduly[0]!.konfig!, 'zasuvky', 'z', 'm3'))
    expect(r3.moduly[0]!.polozky.find((p) => p.predmet === 'krabičky univerzálne')?.mnozstvo).toBe('6')
    expect(cielPolozky(r3, 'elektroinstalacia', krabice.id, { definicie })).toEqual({ druh: 'vyskyt', vyskyt: 'z', dlazdica: 'zasuvky', krok: 'miestnosti', sucast: 'krabica', ziadost: { druh: 'vyskyt', vyskyt: 'z' } })
    expect(cielPolozky(r3, 'elektroinstalacia', krabice.id, { definicie, pole: 'cena' })?.ziadost).toEqual({ druh: 'vyskyt', vyskyt: 'z', pole: 'cena' })
    // bez definície (alebo kľúč, ktorý generátor nevyrobí) = tabuľka
    expect(cielPolozky(r3, 'elektroinstalacia', krabice.id)).toMatchObject({ druh: 'tabulka', polozkaId: krabice.id })
    const zly = { ...r3, moduly: [{ ...r3.moduly[0]!, polozky: r3.moduly[0]!.polozky.map((p) => (p.id === krabice.id ? { ...p, konfigKluc: `k-${idKatalogu04('B10')}:rozvadzac` } : p)) }] }
    expect(cielPolozky(zly, 'elektroinstalacia', krabice.id, { definicie })).toMatchObject({ druh: 'tabulka' })
  })

  it('Kontrola pred odoslaním: riadky s cenou „príklad“ (own, nie fixed) dostanú upozornenie; prepísaná cena nie', () => {
    const r = uloz(rozpocet04(), pridajZoStartu(def, def.rychleStarty[0]!, prazdnyKonfig04(), miestnostiSablony04(), VYPOCET, idVyskytov('k')).konfig)
    const upozornenie = (x: typeof r) => {
      const u = vypocitajZakazku(x).moduly.elektroinstalacia?.upozornenia.find((y) => y.kod === 'cenaPriklad')
      return u && { sprava: u.sprava.replace(/\u00a0/g, ' ') }
    }
    // Kompletná: rámček, prístroj a kryt spínača č. 1 (3 z 5 položiek „príklad“)
    expect(upozornenie(r)?.sprava).toBe('3 položky majú cenu „príklad“ – overte ich.')
    const m = r.moduly[0]!
    const k = { ...m.konfig!, prepisyCien: { [`k-${idKatalogu04('Rámček 1-násobný')}`]: { predajMj: '2.2', nakupMj: null } } }
    expect(upozornenie(uloz(r, k))?.sprava).toBe('2 položky majú cenu „príklad“ – overte ich.')
  })

  it('pravidlo „na kus“ / deliteľ do Správy: vstup s číslom alebo null', () => {
    const zaklad = { modul: 'elektroinstalacia', verziaId: '00000000-0000-4000-8000-000000000001', druh: 'pravidlo', dlazdica: 'zasuvky', sucast: 'kabel' }
    expect(vstupUlozeniaDoSpravySchema.safeParse({ ...zaklad, krat: '5', delitel: null }).success).toBe(true)
    expect(vstupUlozeniaDoSpravySchema.safeParse({ ...zaklad, krat: null, delitel: '5' }).success).toBe(true)
    expect(vstupUlozeniaDoSpravySchema.safeParse({ ...zaklad, krat: '0', delitel: null }).success).toBe(false)
    // k16 (docs/KONFIGURATOR-PODLAHA.md §2.4): deliteľ smie byť desatinný (m² v balení, dĺžka lišty), nula nie
    expect(vstupUlozeniaDoSpravySchema.safeParse({ ...zaklad, krat: null, delitel: '1.5' }).success).toBe(true)
    expect(vstupUlozeniaDoSpravySchema.safeParse({ ...zaklad, krat: null, delitel: '0' }).success).toBe(false)
  })

  it('vec bez kusu v staršej zákazke a rozvádzač bez vývodov: riadky iba podľa vzniknutých častí', () => {
    const r = uloz(rozpocet04(), konfig04({ zasuvky: [vec04('z', {})], rozvadzac: [vypinac04('r')] }))
    expect(r.moduly[0]!.polozky.map((p) => p.predmet)).toEqual([
      'osadenie a výroba rozvádzača',
      '24 modulová ovrchová skriňa',
      'RCD 40/1',
      'hrebeň prepojovací 1F',
      '"N" zbernice',
      'podružný materiál',
    ])
  })
})
