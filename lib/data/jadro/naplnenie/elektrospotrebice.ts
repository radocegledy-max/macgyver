/**
 * Naplnenie konfigurátora 14 Elektrospotrebiče (docs/KONFIGURATOR-SVIETIDLA-KUCHYNA.md §7) – doplní definičný balík D3: nahradí `null` objektom
 * naplnenia (`NaplnenieModulu` z `./typy`, vzor a postup v `register.ts`). Kým je `null`, register modul preskočí
 * a modul `elektrospotrebice` ostáva bez definície (generický konfigurátor).
 */
import type { NaplnenieModulu } from './typy'

export const NAPLNENIE_ELEKTROSPOTREBICE: NaplnenieModulu | null = null
