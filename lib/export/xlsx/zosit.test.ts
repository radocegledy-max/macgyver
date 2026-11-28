/**
 * Interný XLSX export: spiatočná cesta (export vzorovej zákazky → importujExcel → rovnaký rozpočet a zlaté súčty
 * na cent), štruktúra hárku Stavba ako v pôvodnom Exceli, vzorce, E1 (mimo súčtu) a E2 (pevná cena).
 */
import { describe, expect, it } from 'vitest'
import type { Modul, Rozpocet } from '@/lib/kalkulacia'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { centy, cislo, d } from '@/lib/kalkulacia/desatinne'
import { importujExcel, nacitajZositExcel, type Harok } from '@/lib/import'
import { citajSubor, zlateSucty } from '@/lib/testy/data'
import { vzorZExcelu } from '@/lib/testy/ponuka'
import ExcelJS from 'exceljs'
import { odkaz, rozlozenieModulu, rozsahy, vytvorXlsx } from '.'
import { riadkyTextu } from './zosit'

// vzorová zákazka ako v databáze (seed z Excelu) – vrátane internej poznámky opravy E2
const VZOR = await vzorZExcelu()
const export1 = vytvorXlsx(VZOR)

/**
 * Rozpočet bez identifikátorov a bez výmer (Excel výmery nemá): moduly, sekcie podľa poradia, položky v poradí
 * so všetkými poľami, množstvo efektívne (pri väzbe hodnota výmery). Čísla kanonicky, pevná medzera = medzera
 * (importér ju v textoch buniek vždy nahradí – lib/import/texty.ts).
 */
function porovnatelny(r: Rozpocet) {
  const v = vypocitajZakazku(r)
  const t = (s: string) => s.replace(/ /g, ' ')
  const c = (x: string | null) => (x === null ? null : cislo(d(x)))
  return {
    sadzbaDph: c(r.sadzbaDph),
    prenesenie: r.prenesenieDanovejPovinnosti,
    moduly: [...r.moduly]
      .sort((a, b) => a.poradie - b.poradie)
      .map((m) => {
        const sekcie = [...m.sekcie].sort((a, b) => a.poradie - b.poradie)
        const vm = v.moduly[m.kod]
        return {
          kod: m.kod,
          poradie: m.poradie,
          nazov: m.nazov,
          skupina: m.skupina,
          zapnuty: m.zapnuty,
          prirazka: c(m.prirazka),
          poznamky: m.poznamky,
          termin: m.termin,
          platby: m.platby.map((p) => ({ podiel: c(p.podiel), udalost: p.udalost })),
          sekcie: sekcie.map((s) => s.nazov),
          polozky: (vm?.poradiePoloziek ?? []).map((id) => {
            const p = m.polozky.find((x) => x.id === id) as Modul['polozky'][number]
            return {
              sekcia: sekcie.findIndex((s) => s.id === p.sekciaId),
              predmet: t(p.predmet),
              mj: p.mj,
              vykres: p.vykres,
              dodavatel: p.dodavatel,
              poznamka: t(p.poznamka),
              internaPoznamka: t(p.internaPoznamka),
              mnozstvo: vm?.polozky[id]?.mnozstvo ?? null,
              nakupMj: c(p.nakupMj),
              rezim: p.rezim,
              vlastnaPrirazka: c(p.vlastnaPrirazka),
              pevnaCena: c(p.pevnaCena),
              cennikovaCena: c(p.cennikovaCena),
              rabat: c(p.rabat),
              zapocitana: p.zapocitana,
              udaje: p.udaje,
            }
          }),
        }
      }),
  }
}

function harok(zosit: Awaited<ReturnType<typeof nacitajZositExcel>>, nazov: string): Harok {
  const h = zosit.harok(nazov)
  if (!h) throw new Error(`Chýba hárok ${nazov}.`)
  return h
}

