/**
 * Editor Správy pre polia kola k17 (konfigurátory 06 – 18, docs/KOLO-K17.md U1 – U22): čisté úpravy definície
 * a ľudské texty nových polí – plochy práce iného konfigurátora, balenie, odvodené z viacerých dlaždíc a počet dverí,
 * prepojenie pre veci (bez parametra, „nenavrhovať“, podľa značky miestnosti, pevné parametre), násobok číselným
 * parametrom, voľba podľa plochy miestnosti, „okrem“, väzba na obsah zákazky, súčty v MJ, text do údajov riadku,
 * vety s odkazom, frázy a slová agenta, zhoda počtov s iným konfigurátorom a „+ Výrobok z cenníka“.
 *
 * Nič tu nepočíta peniaze ani množstvá (náhľady čísel robí engine – `nahladZParametra`); platnosť celku overuje
 * `overDefiniciu`. Editor nové polia ukazuje podľa tvaru definície (`maPoliaK17`), nie podľa kódu konfigurátora –
 * 01 – 05 ich nevidia, kým ich samy nemajú.
 */
import type { Cislo, VypocetMiestnosti } from '@/lib/kalkulacia'
import { d } from '@/lib/kalkulacia/desatinne'
import { fcislo, mjL } from '@/lib/kalkulacia/format'
import { hodnotaPasma, normalizujSlovo, odhadVolieb, VYCHODZI_VYPOCET_MIESTNOSTI, volbaPodlaPlochy, zdrojeDefinicie } from '@/lib/kalkulacia/konfigurator'
import type {
  DefiniciaKonfiguratora,
  Dlazdica,
  HodnotaParametra,
  Id,
  KonfigModulu,
  MiestoKusu,
  NavrhMnozstva,
  ObsahModulu,
  Parameter,
  ParameterCeny,
  ParameterCislo,
  ParameterInfo,
  ParameterSVolbami,
  ParameterText,
  PodmienkaVyskytu,
  PoleUdajaRiadku,
  PoznamkaVyskytu,
  PravidloSucasti,
  Prepojenie,
  SablonaMiestnosti,
  Sucast,
  TextyDefinicie,
  Uuid,
  VazbaNaZakazku,
  VolbaCeny,
  VolbaPodlaPlochy,
  ZdrojMnozstva,
  ZhodaPoctov,
} from '@/lib/kalkulacia/konfigurator/typy'
import { MODULY } from '@/lib/moduly'
import { mapovaniePodlaNazvu, novePrepojenie, zmenZdrojPrepojenia } from './formular'
import { hranicaPasma, krokPasma, type VelicinaPasiem } from './k25'
import { bezPoli, idZNazvu, miestoDlazdice, nastavKarty, nazovKartyZPolozky, novyParameter, vsetkyDlazdice, type MiestoDlazdice } from './upravy'
import { pracaSkupiny, type ZdrojDefinicieSpravy } from './zdroje'

// ---------------------------------------------------------------------------------------------------------------
// Kedy editor ukáže polia k17 (tvar definície)
// ---------------------------------------------------------------------------------------------------------------

/** Prepojenie používa niečo z k17 (vec bez parametra, bez „podľa“, „nenavrhovať“, podľa značky, pevné parametre). */
function prepojenieK17(pr: Prepojenie): boolean {
  return pr.parameter === undefined || pr.podla === undefined || pr.podlaMiestnosti !== undefined || pr.parametre !== undefined || Object.values(pr.volby).some((v) => v === null)
}

/**
 * Dlaždica má niektoré pole kola k17. „Bez predvolenej voľby“ (`bezPredvolenej`) sa nepočíta – od kola k22 (C5) ju
 * dostane každý nový parameter s cenou v ktoromkoľvek editore; jeden nový parameter nesmie 01 – 05 prepnúť na polia k17.
 */
export function dlazdicaK17(dl: Dlazdica): boolean {
  const m = dl.mnozstvo
  if (m.druh === 'plochyPrace') return true
  if (m.druh === 'odvodene' && (m.aj !== undefined || m.velicina === 'dvere')) return true
  if (m.druh === 'kusyVMiestnostiach' && (m.predvolene.some((k) => 'znacka' in k && k.okrem !== undefined) || dl.kartyVolieb !== undefined)) return true
  const n = dl.navrhMnozstva
  if (n && (n.okrem !== undefined || n.slova !== undefined || n.velicina === 'miestnostiSDverami')) return true
  if (dl.prepojenie && prepojenieK17(dl.prepojenie)) return true
  if ((dl.poznamky ?? []).some((p) => p.ak === undefined || p.odkaz !== undefined)) return true
  if (dl.kZakazke !== undefined || dl.frazy !== undefined) return true
  for (const p of dl.parametre) {
    if ((p.typ === 'cena' || p.typ === 'info') && p.podlaPlochy !== undefined) return true
    if (p.typ === 'cena' && (p.cenaPriCipe !== undefined || p.vPrikaze !== undefined || p.vlastna?.placeholder !== undefined)) return true
    if ((p.typ === 'priplatok' || p.typ === 'vyska') && p.vlastna?.placeholder !== undefined) return true
    if (p.typ === 'text' && p.udaj !== undefined) return true
  }
  return dl.sucasti.some((s) => s.mnozstvo.druh === 'hlavne' && s.mnozstvo.zParametra !== undefined)
}

/**
 * Definícia má tvar kola k17 (06 – 18): niektoré pole U1 – U21 v dlaždici, v rýchlom štarte (frázy, „Podľa
 * zákazky“) alebo v celku (súčty v MJ, zhoda počtov, MJ vlastnej položky). Editor potom ponúkne všetky nové polia
 * aj tam, kde ešte nie sú vyplnené; 01 – 05 ostávajú, ako boli.
 */
export function maPoliaK17(def: DefiniciaKonfiguratora): boolean {
  if (def.sucetMnozstva !== undefined || def.zhodyPoctov !== undefined || def.texty.mjVlastnej !== undefined) return true
  if (def.rychleStarty.some((r) => r.frazy !== undefined || r.podlaZakazky !== undefined)) return true
  return vsetkyDlazdice(def).some((m) => dlazdicaK17(m.dlazdica))
}

// ---------------------------------------------------------------------------------------------------------------
// Frázy a slová agenta (U18)
// ---------------------------------------------------------------------------------------------------------------

/** Slová návrhu množstva („do každej izby“ – koncovky príkazu); prázdne = pole preč. */
export function nastavSlovaNavrhu(n: NavrhMnozstva, slova: readonly string[]): NavrhMnozstva {
  return slova.length > 0 ? { ...n, slova: [...slova] } : bezPoli(n, 'slova')
}

// ---------------------------------------------------------------------------------------------------------------
// U1 – plochy práce iného konfigurátora
// ---------------------------------------------------------------------------------------------------------------

/** Zdroj plôch: konfigurátor a jeho práce z miestností (dlažba, obklad), z ktorých plôch smie výrobok rátať. */
export type ZdrojPloch = { zdroj: ZdrojDefinicieSpravy; prace: MiestoDlazdice[] }

/**
 * Konfigurátory, z ktorých plôch práce smie dlaždica rátať (`plochyPrace`): iný konfigurátor než tento, ktorý sám
 * z iného nepočíta, a jeho dlaždice s množstvom z miestností (tie majú plochy). Prázdne = zdroj sa neponúka.
 */
