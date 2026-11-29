/**
 * Skript firmy – dokument krokov (docs/AGENT.md §3): konečná množina krokov overená Zod schémou, uložená ako JSONB
 * (`agent_skript.kroky`, rovnaký prístup ako definícia dynamického konfigurátora). Bez serverových závislostí –
 * používa ju server (uloženie, načítanie), prehliadač (editor v Správe) aj čisté funkcie `lib/agent`.
 *
 * Čísla sú kanonické desatinné reťazce s bodkou (`Cislo`), nikdy `number` ani text z poľa – formuláre ich prevedú
 * samy (`lib/sprava/vstupy`).
 */
import { z } from '@/lib/zod'
import type { Cislo, Platba, Termin } from '@/lib/kalkulacia'
import type { Id, VyskytStartu } from '@/lib/kalkulacia/konfigurator/typy'
import { vyskytStartuSchema } from '@/lib/konfigurator/dynamicky/definicia'
import { idDefinicieSchema, kodModuluSchema, kodVymerySchema, platbaSchema, terminSchema, uuidSchema } from '@/lib/operacie'
import { schemaCisla } from '@/lib/operacie/cisla'
import { d } from '@/lib/kalkulacia/desatinne'
import type { PravidloMnozstva } from '@/lib/zostavy/typy'

/** Najviac krokov skriptu a položiek v jednom kroku (dávka ostane ďaleko pod `NAJVIAC_OPERACII`). */
export const NAJVIAC_KROKOV = 50
export const NAJVIAC_POLOZIEK_KROKU = 300
/** Najviac spúšťacích fráz a dĺžka názvu, frázy a popisu skriptu (rovnako v DB). */
export const NAJVIAC_FRAZ = 10
export const MAX_NAZOV_SKRIPTU = 120
export const MAX_FRAZA = 120
export const MAX_POPIS_SKRIPTU = 300

/** Položka kroku `polozky`: položka cenníka a pravidlo jej množstva; `nazov` = snímka názvu z času uloženia. */
export type PolozkaKroku = { katalogPolozkaId: string; nazov: string; pravidlo: PravidloMnozstva }

/** Miestnosť pôvodnej zákazky s kusmi veci (kolo k22 A1): názov, značky šablóny (druh) a kusy v nej. */
export type MiestoKusov = { nazov: string; znacky: string[]; kusy: Cislo }

/**
 * Kde boli kusy veci v pôvodnej zákazke (kolo k22 A1) – iba výskyt, ktorého rozmiestnenie sa nedá povedať značkami ani
 * návrhom (inak by skript v inej zákazke dal všetky kusy na predvolené miesto): miestnosti s kusmi a kusy „Inde“.
 */
export type MiestaKusov = { miestnosti: MiestoKusov[]; inde: Cislo }

/**
 * Zdroj rýchleho štartu dynamického konfigurátora: rýchly štart definície alebo vložené výskyty (bez miestností).
 * `miesta` (kolo k22 A1) = ku každému výskytu, kde boli kusy veci v pôvodnej zákazke (null = rozmiestnenie povedané
 * značkami / návrhom alebo nie vec); skript uložený pred k22 ho nemá (vtedy kusy podľa návrhu dlaždice).
 */
export type StartKroku = { druh: 'definicia'; id: Id } | { druh: 'vyskyty'; vyskyty: VyskytStartu[]; miesta?: (MiestaKusov | null)[] }

export type KrokSkriptu =
  /** zapne vymenované konfigurátory */
  | { druh: 'konfiguratory'; kody: string[] }
  /** pridá zostavu konfigurátora (predvolený výber, množstvá z výmer – ako panel zostavy) */
  | { druh: 'zostava'; modul: string; zostavaId: string; nazov: string }
  /** pridá položky cenníka do konfigurátora s pravidlom množstva */
  | { druh: 'polozky'; modul: string; polozky: PolozkaKroku[] }
  /** v dynamickom konfigurátore použije rýchly štart definície alebo vložené výskyty */
  | { druh: 'rychlyStart'; modul: string; nazov: string; start: StartKroku }
  /** nastaví prirážku konfigurátora (podiel, „0.25“ = 25 %) */
  | { druh: 'prirazka'; modul: string; prirazka: Cislo }
  /** poznámky, termín, splátky konfigurátora (iba uvedené polia) */
  | { druh: 'texty'; modul: string; poznamky?: string[]; termin?: Termin; platby?: Platba[] }

export type DruhKroku = KrokSkriptu['druh']

export type DokumentSkriptu = { kroky: KrokSkriptu[] }

// ---------------------------------------------------------------------------------------------------------------
// Schéma
// ---------------------------------------------------------------------------------------------------------------

const neprazdny = (max: number, nazov: string) =>
  z
    .string()
    .max(max, { error: `${nazov} smie mať najviac ${max} znakov.` })
    .refine((x) => /\S/.test(x), { error: `${nazov} nesmie byť prázdny.` })

const koeficientSchema = schemaCisla('mnozstvo', 'Koeficient výmery').refine((x) => d(x).gt(0) && d(x).lte(100), {
  error: 'Koeficient musí byť väčší ako 0 a najviac 100.',
})

export const pravidloKrokuSchema: z.ZodType<PravidloMnozstva> = z.discriminatedUnion('druh', [
  z.strictObject({ druh: z.literal('cennik') }),
  z.strictObject({
    druh: z.literal('pevne'),
    mnozstvo: schemaCisla('mnozstvo', 'Pevné množstvo').refine((x) => d(x).gt(0), { error: 'Pevné množstvo musí byť väčšie ako 0.' }),
  }),
  z.strictObject({ druh: z.literal('vymera'), kod: kodVymerySchema, koeficient: koeficientSchema }),
])

