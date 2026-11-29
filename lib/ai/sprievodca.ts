/**
 * Sprievodca nového rozpočtu (iba server).
 *
 * 1. Deterministický základ (funguje bez AI): šablóna konfigurátorov podľa rozsahu a štandardu, odhad výmer z plochy,
 *    výšky a počtu kúpeľní / WC (ANALYZA R10/R11), úvodné položky zo vzorovej zákazky (s väzbami na výmery).
 * 2. AI plán: model základ upraví nástrojmi (navrhni_moduly, navrhni_vymery, navrhni_polozky, prepocitaj_scenar)
 *    a vráti dôvod výberu, poradie krokov a otázky na obhliadku (štruktúrovaný výstup).
 * 3. Odhad sumy s rozptylom počíta engine: stred z odhadu výmer, spodok a vrch pri výmerách × 0,9 a × 1,15,
 *    rozšírený na najmenší rozptyl šablóny (položky s pevným množstvom sú tiež iba odhad) – po konfigurátoroch, aby sa
 *    odhad v pláne zmenil, keď rozpočtár konfigurátor vypne (`odhadZCasti`, kolo k20 B1).
 *
 * Plán sa uloží ako AI návrh typu `plan` (bez verzie). `pouziPlan` založí zákazku a v tej istej transakcii uloží
 * jednu dávku operácií plánu (zdroj `ai`, `navrhId`) – jedno Späť.
 */
import type { BetaContentBlockParam } from '@anthropic-ai/sdk/resources/beta/messages/messages'
import { and, eq } from 'drizzle-orm'
import { z } from '@/lib/zod'

import type { Databaza } from '@/lib/db/klient'
import { aiNavrh } from '@/lib/db/schema'
import type { CastOdhadu, Cislo, Modul, Rozpocet } from '@/lib/kalkulacia'
import { odhadZCasti, porovnanieSRozpoctom, vypocitajZakazku } from '@/lib/kalkulacia'
import { cislo, d } from '@/lib/kalkulacia/desatinne'
import { MODULY } from '@/lib/moduly'
import type { Davka, Operacia } from '@/lib/operacie'
import { aplikujDavku, dotknuteEntity, naPresnost, operacieSchema, rozdielDavky } from '@/lib/operacie'
import { operacieChybajucichSekcii } from '@/lib/cennik/sekcie'
import {
  predvoleneZNastaveni,
  prazdnyRozpocet,
  sablonaNovejZakazkyDb,
  sablonaPreSprievodcu,
  zalozPrazdnuZakazkuDb,
  type PredvoleneTextyModulu,
  type SablonaNovejZakazky,
} from '@/lib/data/jadro/zakazky'
import { nacitajVerziuVTransakcii } from '@/lib/data/jadro/riadky'
import { ulozDavkuDb } from '@/lib/data/jadro/ukladanie'

import { novyKontextBehu } from './beh'
import { textKontextu } from './kontext'
import { ulozNavrh } from './navrhy'
import { NASTROJE, VYMERY_ZAKAZKY } from './nastroje'
import { ocistiText, ocistiZoznam } from './ocista'
import type { NovyNavrh } from './prikaz'
import { POKYNY } from './prompty'
import {
  CHYBA_V_ODHADE,
  koeficientPravidla,
  nasobokVyskytu,
  noveMnozstvo,
  popisPoctov,
  poctyOdhadu,
  pravidloPolozky,
  type KontextOdhadu,
  type Rozsah,
} from './rozsah-odhadu'
import { spustiSlucku } from './slucka'
import { dataPoziadavky, dnesPoziadavky, jeBezAi, pripravBeh, type KontextPoziadavky } from './spolocne'
import { normalizuj } from './text'
import type { ModulPlanu, PlanSprievodcu, StavCastiAi, VolbyPlanu, VstupSprievodcu, VymeraPlanu, VysledokPouzitiaPlanu, VysledokSprievodcu } from './typy'

// ---------------------------------------------------------------------------------------------------------------
// Vstup
// ---------------------------------------------------------------------------------------------------------------

const textPola = (max: number) => z.string().trim().max(max, { error: `Text smie mať najviac ${max} znakov.` })
const kladne = (co: string, max: number) =>
  z
    .string()
    .trim()
    .transform((x) => x.replace(/\s/g, '').replace(',', '.'))
    .refine((x) => /^\d+(\.\d+)?$/.test(x) && Number(x) > 0 && Number(x) <= max, { error: `${co} musí byť kladné číslo (najviac ${max}).` })
const pocet = (co: string) => z.coerce.number({ error: `${co} musí byť číslo.` }).int({ error: `${co} musí byť celé číslo.` }).min(0).max(50)

/** Validácia vstupu sprievodcu (formulár → server). */
export const vstupSprievodcuSchema = z.strictObject({
  typ: textPola(100).default('byt'),
  rozsah: textPola(100).default('kompletná rekonštrukcia'),
  standard: textPola(100).default('stredný'),
  plocha: kladne('Plocha', 5000),
  vyska: z.union([kladne('Výška', 10), z.literal(''), z.null()]).optional().transform((x) => (x ? x : null)),
  izby: pocet('Počet izieb').default(0),
  kupelne: pocet('Počet kúpeľní').default(0),
  wc: pocet('Počet WC').default(0),
  rozpocet: z.union([kladne('Rozpočet klienta', 100_000_000), z.literal(''), z.null()]).optional().transform((x) => (x ? x : null)),
  termin: z
    .union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: 'Termín musí byť dátum.' }), z.literal(''), z.null()])
    .optional()
    .transform((x) => (x ? x : null)),
  poznamka: textPola(2000).default(''),
})

export function overVstupSprievodcu(x: unknown): { ok: true; vstup: VstupSprievodcu } | { ok: false; sprava: string } {
  const r = vstupSprievodcuSchema.safeParse(x)
  if (!r.success) return { ok: false, sprava: r.error.issues[0]?.message ?? 'Neplatné vstupy.' }
  return { ok: true, vstup: r.data as VstupSprievodcu }
}

// ---------------------------------------------------------------------------------------------------------------
// Deterministický základ
// ---------------------------------------------------------------------------------------------------------------