export function zdrojePloch(ine: readonly ZdrojDefinicieSpravy[], kod: string): ZdrojPloch[] {
  return ine
    .filter((z) => z.kod !== kod && zdrojeDefinicie(z.definicia).length === 0)
    .map((zdroj) => ({ zdroj, prace: vsetkyDlazdice(zdroj.definicia).filter((m) => m.dlazdica.mnozstvo.druh === 'miestnosti') }))
    .filter((x) => x.prace.length > 0)
}

/** Práca, z ktorej plôch dlaždica ráta: zdroj, dlaždica a krok; chýba = null (zdroj alebo práca už nie je). */
export const pracaPloch = pracaSkupiny

/**
 * Prepne dlaždicu na „Plochy z iného konfigurátora“: práca zdroja, jej MJ; bez skupiny miestností, odpočtov a návrhu
 * množstva (plocha má najviac jeden výrobok). Karty volieb sa zapnú (parameter s cenou – ak ho dlaždica nemá, pribudne
 * „Výrobok“). Prepojenie, ktoré ide inam než na tú istú prácu, zmizne (overenie by ho odmietlo).
 */
export function naPlochyPrace(dl: Dlazdica, modul: string, praca: Pick<Dlazdica, 'id' | 'mj'>): Dlazdica {
  const ak = dl.mnozstvo.druh === 'plochyPrace' && dl.mnozstvo.modul === modul && dl.mnozstvo.dlazdica === praca.id ? dl.mnozstvo.ak : null
  let out: Dlazdica = { ...dl, mj: praca.mj, mnozstvo: { druh: 'plochyPrace', modul, dlazdica: praca.id, ak }, skupinaMiestnosti: null, odpocty: [], navrhMnozstva: null }
  if (out.prepojenie && (out.prepojenie.modul !== modul || out.prepojenie.dlazdica !== praca.id)) out = bezPoli(out, 'prepojenie')
  if (!out.kartyVolieb) {
    const cenovy = out.parametre.find((p) => p.typ === 'cena')
    const p = cenovy ?? novyParameter(out, 'cena', 'Výrobok')
    if (!cenovy) out = { ...out, parametre: [p, ...out.parametre] }
    out = nastavKarty(out, { parameter: p.id, nadpis: 'Pridané výrobky' })
  }
  return out
}

// ---------------------------------------------------------------------------------------------------------------
// U2 – balenie voľby (m² v balení)
// ---------------------------------------------------------------------------------------------------------------

/** Veľkosť balenia voľby (m² v balení); null = bez balenia – pole preč. */
export function nastavBalenieVolby(v: VolbaCeny, balenie: Cislo | null): VolbaCeny {
  return balenie === null ? bezPoli(v, 'balenie') : { ...v, balenie }
}

/** Dlaždica, ktorej voľby môžu mať balenie výskytu: karty z miestností alebo z plôch práce (nie materiál k práci). */
export function maBalenieVolieb(dl: Pick<Dlazdica, 'mnozstvo' | 'kartyVolieb'>): boolean {
  return dl.kartyVolieb !== undefined && (dl.mnozstvo.druh === 'miestnosti' || dl.mnozstvo.druh === 'plochyPrace')
}

// ---------------------------------------------------------------------------------------------------------------
// U3 – odvodené z viacerých dlaždíc
// ---------------------------------------------------------------------------------------------------------------

type ZdrojOdvodeny = Extract<ZdrojMnozstva, { druh: 'odvodene' }>

/** Dlaždice, z ktorých miestností sa smie odvodiť množstvo: z miestností alebo z plôch práce, okrem tejto. */
export function dlazdiceSMiestnostami(def: DefiniciaKonfiguratora, okrem?: Id): Dlazdica[] {
  return vsetkyDlazdice(def)
    .map((m) => m.dlazdica)
    .filter((x) => x.id !== okrem && (x.mnozstvo.druh === 'miestnosti' || x.mnozstvo.druh === 'plochyPrace'))
}

/** „aj z dlaždice …“ – ďalšie dlaždice zjednotenia miestností (bez hlavnej a bez opakovania); prázdne = pole preč. */
export function nastavAj(m: ZdrojOdvodeny, aj: readonly Id[]): ZdrojOdvodeny {
  const x = [...new Set(aj)].filter((id) => id !== m.zDlazdice)
  return x.length > 0 ? { ...m, aj: x } : bezPoli(m, 'aj')
}

// ---------------------------------------------------------------------------------------------------------------
// U4 – prepojenie pre veci a plochy
// ---------------------------------------------------------------------------------------------------------------

const NA_KUSY = new Set<ZdrojMnozstva['druh']>(['kusy', 'kusyVMiestnostiach', 'vypinac'])

/** Dlaždica tam a jej parametre s voľbami (môžu chýbať – vec bez voľby). */
export type DlazdicaTam = { dlazdica: Dlazdica; parametre: ParameterSVolbami[] }

/**
 * Dlaždice iného konfigurátora, z ktorých sa dá navrhovať, podľa tvaru tejto: vec ← veci, kusy a áno / nie (parametre
 * nepovinné – vešiak bez voľby); plochy práce ← iba tá istá práca; z miestností ← dlaždice z miestností s voľbami.
 */
export function dlazdiceTam(tu: Pick<Dlazdica, 'mnozstvo'>, ina: ZdrojDefinicieSpravy): DlazdicaTam[] {
  const out: DlazdicaTam[] = []
  for (const { dlazdica: dl } of vsetkyDlazdice(ina.definicia)) {
    const parametre = dl.parametre.filter((p): p is ParameterSVolbami => 'volby' in p && p.volby.length > 0)
    if (tu.mnozstvo.druh === 'kusyVMiestnostiach') {
      if (NA_KUSY.has(dl.mnozstvo.druh)) out.push({ dlazdica: dl, parametre })
    } else if (tu.mnozstvo.druh === 'plochyPrace') {
      if (ina.kod === tu.mnozstvo.modul && dl.id === tu.mnozstvo.dlazdica) out.push({ dlazdica: dl, parametre })
    } else if (dl.mnozstvo.druh === 'miestnosti' && parametre.length > 0) out.push({ dlazdica: dl, parametre })
  }
  return out
}

/** Parametre s voľbami tu, ktoré prepojenie môže navrhovať (pri kartách parameter kariet prvý). */
export function parametreTu(dl: Pick<Dlazdica, 'parametre' | 'kartyVolieb'>): ParameterSVolbami[] {
  const p = dl.parametre.filter((x): x is ParameterSVolbami => 'volby' in x && x.typ !== 'rezerva' && x.volby.length > 0)
  const k = dl.kartyVolieb?.parameter
  return k ? [...p.filter((x) => x.id === k), ...p.filter((x) => x.id !== k)] : p
}

/**
 * Nové prepojenie dlaždice (vec alebo plochy práce) na iný konfigurátor: prvá vhodná dlaždica tam (rovnaký názov
 * prvý), parameter tu = parameter kariet alebo prvý s voľbami a mapovanie podľa názvov; vec bez voľby (vešiak) =
 * bez parametra – navrhne sa každý výskyt tam. Iný konfigurátor bez vhodnej dlaždice = null.
 */
