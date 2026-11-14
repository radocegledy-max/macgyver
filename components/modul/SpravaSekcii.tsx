'use client'

import { useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { usePolozkyPalety } from '@/components/shell/PaletaProvider'
import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { Potvrdenie } from '@/components/ui/Potvrdenie'
import { cx } from '@/components/ui/cx'
import { otazkaOdstranenia, oznamSekcie, posunVPonuke, sekciaPoOdstraneni } from '@/lib/konfigurator/sekcie'
import { NAJDLHSI_NAZOV_SEKCIE, NAZOV_NOVEJ_SEKCIE, odstranSekciu, polozkySekcie, premenujSekciu, pridajSekciu, sekciaModulu } from '@/lib/operacie'
import type { PolozkaPalety } from '@/lib/paleta'
import { useObchod, useRozpocet } from '@/lib/store/react'
import { useKonfigurator, type HodnotaKonfiguratora } from './KonfiguratorKontext'
import { oznamCitacke } from './oznamenie'

/**
 * Ručná správa sekcií v Tabuľke (ANALYZA R57; v skladaní sú tie isté operácie v ponuke ⋯ v riadku záložiek sekcií – `PonukaSkladania`):
 * - „Pridať sekciu“ pod sekciami a v prázdnom module – riadok ako „Pridať položku“ (R23, R48);
 * - v tele otvorenej sekcie vedľa „Pridať položku“ tlačidlo ⋯ (ghost + ikona ako detail riadku a karta výmery, R45)
 *   s ponukou „Premenovať sekciu“ / „Odstrániť sekciu“ (panel ako úprava výmery, ovládanie ako menu WAI-ARIA: šípky,
 *   Home / End, Esc vráti focus na ⋯);
 * - pole „Názov sekcie“ (štýl polí detailu riadku): Enter / blur uloží, Esc zahodí, prázdny názov ukáže hlášku;
 * - odstránenie neprázdnej sekcie potvrdí modálne potvrdenie (`Potvrdenie` – pasca focusu, Esc ako Zrušiť) a vykoná sa
 *   jednou dávkou.
 * Každá zmena je operácia (`lib/operacie/sekcie.ts`), každá akcia jedno Späť; oznámenia pre čítačky idú do toho istého
 * skrytého riadku ako odstránenie a presun položky (`oznamCitacke`) – aj tá istá akcia dvakrát za sebou sa oznámi znova.
 */

export type UpravaSekcie =
  | { sekciaId: string; druh: 'ponuka'; fokus: 'prva' | 'posledna' }
  /** `nova` = sekcia práve pridaná – po uložení / zrušení ide focus na „Pridať položku“ */
  | { sekciaId: string; druh: 'nazov'; nova: boolean }
  | { sekciaId: string; druh: 'potvrdenie' }

export type SpravaSekcii = {
  /** otvorená ponuka, pole názvu alebo potvrdenie (najviac jedno v module) */
  uprava: UpravaSekcie | null
  pridaj: () => void
  /** otvorí / zavrie ponuku ⋯; `fokus` = ktorá voľba dostane focus (↑ na tlačidle = posledná) */
  prepniPonuku: (sekciaId: string, fokus?: 'prva' | 'posledna') => void
  /** zavrie ponuku, pole aj potvrdenie a vráti focus na ⋯ (pri novej sekcii na „Pridať položku“) */
  zavri: (sekciaId: string) => void
  /** zavrie bez presunu focusu (focus odišiel inam) */
  zavriTicho: (sekciaId: string) => void
  premenovat: (sekciaId: string) => void
  /** uloží názov; vráti hlášku chyby (pole ostane otvorené) alebo null */
  ulozNazov: (sekciaId: string, text: string, zBlur: boolean) => string | null
  odstranit: (sekciaId: string) => void
  potvrdOdstranenie: (sekciaId: string) => void
}

const SEL = {
  sekcia: (id: string) => `[data-sec="${CSS.escape(id)}"]`,
  hlavicka: (id: string) => `[data-sec="${CSS.escape(id)}"] > h3 > button`,
  akcie: (id: string) => `[data-sec="${CSS.escape(id)}"] [data-rz="akcie-sekcie"]`,
  pridatPolozku: (id: string) => `[data-sec="${CSS.escape(id)}"] [data-rz="pridat-polozku"]`,
  pridatSekciu: '[data-rz="pridat-sekciu"]',
}

/** Stav a akcie správy sekcií otvoreného modulu (volá ho `Konfigurator`; zaregistruje aj akciu palety „Pridať sekciu“). */
export function useSpravaSekcii(): SpravaSekcii {
  const obchod = useObchod()
  const k = useKonfigurator()
  const { kod, katalog, upravy, korenRef } = k
  const sekcie = useRozpocet((s) => s.rozpocet.moduly.find((m) => m.kod === kod)?.sekcie)
  const [uprava, setUprava] = useState<UpravaSekcie | null>(null)
  const oznam = (text: string) => oznamCitacke(korenRef.current, text)

  // akcie volajú aj paleta a obsluhy udalostí – vždy s posledným stavom konfigurátora
  const posledne = useRef<{ k: HodnotaKonfiguratora; uprava: UpravaSekcie | null }>({ k, uprava })
  useLayoutEffect(() => {
    posledne.current = { k, uprava }
  })

  const fokusuj = (selektor: string) => korenRef.current?.querySelector<HTMLElement>(selektor)?.focus()

  const pridaj = () => {
    const id = globalThis.crypto.randomUUID()
    if (!obchod.vykonaj(pridajSekciu(kod, id)).ok) return
    const { otvorene, prepniSekciu } = posledne.current.k
    flushSync(() => {
      if (!otvorene.has(id)) prepniSekciu(id)
      setUprava({ sekciaId: id, druh: 'nazov', nova: true })
    })
    oznam(oznamSekcie({ druh: 'pridana', nazov: NAZOV_NOVEJ_SEKCIE }))
    // pole názvu si focus a výber textu vezme samo pri pripojení
  }
  const pridajRef = useRef(pridaj)
  useLayoutEffect(() => {
    pridajRef.current = pridaj
  })

  const zavri = (sekciaId: string) => {
    const u = posledne.current.uprava
    flushSync(() => setUprava(null))
    fokusuj(u?.druh === 'nazov' && u.nova ? SEL.pridatPolozku(sekciaId) : SEL.akcie(sekciaId))
  }

  const vykonajOdstranenie = (sekciaId: string) => {
    const r = obchod.stav().rozpocet
    const s = sekciaModulu(r, kod, sekciaId)
    if (!s) return
    const polozky = polozkySekcie(r, kod, sekciaId)
    const poradie = (obchod.stav().vysledok.moduly[kod]?.sekcie ?? []).map((x) => x.sekciaId)
    const dalsia = sekciaPoOdstraneni(poradie, sekciaId)
    if (!obchod.vykonaj(odstranSekciu(r, kod, sekciaId)).ok) return
    const { detail, prepniDetail } = posledne.current.k
    flushSync(() => {
      setUprava(null)
      // otvorený detail odstránenej položky sa zavrie (inak by Esc najprv „zatváral“ neexistujúci detail)
      if (detail !== null && polozky.some((p) => p.id === detail)) prepniDetail(detail)
    })
    oznam(oznamSekcie({ druh: 'odstranena', nazov: s.nazov, pocet: polozky.length }))
    fokusuj(dalsia ? SEL.hlavicka(dalsia) : SEL.pridatSekciu)
  }

  const akciePalety = useMemo<PolozkaPalety[]>(
    () =>
      upravy
        ? [
            {
              id: 'akcia-pridat-sekciu',
              tag: '+',
              nazov: 'Pridať sekciu',
              druh: `Akcia · ${katalog.nazov}`,
              skupina: katalog.skupina,
              odZnakov: 1,
              ciel: { akcia: () => pridajRef.current() },
            },
          ]
        : [],
    [upravy, katalog],
  )
  usePolozkyPalety(akciePalety)

  // úprava sekcie, ktorá medzičasom zmizla (Späť pridania), sa neukazuje
  const aktivna = uprava && sekcie?.some((s) => s.id === uprava.sekciaId) ? uprava : null

  return {
    uprava: aktivna,
    pridaj,
    prepniPonuku: (sekciaId, fokus = 'prva') => {
      const u = posledne.current.uprava
      if (u?.druh === 'ponuka' && u.sekciaId === sekciaId) return zavri(sekciaId)
      flushSync(() => setUprava({ sekciaId, druh: 'ponuka', fokus }))
    },
    zavri,
    zavriTicho: (sekciaId) => {
      if (posledne.current.uprava?.sekciaId === sekciaId) setUprava(null)
    },
    premenovat: (sekciaId) => flushSync(() => setUprava({ sekciaId, druh: 'nazov', nova: false })),
    ulozNazov: (sekciaId, text, zBlur) => {
      const v = premenujSekciu(obchod.stav().rozpocet, kod, sekciaId, text)
      if (!v.ok) return v.chyba
      if (v.operacie.length > 0) {
        const x = obchod.vykonaj(v.operacie)
        if (!x.ok) return x.chyba
        oznam(oznamSekcie({ druh: 'premenovana', nazov: sekciaModulu(obchod.stav().rozpocet, kod, sekciaId)?.nazov ?? text }))
      }
      if (zBlur) setUprava(null)
      else zavri(sekciaId)
      return null
    },
    odstranit: (sekciaId) => {
      if (polozkySekcie(obchod.stav().rozpocet, kod, sekciaId).length === 0) return vykonajOdstranenie(sekciaId)
      flushSync(() => setUprava({ sekciaId, druh: 'potvrdenie' }))
    },
    potvrdOdstranenie: vykonajOdstranenie,
  }
}

/** Riadok „Pridať sekciu“ v Tabuľke – tiché tlačidlo ako „Pridať položku“ (R23, R48). */
export function PridatSekciu({ sprava, className }: { sprava: SpravaSekcii; className?: string }) {
  return (
    <button
      type="button"
      data-rz="pridat-sekciu"
      onClick={sprava.pridaj}
      className={cx(
        'flex h-11 w-full items-center gap-2 rounded-xl border border-dashed border-ramik-2 px-4 text-[13px] font-extrabold text-accent-ink transition-colors duration-150 hover:border-accent hover:bg-accent-soft',
        className,
      )}
    >
      <Icon name="plus" size={14} />
      Pridať sekciu
    </button>
  )
}

/** Prázdny modul (žiadna sekcia): tichá veta ako prázdne Výmery / Zákazky a „Pridať sekciu“ (pri úpravách). */
export function ModulBezSekcii({ sprava, upravy }: { sprava: SpravaSekcii; upravy: boolean }) {
  return (
    <div data-rz="bez-sekcii" className="mt-6 rounded-card border border-line bg-card px-[18px] py-4">
      <p role="status" className="text-ink-2">
        {upravy ? 'Modul zatiaľ nemá žiadne sekcie. Pridajte sekciu a v nej položky.' : 'Modul zatiaľ nemá žiadne sekcie.'}
      </p>
      {upravy && <PridatSekciu sprava={sprava} className="mt-3" />}
    </div>
  )
}

export type OvladanieSekcieProps = {
  sekciaId: string
  /** názov sekcie (hodnota poľa) */
  nazov: string
  /** prístupný názov sekcie (pri rovnakých názvoch s poradovým číslom) */
  nazovRegionu: string
  pocetPoloziek: number
  sprava: SpravaSekcii
  /** bez ⋯ (Premenovať, Odstrániť) – sekcia s generovanými riadkami dynamického konfigurátora */
  bezAkcii?: boolean
  /** tlačidlo „Pridať položku“ (riadok sa zúži o ⋯) */
  children: ReactNode
}

/**
 * Riadok „Pridať položku“ s tlačidlom ⋯ vpravo (v stĺpci ⋯ riadkov) a pod ním ponuka, pole názvu alebo potvrdenie
 * odstránenia sekcie.
 */
export function OvladanieSekcie({ sekciaId, nazov, nazovRegionu, pocetPoloziek, sprava, bezAkcii = false, children }: OvladanieSekcieProps) {
  const id = useId()
  const obal = useRef<HTMLDivElement>(null)
  const u = sprava.uprava?.sekciaId === sekciaId ? sprava.uprava : null

  if (bezAkcii) return <div className="flex items-center gap-2 border-t border-line-2 px-2 py-1 @tab:px-3">{children}</div>

  return (
    <div
      ref={obal}
      onBlur={(e) => {
        // ponuka sa zavrie, keď focus odíde mimo ⋯ a ponuky (Tab ďalej); pole a potvrdenie sa zatvárajú samy
        if (u?.druh === 'ponuka' && e.relatedTarget instanceof Node && !obal.current?.contains(e.relatedTarget)) sprava.zavriTicho(sekciaId)
      }}
    >
      <div className="flex items-center gap-2 border-t border-line-2 px-2 py-1 @tab:px-3">
        {children}
        <button
          type="button"
          data-rz="akcie-sekcie"
          aria-haspopup="menu"
          aria-expanded={u?.druh === 'ponuka'}
          aria-controls={u?.druh === 'ponuka' ? `${id}-ponuka` : undefined}
          aria-label={`Ďalšie akcie – ${nazovRegionu}`}
          onClick={() => sprava.prepniPonuku(sekciaId)}
          onKeyDown={(e) => {
            if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
            e.preventDefault()
            if (u?.druh !== 'ponuka') sprava.prepniPonuku(sekciaId, e.key === 'ArrowUp' ? 'posledna' : 'prva')
          }}
          className="grid size-11 shrink-0 place-items-center rounded-xl text-ink-2 transition-colors duration-150 hover:bg-card-2 hover:text-ink"
        >
          <Icon name="viac" />
        </button>
      </div>
      {u?.druh === 'ponuka' && (
        <PonukaSekcie
          id={`${id}-ponuka`}
          nazovRegionu={nazovRegionu}
          fokus={u.fokus}
          onPremenovat={() => sprava.premenovat(sekciaId)}
          onOdstranit={() => sprava.odstranit(sekciaId)}
          onZavri={() => sprava.zavri(sekciaId)}
        />
      )}
      {u?.druh === 'nazov' && <PoleNazvuSekcie sekciaId={sekciaId} nazov={nazov} sprava={sprava} />}
      {u?.druh === 'potvrdenie' && (
        // Zrušiť aj Esc vrátia focus na ⋯ (`zavri`), odstránenie na ďalšiu sekciu (`potvrdOdstranenie`)
        <Potvrdenie
          otazka={otazkaOdstranenia(nazov, pocetPoloziek)}
          popis="Vrátiť zmenu (Ctrl Z) vráti sekciu aj položky na pôvodné miesto."
          onZrus={() => sprava.zavri(sekciaId)}
          className="mx-3 mb-3"
          triedaOtazky="wrap-break-word"
        >
          <Button size="md" autoFocus onClick={() => sprava.potvrdOdstranenie(sekciaId)}>
            Odstrániť sekciu
          </Button>
          <Button variant="secondary" size="md" onClick={() => sprava.zavri(sekciaId)}>
            Zrušiť
          </Button>
        </Potvrdenie>
      )}
    </div>
  )
}

/** Ponuka ⋯ sekcie: panel ako úprava výmery (`bg-card-2`, tlačidlá „plain“), ovládanie ako menu WAI-ARIA. */
function PonukaSekcie({
  id,
  nazovRegionu,
  fokus,
  onPremenovat,
  onOdstranit,
  onZavri,
}: {
  id: string
  nazovRegionu: string
  fokus: 'prva' | 'posledna'
  onPremenovat: () => void
  onOdstranit: () => void
  onZavri: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const volby = () => [...(ref.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])]

  // pri otvorení dostane focus prvá (↑ na ⋯: posledná) voľba
  useLayoutEffect(() => {
    const v = [...(ref.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])]
    v[fokus === 'posledna' ? v.length - 1 : 0]?.focus()
    // iba pri pripojení
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const naKlaves = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      onZavri()
      return
    }
    const v = volby()
    const i = posunVPonuke(e.key, v.indexOf(document.activeElement as HTMLElement), v.length)
    if (i === null) return
    e.preventDefault()
    v[i]?.focus()
  }

  return (
    <div
      ref={ref}
      id={id}
      role="menu"
      aria-label={`Ďalšie akcie – ${nazovRegionu}`}
      onKeyDown={naKlaves}
      className="mb-3 ml-auto mr-3 flex w-fit max-w-[calc(100%-1.5rem)] flex-wrap justify-end gap-2 rounded-xl bg-card p-2 tien"
    >
      <Button role="menuitem" tabIndex={-1} variant="secondary" size="sm" onClick={onPremenovat}>
        Premenovať sekciu
      </Button>
      <Button role="menuitem" tabIndex={-1} variant="secondary" size="sm" onClick={onOdstranit}>
        <Icon name="zavriet" size={14} />
        Odstrániť sekciu
      </Button>
    </div>
  )
}

