/**
 * Jednoduchý model zošita pre importér (bunka = uložená hodnota + vzorec) a jeho načítanie cez ExcelJS.
 *
 * Importér pracuje iba s týmto modelom, takže logika rozboru nezávisí od knižnice a dá sa testovať aj na zošite
 * zostavenom v teste. Zlúčené bunky: hodnotu má iba ľavá horná bunka (ExcelJS ju inak vracia aj v ostatných).
 */
import ExcelJS from 'exceljs'

export type HodnotaBunky = number | string | boolean | null

export type Bunka = {
  /** uložená hodnota (pri vzorci jeho výsledok, ktorý Excel uložil) */
  hodnota: HodnotaBunky
  /** vzorec so znakom „=“ na začiatku, inak null */
  vzorec: string | null
  /** chybová hodnota Excelu (#REF!, #DIV/0! …) */
  chyba: string | null
}

export interface Harok {
  nazov: string
  maxRiadok: number
  /** bunka podľa písmena stĺpca a čísla riadka (od 1) */
  bunka(stlpec: string, riadok: number): Bunka
  jeSkryty(riadok: number): boolean
}

export interface Zosit {
  nazvyHarkov: string[]
  harok(nazov: string): Harok | undefined
}

/** Písmeno stĺpca → číslo od 1 („A“ → 1, „AA“ → 27). */
export function cisloStlpca(stlpec: string): number {
  let n = 0
  for (const z of stlpec) n = n * 26 + (z.charCodeAt(0) - 64)
  return n
}

export const PRAZDNA_BUNKA: Bunka = { hodnota: null, vzorec: null, chyba: null }

/** Hodnota bunky tak, ako ju vidí používateľ v riadku vzorcov: vzorec, inak uložená hodnota. */
export function surova(b: Bunka): HodnotaBunky {
  return b.vzorec ?? b.hodnota
}

// ---------------------------------------------------------------------------------------------------------------
// ExcelJS
// ---------------------------------------------------------------------------------------------------------------

type HodnotaExcelJS = ExcelJS.CellValue | ExcelJS.CellFormulaValue['result']

function datum(d: Date): string {
  return d.toISOString().slice(0, 10)
}

/** Hodnota ExcelJS (bez vzorca) → hodnota a chyba. */
function prevedHodnotu(v: HodnotaExcelJS): { hodnota: HodnotaBunky; chyba: string | null } {
  if (v === null || v === undefined) return { hodnota: null, chyba: null }
  if (typeof v === 'number' || typeof v === 'string' || typeof v === 'boolean') return { hodnota: v, chyba: null }
  if (v instanceof Date) return { hodnota: datum(v), chyba: null }
  if ('error' in v) return { hodnota: null, chyba: v.error }
  if ('richText' in v) return { hodnota: v.richText.map((r) => r.text).join(''), chyba: null }
  if ('hyperlink' in v) return { hodnota: String(v.text), chyba: null }
  // vzorec bez uloženého výsledku: výsledok sa rieši v `prevedBunku`
  return { hodnota: null, chyba: null }
}

function prevedBunku(c: ExcelJS.Cell): Bunka {
  if (c.type === ExcelJS.ValueType.Merge) return PRAZDNA_BUNKA
  const v = c.value
  if (v !== null && typeof v === 'object' && ('formula' in v || 'sharedFormula' in v)) {
    // `c.formula` vráti aj preložený zdieľaný vzorec; výsledok sa berie z `c.result`, lebo `c.value` v ExcelJS 4.4
    // vynechá „nepravdivý“ výsledok (0, false, prázdny text)
    return { vzorec: '=' + c.formula, ...prevedHodnotu(c.result as HodnotaExcelJS) }
  }
  return { vzorec: null, ...prevedHodnotu(v) }
}

class HarokExcelJS implements Harok {
  constructor(private readonly ws: ExcelJS.Worksheet) {}

  get nazov(): string {
    return this.ws.name
  }

  get maxRiadok(): number {
    return this.ws.rowCount
  }

  bunka(stlpec: string, riadok: number): Bunka {
    const c = this.ws.findCell(riadok, cisloStlpca(stlpec))
    return c ? prevedBunku(c) : PRAZDNA_BUNKA
  }

  jeSkryty(riadok: number): boolean {
    return this.ws.getRow(riadok).hidden
  }
}

/** Načíta .xlsx (vzorce aj uložené hodnoty). */
export async function nacitajZositExcel(data: ArrayBuffer | Uint8Array): Promise<Zosit> {
  const wb = new ExcelJS.Workbook()
  const bajty = data instanceof Uint8Array ? data : new Uint8Array(data)
  // ExcelJS deklaruje vlastné globálne rozhranie Buffer (rozšírenie ArrayBuffer), ktoré s Node Buffer v novších
  // knižniciach TypeScriptu nesedí; za behu prijme Buffer aj Uint8Array (JSZip).
  type VstupLoad = Parameters<typeof wb.xlsx.load>[0]
  await wb.xlsx.load(Buffer.from(bajty.buffer, bajty.byteOffset, bajty.byteLength) as unknown as VstupLoad)
  const harky = new Map(wb.worksheets.map((ws) => [ws.name, new HarokExcelJS(ws)]))
  return { nazvyHarkov: [...harky.keys()], harok: (nazov) => harky.get(nazov) }
}
