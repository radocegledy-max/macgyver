'use client'

import { useRouter } from 'next/navigation'
import { useId, useMemo, useState, type ReactNode } from 'react'
import { Button, buttonClass } from '@/components/ui/Button'
import { Chip } from '@/components/ui/Chip'
import { Dialog } from '@/components/ui/Dialog'
import { HlavickaObrazovky } from '@/components/ui/HlavickaObrazovky'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { NADPIS_CASTI } from '@/components/ui/Nadpisy'
import { OdkazSpat } from '@/components/ui/OdkazSpat'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { Rozbalenie } from '@/components/ui/Rozbalenie'
import type { ZmenaZakazky } from '@/lib/data/evidencia'
import type { PrehladVerzie, PrehladZakazky } from '@/lib/data/typy'
import { archivujZakazku, obnovZakazku } from '@/lib/data/zakazky'
import type { FirmaNaVyber } from '@/lib/firmy/vstupy'
import { TRASY } from '@/lib/moduly'
import { nazovStavu, rozpracovanaVerzia, STAVY_ZAKAZKY, textZmenyZakazky, type VydanaPonuka } from '@/lib/pohlady/evidencia'
import { cielOtvorenia, kartaZakazky, textOvereniaKlienta } from '@/lib/pohlady/zakazky'
import { StitokStavu } from './RiadokZakazky'
import { DialogZmenyStavu } from './StavZakazky'
import { UpravaZakazky } from './UpravaZakazky'
import { VerzieZakazky } from './VerzieZakazky'
import { VydanePonuky } from './VydanePonuky'

export type DetailZakazkyProps = {
  zakazka: PrehladZakazky
  verzie: PrehladVerzie[]
  /** odoslané verzie (vydané ponuky) – tabuľka s PDF každej */
  vydane: VydanaPonuka[]
  zmeny: ZmenaZakazky[]
  /** aktívna zákazka a otvorená verzia (cookie) */
  aktivnaId: string | null
  aktivnaVerziaId: string | null
  /** Admin, Rozpočtár */
  upravy: boolean
  /** Admin – v úprave zákazky aj vypínač AI pre zákazku */
  admin: boolean
  /** firmy, ktoré vystavujú ponuku (kolo k9): pri viacerých firma zákazky v boxe Klient a adresa a výber v úprave */
  firmy: readonly FirmaNaVyber[]
}

/** Riadok údaja v boxe Klient a adresa: popis v stĺpci 88 px (od 640 px 120 px), hodnota vedľa. */
const RIADOK_UDAJA = 'grid grid-cols-[88px_minmax(0,1fr)] gap-x-4 border-t border-line-2 px-5 py-3 sm:grid-cols-[120px_minmax(0,1fr)]'

/** Box údajov zákazky: nadpis časti 18 px / 800 a voliteľný čin vpravo v hlavičke boxu, pod tým obsah. */
function Box({ nadpis, doplnok, cin, children, rz, className }: { nadpis: string; doplnok?: ReactNode; cin?: ReactNode; children: ReactNode; rz?: string; className?: string }) {
  const id = useId()
  return (
    <section aria-labelledby={`${id}-n`} data-rz={rz} className={`rounded-card bg-card ramik ${className ?? ''}`}>
      <div className="flex min-h-14 flex-wrap items-center justify-between gap-x-3 px-5 pt-2">
        <span className="flex items-center gap-2.5">
          <h2 id={`${id}-n`} className={cx(NADPIS_CASTI, 'py-2')}>
            {nadpis}
          </h2>
          {doplnok}
        </span>
        {cin}
      </div>
      {children}
    </section>
  )
}

/** Nadpis časti nad tabuľkou (18 px / 800) a voliteľný čin vpravo. */
function NadpisCasti({ id, children, cin }: { id: string; children: ReactNode; cin?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-2">
      <h2 id={id} className={NADPIS_CASTI}>
        {children}
      </h2>
      {cin}
    </div>
  )
}

/**
 * Údaje zákazky (`/zakazky/[id]`, Vzhľad B §4.6, Koncept 3 §4.6): v prvom riadku tiché „‹ Zákazky“, nadpis (názov),
 * pod ním číslo · stav slovom a jediný hlavný čin „Otvoriť zákazku“. Pod tým boxy **Klient a adresa** (úprava
 * v dialógu) a **Stav** (štítok, priebeh stavov, „Zmeniť stav“ – dialóg s doterajšími potvrdeniami) vedľa seba (od
 * 1 024 px), tabuľka **Verzie** (jedna suma, nová verzia, otvorenie staršej, porovnanie v rozbalení), tabuľka
 * **Vydané ponuky** (PDF každej odoslanej verzie), zbalené Posledné zmeny a box Archivácia. Žiadne karty so sumami
 * navyše. Zákazku neaktivuje – „Otvoriť zákazku“ vedie cez `/zakazky/[id]/otvorit`. Funguje aj pre archivovanú zákazku
 * (obnovenie).
 *
 * Kolo k9: box Klient a adresa ukáže aj vyplnené firemné údaje klienta (IČO, DIČ, IČ DPH so stavom overenia vo VIES –
 * fyzická osoba ich nemá, riadky sa neukážu) a pri viacerých firmách firmu, ktorá ponuku vystavuje.
 */
