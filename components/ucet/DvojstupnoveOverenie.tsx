'use client'

import { useRouter } from 'next/navigation'
import { useMemo, useRef, useState, type FormEvent } from 'react'
import { encode } from 'uqr'
import { hlaskaChyby, type ChybaAuth } from '@/lib/auth/hlasky'
import { authKlient, cakatSekund } from '@/lib/auth/klient'
import { Hlasenie, Pole, PoleHesla, TLACIDLO_HLAVNE_MALE, TLACIDLO_VEDLAJSIE } from './Pole'

type Stav =
  | { krok: 'prehlad' }
  | { krok: 'heslo'; akcia: 'zapnut' | 'vypnut' | 'kody' }
  | { krok: 'overenie'; uri: string; kody: string[] }
  | { krok: 'kody'; kody: string[] }

/** QR kód TOTP vykreslený v prehliadači (tajomstvo nikam neodchádza). */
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
      className="size-44 rounded-xl bg-white p-1"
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

function ZoznamKodov({ kody }: { kody: string[] }) {
  return (
    <div>
      <ul className="grid grid-cols-2 gap-2 rounded-2xl bg-card-2 p-3 font-mono text-sm num" aria-label="Záložné kódy">
        {kody.map((k) => (
          <li key={k}>{k}</li>
        ))}
      </ul>
      <p className="mt-2 text-[13px] text-ink-2">
        Kódy si uložte na bezpečné miesto (mimo telefónu). Každý platí iba raz a nahradí kód z aplikácie, keď ju nemáte
        poruke.
      </p>
    </div>
  )
}

/** Zapnutie a vypnutie dvojstupňového overenia (TOTP) a nové záložné kódy na stránke Môj účet. */
export function DvojstupnoveOverenie({ zapnute }: { zapnute: boolean }) {
  const router = useRouter()
  const [stav, setStav] = useState<Stav>({ krok: 'prehlad' })
  const [chyba, setChyba] = useState<string | null>(null)
  const [sprava, setSprava] = useState<string | null>(null)
  const [odosiela, setOdosiela] = useState(false)
  const odpoved = useRef<Response | undefined>(undefined)
  const zaznamenaj = { onError: (kontext: { response: Response }) => void (odpoved.current = kontext.response) }

  function chybaZ(e: ChybaAuth) {
    setChyba(hlaskaChyby(e, cakatSekund(odpoved.current)))
  }

  function zacni(akcia: 'zapnut' | 'vypnut' | 'kody') {
    setChyba(null)
    setSprava(null)
    setStav({ krok: 'heslo', akcia })
  }

  async function odosliHeslo(udalost: FormEvent<HTMLFormElement>) {
    udalost.preventDefault()
    if (stav.krok !== 'heslo') return
    const heslo = String(new FormData(udalost.currentTarget).get('heslo') ?? '')
    if (!heslo) return setChyba('Zadajte heslo.')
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
        setStav({ krok: 'prehlad' })
        setSprava('Dvojstupňové overenie je vypnuté.')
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
    if (!kod) return setChyba('Zadajte kód.')
    setChyba(null)
    setOdosiela(true)
    try {
      const { error } = await authKlient.twoFactor.verifyTotp({ code: kod }, zaznamenaj)
      if (error) return chybaZ(error)
      setStav({ krok: 'prehlad' })
      setSprava('Dvojstupňové overenie je zapnuté. Pri ďalšom prihlásení zadáte aj kód z aplikácie.')
      router.refresh()
    } catch {
      chybaZ({ status: 0 })
    } finally {
      setOdosiela(false)
    }
  }

  const zrusit = (
    <button
      type="button"
      className={TLACIDLO_VEDLAJSIE}
      onClick={() => {
        setChyba(null)
        setStav({ krok: 'prehlad' })
      }}
    >
      Zrušiť
    </button>
  )

  return (
    <div className="flex flex-col gap-4">
      {stav.krok === 'prehlad' ? (
        <>
          <p className="text-sm text-ink-2">
            {zapnute
              ? 'Zapnuté. Pri prihlásení zadáte okrem hesla aj kód z aplikácie na overovanie.'
              : 'Vypnuté. Okrem hesla môžete pri prihlásení vyžadovať aj kód z aplikácie (napr. Google Authenticator, Microsoft Authenticator, 1Password).'}
          </p>
          <div className="flex flex-wrap gap-2">
            {zapnute ? (
              <>
                <button type="button" className={TLACIDLO_VEDLAJSIE} onClick={() => zacni('kody')}>
                  Nové záložné kódy
                </button>
                <button type="button" className={TLACIDLO_VEDLAJSIE} onClick={() => zacni('vypnut')}>
                  Vypnúť
                </button>
              </>
            ) : (
              <button type="button" className={TLACIDLO_VEDLAJSIE} onClick={() => zacni('zapnut')}>
                Zapnúť dvojstupňové overenie
              </button>
            )}
          </div>
        </>
      ) : null}

      {stav.krok === 'heslo' ? (
        <form onSubmit={odosliHeslo} className="flex flex-col gap-4" noValidate>
          <p className="text-sm text-ink-2">
            {stav.akcia === 'zapnut'
              ? 'Na zapnutie potvrďte svoje heslo.'
              : stav.akcia === 'vypnut'
                ? 'Na vypnutie potvrďte svoje heslo.'
                : 'Nové záložné kódy nahradia staré. Potvrďte svoje heslo.'}
          </p>
          <PoleHesla popis="Heslo" name="heslo" autoComplete="current-password" required autoFocus />
          {chyba ? <Hlasenie druh="chyba">{chyba}</Hlasenie> : null}
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={TLACIDLO_HLAVNE_MALE} disabled={odosiela}>
              {odosiela ? 'Overujem…' : 'Pokračovať'}
            </button>
            {zrusit}
          </div>
        </form>
      ) : null}

      {stav.krok === 'overenie' ? (
        <form onSubmit={overKod} className="flex flex-col gap-4" noValidate>
          <ol className="flex list-decimal flex-col gap-1 pl-5 text-sm text-ink-2">
            <li>Naskenujte QR kód v aplikácii na overovanie (alebo zadajte kľúč ručne).</li>
            <li>Uložte si záložné kódy.</li>
            <li>Zadajte 6-miestny kód, ktorý aplikácia zobrazí.</li>
          </ol>
          <div className="flex flex-col items-start gap-3 md:flex-row md:items-center">
            <QrKod text={stav.uri} />
            <div className="min-w-0">
              <p className="text-xs text-ink-2">Kľúč na ručné zadanie</p>
              <p className="mt-1 break-words font-mono text-sm font-semibold">{tajomstvoZUri(stav.uri)}</p>
            </div>
          </div>
          <ZoznamKodov kody={stav.kody} />
          <Pole popis="Kód z aplikácie" name="kod" autoComplete="one-time-code" inputMode="numeric" maxLength={7} required />
          {chyba ? <Hlasenie druh="chyba">{chyba}</Hlasenie> : null}
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={TLACIDLO_HLAVNE_MALE} disabled={odosiela}>
              {odosiela ? 'Overujem…' : 'Overiť a zapnúť'}
            </button>
            {zrusit}
          </div>
        </form>
      ) : null}

      {stav.krok === 'kody' ? (
        <>
          <ZoznamKodov kody={stav.kody} />
          <div>
            <button type="button" className={TLACIDLO_VEDLAJSIE} onClick={() => setStav({ krok: 'prehlad' })}>
              Hotovo
            </button>
          </div>
        </>
      ) : null}

      {sprava ? <Hlasenie druh="uspech">{sprava}</Hlasenie> : null}
    </div>
  )
}

