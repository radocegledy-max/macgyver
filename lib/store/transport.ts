'use server'

/**
 * Transport ukladania dávok operácií (`Ulozit`, lib/operacie/protokol.ts) – jediné miesto, kadiaľ obchod na klientovi
 * posiela zmeny na server.
 *
 * DOČASNÁ IMPLEMENTÁCIA (kým nie je zlúčená dátová vrstva): server action overí prihlásenie a právo meniť rozpočty,
 * overí dávku schémou (`davkaSchema`) a odpovie úspechom s novými verziami dotknutých entít – **bez zápisu do DB**.
 * Po zlúčení dátovej vrstvy sa telo `ulozit` nahradí uložením dávky v jednej transakcii (kontrola verzií riadkov,
 * AuditLog); podpis ostáva.
 */
import { smieUpravovat, ziskajPouzivatela } from '@/lib/auth/straz'
import type { Davka, VysledokUlozenia } from '@/lib/operacie'
import { davkaSchema, klucOperacie } from '@/lib/operacie'

import { TEXTY } from './texty'

/** Uloží dávku operácií (server action). Výnimka = chyba siete – obchod dávku zopakuje. */
export async function ulozit(davka: Davka): Promise<VysledokUlozenia> {
  const pouzivatel = await ziskajPouzivatela()
  if (!pouzivatel || !(await smieUpravovat(pouzivatel))) return { ok: false, dovod: 'pristup', sprava: TEXTY.ibaCitanie }

  const overena = davkaSchema.safeParse(davka)
  if (!overena.success) return { ok: false, dovod: 'neplatne', sprava: TEXTY.neplatne }

  // nová verzia každej dotknutej entity; odstránená entita → null
  const odstranene = new Set(overena.data.operacie.filter((op) => op.typ.endsWith('.odstran')).map(klucOperacie))
  const verzie = Object.fromEntries(
    Object.entries(overena.data.ocakavaneVerzie).map(([kluc, videna]) => [kluc, odstranene.has(kluc) ? null : (videna ?? 0) + 1]),
  )
  return { ok: true, verzie }
}
