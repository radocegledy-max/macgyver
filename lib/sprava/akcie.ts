'use server'

/**
 * Server actions Správy (docs/KONCEPT-2.md §4, §7.2): cenník, import / export cenníka, uloženie položky zákazky do
 * cenníka, cenník modulu pre konfigurátor, dodávatelia, číselníky, nastavenia konfigurátorov, ceny a prirážky, texty
 * ponuky a história zmien.
 *
 * Oprávnenia (lib/data/sprava/pristup.ts): zapisuje iba Admin (výnimka: „Uložiť do cenníka“ smie aj Rozpočtár);
 * cenník, dodávateľov, číselníky a cenník modulu číta Admin aj Rozpočtár; nastavenia konfigurátorov a históriu iba Admin; texty ponuky a poradie dlaždíc každý prihlásený.
 * Každá akcia overí vstup Zod schémou (lib/sprava/vstupy.ts) a vráti `{ ok: true, … }` alebo
 * `{ ok: false, dovod, sprava }` so slovenskou hláškou – nikdy vnútorné detaily. Prehľad: docs/sprava-rozhranie.md.
 */
import { db } from '@/lib/db/klient'
import { z } from '@/lib/zod'
import type { Cislo } from '@/lib/kalkulacia'
import { cislo, d } from '@/lib/kalkulacia/desatinne'
import { formatujCas } from '@/lib/store/texty'
import { HLASKA_VELKY_SUBOR, MAX_SUBOR_B } from '@/lib/subory'
import { HLASKY_OBRAZKA, MAX_OBRAZOK_B, overObrazok } from '@/lib/cennik/obrazok'
import { chyba, type Odpoved } from '@/lib/data/odpovede'
import {
  archivujPolozkyCennikaDb,
  cennikModuluDb,
  detailPolozkyCennikaDb,
  duplikujPolozkuCennikaDb,
  hladajVCennikuDb,
  novaCenaDb,
  poctyCennikaDb,
  presunDoSekcieDb,
  upravPolozkuCennikaDb,
  zalozPolozkuCennikaDb,
  zmazPolozkuCennikaDb,
  zmenCenyOPercentoDb,
  zoznamCennikaDb,
  type KontextZapisu,
} from '@/lib/data/sprava/cennik'
import {
  upravMernuJednotkuDb,
  upravSablonuMiestnostiDb,
  upravSablonuSekcieDb,
  zalozMernuJednotkuDb,
  zalozSablonuMiestnostiDb,
  zalozSablonuSekcieDb,
  zoradMerneJednotkyDb,
  zoradSablonyMiestnostiDb,
  zoradSablonySekciiDb,
  zmazMernuJednotkuDb,
  zmazSablonuMiestnostiDb,
  zmazSablonuSekcieDb,
  zoznamMernychJednotiekDb,
  zoznamSablonMiestnostiDb,
  zoznamSablonSekciiDb,
} from '@/lib/data/sprava/ciselniky'
import {
  detailDodavatelaDb,
  nastavAktivnehoDodavatelaDb,
  upravDodavatelaDb,
  zalozDodavatelaDb,
  zmazDodavatelaDb,
  zoznamDodavatelovDb,
} from '@/lib/data/sprava/dodavatelia'
import { filtreHistorieDb, historiaZmienDb } from '@/lib/data/sprava/historia'
import { cenyAPrirazkyDb, dphCennikaDb, ulozPravidlaCienDb } from '@/lib/data/sprava/ceny'
import { citajSuborCennika, exportCennikaDb, MAX_RIADKOV_IMPORTU, naplanujImport, pouziPlanImportu, vzorImportuCennikaDb } from '@/lib/data/sprava/import'
import { premenujSekciuVDefiniciiDb } from '@/lib/data/sprava/definicie'
import {
  detailKonfiguratoraDb,
  nastaveniaKonfiguratorovDb,
  upravNastavenieKonfiguratoraDb,
  zobrazenieKonfiguratorovDb,
  zoradKonfiguratoryDb,
} from '@/lib/data/sprava/konfiguratory'
import { nastavObrazokPolozkyDb, ulozObrazokCennikaDb } from '@/lib/data/sprava/obrazky'
import { casDavkyDb, rozpracovaneZakazkyDb, TVAR_DAVKY, vratDavkuCennikaDb } from '@/lib/data/sprava/vratenie'
import { citanieAdmina, citaniePrihlaseneho, citanieSpravy, zapisSpravy, zapisZKonfiguratora } from '@/lib/data/sprava/pristup'
import { OdkazNeulozeny, ulozDoCennikaDb } from '@/lib/data/sprava/zakazka'
import {
  bezneVymeryDb,
  detailZostavyDb,
  duplikujZostavuDb,
  upravZostavuDb,
  zalozZostavuDb,
  zmazZostavuDb,
  zoradZostavyDb,
  zoznamZostavDb,
} from '@/lib/data/sprava/zostavy'
import type {
  CennikModulu,
  CenyAPrirazky,
  DetailDodavatela,
  DetailKonfiguratora,
  DetailPolozkyCennika,
  Dodavatel,
  DphCennika,
  FiltreHistorie,
  MernaJednotka,
  NahladImportuCennika,
  NastaveniaKonfiguratorov,
  PolozkaCennika,
  PravidlaCien,
  PoctyCennika,
  PolozkaKonfiguratora,
  RozpracovanaZakazka,
  SablonaMiestnosti,
  SablonaSekcie,
  Strana,
  SuborNaStiahnutie,
  VysledokHromadnejAkcie,
  VysledokImportuCennika,
  VysledokUlozeniaDoCennika,
  VysledokVrateniaCennika,
  ZaznamHistorie,
  ZobrazenieKonfiguratora,
  Zostava,
  ZostavyKonfiguratora,
} from './typy'
import {
  archivaciaSchema,
  dodavatelSchema,
  filterCennikaSchema,
  filterDodavatelovSchema,
  filterHistorieSchema,
  filterPoctovSchema,
  idSpravySchema,
  mernaJednotkaSchema,
  modulKodSchema,
  novaCenaSchema,
  polozkaCennikaSchema,
  poradieSchema,
  pravidlaCienSchema,
  presunDoSekcieSchema,
  poleChybySpravy,
  prvaChybaSpravy,
  sablonaMiestnostiSchema,
  sablonaSekcieSchema,
  ulozDoCennikaSchema,
  zmenaCienSchema,
  zmenyDodavatelaSchema,
  zmenyKonfiguratoraSchema,
  zmenyMernejJednotkySchema,
  zmenyPolozkyCennikaSchema,
  zmenySablonyMiestnostiSchema,
  zmenySablonySekcieSchema,
  zmenyZostavySchema,
  zostavaSchema,
  datumZTextu,
  type VstupDodavatela,
  type VstupFiltraCennika,
  type VstupFiltraDodavatelov,
  type VstupFiltraHistorie,
  type VstupFiltraPoctov,
  type VstupNovejCeny,
  type VstupPolozkyCennika,
  type VstupPravidielCien,
  type VstupUlozeniaDoCennika,
  type VstupZmenyCien,
  type VstupZmienDodavatela,
  type VstupZmienKonfiguratora,
  type VstupZmienPolozkyCennika,
  type VstupZmienZostavy,
  type VstupZostavy,
} from './vstupy'