export function novePrepojenieK17(dl: Pick<Dlazdica, 'nazov' | 'mnozstvo' | 'parametre' | 'kartyVolieb'>, ina: ZdrojDefinicieSpravy): Prepojenie | null {
  const moznosti = dlazdiceTam(dl, ina)
  const tam = moznosti.find((x) => normalizujSlovo(x.dlazdica.nazov) === normalizujSlovo(dl.nazov)) ?? moznosti[0]
  return tam ? prepojenieZTam(dl, ina, tam) : null
}

/** Návrh z dlaždice tam: parameter tu = parameter kariet alebo prvý s voľbami, mapovanie podľa názvov. */
function prepojenieZTam(dl: Pick<Dlazdica, 'parametre' | 'kartyVolieb'>, ina: Pick<ZdrojDefinicieSpravy, 'kod' | 'nazov'>, tam: DlazdicaTam): Prepojenie {
  const zaklad = { modul: ina.kod, dlazdica: tam.dlazdica.id, veta: vetaPrepojenia(ina.nazov, tam.dlazdica.nazov, false), tlacidlo: 'Pridať do tých istých miestností' }
  const tu = parametreTu(dl)[0]
  const podla = tam.parametre[0]
  if (!tu) return { ...zaklad, volby: {}, inak: null }
  if (!podla) return { ...zaklad, parameter: tu.id, volby: {}, inak: tu.volby[0]?.id ?? null }
  return { ...zaklad, podla: podla.id, parameter: tu.id, volby: mapovaniePodlaNazvu(podla.volby, tu.volby), inak: null }
}

// ---------------------------------------------------------------------------------------------------------------
// k24 b-A1 – návrh z iného konfigurátora bez predvoľby, veta za výberom
// ---------------------------------------------------------------------------------------------------------------

/** Text tlačidla nového návrhu: dlaždica z miestností (05) menuje voľby, vec a plochy práce „Pridať …“ (ako doteraz). */
const tlacidloNavrhu = (dl: Pick<Dlazdica, 'mnozstvo'>) => (dl.mnozstvo.druh === 'miestnosti' ? '{volby} do tých istých miestností' : 'Pridať do tých istých miestností')

/**
 * Nový návrh z iného konfigurátora (kolo k24 b-A1, R7 – nič predoznačené): konfigurátor ani vec tam nie sú vybrané,
 * veta pásu je prázdna – zloží sa z výberu (`prepojenieNaVec`). Kým ich Admin nevyberie, dlaždica sa neuloží
 * (`chybyDefinicie`).
 */
export function prazdnePrepojenie(dl: Pick<Dlazdica, 'mnozstvo'>): Prepojenie {
  return { modul: '', dlazdica: '', volby: {}, inak: null, veta: '', tlacidlo: tlacidloNavrhu(dl) }
}

/** Veta pásu, ktorú skladá aplikácia: „V konfigurátore Zdravotechnika je wc závesné“, pri dlaždici z miestností „… sa robí …“. */
export function vetaPrepojenia(nazovKonfiguratora: string, nazovTam: string, praca: boolean): string {
  return `V konfigurátore ${nazovKonfiguratora} ${praca ? 'sa robí' : 'je'} ${nazovTam.toLowerCase()}`.slice(0, 200)
}

/**
 * Veta pásu ide za výberom (kolo k24 b-A1, ako `nazovRiadkuIdeZaDlazdicou`): je prázdna alebo ju aplikácia zložila
 * z doterajšieho konfigurátora a veci tam – Admin ju sám neprepísal.
 */
export function vetaIdeZaVyberom(pr: Pick<Prepojenie, 'veta' | 'modul' | 'dlazdica'>, ine: readonly ZdrojDefinicieSpravy[]): boolean {
  if (pr.veta.trim() === '') return true
  const ina = ine.find((x) => x.kod === pr.modul)
  const tam = ina ? miestoDlazdice(ina.definicia, pr.dlazdica)?.dlazdica : undefined
  return ina !== undefined && tam !== undefined && (pr.veta === vetaPrepojenia(ina.nazov, tam.nazov, false) || pr.veta === vetaPrepojenia(ina.nazov, tam.nazov, true))
}

/**
 * Iný konfigurátor návrhu (kolo k24 b-A1): vec tam ešte nie je vybraná (mapovanie volieb preč – patrilo starej veci),
 * veta za výberom je prázdna; text tlačidla, frázy a pevné voľby tu ostávajú.
 */
export function zmenKonfiguratorPrepojenia(pr: Prepojenie, kod: string, ine: readonly ZdrojDefinicieSpravy[]): Prepojenie {
  const zaVyberom = vetaIdeZaVyberom(pr, ine)
  return { ...bezPoli(pr, 'podla', 'parameter', 'podlaMiestnosti'), modul: kod, dlazdica: '', volby: {}, inak: null, veta: zaVyberom ? '' : pr.veta }
}

/**
 * Vec (práca) tam vybraná (kolo k24 b-A1): návrh ako doteraz pri tejto dlaždici tam (parameter tu, „podľa“ a mapovanie
 * podľa názvov – `novePrepojenieK17` / `novePrepojenie`), veta za výberom zložená z konfigurátora a veci, kým ju Admin
 * neprepísal; text tlačidla, frázy a pevné voľby ostávajú. Dlaždica, z ktorej sa navrhovať nedá = null.
 */
export function prepojenieNaVec(dl: Pick<Dlazdica, 'nazov' | 'mnozstvo' | 'parametre' | 'kartyVolieb'>, pr: Prepojenie, ina: ZdrojDefinicieSpravy, tamId: Id, ine: readonly ZdrojDefinicieSpravy[]): Prepojenie | null {
  const zaVyberom = vetaIdeZaVyberom(pr, ine)
  const praca = dl.mnozstvo.druh === 'miestnosti'
  let novy: Prepojenie | null
  if (praca) {
    const z = novePrepojenie(dl, ina)
    novy = z ? zmenZdrojPrepojenia(z, dl, ina.definicia, tamId) : null
  } else {
    const tam = dlazdiceTam(dl, ina).find((x) => x.dlazdica.id === tamId)
    novy = tam ? prepojenieZTam(dl, ina, tam) : null
  }
  const tam = miestoDlazdice(ina.definicia, tamId)?.dlazdica
  if (!novy || !tam) return null
  return {
    ...novy,
    veta: zaVyberom ? vetaPrepojenia(ina.nazov, tam.nazov, praca) : pr.veta,
    tlacidlo: pr.tlacidlo.trim() === '' ? novy.tlacidlo : pr.tlacidlo,
    ...(pr.frazy ? { frazy: pr.frazy } : {}),
    ...(pr.parametre && novy.parameter === pr.parameter ? { parametre: pr.parametre } : {}),
  }
}

/** Iná dlaždica tam: „podľa“ a mapovanie sa prepočítajú (staré id voľby tam by nesedeli), parametre tu ostávajú. */
export function zmenDlazdicuTam(pr: Prepojenie, tu: Pick<Dlazdica, 'parametre'>, tam: DlazdicaTam): Prepojenie {
  const zaklad = bezPoli({ ...pr, dlazdica: tam.dlazdica.id }, 'podla')
  if (pr.parameter === undefined) return { ...zaklad, volby: {} }
  const podla = tam.parametre.find((p) => p.id === pr.podla) ?? tam.parametre[0]
  const p = tu.parametre.find((x) => x.id === pr.parameter)
  if (!podla || !p || !('volby' in p)) return { ...zaklad, volby: {} }
  return { ...zaklad, podla: podla.id, volby: mapovaniePodlaNazvu(podla.volby, p.volby) }
}

