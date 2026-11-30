import { describe, expect, it } from 'vitest'
import type { Miestnost } from '@/lib/kalkulacia'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { DefiniciaKonfiguratora, KonfigModulu } from '@/lib/kalkulacia/konfigurator/typy'
import { pridajVlastnuPracu, type KontextAkcie } from '@/lib/konfigurator/dynamicky/akcie'
import { dlazdicePrikazu } from '@/lib/konfigurator/dynamicky/prace'
import { MODULY } from '@/lib/moduly'
import { idVyskytov, miestnostiVzoru } from '@/lib/testy/konfigurator'
import { definicia09, konfig09, vec09 } from '@/lib/testy/sanita'
import { vyhodnotSuvislosti } from '@/lib/ai/suvislosti'
import type { Rozpocet } from '@/lib/kalkulacia'
import { praceSuvislosti } from '@/lib/konfigurator/dynamicky/suvislosti'
import { operacieKonfiguratora } from '@/lib/konfigurator/dynamicky/zosuladenie'
import { aplikujDavku } from '@/lib/operacie'
import { DEFINICIA_01_ID, definicia01, prazdnyKonfig, rozpocet01 } from '@/lib/testy/konfigurator'
import { konfig01Kupelna } from '@/lib/testy/sanita'
import { definiciaVyrobkov, idDefinicie, idKatalogu, konfigVyrobkov, prazdnyKonfigVyrobkov, rozpocetVyrobkov, vecV } from '@/lib/testy/vyrobky'
import { poBehuPrikazu, strazBehu } from './beh'
import { dlazdicaPolozky, miestaRiadkov, polozkyZapnutychDlazdic, vetyDoMiestnosti, zapniDoMiestnosti } from './do-miestnosti'
import { krokPoziadaviek, odkazySuvislosti } from './odkazy-suvislosti'
import { nazvyNavrhu, textVlastnejPolozky, vlastnaPolozkaSuvislosti } from './vlastna-polozka'
import { DEFINICIA_11_ID, definicia11, konfig11 } from '@/lib/testy/dvere'
import { adresaKroku } from '@/lib/konfigurator/ciel'
import { PRAVIDLA } from '@/lib/ai/suvislosti'
import { vyhodnotZvycajne, type PravidloZvycajne } from './zvycajne'
import { cielePrechodov } from './obrazovky'
import { rozpoznajPrikaz, type KontextPrikazu, type Rozpoznanie } from './prikaz'
import { zmenyPrikazu, zmenZPrikazu } from './upravy'

const M = miestnostiVzoru()
const KOD_09 = 'baterie-sanita-obklad-dlazba-radiatory'
const ka = (definicia: DefiniciaKonfiguratora, miestnosti: readonly Miestnost[] = M): KontextAkcie => ({ definicia, miestnosti, vypocet: V, noveId: idVyskytov('k23') })
/** pevné medzery (NB) → bežné, kvôli čitateľnosti očakávaní */
const bez = (t: string) => t.replace(/[\u00a0\u202f]/g, ' ')

/** Kontext panela v Skladaní konfigurátora `kod` (ako `kontextPrikazu` v `AgentKontext`). */
function sk(kod: string, def: DefiniciaKonfiguratora, konfig: KonfigModulu, miestnosti: readonly Miestnost[] = M): KontextPrikazu {
  return {
    obrazovka: 'skladanie',
    vZakazke: true,
    skripty: [],
    konfiguratory: MODULY.map((m) => ({ kod: m.kod, nazov: m.nazov, zapnuty: true })),
    miestnosti: [],
    ciele: cielePrechodov('rozpoctar', { prvyKonfigurator: 'stavba-praca' }),
    dlazdice: dlazdicePrikazu(def, konfig, null, miestnosti),
    miestnostiZakazky: miestnosti.map((m) => ({ kod: m.kod, nazov: m.nazov })),
    otvoreny: kod,
    zmeny: zmenyPrikazu(def, konfig),
  }
}

