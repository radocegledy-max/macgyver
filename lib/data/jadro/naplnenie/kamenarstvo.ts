/**
 * Naplnenie konfigurátora 06 Kamenárstvo (docs/KONFIGURATOR-VYROBKY.md §9) – doplní definičný balík D4: nahradí `null` objektom
 * naplnenia (`NaplnenieModulu` z `./typy`, vzor a postup v `register.ts`). Kým je `null`, register modul preskočí
 * a modul `kamenarstvo` ostáva bez definície (generický konfigurátor).
 */
import type { NaplnenieModulu } from './typy'

export const NAPLNENIE_KAMENARSTVO: NaplnenieModulu | null = null
