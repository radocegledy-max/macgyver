'use client'

import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Button } from '@/components/ui/Button'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { FormularZmenyHesla } from './FormularZmenyHesla'

/**
 * Zmena hesla v Mojom účte: zbalená za jedným tlačidlom „Zmeniť heslo“ (Koncept 3 §1 – čo netreba stále, je za jedným
 * klikom). Formulár sa rozbalí s focusom v poli súčasného hesla; Zrušiť aj úspešná zmena ho zbalia a focus sa vráti na
 * „Zmeniť heslo“. Po zmene sa obnovia prihlásené zariadenia (ostatné relácie mohli zaniknúť).
 */
export function ZmenaHesla() {
  const router = useRouter()
  const [otvorena, setOtvorena] = useState(false)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const tlacidlo = useRef<HTMLButtonElement>(null)

  function zbal(nove: Hlasenie | null) {
    flushSync(() => {
      setOtvorena(false)
      setHlasenie(nove)
    })
    tlacidlo.current?.focus()
  }

  if (otvorena) {
    return (
      <div className="mt-4">
        <FormularZmenyHesla
          vynutena={false}
          onZrus={() => zbal(null)}
          onHotovo={() => {
            zbal({ druh: 'ok', text: 'Heslo je zmenené.' })
            router.refresh()
          }}
        />
      </div>
    )
  }
  return (
    <div className="mt-4">
      <Button
        ref={tlacidlo}
        variant="secondary"
        onClick={() => {
          setHlasenie(null)
          setOtvorena(true)
        }}
      >
        Zmeniť heslo
      </Button>
      <RiadokStavu hlasenie={hlasenie} />
    </div>
  )
}
