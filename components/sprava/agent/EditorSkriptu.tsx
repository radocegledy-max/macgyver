'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { BoxCasti, STLPCE_NASTAVENI, TeloBoxu } from '@/components/nastavenia/spolocne'
import { HlavickaSpravy } from '@/components/sprava/HlavickaSpravy'
import { useStavZoServera } from '@/components/sprava/useStavZoServera'
import { Button } from '@/components/ui/Button'
import { Chip } from '@/components/ui/Chip'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { OdkazSpat } from '@/components/ui/OdkazSpat'
import { PataFormulara } from '@/components/ui/PataFormulara'
import { Pole, TextovePole } from '@/components/ui/Pole'
import { Potvrdenie } from '@/components/ui/Potvrdenie'
import { Prepinac } from '@/components/ui/Prepinac'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { Rozbalenie } from '@/components/ui/Rozbalenie'
import { TichyBlok } from '@/components/ui/TichyBlok'
import { duplikujSkript, ulozSkript, upravSkript, zmazSkript, type VstupZmienSkriptu } from '@/lib/agent/akcie'
import { prijmiNavrh } from '@/lib/agent/akcie-zvyklosti'
import { MAX_FRAZA, MAX_NAZOV_SKRIPTU, MAX_POPIS_SKRIPTU, NAJVIAC_FRAZ, NAJVIAC_KROKOV, type KrokSkriptu } from '@/lib/agent/kroky'
import type { Skript } from '@/lib/data/agent/skripty'
import type { PodkladyEditora } from '@/lib/data/agent/zvyklosti'
import { plural } from '@/lib/kalkulacia/format'
import { trasaSkriptu, trasaZalozkyAgenta } from '@/lib/pohlady/sprava'
import { formatujCas } from '@/lib/store/texty'
import { nazovVymery } from '@/lib/zostavy'
import { bezKroku, posunKrok, sKrokom } from './formular'
import { PanelKroku } from './PanelKroku'
import { nadpisPracKroku, polozkyEditora, praceKroku, riadkyTextov, STITOK_POVODU, textPouzitia, veciEditora, vetaKrokuSpravy, vetaPolozky, vetaPoloziekDlazdic } from './texty'

/** Návrh zo zvyklostí na „Upraviť a prijať“ (predvyplnený koncept). */
export type NavrhNaUpravu = { id: string; nazov: string; popis: string; frazy: string[]; kroky: KrokSkriptu[]; veta: string; textDokazu: string }

export type EditorSkriptuProps =
  | { rezim: 'skript'; skript: Skript; podklady: PodkladyEditora; hlaska?: string | null }
  | { rezim: 'novy'; navrh: NavrhNaUpravu | null; podklady: PodkladyEditora; hlaska?: string | null }

type Stav = { nazov: string; popis: string; frazy: string[]; kroky: KrokSkriptu[]; aktivny: boolean }
type Zmena = Partial<Stav>

/**
 * Detail skriptu v Správe → Agent (iba Admin) – vlastná obrazovka ako úprava firmy: „‹ Agent“, nadpis (názov
 * skriptu), vľavo Názov a popis a Kroky (vety s rozbalením položiek a textov; Upraviť, Hore / Dole, Odstrániť,
 * „+ Pridať krok“ v paneli), vpravo Spúšťacie frázy a Stav (aktívny, kópia, zmazanie s jedným potvrdením).
 *
 * Uložený skript: klik platí hneď (krok, fráza, prepínač) a namiesto potvrdenia je „Vrátiť“; názov a popis ukladá
 * tlačidlo formulára. Nový skript a „Upraviť a prijať“ (návrh zo zvyklostí) sú koncept – zmeny sú lokálne a uloží ich
 * hlavné tlačidlo („Založiť skript“ / „Uložiť a prijať“). Skript s neplatnými krokmi ukáže pokojnú vetu na opravu.
 */
