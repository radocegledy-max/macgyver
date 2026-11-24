import { relations } from 'drizzle-orm'
import { aiNavrh, aiSpotreba } from './ai.ts'
import { auditLog } from './audit.ts'
import { dvojfaktor, pouzivatel, relacia, ucetPrihlasenia } from './auth.ts'
import { firma } from './firma.ts'
import { dodavatel, katalogCena, katalogPolozka } from './katalog.ts'
import { miestnost, modul, polozka, sekcia, verziaRozpoctu, vymera } from './rozpocet.ts'
import { vykres, zakazka, zakazkaKlient } from './zakazka.ts'

/**
 * Vzťahy pre relačné dotazy Drizzle (`db.query.zakazka.findFirst({ with: … })`).
 * Iba hierarchia dát; odkazy „kto zmenil“ sa načítavajú joinom, ak treba.
 */

export const pouzivatelVztahy = relations(pouzivatel, ({ many }) => ({
  relacie: many(relacia),
  ucty: many(ucetPrihlasenia),
  dvojfaktor: many(dvojfaktor),
  zakazky: many(zakazka, { relationName: 'zodpovedny' }),
}))

export const relaciaVztahy = relations(relacia, ({ one }) => ({
  pouzivatel: one(pouzivatel, { fields: [relacia.userId], references: [pouzivatel.id] }),
}))

export const ucetPrihlaseniaVztahy = relations(ucetPrihlasenia, ({ one }) => ({
  pouzivatel: one(pouzivatel, { fields: [ucetPrihlasenia.userId], references: [pouzivatel.id] }),
}))

export const dvojfaktorVztahy = relations(dvojfaktor, ({ one }) => ({
  pouzivatel: one(pouzivatel, { fields: [dvojfaktor.userId], references: [pouzivatel.id] }),
}))

export const firmaVztahy = relations(firma, ({ many }) => ({
  zakazky: many(zakazka),
}))

export const zakazkaVztahy = relations(zakazka, ({ one, many }) => ({
  klient: one(zakazkaKlient, { fields: [zakazka.id], references: [zakazkaKlient.zakazkaId] }),
  firma: one(firma, { fields: [zakazka.firmaId], references: [firma.id] }),
  zodpovedny: one(pouzivatel, {
    fields: [zakazka.zodpovednyId],
    references: [pouzivatel.id],
    relationName: 'zodpovedny',
  }),
  verzie: many(verziaRozpoctu),
  vykresy: many(vykres),
}))

export const zakazkaKlientVztahy = relations(zakazkaKlient, ({ one }) => ({
  zakazka: one(zakazka, { fields: [zakazkaKlient.zakazkaId], references: [zakazka.id] }),
}))

export const vykresVztahy = relations(vykres, ({ one }) => ({
  zakazka: one(zakazka, { fields: [vykres.zakazkaId], references: [zakazka.id] }),
}))

export const verziaRozpoctuVztahy = relations(verziaRozpoctu, ({ one, many }) => ({
  zakazka: one(zakazka, { fields: [verziaRozpoctu.zakazkaId], references: [zakazka.id] }),
  zdrojovaVerzia: one(verziaRozpoctu, {
    fields: [verziaRozpoctu.zdrojovaVerziaId],
    references: [verziaRozpoctu.id],
    relationName: 'zdrojova_verzia',
  }),
  odvodeneVerzie: many(verziaRozpoctu, { relationName: 'zdrojova_verzia' }),
  moduly: many(modul),
  vymery: many(vymera),
  miestnosti: many(miestnost),
  aiNavrhy: many(aiNavrh),
}))

export const modulVztahy = relations(modul, ({ one, many }) => ({
  verzia: one(verziaRozpoctu, { fields: [modul.verziaId], references: [verziaRozpoctu.id] }),
  sekcie: many(sekcia),
  polozky: many(polozka),
}))

export const sekciaVztahy = relations(sekcia, ({ one, many }) => ({
  modul: one(modul, { fields: [sekcia.modulId], references: [modul.id] }),
  polozky: many(polozka),
}))

export const polozkaVztahy = relations(polozka, ({ one }) => ({
  modul: one(modul, { fields: [polozka.modulId], references: [modul.id] }),
  sekcia: one(sekcia, { fields: [polozka.sekciaId], references: [sekcia.id] }),
  katalogPolozka: one(katalogPolozka, { fields: [polozka.katalogPolozkaId], references: [katalogPolozka.id] }),
}))

export const vymeraVztahy = relations(vymera, ({ one }) => ({
  verzia: one(verziaRozpoctu, { fields: [vymera.verziaId], references: [verziaRozpoctu.id] }),
  miestnost: one(miestnost, { fields: [vymera.miestnostId], references: [miestnost.id] }),
}))

export const miestnostVztahy = relations(miestnost, ({ one, many }) => ({
  verzia: one(verziaRozpoctu, { fields: [miestnost.verziaId], references: [verziaRozpoctu.id] }),
  vymery: many(vymera),
}))

export const dodavatelVztahy = relations(dodavatel, ({ many }) => ({
  katalogPolozky: many(katalogPolozka),
}))

export const katalogPolozkaVztahy = relations(katalogPolozka, ({ one, many }) => ({
  dodavatel: one(dodavatel, { fields: [katalogPolozka.dodavatelId], references: [dodavatel.id] }),
  ceny: many(katalogCena),
}))

export const katalogCenaVztahy = relations(katalogCena, ({ one }) => ({
  katalogPolozka: one(katalogPolozka, { fields: [katalogCena.katalogPolozkaId], references: [katalogPolozka.id] }),
  dodavatel: one(dodavatel, { fields: [katalogCena.dodavatelId], references: [dodavatel.id] }),
  zdrojZakazka: one(zakazka, { fields: [katalogCena.zdrojZakazkaId], references: [zakazka.id] }),
}))

export const aiNavrhVztahy = relations(aiNavrh, ({ one }) => ({
  verzia: one(verziaRozpoctu, { fields: [aiNavrh.verziaId], references: [verziaRozpoctu.id] }),
  modul: one(modul, { fields: [aiNavrh.modulId], references: [modul.id] }),
}))

export const aiSpotrebaVztahy = relations(aiSpotreba, ({ one }) => ({
  pouzivatel: one(pouzivatel, { fields: [aiSpotreba.pouzivatelId], references: [pouzivatel.id] }),
}))

export const auditLogVztahy = relations(auditLog, ({ one }) => ({
  kto: one(pouzivatel, { fields: [auditLog.ktoId], references: [pouzivatel.id] }),
}))
