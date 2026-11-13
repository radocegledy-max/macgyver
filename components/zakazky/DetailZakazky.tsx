'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useId, useMemo, useState, type ReactNode } from 'react'
import { NADPIS_STRANKY } from '@/components/nastavenia/spolocne'
import { Button, buttonClass } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { useNabehStranky } from '@/lib/anim/useNabehStranky'
import type { ZmenaZakazky } from '@/lib/data/evidencia'
import type { PrehladVerzie, PrehladZakazky } from '@/lib/data/typy'
import { archivujZakazku, obnovZakazku } from '@/lib/data/zakazky'
import { eur } from '@/lib/kalkulacia/format'
import { TRASY } from '@/lib/moduly'
import { textZmenyZakazky, vydanePonuky } from '@/lib/pohlady/evidencia'
import { kartaZakazky } from '@/lib/pohlady/zakazky'
import { formatujCas } from '@/lib/store/texty'
import { RiadokStavu, Stitok, type Hlasenie } from './spolocne'
import { PotvrdenieStavuZakazky, StitokStavu, useZmenaStavu, VyberStavu } from './StavZakazky'
import { UpravaZakazky } from './UpravaZakazky'
import { VerzieZakazky } from './VerzieZakazky'
import { VydanePonuky } from './VydanePonuky'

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

const KARTA = 'rounded-3xl bg-card p-5 elev-card md:p-6'
const NADPIS = 'font-display text-lg font-bold tracking-tight'

function Karta({ nadpis, akcia, children, ...rest }: { nadpis: string; akcia?: ReactNode; children: ReactNode; 'data-rz'?: string }) {
  const id = useId()
  return (
    <section aria-labelledby={`${id}-n`} className={KARTA} data-pcard {...rest}>
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <h2 id={`${id}-n`} className={`${NADPIS} py-2.5`}>
          {nadpis}
        </h2>
        {akcia}
      </div>
      {children}
    </section>
  )
}

/**
 * Detail zákazky (Koncept 2 §5): nadpis so stavom a otvorením „do práce“, údaje klienta s úpravou, stav zákazky
 * so zmenou, súčty poslednej verzie, vydané ponuky (odoslané verzie s PDF), verzie a ich porovnanie, miestnosti
 * a výmery (odkaz), posledné zmeny a archivácia. Od 1 024 px dva stĺpce, pod tým pod sebou.
 * Otvorenie zákazky (Rozcestník, Ponuka, Výmery) ju najprv aktivuje (`/zakazky/[id]/otvorit`).
 */
