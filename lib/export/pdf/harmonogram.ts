/**
 * Tlačová A4 na šírku HTML šablóna pre Harmonogram prác a dodávok (1 mesiac = 1 strana A4 na šírku).
 * Verná predlohe reálneho harmonogramu (rok kalendára + názov mesiaca + projekt + Pondelok prvý deň v týždni +
 * adresa/objekt + poznámka o zameraní + 7-stĺpcový kalendár Po–Ne so sivými víkendami a farebnými pruhmi profesií).
 */
import {
  DNI_TYZDNA_SK,
  vypocitajHarmonogram,
  zostavMesiaceKalendara,
  type HarmonogramZakazky,
  type ProfesiaHarmonogramu,
} from '@/lib/harmonogram'
import { nacitajPisma } from './pisma'
import { vykresliPdf } from './prehliadac'
import type { PismaPdf } from './sablona'

export type PodkladyHarmonogramPdf = {
  cisloZakazky: string
  nazovZakazky: string
  klient: string | null
  adresa: string | null
  firmaNazov: string | null
  harmonogram: HarmonogramZakazky
  profesie: readonly ProfesiaHarmonogramu[]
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

/** Zostaví kompletný samostatný HTML dokument (A4 na šírku, 1 mesiac na stranu) pre Chromium PDF aj priamy náhľad. */
export function htmlHarmonogramu(podklady: PodkladyHarmonogramPdf, pisma?: PismaPdf): string {
  const vypocet = vypocitajHarmonogram(podklady.harmonogram, podklady.profesie)
  const mesiace = zostavMesiaceKalendara(vypocet, podklady.harmonogram.preskakovatSviatky)
  const poznamka = podklady.harmonogram.poznamka.trim() || vypocet.zameranie?.poznamka || ''
  const riadkyObjektu = [podklady.klient?.trim(), ...(podklady.adresa?.trim().split(/\r?\n|,\s*/).filter(Boolean) ?? [])].filter(
    (x): x is string => Boolean(x),
  )

  const stranyHtml = mesiace
    .map((mesiac, idx) => {
      const jePosledna = idx === mesiace.length - 1
      const riadkyTyznov = mesiac.tyzdne
        .map((tyzden) => {
          const bunky = tyzden.dni
            .map((den) => {
              const triedy = ['den', !den.vMesiaci ? 'mimo' : '', den.jeVikend ? 'vikend' : '', den.sviatokNazov ? 'sviatok' : '']
                .filter(Boolean)
                .join(' ')
              const pruhyHtml = den.pruhy
                .map((pruh) => {
                  if (!pruh) return '<div class="pruh pruh-prazdny"></div>'
                  if (pruh.jeMilnik) {
                    return `<div class="pruh pruh-milnik" style="background:${esc(pruh.farbaPozadia)};color:${esc(pruh.farbaTextu)}"><span class="pruh-nazov-milnik">${esc(pruh.nazov)}</span></div>`
                  }
                  return `<div class="pruh" style="background:${esc(pruh.farbaPozadia)};color:${esc(pruh.farbaTextu)}"><span class="pruh-prof">${esc(pruh.profesiaNazov)}</span><span class="pruh-cinnost">${esc(pruh.nazov)}</span></div>`
                })
                .join('')

              return `<td class="${triedy}">
                <div class="den-hlava">
                  ${den.sviatokNazov && den.vMesiaci ? `<span class="den-sviatok">${esc(den.sviatokNazov)}</span>` : '<span></span>'}
                  <span class="den-cislo">${String(den.den).padStart(2, '0')}</span>
                </div>
                <div class="den-pruhy">${pruhyHtml}</div>
              </td>`
            })
            .join('')
          return `<tr>${bunky}</tr>`
        })
        .join('')

      return `<section class="strana${jePosledna ? ' posledna' : ''}">
        <header class="hlavicka">
          <div class="hlavicka-lavo">
            <div class="rok-blok">
              <div class="rok">${mesiac.rok}</div>
              <div class="podtitul">ROK KALENDÁRA</div>
            </div>
            <div class="mesiac-blok">
              <div class="mesiac">${esc(mesiac.nazovMesiaca)}</div>
              <div class="podtitul">${esc(podklady.nazovZakazky.toLocaleUpperCase('sk-SK'))}</div>
            </div>
          </div>
          <div class="hlavicka-stred">
            <div class="stred-hore">PONDELOK</div>
            <div class="podtitul">PRVÝ DEŇ V TÝŽDNI</div>
          </div>
          <div class="hlavicka-pravo">
            <div class="pravo-horny">
              <div class="objekt">
                ${riadkyObjektu.map((r) => `<div>${esc(r)}</div>`).join('') || `<div>Zákazka ${esc(podklady.cisloZakazky)}</div>`}
              </div>
              <div class="nazov-dokumentu">
                <div>HARMONOGRAM</div>
                <div>PRÁC A DODÁVOK</div>
              </div>
            </div>
            ${
              poznamka
                ? `<div class="poznamka-blok"><div class="poznamka-stitok">poznámka:</div><div class="poznamka-text">${esc(poznamka)}</div></div>`
                : ''
            }
          </div>
        </header>

        <table class="mriezka">
          <thead>
            <tr>
              ${DNI_TYZDNA_SK.map((d) => `<th>${esc(d)}</th>`).join('')}
            </tr>
          </thead>
          <tbody>
            ${riadkyTyznov}
          </tbody>
        </table>

        <footer class="pata">
          <span>${esc(podklady.firmaNazov ?? 'MacGyver by Správcovia')} · Zákazka ${esc(podklady.cisloZakazky)}</span>
          <span>Strana ${idx + 1} z ${mesiace.length}</span>
        </footer>
      </section>`
    })
    .join('\n')

  return `<!DOCTYPE html>
<html lang="sk">
<head>
<meta charset="utf-8">
<title>Harmonogram prác – ${esc(podklady.nazovZakazky)}</title>
<style>
${fontFaceCss(pisma)}
@page { size: A4 landscape; margin: 9mm 10mm; }
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body {
  font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  color: #16181F;
  background: #FFFFFF;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}
.strana {
  display: flex;
  flex-direction: column;
  height: 190mm;
  break-after: page;
  page-break-after: always;
}
.strana.posledna {
  break-after: auto;
  page-break-after: auto;
}
.hlavicka {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  padding-bottom: 6px;
}
.hlavicka-lavo {
  display: flex;
  align-items: baseline;
  gap: 22px;
  min-width: 0;
}
.rok {
  font-size: 27px;
  font-weight: 700;
  line-height: 1;
  color: #364A8A;
  font-variant-numeric: tabular-nums;
}
.mesiac {
  font-size: 27px;
  font-weight: 800;
  line-height: 1;
  letter-spacing: 0.01em;
  color: #16181F;
}
.podtitul {
  margin-top: 3px;
  font-size: 7.5px;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: #6B7280;
}
.hlavicka-stred {
  text-align: center;
  padding-top: 10px;
  flex-shrink: 0;
}
.stred-hore {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.05em;
  color: #16181F;
}
.hlavicka-pravo {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 4px;
  min-width: 240px;
  max-width: 340px;
}
.pravo-horny {
  display: flex;
  align-items: flex-start;
  justify-content: flex-end;
  gap: 18px;
  width: 100%;
}
.objekt {
  font-size: 8.5px;
  font-weight: 700;
  line-height: 1.32;
  text-align: left;
  color: #16181F;
}
.nazov-dokumentu {
  font-size: 9px;
  font-weight: 600;
  line-height: 1.32;
  letter-spacing: 0.04em;
  text-align: right;
  color: #374151;
  flex-shrink: 0;
}
.poznamka-blok {
  text-align: right;
  line-height: 1.25;
}
.poznamka-stitok {
  font-size: 7.5px;
  font-weight: 600;
  color: #6B7280;
}
.poznamka-text {
  font-size: 8.5px;
  font-weight: 800;
  color: #111111;
}
.mriezka {
  width: 100%;
  flex: 1;
  border-collapse: collapse;
  table-layout: fixed;
}
.mriezka thead th {
  padding: 0 4px 5px;
  font-size: 9.5px;
  font-weight: 700;
  text-align: center;
  color: #1F2937;
  border-bottom: 1.4px solid #1F2937;
}
.mriezka tbody td {
  border: 0.8px solid #374151;
  vertical-align: top;
  padding: 0;
  height: 29mm;
  overflow: hidden;
}
.mriezka tbody td.vikend {
  background: #D7DAE0;
}
.mriezka tbody td.sviatok:not(.vikend) {
  background: #F4F5F8;
}
.den-hlava {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 2px 5px 2px 4px;
  min-height: 16px;
}
.den-sviatok {
  font-size: 6.5px;
  font-weight: 700;
  color: #6B7280;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 78%;
}
.den-cislo {
  font-size: 9.5px;
  font-weight: 700;
  color: #1F2937;
  font-variant-numeric: tabular-nums;
}
td.mimo .den-cislo {
  color: #9CA3AF;
  font-weight: 500;
}
td.vikend .den-hlava {
  background: #FFFFFF;
}
.den-pruhy {
  display: flex;
  flex-direction: column;
  gap: 1.5px;
}
.pruh {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 36px;
  padding: 3px 4px;
  text-align: center;
  line-height: 1.18;
  overflow: hidden;
}
.pruh-prazdny {
  background: transparent;
}
.pruh-prof {
  font-size: 8.5px;
  font-weight: 800;
  letter-spacing: 0.02em;
  text-transform: uppercase;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 100%;
}
.pruh-cinnost {
  font-size: 8.5px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 100%;
}
.pruh-milnik {
  min-height: 36px;
}
.pruh-nazov-milnik {
  font-size: 8.8px;
  font-weight: 800;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 100%;
}
.pata {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-top: 5px;
  font-size: 8px;
  font-weight: 600;
  color: #6B7280;
}
</style>
</head>
<body>
${stranyHtml}
</body>
</html>`
}

/** Vytvorí tlačiteľné A4 na šírku PDF harmonogramu prác (1 mesiac = 1 strana) cez Chromium. */
export async function vytvorPdfHarmonogramu(podklady: PodkladyHarmonogramPdf): Promise<Buffer> {
  return vykresliPdf(htmlHarmonogramu(podklady, await nacitajPisma()), { krajina: true })
}
