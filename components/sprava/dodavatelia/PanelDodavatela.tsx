'use client'

import Link from 'next/link'
import { useEffect, useId, useState, type ReactNode } from 'react'
import { RiadokUdaja } from '@/components/nastavenia/spolocne'
import { NADPIS_BLOKU } from '@/components/ui/Nadpisy'
import { useFocusNaChybu } from '@/components/ui/useFocusNaChybu'
import { Button, buttonClass } from '@/components/ui/Button'
import { Chip } from '@/components/ui/Chip'
import { Potvrdenie } from '@/components/ui/Potvrdenie'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { mjL, plural, prirazkaVPoli } from '@/lib/kalkulacia/format'
import { modulPodlaKodu } from '@/lib/moduly'
import { detailDodavatela, nastavAktivnehoDodavatela, upravDodavatela, zalozDodavatela, zmazDodavatela } from '@/lib/sprava/akcie'
import type { DetailDodavatela, Dodavatel } from '@/lib/sprava/typy'
import { dodavatelSchema } from '@/lib/sprava/vstupy'
import { formatujCas } from '@/lib/store/texty'
import { chybyPoli } from '../ciselniky/spolocne'
import { Pole, TextovePole } from '@/components/ui/Pole'
import { PoleIcDph } from '@/components/vies/PoleIcDph'
import { StavVies } from '@/components/vies/StavVies'
import type { ViesJson } from '@/lib/vies/typy'
import { PanelSpravy } from './PanelSpravy'
import { odkazNaCennik, textPoloziek, textRabatu, textWebu, webAdresa } from './texty'

type Polia = {
  nazov: string
  ico: string
  dic: string
  icDph: string
  adresa: string
  kontakt: string
  email: string
  telefon: string
  web: string
  poznamka: string
  predvolenyRabat: string
}

const PRAZDNE: Polia = { nazov: '', ico: '', dic: '', icDph: '', adresa: '', kontakt: '', email: '', telefon: '', web: '', poznamka: '', predvolenyRabat: '' }