const kontext = (ktoId: string, operacia: string): KontextZapisu => ({ ktoId, zdroj: 'rucne', operacia })
const NEEXISTUJE = chyba('neexistuje', 'Záznam neexistuje – načítajte stránku znova.')
const platnaVerzia = (v: unknown): v is number | undefined => v === undefined || (typeof v === 'number' && Number.isInteger(v) && v > 0)
const ZLA_VERZIA = chyba('neplatne', 'Neplatná verzia záznamu. Načítajte stránku znova.')
/** Neplatný vstup: prvá hláška Zod schémy a pole, ku ktorému patrí (obrazovka ju ukáže pri ňom). */
const chybaVstupu = (e: z.ZodError) => chyba('neplatne', prvaChybaSpravy(e), { pole: poleChybySpravy(e) })

async function detailAleboChyba(id: string): Promise<Odpoved<{ polozka: DetailPolozkyCennika }>> {
  const polozka = await detailPolozkyCennikaDb(db(), id)
  return polozka ? { ok: true, polozka } : NEEXISTUJE
}

// ---------------------------------------------------------------------------------------------------------------
// Cenník
// ---------------------------------------------------------------------------------------------------------------

/** Zoznam cenníka s filtrami a stránkovaním (Admin, Rozpočtár). */
export async function zoznamCennika(filter: VstupFiltraCennika = {}): Promise<Odpoved<Strana<PolozkaCennika>>> {
  return citanieSpravy('zoznamCennika', async () => {
    const f = filterCennikaSchema.safeParse(filter)
    if (!f.success) return chybaVstupu(f.error)
    return { ok: true, ...(await db().transaction((tx) => zoznamCennikaDb(tx, f.data), { isolationLevel: 'repeatable read', accessMode: 'read only' })) }
  })
}

/**
 * Počty pri filtroch obrazovky Cenník (každá hodnota filtra pri ostatných zvolených), súhrn a kódy väzieb – jedným
 * ľahkým dotazom bez cien a histórie. `modul` = iba cenník jedného konfigurátora (nastavenia konfigurátora) –
 * Admin, Rozpočtár.
 */
export async function poctyCennika(filter: VstupFiltraPoctov = {}, moznosti: { modul?: string } = {}): Promise<Odpoved<{ pocty: PoctyCennika }>> {
  return citanieSpravy('poctyCennika', async () => {
    const f = filterPoctovSchema.safeParse(filter)
    if (!f.success) return chybaVstupu(f.error)
    if (moznosti.modul !== undefined && !modulKodSchema.safeParse(moznosti.modul).success) return chyba('neexistuje', 'Konfigurátor neexistuje.')
    const pocty = await db().transaction((tx) => poctyCennikaDb(tx, f.data, moznosti.modul ? { modul: moznosti.modul } : {}), {
      isolationLevel: 'repeatable read',
      accessMode: 'read only',
    })
    return { ok: true, pocty }
  })
}

/** Detail položky cenníka s históriou cien a zákazkami, ktoré ju používajú (Admin, Rozpočtár). */
export async function detailPolozkyCennika(id: string): Promise<Odpoved<{ polozka: DetailPolozkyCennika }>> {
  return citanieSpravy('detailPolozkyCennika', async () => (idSpravySchema.safeParse(id).success ? detailAleboChyba(id) : NEEXISTUJE))
}

/** Založí položku cenníka (voliteľne s prvou cenou) – Admin. */
export async function zalozPolozkuCennika(vstup: VstupPolozkyCennika): Promise<Odpoved<{ polozka: DetailPolozkyCennika }>> {
  return zapisSpravy('zalozPolozkuCennika', async (admin) => {
    const v = polozkaCennikaSchema.safeParse(vstup)
    if (!v.success) return chybaVstupu(v.error)
    const id = await db().transaction((tx) => zalozPolozkuCennikaDb(tx, v.data, kontext(admin.id, 'cennik.zaloz')))
    return detailAleboChyba(id)
  })
}

/**
 * Úprava položky cenníka (iba zmenené polia; `ocakavanaVerzia` = verzia riadku pre súbežnú úpravu) – Admin. `davka` =
 * na „Vrátiť“ (`vratZmenuCennika`, kolo k23 b-B4).
 */
export async function upravPolozkuCennika(id: string, zmeny: VstupZmienPolozkyCennika, ocakavanaVerzia?: number): Promise<Odpoved<{ polozka: DetailPolozkyCennika; davka?: string }>> {
  return zapisSpravy('upravPolozkuCennika', async (admin) => {
    if (!idSpravySchema.safeParse(id).success) return NEEXISTUJE
    if (!platnaVerzia(ocakavanaVerzia)) return ZLA_VERZIA
    const v = zmenyPolozkyCennikaSchema.safeParse(zmeny)
    if (!v.success) return chybaVstupu(v.error)
    const davka = await db().transaction(async (tx) => {
      await upravPolozkuCennikaDb(tx, id, v.data, kontext(admin.id, 'cennik.uprav'), ocakavanaVerzia)
      return casDavkyDb(tx)
    })
    const detail = await detailAleboChyba(id)
    return detail.ok ? { ...detail, davka } : detail
  })
}

/** Archivuje (`archivovat = true`) alebo obnoví položky cenníka – Admin. */
export async function archivujPolozkyCennika(ids: string[], archivovat = true): Promise<Odpoved<VysledokHromadnejAkcie>> {
  return zapisSpravy('archivujPolozkyCennika', async (admin) => {
    const v = archivaciaSchema.safeParse({ ids, archivovat })
    if (!v.success) return chybaVstupu(v.error)
    const k = kontext(admin.id, archivovat ? 'cennik.archivuj' : 'cennik.obnov')
    return { ok: true, ...(await db().transaction((tx) => archivujPolozkyCennikaDb(tx, v.data.ids, v.data.archivovat, k))) }
  })
}

/**
 * Zmaže položku cenníka, ktorú nepoužíva žiadna zákazka (aj s históriou cien); použitá → `neplatne` (archivujte ju)
 * – Admin.
 */
export async function zmazPolozkuCennika(id: string, ocakavanaVerzia?: number): Promise<Odpoved> {
  return zapisSpravy('zmazPolozkuCennika', async (admin) => {
    if (!idSpravySchema.safeParse(id).success) return NEEXISTUJE
    if (!platnaVerzia(ocakavanaVerzia)) return ZLA_VERZIA
    await db().transaction((tx) => zmazPolozkuCennikaDb(tx, id, kontext(admin.id, 'cennik.zmaz'), ocakavanaVerzia))
    return { ok: true }
  })
}

/** Kópia položky cenníka („… (kópia)“, bez kódu) s aktuálnou cenou platnou od dnes – Admin. */
export async function duplikujPolozkuCennika(id: string): Promise<Odpoved<{ polozka: DetailPolozkyCennika }>> {
  return zapisSpravy('duplikujPolozkuCennika', async (admin) => {
    if (!idSpravySchema.safeParse(id).success) return NEEXISTUJE
    const nova = await db().transaction((tx) => duplikujPolozkuCennikaDb(tx, id, kontext(admin.id, 'cennik.duplikuj')))
    return detailAleboChyba(nova)
  })
}

/**
 * Obrázok položky cenníka (formulár: `id` položky, `obrazok` = súbor, `verzia` = verzia riadku, ktorú obrazovka
 * zobrazila). Prehliadač ho pred odoslaním zmenší; server typ (JPEG, PNG, WebP) určí z obsahu, overí veľkosť do 1 MB
 * a rozmery z hlavičky a uloží ho podľa obsahu. Nahradí doterajší obrázok položky – Admin.
 */
