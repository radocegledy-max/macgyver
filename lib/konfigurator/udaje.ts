/**
 * Ďalšie údaje položky (R54): technické polia z hárkov Excelu – miestnosť, výrobca, popis, typ, orientácia, rozmer,
 * kód produktu a profesia. Každý modul má iba tie, ktoré má jeho hárok (`KONFIGURACIA_HARKOV`), v poradí stĺpcov.
 *
 * Tieto polia vidí rozpočtár aj klient (špecifikácia výrobku). Ostatné kľúče `udaje` – `cislo`, `blok` a výrazy
 * (`mnozstvoVyraz`, `nakupVyraz`, `predajVyraz`) – sú interné a nezobrazujú sa nikde okrem exportu XLSX.
 * Dodávateľ, interná poznámka a nákupné ceny medzi údaje nepatria a ku klientovi sa nedostanú (R40).
 */
import { KONFIGURACIA_HARKOV } from '@/lib/import/konfiguracia'
import type { RolaStlpca } from '@/lib/import/typy'

/** Polia údajov v predvolenom poradí (poradie stĺpcov najširšieho hárku). */
export const POLIA_UDAJOV = ['miestnost', 'vyrobca', 'popis', 'typ', 'orientacia', 'rozmer', 'kodProduktu', 'profesia'] as const

export type PoleUdaja = (typeof POLIA_UDAJOV)[number]

/** Vyplnený údaj položky pripravený na zobrazenie. */
export type UdajPolozky = { pole: PoleUdaja; popis: string; hodnota: string }

const POPISY: Record<PoleUdaja, string> = {
  miestnost: 'Miestnosť',
  vyrobca: 'Výrobca',
  popis: 'Materiál / popis',
  typ: 'Typ',
  orientacia: 'Orientácia',
  rozmer: 'Rozmer (mm)',
  kodProduktu: 'Kód produktu',
  profesia: 'Profesia',
}

/** Moduly, ktorých hárok má stĺpec „popis“ bez materiálu (rovnako ako hlavička exportu XLSX). */
const IBA_POPIS = new Set(['okna', 'svietidla'])

/** Rola stĺpca hárku → pole údajov (stĺpce „výkres alebo popis / kód“ plnia pole iba niekedy, ale modul ho má). */
const POLE_ROLY: Partial<Record<RolaStlpca, PoleUdaja>> = {
  miestnost: 'miestnost',
  vyrobca: 'vyrobca',
  popis: 'popis',
  vykresAleboPopis: 'popis',
  typ: 'typ',
  orientacia: 'orientacia',
  rozmer: 'rozmer',
  kodProduktu: 'kodProduktu',
  vykresAleboKod: 'kodProduktu',
  profesia: 'profesia',
}

function jePoleUdaja(kluc: string): kluc is PoleUdaja {
  return (POLIA_UDAJOV as readonly string[]).includes(kluc)
}

const POLIA_MODULOV: ReadonlyMap<string, readonly PoleUdaja[]> = new Map(
  KONFIGURACIA_HARKOV.map((k) => {
    const polia: PoleUdaja[] = []
    for (const stlpec of Object.keys(k.stlpce).sort()) {
      const rola = k.stlpce[stlpec]
      const pole = rola ? POLE_ROLY[rola] : undefined
      if (pole && !polia.includes(pole)) polia.push(pole)
    }
    return [k.kod, polia] as const
  }),
)

/** Polia údajov modulu v poradí stĺpcov jeho hárku; neznámy modul nemá žiadne. */
export function poliaModulu(kod: string): readonly PoleUdaja[] {
  return POLIA_MODULOV.get(kod) ?? []
}

/** Popis poľa v module („Materiál / popis“, pri Oknách a Svietidlách a pri hárkoch typu Stavba iba „Popis“). */
export function popisPola(kod: string, pole: PoleUdaja): string {
  if (pole !== 'popis') return POPISY[pole]
  const harok = KONFIGURACIA_HARKOV.find((k) => k.kod === kod)
  const maMaterial = harok ? Object.values(harok.stlpce).includes('popis') && !IBA_POPIS.has(kod) : false
  return maMaterial ? POPISY.popis : 'Popis'
}

/**
 * Vyplnené údaje položky na zobrazenie: najprv polia modulu v poradí jeho hárku, potom ostatné vyplnené polia
 * (položka presunutá alebo pridaná s údajom, ktorý hárok modulu nemá). Prázdne a interné kľúče vynechá, hodnotu
 * oreže; riadky viacriadkového popisu ostávajú.
 */
export function udajePolozky(kod: string, udaje: Readonly<Record<string, string>>): UdajPolozky[] {
  const poradie = [...poliaModulu(kod), ...POLIA_UDAJOV.filter((p) => !poliaModulu(kod).includes(p))]
  const out: UdajPolozky[] = []
  for (const pole of poradie) {
    const hodnota = udaje[pole]?.trim()
    if (hodnota) out.push({ pole, popis: popisPola(kod, pole), hodnota })
  }
  return out
}

/** Polia, ktoré sa dajú pri položke modulu upravovať: polia modulu a k nim vyplnené polia mimo neho. */
export function upravitelnePolia(kod: string, udaje: Readonly<Record<string, string>>): PoleUdaja[] {
  const polia = [...poliaModulu(kod)]
  for (const kluc of Object.keys(udaje)) {
    if (jePoleUdaja(kluc) && !polia.includes(kluc) && udaje[kluc]?.trim()) polia.push(kluc)
  }
  return polia
}
