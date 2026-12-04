import { describe, expect, it } from 'vitest'
import { BEZ_KONFIGURATOROV } from './konfigurator/ciel'
import { dlazdiceVPalete, filtrujPaletu, inicialy, MAX_POLOZIEK_PALETY, polozkyUctu, polozkyZakazkyVPalete, posunAktivnu, zakladnePolozkyPalety, type PolozkaPalety } from './paleta'
import { polozkySpravyVPalete } from './pohlady/sprava'
import { zakazkaSVolbami } from './testy/integracie'
import { DEFINICIA_01_ID } from './testy/konfigurator'
import { DEFINICIA_02_ID, definicie0102, konfig01, rozpocet0102, vyskyt } from './testy/material'

const ciel = (p: PolozkaPalety) => ('href' in p.ciel ? p.ciel.href : 'akcia')

describe('základ palety (Koncept 3 §4.8)', () => {
  it('Dashboard, Zákazky, Rozsiahle projekty, Diktátor a Nová zákazka; Len na čítanie bez Novej zákazky; žiadny rozcestník ani Zhrnutie', () => {
    expect(zakladnePolozkyPalety().map((p) => [p.tag, p.nazov, p.druh, ciel(p)])).toEqual([
      ['⌂', 'Dashboard', 'Obrazovka', '/'],
      ['≡', 'Zákazky', 'Obrazovka', '/zakazky'],
      ['▦', 'Rozsiahle projekty', 'Obrazovka', '/projekty'],
      ['DI', 'Diktátor', 'Obrazovka', '/diktator'],
      ['+', 'Nová zákazka', 'Akcia', '/zakazky?nova=1'],
    ])
    expect(zakladnePolozkyPalety({ novy: false }).map((p) => p.nazov)).toEqual(['Dashboard', 'Zákazky', 'Rozsiahle projekty', 'Diktátor'])
    const vsetko = [...zakladnePolozkyPalety(), ...polozkyZakazkyVPalete({ skladanie: 'okna', konfiguratory: ['okna'] })]
    expect(vsetko.some((p) => /zhrnutie|rozcestn/i.test(p.nazov))).toBe(false)
  })

  it('zákazka: päť krokov (Skladanie = prvý zapnutý konfigurátor) a jej konfigurátory v poradí skladania', () => {
    const z = polozkyZakazkyVPalete({ skladanie: 'stavba-praca', konfiguratory: ['stavba-praca', 'baterie-sanita-obklad-dlazba-radiatory', 'okna'] })
    expect(z.map((p) => [p.tag, p.nazov, p.druh, ciel(p)])).toEqual([
      ['1', 'Konfigurátory', 'Krok zákazky', '/konfiguratory'],
      ['2', 'Výmery', 'Krok zákazky', '/vymery'],
      ['3', 'Skladanie', 'Krok zákazky', '/modul/stavba-praca'],
      ['4', 'Ponuka', 'Krok zákazky', '/ponuka'],
      ['5', 'Harmonogram', 'Krok zákazky', '/harmonogram'],
      ['01', 'Stavba – práca', 'Konfigurátor zákazky', '/modul/stavba-praca'],
      ['09', 'Batérie / sanita / obklad / dlažba / radiátory', 'Konfigurátor zákazky', '/modul/baterie-sanita-obklad-dlazba-radiatory'],
      ['07', 'Okná', 'Konfigurátor zákazky', '/modul/okna'],
    ])
    // bez zapnutého konfigurátora vedie Skladanie na krok 1; neznámy kód sa vynechá
    const prazdna = polozkyZakazkyVPalete({ skladanie: null, konfiguratory: ['neznamy'] })
    expect(prazdna.map(ciel)).toEqual(['/konfiguratory', '/vymery', '/konfiguratory', '/ponuka', '/harmonogram'])
  })
})

