// Referenčné snímky artboardov z dizajnového nástroja (Playwright, Chromium).
//
//   PLAYWRIGHT_BROWSERS_PATH=/srv/macguyver/browsers nice -n 15 node snimky.mjs [--sada=pokoj|pohyb] [--len=Stavba,Main] [--bez-stavov] [--stav=Stavba--asistent,…]
//
// Pre každý artboard z canvas.json otvorí stránku v okne so šírkou artboardu, zmeria prirodzenú
// výšku obsahu, okno natiahne na túto výšku a uloží PNG do docs/dizajn/screens-referencia/:
//   pokoj/  prefers-reduced-motion: reduce – statický stav bez animácií a bez 3D (hlavná sada)
//   pohyb/  po dobehnutí úvodných animácií a načítaní 3D (ikony sa vznášajú, model sa otáča → nie je deterministická)
//   */stavy/  stavy, ktoré artboard v základnom stave neukazuje (1440 px, svetlý režim)
//   prehlad.json  rozmery, výšky oproti canvas.json, kontroly a hlásenia konzoly
// Server (server.mjs) si spustí sám na 127.0.0.1:3329 a na konci ho aj prehliadač ukončí.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { spustiServer, ktoryRuntime, HOST, PORT } from './server.mjs';

const TU = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(TU, '..', '..');
const ARTBOARDY = path.join(REPO, 'docs', 'dizajn', 'artboardy');
const VYSTUP = path.join(REPO, 'docs', 'dizajn', 'screens-referencia');
const URL0 = `http://${HOST}:${PORT}/`;

const arg = (k) => { const a = process.argv.find((x) => x.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : null; };
const SADY = arg('sada') ? [arg('sada')] : ['pokoj', 'pohyb'];
const LEN = arg('len') ? arg('len').split(',') : null;
const BEZ_STAVOV = process.argv.includes('--bez-stavov');
const LEN_STAVY = arg('stav') ? arg('stav').split(',') : null; // iba vybrané stavy, bez artboardov

/* SwiftShader v procese prehliadača: na tomto serveri GPU proces WebGL nevytvorí (bez týchto
   prepínačov THREE.WebGLRenderer zlyhá a prototyp ostane pri obrázku). */
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--in-process-gpu'];
const VYSKA_MERANIA = 200; // nízke okno, aby min-h-screen nezakrylo skutočnú výšku obsahu

const canvas = JSON.parse(fs.readFileSync(path.join(ARTBOARDY, 'canvas.json'), 'utf8'));
const runtime = ktoryRuntime();
const runtimeInfo = runtime.subor ? { druh: runtime.druh, subor: path.relative(REPO, runtime.subor), sha256: crypto.createHash('sha256').update(fs.readFileSync(runtime.subor)).digest('hex') } : { druh: 'ziadny' };

const cakaj = (ms) => new Promise((r) => setTimeout(r, ms));
const pngRozmer = (buf) => ({ w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) });

/* ---------- v prehliadači ---------- */

/** Prirodzená výška: pri otvorenom konfigurátore (fixné prekrytie s vlastným posunom) je to
 *  jeho horný okraj + výška obsahu, inak výška dokumentu. */
function zmerajVysku() {
  const sc = document.querySelector('[data-rz="ovl-scroll"]');
  const ovl = document.querySelector('[data-rz="ovl"]');
  if (sc && ovl) return Math.ceil(ovl.getBoundingClientRect().top + sc.scrollHeight);
  return Math.ceil(document.documentElement.scrollHeight);
}

