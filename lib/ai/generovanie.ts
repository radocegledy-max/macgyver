/**
 * Generovanie (iba server): text ponuky, poznámky modulu, sprievodný e-mail, zhrnutie zmien medzi verziami
 * (nad `porovnajRozpocty`) a import cenovej ponuky dodávateľa z PDF (model PDF prečíta → položky → validácia
 * a náhľad; zapíše sa až po Prijať ako AI návrh).
 *
 * Do textov pre klienta nejdú nákupné ceny, prirážky ani zisk (kontext ich vôbec nemá); sumy sú z enginu.
 */
import { z } from '@/lib/zod'

import type { Cislo, Rozpocet } from '@/lib/kalkulacia'
import { eur, fd, pct, vypocitajZakazku } from '@/lib/kalkulacia'
import { cislo, d } from '@/lib/kalkulacia/desatinne'
import type { PorovnanieVerzii } from '@/lib/data/porovnanie'
import type { Operacia } from '@/lib/operacie'
import { naPresnost, novaPolozka, rozdielDavky } from '@/lib/operacie'

import { HLASKY } from './hlasky'
import { MAX_PDF_BAJTOV, MAX_POLOZIEK_IMPORTU } from './konfiguracia'
import { ulozNavrh } from './navrhy'
import { ocistiZoznam } from './ocista'
import { POKYNY } from './prompty'
import { spustiSlucku } from './slucka'
import { dataPoziadavky, jeBezAi, pripravBeh, type KontextPoziadavky } from './spolocne'
import { VETA_NEPLATITELA_PRE_MODEL } from './kontext'
import { normalizuj, normalizujMj } from './text'
import type { NahladImportu, PolozkaImportu, VstupGenerovania, VysledokGenerovania, VysledokImportu } from './typy'

// ---------------------------------------------------------------------------------------------------------------
// Kontext pre texty klientovi (bez nákupu, prirážok a zisku)
// ---------------------------------------------------------------------------------------------------------------

/**
 * Ponuka pre texty klientovi (text ponuky, e-mail): moduly s predajom, termínom a platbami a súčty. Firma, ktorá nie je
 * platiteľ DPH (kolo k10): moduly a súčet bez slova DPH („predaj“, „spolu“) a veta pre model, že suma je konečná.
 */
function kontextPreKlienta(r: Rozpocet, platitelDph: boolean) {
  const v = vypocitajZakazku(r, { platitelDph })
  const moduly = r.moduly
    .filter((m) => m.zapnuty && m.polozky.length > 0)
    .map((m) => ({
      nazov: m.nazov,
      predaj: v.moduly[m.kod]?.predaj.zaokruhlene,
      termin: m.termin.text || (m.termin.rezim === 'datumy' ? `${fd(m.termin.od)} – ${fd(m.termin.do)}` : 'dohodou'),
      platby: m.platby.map((p) => `${pct(p.podiel)} ${p.udalost}`),
    }))
  if (!v.platitelDph) return { moduly, spolu: v.dph.zaklad, dph: VETA_NEPLATITELA_PRE_MODEL }
  return {
    moduly: moduly.map(({ predaj, ...m }) => ({ nazov: m.nazov, predajBezDph: predaj, termin: m.termin, platby: m.platby })),
    spoluBezDph: v.dph.zaklad,
    dph: { sadzba: pct(v.sadzbaDph), suma: v.dph.dph },
    spoluSDph: v.dph.sDph,
    prenesenieDanovejPovinnosti: v.prenesenieDanovejPovinnosti,
  }
}

const SCHEMA_POZNAMOK = {
  type: 'object',
  additionalProperties: false,
  required: ['poznamky'],
  properties: { poznamky: { type: 'array', items: { type: 'string' }, description: 'Poznámky modulu (každá jedna veta).' } },
} as const