/** „Podľa voľby tam“: parameter tam (mapovanie podľa názvov) alebo nič (voľba tam sa neberie – mapovanie preč). */
export function nastavPodla(pr: Prepojenie, tu: Pick<Dlazdica, 'parametre'>, tam: DlazdicaTam | undefined, podla: Id | null): Prepojenie {
  if (podla === null) return { ...bezPoli(pr, 'podla'), volby: {} }
  const p = tam?.parametre.find((x) => x.id === podla)
  const t = tu.parametre.find((x) => x.id === pr.parameter)
  return { ...pr, podla, volby: p && t && 'volby' in t ? mapovaniePodlaNazvu(p.volby, t.volby) : {} }
}

/**
 * „Čo sa navrhne tu“: parameter s voľbami (mapovanie od začiatku, inak prvá voľba) alebo nič – vec bez voľby, navrhne
 * sa každý výskyt tam (bez „podľa“, mapovania, pravidiel podľa značky aj pevných parametrov toho parametra).
 */
export function nastavParameterTu(pr: Prepojenie, dl: Pick<Dlazdica, 'parametre'>, parameter: Id | null): Prepojenie {
  const bez = bezPoli(pr, 'podla', 'parameter', 'podlaMiestnosti')
  if (parameter === null) return { ...bez, volby: {}, inak: null }
  const p = dl.parametre.find((x) => x.id === parameter)
  const parametre = pr.parametre ? Object.fromEntries(Object.entries(pr.parametre).filter(([k]) => k !== parameter)) : undefined
  const out: Prepojenie = { ...bezPoli(bez, 'parametre'), parameter, volby: {}, inak: p && 'volby' in p ? (p.volby[0]?.id ?? null) : null, ...(pr.podla !== undefined ? { podla: pr.podla } : {}) }
  return parametre && Object.keys(parametre).length > 0 ? { ...out, parametre } : out
}

/** Hodnota riadku mapovania vo výbere: voľba tu, `''` = nenavrhovať, `'-'` = ako ostatné (podľa miestnosti / inak). */
export function hodnotaMapovania(pr: Prepojenie, tam: Id): string {
  if (!Object.hasOwn(pr.volby, tam)) return pr.inak !== null || pr.podlaMiestnosti !== undefined ? '-' : ''
  return pr.volby[tam] ?? ''
}

/**
 * Mapovanie jednej voľby tam z výberu: `'-'` = kľúč preč (rieši ho „podľa miestnosti“ a „ostatné“), `''` = nenavrhovať
 * (pri prepojení s „ostatnými“ výslovne `null`, inak kľúč preč – výsledok je ten istý, 05 ostáva, ako bolo).
 */
export function nastavMapovanieVolby(pr: Prepojenie, tam: Id, hodnota: string): Prepojenie {
  const volby = { ...pr.volby }
  if (hodnota === '-') delete volby[tam]
  else if (hodnota === '') {
    if (pr.inak !== null || pr.podlaMiestnosti !== undefined) volby[tam] = null
    else delete volby[tam]
  } else volby[tam] = hodnota
  return { ...pr, volby }
}

/** Pravidlá „podľa značky miestnosti“ (prvá zhoda v poradí); prázdne = pole preč. */
export function nastavPodlaMiestnosti(pr: Prepojenie, pravidla: readonly { znacka: string; volba: Id }[]): Prepojenie {
  return pravidla.length > 0 ? { ...pr, podlaMiestnosti: pravidla.map((x) => ({ ...x })) } : bezPoli(pr, 'podlaMiestnosti')
}

/** Pevný parameter navrhnutého výskytu („S elektrickou tyčou – áno“); `undefined` = ako predvolené (kľúč preč). */
export function nastavPevnyParameter(pr: Prepojenie, parameter: Id, hodnota: HodnotaParametra | undefined): Prepojenie {
  const parametre = { ...(pr.parametre ?? {}) }
  if (hodnota === undefined) delete parametre[parameter]
  else parametre[parameter] = hodnota
  return Object.keys(parametre).length > 0 ? { ...pr, parametre } : bezPoli(pr, 'parametre')
}

// ---------------------------------------------------------------------------------------------------------------
// U6 – násobok číselným parametrom
// ---------------------------------------------------------------------------------------------------------------

type PravidloHlavne = Extract<PravidloSucasti, { druh: 'hlavne' }>

/** Číselné parametre dlaždice (dĺžka trasy, dĺžka linky) – výber „× [parameter] na kus“. */
export function parametreCisla(dl: Pick<Dlazdica, 'parametre'>): ParameterCislo[] {
  return dl.parametre.filter((p): p is ParameterCislo => p.typ === 'cislo')
}

/** „× [Dĺžka trasy] na kus“ – číselný parameter násobku; null = bez násobku (pole preč). */
export function nastavZParametra(p: PravidloHlavne, parameter: Id | null): PravidloHlavne {
  return parameter === null ? bezPoli(p, 'zParametra') : { ...p, zParametra: parameter }
}

/**
 * Veta náhľadu násobku („2 kusy × 5 m = 10 m“) tým istým jadrom ako zákazka: vec s 2 kusmi (iná dlaždica 2 ks) pri
 * predvolených voľbách a predvolenom čísle parametra; null = súčasť sa pri predvolených voľbách neráta.
 */
export function nahladZParametra(dl: Dlazdica, sucast: Id, texty: TextyDefinicie): string | null {
  const s = dl.sucasti.find((x) => x.id === sucast)
  if (!s || s.mnozstvo.druh !== 'hlavne' || s.mnozstvo.zParametra === undefined) return null
  const par = dl.parametre.find((x): x is ParameterCislo => x.id === (s.mnozstvo as PravidloHlavne).zParametra && x.typ === 'cislo')
  if (!par) return null
  const def: DefiniciaKonfiguratora = {
    format: 1,
    modulKod: 'nahlad',
    texty,
    kroky: [{ id: 'k', nazov: 'Náhľad', otazka: 'Náhľad', sekcia: 'Náhľad', dlazdice: [{ ...dl, sucasti: dl.sucasti.map((x) => (x.id === sucast ? { ...x, zapnuta: true } : x)) }], detaily: null, odporucania: [], vlastnaPraca: false }],
    rychleStarty: [],
  }
  const vec = dl.mnozstvo.druh === 'kusyVMiestnostiach'
  const konfig: KonfigModulu = {
    definiciaId: '00000000-0000-4000-8000-000000000000',
    dlazdice: { [dl.id]: { zapnuta: true, vyskyty: [{ id: 'nahlad', parametre: {}, miestnosti: [], vlastne: vec ? null : '2', kusy: vec ? null : '2', rozmer: null, sucasti: {}, ...(vec ? { rozmiestnenie: { miestnosti: {}, inde: '2' } } : {}) }] } },
    vlastneVolby: {},
    vlastneDlazdice: [],
    prepisyCien: {},
    ceny: {},
  }
  const o = odhadVolieb({ definicia: def, konfig, miestnosti: [], vypocet: VYCHODZI_VYPOCET_MIESTNOSTI, zdroje: {}, prirazka: '0' })
  const r = o.modul.polozky[`nahlad:${sucast}`]
  if (!r || r.mnozstvo === null) return null
  const mj = mjL(s.mj ?? dl.mj)
  return `2 kusy × ${fcislo(par.predvolene, 0, 3)} ${par.jednotka} (${par.nazov.toLowerCase()})${s.mnozstvo.krat !== undefined && !d(s.mnozstvo.krat).eq(1) ? ` × ${fcislo(s.mnozstvo.krat, 0, 3)}` : ''} = ${fcislo(r.mnozstvo, 0, 3)} ${mj}`
}

