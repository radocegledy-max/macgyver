/**
 * Naplnenie konfigurátora 12 Drez, batéria a vybavenie kuchyne (docs/KONFIGURATOR-SVIETIDLA-KUCHYNA.md §7) – doplní definičný balík D3: nahradí `null` objektom
 * naplnenia (`NaplnenieModulu` z `./typy`, vzor a postup v `register.ts`). Kým je `null`, register modul preskočí
 * a modul `drez-bateria-a-vybavenie-kuchyne` ostáva bez definície (generický konfigurátor).
 */
import type { NaplnenieModulu } from './typy'

export const NAPLNENIE_DREZ: NaplnenieModulu | null = null