const polozkaKrokuSchema = z.strictObject({
  katalogPolozkaId: uuidSchema,
  nazov: z.string().max(500),
  pravidlo: pravidloKrokuSchema,
})

const poznamkySchema = z.array(z.string().max(4000)).max(50)

/** Miesta kusov veci z pôvodnej zákazky (kolo k22 A1) – názvy a značky miestností, kusy celé kladné, „Inde“ ≥ 0. */
const miestaKusovSchema = z.strictObject({
  miestnosti: z
    .array(
      z.strictObject({
        nazov: z.string().max(200),
        znacky: z.array(z.string().max(60)).max(30),
        kusy: schemaCisla('mnozstvo', 'Kusy').refine((x) => d(x).gt(0) && d(x).isInteger(), { error: 'Kusy musia byť celé kladné číslo.' }),
      }),
    )
    .max(200),
  inde: schemaCisla('mnozstvo', 'Kusy inde').refine((x) => d(x).isInteger(), { error: 'Kusy musia byť celé číslo.' }),
}) as unknown as z.ZodType<MiestaKusov>


const krokSchema = z.discriminatedUnion('druh', [
  z.strictObject({ druh: z.literal('konfiguratory'), kody: z.array(kodModuluSchema).min(1).max(30) }),
  z.strictObject({ druh: z.literal('zostava'), modul: kodModuluSchema, zostavaId: uuidSchema, nazov: z.string().max(200) }),
  z.strictObject({
    druh: z.literal('polozky'),
    modul: kodModuluSchema,
    polozky: z
      .array(polozkaKrokuSchema)
      .min(1, { error: 'Krok musí mať aspoň jednu položku.' })
      .max(NAJVIAC_POLOZIEK_KROKU, { error: `Krok smie mať najviac ${NAJVIAC_POLOZIEK_KROKU} položiek.` }),
  }),
  z.strictObject({
    druh: z.literal('rychlyStart'),
    modul: kodModuluSchema,
    nazov: z.string().max(200),
    start: z.discriminatedUnion('druh', [
      z.strictObject({ druh: z.literal('definicia'), id: idDefinicieSchema }),
      z.strictObject({ druh: z.literal('vyskyty'), vyskyty: z.array(vyskytStartuSchema).min(1).max(100), miesta: z.array(miestaKusovSchema.nullable()).max(100).optional() }),
    ]),
  }),
  z.strictObject({ druh: z.literal('prirazka'), modul: kodModuluSchema, prirazka: schemaCisla('prirazka', 'Prirážka') }),
  z
    .strictObject({
      druh: z.literal('texty'),
      modul: kodModuluSchema,
      poznamky: poznamkySchema.optional(),
      termin: terminSchema.optional(),
      platby: z.array(platbaSchema).max(20).optional(),
    })
    .refine((k) => k.poznamky !== undefined || k.termin !== undefined || k.platby !== undefined, { error: 'Krok textov nemá čo nastaviť.' }),
])

/** Kroky skriptu v poradí (1 – 50). */
export const krokySkriptuSchema = z
  .array(krokSchema)
  .min(1, { error: 'Skript musí mať aspoň jeden krok.' })
  .max(NAJVIAC_KROKOV, { error: `Skript smie mať najviac ${NAJVIAC_KROKOV} krokov.` }) as unknown as z.ZodType<KrokSkriptu[]>

export const dokumentSkriptuSchema: z.ZodType<DokumentSkriptu> = z.strictObject({ kroky: krokySkriptuSchema })

/** Názov a frázy skriptu – orezané, bez zdvojených medzier. */
const orezany = (max: number, nazov: string) =>
  z
    .string()
    .transform((t) => t.replace(/\s+/g, ' ').trim())
    .pipe(neprazdny(max, nazov))

export const nazovSkriptuSchema = orezany(MAX_NAZOV_SKRIPTU, 'Názov skriptu')
export const frazySkriptuSchema = z
  .array(orezany(MAX_FRAZA, 'Spúšťacia fráza'))
  .max(NAJVIAC_FRAZ, { error: `Skript smie mať najviac ${NAJVIAC_FRAZ} spúšťacích fráz.` })
  .transform((f) => [...new Map(f.map((x) => [x.toLocaleLowerCase('sk'), x])).values()])
export const popisSkriptuSchema = z
  .string()
  .transform((t) => t.replace(/\s+/g, ' ').trim())
  .pipe(z.string().max(MAX_POPIS_SKRIPTU, { error: `Popis smie mať najviac ${MAX_POPIS_SKRIPTU} znakov.` }))

/** Odkiaľ skript vznikol. */
export type PovodSkriptu = 'rucne' | 'zakazka' | 'ai' | 'zvyklost'

/** Nový skript (server action `ulozSkript`, Správa). */
export const novySkriptSchema = z.strictObject({
  nazov: nazovSkriptuSchema,
  popis: popisSkriptuSchema.prefault(''),
  frazy: frazySkriptuSchema.default([]),
  kroky: krokySkriptuSchema,
})

export type VstupSkriptu = z.input<typeof novySkriptSchema>
export type NovySkript = z.output<typeof novySkriptSchema>

/** Dokument skriptu z DB (JSONB) – neplatný dokument → null (skript sa nespustí, Správa ho ukáže na opravu). */
export function citajKroky(json: unknown): KrokSkriptu[] | null {
  const v = krokySkriptuSchema.safeParse(json)
  return v.success ? v.data : null
}

/** Moduly, ktorých sa skript týka (v poradí prvého výskytu). */
export function modulySkriptu(kroky: readonly KrokSkriptu[]): string[] {
  const out: string[] = []
  for (const k of kroky) for (const m of k.druh === 'konfiguratory' ? k.kody : [k.modul]) if (!out.includes(m)) out.push(m)
  return out
}
