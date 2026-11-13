'use client'

import Link from 'next/link'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Badge } from '@/components/ui/Badge'
import { Button, buttonClass } from '@/components/ui/Button'
import { RiadokStavu, Stitok, type Hlasenie } from '@/components/zakazky/spolocne'
import { mjL, pct, plural, prirazkaVPoli } from '@/lib/kalkulacia/format'
import { modulPodlaKodu } from '@/lib/moduly'
import { detailDodavatela, nastavAktivnehoDodavatela, upravDodavatela, zalozDodavatela, zmazDodavatela } from '@/lib/sprava/akcie'
import type { DetailDodavatela, Dodavatel } from '@/lib/sprava/typy'
import { dodavatelSchema } from '@/lib/sprava/vstupy'
import { formatujCas } from '@/lib/store/texty'
import { chybyPoli, PoleSpravy, TextSpravy } from '../ciselniky/spolocne'
import { PanelSpravy } from './PanelSpravy'

/** Položky dodávateľa v cenníku (obrazovka Cenník, filter dodávateľa). */
export function odkazNaCennik(dodavatelId: string): string {
  return `/sprava/cennik?dodavatel=${encodeURIComponent(dodavatelId)}`
}

/** Adresa webu na odkaz: bez protokolu doplní https://; prázdny web null. */
export function webAdresa(web: string): string | null {
  const w = web.trim()
  if (!w) return null
  return /^https?:\/\//i.test(w) ? w : `https://${w}`
}