describe('filtrujPaletu', () => {
  const zaklad = [...polozkyZakazkyVPalete({ skladanie: 'okna', konfiguratory: ['okna', 'dvere'] }), ...zakladnePolozkyPalety()]

  it('prázdny dopyt = celý základ', () => {
    expect(filtrujPaletu(zaklad, '')).toHaveLength(zaklad.length)
    expect(filtrujPaletu(zaklad, '   ')).toHaveLength(zaklad.length)
  })

  it('bez diakritiky aj s ňou: „okna“ → 07 Okná', () => {
    expect(filtrujPaletu(zaklad, 'okna').map((p) => `${p.tag} ${p.nazov}`)).toEqual(['07 Okná'])
    expect(filtrujPaletu(zaklad, 'OKNÁ').map((p) => p.tag)).toEqual(['07'])
  })

  it('kľúče hľadania: „krok“ → päť krokov, „konfigur“ → krok 1 a konfigurátory zákazky', () => {
    expect(filtrujPaletu(zaklad, 'krok').map((p) => p.nazov)).toEqual(['Konfigurátory', 'Výmery', 'Skladanie', 'Ponuka', 'Harmonogram'])
    expect(filtrujPaletu(zaklad, 'konfigur').map((p) => p.nazov)).toEqual(['Konfigurátory', 'Okná', 'Dvere'])
  })

  it('nič sa nenašlo', () => {
    expect(filtrujPaletu(zaklad, 'xyz')).toEqual([])
  })

  it('položky s odZnakov sa ukážu až od 2 znakov a najviac 24 riadkov', () => {
    const polozky: PolozkaPalety[] = Array.from({ length: 40 }, (_, i) => ({
      id: `polozka-${i}`,
      tag: '1',
      nazov: `Stierkovanie ${i}`,
      druh: 'Položka · Stavba – práca',
      odZnakov: 2,
      ciel: { href: '/modul/stavba-praca' },
    }))
    const vsetky = [...zaklad, ...polozky]
    expect(filtrujPaletu(vsetky, '').some((p) => p.id.startsWith('polozka-'))).toBe(false)
    expect(filtrujPaletu(vsetky, 's').some((p) => p.id.startsWith('polozka-'))).toBe(false)
    const vysledok = filtrujPaletu(vsetky, 'st')
    expect(vysledok).toHaveLength(MAX_POLOZIEK_PALETY)
    expect(vysledok[0]?.nazov).toBe('Stierkovanie 0')
  })
})

describe('posunAktivnu', () => {
  it('cyklicky dole aj hore', () => {
    expect(posunAktivnu(0, 3, 1)).toBe(1)
    expect(posunAktivnu(2, 3, 1)).toBe(0)
    expect(posunAktivnu(0, 3, -1)).toBe(2)
    expect(posunAktivnu(0, 0, 1)).toBe(0)
  })
})