// ---------------------------------------------------------------------------------------------------------------
// U7 – voľba podľa plochy miestnosti
// ---------------------------------------------------------------------------------------------------------------

type ParameterPlochy = ParameterCeny | ParameterInfo

/**
 * „Navrhnúť podľa plochy miestnosti“: zapnuté = pásma „do 25 m² → prvá voľba“ … „väčšia → posledná voľba“ (pri jednej
 * voľbe iba „väčšia“); vypnuté = pole preč. Kolo k25 (R7): aj podľa objemu (od 30 m³ po 15) alebo potrebného výkonu
 * miestnosti (od 1 000 W po 500).
 */
export function zapniPodlaPlochy<P extends ParameterPlochy>(p: P, zapnute: boolean, velicina: VelicinaPasiem = 'podlaha'): P {
  if (!zapnute) return bezPoli(p, 'podlaPlochy') as P
  const volby = p.volby
  const pasma: VolbaPodlaPlochy['pasma'] = volby.length > 1 ? [...volby.slice(0, -1).map((v, i) => ({ do: hranicaPasma(velicina, i), volba: v.id })), { do: null, volba: volby[volby.length - 1]!.id }] : [{ do: null, volba: volby[0]?.id ?? '' }]
  return { ...p, podlaPlochy: { velicina, pasma } }
}

/** Zmena pásma (hranica „do“ v m², voľba). Posledné pásmo hranicu nemá („väčšia“). */
export function nastavPasmo<P extends ParameterPlochy>(p: P, i: number, zmena: { do?: Cislo; volba?: Id }): P {
  if (!p.podlaPlochy) return p
  const pasma = p.podlaPlochy.pasma.map((x, j) => (j !== i ? x : { do: x.do === null ? null : (zmena.do ?? x.do), volba: zmena.volba ?? x.volba }))
  return { ...p, podlaPlochy: { ...p.podlaPlochy, pasma } }
}

/** „+ pásmo“ pred posledné („väčšia“): hranica o krok nad predošlou (10 m², 15 m³, 500 W), voľba ako v poslednom. */
export function pridajPasmo<P extends ParameterPlochy>(p: P): P {
  if (!p.podlaPlochy) return p
  const pasma = p.podlaPlochy.pasma
  const posledne = pasma[pasma.length - 1]
  const predosle = pasma.length > 1 ? pasma[pasma.length - 2]?.do : null
  const velicina = p.podlaPlochy.velicina
  const hranica = predosle ? d(predosle).plus(krokPasma(velicina)).toString() : hranicaPasma(velicina, 0)
  const nove = { do: hranica, volba: posledne?.volba ?? p.volby[0]?.id ?? '' }
  return { ...p, podlaPlochy: { ...p.podlaPlochy, pasma: [...pasma.slice(0, -1), nove, ...(posledne ? [posledne] : [])] } }
}

/** Odoberie pásmo s hranicou (posledné „väčšia“ ostáva vždy). */
export function odoberPasmo<P extends ParameterPlochy>(p: P, i: number): P {
  if (!p.podlaPlochy || i >= p.podlaPlochy.pasma.length - 1) return p
  return { ...p, podlaPlochy: { ...p.podlaPlochy, pasma: p.podlaPlochy.pasma.filter((_, j) => j !== i) } }
}

/**
 * Náhľad pásiem nad šablónami miestností firmy (bez šablón bez názvu – poučenie k15): „Obývačka 20,00 m² → do 2,5 kW“
 * tým istým jadrom ako zákazka (`volbaPodlaPlochy`, `hodnotaPasma`); šablóna bez rozmeru sa vynechá. Kolo k25 (R7):
 * objem „Obývačka 52 m³ → …“ (výška šablóny je predvolená z Nastavení) a výkon „Obývačka 52 m³ × 40 W = 2 080 W → …“
 * pri W na m³ konfigurátora (`wNaM3`; bez neho výkon nemá náhľad).
 */
export function nahladPasiem(p: ParameterPlochy, sablona: readonly SablonaMiestnosti[], vypocet: VypocetMiestnosti, wNaM3: Cislo | null = null): { nazov: string; plocha: string; volba: string }[] {
  if (!p.podlaPlochy) return []
  const velicina = p.podlaPlochy.velicina
  const pomenovane = sablona.filter((s) => s.nazov.trim() !== '' && s.dlzka !== null && s.sirka !== null)
  const out: { nazov: string; plocha: string; volba: string }[] = []
  for (const s of pomenovane) {
    const m = { kod: s.kod, nazov: s.nazov, poradie: s.poradie, dlzka: s.dlzka, sirka: s.sirka, vyska: null, dvere: s.dvere, okna: s.okna, znacky: [...s.znacky] }
    const v = volbaPodlaPlochy(p.podlaPlochy, m, vypocet, wNaM3)
    const h = hodnotaPasma(velicina, m, vypocet, wNaM3)
    if (v === null || h === null) continue
    const text =
      velicina === 'podlaha'
        ? `${fcislo(h.hodnota, 2, 2)} m²`
        : velicina === 'objem'
          ? `${fcislo(h.hodnota, 0, 2)} m³`
          : `${fcislo(h.objem as Cislo, 0, 2)} m³ × ${fcislo(h.wNaM3 as Cislo, 0, 3)} W = ${fcislo(h.hodnota, 0, 0)} W`
    out.push({ nazov: s.nazov, plocha: text, volba: p.volby.find((x) => x.id === v)?.nazov ?? v })
  }
  return out
}

// ---------------------------------------------------------------------------------------------------------------
// U8 – „okrem“ pri mieste kusu a návrhu
// ---------------------------------------------------------------------------------------------------------------

/** Miesto prvého kusu so značkou „okrem …“ (prázdne = pole preč); iné druhy miesta ho nemajú. */
export function nastavOkremMiesta(k: MiestoKusu, okrem: readonly string[]): MiestoKusu {
  if (!('znacka' in k)) return k
  const x = okrem.filter((z) => z !== k.znacka)
  return x.length > 0 ? { ...k, okrem: [...x] } : { znacka: k.znacka }
}

/** Návrh „Do každej miestnosti so značkou“ s „okrem …“ (iba so značkou; prázdne = pole preč). */
export function nastavOkremNavrhu(n: NavrhMnozstva, okrem: readonly string[]): NavrhMnozstva {
  const x = okrem.filter((z) => z !== n.znacka)
  return x.length > 0 && n.znacka !== null ? { ...n, okrem: [...x] } : bezPoli(n, 'okrem')
}

// ---------------------------------------------------------------------------------------------------------------
// U11 – väzba dlaždice na obsah zákazky
// ---------------------------------------------------------------------------------------------------------------

export type DruhVazby = 'ziadna' | 'vzdy' | 'obsah'