export async function nahrajObrazokPolozky(formular: FormData): Promise<Odpoved<{ polozka: DetailPolozkyCennika }>> {
  return zapisSpravy('nahrajObrazokPolozky', async (admin) => {
    const id = formular.get('id')
    if (typeof id !== 'string' || !idSpravySchema.safeParse(id).success) return NEEXISTUJE
    const textVerzie = formular.get('verzia')
    const verzia = textVerzie === null || textVerzie === '' ? undefined : Number(textVerzie)
    if (!platnaVerzia(verzia)) return ZLA_VERZIA
    const subor = formular.get('obrazok')
    if (!(subor instanceof Blob) || subor.size === 0) return chyba('neplatne', HLASKY_OBRAZKA.prazdny, { pole: 'obrazok' })
    if (subor.size > MAX_OBRAZOK_B) return chyba('neplatne', HLASKY_OBRAZKA.velky, { pole: 'obrazok' })
    const data = Buffer.from(await subor.arrayBuffer())
    const o = overObrazok(data)
    if (!o.ok) return chyba('neplatne', o.sprava, { pole: 'obrazok' })
    await db().transaction(async (tx) => {
      const obrazokId = await ulozObrazokCennikaDb(tx, { typ: o.typ, data, sirka: o.sirka, vyska: o.vyska })
      await nastavObrazokPolozkyDb(tx, id, obrazokId, kontext(admin.id, 'cennik.obrazok'), verzia)
    })
    return detailAleboChyba(id)
  })
}

/** Odstráni obrázok položky cenníka (v sklade ostane, kým ho nezmaže upratovanie, ak ho nemá iná položka) – Admin. */
export async function odstranObrazokPolozky(id: string, ocakavanaVerzia?: number): Promise<Odpoved<{ polozka: DetailPolozkyCennika }>> {
  return zapisSpravy('odstranObrazokPolozky', async (admin) => {
    if (!idSpravySchema.safeParse(id).success) return NEEXISTUJE
    if (!platnaVerzia(ocakavanaVerzia)) return ZLA_VERZIA
    await db().transaction((tx) => nastavObrazokPolozkyDb(tx, id, null, kontext(admin.id, 'cennik.obrazok'), ocakavanaVerzia))
    return detailAleboChyba(id)
  })
}

/**
 * Nová cena položky s dátumom platnosti (zdroj „ručne“; história sa neprepisuje) – Admin. `davka` = na „Vrátiť“
 * (`vratZmenuCennika`), `zakazky` = rozpracované zákazky s položkou (kolo k23 b-B4).
 */
export async function novaCenaPolozky(id: string, cena: VstupNovejCeny): Promise<Odpoved<{ polozka: DetailPolozkyCennika; davka?: string; zakazky?: RozpracovanaZakazka[] }>> {
  return zapisSpravy('novaCenaPolozky', async (admin) => {
    if (!idSpravySchema.safeParse(id).success) return NEEXISTUJE
    const v = novaCenaSchema.safeParse(cena)
    if (!v.success) return chybaVstupu(v.error)
    const { davka, zakazky } = await db().transaction(async (tx) => {
      await novaCenaDb(tx, id, v.data, kontext(admin.id, 'cennik.cena'))
      return { davka: await casDavkyDb(tx), zakazky: await rozpracovaneZakazkyDb(tx, [id]) }
    })
    const detail = await detailAleboChyba(id)
    return detail.ok ? { ...detail, davka, zakazky } : detail
  })
}

/**
 * „Vrátiť“ zmenu cenníka (uloženie ceny, prirážky, import) – `davka` z odpovede tej akcie (kolo k23 b-B4): ceny dávky
 * sa zmažú, polia a nové položky sa vrátia (lib/data/sprava/vratenie.ts). Vráti iba zmeny toho istého admina – Admin.
 */
export async function vratZmenuCennika(davka: string): Promise<Odpoved<VysledokVrateniaCennika>> {
  return zapisSpravy('vratZmenuCennika', async (admin) => {
    if (typeof davka !== 'string' || !TVAR_DAVKY.test(davka)) return chyba('neplatne', 'Zmenu sa nepodarilo nájsť – načítajte stránku znova.')
    return { ok: true, ...(await db().transaction((tx) => vratDavkuCennikaDb(tx, davka, { ...kontext(admin.id, 'cennik.vratit'), ktoId: admin.id }))) }
  })
}

/** Hromadná zmena cien o percento pre vybrané položky (nové cenové záznamy) – Admin. */
export async function zmenCenyOPercento(vstup: VstupZmenyCien): Promise<Odpoved<VysledokHromadnejAkcie>> {
  return zapisSpravy('zmenCenyOPercento', async (admin) => {
    const v = zmenaCienSchema.safeParse(vstup)
    if (!v.success) return chybaVstupu(v.error)
    let platnostOd: string | null = null
    if (v.data.platnostOd?.trim()) {
      platnostOd = datumZTextu(v.data.platnostOd)
      if (!platnostOd) return chyba('neplatne', 'Dátum platnosti zadajte v tvare D. M. RRRR, napríklad 1. 12. 2026.', { pole: 'platnostOd' })
    }
    const vysledok = await db().transaction((tx) =>
      zmenCenyOPercentoDb(tx, v.data.ids, v.data.percento, { platnostOd, zdrojPopis: v.data.zdrojPopis ?? '' }, kontext(admin.id, 'cennik.zmenaCien')),
    )
    return { ok: true, ...vysledok }
  })
}

/** Presun vybraných položiek do sekcie (názov; '' = nezaradené) – Admin. */
export async function presunDoSekcie(ids: string[], sekcia: string): Promise<Odpoved<VysledokHromadnejAkcie>> {
  return zapisSpravy('presunDoSekcie', async (admin) => {
    const v = presunDoSekcieSchema.safeParse({ ids, sekcia })
    if (!v.success) return chybaVstupu(v.error)
    return { ok: true, ...(await db().transaction((tx) => presunDoSekcieDb(tx, v.data.ids, v.data.sekcia, kontext(admin.id, 'cennik.presun')))) }
  })
}

// ---------------------------------------------------------------------------------------------------------------
// Import a export cenníka
// ---------------------------------------------------------------------------------------------------------------

async function suborCennika(formular: FormData): Promise<{ data: Uint8Array; nazov: string } | string> {
  const subor = formular.get('subor')
  if (!(subor instanceof Blob) || subor.size === 0) return 'Vyberte súbor cenníka (.xlsx alebo .csv).'
  if (subor.size > MAX_SUBOR_B) return HLASKA_VELKY_SUBOR
  const nazov = subor instanceof File ? subor.name : 'cennik.xlsx'
  if (!/\.(xlsx|csv)$/i.test(nazov)) return 'Súbor musí byť Excel (.xlsx) alebo CSV (.csv).'
  return { data: new Uint8Array(await subor.arrayBuffer()), nazov }
}

/** Voľba „Ceny v súbore sú s DPH“ z formulára importu (`sDph` = „1“); chýba = bez DPH ako doteraz (kolo k25 R1). */
const sDphImportu = (formular: FormData): boolean => formular.get('sDph') === '1'

/**
 * Náhľad importu cenníka (formulár: `subor` .xlsx / .csv, voliteľne `sDph` = „1“ – ceny v súbore sú s DPH): nové,
 * zmenené s rozdielom, bez zmeny, chybné. Nič neuloží – Admin.
 */
