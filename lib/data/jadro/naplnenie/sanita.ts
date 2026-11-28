/**
 * Naplnenie konfigurátora 09 Batérie / sanita / obklad / dlažba / radiátory (docs/KONFIGURATOR-SANITA.md §4) – doplní definičný balík D1: nahradí `null` objektom
 * naplnenia (`NaplnenieModulu` z `./typy`, vzor a postup v `register.ts`). Kým je `null`, register modul preskočí
 * a modul `baterie-sanita-obklad-dlazba-radiatory` ostáva bez definície (generický konfigurátor).
 */
import type { NaplnenieModulu } from './typy'

export const NAPLNENIE_SANITA: NaplnenieModulu | null = null
