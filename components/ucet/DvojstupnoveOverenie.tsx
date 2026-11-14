'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { flushSync } from 'react-dom'
import { encode } from 'uqr'
import { Button } from '@/components/ui/Button'
import { Pole } from '@/components/ui/Pole'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { TichyBlok } from '@/components/ui/TichyBlok'
import { hlaskaChyby, type ChybaAuth } from '@/lib/auth/hlasky'
import { authKlient, cakatSekund } from '@/lib/auth/klient'
import { PoleHesla } from './PoleHesla'

type Akcia = 'zapnut' | 'vypnut' | 'kody'

type Stav =
  | { krok: 'prehlad' }
  | { krok: 'heslo'; akcia: Akcia }
  | { krok: 'overenie'; uri: string; kody: string[] }
  | { krok: 'kody'; kody: string[] }

const VETA_HESLA: Record<Akcia, string> = {
  zapnut: 'Na zapnutie potvrďte svoje heslo.',
  vypnut: 'Na vypnutie potvrďte svoje heslo.',
  kody: 'Nové záložné kódy nahradia staré. Potvrďte svoje heslo.',
}

/**
 * QR kód TOTP vykreslený v prehliadači (tajomstvo nikam neodchádza). Biela plocha a tmavé moduly aj v tmavom režime –
 * čítačky QR kódov potrebujú tmavé na svetlom (jediné pevné farby obrazovky, zámerne).
 */
function QrKod({ text }: { text: string }) {
  const { cesta, velkost } = useMemo(() => {
    const qr = encode(text, { ecc: 'M', border: 2 })
    let d = ''
    qr.data.forEach((riadok, y) =>
      riadok.forEach((tmavy, x) => {
        if (tmavy) d += `M${x} ${y}h1v1h-1z`
      }),
    )
    return { cesta: d, velkost: qr.size }
  }, [text])
  return (
    <svg
      role="img"
      aria-label="QR kód pre aplikáciu na overovanie"
      viewBox={`0 0 ${velkost} ${velkost}`}
      className="size-44 shrink-0 rounded-xl bg-white p-1 ramik"
      shapeRendering="crispEdges"
    >
      <path d={cesta} fill="#12141C" />
    </svg>
  )
}

function tajomstvoZUri(uri: string): string {
  try {
    return (new URL(uri).searchParams.get('secret') ?? '').replace(/(.{4})/g, '$1 ').trim()
  } catch {
    return ''
  }
}

function ZoznamKodov({ kody, zaciatok = false }: { kody: string[]; zaciatok?: boolean }) {
  return (
    <div>
      <TichyBlok as="div" className="bg-hlavicka!">
        <ul data-zaciatok={zaciatok || undefined} tabIndex={zaciatok ? -1 : undefined} className="grid grid-cols-2 gap-x-6 gap-y-1 font-mono text-[15px] num focus:outline-none" aria-label="Záložné kódy">
          {kody.map((k) => (
            <li key={k}>{k}</li>
          ))}
        </ul>
      </TichyBlok>
      <p className="mt-2 text-sm font-medium text-ink-2">
        Kódy si uložte na bezpečné miesto (mimo telefónu). Každý platí iba raz a nahradí kód z aplikácie, keď ju nemáte
        poruke.
      </p>
    </div>
  )
}

/**
 * Dvojstupňové overenie (TOTP) v Mojom účte: veta o stave a tlačidlá; zapnutie, vypnutie a nové záložné kódy
 * najprv vyžiadajú heslo. Zapnutie ukáže tri kroky – QR kód (aj kľúč na ručné zadanie), záložné kódy a pole na kód
 * z aplikácie. Každý medzikrok má Zrušiť, ktoré vráti focus na tlačidlo, ktorým sa začal.
 */