export async function nahladImportuCennika(formular: FormData): Promise<Odpoved<{ nahlad: NahladImportuCennika }>> {
  return zapisSpravy('nahladImportuCennika', async () => {
    const subor = await suborCennika(formular)
    if (typeof subor === 'string') return chyba('neplatne', subor)
    const tabulka = await citajSuborCennika(subor.data, subor.nazov)
    const plan = await db().transaction((tx) => naplanujImport(tx, tabulka, undefined, { sDph: sDphImportu(formular) }), { isolationLevel: 'repeatable read', accessMode: 'read only' })
    return { ok: true, nahlad: { nazovSuboru: subor.nazov, ...plan.nahlad, odtlacok: plan.odtlacok } }
  })
}

/** Riadky súboru, pri ktorých Admin v náhľade zvolil „Premenovať“ (kolo k21 B9). */
const riadkyPremenovaniaSchema = z.array(z.number().int().positive()).max(MAX_RIADKOV_IMPORTU)

/**
 * Použije import cenníka (ten istý súbor a voľba `sDph` ako v náhľade + `odtlacok` z náhľadu) v jednej transakcii. Ak sa cenník
 * od náhľadu zmenil, odmietne (`konflikt`) – treba nový náhľad. Chybné riadky sa preskočia – Admin. `premenovat` =
 * riadky ponúknutých premenovaní, ktoré Admin zvolil (bez voľby nová položka ako doteraz – kolo k21 B9).
 */
export async function pouziImportCennika(formular: FormData, odtlacok: string, premenovat: number[] = []): Promise<Odpoved<VysledokImportuCennika>> {
  return zapisSpravy('pouziImportCennika', async (admin) => {
    const riadky = riadkyPremenovaniaSchema.safeParse(premenovat)
    if (!riadky.success) return chyba('neplatne', 'Neplatný výber premenovaní. Pozrite si náhľad importu znova.')
    const subor = await suborCennika(formular)
    if (typeof subor === 'string') return chyba('neplatne', subor)
    const tabulka = await citajSuborCennika(subor.data, subor.nazov)
    return db().transaction(async (tx) => {
      const plan = await naplanujImport(tx, tabulka, undefined, { sDph: sDphImportu(formular) })
      const zmena = chyba('konflikt', 'Cenník alebo súbor sa od náhľadu zmenil. Pozrite si náhľad importu znova.')
      if (plan.odtlacok !== odtlacok) return zmena
      const zvolene = new Set(riadky.data)
      if ([...zvolene].some((r) => !plan.premenovania.some((x) => x.riadok === r))) return zmena
      return { ok: true as const, ...(await pouziPlanImportu(tx, plan, subor.nazov, admin.id, zvolene)) }
    })
  })
}

/** Export cenníka podľa filtra (všetky strany) do XLSX alebo CSV ako base64 – Admin, Rozpočtár. */
export async function exportCennika(format: 'xlsx' | 'csv', filter: VstupFiltraCennika = {}): Promise<Odpoved<{ subor: SuborNaStiahnutie }>> {
  return citanieSpravy('exportCennika', async () => {
    if (format !== 'xlsx' && format !== 'csv') return chyba('neplatne', 'Formát exportu je xlsx alebo csv.')
    const f = filterCennikaSchema.safeParse(filter)
    if (!f.success) return chybaVstupu(f.error)
    return { ok: true, subor: await db().transaction((tx) => exportCennikaDb(tx, format, f.data), { isolationLevel: 'repeatable read', accessMode: 'read only' }) }
  })
}

/**
 * Vzor importu cenníka (XLSX): hlavička podľa formátu importu a dva ukážkové riadky, ktoré sa dajú hneď naimportovať
 * – Admin, Rozpočtár (ako export).
 */
export async function vzorImportuCennika(): Promise<Odpoved<{ subor: SuborNaStiahnutie }>> {
  return citanieSpravy('vzorImportuCennika', async () => ({
    ok: true,
    subor: await db().transaction((tx) => vzorImportuCennikaDb(tx), { isolationLevel: 'repeatable read', accessMode: 'read only' }),
  }))
}

// ---------------------------------------------------------------------------------------------------------------
// Konfigurátor
// ---------------------------------------------------------------------------------------------------------------

/**
 * „Uložiť do cenníka“ z položky zákazky: nová položka cenníka s cenou, alebo nová cena existujúcej (zdroj
 * `zakazka`). Odkaz `katalogPolozkaId` do položky zákazky: so `zapisatOdkaz` ho uloží server v tej istej transakcii
 * (dávka, kontrola verzie riadku), inak vráti operáciu na `obchod.vykonaj` – Admin aj Rozpočtár (ostatná správa
 * cenníka iba Admin).
 */
export async function ulozDoCennika(vstup: VstupUlozeniaDoCennika): Promise<Odpoved<VysledokUlozeniaDoCennika>> {
  return zapisZKonfiguratora<VysledokUlozeniaDoCennika>(
    'ulozDoCennika',
    async (pouzivatel) => {
      const v = ulozDoCennikaSchema.safeParse(vstup)
      if (!v.success) return chybaVstupu(v.error)
      return { ok: true, ...(await db().transaction((tx) => ulozDoCennikaDb(tx, v.data, pouzivatel.id))) }
    },
    {
      prelozit: (e) => {
        if (!(e instanceof OdkazNeulozeny)) return null
        const u = e.vysledok
        if (u.ok) return null
        if (u.dovod === 'konflikt') return chyba('konflikt', `Položku medzitým zmenil ${u.kto} (${formatujCas(u.kedy)}). Načítajte rozpočet znova.`, { konflikt: 'subezna' })
        // „neprihlaseny“ vracia iba server action uloženia (kolo k24 a-A3) – tu je to všeobecná chyba
        return chyba(u.dovod === 'neprihlaseny' ? 'chyba' : u.dovod, u.sprava)
      },
    },
  )
}

/**
 * Cenník modulu pre konfigurátor jedným volaním: sekcie (šablóna + mimo šablóny + nezaradené) s položkami, aktuálnou
 * cenou, dodávateľom a údajmi. `prirazka` = prirážka modulu zákazky (podiel, napr. „0.2“) pre predaj / MJ – Admin,
 * Rozpočtár.
 */
export async function cennikModulu(modulKod: string, moznosti: { prirazka?: Cislo } = {}): Promise<Odpoved<CennikModulu>> {
  return citanieSpravy('cennikModulu', async () => {
    if (!modulKodSchema.safeParse(modulKod).success) return chyba('neexistuje', 'Konfigurátor neexistuje.')
    const prirazka = moznosti.prirazka === undefined ? undefined : podielAkoText(moznosti.prirazka)
    if (prirazka === null) return chyba('neplatne', 'Prirážka modulu nie je platné číslo.')
    return { ok: true, ...(await db().transaction((tx) => cennikModuluDb(tx, modulKod, { prirazka }), { isolationLevel: 'repeatable read', accessMode: 'read only' })) }
  })
}

/** Prirážka od volajúceho ako podiel („0.2“ = 20 %, 0 až 100) v kanonickom tvare; neplatná → null. */
function podielAkoText(x: unknown): Cislo | null {
  if (typeof x !== 'string' || !/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(x)) return null
  return d(x).gt(100) ? null : cislo(d(x))
}

