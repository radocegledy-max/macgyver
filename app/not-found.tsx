import type { Metadata } from 'next'
import { RamMimoAplikacie } from '@/components/shell/RamMimoAplikacie'
import { ButtonLink } from '@/components/ui/Button'
import { HlavickaObrazovky } from '@/components/ui/HlavickaObrazovky'
import { TichyBlok } from '@/components/ui/TichyBlok'
import { TRASY } from '@/lib/moduly'

export const metadata: Metadata = { title: 'Stránka sa nenašla' }

/**
 * Stránka 404 vo Vzhľade B (namiesto predvolenej stránky Next.js, ktorá má vložené štýly a v konzole hlási porušenie
 * CSP): tmavý panel s logom (`RamMimoAplikacie`), tichý kontext „Chyba 404“, nadpis, jedna veta a tichý box s jedným
 * činom – Na zákazky (neprihláseného presmeruje prihlásenie). Používa ju každé `notFound()` aj neznáma adresa.
 */
export default function NenajdenaStranka() {
  return (
    <RamMimoAplikacie rz="nenajdene">
      <HlavickaObrazovky nadtitul="Chyba 404" nadpis="Táto stránka neexistuje" popis="Adresa je zlá alebo stránka medzitým zanikla." />
      <TichyBlok ikona="hladat" className="mt-6 max-w-[760px]">
        <p className="min-w-0 flex-[1_1_320px] text-sm font-medium text-ink-2">
          Pokračujte zo Zákaziek – v aplikácii nájdete zákazku, konfigurátor aj obrazovku Správy cez Hľadať (<span className="font-bold text-ink">Ctrl K</span>).
        </p>
        <ButtonLink href={TRASY.zakazky}>Na zákazky</ButtonLink>
      </TichyBlok>
    </RamMimoAplikacie>
  )
}
