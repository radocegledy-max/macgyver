'use client'

import { useEffect } from 'react'
import { ButtonLink } from '@/components/ui/Button'
import { HlavickaObrazovky } from '@/components/ui/HlavickaObrazovky'
import { PRIHLASENY_V_NOVEJ_KARTE } from '@/lib/auth/hlasky'
import { TRASY } from '@/lib/moduly'

/**
 * Prihlásenie v novej karte prešlo (kolo k24 a-A3 – „Prihlásenie skončilo – zmeny sa neuložili · Prihlásiť sa“ pri lište
 * pôvodnej karty): veta „Ste prihlásený – vráťte sa do pôvodnej karty, zmeny sa uložia.“ Pôvodná karta neuložené zmeny
 * pošle pri návrate do nej. `zavriet` = karta sa skúsi sama zavrieť (prehliadač to dovolí karte otvorenej odkazom
 * s jedinou stránkou v histórii) – inak ostane veta. Tichý odkaz pokračuje v tejto karte na Zákazky. `hesloNastavene` =
 * predtým bola vynútená zmena dočasného hesla (kolo k24 a-C5 – „Heslo je nastavené.“).
 */
export function PrihlasenyVNovejKarte({ zavriet = false, hesloNastavene = false }: { zavriet?: boolean; hesloNastavene?: boolean }) {
  useEffect(() => {
    if (zavriet) window.close()
  }, [zavriet])
  return (
    <>
      <HlavickaObrazovky nadpis="Ste prihlásený" popis={<span data-rz="prihlaseny-v-novej-karte">{hesloNastavene ? `Heslo je nastavené. ${PRIHLASENY_V_NOVEJ_KARTE}` : PRIHLASENY_V_NOVEJ_KARTE}</span>} />
      <p className="mt-6 text-sm font-medium text-ink-2">Túto kartu potom môžete zavrieť.</p>
      <ButtonLink href={TRASY.zakazky} variant="link" size="tight" className="-ml-2 mt-3">
        Pokračovať v tejto karte
      </ButtonLink>
    </>
  )
}