/** Našepkávanie z cenníka celej firmy (vlastná položka): položky modulu `modulKod` prvé – Admin, Rozpočtár. */
export async function hladajVCenniku(
  dotaz: string,
  moznosti: { modulKod?: string; limit?: number; prirazka?: Cislo } = {},
): Promise<Odpoved<{ polozky: PolozkaKonfiguratora[] }>> {
  return citanieSpravy('hladajVCenniku', async () => {
    if (typeof dotaz !== 'string' || dotaz.length > 200) return chyba('neplatne', 'Hľadaný text je príliš dlhý.')
    if (moznosti.modulKod !== undefined && !modulKodSchema.safeParse(moznosti.modulKod).success) return chyba('neexistuje', 'Konfigurátor neexistuje.')
    const prirazka = moznosti.prirazka === undefined ? undefined : podielAkoText(moznosti.prirazka)
    if (prirazka === null) return chyba('neplatne', 'Prirážka modulu nie je platné číslo.')
    const limit = typeof moznosti.limit === 'number' && Number.isInteger(moznosti.limit) ? moznosti.limit : undefined
    return { ok: true, polozky: await hladajVCennikuDb(db(), dotaz, { modulKod: moznosti.modulKod, limit, prirazka }) }
  })
}

// ---------------------------------------------------------------------------------------------------------------
// Dodávatelia
// ---------------------------------------------------------------------------------------------------------------

async function dodavatelAleboChyba(id: string): Promise<Odpoved<{ dodavatel: DetailDodavatela }>> {
  const d = await detailDodavatelaDb(db(), id)
  return d ? { ok: true, dodavatel: d } : NEEXISTUJE
}

/** Dodávatelia s počtom položiek cenníka (filter stavu a hľadanie) – Admin, Rozpočtár. */
export async function zoznamDodavatelov(filter: VstupFiltraDodavatelov = {}): Promise<Odpoved<{ dodavatelia: Dodavatel[] }>> {
  return citanieSpravy('zoznamDodavatelov', async () => {
    const f = filterDodavatelovSchema.safeParse(filter)
    if (!f.success) return chybaVstupu(f.error)
    return { ok: true, dodavatelia: await zoznamDodavatelovDb(db(), f.data) }
  })
}

/** Detail dodávateľa so zoznamom jeho položiek cenníka – Admin, Rozpočtár. */
export async function detailDodavatela(id: string): Promise<Odpoved<{ dodavatel: DetailDodavatela }>> {
  return citanieSpravy('detailDodavatela', async () => (idSpravySchema.safeParse(id).success ? dodavatelAleboChyba(id) : NEEXISTUJE))
}

export async function zalozDodavatela(vstup: VstupDodavatela): Promise<Odpoved<{ dodavatel: DetailDodavatela }>> {
  return zapisSpravy('zalozDodavatela', async (admin) => {
    const v = dodavatelSchema.safeParse(vstup)
    if (!v.success) return chybaVstupu(v.error)
    const id = await db().transaction((tx) => zalozDodavatelaDb(tx, v.data, kontext(admin.id, 'dodavatel.zaloz')))
    return dodavatelAleboChyba(id)
  })
}

export async function upravDodavatela(id: string, zmeny: VstupZmienDodavatela, ocakavanaVerzia?: number): Promise<Odpoved<{ dodavatel: DetailDodavatela }>> {
  return zapisSpravy('upravDodavatela', async (admin) => {
    if (!idSpravySchema.safeParse(id).success) return NEEXISTUJE
    if (!platnaVerzia(ocakavanaVerzia)) return ZLA_VERZIA
    const v = zmenyDodavatelaSchema.safeParse(zmeny)
    if (!v.success) return chybaVstupu(v.error)
    await db().transaction((tx) => upravDodavatelaDb(tx, id, v.data, kontext(admin.id, 'dodavatel.uprav'), ocakavanaVerzia))
    return dodavatelAleboChyba(id)
  })
}

/**
 * Deaktivuje (`aktivny = false`) alebo znova aktivuje dodávateľa; `ocakavanaVerzia` = verzia riadku pre súbežnú
 * úpravu – Admin.
 */
export async function nastavAktivnehoDodavatela(id: string, aktivny: boolean, ocakavanaVerzia?: number): Promise<Odpoved<{ dodavatel: DetailDodavatela }>> {
  return zapisSpravy('nastavAktivnehoDodavatela', async (admin) => {
    if (!idSpravySchema.safeParse(id).success || typeof aktivny !== 'boolean') return NEEXISTUJE
    if (!platnaVerzia(ocakavanaVerzia)) return ZLA_VERZIA
    const k = kontext(admin.id, aktivny ? 'dodavatel.aktivuj' : 'dodavatel.deaktivuj')
    await db().transaction((tx) => nastavAktivnehoDodavatelaDb(tx, id, aktivny, k, ocakavanaVerzia))
    return dodavatelAleboChyba(id)
  })
}

/** Zmaže dodávateľa bez položiek cenníka (s položkami → `neplatne`) – Admin. */
export async function zmazDodavatela(id: string): Promise<Odpoved> {
  return zapisSpravy('zmazDodavatela', async (admin) => {
    if (!idSpravySchema.safeParse(id).success) return NEEXISTUJE
    await db().transaction((tx) => zmazDodavatelaDb(tx, id, kontext(admin.id, 'dodavatel.zmaz')))
    return { ok: true }
  })
}

// ---------------------------------------------------------------------------------------------------------------
// Číselníky
// ---------------------------------------------------------------------------------------------------------------

const jednotky = async () => ({ ok: true as const, jednotky: await zoznamMernychJednotiekDb(db()) })

/** Merné jednotky (všetky alebo iba aktívne) – Admin, Rozpočtár. */
export async function zoznamMernychJednotiek(moznosti: { ibaAktivne?: boolean } = {}): Promise<Odpoved<{ jednotky: MernaJednotka[] }>> {
  return citanieSpravy('zoznamMernychJednotiek', async () => ({ ok: true, jednotky: await zoznamMernychJednotiekDb(db(), { ibaAktivne: moznosti.ibaAktivne === true }) }))
}

export async function zalozMernuJednotku(vstup: { znacka: string; nazov?: string }): Promise<Odpoved<{ jednotky: MernaJednotka[] }>> {
  return zapisSpravy('zalozMernuJednotku', async (admin) => {
    const v = mernaJednotkaSchema.safeParse(vstup)
    if (!v.success) return chybaVstupu(v.error)
    await db().transaction((tx) => zalozMernuJednotkuDb(tx, v.data, kontext(admin.id, 'mj.zaloz')))
    return jednotky()
  })
}

/** Úprava názvu alebo aktívnosti MJ (značka sa nemení) – Admin. */
export async function upravMernuJednotku(znacka: string, zmeny: { nazov?: string; aktivna?: boolean }, ocakavanaVerzia?: number): Promise<Odpoved<{ jednotky: MernaJednotka[] }>> {
  return zapisSpravy('upravMernuJednotku', async (admin) => {
    if (typeof znacka !== 'string' || znacka === '' || znacka.length > 20) return NEEXISTUJE
    if (!platnaVerzia(ocakavanaVerzia)) return ZLA_VERZIA
    const v = zmenyMernejJednotkySchema.safeParse(zmeny)
    if (!v.success) return chybaVstupu(v.error)
    await db().transaction((tx) => upravMernuJednotkuDb(tx, znacka, v.data, kontext(admin.id, 'mj.uprav'), ocakavanaVerzia))
    return jednotky()
  })
}

/** Zmaže MJ, ktorú nepoužíva cenník ani zákazka; použitá → `neplatne` (deaktivujte ju) – Admin. */
export async function zmazMernuJednotku(znacka: string, ocakavanaVerzia?: number): Promise<Odpoved<{ jednotky: MernaJednotka[] }>> {
  return zapisSpravy('zmazMernuJednotku', async (admin) => {
    if (typeof znacka !== 'string' || znacka === '' || znacka.length > 20) return NEEXISTUJE
    if (!platnaVerzia(ocakavanaVerzia)) return ZLA_VERZIA
    await db().transaction((tx) => zmazMernuJednotkuDb(tx, znacka, kontext(admin.id, 'mj.zmaz'), ocakavanaVerzia))
    return jednotky()
  })
}