function kontroly() {
  const root = document.getElementById('dc-root');
  const out = {};
  if (!root) return { chyba: 'chýba #dc-root – runtime sa nezaviedol' };
  let zatvorky = 0;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) if (w.currentNode.nodeValue.includes('{{')) zatvorky++;
  root.querySelectorAll('*').forEach((el) => { for (const a of el.attributes) if (a.value.includes('{{')) zatvorky++; });
  out.nevyhodnotene = zatvorky;
  out.chybyRuntime = root.querySelectorAll('.sc-logic-error, .sc-has-error, .sc-placeholder-error').length;
  const rz = root.querySelector('[data-rz-root]');
  out.tema = rz ? rz.getAttribute('data-theme') : (root.querySelector('[data-theme]') || {}).getAttribute?.('data-theme') || null;
  out.font = [document.fonts.check('800 40px Sora'), document.fonts.check('400 15px Inter')].every(Boolean);
  const txt = (s) => { const e = root.querySelector(s); return e ? e.textContent.trim() : null; };
  const ovl = root.querySelector('[data-rz="ovl"]');
  if (!ovl && root.querySelector('[data-rz="hub"]:not(.hidden)')) {
    out.suma = txt('[data-rz="hero-sum"]');
    const tiles = [...root.querySelectorAll('[data-group="stavba"] [data-tile]')];
    if (tiles.length) { const t0 = Math.round(tiles[0].getBoundingClientRect().top); out.stlpceDlazdic = tiles.filter((t) => Math.round(t.getBoundingClientRect().top) === t0).length; }
    out.dlazdice = root.querySelectorAll('[data-tile]').length;
  }
  if (ovl) {
    out.predaj = txt('[data-roll="mp"]');
    out.naklad = txt('[data-roll="mn"]');
    const hg = ovl.querySelector('[data-secbody] > div[aria-hidden="true"]');
    if (hg) { const cs = getComputedStyle(hg); out.stlpceMriezky = cs.display === 'none' ? 'karty (hlavička skrytá)' : cs.gridTemplateColumns.split(' ').length; }
    out.otvoreneSekcie = ovl.querySelectorAll('[data-secbody]').length;
  }
  return out;
}

async function pripravene(page, { pohyb }) {
  await page.waitForFunction(() => !!document.querySelector('#dc-root [data-sc-name]'), null, { timeout: 15000 });
  await page.waitForLoadState('networkidle');
  await page.waitForFunction(() => document.fonts.status === 'loaded' && [...document.images].every((i) => i.complete), null, { timeout: 15000 });
  await cakaj(400); // druhé vykreslenie koreňa s pôvodným textom šablóny (runtime si ho stiahne znova)
  if (pohyb) {
    // 3D: plátno sa ukáže až po načítaní modelu a textúry (alebo zmizne, ak 3D zlyhá)
    await page.waitForFunction(() => { const c = document.querySelector('[data-rz="three"]'); return !c || getComputedStyle(c).opacity === '1'; }, null, { timeout: 30000 }).catch(() => {});
    await cakaj(3000); // nábeh sumy, skupiny, dopad ikon, graf v Zhrnutí
  }
}

/* ---------- záznam konzoly ---------- */

function sledujKonzolu(page) {
  const z = { chyby: [], varovania: [], sablona: [], http: [] };
  const zaradi = (typ, text) => {
    if (/\{\{.*\}\}/.test(text)) { z.sablona.push(text); return; } // statické HTML pred prevzatím runtime
    (typ === 'error' ? z.chyby : z.varovania).push(text);
  };
  page.on('console', (m) => { const t = m.type(); if (t === 'error' || t === 'warning') zaradi(t === 'warning' ? 'warning' : 'error', m.text().slice(0, 400)); });
  page.on('pageerror', (e) => z.chyby.push('pageerror: ' + e.message.slice(0, 400)));
  page.on('requestfailed', (r) => z.chyby.push('requestfailed: ' + r.url() + ' ' + (r.failure()?.errorText || '')));
  page.on('response', (r) => {
    const u = decodeURIComponent(r.url());
    if (u.includes('{{')) z.sablona.push('požiadavka ' + r.status() + ' ' + u.replace(URL0, '/'));
    else if (r.status() >= 400) z.http.push(r.status() + ' ' + u);
  });
  return z;
}

/* ---------- jedna snímka ---------- */