/** Web na zobrazenie bez protokolu a koncovej lomky („www.siko.sk“). */
export function textWebu(web: string): string {
  return web.trim().replace(/^https?:\/\//i, '').replace(/\/$/, '')
}

type Polia = { nazov: string; ico: string; kontakt: string; email: string; telefon: string; web: string; poznamka: string; predvolenyRabat: string }

const PRAZDNE: Polia = { nazov: '', ico: '', kontakt: '', email: '', telefon: '', web: '', poznamka: '', predvolenyRabat: '' }

const poliaZ = (d: Dodavatel | null): Polia =>
  d
    ? {
        nazov: d.nazov,
        ico: d.ico,
        kontakt: d.kontakt,
        email: d.email,
        telefon: d.telefon,
        web: d.web,
        poznamka: d.poznamka,
        predvolenyRabat: d.predvolenyRabat === null ? '' : prirazkaVPoli(d.predvolenyRabat),
      }
    : PRAZDNE

/** Koľko položiek ukázať v paneli (ostatné sú v cenníku). */
const NAJVIAC_POLOZIEK = 8

export type PanelDodavatelaProps = {
  /** null = nový dodávateľ */
  dodavatel: Dodavatel | null
  /** Admin upravuje; Rozpočtár vidí údaje na čítanie */
  upravy: boolean
  /** názvy všetkých dodávateľov (kontrola duplicity pri poli ešte pred odoslaním) */
  nazvy: readonly { id: string; nazov: string }[]
  onZavri: () => void
  onUlozeny: (d: Dodavatel, sprava: string) => void
  onZmazany: (d: Dodavatel) => void
}

/**
 * Panel dodávateľa: založenie a úprava (Admin) s hláškami pri poliach z tej istej schémy ako na serveri, súbežná
 * úprava (verzia riadku – pri konflikte „Načítať znova“), deaktivácia / aktivácia, zmazanie s potvrdením (iba bez
 * položiek v cenníku – inak vysvetlenie) a zoznam jeho položiek s odkazom do cenníka. Rozpočtár vidí údaje na čítanie.
 */
export function PanelDodavatela({ dodavatel: d, upravy, nazvy, onZavri, onUlozeny, onZmazany }: PanelDodavatelaProps) {
  const id = useId()
  const novy = d === null
  const [polia, setPolia] = useState<Polia>(() => poliaZ(d))
  const [verzia, setVerzia] = useState(d?.verziaRiadku)
  const [chyby, setChyby] = useState<Record<string, string>>({})
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const [detail, setDetail] = useState<DetailDodavatela | null>(null)
  const [chybaDetailu, setChybaDetailu] = useState<string | null>(null)
  const [mazanie, setMazanie] = useState(false)
  const formular = useRef<HTMLFormElement>(null)
  const pracuje = hlasenie?.druh === 'pracuje'

  // položky dodávateľa v cenníku (pri otvorení existujúceho)
  const dodavatelId = d?.id
  useEffect(() => {
    if (!dodavatelId) return
    let zruseny = false
    void detailDodavatela(dodavatelId).then((v) => {
      if (zruseny) return
      if (v.ok) setDetail(v.dodavatel)
      else setChybaDetailu(v.sprava)
    })
    return () => {
      zruseny = true
    }
  }, [dodavatelId])

  // po neúspešnom odoslaní focus na prvé pole s chybou
  useEffect(() => {
    if (Object.keys(chyby).length > 0) formular.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [chyby])

  const zmen = (k: keyof Polia) => (e: { currentTarget: { value: string } }) => {
    const hodnota = e.currentTarget.value
    setPolia((p) => ({ ...p, [k]: hodnota }))
    if (chyby[k]) setChyby((c) => Object.fromEntries(Object.entries(c).filter(([pole]) => pole !== k)))
  }

  const nacitajZnova = async () => {
    if (!d) return
    setHlasenie({ druh: 'pracuje', text: 'Načítava sa…' })
    const v = await detailDodavatela(d.id)
    if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.sprava })
    setPolia(poliaZ(v.dodavatel))
    setVerzia(v.dodavatel.verziaRiadku)
    setDetail(v.dodavatel)
    setChyby({})
    setHlasenie({ druh: 'ok', text: 'Údaje sú načítané znova. Ak treba, zmeny zopakujte.' })
  }

  const uloz = async () => {
    if (pracuje) return
    const v = dodavatelSchema.safeParse(polia)
    const noveChyby = v.success ? {} : chybyPoli(v.error)
    const nazov = polia.nazov.trim().toLocaleLowerCase('sk')
    if (!noveChyby.nazov && nazvy.some((x) => x.id !== d?.id && x.nazov.toLocaleLowerCase('sk') === nazov)) {
      noveChyby.nazov = `Dodávateľ „${polia.nazov.trim()}“ už existuje.`
    }
    setChyby(noveChyby)
    if (Object.keys(noveChyby).length > 0) return setHlasenie(null)
    setHlasenie({ druh: 'pracuje', text: 'Ukladá sa…' })
    const odpoved = novy ? await zalozDodavatela(polia) : await upravDodavatela(d.id, polia, verzia)
    if (!odpoved.ok) {
      if (odpoved.konflikt === 'duplicita') {
        setHlasenie(null)
        return setChyby({ nazov: odpoved.sprava })
      }
      return setHlasenie({
        druh: 'chyba',
        text: odpoved.sprava,
        akcia: odpoved.konflikt === 'subezna' && !novy ? { text: 'Načítať znova', onClick: () => void nacitajZnova() } : undefined,
      })
    }
    onUlozeny(odpoved.dodavatel, novy ? `Dodávateľ „${odpoved.dodavatel.nazov}“ je pridaný.` : `Zmeny dodávateľa „${odpoved.dodavatel.nazov}“ sú uložené.`)
    if (!novy) onZavri()
  }

  const prepniAktivny = async () => {
    if (!d || pracuje) return
    setHlasenie({ druh: 'pracuje', text: 'Ukladá sa…' })
    const v = await nastavAktivnehoDodavatela(d.id, !d.aktivny, verzia)
    if (!v.ok) {
      return setHlasenie({
        druh: 'chyba',
        text: v.sprava,
        akcia: v.konflikt === 'subezna' ? { text: 'Načítať znova', onClick: () => void nacitajZnova() } : undefined,
      })
    }
    setVerzia(v.dodavatel.verziaRiadku)
    setHlasenie({ druh: 'ok', text: v.dodavatel.aktivny ? 'Dodávateľ je znova aktívny.' : 'Dodávateľ je deaktivovaný.' })
    onUlozeny(v.dodavatel, v.dodavatel.aktivny ? `Dodávateľ „${v.dodavatel.nazov}“ je znova aktívny.` : `Dodávateľ „${v.dodavatel.nazov}“ je deaktivovaný.`)
  }

  const zmaz = async () => {
    if (!d) return
    setMazanie(false)
    setHlasenie({ druh: 'pracuje', text: 'Maže sa…' })
    const v = await zmazDodavatela(d.id)
    if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.sprava })
    onZmazany(d)
  }

  const zmenene = d?.zmenene ? [formatujCas(d.zmenene.kedy), d.zmenene.kto].filter(Boolean).join(' · ') : ''

  return (
    <PanelSpravy
      nadpis={novy ? 'Nový dodávateľ' : d.nazov}
      podnadpis={zmenene ? `Naposledy zmenené ${zmenene}` : undefined}
      onZavri={onZavri}
    >
      {upravy ? (
        <form
          ref={formular}
          noValidate
          aria-label={novy ? 'Nový dodávateľ' : `Údaje dodávateľa ${d.nazov}`}
          onSubmit={(e) => {
            e.preventDefault()
            void uloz()
          }}
          className="grid gap-3"
        >
          <PoleSpravy popis="Názov" value={polia.nazov} onChange={zmen('nazov')} chyba={chyby.nazov} required aria-required="true" maxLength={200} />
          <div className="grid gap-3 sm:grid-cols-2">
            <PoleSpravy popis="IČO" inputMode="numeric" value={polia.ico} onChange={zmen('ico')} chyba={chyby.ico} placeholder="napr. 12345678" />
            <PoleSpravy popis="Kontaktná osoba" value={polia.kontakt} onChange={zmen('kontakt')} chyba={chyby.kontakt} maxLength={200} />
            <PoleSpravy popis="E-mail" type="email" inputMode="email" value={polia.email} onChange={zmen('email')} chyba={chyby.email} />
            <PoleSpravy popis="Telefón" type="tel" inputMode="tel" value={polia.telefon} onChange={zmen('telefon')} chyba={chyby.telefon} maxLength={50} />
          </div>
          <PoleSpravy popis="Web" inputMode="url" value={polia.web} onChange={zmen('web')} chyba={chyby.web} placeholder="napr. www.siko.sk" maxLength={300} />
          <PoleSpravy
            popis="Predvolený rabat"
            jednotka="%"
            inputMode="decimal"
            value={polia.predvolenyRabat}
            onChange={zmen('predvolenyRabat')}
            chyba={chyby.predvolenyRabat}
            placeholder="žiadny"
            napoveda="Zľava z cenníkovej ceny, ktorú vám dodávateľ dáva. Predvyplní sa pri novej cene jeho položky a pri importe cenníka bez rabatu. Existujúce ceny sa nemenia."
            className="sm:max-w-64"
          />
          <TextSpravy popis="Poznámka (iba interná)" rows={3} value={polia.poznamka} onChange={zmen('poznamka')} chyba={chyby.poznamka} />
          <RiadokStavu hlasenie={hlasenie} />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="md" aria-disabled={pracuje || undefined} className="aria-disabled:cursor-default aria-disabled:opacity-50">
              {novy ? 'Pridať dodávateľa' : 'Uložiť zmeny'}
            </Button>
            <Button variant="secondary" size="md" onClick={onZavri}>
              Zrušiť
            </Button>
          </div>
        </form>
      ) : (
        d && <UdajeNaCitanie d={d} />
      )}

      {d && (
        <>
          <section aria-labelledby={`${id}-polozky`} className="mt-6 border-t border-line pt-4">
            <h3 id={`${id}-polozky`} className="font-display text-base font-bold tracking-tight">
              V cenníku: {plural(d.pocetPoloziek, 'položka', 'položky', 'položiek')}
            </h3>
            {d.pocetPoloziek > d.pocetAktivnychPoloziek && (
              <p className="mt-0.5 text-xs text-ink-2">z toho {plural(d.pocetPoloziek - d.pocetAktivnychPoloziek, 'archivovaná', 'archivované', 'archivovaných')}</p>
            )}
            {d.pocetPoloziek === 0 ? (
              <p className="mt-1 text-sm text-ink-2">Žiadna položka cenníka zatiaľ nemá tohto dodávateľa.</p>
            ) : detail ? (
              <ul className="mt-2 flex flex-col" aria-label={`Položky dodávateľa ${d.nazov}`}>
                {detail.polozky.slice(0, NAJVIAC_POLOZIEK).map((p) => (
                  <li key={p.id} className="flex items-baseline gap-2 border-b border-line py-2 text-sm last:border-b-0">
                    <span className="min-w-0 flex-1">
                      <span className="block leading-5">{p.nazov}</span>
                      <span className="block text-xs text-ink-2">
                        {[...new Set([p.modulKod ? (modulPodlaKodu(p.modulKod)?.nazov ?? p.modulKod) : null, p.sekcia || null].filter(Boolean))].join(' · ') || 'nezaradená'}
                      </span>
                    </span>
                    <span className="shrink-0 text-xs text-ink-2">{mjL(p.mj)}</span>
                    {!p.aktivna && <Stitok>archivovaná</Stitok>}
                  </li>
                ))}
              </ul>
            ) : (
              <p role="status" className="mt-1 text-sm text-ink-3">
                {chybaDetailu ?? 'Načítavajú sa položky…'}
              </p>
            )}
            {d.pocetPoloziek > 0 && (
              <Link href={odkazNaCennik(d.id)} className={buttonClass({ variant: 'link', size: 'tight', className: '-ml-2 mt-1' })}>
                {d.pocetPoloziek > NAJVIAC_POLOZIEK ? `Všetky položky v cenníku (${d.pocetPoloziek})` : 'Otvoriť v cenníku'}
              </Link>
            )}
          </section>

          {upravy && (
            <section aria-labelledby={`${id}-stav`} className="mt-6 border-t border-line pt-4">
              <h3 id={`${id}-stav`} className="font-display text-base font-bold tracking-tight">
                Stav
              </h3>
              <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-ink-2">
                {d.aktivny ? <Badge tone="profit">aktívny</Badge> : <Stitok>neaktívny</Stitok>}
                {d.aktivny ? 'Spolupracujete s ním.' : 'Ostáva pri svojich položkách v cenníku.'}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  size="md"
                  aria-disabled={pracuje || undefined}
                  onClick={() => void prepniAktivny()}
                  className="aria-disabled:cursor-default aria-disabled:opacity-50"
                >
                  {d.aktivny ? 'Deaktivovať' : 'Aktivovať'}
                </Button>
                <Button
                  variant="secondary"
                  size="md"
                  disabled={d.pocetPoloziek > 0}
                  aria-describedby={d.pocetPoloziek > 0 ? `${id}-zmazat` : undefined}
                  onClick={() => {
                    if (!pracuje) setMazanie(true)
                  }}
                >
                  Zmazať
                </Button>
              </div>
              {d.pocetPoloziek > 0 && (
                <p id={`${id}-zmazat`} className="mt-1.5 text-xs text-ink-2">
                  Dodávateľ s položkami v cenníku sa nedá zmazať. Ak s ním už nespolupracujete, deaktivujte ho.
                </p>
              )}
              {mazanie && (
                <div
                  role="alertdialog"
                  aria-labelledby={`${id}-otazka`}
                  aria-describedby={`${id}-popis`}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      e.preventDefault()
                      setMazanie(false)
                    }
                  }}
                  className="mt-3 rounded-2xl bg-warn-soft p-4 text-warn-ink"
                >
                  <p id={`${id}-otazka`} className="text-sm font-semibold">
                    Zmazať dodávateľa „{d.nazov}“?
                  </p>
                  <p id={`${id}-popis`} className="mt-1 text-sm">
                    Zmazanie sa nedá vrátiť. V histórii zmien ostane záznam.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button size="md" autoFocus onClick={() => void zmaz()}>
                      Zmazať
                    </Button>
                    <Button variant="plain" size="md" onClick={() => setMazanie(false)}>
                      Zrušiť
                    </Button>
                  </div>
                </div>
              )}
            </section>
          )}
        </>
      )}
    </PanelSpravy>
  )
}