function jsonZTextu(text: string): unknown {
  try {
    return JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, '').trim())
  } catch {
    return null
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Zhrnutie zmien – deterministický text (funguje bez AI) a AI zhrnutie
// ---------------------------------------------------------------------------------------------------------------

function znamienko(x: Cislo): string {
  return d(x).gt(0) ? `+${eur(x)}` : eur(x)
}

/** Deterministické zhrnutie porovnania verzií (odrážky). */
export function zhrnutieZmienBezAi(p: PorovnanieVerzii): string {
  if (p.bezZmien) return '- Verzie sa nelíšia.'
  const r: string[] = []
  const z = p.zakazka
  // obe verzie bez DPH (firma nie je platiteľ – kolo k10): jedna suma „Spolu“
  if (!z.platitelDph.stara && !z.platitelDph.nova) r.push(`- Spolu: ${eur(z.bezDph.stara)} → ${eur(z.bezDph.nova)} (${znamienko(z.bezDph.rozdiel)}).`)
  else r.push(`- Spolu bez DPH: ${eur(z.bezDph.stara)} → ${eur(z.bezDph.nova)} (${znamienko(z.bezDph.rozdiel)}), s DPH ${eur(z.sDph.nova)}.`)
  r.push(`- Zisk: ${eur(z.zisk.stara)} → ${eur(z.zisk.nova)} (${znamienko(z.zisk.rozdiel)}).`)
  for (const m of p.moduly) {
    if (d(m.predaj.rozdiel).isZero() && m.pridane + m.odobrate + m.zmenene === 0 && m.zmeny.length === 0) continue
    const casti = [m.pridane ? `pridané ${m.pridane}` : null, m.odobrate ? `odobraté ${m.odobrate}` : null, m.zmenene ? `zmenené ${m.zmenene}` : null].filter(Boolean)
    r.push(`- ${m.nazov}: predaj ${eur(m.predaj.stara)} → ${eur(m.predaj.nova)} (${znamienko(m.predaj.rozdiel)})${casti.length ? `; položky ${casti.join(', ')}` : ''}.`)
  }
  if (p.vymery.zmenene.length > 0) r.push(`- Zmenené výmery: ${p.vymery.zmenene.map((v) => v.nazov).join(', ')}.`)
  return r.join('\n')
}

// ---------------------------------------------------------------------------------------------------------------
// Generovanie textov
// ---------------------------------------------------------------------------------------------------------------

/**
 * Text podľa typu. Zhrnutie zmien má deterministický text aj bez AI; ostatné typy bez AI vrátia pokojný stav.
 * `porovnanie` (zhrnutie zmien) pripraví volajúci cez `porovnajVerzie` (lib/data/verzie.ts).
 */
export async function generuj(k: KontextPoziadavky, vstup: VstupGenerovania, porovnanie?: PorovnanieVerzii | null): Promise<VysledokGenerovania> {
  const r = k.rozpocet
  if (vstup.typ === 'zhrnutie_zmien' && !porovnanie) return { stav: 'chyba', sprava: 'Verzie na porovnanie neexistujú.' }
  if (vstup.typ !== 'zhrnutie_zmien' && !r) return { stav: 'chyba', sprava: HLASKY.zakazkaNeexistuje }
  if (vstup.typ === 'poznamky' && !r?.moduly.some((m) => m.kod === vstup.modul)) return { stav: 'chyba', sprava: HLASKY.modulNeexistuje }

  const beh = await pripravBeh(k, vstup.typ, dataPoziadavky(k), false)
  if (jeBezAi(beh)) {
    if (vstup.typ === 'zhrnutie_zmien' && porovnanie) return { stav: 'ok', typ: vstup.typ, text: zhrnutieZmienBezAi(porovnanie), zoznam: null, ai: false }
    return beh
  }

  const pokyn = vstup.pokyn?.trim() ? `\n\n<pokyn_rozpoctara>${vstup.pokyn.trim().slice(0, 1000)}</pokyn_rozpoctara>` : ''
  let sprava: string
  let format: Record<string, unknown> | null = null
  switch (vstup.typ) {
    case 'text_ponuky':
      sprava = `${POKYNY.text_ponuky}\n\n<ponuka>${JSON.stringify(kontextPreKlienta(r as Rozpocet, k.platitelDph ?? true))}</ponuka>`
      break
    case 'email':
      sprava = `${POKYNY.email}\n\n<ponuka>${JSON.stringify(kontextPreKlienta(r as Rozpocet, k.platitelDph ?? true))}</ponuka>`
      break
    case 'poznamky': {
      const m = (r as Rozpocet).moduly.find((x) => x.kod === vstup.modul)!
      sprava = `${POKYNY.poznamky(m.nazov)}\n\n<modul>${JSON.stringify({ nazov: m.nazov, poznamky: m.poznamky, polozky: m.polozky.map((p) => p.predmet) })}</modul>`
      format = SCHEMA_POZNAMOK as unknown as Record<string, unknown>
      break
    }
    case 'zhrnutie_zmien':
      sprava = `${POKYNY.zhrnutie_zmien}\n\n<porovnanie>${JSON.stringify(porovnanie).slice(0, 60_000)}</porovnanie>`
      break
  }
  const v = await spustiSlucku({ ...beh, nastroje: null, kontext: null, sprava: `${sprava}${pokyn}`, format })
  if (jeBezAi(v)) {
    if (vstup.typ === 'zhrnutie_zmien' && porovnanie) return { stav: 'ok', typ: vstup.typ, text: zhrnutieZmienBezAi(porovnanie), zoznam: null, ai: false }
    return { stav: v.stav, sprava: v.sprava }
  }
  if (v.stav === 'odmietnute') return { stav: 'chyba', sprava: v.sprava }
  if (vstup.typ === 'poznamky') {
    const p = z.object({ poznamky: z.array(z.string().max(4000)).max(50) }).safeParse(jsonZTextu(v.text))
    if (!p.success) return { stav: 'chyba', sprava: HLASKY.chyba }
    const zoznam = ocistiZoznam(p.data.poznamky)
    return { stav: 'ok', typ: vstup.typ, text: zoznam.join('\n'), zoznam, ai: true }
  }
  return { stav: 'ok', typ: vstup.typ, text: v.text.trim(), zoznam: null, ai: true }
}

// ---------------------------------------------------------------------------------------------------------------
// Import cenovej ponuky dodávateľa z PDF
// ---------------------------------------------------------------------------------------------------------------

const SCHEMA_IMPORTU = {
  type: 'object',
  additionalProperties: false,
  required: ['dodavatel', 'datumPonuky', 'mena', 'cenySDph', 'sucet', 'polozky'],
  properties: {
    dodavatel: { type: 'string', description: 'Názov dodávateľa z hlavičky ponuky; prázdne, ak chýba.' },
    datumPonuky: { type: 'string', description: 'Dátum ponuky RRRR-MM-DD; prázdne, ak chýba.' },
    mena: { type: 'string', description: 'Mena cien, napr. EUR.' },
    cenySDph: { type: 'boolean', description: 'true, ak sú jednotkové ceny uvedené iba s DPH.' },
    sucet: { type: 'string', description: 'Celková suma bez DPH z ponuky (číslo s bodkou); prázdne, ak chýba.' },
    polozky: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['predmet', 'mj', 'mnozstvo', 'cenaMj', 'spolu', 'kodProduktu'],
        properties: {
          predmet: { type: 'string' },
          mj: { type: 'string', description: 'MJ ako v dokumente (ks, m2, bm, kpl …).' },
          mnozstvo: { type: 'string', description: 'Množstvo, číslo s bodkou; prázdne, ak chýba.' },
          cenaMj: { type: 'string', description: 'Jednotková cena bez DPH, číslo s bodkou; prázdne, ak chýba.' },
          spolu: { type: 'string', description: 'Suma riadku bez DPH, číslo s bodkou; prázdne, ak chýba.' },
          kodProduktu: { type: 'string', description: 'Kód produktu dodávateľa; prázdne, ak chýba.' },
        },
      },
    },
  },
} as const