/** Kuchyňa ako súčasť celku („… bytu vrátane kuchyne“, „rekonštrukcia s novou kuchyňou“) – nie samostatná kuchyňa. */
const KUCHYNA_V_CELKU = /\bbyt|\bdom|celeho|celkov|kuchynou|vratane kuchyn/
/** Popri kuchyni aj iné miestnosti alebo práce mimo kuchyne – čiastočná rekonštrukcia. */
const KUCHYNA_A_INE = /izb|spaln|obyvac|chodb|okn|dver|prieck/
/** Podlahy a maľovanie: zmienka o podlahe, laminátu, vinyle, parketách alebo maľovaní. */
const POVRCHY = /podlah|malov|malb|laminat|vinyl|parket/
/** Popri podlahách a maľovaní aj iné práce – čiastočná rekonštrukcia. */
const POVRCHY_A_INE = /izb|okn|dver|elektr|instal|obklad|kurenie|radiator|sanit|prieck|buran/

/**
 * Šablóna podľa textu typu a rozsahu (návrh z formulára alebo vlastný text): kúpeľňa, iba zariadenie, čiastočná,
 * samostatná kuchyňa, podlahy a maľovanie; inak kompletná rekonštrukcia. Kuchyňa alebo podlahy ako súčasť celku
 * („kompletná rekonštrukcia bytu vrátane kuchyne“) ostávajú kompletnou, spolu s inými prácami („kuchyňa a obývačka“,
 * „podlahy a nové dvere“, „kuchyňa a podlahy“) čiastočnou rekonštrukciou.
 */
export function druhRozsahu(v: VstupSprievodcu): Rozsah {
  const typ = normalizuj(v.typ)
  const r = normalizuj(v.rozsah)
  const t = `${typ} ${r}`
  if (t.includes('kupeln') && (v.izby === 0 || r.includes('kupeln') || typ.includes('kupeln'))) return 'kupelna'
  if (t.includes('zariad') || t.includes('vybaven')) return 'zariadenie'
  if (t.includes('ciastoc')) return 'ciastocna'
  const kuchyna = typ.includes('kuchyn') || r.includes('kuchyn')
  const povrchy = POVRCHY.test(r)
  if (kuchyna && povrchy) return 'ciastocna'
  if (kuchyna) return KUCHYNA_V_CELKU.test(r) ? 'kompletna' : KUCHYNA_A_INE.test(r) ? 'ciastocna' : 'kuchyna'
  if (povrchy) return /komplet|vratane/.test(r) ? 'kompletna' : POVRCHY_A_INE.test(r) ? 'ciastocna' : 'podlahy'
  return 'kompletna'
}

function druhStandardu(v: VstupSprievodcu): 'zakladny' | 'stredny' | 'vyssi' {
  const t = normalizuj(v.standard)
  if (t.includes('vyss') || t.includes('premium') || t.includes('nadstand')) return 'vyssi'
  if (t.includes('zaklad')) return 'zakladny'
  return 'stredny'
}

const INTERIER = ['svietidla', 'drez-bateria-a-vybavenie-kuchyne', 'vstavany-nabytok', 'elektrospotrebice', 'calunenie', 'mobiliar']

/** Šablóna konfigurátorov podľa rozsahu a štandardu (všetkých 18 s dôvodom). */
export function sablonaModulov(v: VstupSprievodcu): ModulPlanu[] {
  const rozsah = druhRozsahu(v)
  const std = druhStandardu(v)
  const mokre = v.kupelne + v.wc > 0
  const zap = (kod: string): [boolean, string] => {
    if (kod === 'rezijne-naklady') return [true, 'Réžia (doprava, odvoz, koordinácia) patrí ku každej zákazke.']
    switch (rozsah) {
      case 'zariadenie':
        if (INTERIER.includes(kod)) {
          if (kod === 'calunenie' && std === 'zakladny') return [false, 'Čalúnenie sa pri základnom štandarde zvyčajne nerieši.']
          return [true, 'Rozsah „iba zariadenie“ – interiér a vybavenie.']
        }
        return [false, 'Rozsah „iba zariadenie“ – stavebné práce a povrchy sa nerobia.']
      case 'kupelna':
        if (['stavba-praca', 'stavba-material', 'zdravotechnika', 'elektroinstalacia', 'baterie-sanita-obklad-dlazba-radiatory'].includes(kod)) {
          return [true, 'Samostatná kúpeľňa – búranie, rozvody, obklad, dlažba a sanita.']
        }
        if (kod === 'svietidla' || kod === 'dvere') return [true, 'Kúpeľňa potrebuje svietidlo a zvyčajne aj nové dvere.']
        return [false, 'Mimo rozsahu samostatnej kúpeľne.']
      case 'ciastocna':
        if (['stavba-praca', 'stavba-material', 'elektroinstalacia', 'podlaha', 'svietidla', 'dvere'].includes(kod)) return [true, 'Čiastočná rekonštrukcia – povrchy, elektro a dvere.']
        if (kod === 'zdravotechnika' || kod === 'baterie-sanita-obklad-dlazba-radiatory') {
          return mokre ? [true, 'Zákazka má kúpeľňu alebo WC.'] : [false, 'Bez kúpeľne a WC.']
        }
        return [false, 'Pri čiastočnej rekonštrukcii sa predvolene nerieši – zapnite podľa obhliadky.']
      case 'kuchyna':
        if (kod === 'vstavany-nabytok' || kod === 'drez-bateria-a-vybavenie-kuchyne' || kod === 'elektrospotrebice') {
          return [true, 'Kuchyňa – kuchynská linka, drez s batériou a spotrebiče.']
        }
        if (kod === 'stavba-praca' || kod === 'stavba-material') return [true, 'Kuchyňa – úprava stien, obklad za linkou, dlažba a maľovanie.']
        if (kod === 'zdravotechnika') return [true, 'Kuchyňa – voda a odpad pre drez a umývačku riadu.']
        if (kod === 'elektroinstalacia') return [true, 'Kuchyňa – prívod pre varnú dosku a zásuvky pre spotrebiče.']
        if (kod === 'baterie-sanita-obklad-dlazba-radiatory') return [true, 'Kuchyňa – obklad za linkou a dlažba (materiál).']
        if (kod === 'svietidla') return [true, 'Kuchyňa – osvetlenie miestnosti a pracovnej dosky.']
        if (kod === 'kamenarstvo') return [false, 'Kamennú pracovnú dosku zapnite, ak ju návrh kuchyne má.']
        if (kod === 'mobiliar') return [false, 'Jedálenský stôl a stoličky – zapnite, ak sa riešia.']
        return [false, 'Mimo rozsahu kuchyne.']
      case 'podlahy':
        if (kod === 'podlaha') return [true, 'Podlahy a maľovanie – nová plávajúca podlaha so soklovými lištami.']
        if (kod === 'stavba-praca') return [true, 'Podlahy a maľovanie – nivelizácia, pokládka podlahy, penetrácia a maľovanie stien a stropov.']
        if (kod === 'stavba-material') return [true, 'Podlahy a maľovanie – nivelizačná hmota a farby.']
        if (kod === 'baterie-sanita-obklad-dlazba-radiatory') return [false, 'Dlažba sa predvolene nemení – zapnite, ak sa mení aj dlažba.']
        if (kod === 'dvere') return [false, 'Dvere sa predvolene nemenia – skrátenie dverí po novej podlahe doplňte podľa obhliadky.']
        return [false, 'Mimo rozsahu podláh a maľovania.']
      case 'kompletna':
        if (kod === 'zdravotechnika' || kod === 'baterie-sanita-obklad-dlazba-radiatory') {
          return mokre ? [true, 'Kompletná rekonštrukcia s kúpeľňou alebo WC.'] : [false, 'Bez kúpeľne a WC.']
        }
        if (kod === 'klimatizacie') return std === 'vyssi' ? [true, 'Vyšší štandard – klimatizácia.'] : [false, 'Klimatizácia iba pri vyššom štandarde alebo na želanie.']
        if (kod === 'kovovyroba' || kod === 'calunenie') return std === 'vyssi' ? [true, 'Vyšší štandard – atypické prvky.'] : [false, 'Iba pri vyššom štandarde alebo na želanie.']
        if (kod === 'kamenarstvo') return std === 'zakladny' ? [false, 'Pri základnom štandarde bez kamenných prvkov.'] : [true, 'Parapety a kamenné prvky.']
        return [true, 'Kompletná rekonštrukcia.']
    }
  }
  return MODULY.map((m) => {
    const [zapnuty, dovod] = zap(m.kod)
    return { kod: m.kod, cislo: m.cislo, nazov: m.nazov, zapnuty, dovod }
  })
}

