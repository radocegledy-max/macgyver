/**
 * Deterministický výpočtový engine harmonogramu prác:
 * 1. Topologické zoradenie a detekcia cyklov v nadväznostiach (`FS` / `SS` + `posunDni` v pracovných dňoch).
 * 2. Preskok víkendov (So, Ne) a voliteľne slovenských štátnych sviatkov.
 * 3. Výpočet kritickej cesty (etapy bez rezervy, ktorých posun posunie `ODOVZDANIE DIELA`).
 * 4. Automatický výpočet najneskoršieho týždňa zamerania z výrobnej lehoty (ISO kalendárny týždeň).
 * 5. Mesačná kalendárna mriežka (Pondelok–Nedeľa) s inteligentným radením súbežných pruhov (lanes), aby viacdňové etapy
 *    ostali v rámci týždňa zarovnané na tom istom riadku (presne ako v reálnom harmonograme).
 * 6. Inteligentné generovanie harmonogramu z rozpočtu zákazky s tranzitívnym prepojením nadväzností cez vynechané etapy.
 */
import { PREDVOLENA_SABLONA_HARMONOGRAMU, profesiaPodlaKodu } from './predvolene'
import {
  denVTyzniIso,
  isoTyzden,
  jePlatnyDatum,
  jeVikend,
  najblizsiPondelok,
  najblizsiPracovnyDen,
  nazovMesiacaSk,
  nazovSviatkuSk,
  pocetPracovnychDni,
  pridajKalendarneDni,
  pridajPracovneDni,
  rozdielKalendarnychDni,
} from './sviatky'
import type {
  DenKalendara,
  EtapaHarmonogramu,
  HarmonogramZakazky,
  MesiacKalendara,
  Nadvaznost,
  ProfesiaHarmonogramu,
  PruhDna,
  SablonaEtapyHarmonogramu,
  SablonaHarmonogramu,
  TyzdenKalendara,
  VypocetHarmonogramu,
  VypocitanaEtapa,
} from './typy'