/** 09 s umývadlom a sprchou v Kúpeľni a vlastnou položkou „Bidet závesný s batériou“ (P5a). */
function sBidetom(): { def: DefiniciaKonfiguratora; konfig: KonfigModulu } {
  const def = definicia09()
  const v = pridajVlastnuPracu(ka(def), konfig09({ umyvadlo: [vec09('u1', { m5: 1 })], sprcha: [vec09('s1', { m5: 1 })] }), { krok: 'kupelna', nazov: 'Bidet závesný s batériou', mj: 'ks', cena: '210', zdroj: 'kusy', katalog: null }, { prirazka: '0.2', predajKatalogu: null })
  if (!v.ok) throw new Error(v.chyba)
  return { def, konfig: v.konfig }
}

describe('kolo k23 a-B5 – dvojťuk na Spustiť', () => {
  it('druhý ťuk počas behu (pomalá sieť) sa zahodí; po dobehnutí ide ďalší príkaz; stav tlačidla true → false', async () => {
    const zmeny: boolean[] = []
    const s = strazBehu((b) => zmeny.push(b))
    let pustit: () => void = () => {}
    let behov = 0
    const pomaly = () =>
      new Promise<void>((r) => {
        behov++
        pustit = r
      })
    const prvy = s.spusti(pomaly)
    expect(s.bezi).toBe(true)
    // dvojťuk: druhý ťuk príde, kým prvý čaká na server
    expect(await s.spusti(pomaly)).toBe(false)
    expect(behov).toBe(1)
    pustit()
    expect(await prvy).toBe(true)
    expect(s.bezi).toBe(false)
    expect(zmeny).toEqual([true, false])
    // ďalší príkaz po dobehnutí ide
    const treti = s.spusti(async () => {
      behov++
    })
    expect(await treti).toBe(true)
    expect(behov).toBe(2)
  })

  it('chyba behu stráž uvoľní (Spustiť znova ide)', async () => {
    const s = strazBehu()
    await expect(
      s.spusti(async () => {
        throw new Error('sieť')
      }),
    ).rejects.toThrow('sieť')
    expect(s.bezi).toBe(false)
    expect(await s.spusti(async () => {})).toBe(true)
  })

  it('pole sa vyprázdni iba po príkaze, ktorý zákazku zmenil (nový krok histórie)', () => {
    expect(poBehuPrikazu(3, 4)).toEqual({ vyprazdnit: true })
    expect(poBehuPrikazu(null, 1)).toEqual({ vyprazdnit: true })
    // otázka čipmi, „Nič sa nezmenilo“, návrh AI – text ostáva na opravu
    expect(poBehuPrikazu(3, 3)).toEqual({ vyprazdnit: false })
    expect(poBehuPrikazu(null, null)).toEqual({ vyprazdnit: false })
  })
})