export function DetailZakazky({ zakazka: z, verzie, vydane, zmeny, aktivnaId, aktivnaVerziaId, upravy, admin, firmy }: DetailZakazkyProps) {
  const router = useRouter()
  const id = useId()
  const karta = useMemo(() => kartaZakazky(z, aktivnaId), [z, aktivnaId])
  const [dialog, setDialog] = useState<'klient' | 'stav' | null>(null)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const archivovana = z.archivovana !== null
  const pracuje = hlasenie?.druh === 'pracuje'
  const smieMenit = upravy && !archivovana
  const poradie = STAVY_ZAKAZKY.findIndex((s) => s.kluc === z.stav)
  const overenie = textOvereniaKlienta(z.klient)
  // firemné údaje iba vyplnené (fyzická osoba ich nemá – box nemá pôsobiť ako formulár pre firmu)
  const firemne = (
    [
      ['IČO', z.klient.ico],
      ['DIČ', z.klient.dic],
      ['IČ DPH', z.klient.icDph],
    ] satisfies [string, string | null][]
  ).flatMap(([popis, hodnota]) => (hodnota ? [[popis, hodnota] as const] : []))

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
          <OdkazSpat href={TRASY.zakazky} text="Zákazky" />
        }
        nadpis={<span className="wrap-break-word">{z.nazov}</span>}
        popis={
          <span data-rz="stav-zakazky-text">
            <span data-rz="cislo-zakazky" className="num">
              {z.cislo}
            </span>
            {' · '}
            {nazovStavu(z.stav).toLowerCase()}
            {rozpracovanaVerzia(karta) && ` · ${rozpracovanaVerzia(karta)}`}
            {archivovana && ' · archivovaná'}
          </span>
        }
        akcie={
          !archivovana && (
            // obyčajný odkaz (bez prefetch) – trasa otvorit zapíše cookie aktívnej zákazky
            <a href={TRASY.otvoritZakazku(z.id, cielOtvorenia(karta.bezDph) === 'ponuka' ? { ciel: 'ponuka' } : {})} className={buttonClass({ variant: 'primary' })}>
              Otvoriť zákazku
              <Icon name="sipkaVpravo" size={16} strokeWidth={2.4} />
            </a>
          )
        }
      />

      <RiadokStavu hlasenie={hlasenie} />

      <div className="mt-6 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,380px)]">
        <Box
          nadpis="Klient a adresa"
          rz="klient-zakazky"
          cin={
            upravy && (
              <Button variant="quiet" size="tight" onClick={() => setDialog('klient')} aria-label="Upraviť klienta a adresu" className="-mr-2">
                <Icon name="ceruzka" size={16} />
                Upraviť
              </Button>
            )
          }
        >
          <dl className="mt-1">
            {(
              [
                ['Klient', z.klient.meno],
                ['Adresa', z.klient.adresa],
                ['E-mail', z.klient.email],
                ['Telefón', z.klient.telefon],
              ] as const
            ).map(([popis, hodnota]) => (
              <div key={popis} className={RIADOK_UDAJA}>
                <dt className="stitok-stlpca pt-[3px] text-ink-2">{popis}</dt>
                <dd className={hodnota ? 'break-words font-bold' : 'font-medium text-ink-2'}>{hodnota ?? 'nezadané'}</dd>
              </div>
            ))}
            {firemne.map(([popis, hodnota]) => (
              <div key={popis} className={RIADOK_UDAJA} data-rz="firemny-udaj">
                <dt className="stitok-stlpca pt-[3px] text-ink-2">{popis}</dt>
                <dd className="min-w-0">
                  <span className="block break-words font-bold">{hodnota}</span>
                  {popis === 'IČ DPH' && overenie && (
                    <span
                      data-rz="overenie-klienta"
                      data-vies={overenie.ton}
                      className={cx(
                        'mt-1 flex items-start gap-1.5 text-[13px] font-semibold',
                        overenie.ton === 'vystraha' ? 'text-warn-ink' : 'text-ink-2',
                      )}
                    >
                      {overenie.ton === 'platne' && <Icon name="fajka" size={14} strokeWidth={2.4} className="mt-0.5 shrink-0 text-profit" />}
                      {overenie.ton === 'vystraha' && <Icon name="upozornenie" size={14} strokeWidth={2.2} className="mt-0.5 shrink-0" />}
                      {overenie.text}
                    </span>
                  )}
                </dd>
              </div>
            ))}
            {firmy.length > 0 && (
              <div className={RIADOK_UDAJA} data-rz="firma-zakazky">
                <dt className="stitok-stlpca pt-[3px] text-ink-2">Dodávateľ ponuky</dt>
                <dd className="break-words font-bold">{z.firma.nazov || 'Firma bez názvu'}</dd>
              </div>
            )}
          </dl>
          <p className="border-t border-line-2 px-5 py-3 text-[13px] font-medium text-ink-2">
            E-mail a telefón klienta vidíte iba v aplikácii. IČO, DIČ a IČ DPH sú aj v ponuke. AI nedostane nič z toho.
          </p>
        </Box>

        <Box
          nadpis="Stav"
          doplnok={
            <>
              <StitokStavu stav={z.stav} verzia={rozpracovanaVerzia(karta)} />
              {archivovana && <Chip>archivovaná</Chip>}
            </>
          }
          rz="stav-zakazky-box"
          cin={
            smieMenit && (
              <Button variant="quiet" size="tight" onClick={() => setDialog('stav')} className="-mr-2">
                <Icon name="ceruzka" size={16} />
                Zmeniť stav
              </Button>
            )
          }
        >
          <div className="border-t border-line-2 px-5 pb-5 pt-4">
            <ol aria-label="Priebeh zákazky" className="grid gap-2">
              {STAVY_ZAKAZKY.map((s, i) => (
                <li key={s.kluc} aria-current={s.kluc === z.stav ? 'step' : undefined} className="flex items-center gap-2.5 text-[13px] font-semibold">
                  <span
                    aria-hidden="true"
                    className={
                      s.kluc === z.stav
                        ? 'grid size-5 place-items-center rounded-full bg-accent text-na-akcente'
                        : i < poradie
                          ? 'grid size-5 place-items-center rounded-full bg-accent-soft text-accent-ink'
                          : 'size-5 rounded-full shadow-[inset_0_0_0_1.5px_var(--color-ramik)]'
                    }
                  >
                    {i < poradie && <Icon name="fajka" size={11} strokeWidth={3.2} />}
                  </span>
                  <span className={s.kluc === z.stav ? 'font-extrabold text-ink' : 'text-ink-2'}>{s.nazov}</span>
                </li>
              ))}
            </ol>
          </div>
        </Box>
      </div>

      <VerzieZakazky karta={karta} verzie={verzie} upravy={smieMenit} otvorenaVerziaId={karta.aktivna ? aktivnaVerziaId : null} />

      {vydane.length > 0 && (
        <section aria-labelledby={`${id}-vydane`} data-rz="vydane-ponuky" className="mt-8">
          <NadpisCasti id={`${id}-vydane`}>Vydané ponuky</NadpisCasti>
          <VydanePonuky ponuky={vydane} className="mt-3" />
        </section>
      )}

      <Rozbalenie nazov={`Posledné zmeny (${zmeny.length})`} rz="posledne-zmeny" className="mt-8" triedaObsahu="mt-1">
        {zmeny.length === 0 ? (
          <p className="px-2 py-2 text-sm font-medium text-ink-2">Zatiaľ bez zmien.</p>
        ) : (
          <ul className="rounded-card bg-card ramik">
            {zmeny.map((x, i) => {
              const t = textZmenyZakazky(x)
              return (
                <li key={`${x.kedy}-${i}`} className="border-t border-line-2 px-5 py-2.5 first:border-t-0">
                  <span className="block font-semibold">{t.text}</span>
                  <span className="block text-[13px] font-medium text-ink-2">{t.kto}</span>
                </li>
              )
            })}
          </ul>
        )}
      </Rozbalenie>

      {upravy && (
        <Box nadpis="Archivácia" rz="archivacia" className="mt-8">
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 pb-4">
            <p className="min-w-0 flex-[1_1_320px] text-sm font-medium text-ink-2">
              {archivovana
                ? 'Zákazka je archivovaná – v Zákazkách je skrytá medzi archivovanými. Dáta ostali celé.'
                : 'Archivovaná zákazka zmizne zo zoznamu Zákaziek, dáta ostanú a dá sa kedykoľvek obnoviť.'}
            </p>
            <Button variant="secondary" disabled={pracuje} onClick={() => void (archivovana ? obnov() : archivuj())}>
              {archivovana ? 'Obnoviť zákazku' : 'Archivovať zákazku'}
            </Button>
          </div>
        </Box>
      )}

      {dialog === 'klient' && (
        <Dialog otvoreny onZavri={() => setDialog(null)} nadpis="Klient a adresa" rz="dialog-klienta">
          <UpravaZakazky
            karta={karta}
            admin={admin}
            firmy={firmy}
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