const vystupImportuSchema = z.object({
  dodavatel: z.string().max(200),
  datumPonuky: z.string().max(20),
  mena: z.string().max(10),
  cenySDph: z.boolean(),
  sucet: z.string().max(40),
  polozky: z
    .array(z.object({ predmet: z.string().max(500), mj: z.string().max(20), mnozstvo: z.string().max(40), cenaMj: z.string().max(40), spolu: z.string().max(40), kodProduktu: z.string().max(100) }))
    .max(MAX_POLOZIEK_IMPORTU * 2),
})

function cisloPonuky(x: string, druh: 'mnozstvo' | 'cena'): Cislo | null {
  const t = x.replace(/[\s €]/g, '').replace(',', '.')
  if (!/^\d+(\.\d+)?$/.test(t)) return null
  return naPresnost(cislo(d(t)), druh)
}

const MJ_PONUKY: Record<string, string> = { m2: 'm2', 'm²': 'm2', bm: 'bm', m: 'm', ks: 'ks', kus: 'ks', kusy: 'ks', kpl: 'kpl', komplet: 'kpl', sada: 'kpl', bal: 'bal', l: 'l', kg: 'kg', h: 'hod', hod: 'hod' }

/** Overí PDF (veľkosť, hlavička). */
export function overPdf(bajty: Uint8Array): string | null {
  if (bajty.byteLength > MAX_PDF_BAJTOV) return HLASKY.pdfVelke
  const hlavicka = new TextDecoder().decode(bajty.slice(0, 5))
  return hlavicka === '%PDF-' ? null : HLASKY.pdfNeplatne
}

