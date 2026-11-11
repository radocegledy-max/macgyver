/**
 * Vzorová zákazka (seed): import ROZPOCET_VZOR_opraveny.xlsx + výmery a väzby Stavby podľa dizajnu.
 *
 * - výmery a kódy podľa ANALYZA R10/R11, názvy na obrazovke podľa dizajnu (docs/analyza/dizajn.md §4.3);
 * - väzby položiek Stavby podľa 04_stavba bod 3 a dizajnu §4.3; riadok 25 je naviazaný (ANALYZA R1 – žiadne
 *   ukážkové režimy prototypu, všetky položky Stavby ostávajú `inherit`);
 * - poznámky Stavby v znení dizajnu (ANALYZA E6), texty predmetov v pôvodnom pravopise;
 * - množstvá z väzieb sa musia presne zhodovať s Excelom, inak je to chyba.
 */
import type { Modul, Rozpocet, Vymera } from '@/lib/kalkulacia'
import { vyhodnotVymery } from '@/lib/kalkulacia'
import { d } from '@/lib/kalkulacia/desatinne'

import { importujExcel } from './importer'
import type { MoznostiImportu, ProblemImportu } from './typy'
import { idPolozky } from './typy'

export const KOD_STAVBY = 'stavba-praca'

export const VYMERY_VZORU: Vymera[] = [
  { kod: 'steny', nazov: 'Plocha stien', mj: 'm2', poradie: 1, hodnota: '72.8', vyraz: null },
  { kod: 'stropy', nazov: 'Plocha stropov', mj: 'm2', poradie: 2, hodnota: '36', vyraz: null },
  { kod: 'podlaha_laminat', nazov: 'Podlaha – laminát', mj: 'm2', poradie: 3, hodnota: '30.24', vyraz: null },
  { kod: 'dlazba', nazov: 'Dlažba 60 × 60', mj: 'm2', poradie: 4, hodnota: '6.4', vyraz: null },
  { kod: 'podlahy_spolu', nazov: 'Podlahy spolu', mj: 'm2', poradie: 5, hodnota: null, vyraz: 'podlaha_laminat + dlazba' },
  { kod: 'obklad_120x60', nazov: 'Obklad 120 × 60', mj: 'm2', poradie: 6, hodnota: '14.3', vyraz: null },
  { kod: 'mozaika', nazov: 'Mozaika 30 × 30', mj: 'm2', poradie: 7, hodnota: '2.5', vyraz: null },
  { kod: 'malba_zelena', nazov: 'Maľba zelená', mj: 'm2', poradie: 8, hodnota: '13.2', vyraz: null },
  { kod: 'malba_biela', nazov: 'Maľba biela', mj: 'm2', poradie: 9, hodnota: null, vyraz: 'steny + stropy - malba_zelena' },
]

/** Riadok hárku Stavba → kód výmery (17 položiek). */
export const VAZBY_STAVBY: Readonly<Record<number, string>> = {
  10: 'steny', // Odstránenie starej omietky
  25: 'steny', // Penetrovanie stien murárske práce
  26: 'steny', // Montáž podomietkovej sieťky
  27: 'steny', // Stierkovanie stien
  70: 'steny', // Penetrovanie maliarske, steny
  22: 'stropy', // Montáž sádrokartónových stropov
  73: 'stropy', // Penetrovanie maliarske, stropy
  49: 'podlaha_laminat', // Pokládka plávajúcej podlahy
  50: 'dlazba', // Pokládka dlažby 60 × 60
  51: 'dlazba', // Špárovanie dlažby
  29: 'podlahy_spolu', // Nivelizácia
  56: 'obklad_120x60', // Montáž obkladu 120 × 60
  57: 'obklad_120x60', // Špárovanie obkladu 120 × 60
  58: 'mozaika', // Montáž obkladu 30 × 30
  59: 'mozaika', // Špárovanie obkladu 30 × 30
  71: 'malba_zelena', // Maľovanie zelená
  72: 'malba_biela', // Maľovanie biela
}

/** Poznámky Stavby v znení dizajnu (Main.dc.html, seedModel). */
export const POZNAMKY_STAVBY = ['V cene nie je zahrnutý prípadný náter zárubne vchodových dverí.', 'Nivelácia do hrúbky 3 mm.']

/** Z importovaného rozpočtu urobí vzorovú zákazku (nemení vstup). */
export function vytvorVzorovuZakazku(importovany: Rozpocet): Rozpocet {
  const stavba = importovany.moduly.find((m) => m.kod === KOD_STAVBY)
  if (!stavba) throw new Error(`Vzorová zákazka: v rozpočte chýba modul ${KOD_STAVBY}.`)
  const hodnoty = vyhodnotVymery(VYMERY_VZORU).hodnoty
  const vazby = new Map(Object.entries(VAZBY_STAVBY).map(([r, kod]) => [idPolozky(KOD_STAVBY, Number(r)), kod]))
  const najdene = new Set<string>()
  const polozky = stavba.polozky.map((p) => {
    const kod = vazby.get(p.id)
    if (kod === undefined) return { ...p }
    najdene.add(p.id)
    const vymera = hodnoty[kod] as string
    if (p.mnozstvo === null || !d(p.mnozstvo).eq(d(vymera))) {
      throw new Error(`Vzorová zákazka: množstvo položky „${p.predmet}“ (${p.mnozstvo}) sa nezhoduje s výmerou ${kod} (${vymera}).`)
    }
    return { ...p, vazba: kod, vazbaPrerusena: false }
  })
  const chybaju = [...vazby.keys()].filter((id) => !najdene.has(id))
  if (chybaju.length > 0) throw new Error(`Vzorová zákazka: v Stavbe chýbajú položky ${chybaju.join(', ')}.`)
  const novaStavba: Modul = { ...stavba, polozky, poznamky: [...POZNAMKY_STAVBY] }
  return {
    ...importovany,
    vymery: VYMERY_VZORU.map((v) => ({ ...v })),
    moduly: importovany.moduly.map((m) => (m.kod === KOD_STAVBY ? novaStavba : m)),
  }
}

/** Import Excelu a vzorová zákazka naraz (pre seed databázy). */
export async function vzorovaZakazkaZExcelu(
  data: ArrayBuffer | Uint8Array,
  moznosti: MoznostiImportu = {},
): Promise<{ rozpocet: Rozpocet; problemy: ProblemImportu[] }> {
  const v = await importujExcel(data, moznosti)
  return { rozpocet: vytvorVzorovuZakazku(v.rozpocet), problemy: v.problemy }
}