export function EditorSkriptu(props: EditorSkriptuProps) {
  const router = useRouter()
  const ulozeny = props.rezim === 'skript'
  const [skript, setSkript] = useStavZoServera(ulozeny ? props.skript : null)
  const navrh = props.rezim === 'novy' ? props.navrh : null
  const [koncept, setKoncept] = useState<Stav>(() =>
    ulozeny
      ? { nazov: props.skript.nazov, popis: props.skript.popis, frazy: props.skript.frazy, kroky: props.skript.kroky ?? [], aktivny: props.skript.aktivny }
      : { nazov: navrh?.nazov ?? '', popis: navrh?.popis ?? '', frazy: navrh?.frazy ?? [], kroky: navrh?.kroky ?? [], aktivny: true },
  )
  // uložený skript = stav zo servera; koncept = lokálny
  const stav: Stav = skript ? { nazov: skript.nazov, popis: skript.popis, frazy: skript.frazy, kroky: skript.kroky ?? [], aktivny: skript.aktivny } : koncept
  const neplatne = skript !== null && skript.kroky === null
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(() => (props.hlaska ? { druh: 'ok', text: props.hlaska } : null))
  const [panel, setPanel] = useState<{ index: number | null } | null>(null)
  const [chybyKonceptu, setChybyKonceptu] = useState<Record<string, string>>({})
  const [pracuje, setPracuje] = useState(false)
  const podklady = props.podklady
  const nazovKonf = (kod: string) => podklady.konfiguratory.find((k) => k.kod === kod)?.nazov ?? kod
  const veci = veciEditora(podklady.konfiguratory)
  const polozky = polozkyEditora(podklady.konfiguratory)
  // „Vrátiť“ beží neskôr – potrebuje aktuálnu verziu riadku, nie tú z času zmeny
  const aktualny = useRef({ skript, pracuje })
  useEffect(() => {
    aktualny.current = { skript, pracuje }
  })

  // hláška z adresy sa ukáže raz – adresa bez `?hlaska=`
  useEffect(() => {
    const u = new URL(window.location.href)
    if (u.searchParams.has('hlaska')) {
      u.searchParams.delete('hlaska')
      window.history.replaceState(null, '', `${u.pathname}${u.search}`)
    }
  }, [])

  /** Zmena skriptu: uložený hneď na server (s „Vrátiť“), koncept lokálne (tiež s „Vrátiť“). */
  const zmen = async (zmena: Zmena, text: string, { vratenie = false }: { vratenie?: boolean } = {}): Promise<boolean> => {
    const predtym = Object.fromEntries(Object.keys(zmena).map((k) => [k, stav[k as keyof Stav]])) as Zmena
    const akcia = vratenie ? undefined : { text: 'Vrátiť', onClick: () => void zmen(predtym, 'Vrátené.', { vratenie: true }) }
    const { skript: teraz, pracuje: zaneprazdneny } = aktualny.current
    if (!teraz) {
      setKoncept((k) => ({ ...k, ...zmena }))
      setChybyKonceptu({})
      setHlasenie({ druh: 'ok', text, akcia })
      return true
    }
    if (zaneprazdneny) return false
    aktualny.current = { skript: teraz, pracuje: true }
    setPracuje(true)
    const v = await upravSkript(teraz.id, zmena as VstupZmienSkriptu, teraz.verziaRiadku)
    setPracuje(false)
    if (!v.ok) {
      setHlasenie({ druh: 'chyba', text: v.sprava, akcia: v.dovod === 'konflikt' ? { text: 'Načítať znova', onClick: () => router.refresh() } : undefined })
      return false
    }
    aktualny.current = { skript: v.skript, pracuje: false }
    setSkript(v.skript)
    setHlasenie({ druh: 'ok', text, akcia })
    return true
  }

  const ulozKrok = async (krok: KrokSkriptu): Promise<boolean> => {
    const index = panel?.index ?? null
    const kroky = neplatne ? [krok] : sKrokom(stav.kroky, krok, index)
    const ok = await zmen({ kroky }, index === null ? `Krok „${vetaKrokuSpravy(krok, nazovKonf, veci, polozky)}“ je pridaný.` : 'Krok je upravený.')
    if (ok) setPanel(null)
    return ok
  }

  const zalozKoncept = async () => {
    if (pracuje) return
    const chyby: Record<string, string> = {}
    if (!koncept.nazov.trim()) chyby.nazov = 'Zadajte názov skriptu.'
    if (koncept.kroky.length === 0) chyby.kroky = 'Pridajte aspoň jeden krok.'
    if (Object.keys(chyby).length > 0) {
      setChybyKonceptu(chyby)
      setHlasenie({ druh: 'chyba', text: Object.values(chyby).join(' ') })
      requestAnimationFrame(() => document.querySelector<HTMLElement>(chyby.nazov ? 'input[data-rz="nazov-skriptu"]' : '[data-rz="pridat-krok"]')?.focus())
      return
    }
    setPracuje(true)
    setHlasenie({ druh: 'pracuje', text: 'Ukladá sa…' })
    const vstup = { nazov: koncept.nazov, popis: koncept.popis, frazy: koncept.frazy, kroky: koncept.kroky }
    if (navrh) {
      const v = await prijmiNavrh(navrh.id, vstup)
      setPracuje(false)
      if (!v.ok) {
        if (v.pole === 'nazov') setChybyKonceptu({ nazov: v.sprava })
        return setHlasenie({ druh: 'chyba', text: v.sprava })
      }
      const nazov = v.vysledok.druh === 'skript' ? v.vysledok.nazov : koncept.nazov
      router.push(`${trasaZalozkyAgenta('zvyklosti')}&hlaska=${encodeURIComponent(`Návrh je prijatý – skript „${nazov}“ je v Skriptoch.`)}`)
      return
    }
    const v = await ulozSkript(vstup, 'rucne')
    setPracuje(false)
    if (!v.ok) {
      if (v.pole === 'nazov') setChybyKonceptu({ nazov: v.sprava })
      return setHlasenie({ druh: 'chyba', text: v.sprava })
    }
    router.push(`${trasaSkriptu(v.skript.id)}?hlaska=${encodeURIComponent(`Skript „${v.skript.nazov}“ je založený. Agent ho ponúkne v paneli.`)}`)
  }

  // skript zo zvyklosti (aj „Upraviť a prijať“) nepridá položky, ktoré dávajú dlaždice – karta kroku to povie (k24 b-A5)
  const zoZvyklosti = skript ? skript.povod === 'zvyklost' : navrh !== null
  const nadpis = skript ? skript.nazov : navrh ? 'Upraviť a prijať návrh' : 'Nový skript'
  const popis = skript
    ? [textPouzitia(skript.pouzity, skript.naposledy), STITOK_POVODU[skript.povod] ? `vznikol ${STITOK_POVODU[skript.povod]}` : null].filter(Boolean).join(' · ')
    : navrh
      ? `${navrh.veta} Dôkaz: ${navrh.textDokazu}.`
      : 'Postup, ktorý agent spraví jedným klikom a bez AI. Pridajte kroky a dajte mu názov.'
  const zmenene = skript ? [formatujCas(skript.zmenene.kedy), skript.zmenene.kto].filter(Boolean).join(' · ') : ''

  return (
    <div data-rz="editor-skriptu">
      <HlavickaSpravy
        nadtitul={<OdkazSpat href={navrh ? trasaZalozkyAgenta('zvyklosti') : trasaZalozkyAgenta('skripty')} text={navrh ? 'Zvyklosti' : 'Agent'} rz="spat-na-agenta" />}
        nazov={<span className="wrap-break-word">{nadpis}</span>}
        popis={popis}
        pod={zmenene ? <p className="mt-1.5 text-[13px] font-medium text-ink-2">Naposledy zmenené {zmenene}</p> : null}
        akcie={
          skript ? undefined : (
            <Button onClick={() => void zalozKoncept()} aria-disabled={pracuje || undefined} data-rz="zalozit-skript">
              {navrh ? 'Uložiť a prijať' : 'Založiť skript'}
            </Button>
          )
        }
      />

      <RiadokStavu hlasenie={hlasenie} className="[&:not(:empty)]:mt-3 [&>p:not(.rounded-xl)]:px-0" />

      <div className={cx('mt-6', STLPCE_NASTAVENI)}>
        <div className="grid min-w-0 gap-8">
          {skript ? (
            <NazovAPopis skript={skript} onUlozene={setSkript} />
          ) : (
            <BoxCasti nadpis="Názov a popis" popis="Názov uvidíte v paneli Agent ako čip skriptu.">
              <TeloBoxu className="grid gap-4">
                <Pole
                  popis="Názov skriptu"
                  value={koncept.nazov}
                  maxLength={MAX_NAZOV_SKRIPTU}
                  onChange={(e) => {
                    const nazov = e.currentTarget.value
                    setKoncept((k) => ({ ...k, nazov }))
                    setChybyKonceptu((c) => ({ ...c, nazov: '' }))
                  }}
                  chyba={chybyKonceptu.nazov || null}
                  placeholder="napr. Kúpeľňa štandard"
                  data-rz="nazov-skriptu"
                  {...(navrh ? {} : { 'data-autofocus': '', autoFocus: true })}
                />
                <TextovePole
                  popis="Krátky popis (nepovinný)"
                  rows={2}
                  value={koncept.popis}
                  maxLength={MAX_POPIS_SKRIPTU}
                  onChange={(e) => {
                    const popis = e.currentTarget.value
                    setKoncept((k) => ({ ...k, popis }))
                  }}
                />
              </TeloBoxu>
            </BoxCasti>
          )}

          <BoxCasti nadpis="Kroky" popis="Agent ich spraví po poradí jedným klikom, bez AI. Nič v zákazke nezmaže ani neprepíše – položku, ktorá v zákazke už je, preskočí." data-rz="kroky-skriptu">
            <TeloBoxu hore={neplatne || stav.kroky.length === 0 ? 5 : 2}>
              {neplatne ? (
                <TichyBlok role="status" className="bg-warn-soft! text-warn-ink">
                  <p className="font-extrabold">Kroky tohto skriptu sa nedajú prečítať</p>
                  <p className="mt-0.5 text-sm font-medium">Skript sa preto nespustí. Pridajte kroky znova – pôvodné sa nahradia – alebo skript zmažte.</p>
                </TichyBlok>
              ) : stav.kroky.length === 0 ? (
                <p role="status" className={cx('text-sm font-medium', chybyKonceptu.kroky ? 'text-error' : 'text-ink-2')}>
                  {chybyKonceptu.kroky ?? 'Skript zatiaľ nemá kroky – pridajte prvý, napríklad „Zapnúť konfigurátory“ alebo „Pridať položky z cenníka“.'}
                </p>
              ) : (
                <ol className="flex flex-col" aria-label="Kroky skriptu">
                  {stav.kroky.map((k, i) => (
                    <RiadokKroku
                      key={`${i}-${k.druh}`}
                      krok={k}
                      index={i}
                      pocet={stav.kroky.length}
                      podklady={podklady}
                      nazovKonf={nazovKonf}
                      zoZvyklosti={zoZvyklosti}
                      pracuje={pracuje}
                      onUprav={() => setPanel({ index: i })}
                      onPosun={(smer) => void zmen({ kroky: posunKrok(stav.kroky, i, smer) }, `Krok ${i + 1} je teraz ${i + smer + 1}. v poradí.`)}
                      onOdstran={() => void zmen({ kroky: bezKroku(stav.kroky, i) }, `Krok „${vetaKrokuSpravy(k, nazovKonf, veci, polozky)}“ je odstránený.`)}
                      posledny={stav.kroky.length === 1 && skript !== null}
                    />
                  ))}
                </ol>
              )}
              <Button
                variant="pridat"
                size="md"
                className="mt-4"
                onClick={() => setPanel({ index: null })}
                aria-haspopup="dialog"
                aria-disabled={stav.kroky.length >= NAJVIAC_KROKOV || undefined}
                data-rz="pridat-krok"
              >
                <Icon name="plus" size={16} strokeWidth={2.6} />
                Pridať krok
              </Button>
            </TeloBoxu>
          </BoxCasti>
        </div>

        <div className="grid min-w-0 gap-8">
          <SpustacieFrazy frazy={stav.frazy} onZmen={(frazy, text) => zmen({ frazy }, text)} pracuje={pracuje} />
          {skript && <StavSkriptu skript={skript} pracuje={pracuje} onAktivny={(aktivny) => void zmen({ aktivny }, aktivny ? 'Skript je zapnutý – agent ho ponúka.' : 'Skript je vypnutý – agent ho neponúkne, kým ho nezapnete.')} />}
        </div>
      </div>

      {panel && <PanelKroku krok={panel.index === null ? null : (stav.kroky[panel.index] ?? null)} podklady={podklady} onUloz={ulozKrok} onZavri={() => setPanel(null)} />}
    </div>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Krok
// ---------------------------------------------------------------------------------------------------------------

function RiadokKroku({
  krok: k,
  index,
  pocet,
  podklady,
  nazovKonf,
  zoZvyklosti,
  pracuje,
  posledny,
  onUprav,
  onPosun,
  onOdstran,
}: {
  krok: KrokSkriptu
  index: number
  pocet: number
  podklady: PodkladyEditora
  nazovKonf: (kod: string) => string
  /** skript zo zvyklosti – položky dlaždíc v novej zákazke nepridá (kolo k24 b-A5) */
  zoZvyklosti: boolean
  pracuje: boolean
  /** jediný krok uloženého skriptu – odstrániť nejde (skript musí mať aspoň jeden krok) */
  posledny: boolean
  onUprav: () => void
  onPosun: (smer: -1 | 1) => void
  onOdstran: () => void
}) {
  const veta = vetaKrokuSpravy(k, nazovKonf, veciEditora(podklady.konfiguratory), polozkyEditora(podklady.konfiguratory))
  const nazovKodu = (kod: string) => nazovVymery(kod, [], podklady.bezneVymery)
  const preskocene = k.druh === 'polozky' ? k.polozky.filter((p) => { const x = podklady.polozky[p.katalogPolozkaId]; return x !== undefined && (!x.aktivna || x.modulKod !== k.modul) }).length : 0
  // práce vložených výskytov (aj z detailov kroku, viac výskytov odlíšených – kolo k20 C3); neznámu štart preskočí
  const { prace, preskocene: preskocenePrace } =
    k.druh === 'rychlyStart' && k.start.druh === 'vyskyty' ? praceKroku(k.start.vyskyty, podklady.konfiguratory.find((x) => x.kod === k.modul), podklady.miestnosti) : { prace: [], preskocene: 0 }
  const texty = k.druh === 'texty' ? riadkyTextov(k) : []
  const zDlazdic = zoZvyklosti && k.druh === 'polozky' ? vetaPoloziekDlazdic(k.polozky, podklady.konfiguratory.find((x) => x.kod === k.modul)?.katalogyDlazdic) : null
  return (
    <li className="border-t border-line-2 py-3 first:border-t-0" data-krok={k.druh}>
      <div className="flex flex-wrap items-start gap-x-2 gap-y-1">
        <span aria-hidden="true" className="mt-2.5 w-6 shrink-0 text-sm font-extrabold text-ink-2 num">
          {index + 1}.
        </span>
        <p className="min-w-0 flex-[1_1_220px] pt-2 text-[15px] font-bold text-ink wrap-break-word">
          <span className="sr-only">Krok {index + 1}: </span>
          {veta}
        </p>
        <span className="ml-auto flex shrink-0 items-center">
          <Button variant="quiet" size="tight" onClick={onUprav} aria-haspopup="dialog" aria-label={`Upraviť krok ${index + 1}: ${veta}`} data-rz="upravit-krok">
            <Icon name="ceruzka" size={16} />
            <span className="max-sm:sr-only">Upraviť</span>
          </Button>
          <button
            type="button"
            data-smer="hore"
            aria-label={`Posunúť krok ${index + 1} vyššie`}
            aria-disabled={index === 0 || pracuje || undefined}
            onClick={() => index > 0 && !pracuje && onPosun(-1)}
            className="grid size-11 place-items-center rounded-xl text-ink-2 hover:bg-card-2 aria-disabled:opacity-40"
          >
            <Icon name="chevron" size={18} className="-rotate-90" />
          </button>
          <button
            type="button"
            data-smer="dole"
            aria-label={`Posunúť krok ${index + 1} nižšie`}
            aria-disabled={index === pocet - 1 || pracuje || undefined}
            onClick={() => index < pocet - 1 && !pracuje && onPosun(1)}
            className="grid size-11 place-items-center rounded-xl text-ink-2 hover:bg-card-2 aria-disabled:opacity-40"
          >
            <Icon name="chevron" size={18} className="rotate-90" />
          </button>
          <button
            type="button"
            data-rz="odstranit-krok"
            aria-label={`Odstrániť krok ${index + 1}: ${veta}`}
            aria-disabled={posledny || pracuje || undefined}
            aria-describedby={posledny ? `posledny-krok-${index}` : undefined}
            onClick={() => !posledny && !pracuje && onOdstran()}
            className="grid size-11 place-items-center rounded-xl text-ink-2 hover:bg-card-2 aria-disabled:opacity-40"
          >
            <Icon name="zavriet" size={16} />
          </button>
        </span>
      </div>
      <div className="pl-8">
        {posledny && (
          <p id={`posledny-krok-${index}`} className="sr-only">
            Skript musí mať aspoň jeden krok.
          </p>
        )}
        {preskocene > 0 && (
          <p className="mt-1">
            <Chip tone="upozornenie">{plural(preskocene, 'položka sa preskočí', 'položky sa preskočia', 'položiek sa preskočí')} – nie sú v cenníku konfigurátora</Chip>
          </p>
        )}
        {preskocenePrace > 0 && (
          <p className="mt-1">
            <Chip tone="upozornenie">{plural(preskocenePrace, 'práca sa preskočí', 'práce sa preskočia', 'prác sa preskočí')} – konfigurátor {preskocenePrace === 1 ? 'ju' : 'ich'} už neponúka</Chip>
          </p>
        )}
        {zDlazdic && (
          <p className="mt-1 text-[13px] font-medium text-warn-ink" data-rz="polozky-dlazdic">
            {zDlazdic}
          </p>
        )}
        {k.druh === 'polozky' && (
          <Rozbalenie nazov={`Položky (${k.polozky.length})`} className="-ml-2 mt-0.5" rz="polozky-kroku-zoznam">
            <ul className="mb-1 ml-2 mt-1 flex flex-col gap-1 border-l-2 border-line pl-3">
              {k.polozky.map((p) => (
                <li key={p.katalogPolozkaId} className="text-sm font-medium text-ink-2 [overflow-wrap:anywhere]">
                  {vetaPolozky(p, podklady.polozky[p.katalogPolozkaId]?.mj ?? '', nazovKodu)}
                </li>
              ))}
            </ul>
          </Rozbalenie>
        )}
        {prace.length > 0 && (
          <Rozbalenie nazov={k.druh === 'rychlyStart' && k.start.druh === 'vyskyty' ? nadpisPracKroku(k.start.vyskyty, podklady.konfiguratory.find((x) => x.kod === k.modul)) : `Práce (${prace.length})`} className="-ml-2 mt-0.5">
            <ul className="mb-1 ml-2 mt-1 flex flex-col gap-1 border-l-2 border-line pl-3">
              {prace.map((p, i) => (
                <li key={i} className="text-sm font-medium text-ink-2 [overflow-wrap:anywhere]">
                  {p}
                </li>
              ))}
            </ul>
          </Rozbalenie>
        )}
        {texty.length > 0 && (
          <ul className="mt-1 flex flex-col gap-0.5">
            {texty.map((t) => (
              <li key={t} className="text-sm font-medium text-ink-2 [overflow-wrap:anywhere]">
                {t}
              </li>
            ))}
          </ul>
        )}
      </div>
    </li>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Názov a popis (uložený skript)
// ---------------------------------------------------------------------------------------------------------------

function NazovAPopis({ skript, onUlozene }: { skript: Skript; onUlozene: (s: Skript) => void }) {
  const router = useRouter()
  const [nazov, setNazov] = useState(skript.nazov)
  const [popis, setPopis] = useState(skript.popis)
  const [chyby, setChyby] = useState<{ nazov?: string; popis?: string }>({})
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const zmenene = nazov.trim() !== skript.nazov || popis.trim() !== skript.popis

  const odosli = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (hlasenie?.druh === 'pracuje') return
    if (!zmenene) return setHlasenie({ druh: 'ok', text: 'Nič sa nezmenilo.' })
    if (!nazov.trim()) return setChyby({ nazov: 'Zadajte názov skriptu.' })
    setHlasenie({ druh: 'pracuje', text: 'Ukladá sa…' })
    const v = await upravSkript(skript.id, { nazov, popis }, skript.verziaRiadku)
    if (!v.ok) {
      if (v.pole === 'nazov' || v.pole === 'popis') setChyby({ [v.pole]: v.sprava })
      return setHlasenie({ druh: 'chyba', text: v.sprava, akcia: v.dovod === 'konflikt' ? { text: 'Načítať znova', onClick: () => router.refresh() } : undefined })
    }
    onUlozene(v.skript)
    setNazov(v.skript.nazov)
    setPopis(v.skript.popis)
    setHlasenie({ druh: 'ok', text: 'Názov a popis sú uložené.' })
  }

  return (
    <BoxCasti nadpis="Názov a popis" popis="Názov uvidíte v paneli Agent ako čip skriptu.">
      <form noValidate onSubmit={odosli} aria-label="Názov a popis skriptu">
        <TeloBoxu className="grid gap-4">
          <Pole
            popis="Názov skriptu"
            value={nazov}
            maxLength={MAX_NAZOV_SKRIPTU}
            onChange={(e) => {
              setNazov(e.currentTarget.value)
              setChyby({})
            }}
            chyba={chyby.nazov ?? null}
            data-rz="nazov-skriptu"
          />
          <TextovePole
            popis="Krátky popis (nepovinný)"
            rows={2}
            value={popis}
            maxLength={MAX_POPIS_SKRIPTU}
            onChange={(e) => {
              setPopis(e.currentTarget.value)
              setChyby({})
            }}
            chyba={chyby.popis ?? null}
          />
        </TeloBoxu>
        <PataFormulara tlacidlo="Uložiť" hlasenie={hlasenie} zmenene={zmenene} />
      </form>
    </BoxCasti>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Spúšťacie frázy
// ---------------------------------------------------------------------------------------------------------------

function SpustacieFrazy({ frazy, onZmen, pracuje }: { frazy: readonly string[]; onZmen: (frazy: string[], text: string) => Promise<boolean>; pracuje: boolean }) {
  const id = useId()
  const [nova, setNova] = useState('')
  const [chyba, setChyba] = useState<string | null>(null)
  const pole = useRef<HTMLInputElement>(null)
  const pridaj = async () => {
    const t = nova.replace(/\s+/g, ' ').trim()
    if (!t) return setChyba('Napíšte frázu, napríklad „kúpeľňa štandard“.')
    if (frazy.some((f) => f.toLocaleLowerCase('sk') === t.toLocaleLowerCase('sk'))) return setChyba('Táto fráza už pri skripte je.')
    if (frazy.length >= NAJVIAC_FRAZ) return setChyba(`Skript smie mať najviac ${NAJVIAC_FRAZ} fráz.`)
    setChyba(null)
    if (await onZmen([...frazy, t.slice(0, MAX_FRAZA)], `Fráza „${t}“ je pridaná.`)) {
      setNova('')
      pole.current?.focus()
    }
  }
  return (
    <BoxCasti nadpis="Spúšťacie frázy" popis="Keď do poľa Agenta napíšete takúto vetu, skript sa spustí – aj bez presného názvu." data-rz="frazy-skriptu">
      <TeloBoxu>
        {frazy.length === 0 ? (
          <p className="text-sm font-medium text-ink-2">Zatiaľ bez fráz – skript spustí aj jeho názov.</p>
        ) : (
          <ul className="flex flex-wrap gap-2" aria-label="Frázy">
            {frazy.map((f) => (
              <li key={f} className="inline-flex min-h-10 items-center gap-1 rounded-full border border-ramik bg-card pl-[13px] text-[13px] font-bold text-ink">
                <span className="[overflow-wrap:anywhere]">{f}</span>
                <button
                  type="button"
                  aria-label={`Odobrať frázu ${f}`}
                  onClick={() => !pracuje && void onZmen(frazy.filter((x) => x !== f), `Fráza „${f}“ je odobratá.`)}
                  className="grid size-10 place-items-center rounded-full text-ink-2 hover:bg-card-2 hover:text-ink"
                >
                  <Icon name="zavriet" size={14} />
                </button>
              </li>
            ))}
          </ul>
        )}
        <form
          noValidate
          className="mt-4 flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            void pridaj()
          }}
          aria-label="Pridať frázu"
        >
          <Pole
            ref={pole}
            id={`${id}-fraza`}
            popis="Nová fráza"
            value={nova}
            maxLength={MAX_FRAZA}
            onChange={(e) => {
              setNova(e.currentTarget.value)
              setChyba(null)
            }}
            chyba={chyba}
            placeholder="napr. kúpeľňa štandard"
            className="min-w-0 flex-1"
          />
          <Button type="submit" variant="secondary" size="md" className={cx(chyba && 'mb-7')} aria-disabled={pracuje || undefined}>
            Pridať
          </Button>
        </form>
      </TeloBoxu>
    </BoxCasti>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Stav (aktívny, kópia, zmazanie)
// ---------------------------------------------------------------------------------------------------------------

function StavSkriptu({ skript, pracuje, onAktivny }: { skript: Skript; pracuje: boolean; onAktivny: (aktivny: boolean) => void }) {
  const id = useId()
  const router = useRouter()
  const [zmazat, setZmazat] = useState(false)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const zmazatRef = useRef<HTMLButtonElement>(null)

  const kopia = async () => {
    setHlasenie({ druh: 'pracuje', text: 'Kopíruje sa…' })
    const v = await duplikujSkript(skript.id)
    if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.sprava })
    router.push(`${trasaSkriptu(v.skript.id)}?hlaska=${encodeURIComponent(`Kópia „${v.skript.nazov}“ je založená – bez spúšťacích fráz (tie ostali pôvodnému skriptu). Upravte ju podľa potreby.`)}`)
  }
  const zmaz = async () => {
    setHlasenie({ druh: 'pracuje', text: 'Maže sa…' })
    const v = await zmazSkript(skript.id, skript.verziaRiadku)
    if (!v.ok) {
      setZmazat(false)
      return setHlasenie({ druh: 'chyba', text: v.sprava, akcia: v.dovod === 'konflikt' ? { text: 'Načítať znova', onClick: () => router.refresh() } : undefined })
    }
    router.push(`${trasaZalozkyAgenta('skripty')}?hlaska=${encodeURIComponent(`Skript „${skript.nazov}“ je zmazaný. Zákazky, v ktorých sa použil, sa nezmenili.`)}`)
  }

  return (
    <BoxCasti nadpis="Stav" data-rz="stav-skriptu">
      <TeloBoxu>
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1 py-1">
            <p id={`${id}-a`} className="text-base font-bold text-ink">
              Aktívny
            </p>
            <p className="mt-0.5 text-[13px] font-medium text-ink-2">Vypnutý skript agent neponúka a príkazom sa nespustí.</p>
          </div>
          <Prepinac zapnuty={skript.aktivny} onPrepni={onAktivny} oznacenie={`${id}-a`} disabled={pracuje} rz="aktivny-skript" className="-mr-1.5" />
        </div>
        <div className="mt-4 flex flex-wrap gap-2 border-t border-line-2 pt-4">
          <Button variant="secondary" size="md" onClick={() => void kopia()} data-rz="kopia-skriptu">
            Vytvoriť kópiu
          </Button>
          {!zmazat && (
            <Button ref={zmazatRef} variant="quiet" size="md" onClick={() => setZmazat(true)} data-rz="zmazat-skript">
              Zmazať skript
            </Button>
          )}
        </div>
        {zmazat && (
          <Potvrdenie
            otazka={`Zmazať skript „${skript.nazov}“ natrvalo?`}
            popis="Zákazky, v ktorých sa použil, sa nezmenia. Ak ho chcete iba skryť, vypnite ho."
            onZrus={() => setZmazat(false)}
            navrat={() => zmazatRef.current}
            triedaOtazky="wrap-break-word"
            className="mt-3"
          >
            <Button size="sm" autoFocus onClick={() => void zmaz()}>
              Zmazať natrvalo
            </Button>
            <Button variant="quiet" size="sm" onClick={() => setZmazat(false)}>
              Nechať
            </Button>
          </Potvrdenie>
        )}
        <RiadokStavu hlasenie={hlasenie} />
      </TeloBoxu>
    </BoxCasti>
  )
}