/** Validácia riadkov ponuky (čisté): čísla, MJ, množstvo × cena = suma riadku, súčet. */
export function validujPonuku(vystup: z.infer<typeof vystupImportuSchema>): Pick<NahladImportu, 'polozky' | 'sucetPonuky' | 'sucetPoloziek' | 'problemy'> {
  const problemy: string[] = []
  if (vystup.mena.trim() && normalizuj(vystup.mena) !== 'eur') problemy.push(`Ceny sú v mene ${vystup.mena} – import podporuje iba EUR.`)
  if (vystup.cenySDph) problemy.push('Ceny v ponuke sú s DPH – pred importom ich prepočítajte na ceny bez DPH.')
  if (vystup.polozky.length > MAX_POLOZIEK_IMPORTU) problemy.push(`Ponuka má viac než ${MAX_POLOZIEK_IMPORTU} položiek – importuje sa prvých ${MAX_POLOZIEK_IMPORTU}.`)
  const blokujuce = problemy.length > 0 && (vystup.cenySDph || (vystup.mena.trim() !== '' && normalizuj(vystup.mena) !== 'eur'))
  let sucet = d('0')
  const polozky: PolozkaImportu[] = vystup.polozky.slice(0, MAX_POLOZIEK_IMPORTU).map((p, i) => {
    const chyby: string[] = []
    const predmet = p.predmet.replace(/\s+/g, ' ').trim()
    if (predmet.length < 2) chyby.push('Chýba predmet.')
    const mnozstvo = p.mnozstvo.trim() ? cisloPonuky(p.mnozstvo, 'mnozstvo') : null
    const nakupMj = p.cenaMj.trim() ? cisloPonuky(p.cenaMj, 'cena') : null
    const spolu = p.spolu.trim() ? cisloPonuky(p.spolu, 'cena') : null
    if (p.mnozstvo.trim() && mnozstvo === null) chyby.push('Množstvo nie je číslo.')
    if (nakupMj === null) chyby.push(p.cenaMj.trim() ? 'Cena za MJ nie je číslo.' : 'Chýba cena za MJ.')
    const mjText = normalizujMj(p.mj)
    const mj = MJ_PONUKY[mjText] ?? mjText.slice(0, 20)
    if (mnozstvo !== null && nakupMj !== null && spolu !== null) {
      const vypocet = d(mnozstvo).times(nakupMj)
      const tolerancia = d('0.01').plus(d(spolu).times('0.005'))
      if (vypocet.minus(spolu).abs().gt(tolerancia)) chyby.push(`Množstvo × cena (${eur(vypocet)}) sa nezhoduje so sumou riadku (${eur(spolu)}) – overte čísla v PDF.`)
    }
    if (blokujuce) chyby.push('Ponuka sa nedá importovať (pozri problémy ponuky).')
    if (chyby.length === 0 && nakupMj !== null) sucet = sucet.plus(d(mnozstvo ?? '0').times(nakupMj))
    return { riadok: i + 1, predmet, mj, mnozstvo, nakupMj, spolu, kodProduktu: p.kodProduktu.trim(), problemy: chyby }
  })
  const sucetPonuky = vystup.sucet.trim() ? cisloPonuky(vystup.sucet, 'cena') : null
  const sucetPoloziek = cislo(sucet.toDecimalPlaces(2))
  if (sucetPonuky !== null && polozky.every((p) => p.problemy.length === 0) && d(sucetPonuky).minus(sucet).abs().gt('0.05')) {
    problemy.push(`Súčet položiek (${eur(sucetPoloziek)}) sa nezhoduje so súčtom ponuky (${eur(sucetPonuky)}) – niektorá položka mohla chýbať.`)
  }
  return { polozky, sucetPonuky, sucetPoloziek, problemy }
}

/**
 * Import ponuky dodávateľa: model prečíta PDF, riadky sa overia a z platných vznikne návrh „pridať položky“ do
 * zvoleného modulu (nová sekcia „Ponuka {dodávateľ}“ alebo existujúca sekcia). Nič sa nezapíše bez Prijať.
 */
