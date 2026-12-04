/**
 * Tlačová A4 na šírku HTML šablóna pre projekt z nástroja Diktátor:
 * 1. strana: hlavička projektu, Verdikt Diktátora, Ganttov diagram (`[Číslo] · Zodpovedná osoba`) a súhrnná tabuľka krokov.
 * 2. strana: plynulý viacmesačný kalendár (`Pondelok – Nedeľa`) cez prelom mesiacov bez lámania týždňov.
 */
import {
  dnesIsoDiktator,
  formatujDatumDiktatorSk,
  formatujKratkyDatumDiktatorSk,
  MESIACE_DIKTATORA_KRATKE,
  MESIACE_DIKTATORA_NOMINATIV,
  popisNadvaznostiDiktatora,
  vypocitajHarmonogramDiktatora,
  zostavPlynuleTyzdne,
  type OsobaDiktatora,
  type ProjektDiktatora,
  type SablonaFirmyDiktator,
} from '@/lib/diktator'
import { nazovSviatkuSk } from '@/lib/harmonogram/sviatky'
import { nacitajPisma } from './pisma'
import { vykresliPdf } from './prehliadac'
import type { PismaPdf } from './sablona'

export type PodkladyDiktatorPdf = {
  projekt: ProjektDiktatora
  firmaNazov: string | null
  sablonaFirmy?: SablonaFirmyDiktator | null
  osoby: readonly OsobaDiktatora[]
}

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

