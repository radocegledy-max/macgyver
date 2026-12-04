/**
 * Tlačiteľná A4 HTML/PDF šablóna cenovej ponuky a rozpočtového elaborátu pre Rozsiahle projekty.
 * - V klientskom režime používa výhradne `zostavKlientskyRozpocetProjektu` (žiadny nákup, marža, dodávateľ ani interný text).
 * - V internom režime pridá aj rozpis nákladu, zisku a zdroja cien (MacGyver / Subdodávateľ / Odhad).
 */
import { eur } from '@/lib/kalkulacia/format'
import {
  analyzujPriestoroveVymery,
  NAZVY_ROZSAHOV,
  NAZVY_STANDARDOV,
  NAZVY_ZDROJOV_CENY,
  vypocitajRozpocetProjektu,
  zostavKlientskyRozpocetProjektu,
  type RozsiahlyProjekt,
} from '@/lib/projekty'
import type { RezimExportuProjektu } from '../xlsx/projekt'
import { nacitajPisma } from './pisma'
import { vykresliPdf } from './prehliadac'
import type { PismaPdf } from './sablona'

function esc(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function fontFaceCss(pisma?: PismaPdf): string {
  if (!pisma || pisma.length === 0) return ''
  return pisma
    .map(
      (r) =>
        `@font-face{font-family:'${r.rodina}';font-style:normal;font-weight:${r.vaha};font-display:block;src:url(data:font/woff2;base64,${r.base64}) format('woff2');}`,
    )
    .join('\n')
}

export function htmlRozpoctuProjektu(
  projekt: RozsiahlyProjekt,
  rezim: RezimExportuProjektu,
  pisma?: PismaPdf,
): string {
  const plocha = analyzujPriestoroveVymery(projekt.struktura).celkovaPlochaM2
  const dnes = new Intl.DateTimeFormat('sk-SK', { dateStyle: 'medium', timeZone: 'Europe/Bratislava' }).format(new Date())

  if (rezim === 'klient') {
    const k = zostavKlientskyRozpocetProjektu(projekt.rozpocet, plocha)
    const rekapitulaciaRows = k.etapy
      .map(
        (e) =>
          `<tr><td class="num st-kod">${esc(e.cislo)}</td><td><strong>${esc(e.nazov)}</strong></td><td class="num right"><strong>${esc(eur(e.predajBezDph))}</strong></td></tr>`,
      )
      .join('')

    const detailHtml = k.etapy
      .map(
        (e) => `
      <section class="etapa">
        <div class="etapa-hlava">
          <span><strong>${esc(e.cislo)} · ${esc(e.nazov)}</strong></span>
          <span class="num"><strong>${esc(eur(e.predajBezDph))}</strong> bez DPH</span>
        </div>
        <table>
          <thead>
            <tr>
              <th style="width:46%">Položka a špecifikácia</th>
              <th style="width:12%" class="right">Množstvo</th>
              <th style="width:8%">MJ</th>
              <th style="width:16%" class="right">Jedn. cena</th>
              <th style="width:18%" class="right">Spolu bez DPH</th>
            </tr>
          </thead>
          <tbody>
            ${e.polozky
              .map(
                (p) => `<tr>
              <td><div class="pol-nazov">${esc(p.predmet)}</div>${p.popis ? `<div class="pol-popis">${esc(p.popis)}</div>` : ''}</td>
              <td class="num right">${esc(Number(p.mnozstvo).toLocaleString('sk-SK', { maximumFractionDigits: 2 }))}</td>
              <td>${esc(p.mj)}</td>
              <td class="num right">${esc(eur(p.predajMj))}</td>
              <td class="num right"><strong>${esc(eur(p.predajBezDph))}</strong></td>
            </tr>`,
              )
              .join('')}
          </tbody>
        </table>
      </section>`,
      )
      .join('')

    return zostavObalHtml(
      pisma,
      `Cenová ponuka · ${projekt.cislo} · ${projekt.nazov}`,
      `
      <header class="hlavicka">
        <div>
          <div class="znacka">MACGYVER BY SPRÁVCOVIA · CENOVÁ PONUKA ROZSIAHLEJ STAVBY</div>
          <h1>${esc(projekt.nazov)}</h1>
          <p class="podtitul">${esc(projekt.cislo)}${projekt.lokalita ? ` · ${esc(projekt.lokalita)}` : ''}${projekt.firmaNazov ? ` · Zhotoviteľ: ${esc(projekt.firmaNazov)}` : ''}</p>
        </div>
        <div class="meta-box num">
          <div>Dátum: <strong>${esc(dnes)}</strong></div>
          <div>Podlahová plocha: <strong>${esc(plocha.toLocaleString('sk-SK'))} m²</strong></div>
          <div>Podlažia / priestory: <strong>${projekt.struktura.podlazia.length} / ${projekt.struktura.miestnosti.length}</strong></div>
        </div>
      </header>

      <section class="karta">
        <h2>Rekapitulácia etáp a profesií</h2>
        <table>
          <thead><tr><th style="width:8%">Č.</th><th>Etapa / profesia</th><th style="width:24%" class="right">Cena bez DPH</th></tr></thead>
          <tbody>${rekapitulaciaRows}</tbody>
          <tfoot>
            <tr><td></td><td>Medzisúčet etáp</td><td class="num right">${esc(eur(k.medzisucetPredajBezDph))}</td></tr>
            ${Number(k.rezervaPredajBezDph) > 0 ? `<tr><td></td><td>Rezerva na nepredvídané práce (${esc(k.rezervaPodielPct)} %)</td><td class="num right">${esc(eur(k.rezervaPredajBezDph))}</td></tr>` : ''}
            <tr class="celkom"><td></td><td>CELKOVÁ CENA BEZ DPH (${esc(eur(k.predajNaM2BezDph))} / m²)</td><td class="num right">${esc(eur(k.celkomPredajBezDph))}</td></tr>
            <tr><td></td><td>DPH (${esc(k.sadzbaDphPct)} %)</td><td class="num right">${esc(eur(k.sumaDph))}</td></tr>
            <tr class="celkom"><td></td><td>CELKOVÁ CENA S DPH</td><td class="num right">${esc(eur(k.celkomPredajSDph))}</td></tr>
          </tfoot>
        </table>
      </section>

      ${detailHtml}

      <section class="karta podmienky">
        <h2>Podmienky realizácie a poznámky</h2>
        <p><strong>Predpokladaný termín realizácie:</strong> ${esc(k.terminRealizacie)}</p>
        <p><strong>Platobné podmienky:</strong> ${esc(k.platobnePodmienky)}</p>
        <ul>${k.poznamkyPreKlienta.map((poz) => `<li>${esc(poz)}</li>`).join('')}</ul>
      </section>
      `,
    )
  }

  // Interný rozpočtársky elaborát
  const vys = vypocitajRozpocetProjektu(projekt.rozpocet, plocha)
  const rekapRows = projekt.rozpocet.etapy
    .filter((e) => e.zapnuta)
    .map((e) => {
      const ve = vys.etapy[e.id]
      if (!ve) return ''
      return `<tr>
        <td class="num">${esc(e.cislo)}</td>
        <td><strong>${esc(e.nazov)}</strong></td>
        <td class="num right">${esc(eur(ve.nakladBezDph))}</td>
        <td class="num right"><strong>${esc(eur(ve.predajBezDph))}</strong></td>
        <td class="num right">${esc(eur(ve.ziskBezDph))}</td>
      </tr>`
    })
    .join('')

  const detailInterny = projekt.rozpocet.etapy
    .filter((e) => e.zapnuta)
    .map((e) => {
      const ve = vys.etapy[e.id]
      if (!ve) return ''
      return `<section class="etapa">
        <div class="etapa-hlava">
          <span><strong>${esc(e.cislo)} · ${esc(e.nazov)}</strong></span>
          <span class="num">Náklad ${esc(eur(ve.nakladBezDph))} · Predaj <strong>${esc(eur(ve.predajBezDph))}</strong></span>
        </div>
        <table>
          <thead>
            <tr>
              <th style="width:36%">Položka / vzorec z podkladov</th>
              <th style="width:10%" class="right">Množstvo</th>
              <th style="width:13%" class="right">Nákup MJ</th>
              <th style="width:13%" class="right">Predaj MJ</th>
              <th style="width:14%" class="right">Predaj spolu</th>
              <th style="width:14%">Zdroj ceny</th>
            </tr>
          </thead>
          <tbody>
            ${e.polozky
              .filter((p) => p.zapocitana)
              .map((p) => {
                const vp = ve.polozky[p.id]
                if (!vp) return ''
                return `<tr>
                  <td><div class="pol-nazov">${esc(p.predmet)}</div><div class="pol-popis">${esc(p.vzorecVymery)}${p.dodavatel ? ` · Dod.: ${esc(p.dodavatel)}` : ''}</div></td>
                  <td class="num right">${esc(Number(p.mnozstvo).toLocaleString('sk-SK', { maximumFractionDigits: 2 }))} ${esc(p.mj)}</td>
                  <td class="num right">${esc(eur(vp.nakupMj))}</td>
                  <td class="num right">${esc(eur(vp.predajMj))}</td>
                  <td class="num right"><strong>${esc(eur(vp.predajBezDph))}</strong></td>
                  <td>${esc(NAZVY_ZDROJOV_CENY[p.zdrojCeny])}</td>
                </tr>`
              })
              .join('')}
          </tbody>
        </table>
      </section>`
    })
    .join('')

  return zostavObalHtml(
    pisma,
    `Interný rozpočet · ${projekt.cislo} · ${projekt.nazov}`,
    `
    <header class="hlavicka">
      <div>
        <div class="znacka">INTERNÝ ROZPOČTÁRSKY ELABORÁT (NEPOSKYTOVAŤ KLIENTOVI)</div>
        <h1>${esc(projekt.nazov)}</h1>
        <p class="podtitul">${esc(projekt.cislo)} · ${esc(NAZVY_STANDARDOV[projekt.rozpocet.standard])} · ${esc(NAZVY_ROZSAHOV[projekt.rozpocet.rozsah])}</p>
      </div>
      <div class="meta-box num">
        <div>Dátum: <strong>${esc(dnes)}</strong></div>
        <div>Plocha: <strong>${esc(plocha.toLocaleString('sk-SK'))} m²</strong></div>
        <div>Marža: <strong>${esc(vys.marzaPct)} %</strong> | MacGyver cenník: <strong>${vys.podlaZdrojaCeny.macgyver_cennik.podielPredajaPct} %</strong></div>
      </div>
    </header>
    <section class="karta">
      <h2>Súhrn nákladov, predaja a marže</h2>
      <table>
        <thead><tr><th style="width:6%">Č.</th><th>Etapa</th><th class="right">Náklad bez DPH</th><th class="right">Predaj bez DPH</th><th class="right">Zisk</th></tr></thead>
        <tbody>${rekapRows}</tbody>
        <tfoot>
          <tr><td></td><td>Rezerva na nepredvídané práce</td><td class="num right">${esc(eur(vys.rezervaNakladBezDph))}</td><td class="num right">${esc(eur(vys.rezervaPredajBezDph))}</td><td></td></tr>
          <tr class="celkom"><td></td><td>CELKOM BEZ DPH (${esc(eur(vys.predajNaM2BezDph))}/m²)</td><td class="num right">${esc(eur(vys.celkomNakladBezDph))}</td><td class="num right">${esc(eur(vys.celkomPredajBezDph))}</td><td class="num right">${esc(eur(vys.celkomZiskBezDph))}</td></tr>
        </tfoot>
      </table>
    </section>
    ${detailInterny}
    `,
  )
}

function zostavObalHtml(pisma: PismaPdf | undefined, titulok: string, telo: string): string {
  return `<!doctype html>
<html lang="sk">
<head>
<meta charset="utf-8" />
<title>${esc(titulok)}</title>
<style>
${fontFaceCss(pisma)}
@page { size: A4 portrait; margin: 14mm 13mm; }
* { box-sizing: border-box; }
body {
  margin: 0;
  font-family: 'Inter', system-ui, -apple-system, sans-serif;
  font-size: 9.5px;
  line-height: 1.42;
  color: #1f2329;
}
.num { font-variant-numeric: tabular-nums; }
.right { text-align: right; }
.hlavicka {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  border-bottom: 2px solid #4F65AB;
  padding-bottom: 10px;
  margin-bottom: 14px;
}
.znacka {
  font-size: 8px;
  font-weight: 800;
  letter-spacing: 0.08em;
  color: #4F65AB;
  text-transform: uppercase;
}
h1 { margin: 3px 0 2px; font-size: 18px; font-weight: 800; color: #16181d; }
h2 { margin: 0 0 8px; font-size: 11.5px; font-weight: 700; color: #2B2C32; }
.podtitul { margin: 0; color: #54545A; font-size: 9.5px; }
.meta-box {
  background: #F4F6FB;
  border: 1px solid #DCE2F2;
  border-radius: 6px;
  padding: 7px 10px;
  font-size: 8.8px;
  min-width: 190px;
}
.karta { margin-bottom: 14px; }
.etapa { margin-bottom: 12px; break-inside: avoid-page; }
.etapa-hlava {
  display: flex;
  justify-content: space-between;
  background: #EEF1F9;
  border: 1px solid #D6DDF0;
  border-radius: 5px 5px 0 0;
  padding: 5px 8px;
  font-size: 9.5px;
}
table { width: 100%; border-collapse: collapse; }
th, td { border-bottom: 1px solid #E5E7EB; padding: 4.5px 6px; text-align: left; vertical-align: top; }
th { font-size: 8px; text-transform: uppercase; letter-spacing: 0.04em; color: #54545A; background: #FAFAFC; }
.pol-nazov { font-weight: 600; color: #1f2329; }
.pol-popis { font-size: 8px; color: #686B73; margin-top: 1px; }
tfoot td { padding-top: 6px; }
tr.celkom td { font-weight: 800; font-size: 10.2px; background: #F4F6FB; border-top: 1.5px solid #4F65AB; }
.podmienky p, .podmienky li { font-size: 8.8px; color: #374151; margin: 3px 0; }
</style>
</head>
<body>${telo}</body>
</html>`
}

export async function vytvorPdfRozsiahlehoProjektu(
  projekt: RozsiahlyProjekt,
  rezim: RezimExportuProjektu,
): Promise<Buffer> {
  const pisma = await nacitajPisma()
  const html = htmlRozpoctuProjektu(projekt, rezim, pisma)
  return vykresliPdf(html)
}