const r1 = (x: ReturnType<typeof d>) => naPresnost(cislo(x.toDecimalPlaces(1)), 'vymera')

/** Odhad zadaných výmer z plochy, výšky a počtu kúpeľní / WC (m², 1 desatinné miesto). */
export function odhadVymer(v: VstupSprievodcu): { kod: string; hodnota: Cislo; dovod: string }[] {
  const P = d(v.plocha)
  const h = d(v.vyska ?? '2.6')
  const rozsah = druhRozsahu(v)
  if (rozsah === 'kupelna') {
    const obvod = P.sqrt().times(4)
    const steny = obvod.times(h)
    return [
      { kod: 'steny', hodnota: r1(steny.times('0.25')), dovod: 'Steny mimo obkladu ≈ ¼ plochy stien kúpeľne (obvod × výška).' },
      { kod: 'stropy', hodnota: r1(P), dovod: 'Strop = podlahová plocha.' },
      { kod: 'podlaha_laminat', hodnota: '0', dovod: 'Kúpeľňa nemá laminát.' },
      { kod: 'dlazba', hodnota: r1(P), dovod: 'Dlažba na celej podlahe kúpeľne.' },
      { kod: 'obklad_120x60', hodnota: r1(steny.times('0.75')), dovod: 'Obklad ≈ ¾ plochy stien (obvod × výška).' },
      { kod: 'mozaika', hodnota: '2.5', dovod: 'Mozaika v sprchovom kúte (typicky 2 – 3 m²).' },
      { kod: 'malba_zelena', hodnota: '0', dovod: 'Farebná stena sa v kúpeľni nepredpokladá.' },
    ]
  }
  if (rozsah === 'kuchyna') {
    const obvod = P.sqrt().times(4)
    return [
      { kod: 'steny', hodnota: r1(obvod.times(h).times('0.8')), dovod: 'Steny kuchyne ≈ obvod × výška × 0,8 (bez otvorov a obkladu); plocha = podlaha kuchyne.' },
      { kod: 'stropy', hodnota: r1(P), dovod: 'Strop = podlahová plocha kuchyne.' },
      { kod: 'podlaha_laminat', hodnota: '0', dovod: 'V kuchyni sa predpokladá dlažba, nie laminát.' },
      { kod: 'dlazba', hodnota: r1(P), dovod: 'Dlažba na celej podlahe kuchyne.' },
      { kod: 'obklad_120x60', hodnota: r1(obvod.times('0.3').times('0.6')), dovod: 'Obklad za linkou ≈ dĺžka linky (asi 30 % obvodu kuchyne) × výška 0,6 m.' },
      { kod: 'mozaika', hodnota: '0', dovod: 'Mozaika sa v kuchyni nepredpokladá.' },
      { kod: 'malba_zelena', hodnota: '0', dovod: 'Farebnú stenu doplňte podľa návrhu interiéru.' },
    ]
  }
  if (rozsah === 'podlahy') {
    const dlazba = D_MIN(P.times('0.3'), d(String(v.kupelne)).times(5).plus(d(String(v.wc)).times('1.5')).plus('3'))
    return [
      { kod: 'steny', hodnota: r1(P.times(h).times('0.8')), dovod: 'Steny na maľovanie ≈ plocha × výška × 0,8 (bez otvorov a obkladu).' },
      { kod: 'stropy', hodnota: r1(P), dovod: 'Stropy na maľovanie = podlahová plocha.' },
      { kod: 'podlaha_laminat', hodnota: r1(P.minus(dlazba)), dovod: 'Nová podlaha = plocha bez dlažby, ktorá ostáva (≈ 5 m² na kúpeľňu, 1,5 m² na WC a 3 m² chodba / kuchyňa).' },
      { kod: 'dlazba', hodnota: '0', dovod: 'Dlažba sa nemení.' },
      { kod: 'obklad_120x60', hodnota: '0', dovod: 'Obklad sa nemení.' },
      { kod: 'mozaika', hodnota: '0', dovod: 'Obklad sa nemení.' },
      { kod: 'malba_zelena', hodnota: '0', dovod: 'Farebnú stenu doplňte podľa želania klienta.' },
    ]
  }
  const dlazba = D_MIN(P.times('0.3'), d(String(v.kupelne)).times(5).plus(d(String(v.wc)).times('1.5')).plus(rozsah === 'zariadenie' ? '0' : '3'))
  return [
    { kod: 'steny', hodnota: r1(P.times(h).times('0.8')), dovod: 'Steny ≈ plocha × výška × 0,8 (bez otvorov a obkladu).' },
    { kod: 'stropy', hodnota: r1(P), dovod: 'Stropy = podlahová plocha.' },
    { kod: 'podlaha_laminat', hodnota: r1(P.minus(dlazba)), dovod: 'Laminát = plocha bez dlažby.' },
    { kod: 'dlazba', hodnota: r1(dlazba), dovod: 'Dlažba ≈ 5 m² na kúpeľňu, 1,5 m² na WC a 3 m² chodba / kuchyňa.' },
    { kod: 'obklad_120x60', hodnota: r1(d(String(v.kupelne)).times(18).plus(d(String(v.wc)).times(6))), dovod: 'Obklad ≈ 18 m² na kúpeľňu a 6 m² na WC.' },
    { kod: 'mozaika', hodnota: r1(d(String(v.kupelne)).times('2.5')), dovod: 'Mozaika ≈ 2,5 m² na sprchový kút.' },
    { kod: 'malba_zelena', hodnota: '0', dovod: 'Farebnú stenu doplňte podľa návrhu interiéru.' },
  ]
}