describe('interný XLSX export', () => {
  it('spiatočná cesta: export vzorovej zákazky → importujExcel → rovnaký rozpočet (položky, režimy, množstvá, ceny, sekcie, texty)', async () => {
    const spat = await importujExcel(await export1)
    expect(porovnatelny(spat.rozpocet)).toEqual(porovnatelny(VZOR))
    // import nenašiel nič nové: iba 6 položiek mimo súčtu (E1) a informácie ako pri pôvodnom Exceli
    expect(spat.problemy.filter((p) => p.zavaznost !== 'info').map((p) => `${p.harok}!${p.bunka} ${p.kod}`)).toEqual(
      [35, 41, 42, 43, 44, 45].map((r) => `Bateria_sanita_dlažba!B${r} mimoSuctu`),
    )
    expect(new Set(spat.problemy.filter((p) => p.zavaznost === 'info').map((p) => p.kod))).toEqual(new Set(['chybaMj', 'prirazkaZParametra']))
  })

  it('zlaté súčty po spiatočnej ceste sedia na cent (zákazka aj každý z 18 modulov)', async () => {
    const v = vypocitajZakazku((await importujExcel(await export1)).rozpocet)
    const z = zlateSucty()
    expect([v.dph.zaklad, v.dph.dph, v.dph.sDph, v.zisk.zaokruhlene]).toEqual(['66131.21', '15210.18', '81341.39', '10659.20'])
    expect(v.moduly['stavba-praca']?.dph.sDph).toBe('10939.11')
    for (const m of z.moduly) {
      expect([v.moduly[m.kod]?.naklad.zaokruhlene, v.moduly[m.kod]?.predaj.zaokruhlene], m.kod).toEqual([m.naklad, m.predaj])
    }
  })

  it('neplatiteľ DPH (kolo k10): jediný súčet „CELKOVÁ SUMA“ bez DPH a sadzby; importér ho načíta späť na rovnaké položky', async () => {
    const v = vypocitajZakazku(VZOR, { platitelDph: false })
    const data = await vytvorXlsx(VZOR, { vysledok: v })
    const zosit = await nacitajZositExcel(data)
    const zhrnutie = harok(zosit, 'Zhrnutie')
    const texty: string[] = []
    for (let r = 1; r <= zhrnutie.maxRiadok; r++) for (const s of 'BG') texty.push(String(zhrnutie.bunka(s, r).hodnota ?? ''))
    expect(texty).toContain('CELKOVÁ SUMA')
    expect(texty).toContain('SUMA SPOLU')
    expect(texty).toContain('Dodávateľ nie je platiteľ DPH.')
    expect(texty.filter((x) => /DPH/.test(x) && x !== 'Dodávateľ nie je platiteľ DPH.')).toEqual([])
    const stavba = harok(zosit, 'Stavba')
    const vStavbe: string[] = []
    for (let r = 1; r <= stavba.maxRiadok; r++) vStavbe.push(String(stavba.bunka('B', r).hodnota ?? ''))
    expect(vStavbe).toContain('CELKOVÁ SUMA')
    expect(vStavbe.some((x) => /DPH/.test(x))).toBe(false)
    const spat = await importujExcel(data)
    // sadzba DPH v hárku nie je (neplatiteľ) – importér vezme predvolenú; položky a texty sú rovnaké
    expect({ ...porovnatelny(spat.rozpocet), sadzbaDph: null }).toEqual({ ...porovnatelny(VZOR), sadzbaDph: null })
    expect(vypocitajZakazku(spat.rozpocet).predaj.zaokruhlene).toBe('66131.21')
  })

  it('hárok Stavba má rovnaké stĺpce a sekcie ako pôvodný hárok', async () => {
    const povodny = await nacitajZositExcel(citajSubor('docs/zdroj/ROZPOCET_VZOR_opraveny.xlsx'))
    const novy = await nacitajZositExcel(await export1)
    const p = harok(povodny, 'Stavba')
    const n = harok(novy, 'Stavba')
    const stlpce = 'ABCDEFGHIJ'.split('')
    const hlavicka = (h: Harok, r: number) => stlpce.map((s) => h.bunka(s, r).hodnota)
    expect(hlavicka(n, 4)).toEqual(hlavicka(p, 4))
    expect(hlavicka(n, 5)).toEqual(hlavicka(p, 5))
    const sekcie = (h: Harok) => {
      const out: string[] = []
      for (let r = 2; r <= h.maxRiadok; r++) {
        const b = h.bunka('B', r).hodnota
        if (typeof b === 'string' && !b.startsWith('CELKOVÁ') && h.bunka('G', r).vzorec?.startsWith('=SUM(') && h.bunka('C', r).hodnota === null) {
          out.push(b.trim())
        }
      }
      return out
    }
    expect(sekcie(n)).toEqual(sekcie(p))
    expect(sekcie(n)).toHaveLength(9)
    // nič za stĺpcom L (K = interná poznámka / zisk, L = prirážka – ako v pôvodnom hárku)
    for (let r = 1; r <= n.maxRiadok; r++) for (const s of ['M', 'N', 'O']) expect(n.bunka(s, r).hodnota, `${s}${r}`).toBeNull()
    expect(n.bunka('K', 9).hodnota).toBe('bezpecnostne dvere')
    expect(n.bunka('L', 1).hodnota).toBe('Obch. prirážka')
  })

  it('vzorce ako v pôvodnom Exceli s uloženými hodnotami z enginu; sadzba DPH v jedinej bunke Zhrnutie!H3', async () => {
    const z = await nacitajZositExcel(await export1)
    const s = harok(z, 'Stavba')
    expect(s.bunka('H', 7)).toEqual({ vzorec: '=F7*1.2', hodnota: 60, chyba: null })
    expect(s.bunka('G', 7)).toEqual({ vzorec: '=F7*C7', hodnota: 185, chyba: null })
    expect(s.bunka('I', 7)).toEqual({ vzorec: '=H7*C7', hodnota: 222, chyba: null })
    expect(s.bunka('G', 3).vzorec).toBe('=SUM(G7:G12)')
    let sucet = 0
    for (let r = 1; r <= s.maxRiadok; r++) if (s.bunka('B', r).hodnota === 'CELKOVÁ SUMA bez DPH') sucet = r
    expect(s.bunka('I', sucet).vzorec).toMatch(/^=I3\+I14\+I31\+/)
    expect(centy(d(String(s.bunka('I', sucet).hodnota)))).toBe('8893.58')
    expect(s.bunka('G', sucet).hodnota).toBeCloseTo(7411.31936, 6)
    expect(s.bunka('I', sucet + 1).vzorec).toBe(`=I${sucet}*Zhrnutie!$H$3`)
    expect(s.bunka('I', sucet + 2).vzorec).toBe(`=SUM(I${sucet}:I${sucet + 1})`)
    const zh = harok(z, 'Zhrnutie')
    expect(zh.bunka('H', 3).hodnota).toBe(0.23)
    expect(zh.bunka('C', 6)).toMatchObject({ vzorec: `='Stavba'!I${sucet}` })
    const riadok = (text: string) => [...Array(zh.maxRiadok).keys()].map((i) => i + 1).find((r) => zh.bunka('B', r).hodnota === text) as number
    expect(centy(d(String(zh.bunka('C', riadok('CELKOVÁ SUMA bez DPH')).hodnota)))).toBe('66131.21')
    expect(zh.bunka('C', riadok('SUMA SPOLU bez DPH')).vzorec).toBe('=SUM(C6:C22)')
    expect(zh.bunka('B', 28).hodnota).toBe('Režijné náklady')
    // vlastná prirážka (Elektro 38 %), cenník − rabat (Dvere), výraz z konštánt (Svietidlá, Mobiliár)
    const e = harok(z, 'Elektroinštalácia')
    expect([...Array(e.maxRiadok).keys()].some((i) => e.bunka('H', i + 1).vzorec === `=F${i + 1}*1.38`)).toBe(true)
    const dv = harok(z, 'Dvere')
    expect([...Array(dv.maxRiadok).keys()].some((i) => dv.bunka('K', i + 1).vzorec === `=M${i + 1}-(M${i + 1}*0.15)`)).toBe(true)
    const sv = harok(z, 'Svietidlá')
    expect([...Array(sv.maxRiadok).keys()].some((i) => sv.bunka('K', i + 1).vzorec === '=26.583+4.083')).toBe(true)
  })

  it('E1: položky „mimo súčtu“ sú v hárku, ale súčtové vzorce ich vynechajú (ako pôvodný Excel)', async () => {
    const b = harok(await nacitajZositExcel(await export1), 'Bateria_sanita_dlažba')
    const riadky = [...Array(b.maxRiadok).keys()].map((i) => i + 1)
    const vana = riadky.find((r) => b.bunka('B', r).hodnota === 'Vaňa / Batéria') as number
    expect(b.bunka('K', vana)).toMatchObject({ vzorec: null, hodnota: 0 })
    const sprcha = riadky.find((r) => b.bunka('B', r).hodnota === 'Sprchový kút / Batéria') as number
    const hlavica = riadky.find((r) => String(b.bunka('B', r).hodnota).startsWith('Sprchová hlavica')) as number
    expect(b.bunka('K', sprcha).vzorec).not.toContain(`K${hlavica}`)
    expect(b.bunka('K', sprcha).vzorec).toMatch(/^=SUM\(K\d+:K\d+\)$/)
  })

  it('E2: chybný vzorec Elektro r29 sa nekopíruje – pevná cena 30,80 € a interná poznámka v doplnkovom stĺpci', async () => {
    const e = harok(await nacitajZositExcel(await export1), 'Elektroinštalácia')
    const riadky = [...Array(e.maxRiadok).keys()].map((i) => i + 1)
    const r = riadky.find((x) => e.bunka('B', x).hodnota === 'hrebeň prepojovací 1F') as number
    expect(e.bunka('H', r)).toEqual({ vzorec: null, hodnota: 30.8, chyba: null })
    expect(e.bunka('I', r).vzorec).toBe(`=H${r}*C${r}`)
    expect(e.bunka('M', 4).hodnota).toBe('interná poznámka')
    expect(String(e.bunka('M', r).hodnota)).toMatch(/^Chyba vzorca v Exceli: I29 =H29\*C30/)
  })

  it('export jedného modulu: hárok modulu a Zhrnutie', async () => {
    const z = await nacitajZositExcel(await vytvorXlsx(VZOR, { moduly: ['stavba-praca'] }))
    expect(z.nazvyHarkov).toEqual(['Stavba', 'Zhrnutie'])
    const spat = await importujExcel(await vytvorXlsx(VZOR, { moduly: ['stavba-praca'] }))
    expect(vypocitajZakazku(spat.rozpocet).moduly['stavba-praca']?.predaj.zaokruhlene).toBe('8893.58')
  })

  it('upravený rozpočet: poznámky pre klienta a interné poznámky v doplnkových stĺpcoch, vypnutý modul, prenesenie', async () => {
    const r: Rozpocet = {
      ...VZOR,
      prenesenieDanovejPovinnosti: true,
      moduly: VZOR.moduly.map((m) =>
        m.kod === 'podlaha'
          ? { ...m, polozky: m.polozky.map((p, i) => (i === 0 ? { ...p, poznamka: 'Farba podľa vzorkovníka', internaPoznamka: 'overiť dodanie' } : p)) }
          : m.kod === 'okna'
            ? { ...m, zapnuty: false }
            : m,
      ),
    }
    const data = await vytvorXlsx(r)
    const spat = await importujExcel(data)
    const podlaha = spat.rozpocet.moduly.find((m) => m.kod === 'podlaha')
    expect(podlaha?.polozky[0]).toMatchObject({ poznamka: 'Farba podľa vzorkovníka', internaPoznamka: 'overiť dodanie' })
    const z = await nacitajZositExcel(data)
    const zh = harok(z, 'Zhrnutie')
    expect(zh.bunka('H', 3).hodnota).toBe(0)
    expect(String(zh.bunka('G', 4).hodnota)).toContain('Prenesenie daňovej povinnosti')
    expect(zh.bunka('B', 12).hodnota).toBe('Okná – vypnutý, nezapočítava sa')
    expect(cislo(d(String(zh.bunka('C', 23).hodnota)))).toBe(cislo(d(vypocitajZakazku(r).bezRezie.predaj.presne)))
  })

  it('riadky 06 – 18 (kolo k18 R6): dlhý názov a popis sa zalomia a riadok dostane výšku; bez ceny „—“ namiesto 0,00 €', async () => {
    const dlhy = 'PVC Hadica 16mm na odvod kondenzátu pre vnútorné nástenné jednotky bez čerpadielka – Obývačka, Spálňa'
    const popis = 'Šírka 9.00cm\nVýška 11.00cm\nFarba čierna\nMateriál ABS, lakovaná oceľ'
    const r: Rozpocet = {
      ...VZOR,
      moduly: VZOR.moduly.map((m) =>
        m.kod === 'svietidla'
          ? {
              ...m,
              polozky: m.polozky.map((p, i) =>
                i === 0 ? { ...p, predmet: dlhy, udaje: { ...p.udaje, popis } } : i === 1 ? { ...p, rezim: 'inherit' as const, nakupMj: null, pevnaCena: null, cennikovaCena: null } : p,
              ),
            }
          : m,
      ),
    }
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load((await vytvorXlsx(r)) as unknown as Parameters<typeof wb.xlsx.load>[0])
    const ws = wb.getWorksheet('Svietidlá') as ExcelJS.Worksheet
    const riadok = (text: string) => {
      let n = 0
      ws.eachRow((row, i) => {
        if (n === 0 && row.getCell('B').value === text) n = i
      })
      return ws.getRow(n)
    }
    const prvy = riadok(dlhy)
    expect(prvy.getCell('B').alignment).toMatchObject({ wrapText: true, vertical: 'top' })
    // popis svietidla má 4 riadky textu – riadok hárku 4 × 15 pt
    expect(prvy.height).toBe(60)
    const s = rozlozenieModulu(r.moduly.find((m) => m.kod === 'svietidla') as Modul).rola
    const ceny = [s.nakupMj, s.nakupCelkom, s.predajMj, s.predajCelkom] as string[]
    const sv = r.moduly.find((m) => m.kod === 'svietidla') as Modul
    const bez = riadok(sv.polozky[1]!.predmet)
    expect(ceny.map((x) => bez.getCell(x).numFmt.endsWith(';"—"'))).toEqual([true, true, true, true])
    // riadok s cenou nulu neskrýva
    expect(riadok(sv.polozky[2]!.predmet).getCell(s.predajCelkom as string).numFmt.endsWith(';"—"')).toBe(false)
    // import to načíta späť (formát bunky nemení vzorce)
    const spat = await importujExcel(await vytvorXlsx(r))
    expect(spat.rozpocet.moduly.find((m) => m.kod === 'svietidla')?.polozky[1]?.nakupMj).toBeNull()
  })

  it('odhad riadkov zalomeného textu: riadky textu a ~1,1 znaku na jednotku šírky', () => {
    expect(riadkyTextu('krátky', 65)).toBe(1)
    expect(riadkyTextu('x'.repeat(72), 65)).toBe(2)
    expect(riadkyTextu('a\nb\n' + 'c'.repeat(40), 32)).toBe(4)
    expect(riadkyTextu('', 0)).toBe(1)
  })

  it('pomôcky: rozsahy pre SUM a odkaz na hárok', () => {
    expect(rozsahy('G', [7, 8, 9, 12, 14, 15])).toBe('G7:G9,G12,G14:G15')
    expect(rozsahy('K', [])).toBe('')
    expect(odkaz("Peter's", 'A1')).toBe("'Peter''s'!A1")
  })
})