export async function importujPonuku(
  k: KontextPoziadavky,
  pdf: { nazov: string; bajty: Uint8Array },
  ciel: { modulKod: string; sekciaId?: string | null },
): Promise<VysledokImportu> {
  const r = k.rozpocet
  const m = r?.moduly.find((x) => x.kod === ciel.modulKod)
  if (!r || !m) return { stav: 'chyba', sprava: HLASKY.modulNeexistuje }
  if (ciel.sekciaId && !m.sekcie.some((s) => s.id === ciel.sekciaId)) return { stav: 'chyba', sprava: 'Sekcia v module neexistuje.' }
  const chybaPdf = overPdf(pdf.bajty)
  if (chybaPdf) return { stav: 'chyba', sprava: chybaPdf }

  const beh = await pripravBeh(k, 'import_ponuky', dataPoziadavky(k), false)
  if (jeBezAi(beh)) return beh
  const v = await spustiSlucku({
    ...beh,
    nastroje: null,
    kontext: null,
    format: SCHEMA_IMPORTU as unknown as Record<string, unknown>,
    sprava: [
      { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: Buffer.from(pdf.bajty).toString('base64') }, title: pdf.nazov.slice(0, 200) },
      { type: 'text', text: POKYNY.import_ponuky },
    ],
  })
  if (jeBezAi(v)) return { stav: v.stav, sprava: v.sprava }
  if (v.stav === 'odmietnute') return { stav: 'chyba', sprava: v.sprava }
  const vystup = vystupImportuSchema.safeParse(jsonZTextu(v.text))
  if (!vystup.success) return { stav: 'chyba', sprava: 'Z PDF sa nepodarilo prečítať položky ponuky.' }

  const overene = validujPonuku(vystup.data)
  const dodavatel = vystup.data.dodavatel.trim().slice(0, 200)
  const datum = /^\d{4}-\d{2}-\d{2}$/.test(vystup.data.datumPonuky.trim()) ? vystup.data.datumPonuky.trim() : null
  const platne = overene.polozky.filter((p) => p.problemy.length === 0)
  let navrh: NahladImportu['navrh'] = null
  if (platne.length > 0) {
    const noveId = k.noveId ?? (() => crypto.randomUUID())
    const ops: Operacia[] = []
    let sekciaId = ciel.sekciaId ?? null
    if (!sekciaId) {
      sekciaId = noveId()
      ops.push({ typ: 'sekcia.pridaj', modul: m.kod, sekcia: { id: sekciaId, nazov: `Ponuka ${dodavatel || 'dodávateľa'}${datum ? ` ${fd(datum)}` : ''}`.slice(0, 200) } })
    }
    for (const p of platne) {
      ops.push({
        typ: 'polozka.pridaj',
        modul: m.kod,
        sekciaId,
        polozka: novaPolozka(noveId(), {
          predmet: p.predmet,
          mj: p.mj,
          mnozstvo: p.mnozstvo,
          nakupMj: p.nakupMj,
          dodavatel,
          udaje: p.kodProduktu ? { kodProduktu: p.kodProduktu } : {},
        }),
      })
    }
    const rozdiel = rozdielDavky(r, ops, { minimalnaPrirazka: k.minimalnaPrirazka })
    if (rozdiel.ok) {
      navrh = await ulozNavrh(k.db, {
        verziaId: k.verziaId,
        modulKod: m.kod,
        ktoId: k.pouzivatelId,
        rozpocet: r,
        navrh: {
          typ: 'import',
          nazov: `Import ponuky ${dodavatel || pdf.nazov}`.slice(0, 120),
          modul: m.kod,
          operacie: ops,
          rozdiel: rozdiel.rozdiel,
          vysvetlenie: `${platne.length} položiek z ponuky dodávateľa; ceny podľa PDF, overené kontrolou množstvo × cena.`,
          zdroje: [{ typ: 'ponuka', popis: `ponuka dodávateľa ${dodavatel || ''} (${pdf.nazov})`.replace(/\s+/g, ' '), subor: pdf.nazov }],
          povod: 'ai',
        },
      })
      await beh.priradNavrh(v.spotrebaIds, navrh.id)
    }
  }
  return { stav: 'ok', subor: pdf.nazov, dodavatel, datumPonuky: datum, ...overene, navrh }
}