function D_MIN(a: ReturnType<typeof d>, b: ReturnType<typeof d>) {
  return a.lt(b) ? a : b
}

/** Operácie výmer plánu (7 zadaných + 2 odvodené, ANALYZA R10/R11). */
function operacieVymer(odhad: { kod: string; hodnota: Cislo }[]): Operacia[] {
  return VYMERY_ZAKAZKY.map((def) => ({
    typ: 'vymera.pridaj',
    vymera: { kod: def.kod, nazov: def.nazov, mj: 'm2', hodnota: def.vyraz === null ? (odhad.find((o) => o.kod === def.kod)?.hodnota ?? '0') : null, vyraz: def.vyraz },
  }))
}

/**
 * Úvodné položky zo vzoru pre zapnutý modul (nové id; iba pôvodné položky – riadky z volieb konfigurátora nie),
 * zúžené podľa rozsahu a počtu miestností (`rozsah-odhadu.ts`):
 * množstvo × koeficient kategórie položky, koeficient 0 = položka (a prázdna sekcia) vypadne. Väzby na výmery ostanú
 * (množstvá sa prepočítajú z odhadu výmer); opakované sekcie (3 × „Interiérové dvere“) sa vezmú toľkokrát, koľko treba.
 */
function operacieModuluZoVzoru(
  vzor: Modul | undefined,
  kod: string,
  noveId: () => string,
  vymery: ReadonlySet<string>,
  odhad: KontextOdhadu,
  prirazka: Cislo | undefined,
  texty?: PredvoleneTextyModulu,
): Operacia[] {
  if (!vzor) return []
  // predvolené texty zo Správy majú prednosť pred vzorom (ako prirážka)
  const t = texty ?? vzor
  const ops: Operacia[] = [
    { typ: 'modul.uprav', modul: kod, zmeny: { prirazka: prirazka ?? vzor.prirazka, poznamky: [...t.poznamky], termin: { ...t.termin }, platby: t.platby.map((p) => ({ ...p })) } },
  ]
  const sekcie = [...vzor.sekcie].sort((a, b) => a.poradie - b.poradie)
  // riadky z volieb konfigurátora (`konfigKluc`) bez jeho volieb nemajú zmysel – voľby plán nekopíruje a strážca by
  // dávku odmietol („Riadok vzniká z voľby konfigurátora …“); preberú sa iba pôvodné položky vzoru (kolo k20 A2)
  const polozkySekcie = (id: string) => vzor.polozky.filter((x) => x.sekciaId === id && x.konfigKluc === null).sort((a, b) => a.poradie - b.poradie)
  // opakované výskyty: pravidlo s `vyskyty` → poradie sekcie medzi sekciami toho istého pravidla
  const vyskyty = new Map<string, { poradie: number; pocet: number }>()
  const podlaPravidla = new Map<object, string[]>()
  for (const s of sekcie) {
    const prva = polozkySekcie(s.id)[0]
    if (!prva) continue
    const pravidlo = pravidloPolozky(kod, s.nazov, prva, odhad.rozsah)
    if (pravidlo.vyskyty) podlaPravidla.set(pravidlo, [...(podlaPravidla.get(pravidlo) ?? []), s.id])
  }
  for (const ids of podlaPravidla.values()) ids.forEach((id, i) => vyskyty.set(id, { poradie: i, pocet: ids.length }))

  for (const s of sekcie) {
    const nove: Operacia[] = []
    const sekciaId = noveId()
    for (const p of polozkySekcie(s.id)) {
      const pravidlo = pravidloPolozky(kod, s.nazov, p, odhad.rozsah)
      const k = koeficientPravidla(pravidlo, odhad)
      const vyskyt = pravidlo.vyskyty ? vyskyty.get(s.id) : undefined
      const koef = vyskyt ? d(String(nasobokVyskytu(vyskyt.poradie, vyskyt.pocet, k))) : k
      const vazba = p.vazba !== null && vymery.has(p.vazba) ? p.vazba : null
      const naviazana = vazba !== null && !p.vazbaPrerusena
      // naviazanú položku drží výmera – vypadne iba pri koeficiente 0
      const mnozstvo = naviazana ? (koef.gt(0) ? { mnozstvo: p.mnozstvo } : null) : noveMnozstvo(p.mnozstvo, p.mj, koef)
      if (!mnozstvo) continue
      const zvysok: Omit<typeof p, 'sekciaId' | 'poradie'> & { sekciaId?: string; poradie?: number } = { ...p }
      delete zvysok.sekciaId
      delete zvysok.poradie
      const polozka = { ...zvysok, id: noveId(), mnozstvo: mnozstvo.mnozstvo === null ? null : naPresnost(mnozstvo.mnozstvo, 'mnozstvo'), vazba, vazbaPrerusena: vazba ? p.vazbaPrerusena : false }
      nove.push({ typ: 'polozka.pridaj', modul: kod, sekciaId, polozka })
    }
    if (nove.length === 0) continue
    ops.push({ typ: 'sekcia.pridaj', modul: kod, sekcia: { id: sekciaId, nazov: s.nazov } }, ...nove)
  }
  return ops
}

export type ZakladPlanu = {
  rozpocet: Rozpocet
  operacie: Operacia[]
  moduly: ModulPlanu[]
  vymery: { kod: string; hodnota: Cislo; dovod: string }[]
  /** s akými počtami miestností sa kusové položky prepočítali (veta do metódy odhadu) */
  pocty: string
  /** čo v odhade chýba (upozornenia plánu) */
  chyba: readonly string[]
}

