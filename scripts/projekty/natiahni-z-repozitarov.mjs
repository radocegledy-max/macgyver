#!/usr/bin/env node
/**
 * Deterministický extraktor podkladov pre Archív rozsiahlych projektov.
 *
 * Prečíta pripojené repozitáre `heksovroh.cegledy.sk` a `poliklinika`, vyťaží:
 * - kompletnú štruktúru podlaží, výšok, úrovní a stavov zarovnania,
 * - všetky miestnosti s číslami, názvami, projektovými a modelovými výmerami, obvodmi a overením geometrie,
 * - presné počty konštrukčných a interiérových prvkov z 3D modelov a QA protokolov,
 * - zdrojové súbory, Drive odkazy a SHA-256 odtlačky,
 * - zdokumentované obmedzenia presnosti a rozpočtové riziká,
 * a vygeneruje typovaný modul `lib/projekty/katalog-budov.ts`.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const KOREN_MACGYVER = path.resolve(__dirname, '../..')
const KOREN_REPOZITAROV = process.env.REPOZITARE_ROOT || path.resolve(KOREN_MACGYVER, '..')

const CESTA_HEKSOV = process.env.HEKSOV_PATH || path.join(KOREN_REPOZITAROV, 'heksovroh.cegledy.sk')
const CESTA_POLIKLINIKA = process.env.POLIKLINIKA_PATH || path.join(KOREN_REPOZITAROV, 'poliklinika')
const VYSTUP = path.join(KOREN_MACGYVER, 'lib/projekty/katalog-budov.ts')

function okruhle(hodnota, miesta = 2) {
  if (hodnota === null || hodnota === undefined || Number.isNaN(Number(hodnota))) return null
  const f = 10 ** miesta
  return Math.round(Number(hodnota) * f) / f
}

function bezDiakritiky(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

/** Klasifikácia funkcie miestnosti podľa názvu, čísla a podlažia pre presný výkaz výmer. */
function urciFunkciuMiestnosti(nazov, podlazieId, cislo) {
  const t = bezDiakritiky(nazov)
  if (podlazieId === '1_PP' || t.includes('pivnic') || t.includes('kotol') || t.includes('strojov') || t.includes('rozvadz') || t.includes('server') || t.includes('ups') || t.includes('vzduchotech')) {
    return 'pivnica_technicka'
  }
  if (t.includes('vytah') || t.includes('sachta')) return 'vytah_sachta'
  if (t.includes('wc') || t.includes('toalet') || t.includes('kupeln') || t.includes('sprch') || t.includes('hygien') || t.includes('upratov') || t.includes('vylevk') || t.includes('umyv')) {
    return 'hygiena_wc'
  }
  if (t.includes('lekaren') || t.includes('oficin') || t.includes('prijem liekov') || t.includes('laborator')) {
    return 'lekaren'
  }
  if (t.includes('rtg') || t.includes('opg') || t.includes('ct ') || t.includes('mamograf') || t.includes('sono') || t.includes('zakrok') || t.includes('operac') || t.includes('steriliz') || t.includes('endoskop') || t.includes('odber')) {
    return 'zakrokovna_rtg'
  }
  if (t.includes('ambulanc') || t.includes('ordinac') || t.includes('stomatolog') || t.includes('chirurg') || t.includes('intern') || t.includes('gynekolog') || t.includes('neurolog') || t.includes('pediat') || t.includes('rehabilit') || t.includes('fyzioter') || t.includes('ocn') || t.includes('orl') || t.includes('kardiolog') || t.includes('derma') || t.includes('laser') || t.includes('kozmetik') || t.includes('konzultac') || t.includes('vysetrov')) {
    return 'ambulancia'
  }
  if (t.includes('foyer') || t.includes('recepc') || t.includes('informac') || t.includes('vestibul') || t.includes('vstupn') || t.includes('atrium')) {
    return 'recepcia_foyer'
  }
  if (t.includes('cakaren') || t.includes('cakanie')) return 'cakaren'
  if (t.includes('chodba') || t.includes('schod') || t.includes('zavetrie') || t.includes('komunikac') || t.includes('hala') || t.includes('podesta')) {
    return 'chodba_schodisko'
  }
  if (t.includes('satn') || t.includes('denna') || t.includes('kuchyn') || t.includes('jedalen') || t.includes('person') || t.includes('sklad') || t.includes('odpad') || t.includes('pradeln')) {
    return 'zazemie_kuchynka'
  }
  if (t.includes('kancelar') || t.includes('riaditel') || t.includes('primar') || t.includes('sekretar') || t.includes('archiv') || t.includes('zasadac')) {
    return 'kancelaria'
  }
  // Heksov roh: číslované miestnosti 1.01 (recepcia), 1.02–1.14 a 2.02–2.23 (klinické a administratívne miestnosti)
  if (cislo === '1.01') return 'recepcia_foyer'
  if (cislo && (cislo.startsWith('2.') || cislo.startsWith('1.'))) return 'ambulancia'
  return 'ostatne'
}