export function DvojstupnoveOverenie({ zapnute }: { zapnute: boolean }) {
  const router = useRouter()
  const [stav, setStav] = useState<Stav>({ krok: 'prehlad' })
  const [chyba, setChyba] = useState<string | null>(null)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const [odosiela, setOdosiela] = useState(false)
  const odpoved = useRef<Response | undefined>(undefined)
  const oblast = useRef<HTMLDivElement>(null)
  const posledna = useRef<Akcia>('zapnut')
  const zaznamenaj = { onError: (kontext: { response: Response }) => void (odpoved.current = kontext.response) }

  /** tlačidlo prehľadu, ktoré má dostať focus, keď sa objaví (po zapnutí / vypnutí až po obnovení `zapnute`) */
  const focusNa = useRef<Akcia | null>(null)

  // medzikroky bez poľa na začiatku (QR kód, nové kódy): focus na ich začiatok, nie stratený na zmiznutom formulári;
  // na prehľade focus na čakajúce tlačidlo, len čo je v DOM
  useEffect(() => {
    if (stav.krok === 'overenie' || stav.krok === 'kody') oblast.current?.querySelector<HTMLElement>('[data-zaciatok]')?.focus()
    if (stav.krok !== 'prehlad' || focusNa.current === null) return
    const tlacidlo = oblast.current?.querySelector<HTMLElement>(`[data-akcia="${focusNa.current}"]`)
    if (tlacidlo) {
      tlacidlo.focus()
      focusNa.current = null
    }
  }, [stav.krok, zapnute])

  /** Hláška pri poli (heslo / kód) – vykreslí sa pred focusom, aby ju čítačka prečítala s poľom; text poľa sa označí. */
  function ukazChybu(text: string) {
    flushSync(() => setChyba(text))
    const pole = oblast.current?.querySelector<HTMLInputElement>('input[name="heslo"], input[name="kod"]')
    pole?.focus()
    pole?.select()
  }

  function chybaZ(e: ChybaAuth) {
    ukazChybu(hlaskaChyby(e, cakatSekund(odpoved.current)))
  }

  function zacni(akcia: Akcia) {
    posledna.current = akcia
    setChyba(null)
    setHlasenie(null)
    setStav({ krok: 'heslo', akcia })
  }

  /**
   * Späť na prehľad; focus na tlačidlo `ciel` (predvolene akcia, ktorou sa začalo). Po zapnutí / vypnutí sa tlačidlá
   * prehľadu menia až po `router.refresh()` – focus počká na nové tlačidlo (efekt vyššie).
   */
  function naPrehlad(nove: Hlasenie | null = null, ciel: Akcia = posledna.current) {
    focusNa.current = ciel
    setChyba(null)
    setStav({ krok: 'prehlad' })
    setHlasenie(nove)
  }

  async function odosliHeslo(udalost: FormEvent<HTMLFormElement>) {
    udalost.preventDefault()
    if (stav.krok !== 'heslo') return
    const heslo = String(new FormData(udalost.currentTarget).get('heslo') ?? '')
    if (!heslo) return ukazChybu('Zadajte heslo.')
    setChyba(null)
    setOdosiela(true)
    try {
      if (stav.akcia === 'zapnut') {
        const { data, error } = await authKlient.twoFactor.enable({ password: heslo, method: 'totp' }, zaznamenaj)
        if (error || !data || !('totpURI' in data)) return chybaZ(error)
        setStav({ krok: 'overenie', uri: data.totpURI, kody: data.backupCodes })
      } else if (stav.akcia === 'vypnut') {
        const { error } = await authKlient.twoFactor.disable({ password: heslo }, zaznamenaj)
        if (error) return chybaZ(error)
        naPrehlad({ druh: 'ok', text: 'Dvojstupňové overenie je vypnuté.' }, 'zapnut')
        router.refresh()
      } else {
        const { data, error } = await authKlient.twoFactor.generateBackupCodes({ password: heslo }, zaznamenaj)
        if (error || !data) return chybaZ(error)
        setStav({ krok: 'kody', kody: data.backupCodes })
      }
    } catch {
      chybaZ({ status: 0 })
    } finally {
      setOdosiela(false)
    }
  }

  async function overKod(udalost: FormEvent<HTMLFormElement>) {
    udalost.preventDefault()
    const kod = String(new FormData(udalost.currentTarget).get('kod') ?? '').replace(/\s+/g, '')
    if (!kod) return ukazChybu('Zadajte kód.')
    setChyba(null)
    setOdosiela(true)
    try {
      const { error } = await authKlient.twoFactor.verifyTotp({ code: kod }, zaznamenaj)
      if (error) return chybaZ(error)
      naPrehlad({ druh: 'ok', text: 'Dvojstupňové overenie je zapnuté. Pri ďalšom prihlásení zadáte aj kód z aplikácie.' }, 'kody')
      router.refresh()
    } catch {
      chybaZ({ status: 0 })
    } finally {
      setOdosiela(false)
    }
  }

  const zrusit = (
    <Button variant="quiet" onClick={() => naPrehlad()} disabled={odosiela}>
      Zrušiť
    </Button>
  )

  return (
    <div ref={oblast} className="p-5">
      {stav.krok === 'prehlad' && (
        <>
          <p className="max-w-2xl text-sm font-medium text-ink-2">
            {zapnute
              ? 'Zapnuté. Pri prihlásení zadáte okrem hesla aj kód z aplikácie na overovanie.'
              : 'Vypnuté. Okrem hesla môžete pri prihlásení vyžadovať aj kód z aplikácie (napr. Google Authenticator, Microsoft Authenticator, 1Password).'}
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            {zapnute ? (
              <>
                <Button variant="secondary" data-akcia="kody" onClick={() => zacni('kody')}>
                  Nové záložné kódy
                </Button>
                <Button variant="quiet" data-akcia="vypnut" onClick={() => zacni('vypnut')}>
                  Vypnúť
                </Button>
              </>
            ) : (
              <Button variant="secondary" data-akcia="zapnut" onClick={() => zacni('zapnut')}>
                Zapnúť dvojstupňové overenie
              </Button>
            )}
          </div>
          <RiadokStavu hlasenie={hlasenie} />
        </>
      )}

      {stav.krok === 'heslo' && (
        <form onSubmit={odosliHeslo} className="flex max-w-[480px] flex-col gap-5" aria-busy={odosiela} noValidate>
          <p className="text-sm font-medium text-ink-2">{VETA_HESLA[stav.akcia]}</p>
          <PoleHesla popis="Heslo" name="heslo" autoComplete="current-password" required autoFocus chyba={chyba} onChange={() => chyba && setChyba(null)} />
          <div className="flex flex-wrap gap-3">
            <Button type="submit" disabled={odosiela}>
              {odosiela ? 'Overujem…' : 'Pokračovať'}
            </Button>
            {zrusit}
          </div>
        </form>
      )}

      {stav.krok === 'overenie' && (
        <form onSubmit={overKod} className="flex flex-col gap-5" aria-busy={odosiela} noValidate>
          <ol data-zaciatok tabIndex={-1} aria-label="Zapnutie dvojstupňového overenia" className="flex list-decimal flex-col gap-1 pl-5 text-sm font-medium text-ink-2 focus:outline-none">
            <li>Naskenujte QR kód v aplikácii na overovanie (alebo zadajte kľúč ručne).</li>
            <li>Uložte si záložné kódy.</li>
            <li>Zadajte 6-miestny kód, ktorý aplikácia zobrazí.</li>
          </ol>
          <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
            <QrKod text={stav.uri} />
            <div className="min-w-0">
              <p className="text-sm font-bold text-ink">Kľúč na ručné zadanie</p>
              <p data-rz="kluc-2fa" className="mt-1 font-mono text-[15px] font-semibold [overflow-wrap:anywhere]">{tajomstvoZUri(stav.uri)}</p>
            </div>
          </div>
          <ZoznamKodov kody={stav.kody} />
          <Pole
            popis="Kód z aplikácie"
            name="kod"
            autoComplete="one-time-code"
            inputMode="numeric"
            maxLength={7}
            required
            chyba={chyba}
            onChange={() => chyba && setChyba(null)}
            className="max-w-60"
          />
          <div className="flex flex-wrap gap-3">
            <Button type="submit" disabled={odosiela}>
              {odosiela ? 'Overujem…' : 'Overiť a zapnúť'}
            </Button>
            {zrusit}
          </div>
        </form>
      )}

      {stav.krok === 'kody' && (
        <div className="flex flex-col gap-5">
          <ZoznamKodov kody={stav.kody} zaciatok />
          <div>
            <Button variant="secondary" onClick={() => naPrehlad()}>
              Hotovo
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