/** Nové poradie MJ (zoznam značiek; neuvedené za nimi) – Admin. */
export async function zoradMerneJednotky(znacky: string[]): Promise<Odpoved<{ jednotky: MernaJednotka[] }>> {
  return zapisSpravy('zoradMerneJednotky', async (admin) => {
    const v = poradieSchema.safeParse(znacky)
    if (!v.success) return chybaVstupu(v.error)
    await db().transaction((tx) => zoradMerneJednotkyDb(tx, v.data, kontext(admin.id, 'mj.zorad')))
    return jednotky()
  })
}

/** Šablóny sekcií konfigurátorov (všetkých alebo jedného modulu) s počtom položiek cenníka – Admin, Rozpočtár. */
export async function zoznamSablonSekcii(modulKod?: string): Promise<Odpoved<{ sablony: SablonaSekcie[] }>> {
  return citanieSpravy('zoznamSablonSekcii', async () => {
    if (modulKod !== undefined && !modulKodSchema.safeParse(modulKod).success) return chyba('neexistuje', 'Konfigurátor neexistuje.')
    return { ok: true, sablony: await zoznamSablonSekciiDb(db(), modulKod) }
  })
}

export async function zalozSablonuSekcie(vstup: { modulKod: string; nazov: string }): Promise<Odpoved<{ sablony: SablonaSekcie[] }>> {
  return zapisSpravy('zalozSablonuSekcie', async (admin) => {
    const v = sablonaSekcieSchema.safeParse(vstup)
    if (!v.success) return chybaVstupu(v.error)
    await db().transaction((tx) => zalozSablonuSekcieDb(tx, v.data, kontext(admin.id, 'sablonaSekcie.zaloz')))
    return { ok: true, sablony: await zoznamSablonSekciiDb(db(), v.data.modulKod) }
  })
}

/**
 * Premenovanie (premenuje aj sekciu položiek cenníka modulu a krokov, dlaždíc a súčastí aktívnej definície
 * konfigurátora – nová revízia ako pri inej úprave definície, kolo k23 b-A2) alebo (de)aktivácia šablóny sekcie –
 * Admin. `kroky` = kroky definície, v ktorých sa sekcia premenovala.
 */
export async function upravSablonuSekcie(
  id: string,
  zmeny: { nazov?: string; aktivna?: boolean },
  ocakavanaVerzia?: number,
): Promise<Odpoved<{ sablony: SablonaSekcie[]; premenovanePolozky: number; kroky: string[] }>> {
  return zapisSpravy('upravSablonuSekcie', async (admin) => {
    if (!idSpravySchema.safeParse(id).success) return NEEXISTUJE
    if (!platnaVerzia(ocakavanaVerzia)) return ZLA_VERZIA
    const v = zmenySablonySekcieSchema.safeParse(zmeny)
    if (!v.success) return chybaVstupu(v.error)
    const { premenovanePolozky, kroky } = await db().transaction(async (tx) => {
      const k = kontext(admin.id, 'sablonaSekcie.uprav')
      const u = await upravSablonuSekcieDb(tx, id, v.data, k, ocakavanaVerzia)
      const vDefinicii = u.premenovanie ? await premenujSekciuVDefiniciiDb(tx, u.premenovanie.modulKod, u.premenovanie.stara, u.premenovanie.nova, kontext(admin.id, 'definicia.uloz')) : null
      return { premenovanePolozky: u.premenovanePolozky, kroky: vDefinicii?.kroky ?? [] }
    })
    const sablony = await zoznamSablonSekciiDb(db())
    const modul = sablony.find((s) => s.id === id)?.modulKod
    return { ok: true, sablony: sablony.filter((s) => s.modulKod === modul), premenovanePolozky, kroky }
  })
}

/**
 * Zmaže krok (sekciu šablóny) bez položiek cenníka; sekcie existujúcich zákaziek ostávajú. S položkami → `neplatne`
 * – Admin.
 */
export async function zmazSablonuSekcie(id: string, ocakavanaVerzia?: number): Promise<Odpoved<{ sablony: SablonaSekcie[] }>> {
  return zapisSpravy('zmazSablonuSekcie', async (admin) => {
    if (!idSpravySchema.safeParse(id).success) return NEEXISTUJE
    if (!platnaVerzia(ocakavanaVerzia)) return ZLA_VERZIA
    const modul = await db().transaction((tx) => zmazSablonuSekcieDb(tx, id, kontext(admin.id, 'sablonaSekcie.zmaz'), ocakavanaVerzia))
    return { ok: true, sablony: await zoznamSablonSekciiDb(db(), modul) }
  })
}

/** Nové poradie šablón sekcií modulu (zoznam id) – Admin. */
export async function zoradSablonySekcii(modulKod: string, ids: string[]): Promise<Odpoved<{ sablony: SablonaSekcie[] }>> {
  return zapisSpravy('zoradSablonySekcii', async (admin) => {
    if (!modulKodSchema.safeParse(modulKod).success) return chyba('neexistuje', 'Konfigurátor neexistuje.')
    const v = poradieSchema.safeParse(ids)
    if (!v.success) return chybaVstupu(v.error)
    await db().transaction((tx) => zoradSablonySekciiDb(tx, modulKod, v.data, kontext(admin.id, 'sablonaSekcie.zorad')))
    return { ok: true, sablony: await zoznamSablonSekciiDb(db(), modulKod) }
  })
}

const miestnosti = async () => ({ ok: true as const, miestnosti: await zoznamSablonMiestnostiDb(db()) })

/** Šablóny miestností (kód 1.01 …, názov) – Admin, Rozpočtár. */
export async function zoznamSablonMiestnosti(moznosti: { ibaAktivne?: boolean } = {}): Promise<Odpoved<{ miestnosti: SablonaMiestnosti[] }>> {
  return citanieSpravy('zoznamSablonMiestnosti', async () => ({ ok: true, miestnosti: await zoznamSablonMiestnostiDb(db(), { ibaAktivne: moznosti.ibaAktivne === true }) }))
}

export async function zalozSablonuMiestnosti(vstup: { kod: string; nazov?: string }): Promise<Odpoved<{ miestnosti: SablonaMiestnosti[] }>> {
  return zapisSpravy('zalozSablonuMiestnosti', async (admin) => {
    const v = sablonaMiestnostiSchema.safeParse(vstup)
    if (!v.success) return chybaVstupu(v.error)
    await db().transaction((tx) => zalozSablonuMiestnostiDb(tx, v.data, kontext(admin.id, 'sablonaMiestnosti.zaloz')))
    return miestnosti()
  })
}

export async function upravSablonuMiestnosti(
  id: string,
  zmeny: { kod?: string; nazov?: string; aktivna?: boolean },
  ocakavanaVerzia?: number,
): Promise<Odpoved<{ miestnosti: SablonaMiestnosti[] }>> {
  return zapisSpravy('upravSablonuMiestnosti', async (admin) => {
    if (!idSpravySchema.safeParse(id).success) return NEEXISTUJE
    if (!platnaVerzia(ocakavanaVerzia)) return ZLA_VERZIA
    const v = zmenySablonyMiestnostiSchema.safeParse(zmeny)
    if (!v.success) return chybaVstupu(v.error)
    await db().transaction((tx) => upravSablonuMiestnostiDb(tx, id, v.data, kontext(admin.id, 'sablonaMiestnosti.uprav'), ocakavanaVerzia))
    return miestnosti()
  })
}

