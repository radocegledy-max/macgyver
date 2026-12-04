/**
 * Export rozsiahleho projektu do zošita Excel (.xlsx, ExcelJS):
 * - Režim `interny` (iba Admin / Rozpočtár): kompletný rozpočet s nákupnými cenami, prirážkami, maržou, dodávateľmi,
 *   zdrojom každej ceny (`MacGyver` / `Subdodávateľ` / `Odhad`), vzorcom výmery, katalógom miestností a auditom rizík.
 * - Režim `klient`: prísne očistená klientská ponuka cez `zostavKlientskyRozpocetProjektu` — nikdy neobsahuje nákup,
 *   prirážku, zisk, dodávateľa ani internú poznámku.
 */
import ExcelJS from 'exceljs'
import {
  analyzujPriestoroveVymery,
  NAZVY_FUNKCII_MIESTNOSTI,
  NAZVY_ISTOTY_VYMERY,
  NAZVY_ROZSAHOV,
  NAZVY_STANDARDOV,
  NAZVY_ZDROJOV_CENY,
  vypocitajRozpocetProjektu,
  zostavKlientskyRozpocetProjektu,
  type RozsiahlyProjekt,
} from '@/lib/projekty'

export type RezimExportuProjektu = 'klient' | 'interny'

export async function vytvorXlsxRozsiahlehoProjektu(
  projekt: RozsiahlyProjekt,
  rezim: RezimExportuProjektu,
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook()
  wb.creator = 'MacGyver by Správcovia'
  wb.created = new Date()

  const celkovaPlocha = analyzujPriestoroveVymery(projekt.struktura).celkovaPlochaM2

  if (rezim === 'klient') {
    const k = zostavKlientskyRozpocetProjektu(projekt.rozpocet, celkovaPlocha)

    const hSuhrn = wb.addWorksheet('Rekapitulácia ponuky')
    hSuhrn.columns = [
      { header: 'Č.', key: 'cislo', width: 8 },
      { header: 'Etapa / profesia', key: 'nazov', width: 54 },
      { header: 'Cena bez DPH (€)', key: 'predaj', width: 20 },
    ]
    hSuhrn.insertRow(1, [`CENOVÁ PONUKA — ${projekt.cislo} · ${projekt.nazov}`])
    hSuhrn.insertRow(2, [`Lokalita: ${projekt.lokalita || '—'} | Podlahová plocha: ${celkovaPlocha} m² | Podlažia: ${projekt.struktura.podlazia.length}`])
    hSuhrn.insertRow(3, [])
    hSuhrn.getRow(1).font = { bold: true, size: 13 }
    hSuhrn.getRow(4).font = { bold: true }

    for (const e of k.etapy) {
      hSuhrn.addRow({ cislo: e.cislo, nazov: e.nazov, predaj: Number(e.predajBezDph) })
    }
    hSuhrn.addRow({})
    hSuhrn.addRow({ cislo: '', nazov: 'Medzisúčet etáp bez DPH', predaj: Number(k.medzisucetPredajBezDph) })
    if (Number(k.rezervaPredajBezDph) > 0) {
      hSuhrn.addRow({ cislo: '', nazov: `Rezerva na nepredvídané práce (${k.rezervaPodielPct} %)`, predaj: Number(k.rezervaPredajBezDph) })
    }
    const rCelkom = hSuhrn.addRow({ cislo: '', nazov: 'CELKOM BEZ DPH', predaj: Number(k.celkomPredajBezDph) })
    rCelkom.font = { bold: true }
    hSuhrn.addRow({ cislo: '', nazov: `DPH (${k.sadzbaDphPct} %)`, predaj: Number(k.sumaDph) })
    const rDph = hSuhrn.addRow({ cislo: '', nazov: 'CELKOM S DPH', predaj: Number(k.celkomPredajSDph) })
    rDph.font = { bold: true }

    const hPol = wb.addWorksheet('Položkový rozpočet')
    hPol.columns = [
      { header: 'Etapa', key: 'etapa', width: 10 },
      { header: 'Kód', key: 'kod', width: 14 },
      { header: 'Položka', key: 'predmet', width: 52 },
      { header: 'Špecifikácia', key: 'popis', width: 42 },
      { header: 'MJ', key: 'mj', width: 10 },
      { header: 'Množstvo', key: 'mnozstvo', width: 14 },
      { header: 'Jedn. cena (€)', key: 'predajMj', width: 16 },
      { header: 'Spolu bez DPH (€)', key: 'predajBezDph', width: 18 },
    ]
    hPol.getRow(1).font = { bold: true }
    for (const e of k.etapy) {
      for (const p of e.polozky) {
        hPol.addRow({
          etapa: `${e.cislo}`,
          kod: p.kod,
          predmet: p.predmet,
          popis: p.popis,
          mj: p.mj,
          mnozstvo: Number(p.mnozstvo),
          predajMj: Number(p.predajMj),
          predajBezDph: Number(p.predajBezDph),
        })
      }
    }

    const buf = await wb.xlsx.writeBuffer()
    return Buffer.from(buf)
  }

  // Interný kompletný rozpočtársky zošit
  const vys = vypocitajRozpocetProjektu(projekt.rozpocet, celkovaPlocha)

  const hSuhrn = wb.addWorksheet('Súhrn projektu')
  hSuhrn.columns = [
    { header: 'Č.', key: 'cislo', width: 8 },
    { header: 'Etapa / profesia', key: 'nazov', width: 46 },
    { header: 'Stav', key: 'stav', width: 12 },
    { header: 'Položiek', key: 'pocet', width: 10 },
    { header: 'Náklad bez DPH (€)', key: 'naklad', width: 18 },
    { header: 'Predaj bez DPH (€)', key: 'predaj', width: 18 },
    { header: 'Zisk (€)', key: 'zisk', width: 16 },
    { header: 'Podiel (%)', key: 'podiel', width: 12 },
  ]
  hSuhrn.insertRow(1, [`INTERNÝ ROZPOČET STAVBY — ${projekt.cislo} · ${projekt.nazov}`])
  hSuhrn.insertRow(2, [
    `Štandard: ${NAZVY_STANDARDOV[projekt.rozpocet.standard]} | Rozsah: ${NAZVY_ROZSAHOV[projekt.rozpocet.rozsah]} | Plocha: ${celkovaPlocha} m² | Predaj/m²: ${vys.predajNaM2BezDph} €`,
  ])
  hSuhrn.insertRow(3, [])
  hSuhrn.getRow(1).font = { bold: true, size: 13 }
  hSuhrn.getRow(4).font = { bold: true }

  for (const e of projekt.rozpocet.etapy) {
    const ve = vys.etapy[e.id]
    if (!ve) continue
    hSuhrn.addRow({
      cislo: e.cislo,
      nazov: e.nazov,
      stav: e.zapnuta ? 'Zapnutá' : 'Vypnutá',
      pocet: ve.pocetPoloziek,
      naklad: Number(ve.nakladBezDph),
      predaj: Number(ve.predajBezDph),
      zisk: Number(ve.ziskBezDph),
      podiel: ve.podielPredajaPct,
    })
  }
  hSuhrn.addRow({})
  hSuhrn.addRow({ nazov: 'Medzisúčet etáp', naklad: Number(vys.medzisucetNakladBezDph), predaj: Number(vys.medzisucetPredajBezDph) })
  hSuhrn.addRow({ nazov: 'Rezerva na nepredvídané práce', naklad: Number(vys.rezervaNakladBezDph), predaj: Number(vys.rezervaPredajBezDph) })
  const rSpolu = hSuhrn.addRow({
    nazov: 'CELKOM BEZ DPH',
    naklad: Number(vys.celkomNakladBezDph),
    predaj: Number(vys.celkomPredajBezDph),
    zisk: Number(vys.celkomZiskBezDph),
    podiel: Number(vys.marzaPct),
  })
  rSpolu.font = { bold: true }
  hSuhrn.addRow({ nazov: 'CELKOM S DPH', predaj: Number(vys.celkomPredajSDph) })

  const hPol = wb.addWorksheet('Položkový rozpočet (Interný)')
  hPol.columns = [
    { header: 'Etapa', key: 'etapa', width: 8 },
    { header: 'Kód', key: 'kod', width: 13 },
    { header: 'Položka', key: 'predmet', width: 46 },
    { header: 'MJ', key: 'mj', width: 9 },
    { header: 'Množstvo', key: 'mnozstvo', width: 12 },
    { header: 'Nákup MJ (€)', key: 'nakupMj', width: 14 },
    { header: 'Prirážka (%)', key: 'prirazkaPct', width: 12 },
    { header: 'Predaj MJ (€)', key: 'predajMj', width: 14 },
    { header: 'Náklad spolu (€)', key: 'naklad', width: 16 },
    { header: 'Predaj spolu (€)', key: 'predaj', width: 16 },
    { header: 'Zdroj ceny', key: 'zdrojCeny', width: 18 },
    { header: 'Dodávateľ', key: 'dodavatel', width: 22 },
    { header: 'Istota výmery', key: 'istota', width: 20 },
    { header: 'Vzorec z podkladov', key: 'vzorec', width: 48 },
  ]
  hPol.getRow(1).font = { bold: true }

  for (const e of projekt.rozpocet.etapy) {
    if (!e.zapnuta) continue
    const ve = vys.etapy[e.id]
    for (const p of e.polozky) {
      if (!p.zapocitana) continue
      const vp = ve?.polozky[p.id]
      if (!vp) continue
      hPol.addRow({
        etapa: e.cislo,
        kod: p.kod,
        predmet: p.predmet,
        mj: p.mj,
        mnozstvo: Number(p.mnozstvo),
        nakupMj: Number(vp.nakupMj),
        prirazkaPct: Math.round(Number(p.prirazka) * 1000) / 10,
        predajMj: Number(vp.predajMj),
        naklad: Number(vp.nakladBezDph),
        predaj: Number(vp.predajBezDph),
        zdrojCeny: NAZVY_ZDROJOV_CENY[p.zdrojCeny],
        dodavatel: p.dodavatel,
        istota: NAZVY_ISTOTY_VYMERY[p.istotaVymery],
        vzorec: p.vzorecVymery,
      })
    }
  }

  const hMiest = wb.addWorksheet('Podlažia a miestnosti')
  hMiest.columns = [
    { header: 'Podlažie', key: 'podlazie', width: 12 },
    { header: 'Číslo', key: 'cislo', width: 12 },
    { header: 'Názov priestoru', key: 'nazov', width: 38 },
    { header: 'Funkcia', key: 'funkcia', width: 26 },
    { header: 'Projektová výmera (m²)', key: 'proj', width: 20 },
    { header: 'Modelová výmera (m²)', key: 'mod', width: 20 },
    { header: 'Započítaná plocha (m²)', key: 'eff', width: 20 },
    { header: 'Obvod (bm)', key: 'obv', width: 14 },
    { header: 'Overená hranica', key: 'overena', width: 15 },
    { header: 'Poznámka presnosti', key: 'poznamka', width: 52 },
  ]
  hMiest.getRow(1).font = { bold: true }
  for (const m of projekt.struktura.miestnosti) {
    hMiest.addRow({
      podlazie: m.podlazieId,
      cislo: m.cislo ?? '—',
      nazov: m.nazov,
      funkcia: NAZVY_FUNKCII_MIESTNOSTI[m.funkcia],
      proj: m.projektovaPlochaM2 ?? '',
      mod: m.modelovaPlochaM2 ?? '',
      eff: m.efektivnaPlochaM2,
      obv: m.obvodM ?? '',
      overena: m.geometriaOverena ? 'Áno' : 'Orientačná',
      poznamka: m.poznamkaPresnosti ?? '',
    })
  }

  const hRiz = wb.addWorksheet('Podklady a riziká')
  hRiz.columns = [
    { header: 'Typ / Závažnosť', key: 'typ', width: 18 },
    { header: 'Názov / Oblasť', key: 'nazov', width: 44 },
    { header: 'Detail / Dopad na rozpočet', key: 'popis', width: 70 },
    { header: 'SHA-256 / Odkaz', key: 'odkaz', width: 46 },
  ]
  hRiz.getRow(1).font = { bold: true }
  for (const podkl of projekt.podklady) {
    hRiz.addRow({
      typ: `PODKLAD (${podkl.druh.toUpperCase()})`,
      nazov: podkl.nazov,
      popis: `${podkl.rola} — ${podkl.suborAleboCesta}`,
      odkaz: podkl.url || podkl.sha256 || '',
    })
  }
  for (const riz of projekt.struktura.rizika) {
    hRiz.addRow({
      typ: `RIZIKO (${riz.zavaznost.toUpperCase()})`,
      nazov: riz.oblast,
      popis: `${riz.popis} → ${riz.dopadNaRozpocet}`,
      odkaz: '',
    })
  }

  const buf = await wb.xlsx.writeBuffer()
  return Buffer.from(buf)
}
