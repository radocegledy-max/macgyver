'use client'

import { useId, useMemo, useState, type KeyboardEvent } from 'react'
import { useKlavesyHistorie } from '@/components/modul/useKlavesyHistorie'
import { SpodnaLista } from '@/components/ram/SpodnaLista'
import { Stranka } from '@/components/ram/Stranka'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { DlazdicaVyberu } from '@/components/ui/DlazdicaVyberu'
import { HlavickaObrazovky } from '@/components/ui/HlavickaObrazovky'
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
 * Krok 1 zákazky – Konfigurátory (Koncept 3 §4.2, predloha `jeVyber`): otázka „Čo sa bude v tejto zákazke robiť?“,
 * dlaždice 18 konfigurátorov v štyroch tichých skupinách a spodná lišta (Zákazky · „Vybrané: 2 konfigurátory“ · Ďalej
 * na Výmery).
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
  const idVety = useId()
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
          <p id={idVety} data-rz="iba-na-citanie" className="mt-3 text-sm font-medium text-ink-2">
            {veta}
          </p>
        )}
        <HlaskyUkladania />
        <div onKeyDown={sipky}>
          {pohlad.skupiny.map((g) => (
            <section key={g.kluc} data-group={g.kluc} aria-labelledby={`skupina-${g.kluc}`}>
              <h2 id={`skupina-${g.kluc}`} className="mb-2.5 mt-6 text-[13px] font-semibold text-ink-2">
                {g.nazov}
              </h2>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-3">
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
                    aria-describedby={veta ? idVety : undefined}
                    className={upravy ? undefined : 'cursor-default'}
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
              <Button
                data-autofocus
                onClick={() => {
                  if (vypnutie) nastav(vypnutie.kod, false)
                  setVypnutie(null)
                }}
              >
                Vypnúť
              </Button>
              <Button variant="secondary" onClick={() => setVypnutie(null)}>
                Nechať zapnutý
              </Button>
            </>
          }
        >
          {null}
        </Dialog>
      </Stranka>
      <SpodnaLista
        spat={{ href: TRASY.zakazky, text: 'Zákazky', rz: 'spat-kroku' }}
        stav={pohlad.stav}
        dalej={{ href: TRASY.vymery, disabled: upravy && bezVyberu, rz: 'dalej-kroku' }}
      />
    </>
  )
}
