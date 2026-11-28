/**
 * Naplnenie konfigurátora 11 Dvere (docs/KONFIGURATOR-OKNA-DVERE.md §5) – doplní definičný balík D2: nahradí `null` objektom
 * naplnenia (`NaplnenieModulu` z `./typy`, vzor a postup v `register.ts`). Kým je `null`, register modul preskočí
 * a modul `dvere` ostáva bez definície (generický konfigurátor).
 */
import type { NaplnenieModulu } from './typy'

export const NAPLNENIE_DVERE: NaplnenieModulu | null = null