export function druhVazby(v: VazbaNaZakazku | undefined): DruhVazby {
  if (!v) return 'ziadna'
  return 'vzdy' in v ? 'vzdy' : 'obsah'
}

/** Názov konfigurátora malými pre vetu („okná“ – „Okná“, „stavba – práca“). */
const coZModulu = (kod: string) => (MODULY.find((m) => m.kod === kod)?.nazov ?? kod).toLowerCase()

/** Nový obsah väzby: konfigurátor, akákoľvek jeho položka, vo vete jeho názov malými. */
export function novyObsah(modul: string): ObsahModulu {
  return { modul, co: coZModulu(modul).slice(0, 60) }
}

/**
 * „Kedy sa hodí k zákazke“: iba keď ju rozpočtár pridá (pole preč), vždy, alebo keď je v zákazke niečo z iného
 * konfigurátora (prvý obsah = `prvyModul`, akákoľvek položka).
 */
export function nastavDruhVazby(dl: Dlazdica, druh: DruhVazby, prvyModul: string): Dlazdica {
  if (druh === 'ziadna') return bezPoli(dl, 'kZakazke')
  if (druh === 'vzdy') return { ...dl, kZakazke: { vzdy: true } }
  const v = dl.kZakazke
  return { ...dl, kZakazke: { obsah: v && 'obsah' in v && v.obsah.length > 0 ? v.obsah : [novyObsah(prvyModul)] } }
}

/** Obsahy väzby (prázdne = späť na „iba keď ju rozpočtár pridá“ – väzba bez obsahu nie je). */
export function nastavObsahy(dl: Dlazdica, obsah: readonly ObsahModulu[]): Dlazdica {
  return obsah.length > 0 ? { ...dl, kZakazke: { obsah: obsah.map((o) => ({ ...o })) } } : bezPoli(dl, 'kZakazke')
}

/** Ktoré položky obsahu sa rátajú: všetky, názov obsahuje slovo začínajúce …, sekcia začínajúca … */
export type KtorePolozky = 'vsetky' | 'predmet' | 'sekcia'

export function ktorePolozky(o: ObsahModulu): KtorePolozky {
  if (o.predmet !== undefined) return 'predmet'
  if (o.sekcia !== undefined) return 'sekcia'
  return 'vsetky'
}

/** Zmena „Ktoré položky“: slová sa prenesú do nového poľa (predmet ↔ sekcia), pri „všetkých“ zmiznú. */
export function nastavKtorePolozky(o: ObsahModulu, druh: KtorePolozky): ObsahModulu {
  const slova = o.predmet ?? o.sekcia ?? []
  const bez = bezPoli(o, 'predmet', 'sekcia')
  if (druh === 'vsetky') return bez
  // prvé slovo vety („okná“ → „okna“) – Admin ho zúži na začiatok slova
  const prve = normalizujSlovo(o.co).split(' ')[0] ?? ''
  return { ...bez, [druh]: slova.length > 0 ? [...slova] : prve ? [prve.slice(0, 40)] : [] }
}

/** Slová „okrem“ (prázdne = pole preč). */
export function nastavOkremObsahu(o: ObsahModulu, okrem: readonly string[]): ObsahModulu {
  return okrem.length > 0 ? { ...o, okrem: [...okrem] } : bezPoli(o, 'okrem')
}

/** „Okná – akákoľvek položka“ / „Stavba – práca – položky so slovom dlazb, obklad, okrem demont“. */
export function textObsahu(o: ObsahModulu): string {
  const modul = MODULY.find((m) => m.kod === o.modul)?.nazov ?? 'konfigurátor, ktorý už nie je'
  const co = o.predmet ? `položky so slovom ${o.predmet.join(', ')}` : o.sekcia ? `sekcia ${o.sekcia.join(', ')}` : 'akákoľvek položka'
  return `${modul} – ${co}${o.okrem?.length ? `, okrem ${o.okrem.join(', ')}` : ''}`
}

/** Tichá veta väzby: „Hodí sa, keď je v zákazke: okná (Okná – akákoľvek položka).“ */
export function textVazby(v: VazbaNaZakazku | undefined): string {
  if (!v) return 'Ponúkne sa, iba keď ju rozpočtár pridá sám.'
  if ('vzdy' in v) return 'Hodí sa ku každej zákazke – štart „Podľa zákazky“ ju pridá vždy.'
  return `Hodí sa, keď je v zákazke: ${v.obsah.map((o) => `${o.co} (${textObsahu(o)})`).join(' alebo ')}.`
}

// ---------------------------------------------------------------------------------------------------------------
// U12 – súčty v MJ, U21 – MJ vlastnej položky
// ---------------------------------------------------------------------------------------------------------------

/** MJ dlaždíc definície (v poradí prvého výskytu) – výber „Súčty aj v …“. */
export function mjDlazdic(def: DefiniciaKonfiguratora): string[] {
  const out: string[] = []
  for (const { dlazdica } of vsetkyDlazdice(def)) if (!out.includes(dlazdica.mj)) out.push(dlazdica.mj)
  return out
}

/** „Súčty aj v hodinách“ – MJ súčtu; null = pole preč. */
export function nastavSucetMnozstva(def: DefiniciaKonfiguratora, mj: string | null): DefiniciaKonfiguratora {
  return mj === null ? bezPoli(def, 'sucetMnozstva') : { ...def, sucetMnozstva: { mj } }
}

/** Texty definície s predvolenou MJ vlastnej položky (prázdne = „ks“, pole preč). */
export function nastavMjVlastnej(t: TextyDefinicie, mj: string | null): TextyDefinicie {
  return mj === null || mj.trim() === '' ? bezPoli(t, 'mjVlastnej') : { ...t, mjVlastnej: mj }
}

// ---------------------------------------------------------------------------------------------------------------
// U13 – text výskytu do údajov riadku
// ---------------------------------------------------------------------------------------------------------------

/** Polia údajov riadku, do ktorých smie ísť text (v poradí stĺpcov ponuky). */
export const POLIA_UDAJA: readonly PoleUdajaRiadku[] = ['popis', 'vyrobca', 'typ', 'orientacia', 'rozmer', 'kodProduktu', 'profesia']

/** „Kam pôjde text“: pole údajov riadku (null = do názvu riadku – pole preč), voliteľne iba pri niektorých riadkoch. */
export function nastavUdaj(p: ParameterText, pole: PoleUdajaRiadku | null, sucasti?: readonly Id[] | null): ParameterText {
  if (pole === null) return bezPoli(p, 'udaj')
  const s = sucasti === undefined ? p.udaj?.sucasti : (sucasti ?? undefined)
  return { ...p, udaj: { pole, ...(s && s.length > 0 ? { sucasti: [...s] } : {}) } }
}

// ---------------------------------------------------------------------------------------------------------------
// U15 – vety v bloku bez podmienky a s odkazom
// ---------------------------------------------------------------------------------------------------------------

/** Nová veta v bloku, ktorá platí vždy (vec bez volieb, výrobok) – Admin ju potom zúži na voľbu. */
export function novaVetaVzdy(): PoznamkaVyskytu {
  return { text: 'Napíšte vetu, ktorú rozpočtár uvidí pri veci.' }
}

/** „Kedy“ vety: vždy (pole `ak` preč) alebo pri voľbe. */
export function nastavKedyVety(p: PoznamkaVyskytu, ak: PodmienkaVyskytu | null): PoznamkaVyskytu {
  return ak === null ? bezPoli(p, 'ak') : { ...p, ak }
}

