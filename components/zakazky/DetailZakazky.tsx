'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useId, useMemo, useState } from 'react'
import { Button, buttonClass } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { HlavickaObrazovky } from '@/components/ui/HlavickaObrazovky'
import { Icon } from '@/components/ui/Icon'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { Rozbalenie } from '@/components/ui/Rozbalenie'
import type { ZmenaZakazky } from '@/lib/data/evidencia'
import type { PrehladVerzie, PrehladZakazky } from '@/lib/data/typy'
import { archivujZakazku, obnovZakazku } from '@/lib/data/zakazky'
import { TRASY } from '@/lib/moduly'
import { nazovStavu, textZmenyZakazky } from '@/lib/pohlady/evidencia'
import { cielOtvorenia, kartaZakazky } from '@/lib/pohlady/zakazky'
import { DialogZmenyStavu } from './StavZakazky'
import { UpravaZakazky } from './UpravaZakazky'
import { VerzieZakazky } from './VerzieZakazky'

export type DetailZakazkyProps = {
  zakazka: PrehladZakazky
  verzie: PrehladVerzie[]
  zmeny: ZmenaZakazky[]
  /** aktívna zákazka a otvorená verzia (cookie) */
  aktivnaId: string | null
  aktivnaVerziaId: string | null
  /** Admin, Rozpočtár */
  upravy: boolean
  /** Admin – v úprave zákazky aj vypínač AI pre zákazku */
  admin: boolean
}

/** Časť údajov zákazky: nadpis 18 px / 700 a voliteľný tichý čin vpravo. */
function Cast({ nadpis, cin, children, rz }: { nadpis: string; cin?: React.ReactNode; children: React.ReactNode; rz?: string }) {
  const id = useId()
  return (
    <section aria-labelledby={`${id}-n`} data-rz={rz} className="mt-10">
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <h2 id={`${id}-n`} className="py-2.5 text-lg font-bold">
          {nadpis}
        </h2>
        {cin}
      </div>
      {children}
    </section>
  )
}

/**
 * Údaje zákazky (`/zakazky/[id]`, Koncept 3 §4.6) – doterajší detail v jednom stĺpci: tiché „← Zákazky“, nadpis
 * (názov), pod ním číslo a stav slovom s tichým „Zmeniť stav“ (dialóg s doterajšími potvrdeniami) a jediný hlavný čin
 * „Otvoriť zákazku“. Časti: Klient a adresa (úprava v dialógu), Verzie (zoznam s jednou sumou, vydané ponuky s PDF,
 * nová verzia, porovnanie), zbalené Posledné zmeny a Archivácia. Žiadne karty so sumami navyše. Zákazku neaktivuje –
 * „Otvoriť zákazku“ vedie cez `/zakazky/[id]/otvorit`. Funguje aj pre archivovanú zákazku (obnovenie).
 */