/**
 * Čo zo Správy (Konfigurátory) platí pre plán sprievodcu. „Predvybraný v novej zákazke“ nie – to je iba predvýber
 * dlaždíc prázdnej zákazky; konfigurátory plánu vyberá sprievodca podľa zadania.
 */
export type SpravaPrePlan = {
  /** predvolené prirážky modulov zo Správy (prednosť pred prirážkou modulu vzoru) */
  prirazky?: Readonly<Record<string, Cislo>>
  /** predvolené poznámky, termín a splátky modulov zo Správy (prednosť pred textami modulu vzoru) */
  texty?: Readonly<Record<string, PredvoleneTextyModulu>>
}

/**
 * Plán zo Správy: nastavené prirážky a predvolené texty (moduly bez nastavenej prirážky alebo bez nastavenia v Správe
 * si ich vezmú zo vzoru).
 */
export function spravaPrePlan(s: SablonaNovejZakazky): SpravaPrePlan {
  const prirazky: Record<string, Cislo> = {}
  const texty: Record<string, PredvoleneTextyModulu> = {}
  for (const [kod, m] of Object.entries(s.moduly)) {
    if (m.prirazka !== null) prirazky[kod] = m.prirazka
    if (m.texty) texty[kod] = m.texty
  }
  return { prirazky, texty }
}

/**
 * Nezadané kúpeľne a WC: formulár ich pošle ako 0 (sú v „Ďalšie údaje (nepovinné)“). Pri byte či dome v kompletnej
 * alebo čiastočnej rekonštrukcii znamenajú „neviem“ – plán počíta s 1 kúpeľňou s WC ako vzor (rovnako ako izby: 0 =
 * odhad z plochy), nie s bytom bez kúpeľne. Iné rozsahy sa nemenia.
 */
export function doplnPocty(v: VstupSprievodcu): VstupSprievodcu {
  const r = druhRozsahu(v)
  return (r === 'kompletna' || r === 'ciastocna') && v.kupelne === 0 && v.wc === 0 ? { ...v, kupelne: 1 } : v
}

/** Deterministický základ plánu nad prázdnym rozpočtom (18 modulov z Nastavení a Správy). */
export function zakladPlanu(vstup: VstupSprievodcu, prazdny: Rozpocet, vzor: Rozpocet | null, noveId: () => string, sprava: SpravaPrePlan = {}): ZakladPlanu {
  const v = doplnPocty(vstup)
  const moduly = sablonaModulov(v)
  const vymery = odhadVymer(v)
  const rozsah = druhRozsahu(v)
  const ops: Operacia[] = operacieVymer(vymery)
  const kody = new Set<string>(VYMERY_ZAKAZKY.map((x) => x.kod))
  const sVymerami = aplikujDavku(prazdny, ops)
  if (!sVymerami.ok) throw new Error(`Základ plánu: ${sVymerami.chyba.sprava}`)
  const vymeryVzoru = vzor ? vypocitajZakazku(vzor).vymery.hodnoty : {}
  const plochaVzoru = vymeryVzoru.podlahy_spolu
  const pocty = poctyOdhadu(v, rozsah)
  const odhad: KontextOdhadu = {
    rozsah,
    pocty,
    pomerPlochy: plochaVzoru && d(plochaVzoru).gt(0) ? cislo(d(v.plocha).div(plochaVzoru)) : '1',
    vymery: vypocitajZakazku(sVymerami.rozpocet).vymery.hodnoty,
    vymeryVzoru,
    zapnute: new Set(moduly.filter((m) => m.zapnuty).map((m) => m.kod)),
  }
  for (const m of moduly) {
    if (!m.zapnuty) ops.push({ typ: 'modul.uprav', modul: m.kod, zmeny: { zapnuty: false } })
    else ops.push(...operacieModuluZoVzoru(vzor?.moduly.find((x) => x.kod === m.kod), m.kod, noveId, kody, odhad, sprava.prirazky?.[m.kod], sprava.texty?.[m.kod]))
  }
  const a = aplikujDavku(prazdny, ops)
  if (!a.ok) throw new Error(`Základ plánu: ${a.chyba.sprava}`)
  return { rozpocet: a.rozpocet, operacie: ops, moduly, vymery, pocty: popisPoctov(pocty, rozsah), chyba: vzor ? CHYBA_V_ODHADE[rozsah] : [] }
}

// ---------------------------------------------------------------------------------------------------------------
// Odhad sumy (engine)
// ---------------------------------------------------------------------------------------------------------------

const MIN_ROZPTYL: Record<Rozsah, string> = { kompletna: '15', ciastocna: '15', kupelna: '15', zariadenie: '10', kuchyna: '15', podlahy: '10' }

function skalujVymery(r: Rozpocet, koef: string): Rozpocet {
  return { ...r, vymery: r.vymery.map((v) => (v.vyraz === null && v.hodnota !== null ? { ...v, hodnota: naPresnost(cislo(d(v.hodnota).times(koef)), 'vymera') } : v)) }
}

/**
 * Odhad sumy z enginu: predaj zapnutých konfigurátorov pri odhadnutých výmerách a pri výmerách × 0,9 a × 1,15
 * (`casti` – obrazovka z nich ráta odhad pri inom výbere konfigurátorov), súčet `odhadZCasti`. Veta `metoda` hovorí
 * ľudsky, ako sa odhad ráta (kolo k20 C1); vetu o položkách bez ceny pridá obrazovka podľa zapnutých
 * (`lib/sprievodca/plan` – `vetaBezCeny`).
 * `pocty` = veta, s akými počtami miestností sa prepočítali kusové položky (`popisPoctov`).
 */