describe('účet a Správa v palete', () => {
  const odhlasit = () => undefined

  it('iniciály mena na štítku Môj účet', () => {
    expect(inicialy('Eva Nováková')).toBe('EN')
    expect(inicialy('  Ján  Peter Malý ')).toBe('JM')
    expect(inicialy('admin')).toBe('AD')
    expect(inicialy('')).toBe('@')
  })

  it('účet a Správa až pri hľadaní; Správa po skupinách menu podľa roly', () => {
    const ucet = polozkyUctu({ meno: 'Eva Nováková', odhlasit })
    expect(ucet.map((p) => [p.tag, p.nazov, p.druh, ciel(p)])).toEqual([
      ['EN', 'Môj účet', 'Účet', '/ucet'],
      ['→', 'Odhlásiť sa', 'Účet', 'akcia'],
    ])
    const admin = [...zakladnePolozkyPalety(), ...ucet, ...polozkySpravyVPalete('admin')]
    expect(filtrujPaletu(admin, '').map((p) => p.nazov)).toEqual(['Dashboard', 'Zákazky', 'Rozsiahle projekty', 'Diktátor', 'Nová zákazka'])
    expect(filtrujPaletu(admin, 'pouzivat').map((p) => [p.nazov, p.druh, ciel(p)])).toEqual([['Používatelia', 'Správa · Firma', '/sprava/pouzivatelia']])
    expect(filtrujPaletu(admin, 'sprava').map((p) => p.nazov)).toEqual([
      'Položky a ceny',
      'Dodávatelia',
      'Ceny a prirážky',
      'Konfigurátory',
      'Jednotky a miestnosti',
      'Harmonogram a profesie',
      'Diktátor',
      'Firmy a ponuka',
      'Používatelia',
      'Agent',
      'História zmien',
    ])
    expect(filtrujPaletu(admin, 'kredit').map((p) => [p.nazov, ciel(p)])).toEqual([
      ['Agent', '/sprava/agent'],
      ['AI a kredit', '/sprava/agent?zalozka=ai'],
    ])
    expect(filtrujPaletu(admin, 'cennik').map((p) => p.nazov)).toEqual(['Položky a ceny', 'Dodávatelia', 'Ceny a prirážky'])
    expect(filtrujPaletu(admin, 'ucet').map((p) => p.nazov)).toEqual(['Môj účet'])
    expect(filtrujPaletu(admin, 'heslo').map((p) => p.nazov)).toEqual(['Môj účet'])
    expect(filtrujPaletu(admin, 'odhlas').map((p) => p.nazov)).toEqual(['Odhlásiť sa'])
    const rozpoctar = [...zakladnePolozkyPalety(), ...ucet, ...polozkySpravyVPalete('rozpoctar')]
    expect(filtrujPaletu(rozpoctar, 'pouzivat')).toEqual([])
    expect(filtrujPaletu(rozpoctar, 'sprava').map((p) => p.nazov)).toEqual([
      'Položky a ceny',
      'Dodávatelia',
      'Jednotky a miestnosti',
      'Harmonogram a profesie',
      'Diktátor',
    ])
  })
})

describe('dlaždice dynamických konfigurátorov v palete (§6.5)', () => {
  const z = zakazkaSVolbami()
  const dlazdice = dlazdiceVPalete(z.rozpocet, z.konfiguratory)

  it('„Dlažba“ s druhom „Dlaždica · Stavba – práca“ a štítkom 01 otvorí krok Podlahy; od 2 znakov, hľadá aj podľa kroku', () => {
    const najdene = filtrujPaletu(dlazdice, 'dlažba')
    expect(najdene.map((p) => [p.tag, p.nazov, p.druh, ciel(p)])).toEqual([['01', 'Dlažba', 'Dlaždica · Stavba – práca', '/modul/stavba-praca?krok=4']])
    expect(filtrujPaletu(dlazdice, 'd')).toEqual([])
    expect(filtrujPaletu(dlazdice, 'podlahy').map((p) => p.nazov)).toEqual(['Plávajúca podlaha', 'Dlažba'])
    // prvý krok bez parametra, posledný krok s vlastnou prácou zákazky (formulár „Vlastná práca“ v palete nie je)
    expect(dlazdice[0]).toMatchObject({ nazov: 'Priečky', ciel: { href: '/modul/stavba-praca' } })
    expect(filtrujPaletu(dlazdice, 'sušiak').map((p) => [p.nazov, ciel(p)])).toEqual([['Montáž sušiaka', '/modul/stavba-praca?krok=7']])
    expect(dlazdice.some((p) => p.nazov === 'Vlastná práca')).toBe(false)
    expect(new Set(dlazdice.map((p) => p.id)).size).toBe(dlazdice.length)
  })

  it('detaily kroku iba pri splnenej podmienke (obklad zapnutý); modul bez volieb s aktívnou definíciou má dlaždice tiež', () => {
    expect(dlazdice.some((p) => p.nazov === 'Jolly hrana')).toBe(true)
    const bezVolieb = { ...z.rozpocet, moduly: z.rozpocet.moduly.map((m) => (m.kod === 'stavba-praca' ? { ...m, konfig: null } : m)) }
    const prazdne = dlazdiceVPalete(bezVolieb, z.konfiguratory)
    expect(prazdne.some((p) => p.nazov === 'Dlažba')).toBe(true)
    expect(prazdne.some((p) => p.nazov === 'Jolly hrana' || p.nazov === 'Montáž sušiaka')).toBe(false)
  })

  it('skrytá dlaždica (Správa) sa v palete neponúka, okrem zapnutej – zákazka si ju nechala', () => {
    const def = Object.values(z.konfiguratory.definicie)[0]!
    const skry = (id: string) => ({ ...def, kroky: def.kroky.map((k) => ({ ...k, dlazdice: k.dlazdice.map((d) => (d.id === id ? { ...d, skryta: true } : d)) })) })
    const s = (id: string) => ({ ...z.konfiguratory, definicie: Object.fromEntries(Object.keys(z.konfiguratory.definicie).map((k) => [k, skry(id)])) })
    expect(dlazdiceVPalete(z.rozpocet, s('priecky')).some((p) => p.nazov === 'Priečky')).toBe(false)
    expect(dlazdiceVPalete(z.rozpocet, s('dlazba')).some((p) => p.nazov === 'Dlažba')).toBe(true)
  })

  it('vypnutý modul, klasický modul a zákazka bez definícií dlaždice nemajú', () => {
    const vypnuty = { ...z.rozpocet, moduly: z.rozpocet.moduly.map((m) => ({ ...m, zapnuty: false })) }
    expect(dlazdiceVPalete(vypnuty, z.konfiguratory)).toEqual([])
    expect(dlazdice.every((p) => p.druh.endsWith('Stavba – práca'))).toBe(true)
    const bezVolieb = { ...z.rozpocet, moduly: z.rozpocet.moduly.map((m) => ({ ...m, konfig: null })) }
    expect(dlazdiceVPalete(bezVolieb, BEZ_KONFIGURATOROV)).toEqual([])
    // definícia, ktorú klient nemá (iná revízia), sa preskočí
    expect(dlazdiceVPalete(z.rozpocet, { definicie: {}, aktivne: z.konfiguratory.aktivne })).toEqual([])
  })
})