function UdajeNaCitanie({ d }: { d: Dodavatel }) {
  const web = webAdresa(d.web)
  const riadky: [string, ReactNode][] = [
    ['IČO', d.ico ? <span className="num">{d.ico}</span> : null],
    ['Kontaktná osoba', d.kontakt || null],
    ['E-mail', d.email ? <a href={`mailto:${d.email}`} className="underline underline-offset-2">{d.email}</a> : null],
    ['Telefón', d.telefon ? <a href={`tel:${d.telefon.replace(/[^\d+]/g, '')}`} className="underline underline-offset-2 num">{d.telefon}</a> : null],
    [
      'Web',
      web ? (
        <a href={web} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 [overflow-wrap:anywhere]">
          {textWebu(d.web)}
          <span className="sr-only"> (otvorí sa v novom okne)</span>
        </a>
      ) : null,
    ],
    ['Predvolený rabat', d.predvolenyRabat === null ? null : <span className="num">{pct(d.predvolenyRabat)}</span>],
    ['Stav', d.aktivny ? <Badge tone="profit">aktívny</Badge> : <Stitok>neaktívny</Stitok>],
    ['Poznámka', d.poznamka ? <span className="whitespace-pre-line">{d.poznamka}</span> : null],
  ]
  return (
    <dl className="rounded-2xl bg-card-2 px-4 py-1">
      {riadky.map(([popis, hodnota]) => (
        <div key={popis} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 border-b border-line py-2.5 last:border-b-0">
          <dt className="text-sm text-ink-2">{popis}</dt>
          <dd className="min-w-0 text-right text-sm font-semibold">{hodnota ?? '—'}</dd>
        </div>
      ))}
    </dl>
  )
}
