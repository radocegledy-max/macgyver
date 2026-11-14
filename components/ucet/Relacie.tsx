'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Chip } from '@/components/ui/Chip'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { TabulkaBunka, TabulkaHlavicka, TabulkaRiadok, TabulkaStlpec } from '@/components/ui/Tabulka'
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
 * Prihlásené zariadenia (Môj účet, obsah boxu časti): tabuľka od okraja po okraj boxu – Zariadenie (prehliadač
 * a systém; aktuálne so štítkom „toto zariadenie“), IP adresa, Posledná aktivita (pod 768 px pod názvom). Pod
 * tabuľkou „Odhlásiť z ostatných zariadení“ (neaktívne, keď iné zariadenia nie sú). Do prehliadača idú iba údaje na
 * zobrazenie, nikdy token relácie.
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
      <table aria-label="Prihlásené zariadenia" className="w-full border-collapse text-left">
        <TabulkaHlavicka>
          <TabulkaStlpec>Zariadenie</TabulkaStlpec>
          <TabulkaStlpec className="hidden md:table-cell">IP adresa</TabulkaStlpec>
          <TabulkaStlpec className="hidden text-right md:table-cell">Posledná aktivita</TabulkaStlpec>
        </TabulkaHlavicka>
        <tbody>
          {relacie.map((r) => (
            <TabulkaRiadok key={r.id} data-relacia={r.aktualna ? 'aktualna' : 'ina'} vybrany={r.aktualna}>
              <TabulkaBunka>
                <span className="flex flex-wrap items-center gap-2 text-[15px] font-bold">
                  {r.prehliadac}
                  {r.aktualna && <Chip tone="accent">toto zariadenie</Chip>}
                </span>
                <span className="block text-sm font-medium text-ink-2 num md:hidden">
                  {r.ip} · {r.posledna}
                </span>
              </TabulkaBunka>
              <TabulkaBunka className="hidden text-sm font-medium text-ink-2 num md:table-cell">{r.ip}</TabulkaBunka>
              <TabulkaBunka cislo className="hidden text-sm font-medium text-ink md:table-cell">
                {r.posledna}
              </TabulkaBunka>
            </TabulkaRiadok>
          ))}
        </tbody>
      </table>
      <div className="border-t border-line-2 px-5 py-3">
        <div className="w-full">
          <Button variant="secondary" onClick={odhlasitOstatne} disabled={odosiela || ostatne === 0}>
            {odosiela ? 'Odhlasujem…' : 'Odhlásiť z ostatných zariadení'}
          </Button>
          <RiadokStavu hlasenie={hlasenie} />
        </div>
      </div>
    </div>
  )
}
