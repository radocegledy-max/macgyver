// Malý statický server pre artboardy z dizajnového nástroja (bez závislostí).
//
//   node server.mjs            → http://127.0.0.1:3329/
//
// Podáva docs/dizajn/artboardy/ (pôvodné súbory sa nemenia), namiesto chýbajúceho
// ./support.js podá runtime formátu .dc.html a /_blob/<id> podľa docs/dizajn/blob-mapa.json.
// Počúva iba na 127.0.0.1. Port sa dá zmeniť premennou DC_PORT (vývoj smie len 3320–3329).

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TU = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(TU, '..', '..');
const ARTBOARDY = path.join(REPO, 'docs', 'dizajn', 'artboardy');
const BLOB_MAPA = path.join(REPO, 'docs', 'dizajn', 'blob-mapa.json');
// Pôvodný runtime a 3D asset z artefaktu zadávateľa (mimo gitu). Iný priečinok, napr. pri
// práci vo worktree: DC_RUNTIME_DIR=/home/obrazkovo/MacGuyver/tools/dc-render/.runtime
const RUNTIME_DIR = path.resolve(process.env.DC_RUNTIME_DIR || path.join(TU, '.runtime'));
const POVODNY_RUNTIME = path.join(RUNTIME_DIR, 'dc-runtime.js');
const ZAVADZAC = path.join(TU, 'zavadzac.js');

export const HOST = '127.0.0.1';
export const PORT = Number(process.env.DC_PORT || 3329);

const TYPY = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.glb': 'model/gltf-binary',
};

/** Runtime podávaný ako ./support.js: pôvodný dc-runtime.js z artefaktu. Záložný runtime nie je
 *  (pôvodný funguje mimo editora bez úprav); bez neho server na ./support.js vráti 503. */
export function ktoryRuntime() {
  if (fs.existsSync(POVODNY_RUNTIME)) return { druh: 'povodny', subor: POVODNY_RUNTIME };
  return { druh: 'ziadny', subor: null };
}

/**
 * blob-mapa.json má hodnoty v tvare „cesta/k/súboru.ext (poznámka)“.
 * Vráti { id → { subor, poznamka } } s absolútnou cestou.
 */