export function DetailZakazky({ zakazka: z, verzie, zmeny, aktivnaId, aktivnaVerziaId, upravy, admin }: DetailZakazkyProps) {
  const router = useRouter()
  const karta = useMemo(() => kartaZakazky(z, aktivnaId), [z, aktivnaId])
  const [dialog, setDialog] = useState<'klient' | 'stav' | null>(null)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const archivovana = z.archivovana !== null
  const pracuje = hlasenie?.druh === 'pracuje'
  const smieMenit = upravy && !archivovana

  const archivuj = async () => {
    setHlasenie({ druh: 'pracuje', text: 'Zákazka sa archivuje…' })
    const v = await archivujZakazku(z.id)
    setHlasenie(
      v.ok
        ? { druh: 'ok', text: `Zákazka „${z.nazov}“ je archivovaná – v Zákazkách je medzi archivovanými.`, akcia: { text: 'Vrátiť', onClick: () => void obnov() } }
        : { druh: 'chyba', text: v.sprava },
    )
    if (v.ok) router.refresh()
  }
  const obnov = async () => {
    setHlasenie({ druh: 'pracuje', text: 'Zákazka sa obnovuje…' })
    const v = await obnovZakazku(z.id)
    setHlasenie(v.ok ? { druh: 'ok', text: `Zákazka „${z.nazov}“ je späť v zozname zákaziek.` } : { druh: 'chyba', text: v.sprava })
    if (v.ok) router.refresh()
  }

  return (
    <div data-rz="detail-zakazky">
      <HlavickaObrazovky
        nadtitul={
          <Link href={TRASY.zakazky} className="-ml-1 inline-flex min-h-11 items-center gap-1.5 rounded-xl px-1 hover:text-ink">
            <Icon name="spat" size={16} strokeWidth={2.2} />
            Zákazky
          </Link>
        }
        nadpis={<span className="wrap-break-word">{z.nazov}</span>}
        popis={
          <span className="flex flex-wrap items-center gap-x-1">
            <span data-rz="stav-zakazky-text">
              <span data-rz="cislo-zakazky" className="num">
                {z.cislo}
              </span>
              {' · '}
              {nazovStavu(z.stav).toLowerCase()}
              {archivovana && ' · archivovaná'}
            </span>
            {smieMenit && (
              <Button variant="quiet" size="tight" className="-my-2" onClick={() => setDialog('stav')}>
                Zmeniť stav
              </Button>
            )}
          </span>
        }
        akcie={
          !archivovana && (
            // obyčajný odkaz (bez prefetch) – trasa otvorit zapíše cookie aktívnej zákazky
            <a href={TRASY.otvoritZakazku(z.id, cielOtvorenia(karta.bezDph) === 'ponuka' ? { ciel: 'ponuka' } : {})} className={buttonClass({ variant: 'primary' })}>
              Otvoriť zákazku
              <Icon name="sipkaVpravo" />
            </a>
          )
        }
      />

      <RiadokStavu hlasenie={hlasenie} />

      <Cast
        nadpis="Klient a adresa"
        rz="klient-zakazky"
        cin={
          upravy && (
            <Button variant="quiet" size="tight" onClick={() => setDialog('klient')} aria-label="Upraviť klienta a adresu">
              Upraviť
            </Button>
          )
        }
      >
        <dl className="border-b border-line">
          {(
            [
              ['Klient', z.klient.meno],
              ['Adresa', z.klient.adresa],
              ['E-mail', z.klient.email],
              ['Telefón', z.klient.telefon],
            ] as const
          ).map(([popis, hodnota]) => (
            <div key={popis} className="grid grid-cols-[96px_minmax(0,1fr)] gap-x-4 border-t border-line py-3 sm:grid-cols-[140px_minmax(0,1fr)]">
              <dt className="text-ink-2">{popis}</dt>
              <dd className={hodnota ? 'break-words font-semibold' : 'text-ink-2'}>{hodnota ?? 'nezadané'}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-2 text-sm text-ink-2">Kontakty klienta vidíte iba v aplikácii, asistent AI ich nedostane.</p>
      </Cast>

      <VerzieZakazky karta={karta} verzie={verzie} upravy={smieMenit} otvorenaVerziaId={karta.aktivna ? aktivnaVerziaId : null} />

      <Rozbalenie nazov={`Posledné zmeny (${zmeny.length})`} rz="posledne-zmeny" className="mt-8" triedaObsahu="px-1">
        {zmeny.length === 0 ? (
          <p className="py-2 text-sm text-ink-2">Zatiaľ bez zmien.</p>
        ) : (
          <ul className="mt-1">
            {zmeny.map((x, i) => {
              const t = textZmenyZakazky(x)
              return (
                <li key={`${x.kedy}-${i}`} className="border-t border-line py-2.5">
                  <span className="block text-[15px]">{t.text}</span>
                  <span className="block text-sm text-ink-2">{t.kto}</span>
                </li>
              )
            })}
          </ul>
        )}
      </Rozbalenie>

      {upravy && (
        <Cast nadpis="Archivácia" rz="archivacia">
          <p className="text-ink-2">
            {archivovana
              ? 'Zákazka je archivovaná – v Zákazkách je skrytá medzi archivovanými. Dáta ostali celé.'
              : 'Archivovaná zákazka zmizne zo zoznamu Zákaziek, dáta ostanú a dá sa kedykoľvek obnoviť.'}
          </p>
          <Button variant="secondary" className="mt-4" disabled={pracuje} onClick={() => void (archivovana ? obnov() : archivuj())}>
            {archivovana ? 'Obnoviť zákazku' : 'Archivovať zákazku'}
          </Button>
        </Cast>
      )}

      {dialog === 'klient' && (
        <Dialog otvoreny onZavri={() => setDialog(null)} nadpis="Klient a adresa" rz="dialog-klienta">
          <UpravaZakazky
            karta={karta}
            admin={admin}
            onHotovo={(sprava) => {
              setDialog(null)
              if (sprava) {
                setHlasenie({ druh: 'ok', text: sprava })
                router.refresh()
              }
            }}
          />
        </Dialog>
      )}
      {dialog === 'stav' && (
        <DialogZmenyStavu
          karta={karta}
          onZavri={() => setDialog(null)}
          onHlasenie={(h) => {
            setHlasenie(h)
            if (h?.druh === 'ok') router.refresh()
          }}
        />
      )}
    </div>
  )
}
