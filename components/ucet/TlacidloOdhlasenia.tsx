'use client'

import { useState } from 'react'
import { authKlient } from '@/lib/auth/klient'

/** Odhlásenie (napr. na stránke vynútenej zmeny hesla). */
export function TlacidloOdhlasenia({ className }: { className?: string }) {
  const [odosiela, setOdosiela] = useState(false)
  return (
    <button
      type="button"
      disabled={odosiela}
      className={className ?? 'h-11 rounded-xl px-2 text-sm font-semibold text-ink-2 hover:text-ink'}
      onClick={async () => {
        setOdosiela(true)
        try {
          await authKlient.signOut()
        } finally {
          // úplné načítanie zahodí stránky prihláseného používateľa z pamäte klientského routera
          // eslint-disable-next-line @next/next/no-location-assign-relative-destination
          window.location.assign('/prihlasenie')
        }
      }}
    >
      {odosiela ? 'Odhlasujem…' : 'Odhlásiť sa'}
    </button>
  )
}
