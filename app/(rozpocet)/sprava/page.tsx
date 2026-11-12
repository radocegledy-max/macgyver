import type { Metadata } from 'next'
import { cache } from 'react'
import { BezOpravnenia } from '@/components/nastavenia/BezOpravnenia'
import { textPoctuCennika } from '@/components/sprava/cennik/stav'
import { PrehladSpravy, type KartaSpravy } from '@/components/sprava/PrehladSpravy'
import { vyzadujPouzivatela } from '@/lib/auth/straz'
import { udajeNastaveni } from '@/lib/data/nastavenia'
import { zoznamPouzivatelov } from '@/lib/data/pouzivatelia'
import { chybajuceUdajeFirmy } from '@/lib/nastavenia/vstupy'
import { obrazovkySpravy, textPoctuPouzivatelov, textStavuAi, textUdajovFirmy, type KlucSpravy } from '@/lib/pohlady/sprava'
import { zoznamCennika } from '@/lib/sprava/akcie'

export const metadata: Metadata = { title: 'Správa' }

type Pocet = () => Promise<string | null>

/** Nastavenia raz za požiadavku (karty Firma a ponuka aj AI). */
const nastavenia = cache(() => udajeNastaveni())

/**
 * Stavy na kartách úvodnej stránky – iba tam, kde sa dajú zistiť lacno (jeden existujúci dotaz dátovej vrstvy).
 * Nová obrazovka Správy sem môže pridať riadok; bez neho má karta iba popis. Zlyhanie dotazu stav iba vynechá.
 */
const POCTY: Partial<Record<KlucSpravy, Pocet>> = {
  cennik: async () => {
    const [vsetky, bezCeny] = await Promise.all([zoznamCennika({ naStranu: 1 }), zoznamCennika({ naStranu: 1, bezCeny: true })])
    return vsetky.ok && bezCeny.ok ? textPoctuCennika(vsetky.spolu, bezCeny.spolu) : null
  },
  pouzivatelia: async () => {
    const v = await zoznamPouzivatelov()
    return v.ok ? textPoctuPouzivatelov(v.pouzivatelia) : null
  },
  firma: async () => {
    const v = await nastavenia()
    return v.ok ? textUdajovFirmy(chybajuceUdajeFirmy(v.nastavenia)) : null
  },
  ai: async () => {
    const v = await nastavenia()
    return v.ok ? textStavuAi(v.nastavenia.ai.zapnute, v.spotreba.spolu.dnes.volania) : null
  },
}

/** Správa – úvodná stránka: karty obrazoviek, ktoré rola vidí. Rola bez nich (Len na čítanie) dostane „Nemáte oprávnenie“. */
export default async function SpravaStranka() {
  const pouzivatel = await vyzadujPouzivatela()
  const obrazovky = obrazovkySpravy(pouzivatel.rola)
  if (obrazovky.length === 0) return <BezOpravnenia nazov="Správa" />
  const karty: KartaSpravy[] = await Promise.all(
    obrazovky.map(async (o) => ({
      kluc: o.kluc,
      nazov: o.nazov,
      popis: o.popis,
      tag: o.tag,
      pocet: await (POCTY[o.kluc as KlucSpravy]?.().catch(() => null) ?? null),
    })),
  )
  return <PrehladSpravy karty={karty} />
}