/** Zmaže miestnosť šablóny, ktorú nemá žiadna položka zákazky; použitá → `neplatne` (deaktivujte ju) – Admin. */
export async function zmazSablonuMiestnosti(id: string, ocakavanaVerzia?: number): Promise<Odpoved<{ miestnosti: SablonaMiestnosti[] }>> {
  return zapisSpravy('zmazSablonuMiestnosti', async (admin) => {
    if (!idSpravySchema.safeParse(id).success) return NEEXISTUJE
    if (!platnaVerzia(ocakavanaVerzia)) return ZLA_VERZIA
    await db().transaction((tx) => zmazSablonuMiestnostiDb(tx, id, kontext(admin.id, 'sablonaMiestnosti.zmaz'), ocakavanaVerzia))
    return miestnosti()
  })
}

export async function zoradSablonyMiestnosti(ids: string[]): Promise<Odpoved<{ miestnosti: SablonaMiestnosti[] }>> {
  return zapisSpravy('zoradSablonyMiestnosti', async (admin) => {
    const v = poradieSchema.safeParse(ids)
    if (!v.success) return chybaVstupu(v.error)
    await db().transaction((tx) => zoradSablonyMiestnostiDb(tx, v.data, kontext(admin.id, 'sablonaMiestnosti.zorad')))
    return miestnosti()
  })
}

// ---------------------------------------------------------------------------------------------------------------
// Konfigurátory
// ---------------------------------------------------------------------------------------------------------------

/** 18 konfigurátorov s nastaveniami (Správa → Konfigurátory) – Admin. */
export async function nastaveniaKonfiguratorov(): Promise<Odpoved<NastaveniaKonfiguratorov>> {
  return citanieAdmina('nastaveniaKonfiguratorov', async () => ({ ok: true, ...(await nastaveniaKonfiguratorovDb(db())) }))
}

/** Jeden konfigurátor na stránke jeho nastavení (nastavenie, spoločné prirážky, súhrn cenníka, susedia) – Admin. */
export async function detailKonfiguratora(kod: string): Promise<Odpoved<{ detail: DetailKonfiguratora }>> {
  return citanieAdmina('detailKonfiguratora', async () => {
    if (!modulKodSchema.safeParse(kod).success) return chyba('neexistuje', 'Konfigurátor neexistuje.')
    const detail = await db().transaction((tx) => detailKonfiguratoraDb(tx, kod), { isolationLevel: 'repeatable read', accessMode: 'read only' })
    return detail ? { ok: true, detail } : chyba('neexistuje', 'Konfigurátor neexistuje.')
  })
}

/**
 * Úprava konfigurátora: skrytie dlaždice, predvýber v novej zákazke, predvolená a minimálna prirážka v % (prázdna =
 * spoločná), popis na dlaždici, predvolené poznámky, termín a splátky novej zákazky (podiel v %, súčet 100 % alebo
 * žiadne) – Admin.
 */
export async function upravNastavenieKonfiguratora(kod: string, zmeny: VstupZmienKonfiguratora, ocakavanaVerzia?: number): Promise<Odpoved<NastaveniaKonfiguratorov>> {
  return zapisSpravy('upravNastavenieKonfiguratora', async (admin) => {
    if (!modulKodSchema.safeParse(kod).success) return chyba('neexistuje', 'Konfigurátor neexistuje.')
    if (!platnaVerzia(ocakavanaVerzia)) return ZLA_VERZIA
    const v = zmenyKonfiguratoraSchema.safeParse(zmeny)
    if (!v.success) return chybaVstupu(v.error)
    await db().transaction((tx) => upravNastavenieKonfiguratoraDb(tx, kod, v.data, kontext(admin.id, 'konfigurator.uprav'), ocakavanaVerzia))
    return { ok: true, ...(await nastaveniaKonfiguratorovDb(db())) }
  })
}

/** Poradie dlaždíc konfigurátorov (zoznam kódov modulov) – Admin. */
export async function zoradKonfiguratory(kody: string[]): Promise<Odpoved<NastaveniaKonfiguratorov>> {
  return zapisSpravy('zoradKonfiguratory', async (admin) => {
    const v = poradieSchema.safeParse(kody)
    if (!v.success) return chybaVstupu(v.error)
    await db().transaction((tx) => zoradKonfiguratoryDb(tx, v.data, kontext(admin.id, 'konfigurator.zorad')))
    return { ok: true, ...(await nastaveniaKonfiguratorovDb(db())) }
  })
}

/** Poradie, skrytie a popis dlaždíc rozcestníka (prázdny popis = predvolený text) – každý prihlásený. */
export async function zobrazenieKonfiguratorov(): Promise<Odpoved<{ konfiguratory: ZobrazenieKonfiguratora[] }>> {
  return citaniePrihlaseneho('zobrazenieKonfiguratorov', async () => ({ ok: true, konfiguratory: await zobrazenieKonfiguratorovDb(db()) }))
}

// ---------------------------------------------------------------------------------------------------------------
// Zostavy konfigurátorov
// ---------------------------------------------------------------------------------------------------------------

const ZOSTAVA_NEEXISTUJE = chyba('neexistuje', 'Zostava neexistuje – načítajte stránku znova.')
const KONFIGURATOR_NEEXISTUJE = chyba('neexistuje', 'Konfigurátor neexistuje.')

/** Zostavy konfigurátora po zápise (všetky – aj neaktívne) a zapísaná zostava. */
async function poZapiseZostavy(modulKod: string, id: string | null): Promise<Odpoved<{ zostavy: Zostava[]; zostava: Zostava | null }>> {
  const zostavy = await zoznamZostavDb(db(), modulKod)
  return { ok: true, zostavy, zostava: id === null ? null : (zostavy.find((z) => z.id === id) ?? null) }
}

/**
 * Zostavy konfigurátora a bežné výmery firmy – Admin, Rozpočtár (konfigurátor ponúka iba aktívne: `ibaAktivne`).
 * Čitateľ zostavy nedostane (konfigurátor má iba na čítanie).
 */
export async function zostavyKonfiguratora(modulKod: string, moznosti: { ibaAktivne?: boolean } = {}): Promise<Odpoved<ZostavyKonfiguratora>> {
  return citanieSpravy('zostavyKonfiguratora', async () => {
    if (!modulKodSchema.safeParse(modulKod).success) return KONFIGURATOR_NEEXISTUJE
    return db().transaction(
      async (tx) => ({ ok: true as const, zostavy: await zoznamZostavDb(tx, modulKod, { ibaAktivne: moznosti.ibaAktivne === true }), bezneVymery: await bezneVymeryDb(tx) }),
      { isolationLevel: 'repeatable read', accessMode: 'read only' },
    )
  })
}

/** Nová zostava konfigurátora (názov jedinečný v konfigurátore, položky z jeho cenníka) – Admin. */
export async function zalozZostavu(vstup: VstupZostavy): Promise<Odpoved<{ zostavy: Zostava[]; zostava: Zostava | null }>> {
  return zapisSpravy('zalozZostavu', async (admin) => {
    const v = zostavaSchema.safeParse(vstup)
    if (!v.success) return chybaVstupu(v.error)
    const id = await db().transaction((tx) => zalozZostavuDb(tx, v.data, kontext(admin.id, 'zostava.zaloz')))
    return poZapiseZostavy(v.data.modulKod, id)
  })
}

