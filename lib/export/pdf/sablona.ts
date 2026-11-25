/**
 * HTML šablóna PDF ponuky (ANALYZA R22): odvodená od náhľadu pre klienta (Main:625–660) – rovnaká štruktúra
 * a typografia (Sora nadpisy, Inter text), farby dizajnu zo svetlého režimu, A4 s tlačovými okrajmi.
 *
 * - Vstup je iba `PonukaPreKlienta` (žiadne interné údaje), výstup jeden reťazec HTML bez JavaScriptu.
 * - Písma a logo sú vložené ako `data:` URI; CSP v `<meta>` zakáže akékoľvek ďalšie načítanie aj skripty.
 * - Bežiaca hlavička a pätička s číslami strán sú okraje strany `@page` (Chromium ≥ 131), nie JavaScript.
 * - Interné upozornenia náhľadu („4 položky bez ceny“) objekt ponuky nemá, takže v PDF nikdy nie sú.
 */
import { NB } from '@/lib/kalkulacia'
import type { HlavickaPonuky, ObsahModulu, PolozkaPreKlienta, PonukaPreKlienta, RiadokZhrnutia, SumyPreKlienta } from '@/lib/klient/typy'
import {
  DOLOZKA_PRENESENIA,
  ODDELOVAC_UDAJOV,
  popisUdaja,
  riadkyOdberatela,
  rozdelUdaje,
  textCenyMj,
  textDatumu,
  textDph,
  textMnozstva,
  textPercent,
  textSumy,
  VETA_NEPLATITELA,
  ZASTUPNE,
} from '@/lib/klient/zobrazenie'
import { cisloNaDveMiesta, skupina } from '@/lib/moduly'

/** Statický rez písma (woff2 ako base64) – `lib/export/pdf/pisma.ts`. */
export type RezPisma = { rodina: 'Inter' | 'Sora'; vaha: number; podmnozina: 'latin' | 'latin-ext'; base64: string }

/** Písma PDF. Bez písiem (rýchle testy šablóny) sa použijú záložné systémové. */
export type PismaPdf = RezPisma[]

const UNICODE_LATIN =
  'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD'
const UNICODE_LATIN_EXT =
  'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF'

/** Farby skupín (svetlý režim, app/globals.css – stráži test šablóny): bodka a nadtitulok modulu. */
export const FARBY_SKUPIN = {
  stavba: { g: '#5B74FF', ink: '#3550E6', soft: '#E8ECFF' },
  povrchy: { g: '#FF6B9A', ink: '#C2185B', soft: '#FFE7EF' },
  interier: { g: '#2CCB97', ink: '#0B7D59', soft: '#DDF7EE' },
  rezia: { g: '#9B6BFF', ink: '#6D3FE0', soft: '#EFE7FF' },
} as const

const POVOLENE_LOGO = /^image\/(png|jpeg|webp|gif|svg\+xml)$/

