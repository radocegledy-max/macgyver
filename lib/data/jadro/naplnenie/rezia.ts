/**
 * Naplnenie konfigurátora 18 Režijné náklady (docs/KONFIGURATOR-REZIA.md §4) – doplní definičný balík D3: nahradí `null` objektom
 * naplnenia (`NaplnenieModulu` z `./typy`, vzor a postup v `register.ts`). Kým je `null`, register modul preskočí
 * a modul `rezijne-naklady` ostáva bez definície (generický konfigurátor).
 */
import type { NaplnenieModulu } from './typy'

export const NAPLNENIE_REZIA: NaplnenieModulu | null = null