const poliaZ = (d: Dodavatel | null): Polia =>
  d
    ? {
        nazov: d.nazov,
        ico: d.ico,
        dic: d.dic,
        icDph: d.icDph,
        adresa: d.adresa,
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

/** Nadpis bloku v paneli (15 px / 800 – o stupeň menší ako nadpis panela) – ako v paneli položky cenníka. */
/** Blok panela za linkou `line-2`. */
const BLOK = 'mt-8 border-t border-line-2 pt-5'

export type PanelDodavatelaProps = {
  /** null = nový dodávateľ */
  dodavatel: Dodavatel | null
  /** Admin upravuje; Rozpočtár vidí údaje na čítanie */
  upravy: boolean
  /** názvy všetkých dodávateľov (kontrola duplicity pri poli ešte pred odoslaním) */
  nazvy: readonly { id: string; nazov: string }[]
  onZavri: () => void
  /** zápis sa podaril; `zavriet` = panel sa po ňom zavrie (založenie, uloženie úprav – nie zmena stavu) */
  onUlozeny: (d: Dodavatel, sprava: string, zavriet: boolean) => void
  onZmazany: (d: Dodavatel) => void
}

/**
 * Panel dodávateľa (`Dialog` vzhlad="panel"): Admin zakladá a upravuje v jednom stĺpci polí s hláškami pri poliach
 * z tej istej schémy ako na serveri; Uložiť a Zrušiť sú v pätke panela (aj s riadkom stavu – súbežná úprava ponúkne
 * „Načítať znova“). Pod formulárom položky dodávateľa v cenníku (najviac 8 a odkaz do Položiek a cien) a stav:
 * deaktivácia / aktivácia a zmazanie s potvrdením (iba bez položiek v cenníku – inak vysvetlenie). Rozpočtár vidí
 * údaje na čítanie a položky.
 */
export function PanelDodavatela({ dodavatel: d, upravy, nazvy, onZavri, onUlozeny, onZmazany }: PanelDodavatelaProps) {
  const id = useId()
  const novy = d === null
  const [polia, setPolia] = useState<Polia>(() => poliaZ(d))
  // výsledok „Overiť vo VIES“ – uloží sa so záznamom (server ho zahodí, ak nepatrí k IČ DPH v poli)
  const [vies, setVies] = useState<ViesJson | null>(d?.vies ?? null)
  const [verzia, setVerzia] = useState(d?.verziaRiadku)
  const [chyby, setChyby] = useState<Record<string, string>>({})
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const [detail, setDetail] = useState<DetailDodavatela | null>(null)
  const [chybaDetailu, setChybaDetailu] = useState<string | null>(null)
  const [mazanie, setMazanie] = useState(false)
  const { obal: formular, poOdoslani } = useFocusNaChybu<HTMLFormElement>()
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

  const zrusChybu = (k: string) => {
    if (chyby[k]) setChyby((c) => Object.fromEntries(Object.entries(c).filter(([pole]) => pole !== k)))
  }

  const zmen = (k: keyof Polia) => (e: { currentTarget: { value: string } }) => {
    const hodnota = e.currentTarget.value
    setPolia((p) => ({ ...p, [k]: hodnota }))
    zrusChybu(k)
  }

  const nacitajZnova = async () => {
    if (!d) return
    setHlasenie({ druh: 'pracuje', text: 'Načítava sa…' })
    const v = await detailDodavatela(d.id)
    if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.sprava })
    setPolia(poliaZ(v.dodavatel))
    setVies(v.dodavatel.vies)
    setVerzia(v.dodavatel.verziaRiadku)
    setDetail(v.dodavatel)
    setChyby({})
    setHlasenie({ druh: 'ok', text: 'Údaje sú načítané znova. Ak treba, zmeny zopakujte.' })
  }

  const uloz = async () => {
    if (pracuje) return
    const vstup = { ...polia, vies }
    const v = dodavatelSchema.safeParse(vstup)
    const noveChyby = v.success ? {} : chybyPoli(v.error)
    const nazov = polia.nazov.trim().toLocaleLowerCase('sk')
    if (!noveChyby.nazov && nazvy.some((x) => x.id !== d?.id && x.nazov.toLocaleLowerCase('sk') === nazov)) {
      noveChyby.nazov = `Dodávateľ „${polia.nazov.trim()}“ už existuje.`
    }
    setChyby(noveChyby)
    if (Object.keys(noveChyby).length > 0) {
      poOdoslani()
      return setHlasenie(null)
    }
    setHlasenie({ druh: 'pracuje', text: 'Ukladá sa…' })
    const odpoved = novy ? await zalozDodavatela(vstup) : await upravDodavatela(d.id, vstup, verzia)
    if (!odpoved.ok) {
      if (odpoved.konflikt === 'duplicita') {
        setHlasenie(null)
        setChyby({ nazov: odpoved.sprava })
        return poOdoslani()
      }
      return setHlasenie({
        druh: 'chyba',
        text: odpoved.sprava,
        akcia: odpoved.konflikt === 'subezna' && !novy ? { text: 'Načítať znova', onClick: () => void nacitajZnova() } : undefined,
      })
    }
    onUlozeny(odpoved.dodavatel, novy ? `Dodávateľ „${odpoved.dodavatel.nazov}“ je pridaný.` : `Zmeny dodávateľa „${odpoved.dodavatel.nazov}“ sú uložené.`, true)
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
    onUlozeny(v.dodavatel, v.dodavatel.aktivny ? `Dodávateľ „${v.dodavatel.nazov}“ je znova aktívny.` : `Dodávateľ „${v.dodavatel.nazov}“ je deaktivovaný.`, false)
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
  const idFormulara = `${id}-formular`

  return (
    <PanelSpravy
      nadpis={novy ? 'Nový dodávateľ' : d.nazov}
      podnadpis={upravy ? (zmenene ? `Naposledy zmenené ${zmenene}` : undefined) : 'Iba na čítanie – upravuje administrátor.'}
      onZavri={onZavri}
      rz="panel-dodavatela"
      paticka={
        upravy && (
          <div className="w-full">
            <RiadokStavu hlasenie={hlasenie} className="[&:not(:empty)]:mb-3 [&>p]:mt-0" />
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="quiet" onClick={onZavri}>
                Zrušiť
              </Button>
              <Button type="submit" form={idFormulara} aria-disabled={pracuje || undefined} className="aria-disabled:cursor-default aria-disabled:opacity-50">
                {novy ? 'Pridať dodávateľa' : 'Uložiť zmeny'}
              </Button>
            </div>
          </div>
        )
      }
    >
      {upravy ? (
        <form
          ref={formular}
          id={idFormulara}
          noValidate
          aria-label={novy ? 'Nový dodávateľ' : `Údaje dodávateľa ${d.nazov}`}
          onSubmit={(e) => {
            e.preventDefault()
            void uloz()
          }}
          className="grid gap-5"
        >
          <Pole popis="Názov" value={polia.nazov} onChange={zmen('nazov')} chyba={chyby.nazov} required aria-required="true" maxLength={200} />
          <Pole popis="IČO" inputMode="numeric" value={polia.ico} onChange={zmen('ico')} chyba={chyby.ico} placeholder="napr. 12345678" />
          <Pole popis="DIČ" inputMode="numeric" value={polia.dic} onChange={zmen('dic')} chyba={chyby.dic} placeholder="napr. 2012345678" />
          <PoleIcDph
            value={polia.icDph}
            onChange={(hodnota) => {
              setPolia((p) => ({ ...p, icDph: hodnota }))
              zrusChybu('icDph')
            }}
            chyba={chyby.icDph}
            vies={vies}
            onVies={setVies}
            nazov={polia.nazov}
            adresa={polia.adresa}
            onPouzi={({ nazov, adresa }) => {
              setPolia((p) => ({ ...p, nazov, adresa }))
              zrusChybu('nazov')
              zrusChybu('adresa')
            }}
            jednoriadkovaAdresa={false}
          />
          <TextovePole popis="Adresa" rows={2} value={polia.adresa} onChange={zmen('adresa')} chyba={chyby.adresa} maxLength={500} />
          <Pole popis="Kontaktná osoba" value={polia.kontakt} onChange={zmen('kontakt')} chyba={chyby.kontakt} maxLength={200} />
          <Pole popis="E-mail" type="email" inputMode="email" value={polia.email} onChange={zmen('email')} chyba={chyby.email} />
          <Pole popis="Telefón" type="tel" inputMode="tel" value={polia.telefon} onChange={zmen('telefon')} chyba={chyby.telefon} maxLength={50} />
          <Pole popis="Web" inputMode="url" value={polia.web} onChange={zmen('web')} chyba={chyby.web} placeholder="napr. www.siko.sk" maxLength={300} />
          <Pole
            popis="Predvolený rabat"
            jednotka="%"
            inputMode="decimal"
            value={polia.predvolenyRabat}
            onChange={zmen('predvolenyRabat')}
            chyba={chyby.predvolenyRabat}
            placeholder="žiadny"
            napoveda="Zľava z cenníkovej ceny, ktorú vám dodávateľ dáva. Predvyplní sa pri novej cene jeho položky a pri importe cenníka bez rabatu. Existujúce ceny sa nemenia."
          />
          <TextovePole popis="Poznámka (iba interná)" rows={3} value={polia.poznamka} onChange={zmen('poznamka')} chyba={chyby.poznamka} />
        </form>
      ) : (
        d && <UdajeNaCitanie d={d} />
      )}

      {d && (
        <section aria-labelledby={`${id}-polozky`} className={BLOK} data-rz="polozky-dodavatela">
          <h3 id={`${id}-polozky`} className={NADPIS_BLOKU}>
            Položky v cenníku
          </h3>
          <p className="mt-1 text-[13px] font-medium text-ink-2">
            {d.pocetPoloziek === 0
              ? 'Žiadna položka cenníka zatiaľ nemá tohto dodávateľa.'
              : [
                  textPoloziek(d.pocetPoloziek),
                  d.pocetPoloziek > d.pocetAktivnychPoloziek ? `z toho ${plural(d.pocetPoloziek - d.pocetAktivnychPoloziek, 'archivovaná', 'archivované', 'archivovaných')}` : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
          </p>
          {d.pocetPoloziek > 0 &&
            (detail ? (
              <ul className="mt-2.5 overflow-hidden rounded-card bg-card ramik" aria-label={`Položky dodávateľa ${d.nazov}`}>
                {detail.polozky.slice(0, NAJVIAC_POLOZIEK).map((p) => (
                  <li key={p.id} className="flex items-center gap-3 border-t border-line-2 px-3.5 py-2.5 first:border-t-0">
                    <span className="min-w-0 flex-1">
                      <span className="block font-bold leading-5 wrap-break-word">{p.nazov}</span>
                      <span className="block text-[13px] font-medium text-ink-2">
                        {[...new Set([p.modulKod ? (modulPodlaKodu(p.modulKod)?.nazov ?? p.modulKod) : null, p.sekcia || null].filter(Boolean))].join(' · ') || 'nezaradená'}
                      </span>
                    </span>
                    {!p.aktivna && <Chip>archivovaná</Chip>}
                    <span className="shrink-0 text-[13px] font-semibold text-ink-2">{mjL(p.mj)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p role="status" className="mt-2 text-[13px] font-medium text-ink-2">
                {chybaDetailu ?? 'Načítavajú sa položky…'}
              </p>
            ))}
          {d.pocetPoloziek > 0 && (
            <Link href={odkazNaCennik(d.id)} className={buttonClass({ variant: 'link', size: 'tight', className: '-ml-2 mt-2' })}>
              {d.pocetPoloziek > NAJVIAC_POLOZIEK ? `Všetky položky v cenníku (${d.pocetPoloziek})` : 'Otvoriť v cenníku'}
            </Link>
          )}
        </section>
      )}

      {d && upravy && (
        <section aria-labelledby={`${id}-stav`} className={BLOK} data-rz="stav-dodavatela">
          <h3 id={`${id}-stav`} className={NADPIS_BLOKU}>
            Stav
          </h3>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-[13px] font-medium text-ink-2">
            {d.aktivny ? <Chip tone="uspech">aktívny</Chip> : <Chip tone="neutral">neaktívny</Chip>}
            {d.aktivny ? 'Spolupracujete s ním.' : 'Ostáva pri svojich položkách v cenníku.'}
          </p>
          <div className="mt-3 flex flex-wrap gap-3">
            <Button
              variant="secondary"
              aria-disabled={pracuje || undefined}
              onClick={() => void prepniAktivny()}
              className="aria-disabled:cursor-default aria-disabled:opacity-50"
            >
              {d.aktivny ? 'Deaktivovať' : 'Aktivovať'}
            </Button>
            {d.pocetPoloziek === 0 && (
              <Button
                variant="quiet"
                onClick={() => {
                  if (!pracuje) setMazanie(true)
                }}
              >
                Zmazať
              </Button>
            )}
          </div>
          {d.pocetPoloziek > 0 && <p className="mt-2.5 text-[13px] font-medium text-ink-2">Dodávateľ s položkami v cenníku sa nedá zmazať. Ak s ním už nespolupracujete, deaktivujte ho.</p>}
          {mazanie && (
            <Potvrdenie
              otazka={`Zmazať dodávateľa „${d.nazov}“?`}
              popis="Zmazanie sa nedá vrátiť. V histórii zmien ostane záznam."
              onZrus={() => setMazanie(false)}
              className="mt-3"
              triedaOtazky="wrap-break-word"
            >
              <Button size="md" autoFocus onClick={() => void zmaz()}>
                Zmazať
              </Button>
              <Button variant="secondary" size="md" onClick={() => setMazanie(false)}>
                Zrušiť
              </Button>
            </Potvrdenie>
          )}
        </section>
      )}
    </PanelSpravy>
  )
}

/** Údaje dodávateľa pre Rozpočtára: riadky popis – hodnota. */
function UdajeNaCitanie({ d }: { d: Dodavatel }) {
  const web = webAdresa(d.web)
  const riadky: [string, ReactNode][] = [
    ['IČO', d.ico ? <span className="num">{d.ico}</span> : null],
    ['DIČ', d.dic ? <span className="num">{d.dic}</span> : null],
    ['IČ DPH', d.icDph ? <span className="num">{d.icDph}</span> : null],
    ['Adresa', d.adresa ? <span className="whitespace-pre-line">{d.adresa}</span> : null],
    ['Kontaktná osoba', d.kontakt || null],
    ['E-mail', d.email ? <a href={`mailto:${d.email}`} className="underline underline-offset-2 [overflow-wrap:anywhere]">{d.email}</a> : null],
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
    ['Predvolený rabat', textRabatu(d.predvolenyRabat)],
    ['Stav', d.aktivny ? 'aktívny' : 'neaktívny'],
    ['Poznámka', d.poznamka ? <span className="whitespace-pre-line">{d.poznamka}</span> : null],
  ]
  return (
    <dl data-rz="udaje-dodavatela" className="rounded-card bg-card px-3.5 ramik">
      {riadky.map(([popis, hodnota]) =>
        popis === 'IČ DPH' && d.icDph ? (
          // IČ DPH so stavom overenia vo VIES – tichý riadok cez celú šírku pod číslom (druhé `dd` toho istého `dt`)
          <div key={popis} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 border-b border-line py-3" data-rz="ic-dph-na-citanie">
            <dt className="text-sm text-ink-2">{popis}</dt>
            <dd className="text-[15px] font-semibold text-ink">{hodnota}</dd>
            <dd className="basis-full">
              <StavVies vies={d.vies} icDph={d.icDph} />
            </dd>
          </div>
        ) : (
          <RiadokUdaja key={popis} popis={popis}>
            {hodnota ?? <span className="font-normal text-ink-2">—</span>}
          </RiadokUdaja>
        ),
      )}
    </dl>
  )
}