export function odhadSumy(r: Rozpocet, rozsah: Rozsah, pocty?: string): PlanSprievodcu['odhadSumy'] {
  const stred = vypocitajZakazku(r)
  const spodok = vypocitajZakazku(skalujVymery(r, '0.9'))
  const vrch = vypocitajZakazku(skalujVymery(r, '1.15'))
  const moduly: Record<string, CastOdhadu> = {}
  for (const kod of stred.poradieModulov) {
    const m = stred.moduly[kod]
    if (!m?.zapnuty) continue
    moduly[kod] = { stred: m.predaj.presne, spodok: spodok.moduly[kod]?.predaj.presne ?? '0', vrch: vrch.moduly[kod]?.predaj.presne ?? '0' }
  }
  const minRozptyl = MIN_ROZPTYL[rozsah]
  const odhad = odhadZCasti(Object.values(moduly), stred.sadzbaDph, minRozptyl)
  const bezCeny = Object.values(stred.moduly).reduce((n, m) => n + (m.zapnuty ? m.bezCeny : 0), 0)
  return {
    ...odhad,
    bezCeny,
    metoda: `Súčet úvodných položiek pri odhadnutých výmerách. Rozptyl: ak budú výmery o 10 % menšie alebo o 15 % väčšie (najmenej ± ${minRozptyl} %).${pocty ? ` ${pocty}` : ''}`,
    casti: { sadzbaDph: stred.sadzbaDph, minRozptyl, moduly },
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Plán
// ---------------------------------------------------------------------------------------------------------------

const ZAKLADNE_OTAZKY: Record<Rozsah, string[]> = {
  kompletna: [
    'Mení sa dispozícia – búrajú sa alebo pribúdajú priečky?',
    'V akom stave sú rozvody elektriny, vody a kanalizácie, menia sa stúpačky?',
    'Ostávajú pôvodné okná a vchodové dvere?',
    'Mení sa kúrenie alebo radiátory?',
    'Aké sú požiadavky na kuchyňu a vstavaný nábytok?',
  ],
  ciastocna: ['Ktoré miestnosti sa rekonštruujú?', 'Menia sa podlahy v celom byte alebo iba v časti?', 'Robí sa aj elektroinštalácia, alebo iba povrchy?'],
  zariadenie: ['Je k dispozícii návrh interiéru alebo výber spotrebičov?', 'Aké sú rozmery kuchyne a výklenkov pre vstavaný nábytok?', 'Ostávajú svietidlá, alebo sa menia všetky?'],
  kupelna: ['Mení sa vaňa za sprchový kút?', 'Menia sa rozvody vody a odpady?', 'Aký obklad a dlažba (formát, výška obkladu)?', 'Je potrebné nové vetranie?'],
  kuchyna: [
    'Mení sa rozloženie kuchyne – presúva sa drez, varná doska alebo digestor?',
    'Je k dispozícii návrh kuchynskej linky (rozmery, materiály, pracovná doska)?',
    'Ktoré spotrebiče sú nové a ktoré ostávajú?',
    'Mení sa obklad za linkou a dlažba v kuchyni?',
    'Treba nové zásuvky alebo prívod pre varnú dosku a rúru?',
  ],
  podlahy: [
    'V ktorých miestnostiach sa mení podlaha a čo je pod pôvodnou (koberec, PVC, parkety, betón)?',
    'Treba podklad vyrovnať nivelizáciou?',
    'Maľujú sa steny aj stropy a v akých farbách?',
    'Sú na stenách praskliny alebo pleseň, ktoré treba pred maľovaním opraviť?',
  ],
}

const ZAKLADNE_KROKY = [
  'Obhliadka a zameranie výmer (odhad overiť).',
  'Doplniť ceny položiek bez ceny.',
  'Upraviť položky podľa požiadaviek klienta a výberu materiálov.',
  'Skontrolovať súvislosti a upozornenia v konfigurátoroch.',
  'Odoslať ponuku klientovi.',
]

function zostavPlan(
  vstup: VstupSprievodcu,
  r: Rozpocet,
  moduly: ModulPlanu[],
  dovodyVymer: Map<string, string>,
  text: { dovodVyberu: string; kroky: string[]; otazky: string[] },
  ai: boolean,
  stavAi: StavCastiAi,
  upozornenia: string[],
): Omit<PlanSprievodcu, 'id'> {
  const vys = vypocitajZakazku(r)
  const zapnute = new Map(r.moduly.map((m) => [m.kod, m.zapnuty]))
  const rozsah = druhRozsahu(vstup)
  const odhad = odhadSumy(r, rozsah, popisPoctov(poctyOdhadu(doplnPocty(vstup), rozsah), rozsah))
  const porovnanie = porovnanieSRozpoctom(odhad.sDph, vstup.rozpocet)
  return {
    ai,
    stavAi,
    oznacenie: ai ? 'AI plán – odhad, overiť obhliadkou' : 'Odhad bez AI – šablóna podľa rozsahu a štandardu',
    moduly: moduly.map((m) => ({ ...m, zapnuty: zapnute.get(m.kod) ?? m.zapnuty })),
    dovodVyberu: text.dovodVyberu,
    vymery: VYMERY_ZAKAZKY.map((def): VymeraPlanu => {
      const v = r.vymery.find((x) => x.kod === def.kod)
      return {
        kod: def.kod,
        nazov: def.nazov,
        mj: 'm2',
        hodnota: vys.vymery.hodnoty[def.kod] ?? v?.hodnota ?? null,
        vyraz: def.vyraz,
        odhad: true,
        dovod: def.vyraz ? `Odvodená: ${vyrazNazvami(def.vyraz)}.` : (dovodyVymer.get(def.kod) ?? ''),
      }
    }),
    polozky: r.moduly
      .filter((m) => m.zapnuty && m.polozky.length > 0)
      .map((m) => ({
        modul: m.kod,
        pocet: m.polozky.length,
        bezCeny: vys.moduly[m.kod]?.bezCeny ?? 0,
        priklady: m.polozky.slice(0, 3).map((p) => p.predmet),
      })),
    odhadSumy: odhad,
    rozpocetKlienta: vstup.rozpocet,
    porovnanieSRozpoctom: porovnanie,
    kroky: text.kroky,
    otazky: text.otazky,
    upozornenia,
  }
}

/** „steny + stropy - malba_zelena“ → „Plocha stien + Plocha stropov − Maľba zelená“ (bez interných kódov). */
function vyrazNazvami(vyraz: string): string {
  return vyraz
    .split(/\s+/)
    .map((t) => (t === '-' ? '−' : (VYMERY_ZAKAZKY.find((x) => x.kod === t)?.nazov ?? t)))
    .join(' ')
}

const SCHEMA_VYSTUPU = {
  type: 'object',
  additionalProperties: false,
  required: ['dovodVyberu', 'kroky', 'otazky'],
  properties: {
    dovodVyberu: { type: 'string', description: 'Odôvodnenie výberu konfigurátorov a zdroj (1 – 3 vety, názvy konfigurátorov, bez kódov a súm v €).' },
    kroky: { type: 'array', items: { type: 'string' }, description: 'Poradie krokov rozpočtára v aplikácii (4 – 7), slovami – bez názvov nástrojov.' },
    otazky: { type: 'array', items: { type: 'string' }, description: 'Otázky na obhliadku (3 – 5).' },
  },
} as const

const vystupSchema = z.object({ dovodVyberu: z.string().max(2000), kroky: z.array(z.string().max(300)).max(10), otazky: z.array(z.string().max(300)).max(8) })

function parsujVystup(text: string): z.infer<typeof vystupSchema> | null {
  const t = text.replace(/^```(?:json)?\s*|\s*```$/g, '').trim()
  try {
    const r = vystupSchema.safeParse(JSON.parse(t))
    return r.success ? r.data : null
  } catch {
    return null
  }
}

/** Názov novej zákazky z plánu: „Byt 68 m² – kompletná rekonštrukcia“. */
function nazovPlanu(v: VstupSprievodcu): string {
  const typ = v.typ.trim() || 'Byt'
  return `${typ.charAt(0).toUpperCase()}${typ.slice(1)} ${v.plocha.replace('.', ',')} m² – ${v.rozsah.trim() || 'rekonštrukcia'}`
}

/**
 * Plán sprievodcu. Bez AI (kľúč, vypnutie, limit, výpadok) vráti deterministický základ s označením a pokojnou vetou.
 * `pdf` = voliteľný výkres (base64, už overený veľkosťou a hlavičkou).
 */
export async function planSprievodcu(k: KontextPoziadavky, vstup: VstupSprievodcu, pdf?: { nazov: string; base64: string } | null): Promise<VysledokSprievodcu> {
  const noveId = k.noveId ?? (() => crypto.randomUUID())
  const data = dataPoziadavky(k)
  const sablona = await sablonaNovejZakazkyDb(k.db)
  const prazdny = prazdnyRozpocet(await predvoleneZNastaveni(k.db), sablonaPreSprievodcu(sablona))
  const vzor = await data.vzor()
  const zaklad = zakladPlanu(vstup, prazdny, vzor, noveId, spravaPrePlan(sablona))
  const rozsah = druhRozsahu(vstup)
  const dovodyVymer = new Map(zaklad.vymery.map((x) => [x.kod, x.dovod]))
  const upozornenia: string[] = vzor ? [...zaklad.chyba] : ['Vzorová zákazka v databáze nie je – plán nemá úvodné položky.']
  let text = {
    dovodVyberu: `Šablóna podľa rozsahu „${vstup.rozsah}“ a štandardu „${vstup.standard}“; úvodné položky zo vzorovej zákazky zúžené podľa rozsahu a počtu miestností.`,
    kroky: ZAKLADNE_KROKY,
    otazky: ZAKLADNE_OTAZKY[rozsah],
  }
  let rozpocet = zaklad.rozpocet
  let operacie = zaklad.operacie
  let moduly = zaklad.moduly
  let ai = false
  let stavAi: StavCastiAi = { stav: 'nepouzite' }
  let spotrebaIds: number[] = []
  let priradNavrh: ((ids: number[], id: string) => Promise<void>) | null = null

  const beh = await pripravBeh(k, 'sprievodca', data)
  if (jeBezAi(beh)) stavAi = beh
  else {
    priradNavrh = beh.priradNavrh
    const kontext = novyKontextBehu({ rozpocet: zaklad.rozpocet, modulKod: null, data, dnes: dnesPoziadavky(k), noveId, plan: true })
    // časti odhadu po konfigurátoroch sú pre obrazovku – AI dostane odhad ako doteraz
    const odhadPreAi = odhadSumy(zaklad.rozpocet, rozsah, zaklad.pocty)
    delete odhadPreAi.casti
    const zakladText = {
      moduly: zaklad.moduly.map((m) => ({ kod: m.kod, zapnuty: m.zapnuty, dovod: m.dovod })),
      vymery: zaklad.vymery,
      odhadSumy: odhadPreAi,
      vOdhadeChyba: zaklad.chyba,
    }
    const obsah: BetaContentBlockParam[] = []
    if (pdf) obsah.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: pdf.base64 }, title: 'Výkres' })
    obsah.push({
      type: 'text',
      text:
        `${POKYNY.sprievodca}\n\n<vstupy>${JSON.stringify(vstup)}</vstupy>\n\n<zaklad_planu>${JSON.stringify(zakladText)}</zaklad_planu>\n\n` +
        `${textKontextu(zaklad.rozpocet, null)}${pdf ? '\n\nPriložený je PDF výkres – použi ho na odhad výmer.' : ''}`,
    })
    const v = await spustiSlucku({ ...beh, nastroje: NASTROJE, kontext, sprava: obsah, format: SCHEMA_VYSTUPU as unknown as Record<string, unknown> })
    if (jeBezAi(v) || v.stav === 'odmietnute') {
      stavAi = jeBezAi(v) ? { stav: v.stav, sprava: v.sprava } : { stav: 'nedostupne', sprava: v.sprava }
      spotrebaIds = v.spotrebaIds
    } else {
      spotrebaIds = v.spotrebaIds
      const vystup = parsujVystup(v.text)
      ai = true
      stavAi = { stav: 'ok' }
      rozpocet = kontext.pracovny
      operacie = [...zaklad.operacie, ...kontext.operacie]
      // texty modelu pre rozpočtára prejdú poistkou (bez názvov nástrojov a interných kódov)
      moduly = zaklad.moduly.map((m) => ({ ...m, dovod: ocistiText(kontext.plan?.dovodyModulov.get(m.kod) ?? '') || m.dovod }))
      for (const [kod, dovod] of kontext.plan?.dovodyVymer ?? []) {
        const cisty = ocistiText(dovod)
        if (cisty) dovodyVymer.set(kod, cisty)
      }
      if (vystup) {
        const kroky = ocistiZoznam(vystup.kroky)
        const otazky = ocistiZoznam(vystup.otazky)
        text = { dovodVyberu: ocistiText(vystup.dovodVyberu) || text.dovodVyberu, kroky: kroky.length ? kroky : text.kroky, otazky: otazky.length ? otazky : text.otazky }
      } else upozornenia.push('AI nevrátila otázky a kroky v očakávanom tvare – použili sa predvolené.')
    }
  }

  const plan = zostavPlan(vstup, rozpocet, moduly, dovodyVymer, text, ai, stavAi, upozornenia)
  const overene = operacieSchema.safeParse(operacie)
  const rozdiel = rozdielDavky(prazdny, operacie)
  if (!overene.success || !rozdiel.ok) return { stav: 'chyba', sprava: 'Plán sa nepodarilo zostaviť – skúste to znova.' }
  const novy: NovyNavrh = {
    typ: 'plan',
    nazov: nazovPlanu(vstup),
    modul: null,
    operacie,
    // rozdiel voči prázdnemu rozpočtu (súčty plánu)
    rozdiel: rozdiel.rozdiel,
    vysvetlenie: plan.dovodVyberu,
    zdroje: [{ typ: 'vzor', popis: 'vzorová zákazka' }, ...(ai ? [{ typ: 'odhad' as const, popis: 'odhad AI – overiť obhliadkou' }] : [])],
    povod: ai ? 'ai' : 'engine',
  }
  const ulozeny = await ulozNavrh(k.db, { verziaId: null, modulKod: null, navrh: novy, ktoId: k.pouzivatelId, obsah: { plan, vstup } })
  if (priradNavrh) await priradNavrh(spotrebaIds, ulozeny.id)
  return { stav: 'plan', plan: { ...plan, id: ulozeny.id } }
}