/** Odkaz vety na iný konfigurátor („Drez pridáte v … – Otvoriť“); null = bez odkazu. */
export function nastavOdkazVety(p: PoznamkaVyskytu, odkaz: { modul: string; text: string } | null): PoznamkaVyskytu {
  return odkaz === null ? bezPoli(p, 'odkaz') : { ...p, odkaz: { modul: odkaz.modul, text: odkaz.text.slice(0, 80) } }
}

// ---------------------------------------------------------------------------------------------------------------
// U16 – U18 – parametre
// ---------------------------------------------------------------------------------------------------------------

/** „Pri čipe ukázať cenu celého výrobku“ (iba s cenou pri čipoch). */
export function nastavCenuPriCipe(p: ParameterCeny, kus: boolean): ParameterCeny {
  return kus ? { ...p, ukazCenu: true, cenaPriCipe: 'kus' } : bezPoli(p, 'cenaPriCipe')
}

/** „Pri voľbách ukázať cenu“ vypnuté vypne aj cenu celého výrobku (overenie by ju inak odmietlo). */
export function nastavUkazCenu(p: ParameterCeny, ukazCenu: boolean): ParameterCeny {
  return ukazCenu ? { ...p, ukazCenu } : bezPoli({ ...p, ukazCenu }, 'cenaPriCipe')
}

/** „Voľby sa dajú povedať agentovi“ (iba vec). */
export function nastavVPrikaze(p: ParameterCeny, ano: boolean): ParameterCeny {
  return ano ? { ...p, vPrikaze: true } : bezPoli(p, 'vPrikaze')
}

/**
 * Predvolená voľba cenového parametra v definícii kola k17: `''` = nič predoznačené (rozpočtár vyberie sám –
 * `bezPredvolenej`), `'-'` = prvá voľba (staré správanie bez predvolenej), inak id voľby.
 */
export function nastavPredvolenuK17(p: ParameterCeny, hodnota: string): ParameterCeny {
  const bez = bezPoli(p, 'bezPredvolenej')
  if (hodnota === '') return { ...bez, predvolena: null, bezPredvolenej: true }
  if (hodnota === '-') return { ...bez, predvolena: null }
  return { ...bez, predvolena: hodnota }
}

export function hodnotaPredvolenejK17(p: ParameterCeny): string {
  if (p.bezPredvolenej === true) return ''
  return p.predvolena ?? '-'
}

/** Vzor v poli názvu vlastnej voľby („napr. Šatník podľa výkresu“); prázdne = pole preč. */
export function nastavPlaceholder<P extends { vlastna: { placeholder?: string } | null }>(p: P, text: string): P {
  if (!p.vlastna) return p
  const t = text.slice(0, 80)
  return { ...p, vlastna: t.trim() === '' ? bezPoli(p.vlastna, 'placeholder') : { ...p.vlastna, placeholder: t } } as P
}

// ---------------------------------------------------------------------------------------------------------------
// U19 – zhoda počtov s iným konfigurátorom
// ---------------------------------------------------------------------------------------------------------------

/** Dlaždice na kusy (vec, kusy, áno / nie) – len ich počet sa dá porovnať. */
export function dlazdiceNaKusy(def: DefiniciaKonfiguratora): Dlazdica[] {
  return vsetkyDlazdice(def)
    .map((m) => m.dlazdica)
    .filter((x) => NA_KUSY.has(x.mnozstvo.druh))
}

/** Nová zhoda počtov: prvá dlaždica na kusy, konfigurátor `modul`, zatiaľ bez položiek tam. */
export function novaZhoda(def: DefiniciaKonfiguratora, modul: string): ZhodaPoctov {
  const prva = dlazdiceNaKusy(def)[0]
  const nazov = prva ? prva.nazov : 'Porovnanie'
  return { id: idZNazvu(nazov, (def.zhodyPoctov ?? []).map((z) => z.id), 'z'), nazov, dlazdice: prva ? [prva.id] : [], modul, polozky: [] }
}

/** Zhody počtov (prázdne = pole preč). */
export function nastavZhody(def: DefiniciaKonfiguratora, zhody: readonly ZhodaPoctov[]): DefiniciaKonfiguratora {
  return zhody.length > 0 ? { ...def, zhodyPoctov: zhody.map((z) => ({ ...z })) } : bezPoli(def, 'zhodyPoctov')
}

/** Iný konfigurátor zhody: položky tam a odkaz na dlaždicu tam patria tomu predošlému – zmiznú. */
export function zmenModulZhody(z: ZhodaPoctov, modul: string): ZhodaPoctov {
  return { ...bezPoli(z, 'dlazdicaTam'), modul, polozky: [] }
}

/** Odkaz „Otvoriť …“ na dlaždicu tam (null = na konfigurátor). */
export function nastavDlazdicuTam(z: ZhodaPoctov, dlazdica: Id | null): ZhodaPoctov {
  return dlazdica === null ? bezPoli(z, 'dlazdicaTam') : { ...z, dlazdicaTam: dlazdica }
}

/** „Porovná kusy Zárubňa so súčtom riadkov Osadenie dverí v konfigurátore Stavba – práca.“ */
export function textZhody(z: ZhodaPoctov, def: DefiniciaKonfiguratora, polozky: Readonly<Record<string, { nazov: string }>>): string {
  const tu = z.dlazdice.map((id) => miestoDlazdice(def, id)?.dlazdica.nazov ?? 'dlaždica, ktorá už nie je')
  const tam = z.polozky.map((id) => polozky[id]?.nazov ?? 'položka cenníka')
  const modul = MODULY.find((m) => m.kod === z.modul)?.nazov ?? 'konfigurátor, ktorý už nie je'
  if (tu.length === 0 || tam.length === 0) return `Doplňte dlaždice tu a položky v konfigurátore ${modul} – inak nie je čo porovnať.`
  return `Porovná kusy ${tu.join(', ')} so súčtom riadkov ${tam.join(', ')} v konfigurátore ${modul}. Keď sa líšia, agent a Kontrola pred odoslaním to povedia – riadky sa nemenia.`
}

/** Položky cenníka všetkých zhôd (server ich overí a načíta – v `katalogyDefinicie` nie sú). */
export function polozkyZhod(def: Pick<DefiniciaKonfiguratora, 'zhodyPoctov'>): Uuid[] {
  return [...new Set((def.zhodyPoctov ?? []).flatMap((z) => z.polozky))].sort()
}

// ---------------------------------------------------------------------------------------------------------------
// N5 S-7 – „+ Výrobok z cenníka“ pri cenovom parametri veci s cenou podľa voľby
// ---------------------------------------------------------------------------------------------------------------

/** Súčasti, ktorých cena sa riadi voľbou parametra (mapa voľba → položka cenníka). */
export function sucastiCenyPodlaVolby(dl: Pick<Dlazdica, 'sucasti'>, parameter: Id): Sucast[] {
  return dl.sucasti.filter((s) => s.cena.druh === 'podlaParametra' && s.cena.parameter === parameter)
}

