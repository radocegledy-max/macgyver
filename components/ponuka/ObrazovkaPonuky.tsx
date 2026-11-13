'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState } from 'react'
import { StavUkladania } from '@/components/modul/StavUkladania'
import { useAdresaKroku } from '@/components/ram/useKrokyZakazky'
import { usePolozkyPalety } from '@/components/shell/PaletaProvider'
import { Button, ButtonLink, buttonClass } from '@/components/ui/Button'
import { HlavickaObrazovky } from '@/components/ui/HlavickaObrazovky'
import { Icon } from '@/components/ui/Icon'
import { Potvrdenie } from '@/components/ui/Potvrdenie'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { TichyBlok } from '@/components/ui/TichyBlok'
import { VydanePonuky } from '@/components/zakazky/VydanePonuky'
import { odosliVerziu, vytvorNovuVerziu } from '@/lib/data/verzie'
import { useInterneUdaje } from '@/lib/interne-udaje'
import { ZASTUPNE } from '@/lib/klient/zobrazenie'
import { poziadajModul } from '@/lib/konfigurator/skoky'
import { TRASY } from '@/lib/moduly'
import type { PolozkaPalety } from '@/lib/paleta'
import type { VydanaPonuka } from '@/lib/pohlady/evidencia'
import {
  ADRESA_NAHLADU,
  ADRESA_XLSX,
  adresaPdf,
  nalezyHlavicky,
  obsahPonuky,
  oznacenieKonfiguratora,
  vetaStavuVerzie,
  zmenaVPonuke,
  type Brzda,
  type ChybaHlavicky,
  type RiadokObsahu,
} from '@/lib/pohlady/ponuka'
import type { KartaZakazky } from '@/lib/pohlady/zakazky'
import { useObchod, useRozpocet, useVysledok } from '@/lib/store/react'
import { DialogDph, DialogKlienta, DialogPrirazky } from './DialogyPonuky'
import { KontrolaPonuky } from './KontrolaPonuky'
import { OdkazStiahnutia, useStiahnutie } from './Stiahnutie'
import { TextyPonuky, type TextyPonuky as TextyPonukyTyp } from './TextyPonuky'
import { Vypnute, ZoznamPonuky } from './ZoznamPonuky'

export type { ChybaHlavicky } from '@/lib/pohlady/ponuka'

/** Hlavička ponuky na obrazovke (bez loga a údajov firmy – tie sú v náhľade a v PDF). */
export type HlavickaObrazovky = {
  zakazka: string
  klient: string
  adresa: string
  cisloPonuky: string
  /** „YYYY-MM-DD“ */
  datum: string
  platnostDo: string
  platnostDni: number
}

export type VerziaPonuky = {
  id: string
  cislo: number
  uzamknuta: boolean
  /** ISO 8601; null = neodoslaná */
  uzamknutaKedy: string | null
  /** najnovšia verzia zákazky (iba tá sa dá odoslať) */
  posledna: boolean
}

export type ObrazovkaPonukyProps = {
  hlavicka: HlavickaObrazovky
  verzia: VerziaPonuky
  /** zákazka pre úpravu údajov klienta */
  karta: KartaZakazky
  vydane: VydanaPonuka[]
  /** rola smie meniť zákazky (Admin, Rozpočtár) */
  upravy: boolean
  /** Admin – vo formulári klienta aj vypínač AI, údaje firmy a texty ponuky v Správe */
  admin: boolean
  texty?: TextyPonukyTyp
  /** chýbajúce údaje hlavičky – vynechané = nekontroluje sa */
  chybaHlavicky?: ChybaHlavicky
  /**
   * hlavička a texty uzamknutej verzie sú zo snímky z času odoslania; false pri uzamknutej verzii = odoslaná pred
   * zavedením snímok (hlavička je z aktuálnych údajov)
   */
  zoSnimky?: boolean
}

type OtvorenyDialog = { druh: 'klient'; fokus: 'nazov' | 'meno' | 'adresa' } | { druh: 'dph' } | { druh: 'prirazka'; kod: string } | null