// ---------------------------------------------------------------------------------------------------------------
// Použitie plánu
// ---------------------------------------------------------------------------------------------------------------

/** Operácie plánu podľa voľby konfigurátorov: vypnuté moduly bez položiek, zapnuté s položkami plánu. */
export function operaciePodlaVolby(operacie: readonly Operacia[], planModuly: readonly { kod: string; zapnuty: boolean }[], zapnute: readonly string[] | undefined): Operacia[] {
  if (!zapnute) return [...operacie]
  const ma = new Set(zapnute)
  const modulOperacie = (o: Operacia): string | null => ('modul' in o && typeof o.modul === 'string' ? o.modul : null)
  const out = operacie.filter((o) => {
    const kod = modulOperacie(o)
    if (kod === null) return true
    if (!ma.has(kod)) return false
    // modul, ktorý plán vypol a používateľ zapol: zrušiť „vypnúť“
    return !(o.typ === 'modul.uprav' && o.zmeny.zapnuty === false && Object.keys(o.zmeny).length === 1)
  })
  for (const m of planModuly) if (!ma.has(m.kod)) out.push({ typ: 'modul.uprav', modul: m.kod, zmeny: { zapnuty: false } })
  return out
}

/**
 * Použije plán: v jednej transakcii založí prázdnu zákazku (18 modulov, prirážky z Nastavení a Správy, bez sekcií)
 * a uloží jednu dávku operácií plánu so zdrojom `ai` a `navrhId` (návrh sa označí ako prijatý); dávka na konci doplní
 * sekcie šablóny, ktoré plán nemá (konfigurátor nie je prázdny ani pri vypnutom module). Vráti aj inverzné operácie
 * (jedno Späť). Oprávnenie overuje volajúci (`akcie.ts`).
 */