function nacitajBloby() {
  const mapa = JSON.parse(fs.readFileSync(BLOB_MAPA, 'utf8'));
  const out = {};
  for (const [kluc, hodnota] of Object.entries(mapa)) {
    const id = kluc.replace(/^\/_blob\//, '');
    const m = /^(\S+)(?:\s+\((.*)\))?\s*$/.exec(String(hodnota).trim());
    if (!m) continue;
    out[id] = { subor: path.join(REPO, m[1]), poznamka: m[2] || '' };
  }
  return out;
}

/**
 * 3D model: prototyp ho načítava ako JSON { glb: "<base64>" } (Main.dc.html:1356–1357,
 * fetch(MESH_URL).then(r => r.json()) → atob(j.glb)). Prednostne sa podá pôvodný asset
 * z .runtime/<id>.json; ak chýba, server dekódované GLB z repozitára zabalí späť do
 * rovnakého tvaru, aký mal pôvodný asset.
 */
function telBlobu(id, blob) {
  const povodny = path.join(RUNTIME_DIR, id + '.json');
  if (blob.subor.endsWith('.glb') && /base64 JSON/i.test(blob.poznamka)) {
    if (fs.existsSync(povodny)) return { typ: TYPY['.json'], telo: fs.readFileSync(povodny), zdroj: 'povodny-json' };
    const glb = fs.readFileSync(blob.subor);
    const json = JSON.stringify({ format: 'glb-base64', source: path.basename(blob.subor), glb: glb.toString('base64') });
    return { typ: TYPY['.json'], telo: Buffer.from(json), zdroj: 'zabalene-glb' };
  }
  const ext = path.extname(blob.subor).toLowerCase();
  return { typ: TYPY[ext] || 'application/octet-stream', telo: fs.readFileSync(blob.subor), zdroj: 'subor' };
}

function telRuntime() {
  const rt = ktoryRuntime();
  if (!rt.subor) return null;
  // Runtime sa podáva bajt po bajte; zavádzač je samostatný blok pripojený za ním
  // (iba prepisuje props koreňového artboardu z URL parametrov, inak nerobí nič).
  const casti = [fs.readFileSync(rt.subor)];
  if (fs.existsSync(ZAVADZAC)) casti.push(Buffer.from('\n;\n'), fs.readFileSync(ZAVADZAC));
  return Buffer.concat(casti);
}

function indexStranka() {
  const canvas = JSON.parse(fs.readFileSync(path.join(ARTBOARDY, 'canvas.json'), 'utf8'));
  const rt = ktoryRuntime();
  const riadky = canvas.order.map((f) => {
    const b = canvas.boards[f];
    return `<li><a href="/${encodeURI(f)}">${f}</a> – ${b.title} (${b.w} × ${b.h})</li>`;
  }).join('\n');
  return `<!doctype html><html lang="sk"><meta charset="utf-8"><title>Artboardy</title>
<body style="font:15px/1.5 system-ui,sans-serif;margin:24px">
<h1 style="font-size:20px">Artboardy – ${canvas.title}</h1>
<p>Runtime ./support.js: <b>${rt.druh === 'povodny' ? 'pôvodný (dc-runtime.js z artefaktu)' : 'chýba – pozri tools/dc-render/README.md'}</b></p>
<ul>${riadky}</ul></body></html>`;
}

export function vytvorServer({ log = false, priSablone } = {}) {
  const bloby = nacitajBloby();
  const zapis = (...a) => { if (log) console.log(...a); };
  return http.createServer((req, res) => {
    const hlavicky = { 'Cache-Control': 'no-store' };
    const posli = (kod, typ, telo) => {
      res.writeHead(kod, Object.assign({}, hlavicky, typ ? { 'Content-Type': typ } : {}));
      res.end(req.method === 'HEAD' ? undefined : telo);
      zapis(kod, req.method, req.url);
    };
    if (req.method !== 'GET' && req.method !== 'HEAD') return posli(405, 'text/plain; charset=utf-8', 'Iba GET.');
    let cesta;
    try { cesta = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { return posli(400, 'text/plain; charset=utf-8', 'Zlá cesta.'); }

    // Prehliadač (preload scanner a parser) stiahne <img src="{{ … }}"> zo statického HTML
    // skôr, než runtime šablónu prevezme. Nie je to chyba vykreslenia → 204 bez obsahu.
    if (cesta.includes('{{')) { if (priSablone) priSablone(cesta); return posli(204, null, ''); }
    if (cesta === '/favicon.ico') return posli(204, null, '');
    if (cesta === '/' || cesta === '/index.html') return posli(200, TYPY['.html'], indexStranka());

    if (cesta === '/support.js') {
      const telo = telRuntime();
      if (!telo) return posli(503, 'text/plain; charset=utf-8', 'Chýba runtime ' + POVODNY_RUNTIME + ' (artifact-type/dc-runtime.js z dizajnového artefaktu, pozri README).');
      return posli(200, TYPY['.js'], telo);
    }

    const mb = /^\/_blob\/([0-9a-f]{32})$/.exec(cesta);
    if (mb) {
      const blob = bloby[mb[1]];
      if (!blob || !fs.existsSync(blob.subor)) return posli(404, 'text/plain; charset=utf-8', 'Neznámy blob.');
      const b = telBlobu(mb[1], blob);
      return posli(200, b.typ, b.telo);
    }

    const subor = path.normalize(path.join(ARTBOARDY, cesta));
    if (!subor.startsWith(ARTBOARDY + path.sep)) return posli(403, 'text/plain; charset=utf-8', 'Mimo artboardov.');
    let st;
    try { st = fs.statSync(subor); } catch { return posli(404, 'text/plain; charset=utf-8', 'Nenájdené.'); }
    if (!st.isFile()) return posli(404, 'text/plain; charset=utf-8', 'Nenájdené.');
    const typ = TYPY[path.extname(subor).toLowerCase()] || 'application/octet-stream';
    return posli(200, typ, fs.readFileSync(subor));
  });
}

export function spustiServer(moznosti = {}) {
  return new Promise((resolve, reject) => {
    const srv = vytvorServer(moznosti);
    srv.once('error', reject);
    srv.listen(PORT, HOST, () => resolve(srv));
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const srv = await spustiServer({ log: process.env.DC_LOG === '1', priSablone: (c) => console.log('šablóna pred spustením runtime:', c) });
  const rt = ktoryRuntime();
  console.log(`dc-render: http://${HOST}:${PORT}/  (runtime: ${rt.druh}${rt.subor ? ' – ' + path.relative(REPO, rt.subor) : ''})`);
  const koniec = () => srv.close(() => process.exit(0));
  process.on('SIGINT', koniec);
  process.on('SIGTERM', koniec);
}
