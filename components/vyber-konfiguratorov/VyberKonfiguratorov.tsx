'use client'

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useKlavesyHistorie } from '@/components/modul/useKlavesyHistorie'
import { ODKAZ_STAVU, SpodnaLista } from '@/components/ram/SpodnaLista'
import { useUdajeShellu } from '@/components/shell/ShellProvider'
import { Stranka } from '@/components/ram/Stranka'
import { cx } from '@/components/ui/cx'
import { DlazdicaVyberu } from '@/components/ui/DlazdicaVyberu'
import { TlacidloNovsejVerzie } from '@/components/zakazky/NovaVerzia'
import { HlavickaObrazovky } from '@/components/ui/HlavickaObrazovky'
import type { Hlasenie } from '@/components/ui/RiadokStavu'
import { TichyBlok } from '@/components/ui/TichyBlok'
import { plural } from '@/lib/kalkulacia/format'
import { cisloKonfiguratora } from '@/lib/konfigurator/skladanie'
import { dalsiaDlazdica, jeSipka } from '@/lib/klavesnica/dlazdice'
import { TRASY } from '@/lib/moduly'
import {
  dovetokZavislych,
  kodyDlazdic,
  oznamPlati,
  pohladVyberu,
  prepnutieDlazdice,
  rozdielPonuky,
  textOznamuVyberu,
  ukazZrusitVyber,
  vetaIbaNaCitanie,
  vratenieVyberu,
  zrusenieVyberu,
  type DlazdicaKroku,
  type ZmenaVyberu,
  type ZobrazenieDlazdice,
} from '@/lib/pohlady/vyber'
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
 * Oznam s „Vrátiť“ po vypnutí (kolo k24 a-B1 aj po zapnutí – `zapnutie`): dotknuté konfigurátory, text a kam ide focus po
 * Vrátiť (tlačidlo Vrátiť zanikne).
 */
type Oznam = { kody: string[]; text: string; navrat: string; zapnutie: boolean }

const DLAZDICA = (kod: string) => `[data-rz="vyber-konfiguratorov"] [data-kod="${kod}"]`
const ZRUSIT_VYBER = '[data-rz="zrusit-vyber"]'
const VRATIT = '[data-rz="oznam-listy"] button'