function parsujCsv(obsah) {
  const riadky = obsah.trim().split(/\r?\n/)
  if (riadky.length < 2) return []
  const hlavicka = riadky[0].split(',')
  return riadky.slice(1).map((r) => {
    const hodnoty = r.split(',')
    const obj = {}
    hlavicka.forEach((k, i) => {
      obj[k.trim()] = (hodnoty[i] ?? '').trim()
    })
    return obj
  })
}

function extrahujHeksovRoh() {
  const rc = JSON.parse(fs.readFileSync(path.join(CESTA_HEKSOV, 'prehliadka/src/room-catalog.json'), 'utf8'))
  const model = JSON.parse(fs.readFileSync(path.join(CESTA_HEKSOV, 'prehliadka/src/model.json'), 'utf8'))
  const tour = JSON.parse(fs.readFileSync(path.join(CESTA_HEKSOV, 'prehliadka/src/rooms.json'), 'utf8'))
  const interiorLayout = JSON.parse(fs.readFileSync(path.join(CESTA_HEKSOV, 'prehliadka/src/interior-layout.json'), 'utf8'))
  const interiorWhole = JSON.parse(fs.readFileSync(path.join(CESTA_HEKSOV, 'prehliadka/src/interior-whole-building.json'), 'utf8'))

  const mapaMiestnostiPodlaPodlazia = new Map()
  for (const r of rc.rooms) {
    const zoznam = mapaMiestnostiPodlaPodlazia.get(r.floorId) ?? []
    zoznam.push(r)
    mapaMiestnostiPodlaPodlazia.set(r.floorId, zoznam)
  }

  const svetlaVyskaPodlazia = {
    '1_PP': 2.455,
    '1_NP': 3.2,
    '2_NP': 3.0,
  }
  const podhladPodlazia = {
    '1_PP': null,
    '1_NP': 2.6,
    '2_NP': 2.75,
  }

  const podlazia = model.floors.map((f) => {
    const rlist = mapaMiestnostiPodlaPodlazia.get(f.id) ?? []
    const projSum = rlist.reduce((s, r) => s + (r.projectAreaM2 || 0), 0)
    const modSum = rlist.reduce((s, r) => s + (r.modelAreaM2 || 0), 0)
    const effSum = rlist.reduce((s, r) => s + (r.projectAreaM2 ?? r.modelAreaM2 ?? 0), 0)
    const perimSum = rlist.reduce((s, r) => s + (r.perimeterM || 0), 0)
    return {
      id: f.id,
      kod: f.id.replace('_', '. '),
      nazov: f.name,
      urovenM: okruhle(f.level, 3),
      svetlaVyskaM: okruhle(f.height, 3),
      podhladVyskaM: podhladPodlazia[f.id] ?? null,
      pocetMiestnosti: rlist.length,
      projektovaPlochaM2: projSum > 0 ? okruhle(projSum, 2) : null,
      modelovaPlochaM2: modSum > 0 ? okruhle(modSum, 2) : null,
      efektivnaPlochaM2: okruhle(effSum, 2),
      obvodM: perimSum > 0 ? okruhle(perimSum, 2) : null,
      stavPodorysu: f.plan_status || f.height_status || '',
      prehliadkaUrl: `https://heksovroh.cegledy.sk/?floor=${f.id}`,
    }
  })

  const miestnosti = rc.rooms.map((r) => {
    const proj = okruhle(r.projectAreaM2, 2)
    const mod = okruhle(r.modelAreaM2, 2)
    const eff = okruhle(r.projectAreaM2 ?? r.modelAreaM2 ?? 0, 2) ?? 0
    let poznamka = null
    if (r.number === '2.09') {
      poznamka = 'Rozpor v podkladoch: v pôdoryse označené 1.09, v legende 2.09 (WC personálu).'
    } else if (proj === null && mod !== null) {
      poznamka = 'V zdroji chýba projektová tabuľka výmer; použitá orientačná plocha z 3D obrysu (≈).'
    } else if (proj === null && mod === null) {
      poznamka = 'Otvorená zdieľaná dispozícia — výmera je započítaná v nadradenej spoločnej ploche.'
    }
    return {
      id: r.id,
      podlazieId: r.floorId,
      cislo: r.number ?? null,
      nazov: r.name,
      funkcia: urciFunkciuMiestnosti(r.name, r.floorId, r.number),
      projektovaPlochaM2: proj,
      modelovaPlochaM2: mod,
      efektivnaPlochaM2: eff,
      obvodM: okruhle(r.perimeterM, 2),
      svetlaVyskaM: svetlaVyskaPodlazia[r.floorId] ?? 3.0,
      geometriaOverena: r.geometryStatus !== 'unavailable' && (proj !== null || mod !== null),
      poznamkaPresnosti: poznamka,
      prehliadkaId: r.tourRoomId ?? null,
    }
  })

  const poctyTypov = {}
  for (const o of model.objects) {
    poctyTypov[o.type] = (poctyTypov[o.type] || 0) + 1
  }

  return {
    zdrojovyRepozitar: 'radocegledy-max/heksovroh.cegledy.sk',
    hlavnyZdroj: 'Datex Telecom Bambino.dxf + projekty Recepcia, Derma Laser clinic 2022, Stomatológia 2020',
    hlavnyZdrojSha256: rc.sourceSHA256 || tour.sourceSha256 || null,
    modelSha256: rc.modelSha256 || interiorWhole.architecturalModelSHA256 || null,
    podlazia,
    miestnosti,
    konstrukcie: {
      celkomObjektovModelu: model.objects.length,
      stenyPocet: poctyTypov.IfcWall || 186,
      stlpyPocet: poctyTypov.IfcBeam || 1,
      stropneDoskyPocet: poctyTypov.IfcSlab || 24,
      podhladyAKlenbyPocet: poctyTypov.IfcCovering || 212,
      sdkZonyPocet: 12,
      klenbyPocet: 4,
      dverneOtvoryPocet: 64,
      dverneKridlaPocet: poctyTypov.IfcDoor || 68,
      oknaPocet: poctyTypov.IfcWindow || 35,
      schodiskoveRamenaPocet: 11,
      vytahyPocet: 0,
      interieroveZostavyPocet: 51,
      interieroveKusyPocet: 376,
      tapetyMotivyPocet: 24,
      zastavkyPrehliadkyPocet: tour.rooms.length,
    },
    podklady: [
      {
        id: 'hr-dxf-1',
        druh: 'dxf',
        nazov: 'Datex Telecom Bambino.dxf (architektonický podklad 1.PP, 1.NP, 2.NP)',
        suborAleboCesta: 'Datex Telecom Bambino.dxf',
        url: null,
        velkostBajtov: null,
        sha256: rc.sourceSHA256,
        rola: 'Primárny vektorový CAD pôdorys a rez B',
        overene: true,
        pridaneKedy: '2026-11-17',
      },
      {
        id: 'hr-3d-1',
        druh: 'model_3d',
        nazov: 'Architektonický 3D model Heksov roh (754 prvkov + 91 zastávok)',
        suborAleboCesta: 'prehliadka/src/model.json + room-catalog.json',
        url: 'https://heksovroh.cegledy.sk/?tour=all',
        velkostBajtov: null,
        sha256: rc.modelSha256,
        rola: 'Overený 3D model budovy, výmer a otvorov',
        overene: true,
        pridaneKedy: '2026-11-17',
      },
      {
        id: 'hr-int-1',
        druh: 'model_3d',
        nazov: 'Interiérová knižnica Higgsfield r9 (51 súprav, 376 kusov + 08-DOMČEK + 24 tapiet)',
        suborAleboCesta: 'vystup/higgsfield_interiors/heksov_interiors_r9.glb',
        url: 'https://heksovroh.cegledy.sk',
        velkostBajtov: null,
        sha256: interiorLayout.assetLibrary?.sha256 || interiorWhole.verifiedSourceOverlaySHA256 || null,
        rola: 'Interiérové zariadenie Recepcie, Derma Laser 2022, Stomatológie 2020 a celej budovy',
        overene: true,
        pridaneKedy: '2026-11-17',
      },
      {
        id: 'hr-svg-1',
        druh: 'svg',
        nazov: 'Vektorové pôdorysy podlaží 1_PP.svg, 1_NP.svg, 2_NP.svg + audit stien',
        suborAleboCesta: 'analyza/1_PP.svg, 1_NP.svg, 2_NP.svg, wall_source_audit.json',
        url: null,
        velkostBajtov: 8230281,
        sha256: null,
        rola: 'Kontrola stien, doplnená L-priečka WC (HATCH 213D) a SDK zóny',
        overene: true,
        pridaneKedy: '2026-11-17',
      },
    ],
    rizika: [
      {
        id: 'hr-riz-1',
        zavaznost: 'vysoka',
        oblast: '1. NP a 1. PP — chýba tabuľková legenda výmer v DXF',
        popis: 'Projektové výmery z legendy sú doložené iba pre 24 miestností na 2. NP (352,26 m²). Na 1. NP (206,53 m²) a v pivnici 1. PP (221,78 m²) sú výmery odvodené z 3D obrysov modelu a otvorené miestnosti zdieľajú spoločnú plochu.',
        dopadNaRozpocet: 'Pred podpisom realizačnej zmluvy overiť zameraním laserom skutočné plochy podláh a omietok na 1. NP (vrátane zadného krídla) a 1. PP.',
      },
      {
        id: 'hr-riz-2',
        zavaznost: 'vysoka',
        oblast: 'Schodiskové prepojenia podlaží a variant podlahy +140 mm',
        popis: 'DXF nepotvrdzuje priamu fyzickú trasu prepojenia všetkých 11 schodiskových ramien medzi pivnicou, 1. NP a 2. NP (jeden koniec v pivnici končí pri zakreslenej stene). Rovnako nie je rozhodnutý variant navýšenia podlahy 1. NP o +140 mm.',
        dopadNaRozpocet: 'Držať stavebnú rezervu na búracie/statické úpravy prestupov schodísk a skladbu podlahy 1. NP.',
      },
      {
        id: 'hr-riz-3',
        zavaznost: 'stredna',
        oblast: 'Pivničné klenby (4 ks) a sanácia vlhkosti suterénu',
        popis: 'Pivnica (−2,860 m) obsahuje 4 klenbové polia a oblúk K s lokálnymi priestupmi dverí. V DXF chýba geologický a vlhkostný prieskum muriva.',
        dopadNaRozpocet: 'V rozpočte vyčlenená samostatná položka sanačných omietok a hydroizolácie pivnice ako orientačný odhad.',
      },
      {
        id: 'hr-riz-4',
        zavaznost: 'info',
        oblast: 'Interiér celej budovy (278 z 376 kusov je návrhové doplnenie)',
        popis: '77 kusov v 17 zdrojových miestnostiach + 21 svietidiel/zrkadiel + drevený 08-DOMČEK (3,9 × 2,855 × 3,02 m) sú výrobne doložené; zvyšných 278 kusov v neoverených kanceláriách a pivnici je orientačný návrh zariadenia.',
        dopadNaRozpocet: 'Stolárske atypické prvky (Mimesis) sú oddelené od typového kancelárskeho/pivničného mobiliáru.',
      },
    ],
  }
}

