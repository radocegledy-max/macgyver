/**
 * Naplnenie konfigurátora 07 Okná (docs/KONFIGURATOR-OKNA-DVERE.md §5) – doplní definičný balík D2: nahradí `null` objektom
 * naplnenia (`NaplnenieModulu` z `./typy`, vzor a postup v `register.ts`). Kým je `null`, register modul preskočí
 * a modul `okna` ostáva bez definície (generický konfigurátor).
 */
import type { NaplnenieModulu } from './typy'

export const NAPLNENIE_OKNA: NaplnenieModulu | null = null