/**
 * Krok 1 zákazky – Konfigurátory (Vzhľad B §4.2, Koncept 3 §4.2): otázka „Čo sa bude v tejto zákazke robiť?“,
 * dlaždice 18 konfigurátorov v štyroch skupinách so štítkom skupiny (11 px / 800 verzálky) – na dlaždici vľavo hore
 * číslo konfigurátora 01 – 18 ako v bočnom paneli (kolo k22 C6) – a spodná lišta (Zákazky · „Vybrané: 3 konfigurátory“
 * · **Ďalej: Výmery**).
 *
 * Klik na dlaždicu iba vyberá alebo ruší výber – nikam nevedie. Výber = konfigurátor je v zákazke zapnutý: operácia
 * `modul.uprav { zapnuty }` cez obchod rozpočtu (Vrátiť zmenu / Ctrl Z, AuditLog, ukladanie). Zrušenie výberu je
 * okamžité, bez otázky – položky ostanú v zákazke, len nepôjdu do ponuky; pri konfigurátore s položkami to povie
 * oznam nad spodnou lištou („Konfigurátor Podlaha nepôjde do ponuky ani PDF (-1 234,00 €) · položky ostávajú uložené“,
 * zapnutie „Konfigurátor Podlaha je znova v ponuke (+1 234,00 €)“ – kolo k24 a-B1) s **Vrátiť** (doterajší `RiadokStavu`). Od dvoch vybraných
 * je v lište tiché **Zrušiť výber** – vypne všetky jednou dávkou (jedno Vrátiť
 * zmenu) s oznamom „Výber zrušený · položky ostávajú uložené“. Oznam zmizne pri ďalšom prepnutí, alebo keď už nič
 * z neho nie je vypnuté (Vrátiť zmenu, Ctrl Z). Bez výberu je Ďalej neaktívne a stav v lište vysvetľuje prečo.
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
  // Čitateľ v odoslanej verzii: veta bez „Zmeny urobte v novej verzii“ (kolo k21 C5); staršia verzia s odkazom na
  // najnovšiu (kolo k22 A2)
  const zakazka = useUdajeShellu().zakazka
  const novsia = zakazka?.novsia !== undefined
  const veta = vetaIbaNaCitanie(rezim, zakazka?.lenCitanie === true, novsia)
  useKlavesyHistorie()

  const vstup = useMemo(() => moduly.map((m) => ({ kod: m.kod, zapnuty: m.zapnuty, pocetPoloziek: vysledky[m.kod]?.pocetPoloziek ?? 0 })), [moduly, vysledky])
  // dlaždice viditeľné pri otvorení ostanú, aj keď skrytému konfigurátoru zrušíte výber (nezmizne pod rukou)
  const [pociatocne] = useState(() => kodyDlazdic(pohladVyberu({ moduly: vstup, zobrazenie })))
  const pohlad = useMemo(() => pohladVyberu({ moduly: vstup, zobrazenie, vzdyUkazat: pociatocne }), [vstup, zobrazenie, pociatocne])
  const [oznam, setOznam] = useState<Oznam | null>(null)
  const [chyba, setChyba] = useState<string | null>(null)
  // kam dať focus po prekreslení (prvok, z ktorého čin prišiel, zanikol); po 5 s sa zabudne
  const fokusPo = useRef<{ selektor: string; do: number } | null>(null)
  useEffect(() => {
    const ciel = fokusPo.current
    if (!ciel) return
    const prvok = document.querySelector<HTMLElement>(ciel.selektor)
    // prvok v lepenej spodnej lište je vždy v okne – bez posunu (scroll-padding by stránku odrolovalo na koniec)
    if (prvok) prvok.focus({ preventScroll: prvok.closest('[data-rz="spodna-lista"]') !== null })
    if (prvok || Date.now() > ciel.do) fokusPo.current = null
  })

  /**
   * Vykoná zmenu výberu; oznam s Vrátiť nahradí predošlý (zmena bez oznamu ho zavrie). Vypnutie aj zapnutie konfigurátora
   * s položkami povie rozdiel ponuky z enginu (kolo k24, a-B1 – „… nepôjde do ponuky ani PDF (-9 346,59 €)“).
   */
  const zmen = (z: ZmenaVyberu, navrat: string) => {
    const predStav = obchod.stav()
    const pred = predStav.rozpocet.moduly
    const v = obchod.vykonaj(z.operacie)
    setChyba(v.ok ? null : v.chyba)
    const po = obchod.stav()
    const text = v.ok ? textOznamuVyberu(z, rozdielPonuky(predStav.vysledok, po.vysledok)) : null
    // vypnutie konfigurátora prác: materiál, ktorý sa z neho ráta, zmizol z rozpočtu – oznam to povie
    const dovetok = text !== null && z.kody.length === 1 && z.prepnutie?.zapnutie !== true ? dovetokZavislych(pred, po.rozpocet.moduly, z.kody) : ''
    setOznam(text !== null ? { kody: z.kody, text: text + dovetok, navrat, zapnutie: z.prepnutie?.zapnutie === true } : null)
    return v.ok
  }
  const prepni = (d: DlazdicaKroku) => {
    if (upravy) zmen(prepnutieDlazdice(d), DLAZDICA(d.kod))
  }
  const zrusVyber = () => {
    // „Zrušiť výber“ zanikne (nič nie je vybrané) – focus na Vrátiť v ozname
    if (zmen(zrusenieVyberu(vstup), ZRUSIT_VYBER)) fokusPo.current = { selektor: VRATIT, do: Date.now() + 5000 }
  }
  const vrat = (o: Oznam) => {
    const v = obchod.vykonaj(vratenieVyberu(o.kody, vstup, o.zapnutie))
    setChyba(v.ok ? null : v.chyba)
    setOznam(null)
    // Vrátiť zanikne – focus späť na dlaždicu alebo na „Zrušiť výber“, odkiaľ čin prišiel
    if (v.ok) fokusPo.current = { selektor: o.navrat, do: Date.now() + 5000 }
  }
  const hlasenie: Hlasenie | null =
    chyba !== null
      ? { druh: 'chyba', text: chyba }
      : oznam && upravy && oznamPlati(oznam.kody, vstup, oznam.zapnutie)
        ? { druh: 'ok', text: oznam.text, akcia: { text: 'Vrátiť', onClick: () => vrat(oznam) } }
        : null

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

  const bezVyberu = pohlad.vybranych === 0

  return (
    <>
      <Stranka data-rz="vyber-konfiguratorov" data-rezim={rezim}>
        <HlavickaObrazovky nadpis="Čo sa bude v tejto zákazke robiť?" popis="Vyberte konfigurátory. Ďalšie pridáte kedykoľvek neskôr." />
        {veta &&
          (novsia ? (
            <TichyBlok className="mt-5 flex flex-wrap items-center gap-x-3.5 gap-y-2">
              <p data-rz="iba-na-citanie" className="min-w-0 flex-[1_1_320px] text-sm font-medium text-ink-2">
                {veta}
              </p>
              <TlacidloNovsejVerzie />
            </TichyBlok>
          ) : (
            <TichyBlok as="p" data-rz="iba-na-citanie" className="mt-5 text-sm font-medium text-ink-2">
              {veta}
            </TichyBlok>
          ))}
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
                    nazov={
                      <>
                        {/* číslo konfigurátora 01 – 18 ako bočný panel a Ponuka (kolo k22 C6) – vľavo hore oproti zaškrtnutiu */}
                        <span data-rz="cislo-dlazdice" className="absolute left-3 top-2.5 text-[13px] font-extrabold leading-[22px] text-ink-2 num">
                          {cisloKonfiguratora(d.cislo)}
                        </span>{' '}
                        {d.nazov}
                      </>
                    }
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
      </Stranka>
      <SpodnaLista
        spat={{ href: TRASY.zakazky, text: 'Zákazky', rz: 'spat-kroku' }}
        popisStavu={bezVyberu ? undefined : 'Vybrané:'}
        stav={bezVyberu ? pohlad.stav : <strong>{plural(pohlad.vybranych, 'konfigurátor', 'konfigurátory', 'konfigurátorov')}</strong>}
        // null (nie undefined): rozloženie lišty a živá oblasť stavu ostanú, keď odkaz zmizne
        cinStavu={
          ukazZrusitVyber(pohlad.vybranych, rezim) ? (
            <button type="button" onClick={zrusVyber} data-rz="zrusit-vyber" className={ODKAZ_STAVU}>
              Zrušiť výber
            </button>
          ) : null
        }
        oznam={hlasenie}
        dalej={{ href: TRASY.vymery, text: 'Ďalej: Výmery', disabled: upravy && bezVyberu, rz: 'dalej-kroku' }}
      />
    </>
  )
}
