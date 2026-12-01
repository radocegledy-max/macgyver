'use client'

import Link from 'next/link'
import { useCallback, useEffect, useId, useState, type MouseEvent, type ReactNode } from 'react'
import { Button } from '@/components/ui/Button'
import { Chip } from '@/components/ui/Chip'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { Pole, TRIEDA_POLA, TRIEDA_STITKU, VyberPola } from '@/components/ui/Pole'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { predajCennika } from '@/lib/cennik'
import type { Cislo } from '@/lib/kalkulacia'
import { eur, mjL, pct } from '@/lib/kalkulacia/format'
import type { PolozkaDefinicieSpravy } from '@/lib/data/sprava/definicie'
import { trasaKonfiguratora, trasaSpravy } from '@/lib/pohlady/sprava'
import { hladajVCenniku, zalozPolozkuCennika } from '@/lib/sprava/akcie'
import { polozkyPreDefiniciu } from '@/lib/sprava/akcie-definicie'
import { jeZInehoKonfiguratora, popisVysledku, zoradVysledky } from '@/lib/sprava/definicia/hladanie'
import { vetaInejMj } from '@/lib/sprava/definicia/texty'
import type { PolozkaKonfiguratora } from '@/lib/sprava/typy'
import { PoskytovatelNeplatnych, useEditor, useHlasenieNeplatneho, useNeplatnePolia, usePanelEditora } from './kontext'
import { PoleCisla } from './prvky'

/** Odkaz „Upraviť v cenníku“: položka tohto konfigurátora v jeho záložke Položky a ceny, inak celý cenník. */
export function odkazDoCennika(kod: string, p: Pick<PolozkaDefinicieSpravy, 'id' | 'modulKod'>): string {
  return p.modulKod === kod ? `${trasaKonfiguratora(kod)}?polozka=${p.id}` : `${trasaSpravy('cennik')}?polozka=${p.id}`
}

/** Cena na čítanie: „42,00 € / m² · nákup 35,00 €“; bez ceny „bez ceny“. */
export function textCenyPolozky(p: Pick<PolozkaDefinicieSpravy, 'predajMj' | 'nakupMj' | 'mj'>): string {
  if (p.predajMj === null) return 'bez ceny'
  return `${eur(p.predajMj)} / ${mjL(p.mj)}${p.nakupMj !== null ? ` · nákup ${eur(p.nakupMj)}` : ''}`
}

/**
 * Položka cenníka s cenou na čítanie a odkazom do cenníka (ceny sa upravujú iba v cenníku). V paneli editora
 * s neuloženými zmenami sa odkaz najprv opýta ako krížik (Uložiť a zavrieť / Zahodiť / Pokračovať) a potom pokračuje
 * na položku (kolo k21 A1); bez zmien, mimo panela a do novej karty (Ctrl, stredné tlačidlo) ide ako doteraz.
 */
export function PolozkaNaCitanie({ p, kod, kompaktne = false }: { p: PolozkaDefinicieSpravy; kod: string; kompaktne?: boolean }) {
  const panel = usePanelEditora()
  const adresa = odkazDoCennika(kod, p)
  const klik = (e: MouseEvent<HTMLAnchorElement>) => {
    if (!panel || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    if (panel.odist(adresa)) e.preventDefault()
  }
  return (
    <div className="min-w-0" data-rz="polozka-cennika">
      <p className={cx('font-bold text-ink [overflow-wrap:anywhere]', kompaktne ? 'text-sm' : 'text-[14px]')}>{p.nazov}</p>
      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] font-medium text-ink-2 num">
        <span data-rz="cena-polozky">{textCenyPolozky(p)}</span>
        {p.priklad && <Chip tone="estimate">príklad – overte</Chip>}
        {!p.aktivna && <Chip tone="upozornenie">archivovaná</Chip>}
        <Link href={adresa} onClick={klik} className="inline-flex min-h-11 items-center font-bold text-accent underline-offset-2 hover:underline" data-rz="upravit-v-cenniku">
          Upraviť v cenníku<span className="sr-only"> – {p.nazov}</span>
        </Link>
      </p>
    </div>
  )
}

