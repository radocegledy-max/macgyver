'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { hlaskaChyby } from '@/lib/auth/hlasky'
import { authKlient } from '@/lib/auth/klient'
import { Hlasenie, TLACIDLO_HLAVNE_MALE, TLACIDLO_VEDLAJSIE } from './Pole'

export type RelaciaNaZobrazenie = {
  id: string
  aktualna: boolean
  prehliadac: string
  ip: string
  posledna: string
}

/** Prihlásené zariadenia, odhlásenie a odhlásenie z ostatných zariadení. */
export function Relacie({ relacie }: { relacie: RelaciaNaZobrazenie[] }) {
  const router = useRouter()
  const [chyba, setChyba] = useState<string | null>(null)
  const [sprava, setSprava] = useState<string | null>(null)
  const [odosiela, setOdosiela] = useState<'odhlasit' | 'ostatne' | null>(null)
  const ostatne = relacie.filter((r) => !r.aktualna).length

  async function odhlasit() {
    setChyba(null)
    setOdosiela('odhlasit')
    try {
      const { error } = await authKlient.signOut()
      if (error) {
        setChyba(hlaskaChyby(error))
        return
      }
      // úplné načítanie zahodí stránky prihláseného používateľa z pamäte klientského routera
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign('/prihlasenie')
    } catch {
      setChyba(hlaskaChyby({ status: 0 }))
    } finally {
      setOdosiela(null)
    }
  }

  async function odhlasitOstatne() {
    setChyba(null)
    setSprava(null)
    setOdosiela('ostatne')
    try {
      const { error } = await authKlient.revokeOtherSessions()
      if (error) {
        setChyba(hlaskaChyby(error))
        return
      }
      setSprava('Ostatné zariadenia sú odhlásené.')
      router.refresh()
    } catch {
      setChyba(hlaskaChyby({ status: 0 }))
    } finally {
      setOdosiela(null)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col" aria-label="Prihlásené zariadenia">
        {relacie.map((r) => (
          <li key={r.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line py-3 last:border-b-0">
            <span className="min-w-0">
              <span className="font-semibold">{r.prehliadac}</span>
              {r.aktualna ? (
                <span className="ml-2 inline-flex h-6 items-center rounded-md bg-profit-soft px-1.5 text-xs font-semibold text-profit">
                  toto zariadenie
                </span>
              ) : null}
              <span className="block text-[13px] text-ink-2 num">{r.ip}</span>
            </span>
            <span className="text-[13px] text-ink-2 num">{r.posledna}</span>
          </li>
        ))}
      </ul>
      {chyba ? <Hlasenie druh="chyba">{chyba}</Hlasenie> : null}
      {sprava ? <Hlasenie druh="uspech">{sprava}</Hlasenie> : null}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={TLACIDLO_HLAVNE_MALE} onClick={odhlasit} disabled={odosiela !== null}>
          {odosiela === 'odhlasit' ? 'Odhlasujem…' : 'Odhlásiť sa'}
        </button>
        <button
          type="button"
          className={TLACIDLO_VEDLAJSIE}
          onClick={odhlasitOstatne}
          disabled={odosiela !== null || ostatne === 0}
        >
          {odosiela === 'ostatne' ? 'Odhlasujem…' : 'Odhlásiť ostatné zariadenia'}
        </button>
      </div>
    </div>
  )
}
