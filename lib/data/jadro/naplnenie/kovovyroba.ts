/**
 * Naplnenie konfigurátora 08 Kovovýroba (docs/KONFIGURATOR-VYROBKY.md §9) – doplní definičný balík D4: nahradí `null` objektom
 * naplnenia (`NaplnenieModulu` z `./typy`, vzor a postup v `register.ts`). Kým je `null`, register modul preskočí
 * a modul `kovovyroba` ostáva bez definície (generický konfigurátor).
 */
import type { NaplnenieModulu } from './typy'

export const NAPLNENIE_KOVOVYROBA: NaplnenieModulu | null = null
