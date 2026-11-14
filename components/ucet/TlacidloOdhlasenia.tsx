'use client'

import { useState } from 'react'
import { Button, type ButtonSize, type ButtonVariant } from '@/components/ui/Button'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { hlaskaChyby } from '@/lib/auth/hlasky'
import { authKlient } from '@/lib/auth/klient'

/**
 * Odhlásiť sa (Môj účet, vynútená zmena hesla): zruší reláciu a úplne načíta /prihlasenie (zahodí stránky prihláseného
 * používateľa z pamäte klientského routera). Keď sa odhlásenie nepodarí, ostane na stránke a chybu ukáže v riadku
 * stavu pod tlačidlom.
 */
export function TlacidloOdhlasenia({ variant = 'secondary', size, plnaSirka = false }: { variant?: ButtonVariant; size?: ButtonSize; /** cez celú šírku úzkeho stĺpca (od 1 280 px) */ plnaSirka?: boolean }) {
  const [odosiela, setOdosiela] = useState(false)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)

  async function odhlasit() {
    setHlasenie(null)
    setOdosiela(true)
    let chyba: string | null = null
    try {
      const { error } = await authKlient.signOut()
      if (error) chyba = hlaskaChyby(error)
    } catch {
      chyba = hlaskaChyby({ status: 0 })
    }
    if (chyba === null) {
      // tlačidlo ostane „Odhlasujem…“, kým sa prihlásenie nenačíta
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign('/prihlasenie')
      return
    }
    setHlasenie({ druh: 'chyba', text: chyba })
    setOdosiela(false)
  }

  return (
    <div>
      <Button variant={variant} size={size} onClick={odhlasit} disabled={odosiela} className={plnaSirka ? 'xl:w-full' : undefined}>
        {odosiela ? 'Odhlasujem…' : 'Odhlásiť sa'}
      </Button>
      <RiadokStavu hlasenie={hlasenie} />
    </div>
  )
}