export async function pouziPlanDb(db: Databaza, ktoId: string, planId: string, volby: VolbyPlanu): Promise<VysledokPouzitiaPlanu> {
  const [n] = await db.select().from(aiNavrh).where(and(eq(aiNavrh.id, planId), eq(aiNavrh.typ, 'plan')))
  if (!n) return { ok: false, dovod: 'neexistuje', sprava: 'Plán neexistuje – vytvorte ho znova.' }
  if (n.stav !== 'caka') return { ok: false, dovod: 'neplatne', sprava: 'Plán už bol použitý alebo zamietnutý.' }
  const obsah = n.obsah as { plan?: Omit<PlanSprievodcu, 'id'>; vstup?: VstupSprievodcu }
  const modulyPlanu = obsah.plan?.moduly ?? []
  const zapnute = volby.zapnuteModuly?.filter((kod) => MODULY.some((m) => m.kod === kod))
  const operacie = operaciePodlaVolby(n.operacie as Operacia[], modulyPlanu, zapnute)
  const nazov = volby.nazov?.trim() || (obsah.vstup ? nazovPlanu(obsah.vstup) : n.nazov) || 'Nová zákazka'

  return db.transaction(async (tx) => {
    const sablona = await sablonaNovejZakazkyDb(tx)
    const zalozena = await zalozPrazdnuZakazkuDb(
      tx,
      { nazov: nazov.slice(0, 200), klient: { meno: '', adresa: '', email: '', telefon: '', poznamka: '' } },
      ktoId,
      sablonaPreSprievodcu(sablona),
    )
    const stav = await nacitajVerziuVTransakcii(tx, zalozena.verziaId)
    if (!stav) throw new Error('Nová verzia sa nenačítala.')
    const plan = aplikujDavku(stav.rozpocet, operacie)
    if (!plan.ok) return { ok: false as const, dovod: 'neplatne' as const, sprava: `Plán sa nedá použiť: ${plan.chyba.dovod}` }
    operacie.push(...operacieChybajucichSekcii(plan.rozpocet, sablona.sekcie, () => crypto.randomUUID()))
    const a = aplikujDavku(stav.rozpocet, operacie)
    if (!a.ok) return { ok: false as const, dovod: 'neplatne' as const, sprava: `Plán sa nedá použiť: ${a.chyba.dovod}` }
    await tx.update(aiNavrh).set({ verziaId: zalozena.verziaId, operacie }).where(eq(aiNavrh.id, planId))
    const davka: Davka = {
      id: crypto.randomUUID(),
      verziaRozpoctuId: zalozena.verziaId,
      operacie,
      ocakavaneVerzie: Object.fromEntries(dotknuteEntity(operacie).map((kluc) => [kluc, stav.verzieRiadkov[kluc] ?? null])),
      zdroj: 'ai',
      spatZnova: null,
      navrhId: planId,
    }
    // vnorená transakcia (savepoint) – zákazka aj dávka sa uložia spolu alebo vôbec
    const ulozenie = await ulozDavkuDb(tx as unknown as Databaza, davka, ktoId)
    if (!ulozenie.ok) {
      const sprava = 'sprava' in ulozenie ? ulozenie.sprava : 'Súbežná zmena.'
      throw Object.assign(new Error(sprava), { odpoved: { ok: false as const, dovod: 'neplatne' as const, sprava } })
    }
    return { ok: true as const, zakazkaId: zalozena.zakazkaId, verziaId: zalozena.verziaId, navrhId: planId, inverzne: a.inverzne }
  }).catch((e: unknown) => {
    const odpoved = (e as { odpoved?: VysledokPouzitiaPlanu }).odpoved
    if (odpoved) return odpoved
    throw e
  })
}
