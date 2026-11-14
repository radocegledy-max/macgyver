'use client'

import { useMemo, useState, type KeyboardEvent } from 'react'
import { useKlavesyHistorie } from '@/components/modul/useKlavesyHistorie'
import { SpodnaLista } from '@/components/ram/SpodnaLista'
import { Stranka } from '@/components/ram/Stranka'
import { Button } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { Dialog } from '@/components/ui/Dialog'
import { DlazdicaVyberu } from '@/components/ui/DlazdicaVyberu'
import { HlavickaObrazovky } from '@/components/ui/HlavickaObrazovky'
import { TichyBlok } from '@/components/ui/TichyBlok'
import { plural } from '@/lib/kalkulacia/format'
import { dalsiaDlazdica, jeSipka } from '@/lib/klavesnica/dlazdice'
import { TRASY } from '@/lib/moduly'
import { zmenaVPonuke } from '@/lib/pohlady/ponuka'
import { kodyDlazdic, pohladVyberu, potvrdenieVypnutia, vetaIbaNaCitanie, type DlazdicaKroku, type ZobrazenieDlazdice } from '@/lib/pohlady/vyber'
import { useObchod, useRozpocet, useVysledok } from '@/lib/store/react'
import { HlaskyUkladania } from './HlaskyUkladania'

export type VyberKonfiguratorovProps = {
  /** poradie a skrytie dlaždíc zo Správy → Konfigurátory; chýba = poradie dizajnu, nič skryté */
  zobrazenie?: readonly ZobrazenieDlazdice[] | undefined
}

/**
 * Mriežka dlaždíc (Vzhľad B §4.2): na mobile dve v riadku, od 768 px dlaždice aspoň 160 px – pri obsahu 1 088 px
 * (okno 1 440 px) šesť v riadku (skupiny so 6 konfigurátormi sú celý riadok), pri 672 px (1 024 px) tri. Najdlhší
 * názov („Batérie / sanita / obklad / dlažba / radiátory“) má najviac tri riadky, ostatné najviac dva (nikdy štyri ako
 * pri 140 px). Dlaždica má najmenšiu výšku pre dva riadky názvu a počet; dlaždice v riadku sú rovnako vysoké.
 */
const MRIEZKA = 'grid grid-cols-2 gap-3 md:grid-cols-[repeat(auto-fill,minmax(160px,1fr))]'

/**
 * Krok 1 zákazky – Konfigurátory (Vzhľad B §4.2, Koncept 3 §4.2): otázka „Čo sa bude v tejto zákazke robiť?“,
 * dlaždice 18 konfigurátorov v štyroch skupinách so štítkom skupiny (11 px / 800 verzálky) a spodná lišta (Zákazky ·
 * „Vybrané: 3 konfigurátory“ · **Ďalej: Výmery**).
 *
 * Klik na dlaždicu iba vyberá alebo ruší výber – nikam nevedie. Výber = konfigurátor je v zákazke zapnutý: operácia
 * `modul.uprav { zapnuty }` cez obchod rozpočtu (Vrátiť zmenu / Ctrl Z, AuditLog, ukladanie). Zrušenie výberu
 * konfigurátora s položkami sa najprv spýta (položky ostanú v zákazke, len nepôjdu do ponuky). Bez výberu je Ďalej
 * neaktívne a stav v lište vysvetľuje prečo.
 *
 * Klávesnica: dlaždice sú prepínacie tlačidlá (`aria-pressed`) v poradí Tab, Medzera / Enter prepne, šípky presúvajú
 * focus medzi dlaždicami. Číselné skratky doterajšieho rozcestníka (1 – 18 otvorí konfigurátor) sú zrušené – krok 1
 * nikam nenaviguje. Mimo režimu úprav (odoslaná alebo staršia verzia, Čitateľ) je výber iba na čítanie s jednou vetou
 * prečo; Ďalej funguje.
 */