async function snimka(browser, { subor, w, sada, nazov, vystup, stav, okno }) {
  const pohyb = sada === 'pohyb';
  const ctx = await browser.newContext({
    viewport: { width: w, height: okno || VYSKA_MERANIA }, deviceScaleFactor: 1,
    reducedMotion: pohyb ? 'no-preference' : 'reduce', colorScheme: 'light', locale: 'sk-SK', timezoneId: 'Europe/Bratislava',
  });
  const page = await ctx.newPage();
  const konzola = sledujKonzolu(page);
  try {
    // v pohybe sa stránka otvára rovno vo vysokom okne, aby sa skupiny vysunuli naraz
    if (pohyb && !okno) await page.setViewportSize({ width: w, height: nazov.vyskaPokoj || 1200 });
    await page.goto(URL0 + subor, { waitUntil: 'load' });
    await pripravene(page, { pohyb });
    if (stav) { await stav(page); await cakaj(pohyb ? 1200 : 300); }
    let vyska = await page.evaluate(zmerajVysku);
    if (!okno) {
      // okno = prirodzená výška → fixné prekrytie aj min-h-screen zodpovedajú celej stránke
      await page.setViewportSize({ width: w, height: vyska });
      await cakaj(pohyb ? 600 : 250);
      const v2 = await page.evaluate(zmerajVysku);
      if (v2 !== vyska) { vyska = v2; await page.setViewportSize({ width: w, height: vyska }); await cakaj(250); }
    }
    const k = await page.evaluate(kontroly);
    fs.mkdirSync(path.dirname(vystup), { recursive: true });
    const buf = await page.screenshot({ path: vystup, fullPage: false, animations: pohyb ? 'allow' : 'disabled' });
    return { vyska, png: pngRozmer(buf), kontroly: k, konzola };
  } finally {
    await ctx.close();
  }
}

/* ---------- stavy, ktoré artboardy v základnom stave neukazujú ---------- */