/** Značky, na ktoré sa podmienka súčasti pýta pri parametri (mimo „nie“) – voľba ich dostane, aby súčasť platila. */
function znackyPodmienky(p: PodmienkaVyskytu | null | undefined, parameter: Id, out: Set<string>): void {
  if (!p || 'nie' in p) return
  if ('vsetky' in p) return p.vsetky.forEach((x) => znackyPodmienky(x, parameter, out))
  if ('niektora' in p) return p.niektora.forEach((x) => znackyPodmienky(x, parameter, out))
  if ('znacka' in p && p.parameter === parameter) out.add(p.znacka)
}

/** Podmienka „je voľba …“ nad parametrom doplnená o novú voľbu (mimo „nie“) – súčasť platí aj pri nej. */
function sNovouVolbou(p: PodmienkaVyskytu, parameter: Id, volba: Id): PodmienkaVyskytu {
  if ('nie' in p) return p
  if ('vsetky' in p) return { vsetky: p.vsetky.map((x) => sNovouVolbou(x, parameter, volba)) }
  if ('niektora' in p) return { niektora: p.niektora.map((x) => sNovouVolbou(x, parameter, volba)) }
  if ('je' in p && p.parameter === parameter && !p.je.includes(volba)) return { ...p, je: [...p.je, volba] }
  return p
}

/** Vstup „+ Výrobok z cenníka“: položka, názov voľby a riadky, ktoré ju ocenia. */
export type NovyVyrobok = { katalog: Uuid; nazov: string; sucasti: readonly Id[] }

/**
 * „+ Výrobok z cenníka“ (N5 S-7, zovšeobecnený „+ Podlaha z cenníka“): nová voľba cenového parametra veci s názvom
 * z položky (bez prípony) a mapa voľba → položka vo vybraných súčastiach s cenou podľa voľby. Voľba dostane značky,
 * na ktoré sa podmienky tých súčastí pýtajú („Celá suma za kus“ – značka `kus`), a podmienky „je voľba …“ ju prijmú.
 * Vráti dlaždicu a id voľby, alebo ľudskú vetu, prečo to nejde.
 */
export function pridajVyrobokZCennika(dl: Dlazdica, parameter: Id, v: NovyVyrobok): { dlazdica: Dlazdica; volba: Id } | { chyba: string } {
  const p = dl.parametre.find((x): x is ParameterCeny => x.id === parameter && x.typ === 'cena')
  if (!p) return { chyba: 'Parameter s cenou už v dlaždici nie je – načítajte stránku znova.' }
  const nazov = (v.nazov.trim() || '').slice(0, 120)
  if (!nazov) return { chyba: 'Doplňte názov výrobku – rozpočtár ho uvidí pri voľbe.' }
  if (p.volby.some((x) => x.nazov.trim().toLowerCase() === nazov.toLowerCase())) return { chyba: `Voľba „${nazov}“ už v parametri ${p.nazov} je – zvoľte iný názov.` }
  const riadky = sucastiCenyPodlaVolby(dl, parameter).filter((s) => v.sucasti.includes(s.id))
  if (riadky.length === 0) return { chyba: 'Vyberte aspoň jeden riadok, ktorý výrobok ocení.' }
  const ta = riadky.find((s) => s.cena.druh === 'podlaParametra' && Object.values(s.cena.volby).includes(v.katalog))
  if (ta) return { chyba: `Položku cenníka už ponúka iná voľba v riadku „${ta.nazov}“ – vyberte inú položku.` }
  const znacky = new Set<string>()
  for (const s of riadky) znackyPodmienky(s.podmienka, parameter, znacky)
  const id = idZNazvu(nazov, p.volby.map((x) => x.id), 'v')
  const volba: VolbaCeny = { id, nazov, kratko: null, nazovVRiadku: null, neutralna: false, znacky: [...znacky], katalog: null, rozmer: null }
  const sucasti = dl.sucasti.map((s) => {
    if (!riadky.includes(s) || s.cena.druh !== 'podlaParametra') return s
    const podmienka = s.podmienka ? sNovouVolbou(s.podmienka, parameter, id) : s.podmienka
    return { ...s, cena: { ...s.cena, volby: { ...s.cena.volby, [id]: v.katalog } }, ...(podmienka !== undefined ? { podmienka } : {}) }
  })
  const parametre: Parameter[] = dl.parametre.map((x) => (x.id === p.id ? { ...p, volby: [...p.volby, volba] } : x))
  return { dlazdica: { ...dl, parametre, sucasti }, volba: id }
}

/** Názov voľby z položky cenníka (bez krátkej prípony za čiarkou – ako karta). */
export const nazovVyrobkuZPolozky = nazovKartyZPolozky

// ---------------------------------------------------------------------------------------------------------------
// Čísla pravidiel zo zákazky (Uložiť do Správy)
// ---------------------------------------------------------------------------------------------------------------

/**
 * „Rúry – 1,5 m na 1 m dĺžky trasy“ – číslo pravidla s násobkom parametrom zo zákazky (krat na jednotku parametra);
 * null = súčasť násobok nemá (veta ostáva ako doteraz).
 */
export function textKratZParametra(dl: Pick<Dlazdica, 'parametre' | 'mj'>, s: Pick<Sucast, 'nazov' | 'mj' | 'mnozstvo'>, krat: Cislo): string | null {
  if (s.mnozstvo.druh !== 'hlavne' || s.mnozstvo.zParametra === undefined) return null
  const par = dl.parametre.find((x) => x.id === (s.mnozstvo as PravidloHlavne).zParametra)
  const jednotka = par?.typ === 'cislo' && par.jednotka ? par.jednotka : 'jednotku'
  return `${s.nazov} – ${fcislo(krat, 0, 3)} ${mjL(s.mj ?? dl.mj)} na 1 ${jednotka} (${(par?.nazov ?? 'číslo').toLowerCase()}):`
}

// ---------------------------------------------------------------------------------------------------------------
// Odkazy iných konfigurátorov na dlaždicu (plochy práce, prepojenie, zhoda počtov)
// ---------------------------------------------------------------------------------------------------------------

/**
 * Kde dlaždicu `dlazdica` konfigurátora `kod` používa iný konfigurátor cez polia kola k17 – výrobok na jej plochy
 * („Sanita – výrobok Dlažba“), návrh z nej (prepojenie) alebo odkaz zhody počtov. Prázdne = dá sa odstrániť; inak by
 * iný konfigurátor prestal platiť (naplnenie aj jeho uloženie by zlyhali). Materiál k práci (02) to rieši server
 * varovaním ako doteraz.
 */
export function odkazyZInych(ine: readonly ZdrojDefinicieSpravy[], kod: string, dlazdica: Id): string[] {
  const out: string[] = []
  for (const z of ine) {
    if (z.kod === kod) continue
    for (const { dlazdica: dl } of vsetkyDlazdice(z.definicia)) {
      if (dl.mnozstvo.druh === 'plochyPrace' && dl.mnozstvo.modul === kod && dl.mnozstvo.dlazdica === dlazdica) out.push(`${z.nazov} – výrobok ${dl.nazov}`)
      else if (dl.prepojenie?.modul === kod && dl.prepojenie.dlazdica === dlazdica) out.push(`${z.nazov} – návrh pri ${dl.nazov}`)
    }
    for (const x of z.definicia.zhodyPoctov ?? []) if (x.modul === kod && x.dlazdicaTam === dlazdica) out.push(`${z.nazov} – porovnanie ${x.nazov}`)
  }
  return [...new Set(out)]
}