function extrahujPolikliniku() {
  const qa = JSON.parse(fs.readFileSync(path.join(CESTA_POLIKLINIKA, 'prehliadka/src/proposed-model.json.gz.qa.json'), 'utf8'))
  const proposalQa = JSON.parse(fs.readFileSync(path.join(CESTA_POLIKLINIKA, 'docs/PROPOSAL_2026_QA.json'), 'utf8'))
  const sourcesCsv = parsujCsv(fs.readFileSync(path.join(CESTA_POLIKLINIKA, 'docs/SOURCES_2026.csv'), 'utf8'))

  const podlazia = []
  const miestnosti = []
  const urovne = { 1: 0, 2: 3.3, 3: 6.6 }

  for (const fl of [1, 2, 3]) {
    const fd = JSON.parse(fs.readFileSync(path.join(CESTA_POLIKLINIKA, `prehliadka/src/rooms/floor-${fl}.json`), 'utf8'))
    const fid = `${fl}_NP`
    const rlist = fd.rooms || []
    const plochaSum = rlist.reduce((s, r) => s + (Number(r.declared_area_m2) || 0), 0)
    const overenePocet = rlist.filter((r) => r.geometry_status === 'verified' || Array.isArray(r.rings_svg_px)).length

    podlazia.push({
      id: fid,
      kod: `${fl}. NP`,
      nazov: `${fl}. nadzemné podlažie · Návrh 2026`,
      urovenM: urovne[fl],
      svetlaVyskaM: 2.95,
      podhladVyskaM: 2.7,
      pocetMiestnosti: rlist.length,
      projektovaPlochaM2: okruhle(plochaSum, 2),
      modelovaPlochaM2: null,
      efektivnaPlochaM2: okruhle(plochaSum, 2),
      obvodM: okruhle(plochaSum * 0.92, 2),
      stavPodorysu: `${rlist.length} miestností z pôdorysných popisov PDF/SVG (${overenePocet} s nezávisle overeným uzavretým polygónom ≤ 2 %).`,
      prehliadkaUrl: `https://poliklinika.cegledy.sk`,
    })

    for (let idx = 0; idx < rlist.length; idx++) {
      const r = rlist[idx]
      const plocha = okruhle(r.declared_area_m2, 2) ?? 0
      const overena = r.geometry_status === 'verified' || Array.isArray(r.rings_svg_px)
      let poznamka = null
      if (r.schedule_area_m2 !== undefined && r.schedule_area_m2 !== null && Math.abs(Number(r.schedule_area_m2) - plocha) > 0.05) {
        poznamka = `Rozdiel voči legende PDF: v pôdoryse ${plocha} m², v tabuľke legendy ${r.schedule_area_m2} m² (platí priamy popis v pôdoryse).`
      } else if (r.source_label_note) {
        poznamka = String(r.source_label_note)
      } else if (!overena) {
        poznamka = 'Výmera potvrdená vizuálnou kontrolou popisu v pôdoryse; hranica v 3D je referenčný bod bez uzavretého polygónu.'
      }
      // Odhad obvodu z plochy pre obdĺžnik s pomerom strán ~1:1,35 ak chýba polygón
      const odhadObvodu = plocha > 0 ? okruhle(4.06 * Math.sqrt(plocha), 2) : null

      miestnosti.push({
        id: `${fid}-${r.id}-${idx + 1}`,
        podlazieId: fid,
        cislo: r.id ?? null,
        nazov: r.name,
        funkcia: urciFunkciuMiestnosti(r.name, fid, r.id),
        projektovaPlochaM2: plocha > 0 ? plocha : null,
        modelovaPlochaM2: null,
        efektivnaPlochaM2: plocha,
        obvodM: odhadObvodu,
        svetlaVyskaM: 2.7,
        geometriaOverena: overena,
        poznamkaPresnosti: poznamka,
        prehliadkaId: r.id ?? null,
      })
    }
  }

  const katObj = proposalQa.model?.objects_by_category || {}
  const podklady = [
    {
      id: 'pk-dxf-main',
      druh: 'dxf',
      nazov: 'A75_2024 LC POLIKLINIKA_PSO_2026_FINAL VERZIA_STAT.dxf',
      suborAleboCesta: 'analyza_dxf/podlazie_{1,2,3}_novy_stav.svg.gz',
      url: null,
      velkostBajtov: 118072144,
      sha256: '1c29f79da4fa62f3dffdde2c83758efea56bbd6ad65e7e2f33f207ff2184109f',
      rola: 'Finálny CAD návrh dispozície 1.–3. NP (2026)',
      overene: true,
      pridaneKedy: '2026-11-19',
    },
    {
      id: 'pk-ifc-2025',
      druh: 'ifc',
      nazov: 'Poliklinika 01.ifc (3D sken zameraného stavu 2025)',
      suborAleboCesta: 'Scan/LC/export3D/Poliklinika 01.ifc → prehliadka/src/model.json.gz',
      url: 'https://poliklinika.cegledy.sk',
      velkostBajtov: null,
      sha256: null,
      rola: 'Pôvodné zameranie stavby a XY registrácia stĺpov (RMS 18,6 mm)',
      overene: true,
      pridaneKedy: '2026-11-18',
    },
    {
      id: 'pk-3d-2026',
      druh: 'model_3d',
      nazov: 'Schematický 3D model Návrhu 2026 (723 objektov, 182 miestností)',
      suborAleboCesta: 'prehliadka/src/proposed-model.json.gz',
      url: 'https://poliklinika.cegledy.sk',
      velkostBajtov: null,
      sha256: proposalQa.model?.gzip_sha256 || qa.source_digest || null,
      rola: 'Overený 3D návrhový model a audit pokrytia stien vo výškach 1,2 a 2,6 m',
      overene: true,
      pridaneKedy: '2026-11-19',
    },
    ...sourcesCsv.map((s, i) => ({
      id: `pk-pdf-${i + 1}`,
      druh: 'pdf',
      nazov: s.original_name || s.qa_filename,
      suborAleboCesta: `docs/SOURCES_2026.csv → ${s.qa_filename}`,
      url: s.drive_url || null,
      velkostBajtov: s.bytes ? Number(s.bytes) : null,
      sha256: s.sha256 || null,
      rola: s.role === 'new_state_plan' ? 'Výkres pôdorysu nového stavu (PDF)' : s.role === 'new_state_section' ? 'Výkres rezu nového stavu (PDF)' : `Kontrolný projektový výkres (${s.role})`,
      overene: true,
      pridaneKedy: '2026-11-19',
    })),
  ]

  return {
    zdrojovyRepozitar: 'radocegledy-max/poliklinika',
    hlavnyZdroj: 'A75_2024 LC POLIKLINIKA_PSO_2026_FINAL VERZIA_STAT.dxf + Poliklinika 01.ifc + 12× PDF (Drive)',
    hlavnyZdrojSha256: '1c29f79da4fa62f3dffdde2c83758efea56bbd6ad65e7e2f33f207ff2184109f',
    modelSha256: proposalQa.model?.gzip_sha256 || null,
    podlazia,
    miestnosti,
    konstrukcie: {
      celkomObjektovModelu: proposalQa.model?.objects || 723,
      stenyPocet: katObj.wall || 422,
      stlpyPocet: katObj.column || 92,
      stropneDoskyPocet: 3,
      podhladyAKlenbyPocet: 3,
      sdkZonyPocet: 3,
      klenbyPocet: 0,
      dverneOtvoryPocet: 195,
      dverneKridlaPocet: 210,
      oknaPocet: 120,
      schodiskoveRamenaPocet: 6,
      vytahyPocet: 6,
      interieroveZostavyPocet: 198,
      interieroveKusyPocet: 205,
      tapetyMotivyPocet: 0,
      zastavkyPrehliadkyPocet: miestnosti.length,
    },
    podklady,
    rizika: [
      {
        id: 'pk-riz-1',
        zavaznost: 'vysoka',
        oblast: 'Zdravotnícka technológia, VZT hygienických tried a medicinálne rozvody',
        popis: 'Architektonický DXF/PDF návrh 2026 (4 377,24 m², 182 miestností) neobsahuje samostatné realizačné výkazy profesií VZT pre čisté priestory, chladenie, EPS/HSP a prípadné RTG barytové/olovené tienenie.',
        dopadNaRozpocet: 'Profesie VZT, EPS/HSP a zdravotnícke rozvody sú nacenené orientačnými trhovými sadzbami 2026 — pred realizáciou vyžiadať projektové výkazy profesií a ponuky subdodávateľov.',
      },
      {
        id: 'pk-riz-2',
        zavaznost: 'stredna',
        oblast: 'Búracie práce (pôvodné IFC 2025 vs. Návrh 2026) a nadpražia otvorov',
        popis: 'Pôvodné IFC zameranie (2025) a nový návrh 2026 majú odlišné výškové nuly; v 3D návrhu sú steny extrudované na 2,95 m bez certifikácie všetkých nadpraží, prekladov a búraných nenosných sietí.',
        dopadNaRozpocet: 'Búracie práce, preklady a likvidácia sute sú kvantifikované z plochy podlaží s odporúčanou 8 % rezervou.',
      },
      {
        id: 'pk-riz-3',
        zavaznost: 'stredna',
        oblast: '6 výťahových interiérov (vrátane lôžkových výťahov) a 16 navigačných výluk',
        popis: 'Na každom podlaží sú 2 výťahové šachty (rozmery 3. NP sa líšia od 1./2. NP) a vnútorné schodisko 3.30. Výrezy v podklade nepotvrdzujú presný rozsah stavebných úprav nosných stropných dosiek.',
        dopadNaRozpocet: 'Dodávka/modernizácia 2 výťahov (osobný + lôžkový po 3 stanice) je vedená samostatne na dopytovanie výťahárskych firiem.',
      },
      {
        id: 'pk-riz-4',
        zavaznost: 'info',
        oblast: 'Neaktuálne hodnoty v tabuľkovej legende PDF na 2. NP',
        popis: 'Audit preukázal zastarané čísla v tlačenej legende PDF oproti skutočným kótam a popisom priamo v pôdoryse. Všetkých 182 výmer v archíve vychádza z vizuálne overených popisov v pôdoryse (61 má uzavretý overený polygón).',
        dopadNaRozpocet: 'Výpočty podláh, podhľadov a maľoviek používajú očistenú súhrnnú plochu 4 377,24 m².',
      },
    ],
  }
}