export function DetailZakazky({ zakazka: z, verzie, zmeny, aktivnaId, aktivnaVerziaId, upravy, admin }: DetailZakazkyProps) {
  const router = useRouter()
  const karta = useMemo(() => kartaZakazky(z, aktivnaId), [z, aktivnaId])
  const ponuky = useMemo(() => vydanePonuky(verzie), [verzie])
  const [uprava, setUprava] = useState(false)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const zmena = useZmenaStavu(karta, setHlasenie)
  const { ref } = useNabehStranky<HTMLDivElement>()
  const archivovana = z.archivovana !== null
  const pracuje = hlasenie?.druh === 'pracuje'
  const s = z.sumy

  const archivuj = async () => {
    setHlasenie({ druh: 'pracuje', text: 'Zákazka sa archivuje…' })
    const v = await archivujZakazku(z.id)
    setHlasenie(
      v.ok
        ? { druh: 'ok', text: `Zákazka „${z.nazov}“ je archivovaná – v Prehľade zákaziek je medzi archivovanými.`, akcia: { text: 'Vrátiť', onClick: () => void obnov() } }
        : { druh: 'chyba', text: v.sprava },
    )
  }
  const obnov = async () => {
    setHlasenie({ druh: 'pracuje', text: 'Zákazka sa obnovuje…' })
    const v = await obnovZakazku(z.id)
    setHlasenie(v.ok ? { druh: 'ok', text: `Zákazka „${z.nazov}“ je späť v prehľade.` } : { druh: 'chyba', text: v.sprava })
  }

  return (
    <div ref={ref} data-rz="detail-zakazky">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm font-medium text-ink-2">
            <Link href={TRASY.zakazky} className="rounded-md underline underline-offset-2 hover:text-ink">
              Prehľad zákaziek
            </Link>{' '}
            · detail zákazky
          </p>
          <h1 className={`${NADPIS_STRANKY} break-words`}>{z.nazov}</h1>
          <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-ink-2">
            <span data-rz="cislo-zakazky" className="font-semibold text-ink num">
              č. {z.cislo}
            </span>
            <StitokStavu stav={z.stav} />
            {karta.aktivna && <Stitok ton="skupina">otvorená</Stitok>}
            {archivovana && <Stitok>archivovaná</Stitok>}
            <span>{karta.popis}</span>
          </p>
        </div>
        {!archivovana && (
          <div className="flex flex-wrap gap-2">
            {/* obyčajné odkazy (bez prefetch) – trasa otvorit zapíše cookie aktívnej zákazky */}
            <a href={TRASY.otvoritZakazku(z.id, { ciel: 'ponuka' })} className={buttonClass({ variant: 'raised', size: 'lg' })}>
              Ponuka
            </a>
            <a href={TRASY.otvoritZakazku(z.id)} className={buttonClass({ variant: 'primary', size: 'lg' })}>
              Otvoriť do práce
              <Icon name="sipkaVpravo" />
            </a>
          </div>
        )}
      </div>

      <RiadokStavu hlasenie={hlasenie} className="max-w-2xl" />

      <div className="mt-8 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="grid min-w-0 gap-4">
          <Karta
            nadpis="Klient"
            data-rz="klient-zakazky"
            akcia={
              upravy &&
              !uprava && (
                <Button variant="link" size="tight" className="-mr-2" onClick={() => setUprava(true)} aria-label={`Upraviť – ${z.nazov}`}>
                  Upraviť
                </Button>
              )
            }
          >
            {uprava && upravy ? (
              <UpravaZakazky
                karta={karta}
                admin={admin}
                nadpis={false}
                className="mt-2"
                onHotovo={(sprava) => {
                  setUprava(false)
                  if (sprava) setHlasenie({ druh: 'ok', text: sprava })
                }}
              />
            ) : (
              <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2 text-sm">
                <dt className="text-ink-2">Klient</dt>
                <dd className="font-semibold">{z.klient.meno ?? '[KLIENT]'}</dd>
                <dt className="text-ink-2">Adresa</dt>
                <dd className="font-semibold">{z.klient.adresa ?? '[ADRESA]'}</dd>
                <dt className="text-ink-2">E-mail</dt>
                <dd className="break-all font-semibold">{z.klient.email ?? '—'}</dd>
                <dt className="text-ink-2">Telefón</dt>
                <dd className="font-semibold">{z.klient.telefon ?? '—'}</dd>
              </dl>
            )}
            {!uprava && <p className="mt-3 text-xs text-ink-2">Kontakty klienta vidíte iba v aplikácii, asistent AI ich nedostane.</p>}
          </Karta>

          <Karta nadpis="Vydané ponuky" data-rz="vydane-ponuky">
            <VydanePonuky
              ponuky={ponuky}
              prazdne="Zatiaľ nebola odoslaná žiadna verzia. Ponuku pripravíte a odošlete na obrazovke Ponuka – odoslaná verzia sa uzamkne a objaví sa tu s PDF."
            />
          </Karta>

          <div className="rounded-3xl bg-card elev-card" data-pcard>
            <VerzieZakazky karta={karta} upravy={upravy && !archivovana} otvorenaVerziaId={karta.aktivna ? aktivnaVerziaId : null} className="p-5 md:p-6" />
          </div>
        </div>

        <div className="grid min-w-0 gap-4">
          <Karta nadpis="Stav zákazky" data-rz="stav-zakazky-karta">
            {upravy && !archivovana ? (
              <>
                <VyberStavu z={karta} zmena={zmena} className="w-full [&>select]:w-full" />
                <PotvrdenieStavuZakazky z={karta} zmena={zmena} />
              </>
            ) : (
              <StitokStavu stav={z.stav} />
            )}
            <p className="mt-2 text-xs text-ink-2">
              Rozpracovaná → Odoslaná → Schválená → Realizácia → Ukončená. Ukončené zákazky sú v Prehľade zákaziek vo filtri Ukončené.
            </p>
          </Karta>

          <Karta nadpis={karta.cisloVerzie ? `Súčty verzie ${karta.cisloVerzie}` : 'Súčty'}>
            {s ? (
              <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1.5 rounded-2xl bg-card-2 px-4 py-4 text-sm">
                <dt className="text-ink-2">Spolu bez DPH</dt>
                <dd className="text-right font-semibold num">{eur(s.bezDph)}</dd>
                <dt className="text-ink-2">DPH</dt>
                <dd className="text-right font-semibold num">{eur(s.dph)}</dd>
                <dt className="font-display text-lg font-bold">Spolu s DPH</dt>
                <dd className="text-right font-display text-lg font-bold num">{eur(s.sDph)}</dd>
                <dt className="text-ink-2">Zisk</dt>
                <dd className="text-right font-semibold text-profit num">{eur(s.zisk)}</dd>
              </dl>
            ) : (
              <p className="text-sm text-ink-2">Zákazka zatiaľ nemá rozpočet.</p>
            )}
            {!archivovana && (
              <p className="mt-3 text-sm">
                <a href={TRASY.otvoritZakazku(z.id, { ciel: 'vymery' })} className="font-semibold text-(--g-ink) underline underline-offset-2">
                  Miestnosti a výmery zákazky
                </a>
              </p>
            )}
          </Karta>

          <Karta nadpis="Posledné zmeny" data-rz="posledne-zmeny">
            {zmeny.length === 0 ? (
              <p className="text-sm text-ink-2">Zatiaľ bez zmien.</p>
            ) : (
              <ul className="-mt-1">
                {zmeny.map((x, i) => {
                  const t = textZmenyZakazky(x)
                  return (
                    <li key={`${x.kedy}-${i}`} className="border-b border-line py-2 last:border-b-0">
                      <span className="block text-sm font-medium">{t.text}</span>
                      <span className="block text-xs text-ink-2">{t.kto}</span>
                    </li>
                  )
                })}
              </ul>
            )}
            <p className="mt-2 text-xs text-ink-3">Naposledy zmenené {karta.zmenene || formatujCas(z.zmenene.kedy)}</p>
          </Karta>

          {upravy && (
            <Karta nadpis="Archív">
              <p className="text-sm text-ink-2">
                {archivovana
                  ? 'Zákazka je archivovaná – v Prehľade zákaziek je skrytá medzi archivovanými. Dáta ostali celé.'
                  : 'Archivovaná zákazka zmizne z Prehľadu zákaziek, dáta ostanú a dá sa kedykoľvek obnoviť.'}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {archivovana ? (
                  <Button variant="secondary" size="md" disabled={pracuje} onClick={() => void obnov()}>
                    Obnoviť zákazku
                  </Button>
                ) : (
                  <Button variant="secondary" size="md" disabled={pracuje} onClick={() => void archivuj()}>
                    Archivovať zákazku
                  </Button>
                )}
                {/* počas archivácie / obnovy až po potvrdení servera – prehľad by inak mohol ukázať ešte starý stav */}
                <Button variant="plain" size="md" disabled={pracuje} onClick={() => router.push(TRASY.zakazky)}>
                  Späť na prehľad
                </Button>
              </div>
            </Karta>
          )}
        </div>
      </div>
    </div>
  )
}
