/**
 * Kolo k24 (balík B2 – Skladanie a štarty, docs/KOLO-K24.md §1 R3, R6, R8): miestnosti rovnakého druhu, ktoré štart
 * nevybavil (a-A1), dlaždica, ktorej položka už je medzi pôvodnými (a-B2), druh vlastnej miestnosti v štarte (a-B3)
 * a podoba definície prázdneho konfigurátora (b-B3). Všetko podľa tvaru definície a značiek miestností.
 */
import { describe, expect, it } from 'vitest'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { pridajZoStartu, VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator'
import type { DefiniciaKonfiguratora, KonfigModulu } from '@/lib/kalkulacia/konfigurator/typy'
import type { Miestnost, Rozpocet } from '@/lib/kalkulacia/typy'
import { SABLONY_MIESTNOSTI_01, ZNACKY_MIESTNOSTI } from '@/lib/data/jadro/definicie/stavba-praca'
import { aplikujDavku, novaPolozka, type Operacia } from '@/lib/operacie'
import { DEFINICIA_01_ID, definicia01, idVyskytov, miestnostiVzoru, prazdnyKonfig } from '@/lib/testy/konfigurator'
import { DEFINICIA_02_ID, definicia02, idKatalogu02, konfig02, prazdnyKonfig02, rozpocet0102, vyskyt as vyskyt02 } from '@/lib/testy/material'
import { definicia17, prazdnyKonfig17 } from '@/lib/testy/klimatizacie'
import { definicia09, prazdnyKonfig09 } from '@/lib/testy/sanita'
import { DEFINICIA_03_ID, definicia03, konfig03, prazdnyKonfig03, rozpocet03, vec } from '@/lib/testy/zdravotechnika'
import { obsahPonuky } from '@/lib/pohlady/ponuka'
import { prazdnyKonfig as prazdnyKonfigAkcie, rychlyStart, zacatOdznova, type KontextAkcie } from './akcie'
import { chybaDruhuModulu, chybajuceVDruhu, oznamDruhu, pridajToIste, tlacidloDruhu, vetaKontrolyDruhu, vetaRovnakehoDruhu } from './druh'
import { katalogyDlazdic } from './katalogy'
import { nepridaneZoStartu, VETA_KDE_DRUH, vetyNepridania } from './nepridane'
import { overGenerovaneRiadky } from './overenie'
import { bezObsahuZDlazdic, podobaKonfiguratora, vPodobe } from './podoba'
import { oznamZapnutiaDlazdice, povodneDlazdice, rychleStarty, vetaDvakrat, type ZakladPohladu } from './pohlad'
import { operacieKonfiguratora, type Definicie } from './zosuladenie'
import { katalogyDlazdic as katalogyAgenta } from '@/lib/agent/upravy'

const V = { ...VYCHODZI_VYPOCET_MIESTNOSTI }
const t = (x: string | null | undefined) => (x == null ? null : x.replace(/\u00A0/g, ' '))
const miestnost = (kod: string, nazov: string, poradie: number, znacky: string[], okna = 0): Miestnost => ({ kod, nazov, poradie, dlzka: '2', sirka: '2', vyska: null, dvere: 1, okna, znacky })
/** dom: 7 miestností vzoru + Kúpeľňa 2 a WC 2 zo šablón (rovnaké značky) */
const DOM: Miestnost[] = [...miestnostiVzoru(), miestnost('m8', 'Kúpeľňa 2', 8, [...ZNACKY_MIESTNOSTI['Kúpeľňa']!]), miestnost('m9', 'WC 2', 9, [...ZNACKY_MIESTNOSTI.WC!])]
const SABLONY = SABLONY_MIESTNOSTI_01.map((s) => ({ nazov: s.nazov, znacky: [...(ZNACKY_MIESTNOSTI[s.nazov] ?? [])] }))
const start = (d: DefiniciaKonfiguratora, id: string) => d.rychleStarty.find((s) => s.id === id)!
let n = 0
const noveId = () => `00000000-0000-4000-8024-${String(++n).padStart(12, '0')}`

function aplikuj(r: Rozpocet, ops: readonly Operacia[]): Rozpocet {
  const v = aplikujDavku(r, ops)
  if (!v.ok) throw new Error(v.chyba.sprava)
  return v.rozpocet
}

describe('a-A1 – dve kúpeľne: štart povie, čo nevybavil, a „Pridať to isté aj do …“', () => {
  const d03 = definicia03()
  const k: KontextAkcie = { definicia: d03, miestnosti: DOM, vypocet: V, noveId: idVyskytov('a') }

  it('03 „Kompletná“: vec ide do prvej kúpeľne a WC (pravidlo ostáva); Kúpeľňa 2 a WC 2 bez vecí rovnakého druhu', () => {
    const po = rychlyStart(k, prazdnyKonfig03(), 'kompletna')
    // pravidlo „prvá miestnosť kritéria“ sa nemení – umývadlo v Kúpeľni (m5), WC vo WC (m6)
    expect(po.dlazdice.umyvadlo?.vyskyty[0]?.rozmiestnenie?.miestnosti).toEqual({ m5: '1' })
    expect(po.dlazdice.wc?.vyskyty[0]?.rozmiestnenie?.miestnosti).toEqual({ m6: '1' })
    const ch = chybajuceVDruhu(d03, po, DOM)!
    expect(ch.miestnosti).toEqual([{ kod: 'm8', nazov: 'Kúpeľňa 2' }, { kod: 'm9', nazov: 'WC 2' }])
    expect(ch.vzory).toEqual([{ kod: 'm5', nazov: 'Kúpeľňa' }, { kod: 'm6', nazov: 'WC' }])
    expect(ch.veci.map((v) => v.id)).toEqual(['wc', 'umyvadlo', 'sprcha', 'pracka', 'rebrik'])
    // kuchyňa je jedna – drez sa nehlási; radiátor ide podľa okien (návrh), nie prvou miestnosťou – nehlási sa
    expect(ch.doplnenie.some((x) => x.dlazdica === 'drez' || x.dlazdica === 'radiator')).toBe(false)
    expect(t(vetaKontrolyDruhu(ch))).toBe('Kúpeľňa 2 a WC 2 nemajú to, čo Kúpeľňa a WC: WC závesné, Umývadlo, Sprchový kút a ďalšie 2.')
    expect(tlacidloDruhu(ch)).toBe('Pridať to isté aj do miestností Kúpeľňa 2 a WC 2')
    expect(oznamDruhu(ch)).toBe('Pridané aj do miestností Kúpeľňa 2 a WC 2: WC závesné, Umývadlo, Sprchový kút a ďalšie 2')
  })

  it('„Pridať to isté“ = tie isté výskyty a kusy ako prvá miestnosť toho druhu; potom už nič nechýba', () => {
    const po = rychlyStart(k, prazdnyKonfig03(), 'kompletna')
    const ch = chybajuceVDruhu(d03, po, DOM)!
    const doplnene = pridajToIste(po, ch)
    expect(doplnene.dlazdice.umyvadlo?.vyskyty[0]?.rozmiestnenie?.miestnosti).toEqual({ m5: '1', m8: '1' })
    expect(doplnene.dlazdice.wc?.vyskyty[0]?.rozmiestnenie?.miestnosti).toEqual({ m6: '1', m9: '1' })
    // voľby výskytu ostávajú (ten istý výskyt), drez ani radiátor sa nemenia
    expect(doplnene.dlazdice.umyvadlo?.vyskyty[0]?.parametre).toEqual(po.dlazdice.umyvadlo?.vyskyty[0]?.parametre)
    expect(doplnene.dlazdice.drez).toEqual(po.dlazdice.drez)
    expect(doplnene.dlazdice.radiator).toEqual(po.dlazdice.radiator)
    expect(chybajuceVDruhu(d03, doplnene, DOM)).toBeNull()
    // rovnaká zmena dvakrát nič nepridá (cieľ už kus má)
    expect(pridajToIste(doplnene, ch)).toEqual(doplnene)
    // kusy navyše sa prenesú: dva kusy vo vzore = dva v cieli
    const dva = konfig03({ pracka: [vec('p1', { m5: 2 })] })
    expect(pridajToIste(dva, chybajuceVDruhu(d03, dva, DOM)!).dlazdice.pracka?.vyskyty[0]?.rozmiestnenie?.miestnosti).toEqual({ m5: '2', m8: '2' })
  })

  it('karta štartu (budúci čas) a oznam po štarte (minulý čas) menujú Kúpeľňu 2 a WC 2; bez nich nič', () => {
    const z: ZakladPohladu = { definicia: d03, konfig: prazdnyKonfig03(), miestnosti: DOM, vypocet: V, prirazka: '0.1', cenyDefinicie: null }
    const s = rychleStarty(z).find((x) => x.id === 'kompletna')!
    expect(s.nepridane).toBe('Kúpeľňa 2 a WC 2 nedostanú nič – štart dáva veci iba do prvej miestnosti rovnakého druhu')
    expect(s.nepridanePo).toBe('Kúpeľňa 2 a WC 2 nedostali nič – štart dáva veci iba do prvej miestnosti rovnakého druhu')
    const kupelna = rychleStarty(z).find((x) => x.id === 'kupelna')!
    expect(kupelna.nepridane).toBe('Kúpeľňa 2 a WC 2 nedostanú nič – štart dáva veci iba do prvej miestnosti rovnakého druhu')
    // radiátory podľa okien – druhá kúpeľňa bez okna nič nečaká
    expect(rychleStarty(z).find((x) => x.id === 'radiatory')!.nepridane).toBeNull()
    // byt s jednou kúpeľňou a WC: bez vety (ani pole `nepridanePo`)
    const byt = rychleStarty({ ...z, miestnosti: miestnostiVzoru() }).find((x) => x.id === 'kompletna')!
    expect(byt.nepridane).toBeNull()
    expect(byt.nepridanePo).toBeUndefined()
  })

  it('vety: jedna miestnosť, čiastočne (dostala niečo iné), Kontrola s jednou miestnosťou', () => {
    const jedna = { miestnosti: [{ kod: 'm8', nazov: 'Kúpeľňa 2' }], vzory: [{ kod: 'm5', nazov: 'Kúpeľňa' }] }
    expect(vetaRovnakehoDruhu({ ...jedna, nic: true })).toBe('Kúpeľňa 2 nedostane nič – štart dáva veci iba do prvej miestnosti rovnakého druhu')
    expect(vetaRovnakehoDruhu({ ...jedna, nic: true }, 'po')).toBe('Do miestnosti Kúpeľňa 2 sa nepridalo nič – štart dáva veci iba do prvej miestnosti rovnakého druhu')
    expect(vetaRovnakehoDruhu({ ...jedna, nic: false })).toBe('Kúpeľňa 2 nedostane to, čo Kúpeľňa – štart dáva veci iba do prvej miestnosti rovnakého druhu')
    expect(vetaRovnakehoDruhu({ ...jedna, nic: false }, 'po')).toBe('Do miestnosti Kúpeľňa 2 sa nepridalo to, čo do miestnosti Kúpeľňa – štart dáva veci iba do prvej miestnosti rovnakého druhu')
    const dve = { miestnosti: [...jedna.miestnosti, { kod: 'm9', nazov: 'WC 2' }], vzory: [...jedna.vzory, { kod: 'm6', nazov: 'WC' }] }
    expect(vetaRovnakehoDruhu({ ...dve, nic: false }, 'po')).toBe('Kúpeľňa 2 a WC 2 nedostali to, čo Kúpeľňa a WC – štart dáva veci iba do prvej miestnosti rovnakého druhu')
    expect(vetaKontrolyDruhu({ ...jedna, veci: [{ id: 'u', nazov: 'Umývadlo' }] })).toBe('Kúpeľňa 2 nemá to, čo Kúpeľňa: Umývadlo.')
    expect(tlacidloDruhu(jedna)).toBe('Pridať to isté aj do miestnosti Kúpeľňa 2')
    expect(oznamDruhu({ ...jedna, veci: [{ id: 'u', nazov: 'Umývadlo' }] })).toBe('Pridané aj do miestnosti Kúpeľňa 2: Umývadlo')
  })

  it('štart, ktorý Kúpeľni 2 niečo dal (radiátor podľa okien): „to, čo …“ namiesto „nič“; časť nepridania nesie miestnosti', () => {
    const sOknom = DOM.map((m) => (m.kod === 'm8' ? { ...m, okna: 1 } : m))
    const n = nepridaneZoStartu({ definicia: d03, konfig: prazdnyKonfig03(), miestnosti: sOknom, vypocet: V }, start(d03, 'kompletna'))
    const c = n.casti.find((x) => x.druh === 'rovnakyDruh')
    expect(c).toEqual({ druh: 'rovnakyDruh', miestnosti: [{ kod: 'm8', nazov: 'Kúpeľňa 2' }, { kod: 'm9', nazov: 'WC 2' }], vzory: [{ kod: 'm5', nazov: 'Kúpeľňa' }, { kod: 'm6', nazov: 'WC' }], nic: false })
    expect(vetyNepridania(n, start(d03, 'kompletna')).nepridane).toBe('Kúpeľňa 2 a WC 2 nedostanú to, čo Kúpeľňa a WC – štart dáva veci iba do prvej miestnosti rovnakého druhu')
  })

  it('09 „Kúpeľňa so sprchou“ (iný konfigurátor, ten istý tvar definície) – rovnako; plochy z iného konfigurátora „nič“ netvrdia', () => {
    const d09 = definicia09()
    const s = start(d09, 'sprcha')
    const p = pridajZoStartu(d09, s, prazdnyKonfig09(), DOM, V, idVyskytov('s'))
    const ch = chybajuceVDruhu(d09, p.konfig, DOM)!
    expect(ch.miestnosti.map((m) => m.nazov)).toEqual(['Kúpeľňa 2', 'WC 2'])
    expect(ch.veci.length).toBeGreaterThan(1)
    const n = nepridaneZoStartu({ definicia: d09, konfig: prazdnyKonfig09(), miestnosti: DOM, vypocet: V }, s, p)
    expect(n.casti.some((c) => c.druh === 'rovnakyDruh')).toBe(true)
  })

  it('všeobecne podľa druhu: vec do „ktorejkoľvek“ alebo podľa okna sa nehlási; iný druh (WC ≠ Kúpeľňa) sa nemieša; vypnutý modul a iné veci zo štartu', () => {
    // radiátor (03) má kritériá okno → ktorákoľvek: nie je „prvá miestnosť druhu“
    const rad = konfig03({ radiator: [vec('r1', { m1: 1 })] })
    expect(chybajuceVDruhu(d03, rad, DOM)).toBeNull()
    // WC 2 dostane iba to, čo prvé WC – umývadlo z Kúpeľne nie
    const ch = chybajuceVDruhu(d03, konfig03({ umyvadlo: [vec('u1', { m5: 1 })] }), DOM)!
    expect(ch.doplnenie).toEqual([{ dlazdica: 'umyvadlo', vzor: 'm5', ciel: 'm8' }])
    // vzor vec nemá (rozpočtár ju presunul inam) – nič
    expect(chybajuceVDruhu(d03, konfig03({ umyvadlo: [vec('u1', { m8: 1 })] }), DOM)).toBeNull()
    // iba dlaždice zo štartu (`iba`)
    expect(chybajuceVDruhu(d03, konfig03({ umyvadlo: [vec('u1', { m5: 1 })] }), DOM, new Set(['wc']))).toBeNull()
    // vypnutá vec a skrytá dlaždica sa nehlásia
    const vyp: KonfigModulu = { ...konfig03({ umyvadlo: [vec('u1', { m5: 1 })] }), dlazdice: { umyvadlo: { zapnuta: false, vyskyty: [vec('u1', { m5: 1 })] } } }
    expect(chybajuceVDruhu(d03, vyp, DOM)).toBeNull()
    // bod Kontroly nad rozpočtom: zapnutý modul s voľbami; vypnutý nie
    const r = { ...rozpocet03(konfig03({ umyvadlo: [vec('u1', { m5: 1 })] }), DOM) }
    const kz = { definicie: { [DEFINICIA_03_ID]: d03 }, aktivne: {} }
    expect(chybaDruhuModulu(r, kz, 'zdravotechnika')?.miestnosti).toEqual([{ kod: 'm8', nazov: 'Kúpeľňa 2' }])
    expect(chybaDruhuModulu({ ...r, moduly: r.moduly.map((m) => ({ ...m, zapnuty: false })) }, kz, 'zdravotechnika')).toBeNull()
    expect(chybaDruhuModulu(r, kz, 'iny')).toBeNull()
    expect(chybaDruhuModulu(rozpocet03(null, DOM), kz, 'zdravotechnika')).toBeNull()
  })

  it('„Pridať to isté“ cez zosúladenie = jedna dávka, ktorú strážca prijme; riadky pribudnú v Kúpeľni 2 a WC 2', () => {
    const r0 = rozpocet03(null, DOM)
    const defs: Definicie = { [DEFINICIA_03_ID]: d03 }
    const po = rychlyStart(k, prazdnyKonfig03(), 'kompletna')
    const r1 = aplikuj(r0, operacieKonfiguratora(r0, defs, { modul: 'zdravotechnika', konfig: po }, noveId))
    const ch = chybaDruhuModulu(r1, { definicie: defs, aktivne: {} }, 'zdravotechnika')!
    const ops = operacieKonfiguratora(r1, defs, { modul: 'zdravotechnika', konfig: pridajToIste(r1.moduly[0]!.konfig!, ch) }, noveId)
    const r2 = aplikuj(r1, ops)
    expect(overGenerovaneRiadky(r1, r2, defs, { zdravotechnika: DEFINICIA_03_ID })).toBeNull()
    // riadky sa nezdvojili (ten istý výskyt) – pribudli kusy a suma
    expect(r2.moduly[0]!.polozky.length).toBe(r1.moduly[0]!.polozky.length)
    expect(Number(vypocitajZakazku(r2).predaj.presne)).toBeGreaterThan(Number(vypocitajZakazku(r1).predaj.presne))
  })
})

describe('a-B2 – dlaždica s položkou, ktorá už je medzi pôvodnými', () => {
  const d02 = definicia02()
  const zrkadlo = idKatalogu02('Zrkadlo Float s opracovaním')
  const povodna = { id: 'p1', konfigKluc: null, katalogPolozkaId: zrkadlo, mj: 'm2', mnozstvo: '4.02' }

  it('istá zhoda podľa položky cenníka (ako agent – `katalogyDlazdic` je jeden zdroj)', () => {
    expect(katalogyAgenta).toBe(katalogyDlazdic)
    expect(katalogyDlazdic(d02).zrkadlo).toEqual([zrkadlo])
    expect(povodneDlazdice(d02, 'zrkadlo', [povodna])).toEqual({ pocet: 1, mnozstvo: '4,02\u00A0m²' })
    expect(povodneDlazdice(d02, 'zrkadlo', [povodna, { ...povodna, id: 'p2' }])).toEqual({ pocet: 2, mnozstvo: null })
    // pôvodná položka bez MJ (zákazka z Excelu): MJ dlaždice, bez nej iba číslo
    expect(povodneDlazdice(d02, 'zrkadlo', [{ ...povodna, mj: '' }], undefined, 'm²')).toEqual({ pocet: 1, mnozstvo: '4,02\u00A0m²' })
    expect(povodneDlazdice(d02, 'zrkadlo', [{ ...povodna, mj: '' }])).toEqual({ pocet: 1, mnozstvo: '4,02' })
    // generovaný riadok s tou položkou, iná položka a dlaždica bez položky cenníka – nič
    expect(povodneDlazdice(d02, 'zrkadlo', [{ ...povodna, konfigKluc: 'v1:hl' }])).toBeNull()
    expect(povodneDlazdice(d02, 'kurenar', [povodna])).toBeNull()
    expect(povodneDlazdice(d02, 'neznama', [povodna])).toBeNull()
  })

  it('oznam po zapnutí: „… už je medzi pôvodnými položkami (4,02 m²) – teraz je v ponuke dvakrát“; inak oznam prvej dlaždice', () => {
    expect(t(vetaDvakrat('Zrkadlo Float s opracovaním', { pocet: 1, mnozstvo: '4,02\u00A0m²' }))).toBe('Zrkadlo Float s opracovaním už je medzi pôvodnými položkami (4,02 m²) – teraz je v ponuke dvakrát')
    expect(t(vetaDvakrat('Zrkadlo', { pocet: 2, mnozstvo: null }))).toBe('Zrkadlo už je medzi pôvodnými položkami (2 položky) – teraz je v ponuke dvakrát')
    const z = { definicia: d02, konfig: prazdnyKonfig02(), povodne: { pocet: 53, suma: '1 000,00 €' } }
    const dl = { id: 'zrkadlo', nazov: 'Zrkadlo Float s opracovaním' }
    expect(t(oznamZapnutiaDlazdice(z, dl, [povodna]))).toBe('Zrkadlo Float s opracovaním už je medzi pôvodnými položkami (4,02 m²) – teraz je v ponuke dvakrát')
    expect(t(oznamZapnutiaDlazdice(z, { ...dl, mj: 'm²' }, [{ ...povodna, mj: '' }]))).toBe('Zrkadlo Float s opracovaním už je medzi pôvodnými položkami (4,02 m²) – teraz je v ponuke dvakrát')
    // bez zhody: prvá dlaždica v module s pôvodnými (kolo k19) – ďalšia bez oznamu
    expect(oznamZapnutiaDlazdice(z, { id: 'kurenar', nazov: 'Kurenársky materiál' }, [povodna])).toMatch(/^Pridané: Kurenársky materiál\. Pôvodné položky/)
    expect(oznamZapnutiaDlazdice({ ...z, konfig: konfig02({ pur: [vyskyt02('x')] }) }, { id: 'kurenar', nazov: 'Kurenársky materiál' }, [povodna])).toBeNull()
    // modul bez pôvodných položiek – nič
    expect(oznamZapnutiaDlazdice({ ...z, povodne: null }, dl, [povodna])).toBeNull()
  })

  it('Kontrola pred odoslaním: nové bez ceny menom zvlášť od pôvodných; bez pôvodných alebo bez nových ako doteraz', () => {
    const r0 = rozpocet0102()
    const defs: Definicie = { [DEFINICIA_01_ID]: definicia01(), [DEFINICIA_02_ID]: d02 }
    const s1 = aplikuj(r0, [
      { typ: 'sekcia.pridaj', modul: 'stavba-material', sekcia: { id: 's1', nazov: 'Materiál' } },
      { typ: 'polozka.pridaj', modul: 'stavba-material', sekciaId: 's1', polozka: novaPolozka('p1', { predmet: 'Zrkadlo Float s opracovaním', mj: 'm2', mnozstvo: '4.02', katalogPolozkaId: zrkadlo }) },
      { typ: 'polozka.pridaj', modul: 'stavba-material', sekciaId: 's1', polozka: novaPolozka('p2', { predmet: 'Iné', mj: 'ks', mnozstvo: '1' }) },
    ])
    const brzda = (r: Rozpocet) => obsahPonuky(r, vypocitajZakazku(r)).brzdy.find((b) => b.kod === 'stavba-material')
    expect(t(brzda(s1)?.text)).toBe('2 položky bez ceny')
    const k = konfig02({ zrkadlo: [vyskyt02('z1')], kurenar: [vyskyt02('k1')] })
    const s2 = aplikuj(s1, operacieKonfiguratora(s1, defs, { modul: 'stavba-material', konfig: k }, noveId))
    expect(t(brzda(s2)?.text)).toBe('2 nové bez ceny – Kurenársky materiál, Zrkadlo Float s opracovaním · 2 pôvodné bez ceny')
    // bez pôvodných: ako doteraz
    const bezPovodnych = aplikuj(r0, operacieKonfiguratora(r0, defs, { modul: 'stavba-material', konfig: k }, noveId))
    expect(t(brzda(bezPovodnych)?.text)).toBe('2 položky bez ceny')
  })
})

describe('a-B3 – druh vlastnej miestnosti: štart ju zoberie', () => {
  const d17 = definicia17()
  const satnik = miestnost('m8', 'Šatník', 8, [])

  it('bez druhu karta povie kratšie a kde druh nastaviť; s druhom „izba“ ju „Do každej izby“ zoberie a veta zmizne', () => {
    const z = (m: Miestnost[]): ZakladPohladu => ({ definicia: d17, konfig: prazdnyKonfig17(), miestnosti: m, vypocet: V, prirazka: '0.2', cenyDefinicie: null, sablony: SABLONY })
    const bez = rychleStarty(z([...miestnostiVzoru(), satnik])).find((s) => s.id === 'izby')!
    expect(bez.nepridane).toBe(`Šatník nemá druh – štart ju vynecháva. ${VETA_KDE_DRUH}`)
    const sDruhom = { ...satnik, znacky: ['izba'] }
    expect(rychleStarty(z([...miestnostiVzoru(), sDruhom])).find((s) => s.id === 'izby')!.nepridane).toBeNull()
    const p = pridajZoStartu(d17, start(d17, 'izby'), prazdnyKonfig17(), [...miestnostiVzoru(), sDruhom], V, idVyskytov('k'))
    expect(Object.values(p.konfig.dlazdice).some((s) => s.vyskyty.some((v) => v.rozmiestnenie?.miestnosti.m8 !== undefined))).toBe(true)
  })
})

describe('b-B3 – prázdny konfigurátor berie najnovšiu podobu', () => {
  const STARA = DEFINICIA_01_ID
  const NOVA = '44444444-4444-4444-8444-444444444444'
  const def = definicia01()
  const nova: DefiniciaKonfiguratora = { ...def, kroky: def.kroky.slice(0, -1) }
  const defs = { [STARA]: def, [NOVA]: nova }
  const prazdna = prazdnyKonfig()
  const plna = { ...prazdnyKonfig(), dlazdice: { malba: { zapnuta: true, vyskyty: [{ id: 'v1', parametre: {}, miestnosti: ['m1'], vlastne: null, kusy: null, rozmer: null, sucasti: {} }] } } }

  it('obsah z dlaždíc = zapnutá dlaždica alebo vlastná dlaždica (to isté pravidlo ako editor – `maObsahZDlazdic`, B3)', () => {
    expect(bezObsahuZDlazdic(prazdna)).toBe(true)
    expect(bezObsahuZDlazdic(plna)).toBe(false)
    // zapnutá aj bez výskytu = obsah; vypnutá so zapamätanými výskytmi nie
    expect(bezObsahuZDlazdic({ ...plna, dlazdice: { malba: { zapnuta: true, vyskyty: [] } } })).toBe(false)
    expect(bezObsahuZDlazdic({ ...plna, dlazdice: { malba: { zapnuta: false, vyskyty: plna.dlazdice.malba.vyskyty } } })).toBe(true)
    // vlastná dlaždica = obsah (konfigurátor ostáva na svojej podobe – vlastná položka sa nestratí)
    const krok = def.kroky.at(-1)!.id
    const vlastna = { ...prazdna, vlastneDlazdice: [{ id: 'x1', krok, nazov: 'Vlastná', mj: 'ks', katalog: null, mnozstvo: 'kusy' as const }] }
    expect(bezObsahuZDlazdic(vlastna)).toBe(false)
    expect(podobaKonfiguratora(vlastna, STARA, NOVA, true, defs)).toBe(STARA)
  })

  it('podoba: prázdny v upraviteľnej verzii = najnovšia; plný, uzamknutý, neznáma najnovšia = pripnutá; bez volieb = zo stránky', () => {
    expect(podobaKonfiguratora(prazdna, STARA, NOVA, true, defs)).toBe(NOVA)
    expect(podobaKonfiguratora(plna, STARA, NOVA, true, defs)).toBe(STARA)
    expect(podobaKonfiguratora(prazdna, STARA, NOVA, false, defs)).toBe(STARA)
    expect(podobaKonfiguratora(prazdna, STARA, undefined, true, defs)).toBe(STARA)
    expect(podobaKonfiguratora(prazdna, STARA, NOVA, true, { [STARA]: def })).toBe(STARA)
    expect(podobaKonfiguratora(null, NOVA, NOVA, true, defs)).toBe(NOVA)
    // pripnutá, ktorú rám nepozná – podoba stránky
    expect(podobaKonfiguratora({ ...plna, definiciaId: 'nezname' }, STARA, NOVA, true, defs)).toBe(STARA)
    expect(vPodobe(prazdna, NOVA)).toEqual({ ...prazdna, definiciaId: NOVA })
    expect(vPodobe(prazdna, STARA)).toBe(prazdna)
  })

  it('„Začať odznova“ prejde na najnovšiu (vlastné položky a voľby zmiznú ako doteraz); bez nej ostáva', () => {
    expect(zacatOdznova(plna, NOVA)).toEqual(prazdnyKonfigAkcie(NOVA))
    expect(zacatOdznova(plna)).toEqual(prazdnyKonfigAkcie(STARA))
  })

  it('strážca: prázdny konfigurátor smie prejsť na inú podobu (prvá zmena, Začať odznova, Vrátiť); plný nie', () => {
    const r0 = rozpocet0102(prazdna)
    const vsetky: Definicie = { ...defs, [DEFINICIA_02_ID]: definicia02() }
    const aktivne = { 'stavba-praca': NOVA }
    const r1 = aplikuj(r0, operacieKonfiguratora(r0, vsetky, { modul: 'stavba-praca', konfig: plna }, noveId))
    // prvá zmena prázdneho konfigurátora rovno v novej podobe
    const prva = operacieKonfiguratora(r0, vsetky, { modul: 'stavba-praca', konfig: { ...plna, definiciaId: NOVA } }, noveId)
    expect(overGenerovaneRiadky(r0, aplikuj(r0, prva), vsetky, aktivne)).toBeNull()
    // „Začať odznova“ (plný → prázdny v novej) a jeho Vrátiť (prázdny v novej → plný v starej)
    const odznova = operacieKonfiguratora(r1, vsetky, { modul: 'stavba-praca', konfig: zacatOdznova(r1.moduly[0]!.konfig!, NOVA) }, noveId)
    const r2 = aplikuj(r1, odznova)
    expect(overGenerovaneRiadky(r1, r2, vsetky, aktivne)).toBeNull()
    const spat = operacieKonfiguratora(r2, vsetky, { modul: 'stavba-praca', konfig: r1.moduly[0]!.konfig }, noveId)
    expect(overGenerovaneRiadky(r2, aplikuj(r2, spat), vsetky, aktivne)).toBeNull()
    // plný konfigurátor do inej podoby s obsahom – nie
    const zmena = operacieKonfiguratora(r1, vsetky, { modul: 'stavba-praca', konfig: { ...r1.moduly[0]!.konfig!, definiciaId: NOVA } }, noveId)
    expect(overGenerovaneRiadky(r1, aplikuj(r1, zmena), vsetky, aktivne)).toBe('Zákazka ostáva na svojej podobe konfigurátora – revíziu nemožno zmeniť.')
  })
})