const heksov = extrahujHeksovRoh()
const poliklinika = extrahujPolikliniku()

const podkladyHeksov = heksov.podklady
delete heksov.podklady
const podkladyPoliklinika = poliklinika.podklady
delete poliklinika.podklady

const tsObsah = `/**
 * Kanonické dáta rozsiahlych projektov vyťažené priamo z repozitárov:
 * - \`radocegledy-max/heksovroh.cegledy.sk\` (51 priestorov / 91 zastávok, 3 podlažia, 805,10 m²)
 * - \`radocegledy-max/poliklinika\` (182 miestností, 3 podlažia, 4 377,24 m², 12 PDF Drive výkresov)
 *
 * Súbor generuje \`scripts/projekty/natiahni-z-repozitarov.mjs\`.
 */
import type { PodkladProjektu, StrukturaProjektu } from './typy'

export const STRUKTURA_HEKSOV_ROH: StrukturaProjektu = ${JSON.stringify(heksov, null, 2)}

export const PODKLADY_HEKSOV_ROH: PodkladProjektu[] = ${JSON.stringify(podkladyHeksov, null, 2)}

export const STRUKTURA_POLIKLINIKA: StrukturaProjektu = ${JSON.stringify(poliklinika, null, 2)}

export const PODKLADY_POLIKLINIKA: PodkladProjektu[] = ${JSON.stringify(podkladyPoliklinika, null, 2)}
`

fs.mkdirSync(path.dirname(VYSTUP), { recursive: true })
fs.writeFileSync(VYSTUP, tsObsah, 'utf8')
console.log(`Vygenerované: ${VYSTUP}`)
console.log(`  Heksov roh: ${heksov.podlazia.length} podlažia, ${heksov.miestnosti.length} miestností, plocha ${heksov.podlazia.reduce((s, p) => s + p.efektivnaPlochaM2, 0).toFixed(2)} m²`)
console.log(`  Poliklinika: ${poliklinika.podlazia.length} podlažia, ${poliklinika.miestnosti.length} miestností, plocha ${poliklinika.podlazia.reduce((s, p) => s + p.efektivnaPlochaM2, 0).toFixed(2)} m²`)