/** Z výsledku hľadania (cena pri prirážke konfigurátora) dočasná položka editora, kým príde presná zo servera. */
function zHladania(p: PolozkaKonfiguratora): PolozkaDefinicieSpravy {
  return { id: p.id, nazov: p.nazov, mj: p.mj, sekcia: p.sekcia, modulKod: p.modulKod || null, aktivna: true, nakupMj: p.nakupMj, predajMj: p.predajMj, platnostOd: p.cenaPlatiOd, priklad: false }
}

export type VyberPolozkyProps = {
  /** štítok („Položka cenníka“, „do 60 cm“) */
  popis: string
  hodnota: string | null
  onZmen: (id: string | null) => void
  /** návrh názvu, MJ a sekcie novej položky */
  nova?: { nazov: string; mj: string; sekcia: string }
  /** dá sa nechať bez položky (voľba bez ceny) */
  bezPolozky?: boolean
  /** text namiesto „bez položky cenníka“ (napr. cena z pásma podľa rozmeru) */
  bezPolozkyText?: ReactNode
  /** riadok materiálu: MJ, v akej riadok počíta – položka v inej MJ dostane vetu „skontrolujte cenu“ (neblokuje) */
  mjRiadku?: string
  /** hľadanie otvorené hneď (nová karta výrobku – výber položky je prvý krok) */
  otvorene?: boolean
  rz?: string
}

/**
 * Výber položky cenníka v editore: vybraná položka s cenou na čítanie a „Upraviť v cenníku“; „Zmeniť“ otvorí
 * hľadanie v celom cenníku (položky konfigurátora prvé) a „Nová položka cenníka“ (založí ju a hneď vyberie).
 */