/**
 * „Jana Nováková · Hlavná 1, Bratislava · ponuka 2026-003/1“ – chýbajúce údaje klienta sa vynechajú (rieši ich
 * kontrola); číslo ponuky sa nezalomí pri spojovníku.
 */
function RiadokHlavicky({ h }: { h: HlavickaObrazovky }) {
  const klient = [h.klient !== ZASTUPNE.klient && h.klient, h.adresa !== ZASTUPNE.adresa && h.adresa].filter(Boolean)
  return (
    <span data-rz="hlavicka-ponuky">
      {klient.length > 0 && `${klient.join(' · ')} · `}
      <span className="whitespace-nowrap">ponuka {h.cisloPonuky}</span>
    </span>
  )
}

/**
 * Krok 4 – Ponuka (Koncept 3 §4.5, predloha `jePonuka`) pre aktívnu zákazku a verziu, jeden stĺpec v tomto poradí:
 * 1. hlavička „Ponuka pre klienta“ s klientom, adresou a číslom ponuky a tichým Upraviť (dialóg klienta a platnosti);
 *    pri odoslanej (alebo staršej) verzii jedna veta stavu s „Vytvoriť novú verziu“;
 * 2. zoznam konfigurátorov s položkami v jednom rámiku a súčty – Spolu s DPH je jediné veľké číslo (`ZoznamPonuky`);
 *    vypnuté konfigurátory s položkami v tichom zbalenom riadku;
 * 3. prepínač „Zobraziť náklad a zisk“ (interné údaje – nahrádza Zhrnutie; voľbu si pamätá prehliadač,
 *    `lib/interne-udaje`);
 * 4. kontrola pred odoslaním s opravou každého nálezu (`KontrolaPonuky`);
 * 5. Texty ponuky – zbalené (úvod a záver zo Správy, poznámky, termín a platby po konfigurátoroch);
 * 6. činy v jednom riadku: Stiahnuť ponuku (PDF) – hlavný, Odoslať klientovi (potvrdenie, uzamkne verziu), tiché
 *    Náhľad pre klienta (podstránka `/ponuka?nahlad=1`) a Excel, vpravo „Späť na skladanie“; pod tým vydané ponuky.
 * Spodná lišta sprievodcu tu nie je. Rola Len na čítanie a odoslaná verzia: všetko iba na čítanie (PDF a náhľad áno).
 */
