/**
 * Importér Excelu: zošit → `Rozpocet` + zoznam problémov (náhľad pred uložením).
 *
 * Súčty, DPH a Zhrnutie sa neimportujú (počíta ich engine z položiek); zo Zhrnutia sa berie iba sadzba DPH.
 * Excel slúži na kontrolu: rozdiely riadkov a súčtov hárkov voči uloženým hodnotám sú v problémoch.
 */
import type { Cislo, Modul } from '@/lib/kalkulacia'
import { pct } from '@/lib/kalkulacia'
import { cislo, d } from '@/lib/kalkulacia/desatinne'

import { prazdnyModulHarku, rozoberHarok } from './harok'
import { KONFIGURACIA_HARKOV, KONFIGURACIA_ZHRNUTIA } from './konfiguracia'
import { txt } from './texty'
import type { MoznostiImportu, PrehladHarku, ProblemImportu, VysledokImportu, ZdrojPolozky } from './typy'
import type { Zosit } from './zosit'
import { nacitajZositExcel, surova } from './zosit'
import { VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator/miestnosti'

const PREDVOLENA_PRIRAZKA = '0.2'
const PREDVOLENA_SADZBA_DPH = '0.23'

/** Hárok podľa presného názvu, inak podľa názvu bez medzier na okrajoch („Svietidlá “). */
function najdiHarok(zosit: Zosit, nazov: string): string | undefined {
  return zosit.nazvyHarkov.find((n) => n === nazov) ?? zosit.nazvyHarkov.find((n) => n.trim() === nazov.trim())
}

function rozlozAdresu(adresa: string): { stlpec: string; riadok: number } {
  const m = /^([A-Z]+)(\d+)$/.exec(adresa) as RegExpExecArray
  return { stlpec: m[1] as string, riadok: Number(m[2]) }
}

/** Importuje zošit načítaný do modelu `Zosit`. */
export function importujZosit(zosit: Zosit, moznosti: MoznostiImportu = {}): VysledokImportu {
  const konfiguracia = moznosti.konfiguracia ?? KONFIGURACIA_HARKOV
  const zhrnutie = moznosti.zhrnutie ?? KONFIGURACIA_ZHRNUTIA
  const predvolenaPrirazka = moznosti.predvolenaPrirazka ?? PREDVOLENA_PRIRAZKA
  const problemy: ProblemImportu[] = []
  const zdroj: Record<string, ZdrojPolozky> = {}
  const prehlad: PrehladHarku[] = []
  const moduly: Modul[] = []
  const pouzite = new Set<string>()

  for (const konfig of [...konfiguracia].sort((a, b) => a.poradie - b.poradie)) {
    const nazov = najdiHarok(zosit, konfig.harok)
    if (nazov === undefined) {
      const text = `Hárok „${konfig.harok}“ v zošite chýba – modul ${konfig.nazov} ostane prázdny a vypnutý.`
      problemy.push({ harok: null, bunka: null, zavaznost: 'varovanie', kod: 'chybaHarok', text })
      moduly.push(prazdnyModulHarku(konfig, predvolenaPrirazka))
      prehlad.push({ kod: konfig.kod, nazov: konfig.nazov, harok: null, pocetPoloziek: 0, pocetProblemov: 1 })
      continue
    }
    pouzite.add(nazov)
    const v = rozoberHarok(zosit.harok(nazov) as NonNullable<ReturnType<Zosit['harok']>>, konfig, predvolenaPrirazka)
    moduly.push(v.modul)
    problemy.push(...v.problemy)
    Object.assign(zdroj, v.zdroj)
    prehlad.push({
      kod: konfig.kod,
      nazov: konfig.nazov,
      harok: nazov,
      pocetPoloziek: v.modul.polozky.length,
      pocetProblemov: v.problemy.length,
    })
  }

  // sadzba DPH zo Zhrnutia
  let sadzbaDph: Cislo = moznosti.predvolenaSadzbaDph ?? PREDVOLENA_SADZBA_DPH
  const nazovZhrnutia = najdiHarok(zosit, zhrnutie.harok)
  const harokZhrnutia = nazovZhrnutia === undefined ? undefined : zosit.harok(nazovZhrnutia)
  const { stlpec, riadok } = rozlozAdresu(zhrnutie.sadzbaDph)
  const hodnotaSadzby = harokZhrnutia?.bunka(stlpec, riadok).hodnota
  if (typeof hodnotaSadzby === 'number' && hodnotaSadzby >= 0 && hodnotaSadzby < 1) {
    sadzbaDph = cislo(d(String(hodnotaSadzby)))
  } else {
    problemy.push({
      harok: nazovZhrnutia ?? null,
      bunka: zhrnutie.sadzbaDph,
      zavaznost: 'varovanie',
      kod: 'sadzbaDph',
      text: `Sadzba DPH v ${zhrnutie.harok}!${zhrnutie.sadzbaDph} chýba alebo nie je číslo od 0 do 1 – použitá sadzba ${pct(sadzbaDph)}.`,
    })
  }
  if (harokZhrnutia) {
    pouzite.add(harokZhrnutia.nazov)
    for (let r = zhrnutie.textyOdRiadka; r <= harokZhrnutia.maxRiadok; r++) {
      const t = txt(surova(harokZhrnutia.bunka('B', r)))
      if (t) {
        const text = `Text v hárku Zhrnutie sa neimportuje (nie je pri ňom cena): „${t}“.`
        problemy.push({ harok: harokZhrnutia.nazov, bunka: `B${r}`, zavaznost: 'info', kod: 'nezaradenyText', text })
      }
    }
  }
  for (const n of zosit.nazvyHarkov.filter((n) => !pouzite.has(n))) {
    problemy.push({ harok: n, bunka: null, zavaznost: 'info', kod: 'nepouzityHarok', text: `Hárok „${n}“ sa neimportuje.` })
  }

  return {
    rozpocet: {
      sadzbaDph,
      prenesenieDanovejPovinnosti: false,
      vymery: [],
      miestnosti: [],
      vypocetMiestnosti: { ...VYCHODZI_VYPOCET_MIESTNOSTI },
      moduly,
    },
    problemy,
    zdroj,
    prehlad,
  }
}

/** Importuje .xlsx (obsah súboru). */
export async function importujExcel(data: ArrayBuffer | Uint8Array, moznosti: MoznostiImportu = {}): Promise<VysledokImportu> {
  return importujZosit(await nacitajZositExcel(data), moznosti)
}
