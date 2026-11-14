/**
 * Typy operácií (odvodené zo Zod schém) a výsledkov ich aplikovania.
 */
import type { z } from '@/lib/zod'

import type { Miestnost, Modul, Platba, Polozka, Rozpocet, Sekcia, Termin, VypocetMiestnosti, Vymera } from '@/lib/kalkulacia'
import type { KonfigModulu } from '@/lib/kalkulacia/konfigurator/typy'

import type {
  modulSchema,
  operaciaSchema,
  platbaSchema,
  polozkaSchema,
  rozpocetSchema,
  sekciaSchema,
  terminSchema,
  vymeraSchema,
} from './schemy'
import type { konfigModuluSchema, miestnostSchema, vypocetMiestnostiSchema } from './schemy-konfiguratora'

export type Operacia = z.infer<typeof operaciaSchema>
export type TypOperacie = Operacia['typ']
export type OperaciaTypu<T extends TypOperacie> = Extract<Operacia, { typ: T }>

/** Polia položky, ktoré mení `polozka.uprav`. */
export type ZmenyPolozky = OperaciaTypu<'polozka.uprav'>['zmeny']
/** Nová položka v `polozka.pridaj` (bez sekcie a poradia – tie určuje umiestnenie). */
export type NovaPolozka = OperaciaTypu<'polozka.pridaj'>['polozka']
export type ZmenyVymery = OperaciaTypu<'vymera.uprav'>['zmeny']
export type ZmenyModulu = OperaciaTypu<'modul.uprav'>['zmeny']
export type ZmenyRozpoctu = OperaciaTypu<'rozpocet.uprav'>['zmeny']
export type ZmenyMiestnosti = OperaciaTypu<'miestnost.uprav'>['zmeny']
/** Nová miestnosť v `miestnost.pridaj` (bez poradia – určuje ho umiestnenie). */
export type NovaMiestnost = OperaciaTypu<'miestnost.pridaj'>['miestnost']

export type KodChybyOperacie =
  /** operácia nezodpovedá schéme (typ, pole, číslo …) */
  | 'neplatna'
  /** modul, sekcia, položka alebo výmera neexistuje */
  | 'neexistuje'
  /** id alebo kód už v zákazke je */
  | 'duplicita'
  /** výmeru používa väzba alebo výraz, sekcia nie je prázdna */
  | 'pouzivana'
  /** výraz výmery je chybný alebo by vytvoril cyklus */
  | 'vyraz'
  /** umiestnenie („za“, poradie) nesedí */
  | 'umiestnenie'

export type ChybaOperacie = {
  /** index operácie v dávke (od 0) */
  index: number
  /** typ operácie; null, ak ho nebolo možné zistiť */
  typ: TypOperacie | null
  kod: KodChybyOperacie
  /** prečo – jedna veta po slovensky, napr. „Položka „stavba-praca-r999“ v module „stavba-praca“ neexistuje.“ */
  dovod: string
  /** celá hláška s poradím operácie, napr. „Operácia 2 z 3 (polozka.uprav): …“ */
  sprava: string
}

export type VysledokAplikovania =
  | {
      ok: true
      rozpocet: Rozpocet
      /** operácie, ktoré dávku presne vrátia (v poradí, v akom sa majú aplikovať) */
      inverzne: Operacia[]
    }
  | { ok: false; chyba: ChybaOperacie }

// ---------------------------------------------------------------------------------------------------------------
// Kontrola zhody Zod schém s typmi enginu (pri nezhode typecheck zlyhá)
// ---------------------------------------------------------------------------------------------------------------

type Rovnake<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false
type Over<T extends true> = T

export type KontrolaSchem = [
  Over<Rovnake<z.infer<typeof polozkaSchema>, Polozka>>,
  Over<Rovnake<z.infer<typeof sekciaSchema>, Sekcia>>,
  Over<Rovnake<z.infer<typeof terminSchema>, Termin>>,
  Over<Rovnake<z.infer<typeof platbaSchema>, Platba>>,
  Over<Rovnake<z.infer<typeof vymeraSchema>, Vymera>>,
  Over<Rovnake<z.infer<typeof modulSchema>, Modul>>,
  Over<Rovnake<z.infer<typeof rozpocetSchema>, Rozpocet>>,
  Over<Rovnake<z.infer<typeof miestnostSchema>, Miestnost>>,
  Over<Rovnake<z.infer<typeof vypocetMiestnostiSchema>, VypocetMiestnosti>>,
  Over<Rovnake<z.infer<typeof konfigModuluSchema>, KonfigModulu>>,
]