export function VyberKonfiguratorov({ zobrazenie }: VyberKonfiguratorovProps) {
  const obchod = useObchod()
  const moduly = useRozpocet((s) => s.rozpocet.moduly)
  const vysledky = useVysledok((v) => v.moduly)
  const rezim = useRozpocet((s) => s.rezim)
  const upravy = rezim === 'uprava'
  const veta = vetaIbaNaCitanie(rezim)
  useKlavesyHistorie()

  const vstup = useMemo(() => moduly.map((m) => ({ kod: m.kod, zapnuty: m.zapnuty, pocetPoloziek: vysledky[m.kod]?.pocetPoloziek ?? 0 })), [moduly, vysledky])
  // dlaždice viditeľné pri otvorení ostanú, aj keď skrytému konfigurátoru zrušíte výber (nezmizne pod rukou)
  const [pociatocne] = useState(() => kodyDlazdic(pohladVyberu({ moduly: vstup, zobrazenie })))
  const pohlad = useMemo(() => pohladVyberu({ moduly: vstup, zobrazenie, vzdyUkazat: pociatocne }), [vstup, zobrazenie, pociatocne])
  const [vypnutie, setVypnutie] = useState<DlazdicaKroku | null>(null)

  const nastav = (kod: string, zapnuty: boolean) => void obchod.vykonaj(zmenaVPonuke(kod, zapnuty))
  const prepni = (d: DlazdicaKroku) => {
    if (!upravy) return
    if (d.vybrana && d.pocet > 0) setVypnutie(d)
    else nastav(d.kod, !d.vybrana)
  }

  const sipky = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!jeSipka(e.key) || e.altKey || e.ctrlKey || e.metaKey) return
    const aktualna = (e.target as HTMLElement).closest<HTMLElement>('[data-tile]')
    if (!aktualna) return
    const vsetky = [...e.currentTarget.querySelectorAll<HTMLElement>('[data-tile]')]
    const i = dalsiaDlazdica(
      e.key,
      vsetky.indexOf(aktualna),
      vsetky.map((el) => el.getBoundingClientRect()),
    )
    const dalsia = i === null ? undefined : vsetky[i]
    if (dalsia) {
      e.preventDefault()
      dalsia.focus()
    }
  }

  const otazka = vypnutie ? potvrdenieVypnutia(vypnutie.nazov, vypnutie.pocet) : null
  const bezVyberu = pohlad.vybranych === 0

  return (
    <>
      <Stranka data-rz="vyber-konfiguratorov" data-rezim={rezim}>
        <HlavickaObrazovky nadpis="Čo sa bude v tejto zákazke robiť?" popis="Vyberte konfigurátory. Ďalšie pridáte kedykoľvek neskôr." />
        {veta && (
          <TichyBlok as="p" data-rz="iba-na-citanie" className="mt-5 text-sm font-medium text-ink-2">
            {veta}
          </TichyBlok>
        )}
        <HlaskyUkladania />
        <div onKeyDown={sipky} className="mt-2">
          {pohlad.skupiny.map((g) => (
            <section key={g.kluc} data-group={g.kluc} aria-labelledby={`skupina-${g.kluc}`} className="mt-6">
              <h2 id={`skupina-${g.kluc}`} className="stitok-stlpca mb-3 text-ink-2">
                {g.nazov}
              </h2>
              <div className={MRIEZKA}>
                {g.dlazdice.map((d) => (
                  <DlazdicaVyberu
                    key={d.kod}
                    data-tile={d.cislo}
                    data-kod={d.kod}
                    data-skryta={d.skryta || undefined}
                    nazov={d.nazov}
                    obrazok={d.ikona}
                    popis={d.popis ?? undefined}
                    vybrana={d.vybrana}
                    onClick={() => prepni(d)}
                    aria-disabled={upravy ? undefined : true}
                    className={cx('min-h-[168px] justify-start', upravy ? undefined : 'cursor-default')}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
        <Dialog
          otvoreny={vypnutie !== null}
          onZavri={() => setVypnutie(null)}
          nadpis={otazka?.nadpis}
          popis={otazka?.popis}
          rz="potvrdenie-vypnutia"
          paticka={
            <>
              <Button variant="secondary" onClick={() => setVypnutie(null)}>
                Nechať zapnutý
              </Button>
              <Button
                data-autofocus
                onClick={() => {
                  if (vypnutie) nastav(vypnutie.kod, false)
                  setVypnutie(null)
                }}
              >
                Vypnúť
              </Button>
            </>
          }
        />
      </Stranka>
      <SpodnaLista
        spat={{ href: TRASY.zakazky, text: 'Zákazky', rz: 'spat-kroku' }}
        popisStavu={bezVyberu ? undefined : 'Vybrané:'}
        stav={bezVyberu ? pohlad.stav : <strong>{plural(pohlad.vybranych, 'konfigurátor', 'konfigurátory', 'konfigurátorov')}</strong>}
        dalej={{ href: TRASY.vymery, text: 'Ďalej: Výmery', disabled: upravy && bezVyberu, rz: 'dalej-kroku' }}
      />
    </>
  )
}