describe('kolo k23 a-B4 – „zmeň batériu na …“ netrafí vlastnú položku bez volieb', () => {
  it('„zmeň batériu na podomietkovú“ = batéria umývadla (nie Bidet závesný s batériou), „… na nástennú“ = sprcha', () => {
    const { def, konfig } = sBidetom()
    const k = sk(KOD_09, def, konfig)
    const r = rozpoznajPrikaz('zmeň batériu na podomietkovú', k)
    expect(r).toMatchObject({ druh: 'zmenit', dlazdice: ['umyvadlo'], ciel: { druh: 'volba', dlazdica: 'umyvadlo', parameter: 'bat', volba: 'podom' }, moznosti: [] })
    const v = zmenZPrikazu(ka(def), konfig, r as Extract<Rozpoznanie, { druh: 'zmenit' }>)
    expect(v.vety.map(bez)).toEqual(['Umývadlo – Kúpeľňa: batéria stojanková → podomietková.'])
    expect(v.konfig.dlazdice.umyvadlo?.vyskyty[0]?.parametre.bat).toBe('podom')
    expect(rozpoznajPrikaz('zmeň batériu na nástennú', k)).toMatchObject({ dlazdice: ['sprcha'], ciel: { dlazdica: 'sprcha', parameter: 'bat', volba: 'nastenna' } })
  })

  it('bez inej dlaždice s takou voľbou ostáva doterajšie: vlastná položka „nemá voľbu“', () => {
    const { def, konfig } = sBidetom()
    const k = sk(KOD_09, def, konfig)
    // „na zlatú“ nemá žiadna dlaždica – cieľ ostáva bidet a veta povie, že voľbu nemá
    const r = rozpoznajPrikaz('zmeň batériu na zlatú', k)
    expect(r).toMatchObject({ druh: 'zmenit', ciel: null, moznosti: [] })
    expect((r as Extract<Rozpoznanie, { druh: 'zmenit' }>).dlazdice).toHaveLength(1)
    expect((r as Extract<Rozpoznanie, { druh: 'zmenit' }>).dlazdice[0]).toMatch(/^x-/)
  })

  it('voľbu má viac dlaždíc → otázka čipmi medzi nimi (vlastná položka medzi nimi nie je)', () => {
    const bat = { id: 'bat', nazov: 'Batéria', volby: [{ id: 'podom', nazov: 'Podomietková', kratko: null }, { id: 'stoj', nazov: 'Stojanková', kratko: null }] }
    const k: KontextPrikazu = {
      ...sk(KOD_09, definicia09(), konfig09({})),
      dlazdice: [
        { id: 'x-bidet', nazov: 'Bidet závesný s batériou', krok: 'Kúpeľňa a WC', zapnuta: true },
        { id: 'umyvadlo', nazov: 'Umývadlo', krok: 'Kúpeľňa a WC', zapnuta: true },
        { id: 'drez', nazov: 'Drez', krok: 'Kuchyňa', zapnuta: true },
      ],
      zmeny: [
        { id: 'umyvadlo', parametre: [bat] },
        { id: 'drez', parametre: [bat] },
      ],
    }
    const r = rozpoznajPrikaz('zmeň batériu na podomietkovú', k)
    expect(r).toMatchObject({ druh: 'zmenit', dlazdice: ['umyvadlo', 'drez'], ciel: null })
    expect((r as Extract<Rozpoznanie, { druh: 'zmenit' }>).moznosti.map((x) => x.dlazdica)).toEqual(['umyvadlo', 'drez'])
  })
})

/** Rozpočet s generovanými riadkami modulu `kod` (zosúladenie ako v aplikácii). */
function sRiadkami(r: Rozpocet, def: DefiniciaKonfiguratora, kod: string, konfig: KonfigModulu): Rozpocet {
  let n = 0
  const a = aplikujDavku(r, operacieKonfiguratora(r, { [konfig.definiciaId]: def }, { modul: kod, konfig }, () => `r-${++n}`))
  if (!a.ok) throw new Error(a.chyba.dovod)
  return a.rozpocet
}

