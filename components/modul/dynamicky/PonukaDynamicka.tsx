'use client'

import { PonukaAkcii, type PolozkaPonuky } from '@/components/ui/PonukaAkcii'
import { maCoZmazat } from '@/lib/konfigurator/dynamicky/akcie'
import { nacitanieCien } from '@/lib/konfigurator/dynamicky/ceny'
import { oznamNacitaniaCien } from '@/lib/pohlady/ponuka'
import { trasaKonfiguratora } from '@/lib/pohlady/sprava'
import { useObchod } from '@/lib/store/react'
import { useKonfigurator } from '../KonfiguratorKontext'
import { useDynamicky } from './KontextDynamicky'

const uuid = () => globalThis.crypto.randomUUID()

/**
 * Ponuka ⋯ dynamického konfigurátora (docs/KONFIGURATOR-DYNAMICKY.md §6.5) vpravo v páse krokov: Upraviť v tabuľke,
 * Zobraziť náklad a zisk (prepínač), Načítať aktuálne ceny z cenníka (snímka cien sa nahradí – jedno Vrátiť; oznam
 * menuje zmenené ceny, bez zmeny „Ceny sú aktuálne – nič sa nezmenilo“ – kolo k23 b-C1), Začať odznova (bez potvrdenia,
 * oznam s Vrátiť; karty iných konfigurátorov z plôch práce povie a štart ich naviaže – kolo k23 a-B10) a pre Admina
 * Nastavenia konfigurátora. Správa sekcií a „Uložiť výber ako zostavu“ tu nie sú – sekcie vznikajú samy. Čitateľ:
 * Upraviť v tabuľke a Zobraziť náklad a zisk.
 */
export function PonukaDynamicka() {
  const { kod, katalog, prejdi, interne, nastavInterne } = useKonfigurator()
  const { konfig, upravy, data, otvor, definicie, vykonajSOznamom, oznamBezZmeny, zacatOdznova } = useDynamicky()
  const obchod = useObchod()
  const nacitajCeny = () => {
    const ceny = data.konfigurator.cenyDefinicie
    if (ceny === null) return
    const n = nacitanieCien(obchod.stav().rozpocet, definicie, { [kod]: ceny }, uuid, [kod])
    if (n.operacie.length === 0) oznamBezZmeny(oznamNacitaniaCien(n))
    else vykonajSOznamom(n.operacie, { oznam: oznamNacitaniaCien(n) })
  }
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
        onClick: nacitajCeny,
        rz: 'nacitat-ceny',
      },
      {
        text: 'Začať odznova',
        disabled: !maCoZmazat(konfig),
        onClick: () => {
          if (zacatOdznova()) otvor(null)
        },
        rz: 'zacat-odznova',
      },
    )
  }
  if (data.admin) polozky.push({ druh: 'oddelovac' }, { druh: 'odkaz', text: 'Nastavenia konfigurátora', href: trasaKonfiguratora(kod), rz: 'nastavenia-konfiguratora' })
  return <PonukaAkcii polozky={polozky} nazov={`Ďalšie akcie – ${katalog.nazov}`} zarovnanie="vpravo" rz="ponuka-kroku" />
}