const klik = (sel) => async (page) => { await page.click(sel); };
const STAVY = [
  { meno: 'Stavba--detail-nakup-prirazka', subor: 'Stavba.dc.html', popis: 'detail riadku „Stierkovanie stien“ – režim Nákup + prirážka, naviazané množstvo', akcia: klik('button[aria-label="Detail položky Stierkovanie stien - sadrová omietka"]') },
  { meno: 'Stavba--detail-pevna-cena', subor: 'Stavba.dc.html', popis: 'detail riadku „Doprava odvoz odpadu“ – režim Pevná predajná', akcia: klik('button[aria-label="Detail položky Doprava odvoz odpadu"]') },
  { meno: 'Stavba--detail-cennik-rabat', subor: 'Stavba.dc.html', popis: 'detail riadku „Murovanie do hrúbky 100 mm“ prepnutý na Cenník − rabat (zmení dáta)', akcia: async (p) => { await p.click('button[aria-label="Detail položky Murovanie do hrúbky 100 mm"]'); await p.click('[data-row="r19"] [role="group"][aria-label="Režim ceny"] button:has-text("Cenník − rabat")'); } },
  { meno: 'Stavba--asistent', subor: 'Stavba.dc.html', popis: 'otvorený panel Asistent a kontrola (celá výška artboardu)', akcia: klik('[data-rz="fab"]') },
  { meno: 'Stavba--asistent-okno-900', subor: 'Stavba.dc.html', okno: 900, popis: 'otvorený panel Asistent a kontrola v okne 1440 × 900', akcia: klik('[data-rz="fab"]') },
  { meno: 'Stavba--asistent-prikaz', subor: 'Stavba.dc.html', okno: 900, popis: 'panel asistenta po „Spustiť“ s predvoleným príkazom (návrh čaká na Prijať/Zamietnuť), okno 1440 × 900', akcia: async (p) => { await p.click('[data-rz="fab"]'); await p.click('[data-rz="asst"] button:has-text("Spustiť")'); } },
  { meno: 'Stavba--pre-klienta', subor: 'Stavba.dc.html', popis: 'zobrazenie „Pre klienta“ (náhľad ponuky)', akcia: klik('[role="group"][aria-label="Zobrazenie"] button:has-text("Pre klienta")') },
  { meno: 'Stavba--zbalena-sekcia', subor: 'Stavba.dc.html', popis: 'zbalená sekcia 02 Práce murárske (s upozornením „bez ceny“)', akcia: klik('[data-sec="1"] h3 button') },
  { meno: 'Stavba--vsetky-sekcie', subor: 'Stavba.dc.html', popis: 'všetky sekcie rozbalené (aj riadky s vlastnou prirážkou a pevnou cenou)', akcia: async (p) => { for (const i of [0, 3, 4, 5, 6, 7, 8]) await p.click(`[data-sec="${i}"] h3 button`); } },
  { meno: 'Rozcestnik--focus-dlazdice', subor: 'Main.dc.html', sady: ['pokoj', 'pohyb'], popis: 'focus klávesnicou (Tab) na dlaždici 13 Vstavaný nábytok', akcia: async (p) => {
    for (let i = 0; i < 80; i++) { await p.keyboard.press('Tab'); if (await p.evaluate(() => document.activeElement && document.activeElement.getAttribute('data-tile') === '13')) return; }
    throw new Error('Tab sa nedostal na dlaždicu 13');
  } },
  { meno: 'Rozcestnik--hover-dlazdice', subor: 'Main.dc.html', sady: ['pohyb'], popis: 'kurzor nad dlaždicou 7 Okná (naklopenie, ikona, štítok a natočenie 3D) – v pokoji hover nič nemení', akcia: async (p) => {
    // najprv nad hlavičku skupiny (mimo dlaždíc), potom zhora do dlaždice – kurzor neprejde cez iné dlaždice
    const b = await p.locator('[data-tile="7"]').boundingBox();
    await p.mouse.move(b.x + b.width * 0.7, b.y - 60);
    await p.mouse.move(b.x + b.width * 0.7, b.y + b.height * 0.3, { steps: 6 });
  } },
  { meno: 'Rozcestnik--paleta', subor: 'Main.dc.html', okno: 900, popis: 'otvorená paleta Ctrl K v okne 1440 × 900', akcia: async (p) => { await p.locator('[data-rz-root]').focus(); await p.keyboard.press('Control+k'); await p.waitForSelector('[data-rz="pal-in"]'); } },
  { meno: 'Rozcestnik--paleta-hladanie', subor: 'Main.dc.html', okno: 900, popis: 'paleta Ctrl K s dopytom „stierk“ (nájdené položky Stavby)', akcia: async (p) => { await p.locator('[data-rz-root]').focus(); await p.keyboard.press('Control+k'); await p.waitForSelector('[data-rz="pal-in"]'); await p.keyboard.type('stierk'); } },
];

/* ---------- beh ---------- */

const prehladCesta = path.join(VYSTUP, 'prehlad.json');
const prehlad = fs.existsSync(prehladCesta) ? JSON.parse(fs.readFileSync(prehladCesta, 'utf8')) : {};
prehlad.vytvorene = new Date().toISOString();
prehlad.runtime = runtimeInfo;
prehlad.prehliadac = null;
prehlad.artboardy = prehlad.artboardy || {};
prehlad.stavy = prehlad.stavy || {};

const sablonaPoziadavky = [];
const srv = await spustiServer({ priSablone: (c) => sablonaPoziadavky.push(c) });
const browser = await chromium.launch({ args: ARGS });
prehlad.prehliadac = 'Chromium ' + browser.version() + ' (headless shell, SwiftShader)';
const riadok = (s) => process.stdout.write(s + '\n');
riadok(`runtime: ${runtimeInfo.druh} (${runtimeInfo.subor || '—'}), ${prehlad.prehliadac}`);

const zhrnKonzolu = (k) => ({ chyby: k.chyby, varovania: k.varovania, http: k.http, sablona: k.sablona.length });
let problem = 0;