describe('kolo k23 a-B3 – „Pridať prácu“ do miestností výskytu, ktorý súvislosť spustil', () => {
  const DEF = definicia01()
  const r01 = (konfig: KonfigModulu) => sRiadkami(rozpocet01(), DEF, 'stavba-praca', konfig)
  const spustace = (r: Rozpocet, pravidlo: string) => vyhodnotSuvislosti(r, 'stavba-praca').find((x) => x.pravidlo === pravidlo)?.spustace.map((x) => x.id) ?? []

  it('dlažba v Kúpeľni a WC → Nivelizácia iba Kúpeľňa, WC (nie celý byt) a veta ich menuje; súvislosť je potom splnená', () => {
    const konfig = konfig01Kupelna()
    const r = r01(konfig)
    expect(vyhodnotSuvislosti(r, 'stavba-praca').find((x) => x.pravidlo === 'dlazba-nivelizacia')).toMatchObject({ stav: 'chyba', text: 'Dlažba nemá niveláciu' })
    expect(praceSuvislosti({ rozpocet: r, modulKod: 'stavba-praca', definicia: DEF, definiciaId: DEFINICIA_01_ID }).prace.get('dlazba-nivelizacia')?.dlazdica).toBe('nivelizacia')
    const miesta = miestaRiadkov(r.moduly[0]!, spustace(r, 'dlazba-nivelizacia'), r.miestnosti)
    expect(miesta).toEqual({ kody: ['m5', 'm6'] })
    const v = zapniDoMiestnosti(ka(DEF), konfig, 'nivelizacia', miesta)
    expect(v.konfig.dlazdice.nivelizacia).toMatchObject({ zapnuta: true, vyskyty: [{ miestnosti: ['m5', 'm6'], vlastne: null }] })
    expect(v.kam).toEqual({ druh: 'miestnosti', kody: ['m5', 'm6'] })
    expect(bez(vetyDoMiestnosti(v, 'Nivelizácia', DEF, r.miestnosti).hlavna)).toBe('Pridaná práca: Nivelizácia – Kúpeľňa, WC.')
    expect(vyhodnotSuvislosti(r01(v.konfig), 'stavba-praca').find((x) => x.pravidlo === 'dlazba-nivelizacia')).toMatchObject({ stav: 'splnene' })
  })

  it('platí pre všetky „Pridať prácu“: obklad bez silikónu → Silikónovanie sa ráta z miestností obkladu a veta to povie', () => {
    const konfig = konfig01Kupelna()
    const bezSilikonu = { ...konfig, dlazdice: Object.fromEntries(Object.entries(konfig.dlazdice).filter(([id]) => id !== 'silikon')) }
    const r = r01(bezSilikonu)
    expect(vyhodnotSuvislosti(r, 'stavba-praca').find((x) => x.pravidlo === 'obklad-sparovanie')).toMatchObject({ stav: 'chyba', text: 'Obklad nemá silikón' })
    const miesta = miestaRiadkov(r.moduly[0]!, spustace(r, 'obklad-sparovanie'), r.miestnosti)
    expect(miesta?.kody).toEqual(['m5'])
    const v = zapniDoMiestnosti(ka(DEF), bezSilikonu, 'silikon', miesta)
    expect(v.vyskyt).not.toBeNull()
    expect(bez(vetyDoMiestnosti(v, 'Silikónovanie', DEF, r.miestnosti).hlavna)).toBe('Pridaná práca: Silikónovanie – ráta sa z miestností, kde je obklad stien.')
  })

  it('dlažba vo všetkých miestnostiach → „– celý byt“; dlaždica na kusy povie, že sa neráta po miestnostiach', () => {
    const vsetky = { kody: ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7'] }
    const v = zapniDoMiestnosti(ka(DEF), prazdnyKonfig(), 'nivelizacia', vsetky)
    expect(bez(vetyDoMiestnosti(v, 'Nivelizácia', DEF, M).hlavna)).toBe('Pridaná práca: Nivelizácia – celý byt.')
    const kusy = zapniDoMiestnosti(ka(DEF), prazdnyKonfig(), 'otvorDv', { kody: ['m5'] })
    expect(kusy.kam).toEqual({ druh: 'bezMiestnosti' })
    expect(vetyDoMiestnosti(kusy, 'Úprava dverného otvoru', DEF, M).hlavna).toBe('Pridaná práca: Úprava dverného otvoru – ráta sa za celý byt, nie po miestnostiach.')
  })

  it('spúšťač bez miestností (vlastné množstvo, pôvodná položka) → ako klik (predvolené miestnosti), veta ich povie; zapnutú dlaždicu nemení', () => {
    const konfig = konfig01Kupelna()
    const dlazba = konfig.dlazdice.dlazba!.vyskyty[0]!
    const vlastne = { ...konfig, dlazdice: { ...konfig.dlazdice, dlazba: { zapnuta: true, vyskyty: [{ ...dlazba, vlastne: '6' }] } } }
    const r = r01(vlastne)
    expect(miestaRiadkov(r.moduly[0]!, spustace(r, 'dlazba-nivelizacia'), r.miestnosti)).toBeNull()
    expect(miestaRiadkov({ polozky: [], konfig: null }, ['x'], M)).toBeNull()
    const v = zapniDoMiestnosti(ka(DEF), vlastne, 'nivelizacia', null)
    expect(bez(vetyDoMiestnosti(v, 'Nivelizácia', DEF, M).hlavna)).toBe('Pridaná práca: Nivelizácia – celý byt.')
    expect(zapniDoMiestnosti(ka(DEF), v.konfig, 'nivelizacia', { kody: ['m5'] })).toMatchObject({ vyskyt: null, kam: null })
    expect(zapniDoMiestnosti(ka(DEF), v.konfig, 'neznama', { kody: ['m5'] })).toMatchObject({ vyskyt: null })
  })

  it('zapamätané výskyty vypnutej dlaždice sa nahradia jedným výskytom s miestnosťami spúšťača; predvolené voľby povie veta', () => {
    const k = ka(DEF)
    const zapnuta = zapniDoMiestnosti(k, prazdnyKonfig(), 'nivelizacia', { kody: ['m1', 'm2'] }).konfig
    const vypnuta = { ...zapnuta, dlazdice: { ...zapnuta.dlazdice, nivelizacia: { ...zapnuta.dlazdice.nivelizacia!, zapnuta: false } } }
    const v = zapniDoMiestnosti(k, vypnuta, 'nivelizacia', { kody: ['m5'] })
    expect(v.konfig.dlazdice.nivelizacia?.vyskyty.map((x) => x.miestnosti)).toEqual([['m5']])
    expect(v.ponechane.length).toBeGreaterThan(0)
    expect(vetyDoMiestnosti(v, 'Nivelizácia', DEF, M).dalsie[0]).toMatch(/^Predvolené voľby ostali: /)
    expect(vetyDoMiestnosti({ kam: { druh: 'miestnosti', kody: ['m5'] }, ponechane: [] }, 'Materiál', DEF, M, { material: true }).hlavna).toBe('Pridaný materiál: Materiál – Kúpeľňa.')
  })
})

describe('kolo k23 b-A3 – „Zvyčajne aj → Pridať“ zapne dlaždicu do miestnosti výskytu, ktorý pravidlo spustil', () => {
  const KOD = 'kovovyroba'
  const DEF = definiciaVyrobkov(KOD)
  const RAM = idKatalogu(KOD, 'RÁM PRE ZRKADLO')
  const ZRKADLO = idKatalogu(KOD, 'Zrkadlo')
  const pravidlo: PravidloZvycajne = { id: 'p1', modul: KOD, akId: ZRKADLO, akNazov: 'Zrkadlo', pridatId: RAM, pridatNazov: 'RÁM PRE ZRKADLO', pravidlo: { druh: 'cennik' }, pocet: 3, z: 3 }
  const r08 = (konfig: KonfigModulu) => sRiadkami(rozpocetVyrobkov(KOD, konfig), DEF, KOD, konfig)

  it('RÁM rieši dlaždica Kovový rám zrkadla: zrkadlo 2× v Kúpeľni → rám 2× v Kúpeľni, veta s miestnosťou; ponuka potom zmizne', () => {
    const konfig = konfigVyrobkov(KOD, { zrkadlo: [vecV('z1', { m5: 2 })] })
    expect(konfig.definiciaId).toBe(idDefinicie(KOD))
    const r = r08(konfig)
    const modul = r.moduly[0]!
    expect(vyhodnotZvycajne(modul, [pravidlo]).map((x) => x.pridatNazov)).toEqual(['RÁM PRE ZRKADLO'])
    const ciel = dlazdicaPolozky(DEF, konfig, RAM)
    expect(ciel).toMatchObject({ dlazdica: { id: 'ram', nazov: 'Kovový rám zrkadla' }, krok: { id: 'vyrobky' }, zapnuta: false })
    const miesta = miestaRiadkov(modul, modul.polozky.filter((p) => p.katalogPolozkaId === ZRKADLO).map((p) => p.id), r.miestnosti)
    expect(miesta).toEqual({ kody: ['m5'], kusy: { m5: 2 } })
    const v = zapniDoMiestnosti(ka(DEF), konfig, 'ram', miesta)
    expect(v.konfig.dlazdice.ram?.vyskyty.map((x) => x.rozmiestnenie)).toEqual([{ miestnosti: { m5: '2' }, inde: '0' }])
    expect(bez(vetyDoMiestnosti(v, 'Kovový rám zrkadla', DEF, r.miestnosti).hlavna)).toBe('Pridané: Kovový rám zrkadla – Kúpeľňa 2×.')
    // vec už v zákazke (z dlaždice): ponuka sa neukáže
    const po = r08(v.konfig)
    expect(vyhodnotZvycajne(po.moduly[0]!, [pravidlo])).toEqual([])
  })

  it('rám zo zapnutej dlaždice (aj keď riadok nesie inú položku) – ponuka sa neukáže; bez dlaždice ostáva ako doteraz', () => {
    const konfig = konfigVyrobkov(KOD, { zrkadlo: [vecV('z1', { m5: 1 })], ram: [vecV('r1', { m5: 1 })] })
    const modul = { kod: KOD, polozky: [{ katalogPolozkaId: ZRKADLO }] }
    expect(vyhodnotZvycajne(modul as never, [pravidlo], polozkyZapnutychDlazdic(DEF, konfig))).toEqual([])
    expect(vyhodnotZvycajne(modul as never, [pravidlo], polozkyZapnutychDlazdic(DEF, prazdnyKonfigVyrobkov(KOD)))).toHaveLength(1)
    expect(vyhodnotZvycajne(modul as never, [pravidlo])).toHaveLength(1)
    // položka, ktorú nerieši žiadna dlaždica
    expect(dlazdicaPolozky(DEF, konfig, 'iny-katalog')).toBeNull()
    // rám zapnutý → „je v dlaždici … – pridajte ju tam“ (zapnúť sa nedá)
    expect(dlazdicaPolozky(DEF, konfig, RAM)).toMatchObject({ dlazdica: { id: 'ram' }, zapnuta: true })
  })
})

describe('kolo k23 a-C4 – súvislosť do iného konfigurátora má „Otvoriť“ so skokom na krok', () => {
  const DEF01 = definicia01()
  const DEF11 = definicia11()
  const konfiguratory = { definicie: { [DEFINICIA_01_ID]: DEF01, [DEFINICIA_11_ID]: DEF11 }, aktivne: { 'stavba-praca': DEFINICIA_01_ID, dvere: DEFINICIA_11_ID } }

  /** Zákazka s 01 (bez Interiérových dverí) a 11 (otočné dvere v Obývačke). */
  function zakazka(): Rozpocet {
    const r01 = rozpocet01(prazdnyKonfig())
    const m = r01.moduly[0]!
    const r: Rozpocet = { ...r01, moduly: [m, { ...m, kod: 'dvere', poradie: 11, nazov: 'Dvere', skupina: 'povrchy', konfig: null }] }
    return sRiadkami(r, DEF11, 'dvere', konfig11({ otocne: [vecV('o1', { m1: 1 })] }))
  }

  it('„Dvere nemajú osadenie“ – veta bez slova „položka“, odkaz „Otvoriť Stavbu – práca“ na krok Dvere', () => {
    const r = zakazka()
    const k = vyhodnotSuvislosti(r, 'dvere').find((x) => x.pravidlo === 'dvere-zarubna-kovanie-osadenie')
    expect(k).toMatchObject({ stav: 'chyba', text: 'Dvere nemajú osadenie', poznamka: 'Osadenie patrí do konfigurátora „Stavba – práca“.' })
    expect(k?.poznamka).not.toMatch(/položk/)
    expect(k?.ine.map((x) => [x.kod, x.poziadavky.map((z) => z.kod)])).toEqual([['stavba-praca', ['osadenie']]])
    expect(odkazySuvislosti(r, konfiguratory, k?.ine ?? [])).toEqual([{ kod: 'stavba-praca', href: adresaKroku('stavba-praca', DEF01, 'dvere'), text: 'Otvoriť Stavbu – práca' }])
    expect(adresaKroku('stavba-praca', DEF01, 'dvere')).toMatch(/\?krok=3$/)
  })

  it('krok podľa textov definície (šablóna riadku „Osadenie interiérových dverí“); nič nesedí = začiatok; konfigurátor mimo zákazky bez odkazu', () => {
    const osadenie = PRAVIDLA.find((p) => p.kod === 'dvere-zarubna-kovanie-osadenie')!.poziadavky.filter((z) => z.kod === 'osadenie')
    expect(krokPoziadaviek(DEF01, { vlastneDlazdice: [] }, osadenie)).toBe('dvere')
    expect(krokPoziadaviek(DEF01, { vlastneDlazdice: [] }, [{ kod: 'x', nazov: 'x', nominativ: 'X', vzory: ['xyzw'], novaPolozka: 'X' }])).toBeNull()
    const r = zakazka()
    // klasický konfigurátor (bez definície) – začiatok konfigurátora
    expect(odkazySuvislosti(r, { definicie: {}, aktivne: {} }, [{ kod: 'stavba-praca', poziadavky: osadenie }])).toEqual([{ kod: 'stavba-praca', href: adresaKroku('stavba-praca', null, null), text: 'Otvoriť Stavbu – práca' }])
    expect(odkazySuvislosti(r, konfiguratory, [{ kod: 'okna', poziadavky: osadenie }])).toEqual([])
    // iný konfigurátor než Stavba: „Otvoriť konfigurátor …“
    expect(odkazySuvislosti(r, konfiguratory, [{ kod: 'dvere', poziadavky: osadenie }])[0]?.text).toBe('Otvoriť konfigurátor Dvere')
  })
})

describe('kolo k23 a-B8 – „Pridať položku“ v konfigurátore s dlaždicami otvorí vlastnú položku kroku s názvom', () => {
  const DEF = definicia01()
  const r01 = (konfig: KonfigModulu) => sRiadkami(rozpocet01(), DEF, 'stavba-praca', konfig)

  it('Sprchový kút bez hydroizolácie → „Vlastná práca“ v kroku spúšťača s názvom „Hydroizolácia sprchového kúta“', () => {
    const r = r01(konfig01Kupelna())
    const k = vyhodnotSuvislosti(r, 'stavba-praca').find((x) => x.pravidlo === 'sprcha-hydroizolacia')
    expect(k).toMatchObject({ stav: 'chyba', text: 'Sprchový kút nemá hydroizoláciu' })
    const nazvy = nazvyNavrhu(k!.novyNavrh!.operacie)
    expect(nazvy).toEqual(['Hydroizolácia sprchového kúta'])
    const v = vlastnaPolozkaSuvislosti(DEF, r.moduly[0]!, k!.spustace.map((x) => x.id), nazvy)
    expect(v).toMatchObject({ nazov: 'Hydroizolácia sprchového kúta', formular: 'Vlastná práca' })
    // krok výskytu, ktorý súvislosť spustil (a má vlastnú prácu)
    const krokSpustaca = DEF.kroky.find((kr) => kr.id === (v as { krok: string }).krok)
    expect(krokSpustaca?.vlastnaPraca).toBe(true)
    expect(textVlastnejPolozky(v!)).toBe(`Vlastná práca v kroku ${krokSpustaca?.nazov}: Hydroizolácia sprchového kúta`)
  })

  it('krok spúšťača bez vlastnej položky → prvý krok s ňou; konfigurátor bez nej → veta, kam vec patrí; nič na pridanie = null', () => {
    const r = r01(konfig01Kupelna())
    const k = vyhodnotSuvislosti(r, 'stavba-praca').find((x) => x.pravidlo === 'sprcha-hydroizolacia')!
    const ids = k.spustace.map((x) => x.id)
    const bezSpustaca = { ...DEF, kroky: DEF.kroky.map((kr, i) => ({ ...kr, vlastnaPraca: i === 0 })) }
    expect(vlastnaPolozkaSuvislosti(bezSpustaca, r.moduly[0]!, ids, ['Hydroizolácia'])).toMatchObject({ krok: DEF.kroky[0]!.id, nazov: 'Hydroizolácia' })
    const bez = { ...DEF, kroky: DEF.kroky.map((kr) => ({ ...kr, vlastnaPraca: false })) }
    const v = vlastnaPolozkaSuvislosti(bez, r.moduly[0]!, ids, ['Hydroizolácia sprchového kúta'])
    expect(v).toEqual({ bez: true, nazov: 'Hydroizolácia sprchového kúta' })
    expect(textVlastnejPolozky(v!)).toBe('Hydroizolácia sprchového kúta pridáte v tabuľke konfigurátora (⋯ → Upraviť v tabuľke).')
    expect(vlastnaPolozkaSuvislosti(DEF, r.moduly[0]!, ids, [])).toBeNull()
    expect(nazvyNavrhu([])).toEqual([])
  })
})
