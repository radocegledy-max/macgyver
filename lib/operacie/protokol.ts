/**
 * Protokol ukladania dávok operácií (klient → server). Bez závislosti na Reacte – importuje ho obchod na klientovi
 * aj server action / API trasa na serveri.
 *
 * Pravidlá:
 * - `Davka.id` je idempotentný kľúč: server, ktorý dávku s týmto id už uložil, vráti rovnaký výsledok a neuloží ju znova
 *   (klient ju po chybe siete posiela opakovane).
 * - `ocakavaneVerzie` obsahuje verziu riadku, ktorú klient videl, pre každú entitu z `dotknuteEntity(operacie)`;
 *   null = entita je nová (nesmie existovať). Server pri nezhode vráti `konflikt`.
 * - Server dávku overí (`davkaSchema`), aplikuje (`aplikujDavku`) v jednej transakcii, zvýši verzie dotknutých riadkov
 *   a zapíše AuditLog so zdrojom „ručne“ alebo „AI“ a príznakom späť/znova.
 */
import { z } from '@/lib/zod'

import type { Rozpocet } from '@/lib/kalkulacia'

import type { KlucEntity } from './entity'
import { idSchema, operacieSchema, rozpocetSchema } from './schemy'
import type { Operacia } from './typy'

export type ZdrojZmeny = 'rucne' | 'ai'

/** Verzia riadku entity zo servera (celé číslo, zvyšuje sa pri každej zmene). */
export type VerzieEntit = Record<KlucEntity, number>

export type Davka = {
  /** idempotentný kľúč dávky (UUID od klienta) */
  id: string
  /** id verzie rozpočtu (VerziaRozpočtu), ktorej sa dávka týka */
  verziaRozpoctuId: string
  operacie: Operacia[]
  /** kľúč entity → verzia, ktorú klient videl; null = nová entita */
  ocakavaneVerzie: Record<KlucEntity, number | null>
  /** „rucne“ = používateľ (aj Späť a Znova), „ai“ = prijatý návrh AI */
  zdroj: ZdrojZmeny
  /** dávka vznikla tlačidlom Späť alebo Znova (do AuditLogu) */
  spatZnova: 'spat' | 'znova' | null
  /** id prijatého návrhu (AI návrh, príkaz, plán sprievodcu), inak null */
  navrhId: string | null
}

export type KonfliktUlozenia = {
  ok: false
  dovod: 'konflikt'
  /** kľúč entity, ktorej verzia nesedela */
  entita: KlucEntity
  /** meno používateľa, ktorý riadok zmenil */
  kto: string
  /** kedy (ISO 8601 s časovou zónou) */
  kedy: string
  /** aktuálny stav verzie rozpočtu na serveri a verzie všetkých jeho entít */
  aktualnyStav: { rozpocet: Rozpocet; verzie: VerzieEntit }
}

export type VysledokUlozenia =
  | {
      ok: true
      /** nové verzie dotknutých entít; null = entita bola odstránená */
      verzie: Record<KlucEntity, number | null>
    }
  | KonfliktUlozenia
  | {
      ok: false
      /**
       * „zamknute“ = verzia je odoslaná (iba na čítanie), „pristup“ = rola nemá právo meniť, „neplatne“ = dávka neprešla,
       * „neprihlaseny“ = prihlásenie skončilo (nič sa neuložilo – obchod zmeny podrží a po prihlásení ich pošle znova)
       */
      dovod: 'zamknute' | 'pristup' | 'neplatne' | 'neprihlaseny'
      /** hláška pre používateľa po slovensky */
      sprava: string
    }

const verziaSchema = z.number().int().nonnegative()
const klucSchema = z.string().min(1).max(200)

/** Schéma dávky – server ňou overí telo požiadavky. */
export const davkaSchema = z.strictObject({
  id: idSchema,
  verziaRozpoctuId: idSchema,
  operacie: operacieSchema,
  ocakavaneVerzie: z.record(klucSchema, verziaSchema.nullable()),
  zdroj: z.enum(['rucne', 'ai']),
  spatZnova: z.enum(['spat', 'znova']).nullable(),
  navrhId: idSchema.nullable(),
})

/** Schéma odpovede servera (klient ju môže overiť, transport ju musí dodržať). */
export const vysledokUlozeniaSchema = z.union([
  z.strictObject({ ok: z.literal(true), verzie: z.record(klucSchema, verziaSchema.nullable()) }),
  z.strictObject({
    ok: z.literal(false),
    dovod: z.literal('konflikt'),
    entita: klucSchema,
    kto: z.string(),
    kedy: z.string(),
    aktualnyStav: z.strictObject({ rozpocet: rozpocetSchema, verzie: z.record(klucSchema, verziaSchema) }),
  }),
  z.strictObject({ ok: z.literal(false), dovod: z.enum(['zamknute', 'pristup', 'neplatne', 'neprihlaseny']), sprava: z.string() }),
])

/** Funkcia, ktorou obchod ukladá dávky (transport dodá dátová vrstva). Výnimka = chyba siete, dávka sa zopakuje. */
export type Ulozit = (davka: Davka) => Promise<VysledokUlozenia>

// kontrola zhody schém s typmi (pri nezhode typecheck zlyhá)
type Rovnake<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false
type Over<T extends true> = T
export type KontrolaProtokolu = [
  Over<Rovnake<z.infer<typeof davkaSchema>, Davka>>,
  Over<Rovnake<z.infer<typeof vysledokUlozeniaSchema>, VysledokUlozenia>>,
]