export function ObrazovkaPonuky({ hlavicka: h, verzia, karta, vydane, upravy, admin, texty = null, chybaHlavicky, zoSnimky = false }: ObrazovkaPonukyProps) {
  const router = useRouter()
  const obchod = useObchod()
  const rozpocet = useRozpocet((s) => s.rozpocet)
  const vysledok = useVysledok((v) => v)
  const menitelna = useRozpocet((s) => s.rezim === 'uprava')
  const obsah = useMemo(() => obsahPonuky(rozpocet, vysledok), [rozpocet, vysledok])
  const [interne, nastavInterne] = useInterneUdaje()
  const stiahni = useStiahnutie()
  const adresaSkladania = useAdresaKroku(3)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const [dialog, setDialog] = useState<OtvorenyDialog>(null)
  const [potvrdit, setPotvrdit] = useState(false)
  const [textyOtvorene, setTextyOtvorene] = useState(false)
  const [otvoreneTexty, setOtvoreneTexty] = useState<ReadonlySet<string>>(() => new Set())
  const odoslat = useRef<HTMLButtonElement>(null)
  const vetaRef = useRef<HTMLDivElement>(null)
  const koren = useRef<HTMLDivElement>(null)
  // kam dať focus, keď sa prvok vykreslí (prvok, z ktorého čin prišiel, zanikol); po 5 s sa zabudne
  const fokusPo = useRef<{ selektor: string; do: number } | null>(null)
  const fokusNa = (selektor: string) => {
    fokusPo.current = { selektor, do: Date.now() + 5000 }
  }
  const fokusNaVetu = useRef(false)

  const pracuje = hlasenie?.druh === 'pracuje'
  const smieOdoslatVerziu = verzia.posledna && !verzia.uzamknuta
  const smieOdoslat = upravy && smieOdoslatVerziu
  const veta = vetaStavuVerzie(verzia)
  const prazdna = obsah.vPonuke.length === 0
  const nalezy = smieOdoslatVerziu && chybaHlavicky ? nalezyHlavicky(chybaHlavicky) : []
  const pripravena = obsah.brzdy.length === 0 && nalezy.length === 0

  useEffect(() => {
    const ciel = fokusPo.current
    if (!ciel) return
    const prvok = koren.current?.querySelector<HTMLElement>(ciel.selektor)
    if (prvok) prvok.focus()
    if (prvok || Date.now() > ciel.do) fokusPo.current = null
  })
  // po odoslaní ide focus na vetu odoslanej verzie (tlačidlo „Odoslať klientovi“ zmizne)
  useEffect(() => {
    if (fokusNaVetu.current && verzia.uzamknuta) {
      fokusNaVetu.current = false
      vetaRef.current?.focus()
    }
  }, [verzia.uzamknuta])

  const zmenVPonuke = (r: RiadokObsahu, vPonuke: boolean) => {
    const v = obchod.vykonaj(zmenaVPonuke(r.kod, vPonuke))
    if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.chyba })
    const nazov = oznacenieKonfiguratora(r)
    if (vPonuke) {
      // tlačidlo „Zapnúť“ zanikne – focus na Upraviť v jeho riadku zoznamu
      fokusNa(`[data-rz="obsah-ponuky"] li[data-modul="${r.kod}"] a, [data-rz="obsah-ponuky"] li[data-modul="${r.kod}"] button`)
      setHlasenie({ druh: 'ok', text: `${nazov} je späť v ponuke.` })
    } else {
      // riadok zanikne – focus na riadok „Vypnuté z ponuky“, kam sa konfigurátor presunul
      fokusNa('[data-rz="vypnute-z-ponuky"] button')
      setHlasenie({ druh: 'ok', text: `${nazov} je vypnutý z ponuky – položky ostali v zákazke.`, akcia: { text: 'Vrátiť', onClick: () => zmenVPonuke(r, true) } })
    }
  }

  const opravBrzdu = (b: Brzda) => {
    switch (b.ciel) {
      case 'upozornenie':
        // prvá položka bez ceny / množstva v poradí konfigurátora (focus do Množstva, ak chýba, inak do Nákup / MJ)
        if (!poziadajModul(b.kod, { druh: 'upozornenie', odZaciatku: true })) router.push(TRASY.modul(b.kod), { scroll: false })
        return
      case 'polozka':
        if (!b.polozkaId || !poziadajModul(b.kod, { druh: 'polozka', id: b.polozkaId, fokus: false })) router.push(TRASY.modul(b.kod), { scroll: false })
        return
      case 'splatky':
        setTextyOtvorene(true)
        setOtvoreneTexty((o) => new Set([...o, b.kod]))
        fokusNa(`[data-splatky="${b.kod}"] [data-k="pl:0"], [data-splatky="${b.kod}"] [data-rz="pridat-splatku"]`)
        return
      case 'prirazka':
        setDialog({ druh: 'prirazka', kod: b.kod })
        return
      case 'modul':
        router.push(TRASY.modul(b.kod), { scroll: false })
    }
  }

  const odosli = async () => {
    setPotvrdit(false)
    setHlasenie({ druh: 'pracuje', text: `Odosiela sa verzia ${verzia.cislo}…` })
    try {
      await obchod.cakajNaUlozenie()
    } catch {
      // chyba siete – stav ukladania ju ukáže; neodoslané zmeny by v uzamknutej verzii chýbali
    }
    if (obchod.stav().ukladanie.cakajuce > 0) {
      return setHlasenie({ druh: 'chyba', text: 'Rozpracované zmeny sa nepodarilo uložiť – verziu zatiaľ neodosielam. Skúste uloženie znova.' })
    }
    const o = await odosliVerziu(verzia.id)
    if (!o.ok) return setHlasenie({ druh: 'chyba', text: o.sprava })
    // správu o odoslaní ukáže (a oznámi) veta odoslanej verzie po obnovení – nie ďalší riadok stavu
    setHlasenie(null)
    fokusNaVetu.current = true
    router.refresh()
  }

  const novaVerzia = async () => {
    setHlasenie({ druh: 'pracuje', text: 'Vytvára sa nová verzia…' })
    const o = await vytvorNovuVerziu(karta.id)
    if (!o.ok) return setHlasenie({ druh: 'chyba', text: o.sprava })
    setHlasenie({ druh: 'ok', text: `Vytvorená verzia ${o.cislo} (kópia poslednej) – je otvorená na úpravy.` })
    fokusNa('[data-rz="odoslat-klientovi"]')
    router.refresh()
  }

  // paleta Ctrl K: činy ponuky
  const polozkyPalety = useMemo<PolozkaPalety[]>(
    () => [
      { id: 'ponuka-pdf', tag: '€', nazov: 'Stiahnuť ponuku (PDF)', druh: 'Akcia · Ponuka', skupina: 'rezia', odZnakov: 1, ciel: { akcia: () => void stiahni(adresaPdf()) } },
      { id: 'ponuka-nahlad', tag: '€', nazov: 'Náhľad ponuky pre klienta', druh: 'Akcia · Ponuka', skupina: 'rezia', odZnakov: 1, ciel: { href: ADRESA_NAHLADU } },
    ],
    [stiahni],
  )
  usePolozkyPalety(polozkyPalety)

  return (
    <div ref={koren} data-rz="ponuka" data-verzia={verzia.cislo} data-uzamknuta={verzia.uzamknuta || undefined}>
      <HlavickaObrazovky
        nadpis="Ponuka pre klienta"
        popis={
          <span className="flex flex-wrap items-center gap-x-1">
            <RiadokHlavicky h={h} />
            {upravy && (
              <Button variant="quiet" size="tight" className="-my-2" onClick={() => setDialog({ druh: 'klient', fokus: 'nazov' })} aria-label="Upraviť údaje klienta a platnosť ponuky">
                Upraviť
              </Button>
            )}
          </span>
        }
      />

      <div role="status" data-rz="stav-verzie">
        {veta && (
          <TichyBlok ref={vetaRef} tabIndex={-1} className="mt-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
            <p className="min-w-0 flex-[1_1_320px]">{veta}</p>
            {verzia.uzamknuta && verzia.posledna && upravy && (
              <Button variant="secondary" disabled={pracuje} onClick={() => void novaVerzia()}>
                Vytvoriť novú verziu
              </Button>
            )}
          </TichyBlok>
        )}
      </div>
      <StavUkladania bezVerzie={verzia.uzamknuta || !verzia.posledna} />
      <RiadokStavu hlasenie={hlasenie} />

      {prazdna ? (
        <>
          <TichyBlok data-rz="prazdna-ponuka" className="mt-7 p-6">
            <p className="mb-3.5">V ponuke zatiaľ nič nie je.</p>
            {menitelna ? (
              <ButtonLink href={adresaSkladania}>Začať skladať</ButtonLink>
            ) : (
              <p className="text-sm text-ink-2">Položky do ponuky pridáva Admin alebo Rozpočtár v skladaní.</p>
            )}
          </TichyBlok>
          <Vypnute obsah={obsah} menitelna={menitelna} onZapni={(r) => zmenVPonuke(r, true)} />
        </>
      ) : (
        <>
          <ZoznamPonuky
            obsah={obsah}
            interne={interne}
            menitelna={menitelna}
            onVypni={(r) => zmenVPonuke(r, false)}
            onZapni={(r) => zmenVPonuke(r, true)}
            onPrirazka={(r) => setDialog({ druh: 'prirazka', kod: r.kod })}
            onDph={() => setDialog({ druh: 'dph' })}
            onPdf={(href) => void stiahni(href)}
          />

          <label className="mt-4 flex min-h-11 cursor-pointer items-center gap-2.5 text-ink-2">
            <input
              type="checkbox"
              data-rz="interne-udaje"
              checked={interne}
              onChange={(e) => nastavInterne(e.currentTarget.checked)}
              className="size-5 shrink-0 accent-accent"
            />
            Zobraziť náklad a zisk (vidíte iba vy, klient nie)
          </label>

          {smieOdoslatVerziu && (
            <KontrolaPonuky
              brzdy={obsah.brzdy}
              hlavicka={nalezy}
              upravy={upravy}
              admin={admin}
              onBrzda={opravBrzdu}
              onKlient={(pole) => setDialog({ druh: 'klient', fokus: pole })}
            />
          )}

          <TextyPonuky
            texty={texty}
            konfiguratory={obsah.vPonuke}
            admin={admin}
            otvorene={textyOtvorene}
            onPrepni={setTextyOtvorene}
            otvoreneKonfiguratory={otvoreneTexty}
            onPrepniKonfigurator={(kod, o) =>
              setOtvoreneTexty((s) => {
                const n = new Set(s)
                if (o) n.add(kod)
                else n.delete(kod)
                return n
              })
            }
          />

          <div data-rz="ciny-ponuky" className="mt-6 flex flex-wrap items-center gap-x-2 gap-y-3">
            <OdkazStiahnutia href={adresaPdf()} className={buttonClass({ variant: 'primary', className: 'w-full sm:w-auto' })}>
              <Icon name="sipkaDole" size={18} strokeWidth={2.2} />
              Stiahnuť ponuku (PDF)
            </OdkazStiahnutia>
            {smieOdoslat && (
              <Button ref={odoslat} variant="secondary" data-rz="odoslat-klientovi" disabled={pracuje} onClick={() => setPotvrdit(true)}>
                Odoslať klientovi
              </Button>
            )}
            <ButtonLink href={ADRESA_NAHLADU} variant="quiet" size="md">
              Náhľad pre klienta
            </ButtonLink>
            {upravy && (
              <OdkazStiahnutia href={ADRESA_XLSX} className={buttonClass({ variant: 'quiet', size: 'md' })} aria-label="Excel – interný rozpočet s nákupom a prirážkami">
                Excel
              </OdkazStiahnutia>
            )}
            <ButtonLink href={adresaSkladania} variant="quiet" size="md" className="sm:ml-auto">
              Späť na skladanie
            </ButtonLink>
          </div>
          {potvrdit && (
            // Zrušiť aj Esc vrátia focus na „Odoslať klientovi“
            <Potvrdenie
              otazka={`Odoslať verziu ${verzia.cislo} klientovi a uzamknúť ju?`}
              popis={`Uzamknutie sa nedá vrátiť. Ďalšie zmeny urobíte v novej verzii (kópii).${pripravena ? '' : ' Kontrola pred odoslaním ešte niečo našla – klient v PDF uvidí chýbajúce údaje.'}`}
              onZrus={() => setPotvrdit(false)}
              navrat={() => odoslat.current}
              className="mt-3"
              rz="potvrdenie-odoslania"
            >
              <Button size="md" autoFocus onClick={() => void odosli()}>
                Odoslať a uzamknúť
              </Button>
              <Button variant="quiet" size="md" onClick={() => setPotvrdit(false)}>
                Zrušiť
              </Button>
            </Potvrdenie>
          )}
        </>
      )}

      {vydane.length > 0 && (
        <section aria-labelledby="vydane-ponuky" data-rz="vydane-ponuky" className="mt-10">
          <h2 id="vydane-ponuky" className="text-lg font-bold">
            Vydané ponuky
          </h2>
          <VydanePonuky ponuky={vydane} />
        </section>
      )}

      {dialog?.druh === 'klient' && (
        <DialogKlienta
          karta={karta}
          admin={admin}
          fokus={dialog.fokus}
          hlavicka={h}
          verzia={{ cislo: verzia.cislo, uzamknuta: verzia.uzamknuta, zoSnimky }}
          onHotovo={(sprava) => {
            setDialog(null)
            if (sprava) {
              setHlasenie({ druh: 'ok', text: verzia.uzamknuta ? `${sprava} Odoslaná verzia ${verzia.cislo} ostáva bez zmeny.` : sprava })
              router.refresh()
            }
          }}
        />
      )}
      {dialog?.druh === 'dph' && <DialogDph onZavri={() => setDialog(null)} />}
      {dialog?.druh === 'prirazka' && <DialogPrirazky kod={dialog.kod} onZavri={() => setDialog(null)} />}
    </div>
  )
}