export function VyberPolozky({ popis, hodnota, onZmen, nova, bezPolozky = true, bezPolozkyText, mjRiadku, otvorene = false, rz }: VyberPolozkyProps) {
  const id = useId()
  const { kod, polozky, pridajPolozky } = useEditor()
  const [hlada, setHlada] = useState(otvorene)
  const [dotaz, setDotaz] = useState('')
  const [vysledky, setVysledky] = useState<PolozkaKonfiguratora[] | null>(null)
  // k24 b-B1: predaj / MJ položiek iného konfigurátora tak, ako ich ráta tento (server – prirážka tohto konfigurátora)
  const [tu, setTu] = useState<Record<string, Cislo | null>>({})
  const [novaOtvorena, setNovaOtvorena] = useState(false)
  const p = hodnota ? polozky[hodnota] : undefined
  const inaMj = p && mjRiadku !== undefined ? vetaInejMj(p.mj, mjRiadku) : null

  useEffect(() => {
    if (!hlada || dotaz.trim().length < 2) return
    let zrusene = false
    const t = setTimeout(async () => {
      const v = await hladajVCenniku(dotaz, { modulKod: kod, limit: 8 })
      if (zrusene) return
      const najdene = v.ok ? zoradVysledky(v.polozky, kod) : []
      setVysledky(najdene)
      const ine = najdene.filter((x) => jeZInehoKonfiguratora(x, kod)).map((x) => x.id)
      if (ine.length === 0) return
      const c = await polozkyPreDefiniciu(kod, ine)
      if (!zrusene && c.ok) setTu((x) => ({ ...x, ...Object.fromEntries(ine.map((id) => [id, c.polozky[id]?.predajMj ?? null])) }))
    }, 250)
    return () => {
      zrusene = true
      clearTimeout(t)
    }
  }, [dotaz, hlada, kod])

  const vyber = async (x: PolozkaKonfiguratora | string) => {
    const idPolozky = typeof x === 'string' ? x : x.id
    if (typeof x !== 'string') pridajPolozky({ [x.id]: zHladania(x) }, {})
    onZmen(idPolozky)
    setHlada(false)
    setNovaOtvorena(false)
    setDotaz('')
    setVysledky(null)
    const v = await polozkyPreDefiniciu(kod, [idPolozky])
    if (v.ok) pridajPolozky(v.polozky, v.ceny)
  }

  return (
    <div className="min-w-0" data-rz={rz ?? 'vyber-polozky'}>
      <p id={`${id}-p`} className={TRIEDA_STITKU}>
        {popis}
      </p>
      {!hlada && (
        <div className="mt-1.5 flex flex-wrap items-start justify-between gap-x-3 gap-y-1 rounded-xl bg-card-2 px-3 py-2">
          {hodnota === null ? (
            <p className="min-w-0 flex-1 py-2.5 text-sm font-medium text-ink-2" data-rz="bez-polozky">
              {bezPolozkyText ?? 'bez položky cenníka – cenu doplní rozpočtár v zákazke'}
            </p>
          ) : p ? (
            <PolozkaNaCitanie p={p} kod={kod} kompaktne />
          ) : (
            <p className="py-2.5 text-sm font-medium text-ink-2">Načítava sa položka cenníka…</p>
          )}
          <span className="flex shrink-0">
            <Button variant="quiet" size="sm" onClick={() => setHlada(true)} aria-describedby={`${id}-p`}>
              {hodnota === null ? 'Vybrať' : 'Zmeniť'}
            </Button>
            {hodnota !== null && bezPolozky && (
              <Button variant="quiet" size="sm" onClick={() => onZmen(null)} aria-describedby={`${id}-p`}>
                Odobrať
              </Button>
            )}
          </span>
          {inaMj && (
            <p className="w-full pb-1 text-[13px] font-semibold text-warn-ink" data-rz="ina-mj-polozky">
              {inaMj}
            </p>
          )}
        </div>
      )}
      {hlada && (
        <div className="mt-1.5 rounded-xl border border-line bg-card p-3" data-rz="hladanie-polozky">
          <label className="relative block">
            <span className="sr-only">Hľadať v cenníku – {popis}</span>
            <Icon name="hladat" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-2" />
            <input
              type="search"
              value={dotaz}
              autoFocus
              autoComplete="off"
              placeholder="Názov alebo kód položky"
              onChange={(e) => setDotaz(e.currentTarget.value)}
              className={cx(TRIEDA_POLA, 'pl-11')}
            />
          </label>
          {dotaz.trim().length >= 2 && vysledky !== null && (
            <ul className="mt-2 flex flex-col" aria-label="Nájdené položky cenníka">
              {vysledky.length === 0 && <li className="px-1 py-2 text-[13px] font-medium text-ink-2">V cenníku nič také nie je.</li>}
              {vysledky.map((x) => (
                <li key={x.id} className="flex items-center gap-2 border-t border-line-2 py-1.5 first:border-t-0">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold [overflow-wrap:anywhere]">{x.nazov}</span>
                    <span className="block text-[13px] font-medium text-ink-2 num" data-rz="popis-vysledku">
                      {popisVysledku(x, kod, Object.hasOwn(tu, x.id) ? tu[x.id] : undefined)}
                    </span>
                  </span>
                  <Button variant="secondary" size="sm" onClick={() => void vyber(x)} className="shrink-0">
                    Vybrať<span className="sr-only"> {x.nazov}</span>
                  </Button>
                </li>
              ))}
            </ul>
          )}
          {novaOtvorena ? (
            <NovaPolozkaCennika navrh={nova} onZalozena={(idNovej) => void vyber(idNovej)} onZrus={() => setNovaOtvorena(false)} />
          ) : (
            <div className="mt-2 flex flex-wrap gap-2">
              <Button variant="pridat" size="sm" onClick={() => setNovaOtvorena(true)} data-rz="nova-polozka-cennika">
                + Nová položka cenníka
              </Button>
              <Button variant="quiet" size="sm" onClick={() => setHlada(false)}>
                Zrušiť
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

/**
 * Nová položka cenníka priamo z výberu: názov, MJ, sekcia a nákup (predaj pri prirážke konfigurátora na čítanie).
 * S neplatným číslom (záporný nákup …) sa nezaloží – ako Uložiť panela (kolo k21 B1); založenú si panel zapamätá
 * (Zahodiť zmeny ju zahodí, ak ju nič nepoužíva).
 */
function NovaPolozkaCennika({ navrh, onZalozena, onZrus }: { navrh?: { nazov: string; mj: string; sekcia: string }; onZalozena: (id: string) => void; onZrus: () => void }) {
  const id = useId()
  const { kod, data } = useEditor()
  const panel = usePanelEditora()
  const [nazov, setNazov] = useState(navrh?.nazov ?? '')
  const [mj, setMj] = useState(navrh?.mj ?? data.jednotky[0]?.znacka ?? 'ks')
  const [sekcia, setSekcia] = useState(navrh?.sekcia ?? data.sekcie[0] ?? '')
  const [nakup, setNakup] = useState<Cislo | null>(null)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const [skusil, setSkusil] = useState(false)
  // neplatné číslo poľa Nákup: vlastné počítadlo (tlačidlo nižšie) a zároveň panel (Uložiť) ako doteraz
  const { pocet: neplatne, nastav } = useNeplatnePolia()
  const vonkajsie = useHlasenieNeplatneho()
  const nastavOboje = useCallback((x: string, neplatne: boolean) => {
    nastav(x, neplatne)
    vonkajsie(x, neplatne)
  }, [nastav, vonkajsie])
  const predaj = nakup === null ? null : predajCennika({ nakupMj: nakup, cennikovaCena: null, rabat: null }, data.prirazka).predajMj
  const sekcie = data.sekcie.includes(sekcia) || sekcia === '' ? data.sekcie : [sekcia, ...data.sekcie]
  // kým je číslo neplatné, veta iba po pokuse pridať (pole samo povie, čo je zle)
  const stav: Hlasenie | null = neplatne > 0 ? (skusil ? { druh: 'chyba', text: 'Opravte označené číslo – až potom sa položka pridá.' } : null) : hlasenie
  const zaloz = async () => {
    if (hlasenie?.druh === 'pracuje') return
    if (neplatne > 0) return setSkusil(true)
    if (!nazov.trim()) return setHlasenie({ druh: 'chyba', text: 'Doplňte názov položky.' })
    setHlasenie({ druh: 'pracuje', text: 'Zakladá sa položka…' })
    const v = await zalozPolozkuCennika({ nazov, mj, modulKod: kod, sekcia, ...(nakup !== null ? { cena: { nakupMj: nakup.replace('.', ',') } } : {}) })
    if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.sprava })
    setHlasenie(null)
    panel?.zalozena({ id: v.polozka.id, nazov: v.polozka.nazov })
    onZalozena(v.polozka.id)
  }
  return (
    <div className="mt-3 grid gap-3 border-t border-line-2 pt-3" data-rz="nova-polozka-z-vyberu">
      <p className="text-sm font-bold text-ink">Nová položka cenníka</p>
      <Pole popis="Názov položky" value={nazov} maxLength={500} onChange={(e) => setNazov(e.currentTarget.value)} />
      <div className="grid gap-3 sm:grid-cols-2">
        <VyberPola popis="Jednotka" value={mj} onChange={(e) => setMj(e.currentTarget.value)}>
          {data.jednotky
            .filter((j) => j.aktivna || j.znacka === mj)
            .map((j) => (
              <option key={j.znacka} value={j.znacka}>
                {mjL(j.znacka)}
              </option>
            ))}
        </VyberPola>
        <VyberPola popis="Sekcia" value={sekcia} onChange={(e) => setSekcia(e.currentTarget.value)}>
          {sekcie.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </VyberPola>
      </div>
      <PoskytovatelNeplatnych nastav={nastavOboje}>
        <PoleCisla
          popis="Nákup / MJ (nepovinné)"
          hodnota={nakup}
          onZmen={setNakup}
          prazdne
          miest={4}
          jednotka="€"
          napoveda={predaj !== null ? `Predaj pri prirážke ${pct(data.prirazka)}: ${eur(predaj)} / ${mjL(mj)}` : 'Bez ceny sa voľba v zákazke ukáže „bez ceny“.'}
        />
      </PoskytovatelNeplatnych>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => void zaloz()}
          aria-disabled={hlasenie?.druh === 'pracuje' || neplatne > 0 || undefined}
          aria-describedby={stav ? `${id}-stav` : undefined}
          className="aria-disabled:opacity-50"
          data-rz="pridat-do-cennika"
        >
          Pridať do cenníka a vybrať
        </Button>
        <Button variant="quiet" size="sm" onClick={onZrus}>
          Zrušiť
        </Button>
      </div>
      <div id={`${id}-stav`}>
        <RiadokStavu hlasenie={stav} />
      </div>
    </div>
  )
}
