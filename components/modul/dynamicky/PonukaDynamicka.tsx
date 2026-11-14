'use client'

import { PonukaAkcii, type PolozkaPonuky } from '@/components/ui/PonukaAkcii'
import { bezSnimkyCien, maCoZmazat, zacatOdznova } from '@/lib/konfigurator/dynamicky/akcie'
import { trasaKonfiguratora } from '@/lib/pohlady/sprava'
import { useKonfigurator } from '../KonfiguratorKontext'
import { useDynamicky } from './KontextDynamicky'

/**
 * Ponuka ⋯ dynamického konfigurátora (docs/KONFIGURATOR-DYNAMICKY.md §6.5) vpravo v páse krokov: Upraviť v tabuľke,
 * Zobraziť náklad a zisk (prepínač), Načítať aktuálne ceny z cenníka (snímka cien sa nahradí – jedno Vrátiť), Začať
 * odznova (bez potvrdenia, oznam s Vrátiť) a pre Admina Nastavenia konfigurátora. Správa sekcií a „Uložiť výber ako
 * zostavu“ tu nie sú – sekcie vznikajú samy. Čitateľ: Upraviť v tabuľke a Zobraziť náklad a zisk.
 */
export function PonukaDynamicka() {
  const { kod, katalog, prejdi, interne, nastavInterne } = useKonfigurator()
  const { konfig, zmen, upravy, data, otvor } = useDynamicky()
  const polozky: PolozkaPonuky[] = [
    { text: 'Upraviť v tabuľke', onClick: () => prejdi({ pohlad: 'tabulka' }), rz: 'upravit-v-tabulke' },
    {
      druh: 'prepinac',
      text: (
        <span className="block">
          Zobraziť náklad a zisk
          <span className="block text-[13px] font-medium text-ink-2">nákup a prirážka – vidíte iba vy, klient nie</span>
        </span>
      ),
      zapnuty: interne,
      onClick: () => nastavInterne(!interne),
      rz: 'prepinac-internych',
    },
  ]
  if (upravy) {
    polozky.push(
      { druh: 'oddelovac' },
      {
        text: 'Načítať aktuálne ceny z cenníka',
        disabled: data.konfigurator.cenyDefinicie === null,
        onClick: () => zmen(bezSnimkyCien(konfig, data.konfigurator.cenyDefinicie), { oznam: 'Ceny načítané z aktuálneho cenníka' }),
        rz: 'nacitat-ceny',
      },
      {
        text: 'Začať odznova',
        disabled: !maCoZmazat(konfig),
        onClick: () => {
          if (zmen(zacatOdznova(konfig), { oznam: 'Všetko odobraté' })) otvor(null)
        },
        rz: 'zacat-odznova',
      },
    )
  }
  if (data.admin) polozky.push({ druh: 'oddelovac' }, { druh: 'odkaz', text: 'Nastavenia konfigurátora', href: trasaKonfiguratora(kod), rz: 'nastavenia-konfiguratora' })
  return <PonukaAkcii polozky={polozky} nazov={`Ďalšie akcie – ${katalog.nazov}`} zarovnanie="vpravo" rz="ponuka-dynamicka" />
}
