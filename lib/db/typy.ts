import type * as s from './schema/index.ts'

/**
 * Typy riadkov tabuliek (výsledok `select` = `…Riadok`, vstup `insert` = `Novy…Riadok`).
 * Čísla `numeric` sú reťazce, `null` = bez hodnoty. Doménové typy (`Polozka`, `Modul` …)
 * sú v lib/kalkulacia; prevod riadok ↔ doména robí dátová vrstva.
 */

export type PouzivatelRiadok = typeof s.pouzivatel.$inferSelect
export type RelaciaRiadok = typeof s.relacia.$inferSelect

export type FirmaRiadok = typeof s.firma.$inferSelect
export type NovaFirmaRiadok = typeof s.firma.$inferInsert

export type ZakazkaRiadok = typeof s.zakazka.$inferSelect
export type NovaZakazkaRiadok = typeof s.zakazka.$inferInsert
export type ZakazkaKlientRiadok = typeof s.zakazkaKlient.$inferSelect
export type NovyZakazkaKlientRiadok = typeof s.zakazkaKlient.$inferInsert
export type VykresRiadok = typeof s.vykres.$inferSelect
export type NovyVykresRiadok = typeof s.vykres.$inferInsert

export type VerziaRozpoctuRiadok = typeof s.verziaRozpoctu.$inferSelect
export type NovaVerziaRozpoctuRiadok = typeof s.verziaRozpoctu.$inferInsert
export type ModulRiadok = typeof s.modul.$inferSelect
export type NovyModulRiadok = typeof s.modul.$inferInsert
export type SekciaRiadok = typeof s.sekcia.$inferSelect
export type NovaSekciaRiadok = typeof s.sekcia.$inferInsert
export type PolozkaRiadok = typeof s.polozka.$inferSelect
export type NovaPolozkaRiadok = typeof s.polozka.$inferInsert
export type VymeraRiadok = typeof s.vymera.$inferSelect
export type NovaVymeraRiadok = typeof s.vymera.$inferInsert
export type MiestnostRiadok = typeof s.miestnost.$inferSelect
export type NovaMiestnostRiadok = typeof s.miestnost.$inferInsert

export type DodavatelRiadok = typeof s.dodavatel.$inferSelect
export type NovyDodavatelRiadok = typeof s.dodavatel.$inferInsert
export type KatalogPolozkaRiadok = typeof s.katalogPolozka.$inferSelect
export type NovaKatalogPolozkaRiadok = typeof s.katalogPolozka.$inferInsert
export type KatalogCenaRiadok = typeof s.katalogCena.$inferSelect
export type NovaKatalogCenaRiadok = typeof s.katalogCena.$inferInsert

export type AuditLogRiadok = typeof s.auditLog.$inferSelect
export type NovyAuditLogRiadok = typeof s.auditLog.$inferInsert
export type UlozenaDavkaRiadok = typeof s.ulozenaDavka.$inferSelect
export type AiNavrhRiadok = typeof s.aiNavrh.$inferSelect
export type NovyAiNavrhRiadok = typeof s.aiNavrh.$inferInsert
export type AiSpotrebaRiadok = typeof s.aiSpotreba.$inferSelect
export type NovaAiSpotrebaRiadok = typeof s.aiSpotreba.$inferInsert
export type NastaveniaRiadok = typeof s.nastavenia.$inferSelect
export type MernaJednotkaRiadok = typeof s.mernaJednotka.$inferSelect
export type SablonaSekcieRiadok = typeof s.sablonaSekcie.$inferSelect
export type SablonaMiestnostiRiadok = typeof s.sablonaMiestnosti.$inferSelect
export type NastavenieModuluRiadok = typeof s.nastavenieModulu.$inferSelect
export type KonfiguratorDefiniciaRiadok = typeof s.konfiguratorDefinicia.$inferSelect
export type NovaKonfiguratorDefiniciaRiadok = typeof s.konfiguratorDefinicia.$inferInsert

export type StavZakazky = (typeof s.stavZakazky.enumValues)[number]
export type StavVerzie = (typeof s.stavVerzie.enumValues)[number]
export type SkupinaModulu = (typeof s.skupinaModulu.enumValues)[number]
export type RezimCeny = (typeof s.rezimCeny.enumValues)[number]
export type ZdrojZmeny = (typeof s.zdrojZmeny.enumValues)[number]
export type StavAiNavrhu = (typeof s.stavAiNavrhu.enumValues)[number]
export type ZdrojCeny = (typeof s.zdrojCeny.enumValues)[number]

export type { PlatbaModuluJson, TerminModuluJson, UdajePolozkyJson, VolbyModuluJson, VypocetMiestnostiJson } from './schema/rozpocet.ts'
export type { UdajeCennikaJson } from './schema/katalog.ts'