/** Normalizácia textu bez diakritiky pre párovanie kľúčových slov v položkách rozpočtu. */
function normalizuj(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

/**
 * Vypočíta presné dátumy (`datumOd`, `datumDo`), kritickú cestu, prípadné cykly a odporúčaný týždeň zamerania
 * pre celý harmonogram zákazky.
 */
export function vypocitajHarmonogram(
  harmonogram: HarmonogramZakazky,
  profesie: readonly ProfesiaHarmonogramu[] = PREDVOLENA_SABLONA_HARMONOGRAMU.profesie,
): VypocetHarmonogramu {
  const sviatky = harmonogram.preskakovatSviatky
  const zakladnyStart = najblizsiPracovnyDen(
    jePlatnyDatum(harmonogram.datumZaciatku) ? harmonogram.datumZaciatku : najblizsiPondelok(undefined, sviatky),
    1,
    sviatky,
  )

  if (harmonogram.etapy.length === 0) {
    return {
      etapy: [],
      cyklusIds: [],
      zaciatok: zakladnyStart,
      koniec: zakladnyStart,
      celkovoPracovnychDni: 0,
      celkovoKalendarnychDni: 0,
      zameranie: null,
    }
  }

  const podlaId = new Map<string, EtapaHarmonogramu>()
  for (const e of harmonogram.etapy) podlaId.set(e.id, e)

  // 1. Kahn's topological sort na zistenie poradia výpočtu a detekciu cyklov
  const stupenVstupu = new Map<string, number>()
  const nasledovnici = new Map<string, string[]>()
  for (const e of harmonogram.etapy) {
    stupenVstupu.set(e.id, 0)
    nasledovnici.set(e.id, [])
  }
  for (const e of harmonogram.etapy) {
    const unikatniPredchodcovia = new Set<string>()
    for (const n of e.nadvaznosti) {
      if (n.predchodcaId === e.id || !podlaId.has(n.predchodcaId)) continue
      unikatniPredchodcovia.add(n.predchodcaId)
    }
    stupenVstupu.set(e.id, unikatniPredchodcovia.size)
    for (const p of unikatniPredchodcovia) {
      nasledovnici.get(p)?.push(e.id)
    }
  }

  const fronta: string[] = []
  for (const e of harmonogram.etapy) {
    if ((stupenVstupu.get(e.id) ?? 0) === 0) fronta.push(e.id)
  }
  const poradie: string[] = []
  while (fronta.length > 0) {
    const id = fronta.shift() as string
    poradie.push(id)
    for (const dalsi of nasledovnici.get(id) ?? []) {
      const novy = (stupenVstupu.get(dalsi) ?? 0) - 1
      stupenVstupu.set(dalsi, novy)
      if (novy === 0) fronta.push(dalsi)
    }
  }

  const spracovane = new Set(poradie)
  const cyklusIds: string[] = []
  for (const e of harmonogram.etapy) {
    if (!spracovane.has(e.id)) {
      cyklusIds.push(e.id)
      poradie.push(e.id)
    }
  }
  const cyklusMnozina = new Set(cyklusIds)

  // 2. Dopredný výpočet (Forward pass) v pracovných dňoch od zakladnyStart
  const vysledokPodlaId = new Map<string, { start: string; koniec: string; denOd: number; denDo: number }>()
  for (const id of poradie) {
    const e = podlaId.get(id) as EtapaHarmonogramu
    const trvanie = Math.max(1, Math.round(e.trvanieDni))

    let start = zakladnyStart
    if (e.pevnyStart && jePlatnyDatum(e.pevnyStart)) {
      start = najblizsiPracovnyDen(e.pevnyStart, 1, sviatky)
    } else {
      let najneskorsi: string | null = null
      for (const n of e.nadvaznosti) {
        const pred = vysledokPodlaId.get(n.predchodcaId)
        if (!pred) continue
        // FS: nasledujúci pracovný deň po skončení predchodcu + posunDni
        // SS: ten istý pracovný deň ako začiatok predchodcu + posunDni
        const kandidat =
          n.typ === 'FS'
            ? pridajPracovneDni(pred.koniec, 1 + n.posunDni, sviatky)
            : pridajPracovneDni(pred.start, n.posunDni, sviatky)
        if (najneskorsi === null || kandidat > najneskorsi) {
          najneskorsi = kandidat
        }
      }
      if (najneskorsi !== null) {
        start = najneskorsi
      }
    }

    const koniec = pridajPracovneDni(start, trvanie - 1, sviatky)
    const denOd = start >= zakladnyStart ? pocetPracovnychDni(zakladnyStart, start, sviatky) - 1 : -(pocetPracovnychDni(start, zakladnyStart, sviatky) - 1)
    const denDo = denOd + trvanie - 1
    vysledokPodlaId.set(id, { start, koniec, denOd, denDo })
  }

  let zaciatok = zakladnyStart
  let koniec = zakladnyStart
  let maxDenDo = 0
  let prvy = true
  for (const v of vysledokPodlaId.values()) {
    if (prvy || v.start < zaciatok) zaciatok = v.start
    if (prvy || v.koniec > koniec) koniec = v.koniec
    if (prvy || v.denDo > maxDenDo) maxDenDo = v.denDo
    prvy = false
  }

  // 3. Spätný výpočet (Backward pass) pre označenie kritickej cesty (nulová časová rezerva)
  const najneskorsiKoniec = new Map<string, number>()
  const najneskorsiStart = new Map<string, number>()
  const kriticke = new Set<string>()
  if (cyklusIds.length === 0) {
    for (let i = poradie.length - 1; i >= 0; i--) {
      const id = poradie[i] as string
      const e = podlaId.get(id) as EtapaHarmonogramu
      const v = vysledokPodlaId.get(id)!
      const trvanie = Math.max(1, Math.round(e.trvanieDni))

      let ls = maxDenDo - trvanie + 1
      let lf = maxDenDo

      const nasl = nasledovnici.get(id) ?? []
      if (nasl.length > 0) {
        let limitKonca = Number.POSITIVE_INFINITY
        let limitStartu = Number.POSITIVE_INFINITY
        for (const nid of nasl) {
          const ne = podlaId.get(nid)
          const nLs = najneskorsiStart.get(nid)
          if (!ne || nLs === undefined || ne.pevnyStart) continue
          for (const vazba of ne.nadvaznosti) {
            if (vazba.predchodcaId !== id) continue
            if (vazba.typ === 'FS') {
              limitKonca = Math.min(limitKonca, nLs - 1 - vazba.posunDni)
            } else {
              limitStartu = Math.min(limitStartu, nLs - vazba.posunDni)
            }
          }
        }
        if (Number.isFinite(limitKonca)) {
          lf = Math.min(lf, limitKonca)
          ls = Math.min(ls, lf - trvanie + 1)
        }
        if (Number.isFinite(limitStartu)) {
          ls = Math.min(ls, limitStartu)
          lf = Math.min(lf, ls + trvanie - 1)
        }
      }

      najneskorsiStart.set(id, ls)
      najneskorsiKoniec.set(id, lf)
      if (ls - v.denOd <= 0) kriticke.add(id)
    }
  }

  const vypocitane: VypocitanaEtapa[] = harmonogram.etapy.map((e) => {
    const v = vysledokPodlaId.get(e.id)!
    return {
      ...e,
      trvanieDni: Math.max(1, Math.round(e.trvanieDni)),
      profesia: profesiaPodlaKodu(e.profesiaKod, profesie),
      datumOd: v.start,
      datumDo: v.koniec,
      denOd: v.denOd,
      denDo: v.denDo,
      jeKriticka: kriticke.has(e.id),
      vCykle: cyklusMnozina.has(e.id),
    }
  })

  // 4. Najneskorší termín zamerania podľa najdlhšej výrobnej lehoty (napr. nábytok 8–10 týždňov pred montážou)
  let zameranie: VypocetHarmonogramu['zameranie'] = null
  for (const e of vypocitane) {
    if (e.vyrobnaLehotaTyzdn <= 0) continue
    const datumZamerania = pridajKalendarneDni(e.datumOd, -e.vyrobnaLehotaTyzdn * 7)
    if (zameranie === null || datumZamerania < zameranie.datum) {
      const iso = isoTyzden(datumZamerania)
      zameranie = {
        datum: datumZamerania,
        tyzden: iso.tyzden,
        rok: iso.rok,
        lehotaTyzdn: e.vyrobnaLehotaTyzdn,
        etapaNazov: e.nazov,
        poznamka: `Termíny platia, ak je priestor zameraný najneskôr v ${iso.tyzden}. kalendárnom týždni ${iso.rok}`,
      }
    }
  }

  return {
    etapy: vypocitane,
    cyklusIds,
    zaciatok,
    koniec,
    celkovoPracovnychDni: pocetPracovnychDni(zaciatok, koniec, sviatky),
    celkovoKalendarnychDni: rozdielKalendarnychDni(zaciatok, koniec) + 1,
    zameranie,
  }
}

/**
 * Zostaví mesačnú kalendárnu mriežku (Pondelok–Nedeľa) pokrývajúcu všetky mesiace od začiatku po koniec harmonogramu.
 * V rámci každého týždňa priraďuje etapám fixné horizontálne pruhy (lanes), takže viacdňové bloky tečú plynulo vedľa
 * seba na rovnakom riadku (presne ako na Cecovej snímke) a súbežné profesie sa skladajú pod seba.
 */
export function zostavMesiaceKalendara(
  vypocet: VypocetHarmonogramu,
  preskakovatSviatky = true,
): MesiacKalendara[] {
  const [rokOd, mesiacOd] = vypocet.zaciatok.split('-').map(Number) as [number, number]
  const [rokDo, mesiacDo] = vypocet.koniec.split('-').map(Number) as [number, number]

  const mesiace: MesiacKalendara[] = []
  let r = rokOd
  let m = mesiacOd

  while (r < rokDo || (r === rokDo && m <= mesiacDo)) {
    const prvyDenMesiaca = `${r}-${String(m).padStart(2, '0')}-01`
    const poslednyDenCislo = new Date(Date.UTC(r, m, 0)).getUTCDate()
    const poslednyDenMesiaca = `${r}-${String(m).padStart(2, '0')}-${String(poslednyDenCislo).padStart(2, '0')}`

    // Mriežka začína pondelkom týždňa, v ktorom je 1. deň mesiaca
    const zaciatokMriezky = pridajKalendarneDni(prvyDenMesiaca, -(denVTyzniIso(prvyDenMesiaca) - 1))
    const koniecMriezkyMin = pridajKalendarneDni(poslednyDenMesiaca, 7 - denVTyzniIso(poslednyDenMesiaca))
    // Vždy aspoň 5 týždňov (ako na tlačovej predlohe A4), prípadne 6 ak mesiac presahuje
    const pocetDniMriezky = Math.max(35, rozdielKalendarnychDni(zaciatokMriezky, koniecMriezkyMin) + 1)
    const pocetTyznov = Math.ceil(pocetDniMriezky / 7)

    const tyzdne: TyzdenKalendara[] = []
    for (let t = 0; t < pocetTyznov; t++) {
      const pondelok = pridajKalendarneDni(zaciatokMriezky, t * 7)
      const nedela = pridajKalendarneDni(pondelok, 6)

      // Etapy aktívne v tomto týždni (prekrývajú rozsah pondelok..nedela a zobrazujú sa len v pracovné dni mesiaca)
      const aktivneVTyzni = vypocet.etapy.filter((e) => e.datumDo >= pondelok && e.datumOd <= nedela)

      // Priradenie stabilného riadku (lane) v rámci tohto týždňa, aby súvislé bloky neskákali hore-dole
      const riadokEtapy = new Map<string, number>()
      const obsadeneKoniec: string[] = []
      for (const e of aktivneVTyzni) {
        const zacT = e.datumOd < pondelok ? pondelok : e.datumOd
        const konT = e.datumDo > nedela ? nedela : e.datumDo
        let vybrany = -1
        for (let i = 0; i < obsadeneKoniec.length; i++) {
          if ((obsadeneKoniec[i] as string) < zacT) {
            vybrany = i
            obsadeneKoniec[i] = konT
            break
          }
        }
        if (vybrany < 0) {
          vybrany = obsadeneKoniec.length
          obsadeneKoniec.push(konT)
        }
        riadokEtapy.set(e.id, vybrany)
      }

      const pocetPruhov = Math.max(2, obsadeneKoniec.length)
      const dni: DenKalendara[] = []

      for (let d = 0; d < 7; d++) {
        const datum = pridajKalendarneDni(pondelok, d)
        const vMesiaci = Number(datum.slice(5, 7)) === m && Number(datum.slice(0, 4)) === r
        const vikend = jeVikend(datum)
        const sviatokNazov = preskakovatSviatky ? nazovSviatkuSk(datum) : null
        const pruhy: (PruhDna | null)[] = Array.from({ length: pocetPruhov }, () => null)

        if (vMesiaci && !vikend && sviatokNazov === null) {
          for (const e of aktivneVTyzni) {
            if (datum >= e.datumOd && datum <= e.datumDo) {
              const lane = riadokEtapy.get(e.id) ?? 0
              pruhy[lane] = {
                etapaId: e.id,
                profesiaKod: e.profesia.kod,
                profesiaNazov: e.profesia.nazov,
                nazov: e.nazov,
                farbaPozadia: e.profesia.farbaPozadia,
                farbaTextu: e.profesia.farbaTextu,
                jeMilnik: e.profesia.kod === 'milnik',
                jeZaciatok: datum === e.datumOd,
                jeKoniec: datum === e.datumDo,
                jeKriticka: e.jeKriticka,
              }
            }
          }
        }

        dni.push({
          datum,
          den: Number(datum.slice(8, 10)),
          vMesiaci,
          jeVikend: vikend,
          sviatokNazov,
          pruhy,
        })
      }

      tyzdne.push({
        isoTyzden: isoTyzden(pondelok).tyzden,
        dni,
        pocetPruhov,
      })
    }

    mesiace.push({
      rok: r,
      mesiac: m,
      nazovMesiaca: nazovMesiacaSk(m),
      tyzdne,
    })

    m++
    if (m > 12) {
      m = 1
      r++
    }
  }

  return mesiace
}

/** Minimálny vstup z rozpočtu zákazky pre automatický návrh harmonogramu. */
export type VstupRozpoctuPreHarmonogram = {
  moduly: readonly {
    kod: string
    zapnuty: boolean
    polozky: readonly { predmet: string; mnozstvo?: string | null }[]
  }[]
}

/**
 * Navrhne počiatočný harmonogram priamo z rozpočtu zákazky a firemnej šablóny nadväzností:
 * - Zapne etapy, ktorých konfigurátory (a prípadné kľúčové slová v položkách, napr. „tapet“) sú v zákazke aktívne.
 * - Ak šablónová etapa odkazuje na preskočenú etapu, **tranzitívne prepojí nadväznosti** na jej predchodcov,
 *   takže reťazec prác nikdy neostane roztrhnutý.
 * - Záverečný míľnik (`cakaNaVsetky`) automaticky čaká na všetky koncové etapy bez nasledovníkov.
 */
export function navrhniHarmonogramZRozpoctu(
  rozpocet: VstupRozpoctuPreHarmonogram,
  sablona: SablonaHarmonogramu = PREDVOLENA_SABLONA_HARMONOGRAMU,
  datumZaciatku?: string,
  preskakovatSviatky = true,
): HarmonogramZakazky {
  const start =
    datumZaciatku && jePlatnyDatum(datumZaciatku)
      ? najblizsiPracovnyDen(datumZaciatku, 1, preskakovatSviatky)
      : najblizsiPondelok(undefined, preskakovatSviatky)

  const zapnutePodlaKodu = new Map<string, { textPoloziek: string; pocetPoloziek: number }>()
  for (const m of rozpocet.moduly) {
    if (!m.zapnuty) continue
    const textPoloziek = normalizuj(m.polozky.map((p) => p.predmet).join(' '))
    zapnutePodlaKodu.set(m.kod, { textPoloziek, pocetPoloziek: m.polozky.length })
  }

  const sablonaPodlaId = new Map<string, SablonaEtapyHarmonogramu>()
  for (const s of sablona.etapy) sablonaPodlaId.set(s.id, s)

  const vybraneSablony: SablonaEtapyHarmonogramu[] = []
  const zdrojovyModul = new Map<string, string | null>()

  for (const s of sablona.etapy) {
    if (s.moduly.length === 0) {
      vybraneSablony.push(s)
      zdrojovyModul.set(s.id, null)
      continue
    }
    const zhodnyModul = s.moduly.find((kod) => {
      const m = zapnutePodlaKodu.get(kod)
      if (!m) return false
      if (!s.klucoveSlova || s.klucoveSlova.length === 0) return true
      return s.klucoveSlova.some((slovo) => m.textPoloziek.includes(normalizuj(slovo)))
    })
    if (zhodnyModul) {
      vybraneSablony.push(s)
      zdrojovyModul.set(s.id, zhodnyModul)
    }
  }

  const vybraneIds = new Set(vybraneSablony.map((s) => s.id))

  // Tranzitívne rozlíšenie predchodcu cez vynechané šablónové etapy
  const vyriesPredchodcov = (
    predchodcaId: string,
    typ: Nadvaznost['typ'],
    posunDni: number,
    navstivene: Set<string>,
  ): Nadvaznost[] => {
    if (navstivene.has(predchodcaId)) return []
    navstivene.add(predchodcaId)
    if (vybraneIds.has(predchodcaId)) {
      return [{ predchodcaId, typ, posunDni }]
    }
    const preskocena = sablonaPodlaId.get(predchodcaId)
    if (!preskocena || preskocena.nadvaznosti.length === 0) return []
    return preskocena.nadvaznosti.flatMap((n) => vyriesPredchodcov(n.predchodcaId, n.typ, n.posunDni, new Set(navstivene)))
  }

  const etapy: EtapaHarmonogramu[] = vybraneSablony.map((s) => {
    const surove: Nadvaznost[] = s.nadvaznosti.flatMap((n) =>
      vyriesPredchodcov(n.predchodcaId, n.typ, n.posunDni, new Set([s.id])),
    )
    // Zlúč duplicitných predchodcov (prednosť má prísnejšia FS väzba alebo väčší posun)
    const mapa = new Map<string, Nadvaznost>()
    for (const n of surove) {
      const existuje = mapa.get(n.predchodcaId)
      if (!existuje || (existuje.typ === 'SS' && n.typ === 'FS') || (existuje.typ === n.typ && n.posunDni > existuje.posunDni)) {
        mapa.set(n.predchodcaId, n)
      }
    }
    return {
      id: s.id,
      profesiaKod: s.profesiaKod,
      nazov: s.nazov,
      trvanieDni: s.trvanieDni,
      nadvaznosti: [...mapa.values()],
      pevnyStart: null,
      vyrobnaLehotaTyzdn: s.vyrobnaLehotaTyzdn,
      modulKod: zdrojovyModul.get(s.id) ?? null,
    }
  })

  // Záverečné míľniky (`cakaNaVsetky`): automaticky nadviažu na všetky koncové etapy bez nasledovníkov
  const jePredchodca = new Set<string>()
  for (const e of etapy) {
    for (const n of e.nadvaznosti) jePredchodca.add(n.predchodcaId)
  }
  const cakaIds = new Set(vybraneSablony.filter((s) => s.cakaNaVsetky).map((s) => s.id))
  const koncove = etapy.filter((e) => !cakaIds.has(e.id) && !jePredchodca.has(e.id))
  for (const e of etapy) {
    if (!cakaIds.has(e.id)) continue
    const ciele = koncove.length > 0 ? koncove : etapy.filter((x) => x.id !== e.id)
    e.nadvaznosti = ciele.map((c) => ({ predchodcaId: c.id, typ: 'FS', posunDni: 0 }))
  }

  const navrh: HarmonogramZakazky = {
    datumZaciatku: start,
    preskakovatSviatky,
    poznamka: '',
    tyzdenZameraniaAuto: true,
    etapy,
  }

  const vypocet = vypocitajHarmonogram(navrh, sablona.profesie)
  if (vypocet.zameranie) {
    navrh.poznamka = vypocet.zameranie.poznamka
  }
  return navrh
}