export function htmlDiktatora(podklady: PodkladyDiktatorPdf, pisma?: PismaPdf): string {
  const dnes = dnesIsoDiktator()
  const vyp = vypocitajHarmonogramDiktatora({
    projekt: podklady.projekt,
    sablonaFirmy: podklady.sablonaFirmy,
    osoby: podklady.osoby,
    dnesIso: dnes,
  })
  const tyzdne = zostavPlynuleTyzdne({
    startIso: vyp.projektStartIso,
    koniecIso: vyp.projektKoniecIso,
    dnesIso: dnes,
  })

  const ganttRiadky = vyp.vypocitaneKroky
    .map((cs) => {
      const span = Math.max(1, vyp.celkovoDni)
      const leftPct = Math.max(0, (cs.normStart / span) * 100)
      const widthPct = Math.max(4, Math.min(100 - leftPct, ((cs.normKoniecExcl - cs.normStart) / span) * 100))
      const voVnutri = widthPct >= 36
      const predPruhom = !voVnutri && leftPct > 55
      const primarny = `[${podklady.projekt.cislo}] ${cs.vyriesenaOsobaMeno}`
      const sekundarny = `${cs.trvanieDni} d · ${formatujKratkyDatumDiktatorSk(cs.startIso)} – ${formatujKratkyDatumDiktatorSk(cs.koniecIso)}`

      return `
        <div class="g-row">
          <div class="g-left">
            <div class="g-step-title">
              <span class="g-num" style="background:${esc(cs.farbaMeta.bg)};color:${esc(cs.farbaMeta.text)};border-color:${esc(cs.farbaMeta.border)}">${cs.poradie}</span>
              <span>${esc(cs.nazov)}</span>
            </div>
            <div class="g-step-sub">[${esc(podklady.projekt.cislo)}] · ${esc(cs.vyriesenaOsobaMeno)}</div>
          </div>
          <div class="g-track">
            <div class="g-bar" style="left:${leftPct.toFixed(2)}%;width:${widthPct.toFixed(2)}%;background:${esc(cs.farbaMeta.bg)};color:${esc(cs.farbaMeta.text)};border:${cs.jeKriticky ? `1.8px solid ${esc(cs.farbaMeta.solid)}` : `1px solid ${esc(cs.farbaMeta.border)}`}">
              ${voVnutri ? `<span class="g-bar-main">${esc(primarny)}</span><span class="g-bar-sub">${esc(sekundarny)}</span>` : ''}
            </div>
            ${
              !voVnutri
                ? `<div class="g-callout" style="${predPruhom ? `right:${(100 - leftPct + 1).toFixed(2)}%;text-align:right` : `left:${(leftPct + widthPct + 1).toFixed(2)}%`}"><strong style="color:${esc(cs.farbaMeta.solid)}">${esc(primarny)}</strong> · <span>${esc(sekundarny)}</span></div>`
                : ''
            }
          </div>
        </div>
      `
    })
    .join('')

  const tabulkaRiadky = vyp.vypocitaneKroky
    .map(
      (cs) => `
      <tr>
        <td><span class="dot" style="background:${esc(cs.farbaMeta.solid)}"></span>${cs.poradie}. ${esc(cs.nazov)}</td>
        <td class="num bold">${esc(podklady.projekt.cislo)}</td>
        <td class="bold">${esc(cs.vyriesenaOsobaMeno)}</td>
        <td>${esc(popisNadvaznostiDiktatora(cs, podklady.projekt.kroky))}</td>
        <td class="num bold">${cs.trvanieDni} d</td>
        <td class="num">${esc(formatujDatumDiktatorSk(cs.startIso))}</td>
        <td class="num">${esc(formatujDatumDiktatorSk(cs.koniecIso))}</td>
        <td>${cs.jeKriticky ? '<span class="pill pill-accent">Kritický (0 d)</span>' : `<span class="pill">Rezerva +${cs.rezervaDni} d</span>`}</td>
      </tr>
    `,
    )
    .join('')

  const kalendarRiadky = tyzdne
    .map((tyzden, wIdx) => {
      const bunky = tyzden
        .map((iso, dIdx) => {
          const denCislo = Number(iso.slice(8, 10))
          const mesIdx = Number(iso.slice(5, 7)) - 1
          const rokCislo = Number(iso.slice(0, 4))
          const prvyDenMesiaca = denCislo === 1
          const prvaBunka = wIdx === 0 && dIdx === 0
          const predDen = dIdx > 0 ? tyzden[dIdx - 1] : null
          const predTyz = wIdx > 0 ? tyzdne[wIdx - 1]?.[dIdx] : null
          const zmenaVlavo = Boolean(predDen && predDen.slice(0, 7) !== iso.slice(0, 7))
          const zmenaHore = Boolean(predTyz && predTyz.slice(0, 7) !== iso.slice(0, 7))
          const vikend = dIdx >= 5
          const sviatok = nazovSviatkuSk(iso)
          const krokyDna = vyp.vypocitaneKroky.filter((cs) => cs.doKalendara && cs.aktivneDni.includes(iso))

          const triedy = [
            'c-day',
            vikend || sviatok ? 'c-off' : '',
            zmenaVlavo ? 'c-m-left' : '',
            zmenaHore ? 'c-m-top' : '',
          ]
            .filter(Boolean)
            .join(' ')

          const kartyHtml = krokyDna
            .map(
              (cs) => `
              <div class="c-card" style="background:${esc(cs.farbaMeta.bg)};color:${esc(cs.farbaMeta.text)};border-left:2.5px solid ${esc(cs.farbaMeta.solid)}">
                <div class="c-card-top">[${esc(podklady.projekt.cislo)}] · ${esc(cs.vyriesenaOsobaMeno)}</div>
                <div class="c-card-name">${cs.poradie}. ${esc(cs.nazov)}</div>
              </div>
            `,
            )
            .join('')

          return `
            <div class="${triedy}">
              <div class="c-head">
                ${
                  prvyDenMesiaca || prvaBunka
                    ? `<span class="${prvyDenMesiaca ? 'c-mpill-solid' : 'c-mpill-soft'}">${denCislo}. ${esc(MESIACE_DIKTATORA_NOMINATIV[mesIdx] ?? '')} ${rokCislo}</span>`
                    : `<span class="c-date">${denCislo}. ${esc(MESIACE_DIKTATORA_KRATKE[mesIdx] ?? '')}</span>`
                }
                ${iso === vyp.projektStartIso ? '<span class="c-tag c-tag-ok">ŠTART</span>' : ''}
                ${iso === vyp.projektKoniecIso ? '<span class="c-tag c-tag-warn">TERMÍN</span>' : ''}
              </div>
              ${sviatok ? `<div class="c-hol">Sviatok SR: ${esc(sviatok)}</div>` : ''}
              <div class="c-cards">${kartyHtml}</div>
            </div>
          `
        })
        .join('')
      return `<div class="c-week">${bunky}</div>`
    })
    .join('')

  return `<!doctype html>
<html lang="sk">
<head>
<meta charset="utf-8" />
<title>Diktátor · ${esc(podklady.projekt.cislo)} ${esc(podklady.projekt.nazov)}</title>
<style>
  ${fontFaceCss(pisma)}
  @page { size: A4 landscape; margin: 10mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color: #16181d; background: #fff; font-size: 9.5px; line-height: 1.35; }
  .num { font-variant-numeric: tabular-nums; }
  .bold { font-weight: 700; }
  .head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; border-bottom: 1.5px solid #4F65AB; padding-bottom: 7px; margin-bottom: 9px; }
  .brand { font-size: 8px; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; color: #4F65AB; }
  .title { font-size: 16px; font-weight: 800; letter-spacing: -0.02em; margin: 2px 0 0; }
  .sub { font-size: 9px; color: #54545A; margin-top: 2px; }
  .verdict { background: #F5F7FC; border: 1px solid #CFD8EE; border-radius: 8px; padding: 7px 10px; margin-bottom: 10px; display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; }
  .verdict.late { background: #FEF2F2; border-color: #FCA5A5; }
  .verdict-main { font-size: 10.5px; font-weight: 700; }
  .verdict-badges { display: flex; gap: 6px; flex-wrap: wrap; }
  .pill { display: inline-block; padding: 2px 6px; border-radius: 999px; background: #EEF1F6; color: #363945; font-size: 8.5px; font-weight: 700; }
  .pill-accent { background: #E4EAF8; color: #364B8E; }
  .pill-ok { background: #DCFCE7; color: #166534; }
  .pill-danger { background: #FEE2E2; color: #991B1B; }
  .sec-title { font-size: 9px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.06em; color: #54545A; margin: 10px 0 5px; }
  .gantt { border: 1px solid #E2E5EC; border-radius: 8px; padding: 8px 10px; }
  .g-row { display: grid; grid-template-columns: 205px 1fr; gap: 10px; align-items: center; padding: 4px 0; border-bottom: 1px solid #ECEEF3; }
  .g-row:last-child { border-bottom: none; }
  .g-step-title { display: flex; align-items: center; gap: 5px; font-weight: 700; font-size: 9px; }
  .g-num { display: inline-flex; width: 15px; height: 15px; align-items: center; justify-content: center; border-radius: 4px; border: 1px solid transparent; font-size: 8px; font-weight: 800; flex-shrink: 0; }
  .g-step-sub { font-size: 8px; color: #54545A; margin-top: 1px; font-weight: 600; }
  .g-track { position: relative; height: 24px; border-radius: 6px; background: #F7F8FA; border: 1px solid #E5E7EB; }
  .g-bar { position: absolute; top: 2px; bottom: 2px; border-radius: 5px; display: flex; align-items: center; justify-content: space-between; padding: 0 6px; gap: 4px; }
  .g-bar-main { font-size: 8px; font-weight: 800; white-space: nowrap; }
  .g-bar-sub { font-size: 7.5px; font-weight: 600; white-space: nowrap; opacity: 0.9; }
  .g-callout { position: absolute; top: 50%; transform: translateY(-50%); font-size: 8px; white-space: nowrap; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 8.5px; }
  th { text-align: left; color: #54545A; font-weight: 700; border-bottom: 1px solid #D5DAE6; padding: 4px 5px; background: #F8F9FC; }
  td { border-bottom: 1px solid #ECEEF3; padding: 4px 5px; vertical-align: middle; }
  .dot { display: inline-block; width: 7px; height: 7px; border-radius: 999px; margin-right: 4px; }
  .page-break { page-break-before: always; }
  .cal { border: 1px solid #D5DAE6; border-radius: 8px; overflow: hidden; }
  .cal-head { display: grid; grid-template-columns: repeat(7, 1fr); background: #F4F6FB; border-bottom: 1px solid #D5DAE6; }
  .cal-head div { padding: 5px 6px; font-size: 8.5px; font-weight: 800; color: #3A3F4B; border-right: 1px solid #E2E5EC; }
  .cal-head div:last-child { border-right: none; }
  .c-week { display: grid; grid-template-columns: repeat(7, 1fr); border-bottom: 1px solid #E2E5EC; page-break-inside: avoid; }
  .c-week:last-child { border-bottom: none; }
  .c-day { min-height: 58px; padding: 4px; border-right: 1px solid #E2E5EC; display: flex; flex-direction: column; gap: 3px; }
  .c-day:last-child { border-right: none; }
  .c-off { background: #F7F8FA; }
  .c-m-left { border-left: 2px solid #4F65AB; }
  .c-m-top { border-top: 2px solid #4F65AB; }
  .c-head { display: flex; justify-content: space-between; align-items: center; gap: 2px; flex-wrap: wrap; }
  .c-date { font-size: 8px; font-weight: 700; color: #4A4F5C; }
  .c-mpill-solid { background: #4F65AB; color: #fff; font-size: 7.5px; font-weight: 800; padding: 1px 5px; border-radius: 999px; }
  .c-mpill-soft { background: #E4EAF8; color: #364B8E; font-size: 7.5px; font-weight: 800; padding: 1px 5px; border-radius: 999px; }
  .c-tag { font-size: 6.5px; font-weight: 800; padding: 1px 4px; border-radius: 999px; }
  .c-tag-ok { background: #DCFCE7; color: #166534; }
  .c-tag-warn { background: #FEF3C7; color: #92400E; }
  .c-hol { font-size: 7px; font-weight: 700; color: #B45309; }
  .c-cards { display: flex; flex-direction: column; gap: 2px; }
  .c-card { padding: 2px 4px; border-radius: 4px; font-size: 7.2px; line-height: 1.25; }
  .c-card-top { font-weight: 800; }
  .c-card-name { font-weight: 600; opacity: 0.92; }
</style>
</head>
<body>
  <div class="head">
    <div>
      <div class="brand">MACGYVER by SPRÁVCOVIA · DIKTÁTOR</div>
      <div class="title">[${esc(podklady.projekt.cislo)}] ${esc(podklady.projekt.nazov)}</div>
      <div class="sub">
        ${podklady.firmaNazov ? `${esc(podklady.firmaNazov)} · ` : ''}
        ${vyp.smer === 'backward' ? 'Spätný výpočet od ukončenia' : 'Dopredný výpočet od štartu'} ·
        ${vyp.rezimDni === 'workdays' ? 'Pracovné dni + sviatky SR' : 'Kalendárne dni'}
      </div>
    </div>
    <div style="text-align:right">
      <div class="pill pill-accent num">${esc(formatujDatumDiktatorSk(vyp.projektStartIso, false))} → ${esc(formatujDatumDiktatorSk(vyp.projektKoniecIso, false))}</div>
      <div class="sub num">Celkom ${vyp.celkovoDni} ${vyp.rezimDni === 'workdays' ? 'prac. dní' : 'kal. dní'} · ${vyp.vypocitaneKroky.length} krokov</div>
    </div>
  </div>

  <div class="verdict ${vyp.jeOneskorenyStart ? 'late' : ''}">
    <div class="verdict-main">
      ${
        vyp.smer === 'backward'
          ? `Najneskorší štart projektu: ${esc(formatujDatumDiktatorSk(vyp.projektStartIso))}`
          : `Vypočítané ukončenie projektu: ${esc(formatujDatumDiktatorSk(vyp.projektKoniecIso))}`
      }
    </div>
    <div class="verdict-badges">
      ${vyp.usporaParalelneDni > 0 ? `<span class="pill pill-ok">Paralelný beh šetrí ${vyp.usporaParalelneDni} d</span>` : ''}
      ${
        vyp.jeOneskorenyStart
          ? `<span class="pill pill-danger">Štart je ${Math.abs(vyp.rezervaPredStartomDni)} d pred dneškom!</span>`
          : `<span class="pill pill-ok">Rezerva pred štartom: ${vyp.rezervaPredStartomDni} d</span>`
      }
      ${
        vyp.sviatkyVRozsahu.length > 0
          ? `<span class="pill">Preskočené sviatky SR: ${esc(vyp.sviatkyVRozsahu.map((s) => formatujDatumDiktatorSk(s.iso, false)).join(', '))}</span>`
          : ''
      }
    </div>
  </div>

  <div class="sec-title">Celkový harmonogram (Gantt)</div>
  <div class="gantt">${ganttRiadky}</div>

  <div class="sec-title">Súhrnný rozpis krokov a nadväzností</div>
  <table>
    <thead>
      <tr>
        <th>Krok</th>
        <th>Číslo projektu</th>
        <th>Zodpovedná osoba</th>
        <th>Nadväznosť</th>
        <th>Rozsah</th>
        <th>Začiatok</th>
        <th>Koniec</th>
        <th>Kritická cesta</th>
      </tr>
    </thead>
    <tbody>${tabulkaRiadky}</tbody>
  </table>

  <div class="page-break"></div>
  <div class="head">
    <div>
      <div class="brand">DIKTÁTOR · PLYNULÝ KALENDÁR PROJEKTU</div>
      <div class="title">[${esc(podklady.projekt.cislo)}] ${esc(podklady.projekt.nazov)}</div>
    </div>
    <div class="pill pill-accent num">${esc(formatujDatumDiktatorSk(vyp.projektStartIso, false))} → ${esc(formatujDatumDiktatorSk(vyp.projektKoniecIso, false))}</div>
  </div>

  <div class="cal">
    <div class="cal-head">
      <div>Pondelok</div>
      <div>Utorok</div>
      <div>Streda</div>
      <div>Štvrtok</div>
      <div>Piatok</div>
      <div>Sobota</div>
      <div>Nedeľa</div>
    </div>
    ${kalendarRiadky}
  </div>
</body>
</html>`
}

export async function vytvorPdfDiktatora(podklady: PodkladyDiktatorPdf): Promise<Uint8Array> {
  const pisma = await nacitajPisma()
  const html = htmlDiktatora(podklady, pisma)
  return vykresliPdf(html, { krajina: true })
}
