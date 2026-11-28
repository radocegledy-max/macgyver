/**
 * Naplnenie konfigurátora 17 Klimatizácie (docs/KONFIGURATOR-KLIMATIZACIE.md §4) – doplní definičný balík D2: nahradí `null` objektom
 * naplnenia (`NaplnenieModulu` z `./typy`, vzor a postup v `register.ts`). Kým je `null`, register modul preskočí
 * a modul `klimatizacie` ostáva bez definície (generický konfigurátor).
 */
import type { NaplnenieModulu } from './typy'

export const NAPLNENIE_KLIMATIZACIE: NaplnenieModulu | null = null
