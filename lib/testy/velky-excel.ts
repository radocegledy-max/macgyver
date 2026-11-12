/**
 * Testy importu veľkých súborov (iba pre testy – Vitest aj Playwright, preto bez aliasu „@/“): vzorový zošit
 * zväčšený nekomprimovateľným obrázkom. Importér obrázky ignoruje, takže výsledok importu je rovnaký ako pri vzore
 * (365 položiek, 18 hárkov, 66 131,21 € bez DPH) – mení sa iba veľkosť súboru (nad 1 MB, predvolený limit server
 * actions).
 */
import { randomBytes } from 'node:crypto'
import ExcelJS from 'exceljs'

export async function zvacsenyZosit(vzor: Uint8Array, navyseBajtov = 1_200_000): Promise<Buffer> {
  const zosit = new ExcelJS.Workbook()
  await zosit.xlsx.load(vzor as unknown as ArrayBuffer)
  const id = zosit.addImage({ buffer: randomBytes(navyseBajtov) as unknown as ExcelJS.Buffer, extension: 'png' })
  zosit.worksheets[0]?.addImage(id, { tl: { col: 30, row: 1 }, ext: { width: 10, height: 10 } })
  return Buffer.from(await zosit.xlsx.writeBuffer())
}