/**
 * „Uložiť výber ako zostavu“ z konfigurátora – nová zostava z vybraných položiek (Admin aj Rozpočtár, ako „Uložiť do
 * cenníka“); úpravy a mazanie zostáv ostávajú Adminovi v Správe.
 */
export async function ulozVyberAkoZostavu(vstup: VstupZostavy): Promise<Odpoved<{ zostavy: Zostava[]; zostava: Zostava | null }>> {
  return zapisZKonfiguratora('ulozVyberAkoZostavu', async (pouzivatel) => {
    const v = zostavaSchema.safeParse(vstup)
    if (!v.success) return chybaVstupu(v.error)
    if (v.data.polozky.length === 0) return chyba('neplatne', 'Vyberte aspoň jednu položku z cenníka.')
    const id = await db().transaction((tx) => zalozZostavuDb(tx, v.data, kontext(pouzivatel.id, 'zostava.zKonfiguratora')))
    const zostavy = await zoznamZostavDb(db(), v.data.modulKod, { ibaAktivne: true })
    return { ok: true, zostavy, zostava: zostavy.find((z) => z.id === id) ?? null }
  })
}

/**
 * Úprava zostavy: názov, popis, aktivita alebo celý zoznam položiek (poradie = poradie v zozname); `ocakavanaVerzia` =
 * verzia riadku zostavy – Admin.
 */
export async function upravZostavu(id: string, zmeny: VstupZmienZostavy, ocakavanaVerzia?: number): Promise<Odpoved<{ zostavy: Zostava[]; zostava: Zostava | null }>> {
  return zapisSpravy('upravZostavu', async (admin) => {
    if (!idSpravySchema.safeParse(id).success) return ZOSTAVA_NEEXISTUJE
    if (!platnaVerzia(ocakavanaVerzia)) return ZLA_VERZIA
    const v = zmenyZostavySchema.safeParse(zmeny)
    if (!v.success) return chybaVstupu(v.error)
    const modul = await db().transaction(async (tx) => {
      await upravZostavuDb(tx, id, v.data, kontext(admin.id, 'zostava.uprav'), ocakavanaVerzia)
      return (await detailZostavyDb(tx, id))?.modulKod ?? null
    })
    return modul === null ? ZOSTAVA_NEEXISTUJE : poZapiseZostavy(modul, id)
  })
}

/** Zmaže zostavu (zákazky sa nezmenia) – Admin. */
export async function zmazZostavu(id: string, ocakavanaVerzia?: number): Promise<Odpoved<{ zostavy: Zostava[]; zostava: Zostava | null }>> {
  return zapisSpravy('zmazZostavu', async (admin) => {
    if (!idSpravySchema.safeParse(id).success) return ZOSTAVA_NEEXISTUJE
    if (!platnaVerzia(ocakavanaVerzia)) return ZLA_VERZIA
    const modul = await db().transaction((tx) => zmazZostavuDb(tx, id, kontext(admin.id, 'zostava.zmaz'), ocakavanaVerzia))
    return poZapiseZostavy(modul, null)
  })
}

/** Kópia zostavy „… (kópia)“ – Admin. */
export async function duplikujZostavu(id: string): Promise<Odpoved<{ zostavy: Zostava[]; zostava: Zostava | null }>> {
  return zapisSpravy('duplikujZostavu', async (admin) => {
    if (!idSpravySchema.safeParse(id).success) return ZOSTAVA_NEEXISTUJE
    const { nova, modul } = await db().transaction(async (tx) => {
      const nova = await duplikujZostavuDb(tx, id, kontext(admin.id, 'zostava.duplikuj'))
      return { nova, modul: (await detailZostavyDb(tx, nova))?.modulKod as string }
    })
    return poZapiseZostavy(modul, nova)
  })
}

/** Nové poradie zostáv konfigurátora (zoznam id) – Admin. */
export async function zoradZostavy(modulKod: string, ids: string[]): Promise<Odpoved<{ zostavy: Zostava[]; zostava: Zostava | null }>> {
  return zapisSpravy('zoradZostavy', async (admin) => {
    if (!modulKodSchema.safeParse(modulKod).success) return KONFIGURATOR_NEEXISTUJE
    const v = poradieSchema.safeParse(ids)
    if (!v.success) return chybaVstupu(v.error)
    await db().transaction((tx) => zoradZostavyDb(tx, modulKod, v.data, kontext(admin.id, 'zostava.zorad')))
    return poZapiseZostavy(modulKod, null)
  })
}

// ---------------------------------------------------------------------------------------------------------------
// Ceny a prirážky
// ---------------------------------------------------------------------------------------------------------------

/** Obrazovka Ceny a prirážky: spoločné pravidlá, prirážky 18 konfigurátorov, rabaty dodávateľov, dátumy cien – Admin. */
export async function cenyAPrirazky(): Promise<Odpoved<CenyAPrirazky>> {
  return citanieAdmina('cenyAPrirazky', async () => ({
    ok: true,
    ...(await db().transaction((tx) => cenyAPrirazkyDb(tx), { isolationLevel: 'repeatable read', accessMode: 'read only' })),
  }))
}

/**
 * Sadzba DPH a predvolený režim zadania cenníkových cien (s DPH / bez) pre formulár ceny položky a import cenníka
 * (kolo k25 R1) – Admin, Rozpočtár (ako cenník).
 */
export async function dphCennika(): Promise<Odpoved<{ dph: DphCennika }>> {
  return citanieSpravy('dphCennika', async () => ({ ok: true, dph: await dphCennikaDb(db()) }))
}

/**
 * Uloží spoločné pravidlá cien (polia v %; `staraCenaMesiacov` = mesiace, prázdne = vypnuté).
 * `ocakavanaVerzia` = verzia riadku nastavení (spoločná so Správou → AI) – Admin.
 */
export async function ulozPravidlaCien(vstup: VstupPravidielCien, ocakavanaVerzia: number): Promise<Odpoved<{ pravidla: PravidlaCien }>> {
  return zapisSpravy('ulozPravidlaCien', async (admin) => {
    if (!platnaVerzia(ocakavanaVerzia) || ocakavanaVerzia === undefined) return ZLA_VERZIA
    const v = pravidlaCienSchema.safeParse(vstup)
    if (!v.success) return chybaVstupu(v.error)
    return { ok: true, pravidla: await db().transaction((tx) => ulozPravidlaCienDb(tx, v.data, admin.id, ocakavanaVerzia)) }
  })
}

// ---------------------------------------------------------------------------------------------------------------
// História zmien
// ---------------------------------------------------------------------------------------------------------------

/** AuditLog so stránkovaním a filtrami (zákazka, používateľ, obdobie, operácia, entita, zdroj) – Admin. */
export async function historiaZmien(filter: VstupFiltraHistorie = {}): Promise<Odpoved<Strana<ZaznamHistorie>>> {
  return citanieAdmina('historiaZmien', async () => {
    const f = filterHistorieSchema.safeParse(filter)
    if (!f.success) return chybaVstupu(f.error)
    return { ok: true, ...(await historiaZmienDb(db(), f.data)) }
  })
}

/** Hodnoty pre filtre histórie (operácie, entity, používatelia, zákazky) – Admin. */
export async function filtreHistorie(): Promise<Odpoved<FiltreHistorie>> {
  return citanieAdmina('filtreHistorie', async () => ({ ok: true, ...(await filtreHistorieDb(db())) }))
}