/**
 * Pole „Názov sekcie“ (štýl polí detailu riadku – ItemDetail): pri otvorení focus a vybraný text; Enter alebo blur
 * uloží, Esc zahodí. Prázdny názov sa neuloží – hláška pri poli (`aria-invalid`, ako polia formulára výmery).
 */
function PoleNazvuSekcie({ sekciaId, nazov, sprava }: { sekciaId: string; nazov: string; sprava: SpravaSekcii }) {
  const id = useId()
  const [text, setText] = useState(nazov)
  const [chyba, setChyba] = useState<string | null>(null)
  const ref = useRef<HTMLInputElement>(null)
  // Enter / Esc už pole uzavreli – blur pri presune focusu neukladá druhýkrát
  const hotovo = useRef(false)

  useLayoutEffect(() => {
    ref.current?.focus()
    ref.current?.select()
  }, [])

  const uloz = (zBlur: boolean) => {
    if (hotovo.current) return
    hotovo.current = true
    const ch = sprava.ulozNazov(sekciaId, text, zBlur)
    if (ch !== null) {
      hotovo.current = false
      setChyba(ch)
    }
  }

  return (
    <div className="border-t border-line-2 bg-hlavicka px-4 py-3">
      <label className="block max-w-xl">
        <span className="block text-[13px] font-bold">Názov sekcie</span>
        <input
        ref={ref}
        data-rz="nazov-sekcie"
        type="text"
        autoComplete="off"
        maxLength={NAJDLHSI_NAZOV_SEKCIE}
        value={text}
        aria-invalid={chyba !== null || undefined}
        aria-describedby={chyba !== null ? `${id}-chyba` : undefined}
        onChange={(e) => {
          setText(e.target.value)
          setChyba(null)
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return
          if (e.key === 'Enter') {
            e.preventDefault()
            uloz(false)
          } else if (e.key === 'Escape') {
            e.preventDefault()
            hotovo.current = true
            sprava.zavri(sekciaId)
          }
        }}
        onBlur={() => uloz(true)}
        className="mt-1 h-11 w-full rounded-xl bg-card px-3 text-[15px] ramik-pola"
      />
      </label>
      <div role="status">
        {chyba !== null && (
          <p id={`${id}-chyba`} className="mt-1.5 max-w-xl rounded-xl bg-error-soft px-3 py-2 text-sm font-medium text-error">
            {chyba}
          </p>
        )}
      </div>
    </div>
  )
}