/** HTML text (obsah aj atribút). */
export function esc(text: string): string {
  return text.replace(/[&<>"']/g, (z) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[z] as string)
}

/** Reťazec pre CSS `content: "…"`. */
export function cssText(text: string): string {
  return `"${text.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/[\r\n]+/g, ' ')}"`
}

function stylPisiem(pisma: PismaPdf | null): string {
  return (pisma ?? [])
    .map(
      (r) =>
        `@font-face{font-family:${r.rodina};font-style:normal;font-weight:${r.vaha};font-display:block;` +
        `src:url(data:font/woff2;base64,${r.base64}) format("woff2");unicode-range:${r.podmnozina === 'latin' ? UNICODE_LATIN : UNICODE_LATIN_EXT}}`,
    )
    .join('\n')
}

function stylStrany(h: HlavickaPonuky): string {
  const hore = `${h.firma.nazov} · Cenová ponuka ${h.cisloPonuky}`
  const vpravo = `${h.zakazka} · verzia ${h.verzia}`
  // neplatiteľ DPH bez IČ DPH (kolo k10) – IČ DPH sa vynechá
  const dole = `IČO ${h.firma.ico} · DIČ ${h.firma.dic}${h.firma.icDph ? ` · IČ DPH ${h.firma.icDph}` : ''}`
  const okraj = 'font-family:Inter,sans-serif;font-size:7.5pt;color:#5E657B;'
  return `
@page{size:A4;margin:18mm 16mm 17mm 16mm;
  @top-left{content:${cssText(hore)};${okraj}vertical-align:bottom;padding-bottom:4mm}
  @top-right{content:${cssText(vpravo)};${okraj}vertical-align:bottom;padding-bottom:4mm}
  @bottom-left{content:${cssText(dole)};${okraj}vertical-align:top;padding-top:4mm}
  @bottom-right{content:"Strana " counter(page) " z " counter(pages);${okraj}vertical-align:top;padding-top:4mm}
}
@page :first{@top-left{content:none}@top-right{content:none}}`
}

const STYL = `
*{box-sizing:border-box;margin:0;padding:0}
html{-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font-family:Inter,ui-sans-serif,system-ui,sans-serif;font-size:9.5pt;line-height:1.45;color:#12141C;background:#FFFFFF;font-feature-settings:"tnum" 1}
.num{font-variant-numeric:tabular-nums;white-space:nowrap}
.display{font-family:Sora,Inter,ui-sans-serif,sans-serif}
.ink2{color:#474D63}.ink3{color:#5E657B}
.zastupny{color:#474D63}
.hlavicka{display:flex;justify-content:space-between;align-items:flex-start;gap:16px}
.logo{display:flex;align-items:center;justify-content:center;height:56px;width:176px;border:2px dashed #E1E4EE;border-radius:12px;font-size:9.5pt;font-weight:600;color:#474D63}
.logo-obr{display:block;max-height:56px;max-width:220px;object-fit:contain}
.doklad{text-align:right}
.doklad .maly{font-size:9pt;color:#474D63}
.doklad .cislo{font-family:Sora,Inter,sans-serif;font-size:14pt;font-weight:700}
.strany{display:grid;grid-template-columns:1.2fr 1fr 1.05fr;gap:20px;margin-top:16px}
.strany h2{font-size:7.5pt;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:#5E657B}
.strany p.meno{margin-top:3px;font-weight:600;font-size:10.5pt;color:#12141C}
.strany p{color:#474D63}
.strany p.adresa{white-space:pre-line}
.titul{margin-top:18px}
.titul h1{font-family:Sora,Inter,sans-serif;font-size:20pt;font-weight:800;letter-spacing:-.01em;line-height:1.2}
.titul .pod{margin-top:2px;color:#474D63}
.meta{display:grid;grid-template-columns:auto 1fr;gap:1px 12px;margin-top:3px}
.meta dt{color:#474D63;white-space:nowrap}
.meta dd{font-weight:600;text-align:right}
h2.nadpis{font-family:Sora,Inter,sans-serif;font-size:13pt;font-weight:700;letter-spacing:-.01em;margin-top:18px}
.zhrnutie table{width:100%;border-collapse:collapse;margin-top:8px}
.zhrnutie th{font-size:7.5pt;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:#5E657B;text-align:left;padding:0 0 5px}
.zhrnutie td{padding:3px 0;border-bottom:1px solid #E1E4EE;vertical-align:baseline}
.zhrnutie td.c{width:30px;color:#5E657B;font-size:8.5pt}
.zhrnutie td.s,.zhrnutie th.s{text-align:right}
.zhrnutie td.s{font-weight:600}
.zhrnutie tr.medzi td{border-bottom:0;background:#EEF0F6;padding:6px 10px;font-weight:600}
.zhrnutie tr.medzi td:first-child{border-radius:10px 0 0 10px;color:#474D63;font-weight:500}
.zhrnutie tr.medzi td:last-child{border-radius:0 10px 10px 0}
.zhrnutie tr.zaokr td{color:#474D63;font-weight:400}
.bodka{display:inline-block;width:8px;height:8px;border-radius:3px;margin-right:8px;vertical-align:1px}
h3.podnadpis{font-family:Sora,Inter,sans-serif;font-size:11pt;font-weight:700;margin-top:12px}
.sucty{margin-left:auto;margin-top:14px;width:300px;display:grid;grid-template-columns:1fr auto;gap:3px 24px;break-inside:avoid}
.sucty dt{color:#474D63}
.sucty dd{text-align:right;font-weight:600}
.sucty dt.velke,.sucty dd.velke{font-family:Sora,Inter,sans-serif;font-size:12.5pt;font-weight:700;color:#12141C;margin-top:2px}
.dolozka{margin-top:10px;margin-left:auto;width:300px;font-size:8pt;color:#474D63;break-inside:avoid}
.modul{break-before:page}
.modul.prvy-modul{break-before:auto;margin-top:26px}
.modul header .nad{font-size:8.5pt;font-weight:600}
.modul header h2{font-family:Sora,Inter,sans-serif;font-size:19pt;font-weight:800;letter-spacing:-.01em;line-height:1.25;margin-top:2px}
.modul header p{color:#474D63}
table.polozky{width:100%;border-collapse:collapse;margin-top:14px;table-layout:fixed}
table.polozky col.c{width:26px}
table.polozky thead th{font-size:7.5pt;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:#5E657B;text-align:right;padding:0 0 4px 10px}
table.polozky thead th.p{text-align:left;padding-left:0}
table.polozky thead th.c{text-align:left;padding-left:0;width:24px}
table.polozky col.q{width:86px}
table.polozky col.cm{width:92px}
table.polozky col.sp{width:96px}
table.polozky tbody{break-inside:auto}
table.polozky tr.sekcia th,table.polozky tr.sekcia td{font-family:Sora,Inter,sans-serif;font-size:10.5pt;font-weight:700;text-align:left;padding:14px 0 5px;border-bottom:2px solid #12141C}
table.polozky tr.sekcia td{text-align:right}
table.polozky tr.sekcia{break-after:avoid;break-inside:avoid}
table.polozky tr.r{break-inside:avoid}
table.polozky tr.r.delitelny{break-inside:auto}
table.polozky tr.r td{padding:5px 0 5px 10px;border-bottom:1px solid #E1E4EE;vertical-align:top;text-align:right}
table.polozky tr.r td.c{padding-left:0;text-align:left;color:#5E657B;font-size:8.5pt;padding-top:6px}
table.polozky tr.r td.p{padding-left:0;text-align:left;white-space:normal}
table.polozky tr.r td.q{color:#474D63}
table.polozky tr.r td.sp{font-weight:500}
.pozn{display:block;margin-top:1px;font-size:8pt;color:#474D63}
.udaj{display:block;margin-top:1px;font-size:8pt;color:#474D63;overflow-wrap:anywhere}
.udaj.popis{white-space:pre-line;orphans:3;widows:3}
.zaver{break-inside:avoid}
.text-ponuky{margin-top:14px;white-space:pre-line;color:#12141C;orphans:3;widows:3}
.text-ponuky.zaverecny{margin-top:18px}
.tri{display:grid;grid-template-columns:repeat(3,1fr);gap:20px;margin-top:20px}
.tri h3{font-size:9pt;font-weight:600}
.tri ul{margin-top:5px;padding-left:14px;color:#474D63}
.tri ul.bez{list-style:none;padding-left:0}
.tri li{margin-top:2px}
.tri p{margin-top:5px;color:#474D63}
.tri b{font-weight:600;color:#12141C}
`

function logo(h: HlavickaPonuky): string {
  const l = h.firma.logo
  if (l && POVOLENE_LOGO.test(l.typ) && /^[A-Za-z0-9+/=]+$/.test(l.base64)) {
    return `<img class="logo-obr" src="data:${l.typ};base64,${l.base64}" alt="${esc(h.firma.nazov)}">`
  }
  return `<span class="logo">${esc(ZASTUPNE.logo)}</span>`
}

/**
 * Titulná hlavička: logo a číslo ponuky, bloky Dodávateľ, Odberateľ a Ponuka, názov zákazky. Adresa firmy je
 * viacriadkové pole („Použiť názov a adresu“ z VIES do nej vloží riadky) – riadky adresy ostávajú (`p.adresa`,
 * `white-space: pre-line`), ako v náhľade pre klienta.
 */
function hlavickaDokladu(h: HlavickaPonuky): string {
  return `
<header class="hlavicka">
  ${logo(h)}
  <div class="doklad"><p class="maly">Cenová ponuka</p><p class="cislo">${esc(h.cisloPonuky)}</p></div>
</header>
<div class="strany">
  <section><h2>Dodávateľ</h2><p class="meno">${esc(h.firma.nazov)}</p><p class="adresa">${esc(h.firma.adresa)}</p>
    <p>IČO ${esc(h.firma.ico)} · DIČ ${esc(h.firma.dic)}</p>${h.firma.icDph ? `<p>IČ DPH ${esc(h.firma.icDph)}</p>` : ''}</section>
  <section><h2>Odberateľ</h2><p class="meno">${esc(h.klient)}</p><p class="adresa">${esc(h.adresa)}</p>${riadkyOdberatela(h.odberatel)
    .map((r) => `<p>${esc(r)}</p>`)
    .join('')}</section>
  <section><h2>Ponuka</h2>
    <dl class="meta">
      <dt>Dátum vystavenia</dt><dd class="num">${esc(textDatumu(h.datum))}</dd>
      <dt>Platnosť do</dt><dd class="num">${esc(textDatumu(h.platnostDo))}</dd>
      <dt>Verzia</dt><dd class="num">${h.verzia}</dd>
    </dl>
  </section>
</div>
<section class="titul">
  <h1>${esc(h.zakazka)}</h1>
  <p class="pod">Cenová ponuka ${esc(h.cisloPonuky)} · verzia ${h.verzia}</p>
</section>`
}

/**
 * Text ponuky z Nastavení (úvod pred položkami, záver za súčtami) – prázdny text = nič (rozloženie strán ostáva).
 * Riadky textu ostávajú (`white-space: pre-line`).
 */
function textPonuky(text: string, trieda: 'uvodny' | 'zaverecny'): string {
  return text.trim() === '' ? '' : `\n<section class="text-ponuky ${trieda}" data-text="${trieda}"><p>${esc(text.trim())}</p></section>`
}

/**
 * Súčty pod zhrnutím a pod modulom: Spolu bez DPH, DPH, Spolu s DPH (pri prenesení doložka); firma, ktorá nie je
 * platiteľ DPH (kolo k10), jedna suma „Spolu“ a veta „Dodávateľ nie je platiteľ DPH.“
 */
function sucty(s: SumyPreKlienta, p: Pick<PonukaPreKlienta, 'platitelDph' | 'prenesenieDanovejPovinnosti'>): string {
  if (!p.platitelDph) {
    return `
<dl class="sucty">
  <dt class="velke">Spolu</dt><dd class="velke num">${textSumy(s.zaklad)}</dd>
</dl>
<p class="dolozka" data-neplatitel>${esc(VETA_NEPLATITELA)}</p>`
  }
  const prenesenie = p.prenesenieDanovejPovinnosti
  return `
<dl class="sucty">
  <dt>Spolu bez DPH</dt><dd class="num">${textSumy(s.zaklad)}</dd>
  <dt>${esc(textDph(s.sadzbaDph))}</dt><dd class="num">${textSumy(s.dph)}</dd>
  <dt class="velke">Spolu s DPH</dt><dd class="velke num">${textSumy(s.sDph)}</dd>
</dl>${prenesenie ? `\n<p class="dolozka">${esc(DOLOZKA_PRENESENIA)}</p>` : ''}`
}

function riadokZhrnutia(r: RiadokZhrnutia): string {
  const f = FARBY_SKUPIN[r.skupina]
  return `<tr><td class="c num">${cisloNaDveMiesta(r.cislo)}</td><td><span class="bodka" style="background:${f.g}"></span>${esc(r.nazov)}</td><td class="s num">${textSumy(r.suma)}</td></tr>`
}

/** „Moduly 1 – 17 spolu bez DPH“; neplatiteľ DPH (kolo k10) bez „bez DPH“. */
function popisModulov(moduly: RiadokZhrnutia[], platitelDph: boolean): string {
  const cisla = moduly.map((m) => m.cislo)
  const dph = platitelDph ? ' bez DPH' : ''
  if (cisla.length === 1) return `Modul ${cisla[0]} spolu${dph}`
  return `Moduly ${Math.min(...cisla)}${NB}–${NB}${Math.max(...cisla)} spolu${dph}`
}

function zhrnutie(p: PonukaPreKlienta): string {
  const z = p.zhrnutie
  if (!z) return ''
  const zaokr = (suma: string | null) =>
    suma === null ? '' : `<tr class="zaokr"><td></td><td>Zaokrúhlenie</td><td class="s num">${textSumy(suma)}</td></tr>`
  const moduly =
    z.moduly.length === 0
      ? ''
      : `${z.moduly.map(riadokZhrnutia).join('\n')}
${zaokr(z.zaokruhlenieModulov)}
<tr class="medzi"><td colspan="2">${esc(popisModulov(z.moduly, p.platitelDph))}</td><td class="s num">${textSumy(z.spoluBezRezie)}</td></tr>`
  const rezia =
    z.rezia.length === 0
      ? ''
      : `<h3 class="podnadpis">Režijné náklady</h3>
<table><tbody>${z.rezia.map(riadokZhrnutia).join('\n')}${zaokr(z.zaokruhlenieCelku)}</tbody></table>`
  return `
<section class="zhrnutie" aria-labelledby="zhrnutie">
  <h2 class="nadpis" id="zhrnutie">Zhrnutie</h2>
  <table>
    <thead><tr><th>#</th><th>Časť</th><th class="s">${p.platitelDph ? 'Suma bez DPH' : 'Suma'}</th></tr></thead>
    <tbody>${moduly}</tbody>
  </table>
  ${rezia}
  <div class="zaver">${sucty(z.sumy, p)}</div>${textPonuky(p.texty.zaver, 'zaverecny')}
</section>`
}

/**
 * Ďalšie údaje položky pod názvom (R54) – tvar a poradie ako v náhľade pre klienta (`rozdelUdaje`): riadok krátkych
 * údajov „popis hodnota“ oddelených „ · “, potom materiál / popis celý so zachovanými riadkami; výkres a poznámka
 * pre klienta až za nimi. Popis poľa je tichší než hodnota.
 */
function udajePolozky(r: PolozkaPreKlienta): string {
  const { kratke, popis } = rozdelUdaje(r.udaje)
  const udaj = (u: { popis: string; hodnota: string }) => `<span class="ink3">${esc(popisUdaja(u))}</span>${esc(u.hodnota)}`
  return (
    (kratke.length > 0 ? `<span class="udaj">${kratke.map(udaj).join(ODDELOVAC_UDAJOV)}</span>` : '') +
    (popis ? `<span class="udaj popis">${udaj(popis)}</span>` : '')
  )
}

/** Približne znakov na riadok v stĺpci Položka (≈ 99 mm): názov 9,5 pt, údaje 8 pt. */
const ZNAKOV_NAZVU = 55
const ZNAKOV_UDAJA = 70
/**
 * Od koľkých riadkov údajov (8 pt, ≈ 11,6 pt na riadok; strana má ≈ 740 pt) sa riadok položky smie rozdeliť medzi
 * strany. Kratší riadok sa nedelí (`break-inside: avoid`) – radšej odskočí celý. Dlhší (≈ pol strany a viac, napr.
 * popis okna s desiatkami riadkov) by odskočil a nechal prázdnu stranu a vyšší než strana by sa rozdelil aj tak.
 */
const DELITELNY_OD_RIADKOV = 30

/** Odhad výšky bunky Položka v riadkoch písma údajov (názov počíta 1,2 ×). */
export function odhadRiadkovPolozky(r: PolozkaPreKlienta): number {
  const riadky = (text: string, znakov: number) => text.split('\n').reduce((s, x) => s + Math.max(1, Math.ceil(x.length / znakov)), 0)
  const { kratke, popis } = rozdelUdaje(r.udaje)
  const pozn = [r.vykres, r.poznamka].filter((x) => x.trim() !== '').join(' · ')
  return (
    1.2 * riadky(r.predmet, ZNAKOV_NAZVU) +
    (kratke.length > 0 ? riadky(kratke.map((u) => `${u.popis} ${u.hodnota}`).join(ODDELOVAC_UDAJOV), ZNAKOV_UDAJA) : 0) +
    (popis ? riadky(`${popis.popis} ${popis.hodnota}`, ZNAKOV_UDAJA) : 0) +
    (pozn ? riadky(pozn, ZNAKOV_UDAJA) : 0)
  )
}

function modul(m: ObsahModulu, h: HlavickaPonuky, dph: Pick<PonukaPreKlienta, 'platitelDph' | 'prenesenieDanovejPovinnosti'>, prvy: boolean, zaver = ''): string {
  const f = FARBY_SKUPIN[m.skupina]
  const sekcie = m.sekcie
    .map(
      (s) => `
<tbody>
  <tr class="sekcia"><th colspan="4" scope="rowgroup">${esc(s.nazov)}</th><td class="num">${textSumy(s.spolu)}</td></tr>
  ${s.polozky
    .map((r) => {
      const doplnky = [r.vykres ? `Výkres ${r.vykres}` : '', r.poznamka].filter((x) => x.trim() !== '')
      const pozn = doplnky.length > 0 ? `<span class="pozn">${esc(doplnky.join(' · '))}</span>` : ''
      const trieda = odhadRiadkovPolozky(r) >= DELITELNY_OD_RIADKOV ? 'r delitelny' : 'r'
      return `<tr class="${trieda}"><td class="c num">${r.cislo}</td><td class="p">${esc(r.predmet)}${udajePolozky(r)}${pozn}</td><td class="q num">${esc(textMnozstva(r))}</td><td class="cm num">${esc(textCenyMj(r.cenaMj))}</td><td class="sp num">${textSumy(r.spolu)}</td></tr>`
    })
    .join('\n  ')}
</tbody>`,
    )
    .join('')
  const poznamky =
    m.poznamky.length > 0 ? `<section><h3>Poznámky</h3><ul>${m.poznamky.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></section>` : ''
  const platby =
    m.splatky.length > 0
      ? `<ul class="bez">${m.splatky
          .map((s) => `<li><b class="num">${textPercent(s.podiel)}</b> ${esc(s.udalost)} – <span class="num">${textSumy(s.suma)}</span></li>`)
          .join('')}</ul>`
      : '<p>—</p>'
  return `
<section class="modul${prvy ? ' prvy-modul' : ''}" aria-labelledby="m-${esc(m.kod)}">
  <header>
    <p class="nad" style="color:${f.ink}"><span class="bodka" style="background:${f.g}"></span>Modul ${cisloNaDveMiesta(m.cislo)} · ${esc(skupina(m.skupina).nazov)}</p>
    <h2 id="m-${esc(m.kod)}">${esc(m.nazov)}</h2>
    <p>${esc(h.zakazka)} · verzia ${h.verzia}</p>
  </header>
  <table class="polozky">
    <colgroup><col class="c"><col class="p"><col class="q"><col class="cm"><col class="sp"></colgroup>
    <thead><tr><th class="c">#</th><th class="p">Položka</th><th>Množstvo</th><th>Cena / MJ</th><th>Spolu</th></tr></thead>
    ${sekcie}
  </table>
  <div class="zaver">
  ${sucty(m.sumy, dph)}
  <div class="tri">
    ${poznamky}
    <section><h3>Termín</h3><p>${esc(m.termin)}</p></section>
    <section><h3>Platobné podmienky</h3>${platby}</section>
  </div>
  </div>${textPonuky(zaver, 'zaverecny')}
</section>`
}

/** Celé HTML ponuky pre Chromium. */
export function htmlPonuky(p: PonukaPreKlienta, pisma: PismaPdf | null): string {
  const h = p.hlavicka
  const titul =
    p.zhrnutie === null && p.moduly.length === 1
      ? `Cenová ponuka ${h.cisloPonuky} – ${p.moduly[0]?.nazov} – ${h.zakazka}`
      : `Cenová ponuka ${h.cisloPonuky} – ${h.zakazka}`
  return `<!doctype html>
<html lang="sk">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; font-src data:; style-src 'unsafe-inline'">
<title>${esc(titul)}</title>
<style>
${stylPisiem(pisma)}
${stylStrany(h)}
${STYL}
</style>
</head>
<body>
${hlavickaDokladu(h)}${textPonuky(p.texty.uvod, 'uvodny')}
${zhrnutie(p)}
${p.moduly
  .map((m, i) =>
    // záver za súčtami: pri celej ponuke za súčtami Zhrnutia, pri ponuke jedného modulu za modulom
    modul(m, h, p, i === 0 && p.zhrnutie === null, p.zhrnutie === null && i === p.moduly.length - 1 ? p.texty.zaver : ''),
  )
  .join('\n')}
</body>
</html>
`
}
