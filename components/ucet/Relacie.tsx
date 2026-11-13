'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Chip } from '@/components/ui/Chip'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { hlaskaChyby } from '@/lib/auth/hlasky'
import { authKlient } from '@/lib/auth/klient'

export type RelaciaNaZobrazenie = {
  id: string
  aktualna: boolean
  prehliadac: string
  ip: string
  posledna: string
}

/**
 * Prihlásené zariadenia (Môj účet): zoznam riadkov oddelených linkou – prehliadač a systém, pod ním IP a posledná
 * aktivita; aktuálne zariadenie má štítok „toto zariadenie“. Pod zoznamom „Odhlásiť z ostatných zariadení“ (neaktívne,
 * keď iné zariadenia nie sú). Do prehliadača idú iba údaje na zobrazenie, nikdy token relácie.
 */
export function Relacie({ relacie }: { relacie: RelaciaNaZobrazenie[] }) {
  const router = useRouter()
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const [odosiela, setOdosiela] = useState(false)
  const ostatne = relacie.filter((r) => !r.aktualna).length

  async function odhlasitOstatne() {
    setHlasenie(null)
    setOdosiela(true)
    try {
      const { error } = await authKlient.revokeOtherSessions()
      if (error) {
        setHlasenie({ druh: 'chyba', text: hlaskaChyby(error) })
        return
      }
      setHlasenie({ druh: 'ok', text: 'Ostatné zariadenia sú odhlásené.' })
      router.refresh()
    } catch {
      setHlasenie({ druh: 'chyba', text: hlaskaChyby({ status: 0 }) })
    } finally {
      setOdosiela(false)
    }
  }

  return (
    <div>
      <ul className="mt-4 border-b border-line" aria-label="Prihlásené zariadenia">
        {relacie.map((r) => (
          <li key={r.id} data-relacia={r.aktualna ? 'aktualna' : 'ina'} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-t border-line py-4">
            <span className="min-w-0">
              <span className="flex flex-wrap items-center gap-2 font-semibold">
                {r.prehliadac}
                {r.aktualna && <Chip tone="accent">toto zariadenie</Chip>}
              </span>
              <span className="block text-sm text-ink-2 num">{r.ip}</span>
            </span>
            <span className="text-sm text-ink-2 num">{r.posledna}</span>
          </li>
        ))}
      </ul>
      <div className="mt-4">
        <Button variant="secondary" onClick={odhlasitOstatne} disabled={odosiela || ostatne === 0}>
          {odosiela ? 'Odhlasujem…' : 'Odhlásiť z ostatných zariadení'}
        </Button>
        <RiadokStavu hlasenie={hlasenie} />
      </div>
    </div>
  )
}
