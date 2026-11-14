'use client'

import { useId, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { PanelSpravy } from '@/components/sprava/dodavatelia/PanelSpravy'
import { VYBER } from '@/components/sprava/ciselniky/spolocne'
import { Button } from '@/components/ui/Button'
import { Chip } from '@/components/ui/Chip'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { TRIEDA_POLA, Pole, TextovePole } from '@/components/ui/Pole'
import { Potvrdenie } from '@/components/ui/Potvrdenie'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { hladajVCenniku } from '@/lib/cennik'
import { eur, mjL, plural } from '@/lib/kalkulacia/format'
import { duplikujZostavu, upravZostavu, zmazZostavu, zostavyKonfiguratora } from '@/lib/sprava/akcie'
import type { BeznaVymera, PolozkaKonfiguratora, Zostava } from '@/lib/sprava/typy'
import { MAX_POPIS_ZOSTAVY, koeficientZTextu } from '@/lib/sprava/vstupy'
import { formatujCas } from '@/lib/store/texty'
import { nazovVymery, textKoeficientu } from '@/lib/zostavy'
import type { DruhPravidla } from '@/lib/zostavy/typy'
import {
  chybyFormulara,
  formularZoZostavy,
  posunRiadok,
  riadokZCennika,
  vstupFormulara,
  zmenDruh,
  zmenenyFormular,
  type FormularZostavy,
  type RiadokFormulara,
} from './formularZostavy'

/** Najviac výsledkov hľadania naraz (ďalšie spresní hľadanie). */
const NAJVIAC_VYSLEDKOV = 8

const DRUHY: readonly { druh: DruhPravidla; text: string }[] = [
  { druh: 'cennik', text: 'Ako v cenníku' },
  { druh: 'pevne', text: 'Pevné množstvo' },
  { druh: 'vymera', text: 'Z výmery zákazky' },
]

export type PanelZostavySpravyProps = {
  zostava: Zostava
  bezneVymery: readonly BeznaVymera[]
  cennik: readonly PolozkaKonfiguratora[]
  cennikPodlaId: ReadonlyMap<string, PolozkaKonfiguratora>
  /** nový zoznam zostáv konfigurátora (odpoveď zápisu) */
  onZoznam: (z: Zostava[]) => void
  /** hlásenie na stránke (po zatvorení panela – zmazanie) */
  onHlasenie: (h: Hlasenie | null) => void
  /** otvoriť inú zostavu (kópia) */
  onOtvor: (id: string | null) => void
  onZavri: () => void
}

/**
 * Úprava zostavy v paneli Správy: názov, popis, aktívna; položky v poradí – pri každej pravidlo množstva (ako
 * v cenníku / pevné množstvo / z výmery zákazky × koeficient), predvolene vybraná alebo voliteľná, skupina alternatív,
 * Hore / Dole, Odobrať; pridanie položky z cenníka konfigurátora hľadaním (ako v Cenníku). Ukladá sa celá zostava
 * naraz (jedna verzia riadku – súbežná úprava). Kópia; zmazanie s potvrdením a zatvorenie s neuloženými zmenami
 * (krížik, Esc, klik vedľa) s otázkou – obe ako modálne `Potvrdenie` (pasca focusu, Esc = zrušiť iba otázku, nie
 * panel). Kým sú zmeny neuložené, panel sa sám nezavrie: zatvorí ho až „Uložiť a zavrieť“ alebo „Zahodiť zmeny“.
 */
export function PanelZostavySpravy({ zostava, bezneVymery, cennik, cennikPodlaId, onZoznam, onHlasenie, onOtvor, onZavri }: PanelZostavySpravyProps) {
  const id = useId()
  const [povodny, setPovodny] = useState<FormularZostavy>(() => formularZoZostavy(zostava, cennikPodlaId))
  const [f, setF] = useState<FormularZostavy>(povodny)
  const [verzia, setVerzia] = useState(zostava.verziaRiadku)
  const [chyby, setChyby] = useState<Record<string, string>>({})
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const [dotaz, setDotaz] = useState('')
  const [oznam, setOznam] = useState('')
  const [zatvorit, setZatvorit] = useState(false)
  const [zmazat, setZmazat] = useState(false)
  const zoznamRef = useRef<HTMLUListElement>(null)
  const zmazatRef = useRef<HTMLButtonElement>(null)
  const zmenene = zmenenyFormular(povodny, f)
  const pracuje = hlasenie?.druh === 'pracuje'

  const vZostave = useMemo(() => new Set(f.polozky.map((p) => p.katalogPolozkaId)), [f.polozky])
  const vysledky = useMemo(() => hladajVCenniku(cennik, dotaz).filter((p) => !vZostave.has(p.id)), [cennik, dotaz, vZostave])
  const nazovKodu = (k: string) => nazovVymery(k, [], bezneVymery)

  const zmenRiadok = (i: number, z: Partial<RiadokFormulara> | ((r: RiadokFormulara) => RiadokFormulara)) => {
    setF((x) => ({ ...x, polozky: x.polozky.map((r, j) => (j === i ? (typeof z === 'function' ? z(r) : { ...r, ...z }) : r)) }))
    setChyby({})
  }
  const prevezmi = (z: Zostava) => {
    const novy = formularZoZostavy(z, cennikPodlaId)
    setPovodny(novy)
    setF(novy)
    setVerzia(z.verziaRiadku)
  }
  const nacitajZnova = async () => {
    const v = await zostavyKonfiguratora(zostava.modulKod)
    if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.sprava })
    onZoznam(v.zostavy)
    const z = v.zostavy.find((x) => x.id === zostava.id)
    if (!z) return onZavri()
    prevezmi(z)
    setHlasenie({ druh: 'ok', text: 'Načítaná aktuálna zostava. Ak treba, zmeny zopakujte.' })
  }
  const chybaOdpovede = (v: { sprava: string; konflikt?: string }) =>
    setHlasenie({ druh: 'chyba', text: v.sprava, akcia: v.konflikt === 'subezna' ? { text: 'Načítať znova', onClick: () => void nacitajZnova() } : undefined })

  /** Uloží zostavu; `zavriet` = z otázky pri zatvorení (po uložení sa panel zavrie, pri chybe otázka zmizne a chyba ostane vidieť). */
  const uloz = async ({ zavriet = false }: { zavriet?: boolean } = {}) => {
    if (pracuje) return
    const c = chybyFormulara(f)
    if (Object.keys(c).length > 0) {
      setZatvorit(false)
      setChyby(c)
      setHlasenie({ druh: 'chyba', text: 'Opravte označené polia.' })
      return
    }
    if (!zmenene) return zavriet ? onZavri() : setHlasenie({ druh: 'ok', text: 'Nič sa nezmenilo.' })
    setHlasenie({ druh: 'pracuje', text: 'Ukladá sa…' })
    const v = await upravZostavu(zostava.id, vstupFormulara(f), verzia)
    if (!v.ok) {
      setZatvorit(false)
      if (v.pole) setChyby({ [v.pole]: v.sprava })
      return chybaOdpovede(v)
    }
    onZoznam(v.zostavy)
    if (zavriet) {
      onHlasenie({ druh: 'ok', text: `Zostava „${v.zostava?.nazov ?? zostava.nazov}“ je uložená.` })
      return onZavri()
    }
    if (v.zostava) prevezmi(v.zostava)
    setZatvorit(false)
    setHlasenie({ druh: 'ok', text: 'Zostava je uložená.' })
  }

  const duplikuj = async () => {
    if (pracuje) return
    setHlasenie({ druh: 'pracuje', text: 'Kopíruje sa…' })
    const v = await duplikujZostavu(zostava.id)
    if (!v.ok) return chybaOdpovede(v)
    onZoznam(v.zostavy)
    onHlasenie({ druh: 'ok', text: `Kópia „${v.zostava?.nazov ?? ''}“ je založená.` })
    onOtvor(v.zostava?.id ?? null)
  }

  const zmaz = async () => {
    setHlasenie({ druh: 'pracuje', text: 'Maže sa…' })
    const v = await zmazZostavu(zostava.id, verzia)
    if (!v.ok) return chybaOdpovede(v)
    onZoznam(v.zostavy)
    onHlasenie({ druh: 'ok', text: `Zostava „${zostava.nazov}“ je zmazaná. Zákazky, do ktorých sa pridala, sa nezmenili.` })
    onZavri()
  }

  const pridaj = (p: PolozkaKonfiguratora) => {
    setF((x) => ({ ...x, polozky: [...x.polozky, riadokZCennika(p)] }))
    setOznam(`Pridaná položka ${p.nazov}. V zostave je ${plural(f.polozky.length + 1, 'položka', 'položky', 'položiek')}.`)
  }
  const odober = (i: number) => {
    const r = f.polozky[i]
    flushSync(() => setF((x) => ({ ...x, polozky: x.polozky.filter((_, j) => j !== i) })))
    setChyby({})
    setOznam(`Odobratá položka ${r?.nazov ?? ''}.`)
    // focus na ďalšiu položku (alebo hľadanie), aby neostal na tele stránky
    const tlacidla = zoznamRef.current?.querySelectorAll<HTMLElement>('[data-rz="odobrat-zo-zostavy"]')
    const ciel = tlacidla?.[Math.min(i, (tlacidla?.length ?? 1) - 1)] ?? document.getElementById(`${id}-hladat`)
    ciel?.focus()
  }
  const posun = (i: number, smer: -1 | 1) => {
    const r = f.polozky[i]
    flushSync(() => setF((x) => ({ ...x, polozky: posunRiadok(x.polozky, i, smer) })))
    const ciel = Math.max(0, Math.min(f.polozky.length - 1, i + smer))
    setOznam(`${r?.nazov ?? ''} je na ${ciel + 1}. mieste z ${f.polozky.length}.`)
    zoznamRef.current?.querySelectorAll<HTMLElement>('[data-poradie-zostavy]')[ciel]?.querySelector<HTMLElement>(`[data-smer="${smer === -1 ? 'hore' : 'dole'}"]`)?.focus()
  }

  // s neuloženými zmenami sa panel nezavrie (ani druhým Esc či krížikom) – otázka sa ukáže a dostane focus
  const pokusZavriet = () => {
    if (!zmenene) return onZavri()
    flushSync(() => setZatvorit(true))
    document.getElementById(`${id}-zatvorit`)?.focus()
  }

  return (
    <PanelSpravy
      nadpis={zostava.nazov}
      podnadpis={`Zostava · naposledy zmenená ${formatujCas(zostava.zmenene.kedy)}${zostava.zmenene.kto ? ` · ${zostava.zmenene.kto}` : ''}`}
      onZavri={pokusZavriet}
      paticka={
        <div className="w-full">
          <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2">
            {zmenene && (
              <span className="mr-auto inline-flex items-center gap-2 text-[13px] font-bold text-warn-ink" data-rz="neulozene">
                <span aria-hidden="true" className="size-2 rounded-full bg-warn" />
                Neuložené zmeny
              </span>
            )}
            <Button size="md" data-rz="ulozit-zostavu" onClick={() => void uloz()} aria-disabled={pracuje || undefined} className="aria-disabled:opacity-50">
              Uložiť zostavu
            </Button>
          </div>
          <RiadokStavu hlasenie={hlasenie} />
        </div>
      }
    >
      <div data-rz="panel-zostavy-spravy">
        {zatvorit && (
          // Esc aj „Pokračovať v úprave“ zrušia iba otázku (focus späť tam, odkiaľ sa panel zatváral); panel ostane
          <Potvrdenie
            otazka="Zmeny zostavy nie sú uložené."
            popis="Uložte ich, alebo ich zahoďte – panel sa potom zavrie."
            onZrus={() => setZatvorit(false)}
            className="mb-4"
          >
            <Button id={`${id}-zatvorit`} size="md" autoFocus onClick={() => void uloz({ zavriet: true })}>
              Uložiť a zavrieť
            </Button>
            <Button variant="quiet" size="md" onClick={onZavri}>
              Zahodiť zmeny
            </Button>
            <Button variant="quiet" size="md" onClick={() => setZatvorit(false)}>
              Pokračovať v úprave
            </Button>
          </Potvrdenie>
        )}
        <div className="grid gap-3">
          <Pole
            popis="Názov zostavy"
            value={f.nazov}
            maxLength={200}
            onChange={(e) => {
              const nazov = e.currentTarget.value
              setF((x) => ({ ...x, nazov }))
              setChyby({})
            }}
            chyba={chyby.nazov ?? null}
            {...(f.polozky.length > 0 ? { 'data-autofocus': '' } : {})}
          />
          <TextovePole
            popis="Krátky popis"
            rows={3}
            value={f.popis}
            maxLength={MAX_POPIS_ZOSTAVY + 20}
            onChange={(e) => {
              const popis = e.currentTarget.value
              setF((x) => ({ ...x, popis }))
              setChyby({})
            }}
            chyba={chyby.popis ?? null}
            napoveda="Rozpočtár ho uvidí na karte zostavy v konfigurátore."
          />
          <label className="flex gap-3 py-1">
            <input
              type="checkbox"
              checked={f.aktivna}
              onChange={(e) => {
                const aktivna = e.currentTarget.checked
                setF((x) => ({ ...x, aktivna }))
              }}
              className="mt-0.5 shrink-0"
            />
            <span className="min-w-0">
              <span className="block text-[15px] font-bold text-ink">Aktívna</span>
              <span className="mt-0.5 block text-sm font-medium text-ink-2">Neaktívnu zostavu konfigurátor neponúka. Zákazky, do ktorých sa už pridala, sa nezmenia.</span>
            </span>
          </label>
        </div>

        <section aria-labelledby={`${id}-p`} className="mt-5">
          <h3 id={`${id}-p`} className="text-[15px] font-extrabold text-ink">
            Položky ({f.polozky.length})
          </h3>
          <p className="mt-0.5 text-[13px] font-medium text-ink-2">
            Poradie je poradie v paneli zostavy. Položky s rovnakou skupinou alternatív sú „vyberte jednu“ – vybraná je prvá predvolená.
          </p>
          {f.polozky.length === 0 ? (
            <p className="mt-2 rounded-xl bg-hlavicka px-4 py-3 text-sm font-medium text-ink-2 ramik">Zostava zatiaľ nemá položky – pridajte ich z cenníka nižšie.</p>
          ) : (
            <ul ref={zoznamRef} className="mt-2 flex flex-col rounded-card border border-line bg-card" aria-label="Položky zostavy">
              {f.polozky.map((r, i) => (
                <RiadokPolozky
                  key={r.katalogPolozkaId}
                  r={r}
                  index={i}
                  pocet={f.polozky.length}
                  chyby={chyby}
                  nazovKodu={nazovKodu}
                  bezneVymery={bezneVymery}
                  cena={cennikPodlaId.get(r.katalogPolozkaId) ?? null}
                  datalist={`${id}-vymery`}
                  onZmen={(z) => zmenRiadok(i, z)}
                  onOdober={() => odober(i)}
                  onPosun={(smer) => posun(i, smer)}
                />
              ))}
            </ul>
          )}
          <datalist id={`${id}-vymery`}>
            {bezneVymery.map((b) => (
              <option key={b.kod} value={b.kod} label={b.nazov} />
            ))}
          </datalist>
          <p role="status" className="sr-only">
            {oznam}
          </p>
        </section>

        <section aria-labelledby={`${id}-c`} className="mt-6" data-rz="pridat-do-zostavy">
          <h3 id={`${id}-c`} className="text-[15px] font-extrabold text-ink">
            Pridať položku z cenníka
          </h3>
          <label className="relative mt-2 block">
            <span className="sr-only">Hľadať v cenníku konfigurátora</span>
            <Icon name="hladat" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-2" />
            <input
              id={`${id}-hladat`}
              type="search"
              value={dotaz}
              onChange={(e) => setDotaz(e.currentTarget.value)}
              placeholder="Názov, kód alebo výrobca"
              autoComplete="off"
              {...(f.polozky.length === 0 ? { 'data-autofocus': '' } : {})}
              className={cx(TRIEDA_POLA, 'pl-11')}
            />
          </label>
          {vysledky.length === 0 ? (
            <p className="mt-2 px-1 text-[13px] font-medium text-ink-2">{cennik.length === 0 ? 'Cenník konfigurátora je prázdny.' : dotaz.trim() ? 'V cenníku konfigurátora nič také nie je.' : 'Všetky položky cenníka už v zostave sú.'}</p>
          ) : (
            <ul className="mt-2 flex flex-col rounded-card border border-line bg-card" aria-label="Položky cenníka">
              {vysledky.slice(0, NAJVIAC_VYSLEDKOV).map((p) => (
                <li key={p.id} className="flex items-center gap-3 border-t border-line-2 py-2 pl-4 pr-2 first:border-t-0">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold [overflow-wrap:anywhere]">{p.nazov}</span>
                    <span className="block text-[13px] font-medium text-ink-2 [overflow-wrap:anywhere] num">
                      {[p.sekcia || 'nezaradené', mjL(p.mj), p.predajMj === null ? 'bez ceny' : `${eur(p.predajMj)} / ${mjL(p.mj)}`].join(' · ')}
                    </span>
                  </span>
                  <Button variant="pridat" size="sm" onClick={() => pridaj(p)} className="shrink-0">
                    + Pridať<span className="sr-only"> {p.nazov}</span>
                  </Button>
                </li>
              ))}
            </ul>
          )}
          {vysledky.length > NAJVIAC_VYSLEDKOV && (
            <p className="mt-1 px-1 text-[13px] font-medium text-ink-2">… a ďalších {vysledky.length - NAJVIAC_VYSLEDKOV} – spresnite hľadanie.</p>
          )}
        </section>

        <section aria-labelledby={`${id}-a`} className="mt-6">
          <h3 id={`${id}-a`} className="text-[15px] font-extrabold text-ink">
            Akcie
          </h3>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button
              variant="secondary"
              size="sm"
              aria-disabled={zmenene || pracuje || undefined}
              aria-describedby={zmenene ? `${id}-kopia` : undefined}
              onClick={() => !zmenene && void duplikuj()}
              className="aria-disabled:opacity-50"
            >
              Duplikovať
            </Button>
            {!zmazat && (
              <Button ref={zmazatRef} variant="quiet" size="sm" onClick={() => !pracuje && setZmazat(true)} aria-disabled={pracuje || undefined}>
                Zmazať
              </Button>
            )}
          </div>
          {zmenene && (
            <p id={`${id}-kopia`} className="mt-1 text-[13px] font-medium text-ink-2">
              Kópiu založíte po uložení zmien.
            </p>
          )}
          {zmazat && (
            // Nechať aj Esc zavrú iba potvrdenie (nie panel) a vrátia focus na „Zmazať“
            <Potvrdenie
              otazka={`Zmazať zostavu „${zostava.nazov}“ natrvalo?`}
              popis="Zákazky, do ktorých sa pridala, sa nezmenia – sú v nich bežné položky. Ak ju chcete iba skryť, zrušte „Aktívna“."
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
        </section>

      </div>
    </PanelSpravy>
  )
}

function RiadokPolozky({
  r,
  index,
  pocet,
  chyby,
  nazovKodu,
  bezneVymery,
  cena,
  datalist,
  onZmen,
  onOdober,
  onPosun,
}: {
  r: RiadokFormulara
  index: number
  pocet: number
  chyby: Readonly<Record<string, string>>
  nazovKodu: (kod: string) => string
  bezneVymery: readonly BeznaVymera[]
  cena: PolozkaKonfiguratora | null
  /** id zoznamu bežných výmer (návrhy kódu) */
  datalist: string
  onZmen: (z: Partial<RiadokFormulara> | ((r: RiadokFormulara) => RiadokFormulara)) => void
  onOdober: () => void
  onPosun: (smer: -1 | 1) => void
}) {
  const id = useId()
  const cesta = (pole: string) => chyby[`polozky.${index}.${pole}`] ?? null
  const k = koeficientZTextu(r.koeficient)
  const znamy = bezneVymery.some((b) => b.kod === r.kod.trim())
  return (
    <li className="border-t border-line-2 py-3 pl-4 pr-2 first:border-t-0" data-polozka-zostavy={r.katalogPolozkaId}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="pt-2 text-[15px] font-bold text-ink [overflow-wrap:anywhere]">{r.nazov}</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[13px] font-medium text-ink-2 num">
            <span className="[overflow-wrap:anywhere]">
              {[r.sekcia || 'nezaradené', mjL(r.mj), cena ? (cena.predajMj === null ? 'bez ceny' : `${eur(cena.predajMj)} / ${mjL(r.mj)}`) : null].filter(Boolean).join(' · ')}
            </span>
            {!r.aktivna && <Chip tone="estimate">archivovaná – vynechá sa</Chip>}
            {r.aktivna && r.vInom && <Chip tone="estimate">v inom konfigurátore – vynechá sa</Chip>}
          </p>
          {cesta('katalogPolozkaId') && <p className="mt-1 text-sm font-medium text-error">{cesta('katalogPolozkaId')}</p>}
        </div>
        <span className="flex shrink-0" data-poradie-zostavy={r.katalogPolozkaId}>
          <button
            type="button"
            data-smer="hore"
            aria-label={`Posunúť ${r.nazov} vyššie`}
            aria-disabled={index === 0 || undefined}
            onClick={() => index > 0 && onPosun(-1)}
            className="grid size-11 place-items-center rounded-xl text-ink-2 hover:bg-card-2 aria-disabled:opacity-40"
          >
            <Icon name="chevron" size={18} className="-rotate-90" />
          </button>
          <button
            type="button"
            data-smer="dole"
            aria-label={`Posunúť ${r.nazov} nižšie`}
            aria-disabled={index === pocet - 1 || undefined}
            onClick={() => index < pocet - 1 && onPosun(1)}
            className="grid size-11 place-items-center rounded-xl text-ink-2 hover:bg-card-2 aria-disabled:opacity-40"
          >
            <Icon name="chevron" size={18} className="rotate-90" />
          </button>
          <button
            type="button"
            data-rz="odobrat-zo-zostavy"
            aria-label={`Odobrať ${r.nazov} zo zostavy`}
            onClick={onOdober}
            className="grid size-11 place-items-center rounded-xl text-ink-2 hover:bg-card-2"
          >
            <Icon name="zavriet" size={16} />
          </button>
        </span>
      </div>

      <div className="mt-2 pr-2">
        <label htmlFor={`${id}-druh`} className="block text-sm font-bold text-ink">
          Množstvo
        </label>
        <select id={`${id}-druh`} value={r.druh} onChange={(e) => {
            const druh = e.currentTarget.value as DruhPravidla
            onZmen((x) => zmenDruh(x, druh))
          }} className={cx(VYBER, 'mt-1.5 w-full')}>
          {DRUHY.map((d) => (
            <option key={d.druh} value={d.druh}>
              {d.text}
            </option>
          ))}
        </select>
      </div>
      {r.druh === 'pevne' && (
        <Pole
          popis="Pevné množstvo"
          inputMode="decimal"
          value={r.mnozstvo}
          onChange={(e) => onZmen({ mnozstvo: e.currentTarget.value })}
          jednotka={mjL(r.mj)}
          chyba={cesta('pravidlo.mnozstvo')}
          className="mt-2 max-w-48"
        />
      )}
      {r.druh === 'vymera' && (
        <div className="mt-2 flex flex-wrap items-start gap-x-3 gap-y-2 pr-2">
          <Pole
            popis="Kód výmery"
            list={datalist}
            value={r.kod}
            spellCheck={false}
            onChange={(e) => onZmen({ kod: e.currentTarget.value })}
            chyba={cesta('pravidlo.kod')}
            placeholder="napr. steny"
            className="min-w-0 flex-1 basis-40"
          />
          <Pole
            popis="Koeficient"
            inputMode="decimal"
            value={r.koeficient}
            onChange={(e) => onZmen({ koeficient: e.currentTarget.value })}
            chyba={cesta('pravidlo.koeficient')}
            placeholder="1"
            className="w-28 shrink-0"
          />
        </div>
      )}
      <p className="mt-1 pr-2 text-[13px] font-medium text-ink-2" data-rz="popis-pravidla">
        {r.druh === 'cennik' &&
          (r.predvolenaVazba
            ? `Ako „Pridať“ v konfigurátore: z výmery ${nazovKodu(r.predvolenaVazba)}, ak ju zákazka má, inak predvolené množstvo z cenníka.`
            : 'Ako „Pridať“ v konfigurátore: predvolené množstvo z cenníka (inak 1).')}
        {r.druh === 'pevne' && 'Vždy toto množstvo – rozpočtár ho môže v paneli zmeniť.'}
        {r.druh === 'vymera' &&
          r.kod.trim() !== '' &&
          (k === null || k === '1'
            ? `${znamy ? nazovKodu(r.kod.trim()) : `Výmera „${r.kod.trim()}“`} – množstvo sa naviaže na výmeru a zmení sa s ňou.`
            : `${znamy ? nazovKodu(r.kod.trim()) : `Výmera „${r.kod.trim()}“`} × ${textKoeficientu(k)} – vloží sa vypočítané číslo, so zmenou výmery sa neprepočíta.`)}
        {r.druh === 'vymera' && r.kod.trim() === '' && 'Kód výmery zákazky, napríklad „steny“; koeficient 1,1 = rezerva 10 %.'}
      </p>

      <div className="mt-2 flex flex-wrap items-end gap-x-4 gap-y-2 pr-2">
        <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
          <input type="checkbox" checked={r.predvolene} onChange={(e) => onZmen({ predvolene: e.currentTarget.checked })} className="shrink-0" />
          Predvolene vybraná
        </label>
        <Pole
          popis="Skupina alternatív"
          value={r.skupina}
          maxLength={120}
          onChange={(e) => onZmen({ skupina: e.currentTarget.value })}
          chyba={cesta('skupina')}
          placeholder="napr. Typ vypínača"
          className="min-w-0 basis-44 flex-1"
        />
      </div>
    </li>
  )
}
