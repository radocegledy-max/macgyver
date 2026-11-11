import ExcelJS from 'exceljs'
import { describe, expect, it } from 'vitest'

import { cisloStlpca, nacitajZositExcel, surova } from './zosit'

async function zositExcelJS() {
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet('Hárok ')
  ws.getCell('A1').value = 5
  ws.getCell('A2').value = 'text'
  ws.getCell('A3').value = true
  ws.getCell('A4').value = new Date(Date.UTC(2027, 2, 1))
  ws.getCell('A5').value = { richText: [{ text: 'tu' }, { text: 'čné' }] }
  ws.getCell('A6').value = { text: 'odkaz', hyperlink: 'https://example.com' }
  ws.getCell('A7').value = { error: '#REF!' }
  ws.getCell('A8').value = { formula: 'A1*2', result: 10 }
  ws.getCell('A9').value = { formula: 'A1*3' }
  ws.getCell('A10').value = { formula: '1/0', result: { error: '#DIV/0!' } }
  ws.getCell('A11').value = { formula: 'A1*0', result: 0 }
  // zdieľaný vzorec (typy ExcelJS shareType/ref nepoznajú, zápis ich podporuje)
  ws.getCell('B1').value = { formula: 'A1+1', result: 6, shareType: 'shared', ref: 'B1:B2' } as ExcelJS.CellFormulaValue
  ws.getCell('B2').value = { sharedFormula: 'B1', result: 3 }
  ws.mergeCells('C1:D2')
  ws.getCell('C1').value = 'zlúčené'
  ws.getRow(3).hidden = true
  return new Uint8Array(await wb.xlsx.writeBuffer())
}

describe('načítanie .xlsx cez ExcelJS', () => {
  it('hodnoty, vzorce, chyby, zlúčené bunky a skryté riadky', async () => {
    const data = await zositExcelJS()
    const z = await nacitajZositExcel(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength))
    expect(z.nazvyHarkov).toEqual(['Hárok '])
    expect(z.harok('iný')).toBeUndefined()
    const h = z.harok('Hárok ')
    if (!h) throw new Error('chýba hárok')
    const b = (a: string) => h.bunka(a.replace(/\d+/, ''), Number(/\d+/.exec(a)?.[0]))
    expect(h.nazov).toBe('Hárok ')
    expect(h.maxRiadok).toBe(11)
    expect(b('A1')).toEqual({ hodnota: 5, vzorec: null, chyba: null })
    expect(b('A2')).toEqual({ hodnota: 'text', vzorec: null, chyba: null })
    expect(b('A3')).toEqual({ hodnota: true, vzorec: null, chyba: null })
    expect(b('A4')).toEqual({ hodnota: '2027-03-01', vzorec: null, chyba: null })
    expect(b('A5')).toEqual({ hodnota: 'tučné', vzorec: null, chyba: null })
    expect(b('A6')).toEqual({ hodnota: 'odkaz', vzorec: null, chyba: null })
    expect(b('A7')).toEqual({ hodnota: null, vzorec: null, chyba: '#REF!' })
    expect(b('A8')).toEqual({ hodnota: 10, vzorec: '=A1*2', chyba: null })
    expect(b('A9')).toEqual({ hodnota: null, vzorec: '=A1*3', chyba: null })
    expect(b('A10')).toEqual({ hodnota: null, vzorec: '=1/0', chyba: '#DIV/0!' })
    expect(b('A11')).toEqual({ hodnota: 0, vzorec: '=A1*0', chyba: null })
    expect(b('B2')).toEqual({ hodnota: 3, vzorec: '=A2+1', chyba: null })
    expect(b('C1')).toEqual({ hodnota: 'zlúčené', vzorec: null, chyba: null })
    expect(b('D2')).toEqual({ hodnota: null, vzorec: null, chyba: null })
    expect(b('Z99')).toEqual({ hodnota: null, vzorec: null, chyba: null })
    expect([h.jeSkryty(3), h.jeSkryty(2)]).toEqual([true, false])
    expect(surova(b('A8'))).toBe('=A1*2')
    expect(surova(b('A1'))).toBe(5)
  })

  it('písmeno stĺpca → číslo', () => {
    expect([cisloStlpca('A'), cisloStlpca('Q'), cisloStlpca('Z'), cisloStlpca('AA'), cisloStlpca('AZ')]).toEqual([1, 17, 26, 27, 52])
  })
})