describe('dlaždice 02 Stavba – materiál v palete (kolo k13)', () => {
  const kz = { definicie: definicie0102(), aktivne: { 'stavba-praca': DEFINICIA_01_ID, 'stavba-material': DEFINICIA_02_ID } }
  const r = (zapnuty01 = true) => {
    const x = rozpocet0102(konfig01({ obklad: [vyskyt('o1', { miestnosti: ['m5'] })] }), null)
    return { ...x, moduly: x.moduly.map((m) => (m.kod === 'stavba-praca' ? { ...m, zapnuty: zapnuty01 } : m)) }
  }
  const material = (p: PolozkaPalety[]) => p.filter((x) => x.druh === 'Dlaždica · Stavba – materiál').map((x) => [x.tag, x.nazov, ciel(x)])

  it('iba skupiny, ktorých práca v zákazke je (obklad → materiál na obklad), a Ostatný materiál; vypnutý 01 = iba Ostatný', () => {
    const s = material(dlazdiceVPalete(r(), kz))
    expect(s.slice(0, 2)).toEqual([
      ['02', 'Materiál na obklad stien', '/modul/stavba-material?krok=4'],
      ['02', 'Vodoinštalačný materiál', '/modul/stavba-material?krok=6'],
    ])
    expect(s.map((x) => x[1])).not.toContain('Materiál na dlažbu')
    expect(material(dlazdiceVPalete(r(false), kz)).map((x) => x[1])).toEqual([
      'Vodoinštalačný materiál', 'Rohový ventil', 'Rohový ventil práčkový', 'Sifón práčkový', 'Kurenársky materiál', 'PUR pena', 'Vrtáky', 'Zrkadlo Float s opracovaním',
    ])
    // opakovaný výpočet nad tým istým stavom dá to isté (zapamätané práce zdroja)
    const z = r()
    expect(dlazdiceVPalete(z, kz)).toEqual(dlazdiceVPalete(z, kz))
    expect(dlazdiceVPalete({ ...z, moduly: [...z.moduly] }, kz)).toEqual(dlazdiceVPalete(z, kz))
  })
})