try {
  for (const subor of canvas.order) {
    const meno = subor.replace(/\.dc\.html$/, '');
    if ((LEN && !LEN.includes(meno)) || LEN_STAVY) continue;
    const b = canvas.boards[subor];
    const zaznam = prehlad.artboardy[meno] = Object.assign(prehlad.artboardy[meno] || {}, { subor, sirka: b.w, vyskaCanvas: b.h, titul: b.title });
    for (const sada of SADY) {
      const r = await snimka(browser, { subor, w: b.w, sada, nazov: { vyskaPokoj: zaznam.pokoj?.vyska }, vystup: path.join(VYSTUP, sada, meno + '.png') });
      const odch = r.vyska - b.h;
      zaznam[sada] = { png: `${sada}/${meno}.png`, rozmer: `${r.png.w}×${r.png.h}`, vyska: r.vyska, odchylka: odch, odchylkaPct: +((odch / b.h) * 100).toFixed(1), kontroly: r.kontroly, konzola: zhrnKonzolu(r.konzola) };
      const zle = r.konzola.chyby.length + r.konzola.http.length + (r.kontroly.nevyhodnotene || 0) + (r.kontroly.chybyRuntime || 0);
      problem += zle;
      riadok(`${sada.padEnd(5)} ${meno.padEnd(18)} ${String(r.png.w + '×' + r.png.h).padEnd(10)} canvas ${b.w}×${b.h}  odchýlka ${odch >= 0 ? '+' : ''}${odch} px  chyby ${r.konzola.chyby.length}, varovania ${r.konzola.varovania.length}, šablóna ${r.konzola.sablona.length}  ${JSON.stringify(r.kontroly)}`);
      for (const c of r.konzola.chyby.concat(r.konzola.http)) riadok('      ! ' + c);
      for (const c of r.konzola.varovania) riadok('      ~ ' + c);
    }
  }
  if (!BEZ_STAVOV) {
    for (const st of STAVY) {
      const meno = st.subor.replace(/\.dc\.html$/, '');
      if ((LEN && !LEN.includes(meno)) || (LEN_STAVY && !LEN_STAVY.includes(st.meno))) continue;
      const b = canvas.boards[st.subor];
      for (const sada of (st.sady || ['pokoj'])) {
        if (!SADY.includes(sada)) continue;
        const r = await snimka(browser, { subor: st.subor, w: b.w, sada, okno: st.okno, stav: st.akcia, nazov: { vyskaPokoj: prehlad.artboardy[meno]?.pokoj?.vyska }, vystup: path.join(VYSTUP, sada, 'stavy', st.meno + '.png') });
        prehlad.stavy[sada + '/' + st.meno] = { png: `${sada}/stavy/${st.meno}.png`, artboard: st.subor, popis: st.popis, rozmer: `${r.png.w}×${r.png.h}`, okno: st.okno ? `${b.w}×${st.okno}` : 'výška obsahu', kontroly: r.kontroly, konzola: zhrnKonzolu(r.konzola) };
        const zle = r.konzola.chyby.length + r.konzola.http.length + (r.kontroly.nevyhodnotene || 0) + (r.kontroly.chybyRuntime || 0);
        problem += zle;
        riadok(`${sada.padEnd(5)} stav ${st.meno.padEnd(30)} ${r.png.w}×${r.png.h}  chyby ${r.konzola.chyby.length}, varovania ${r.konzola.varovania.length}  ${JSON.stringify(r.kontroly)}`);
        for (const c of r.konzola.chyby.concat(r.konzola.http)) riadok('      ! ' + c);
        for (const c of r.konzola.varovania) riadok('      ~ ' + c);
      }
    }
  }
} finally {
  await browser.close();
  await new Promise((r) => srv.close(r));
}

const ciastocny = !!(LEN || LEN_STAVY || arg('sada') || BEZ_STAVOV);
prehlad.sablonaPredRuntime = [...new Set([...(ciastocny ? prehlad.sablonaPredRuntime || [] : []), ...sablonaPoziadavky])];
fs.mkdirSync(VYSTUP, { recursive: true });
fs.writeFileSync(prehladCesta, JSON.stringify(prehlad, null, 2) + '\n');
riadok(`hotovo → ${path.relative(REPO, VYSTUP)}  (problémov: ${problem}; požiadavky so šablónou pred runtime: ${prehlad.sablonaPredRuntime.join(', ') || 'žiadne'})`);
process.exitCode = problem ? 1 : 0;
