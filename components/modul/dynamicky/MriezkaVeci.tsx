'use client'

import { memo, useCallback, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { flushSync } from 'react-dom'
import { Button } from '@/components/ui/Button'
import { CisloNazivo } from '@/components/ui/CisloNazivo'
import { cx } from '@/components/ui/cx'
import { Icon, ikonaDlazdice } from '@/components/ui/Icon'
import { useZvyraznenie } from '@/components/ui/useZvyraznenie'
import { CIP, CIP_VOLNY, CIP_VYBRANY } from '@/components/ui/Volba'
import { parseNum } from '@/lib/kalkulacia'
import { generujModul, veciKroku } from '@/lib/kalkulacia/konfigurator'
import type { Krok } from '@/lib/kalkulacia/konfigurator/typy'
import { nastavKusyVMiestnosti, NAJVIAC_KUSOV, odoberVyskyt, pridajVyskyt, vyplnZvycajne } from '@/lib/konfigurator/dynamicky/akcie'
import { mriezka, nazvyStlpcov, virtualnyKonfig, type RiadokMriezky, type StlpecMriezky } from '@/lib/konfigurator/dynamicky/pohlad'
import { EditorVeci } from './EditorVeci'
import { HlavickaStlpca, ID_EDITORA_STLPCA, selHlavickyStlpca } from './HlavickaStlpca'
import { PrekrytieDynamicky, useDynamicky, type HodnotaDynamicka } from './KontextDynamicky'

/** Prvý viditeľný prvok podľa selektora (tabuľka aj karty sú v DOM, jedno skryje šírka boxu). */
export function viditelnyPrvok(sel: string): HTMLElement | null {
  return [...document.querySelectorAll<HTMLElement>(sel)].find((el) => el.offsetParent !== null) ?? null
}

/** Tlačidlá − / + počítadla mriežky (cieľ 44 px; Tab ich preskočí – šípky v poli menia počet). */
const TLACIDLO = 'grid h-11 shrink-0 place-items-center rounded-[10px] transition-colors duration-150 hover:text-accent-ink disabled:cursor-default disabled:opacity-30 disabled:hover:text-ink-2'

/** Čo pole bunky potrebuje z kontextu pri písaní (jedno písanie = jedno Vrátiť, Esc) – cez stabilný getter. */
export type ProstredieBunky = () => Pick<HodnotaDynamicka, 'konfig' | 'hlbkaHistorie' | 'pisanie' | 'vratPisanie'> | null

/**
 * Pole čísla bunky: to isté správanie ako `PoleCisla` (naživo, značka histórie písania, Esc vráti, šípky ± 1), ale bez
 * odberu kontextu – pri písaní do jednej bunky sa ostatné bunky neprekresľujú (`Bunka` je memo).
 */
function PoleBunky({
  hodnota,
  nazov,
  kluc,
  sirka,
  triedaCisla,
  prostredie,
  onZivo,
  onSipka,
  onKlaves,
}: {
  hodnota: string
  nazov: string
  kluc: string
  sirka: string
  triedaCisla: string
  prostredie: ProstredieBunky
  onZivo: (t: string) => void
  onSipka: (smer: 1 | -1, t: string) => void
  onKlaves: (e: KeyboardEvent<HTMLInputElement>) => void
}) {
  const znacka = `pole:${useId()}`
  const predPisanim = useRef<{ konfig: HodnotaDynamicka['konfig']; hlbka: number } | null>(null)
  return (
    <label data-rz="bunka-pole" className="inline-flex h-11 min-w-0 shrink-0 cursor-text items-center justify-center">
      <CisloNazivo
        value={hodnota}
        onFocus={() => {
          const d = prostredie()
          if (!d) return
          predPisanim.current = { konfig: d.konfig, hlbka: d.hlbkaHistorie() }
          d.pisanie(znacka)
        }}
        onBlur={() => {
          predPisanim.current = null
          prostredie()?.pisanie(null, znacka)
        }}
        onZivo={onZivo}
        onSipka={onSipka}
        onKeyDown={onKlaves}
        onVrat={() => {
          const d = prostredie()
          const pred = predPisanim.current
          if (d && pred && pred.konfig !== d.konfig) d.vratPisanie(pred.hlbka, pred.konfig)
        }}
        aria-label={nazov}
        data-k={kluc}
        inputMode="numeric"
        className={cx('h-9 min-w-0 rounded-lg bg-transparent text-center text-[16px] num focus:bg-card focus:shadow-[0_0_0_2px_var(--color-accent)] focus:outline-none', sirka, triedaCisla)}
      />
    </label>
  )
}

export type BunkaProps = {
  pocet: number
  /** „Zásuvky – Obývačka“ */
  nazov: string
  /** `data-k` poľa (`bunka:<stĺpec>:<riadok>`) – Enter hľadá ďalší riadok */
  kluc: string
  /** stĺpec s otvoreným editorom */
  aktivny: boolean
  /** v karte miestnosti (mobil) – rámik aj pri 0, ciele 44 px */
  karta?: boolean
  upravy: boolean
  /** kľúč stĺpca a miestnosť (null = „Inde“) – `onPocet` je stabilný a stĺpec si nájde v aktuálnej mriežke */
  stlpec: string
  kod: string | null
  onPocet: (stlpec: string, kod: string | null, n: number) => void
  prostredie: ProstredieBunky
}

/**
 * Počítadlo bunky mriežky (ukážka `.gc`): − [číslo] +, číslo je pole čísla naživo (jedno písanie = jedno Vrátiť, Esc
 * vráti, šípky ± 1), 0 tlmená, „−“ pri 0 vypnuté, kusy akcentom (v otvorenom stĺpci s rámikom). Prístupný názov
 * „Zásuvky – Obývačka“. Enter skočí do ďalšieho riadku toho istého stĺpca. Čitateľ vidí číslo ako text. Memo – pri
 * písaní do bunky sa prekreslí iba tá, ktorej sa počet zmenil.
 */
export const Bunka = memo(function Bunka({ pocet, nazov, kluc, aktivny, karta = false, upravy, stlpec, kod, onPocet, prostredie }: BunkaProps) {
  const ref = useZvyraznenie<HTMLSpanElement>(`bu:${kluc}`, String(pocet))
  if (!upravy)
    return (
      <span ref={ref} className={cx('inline-block min-w-10 rounded-md px-1 text-[16px] num', pocet > 0 ? 'font-extrabold text-ink' : 'font-semibold text-ink-2')} data-rz="bunka" data-pocet={pocet}>
        {pocet}
      </span>
    )
  const ma = pocet > 0
  const nastav = (n: number) => onPocet(stlpec, kod, n)
  const enter = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return
    // iba tabuľka (`bunka:<stĺpec>:<riadok>`) – v karte je ďalší riadok iná karta
    const [, st, riadok] = /^bunka:(.+):(\d+)$/.exec(kluc) ?? []
    if (st === undefined || riadok === undefined) return
    const ciel = e.currentTarget.closest('table')?.querySelector<HTMLInputElement>(`[data-k="${CSS.escape(`bunka:${st}:${Number(riadok) + 1}`)}"]`)
    if (ciel) {
      e.preventDefault()
      ciel.focus()
    }
  }
  const sirka = karta ? 'w-11' : 'w-[38px]'
  return (
    <span
      className={cx(
        'inline-flex h-11 items-center rounded-[10px] border transition-colors duration-150',
        ma ? 'bg-accent-soft text-accent-ink' : 'text-ink-2',
        ma && (aktivny || karta) ? 'border-accent' : karta ? 'border-line' : 'border-transparent group-hover:border-line',
      )}
      data-rz="bunka"
      data-pocet={pocet}
    >
      <button type="button" tabIndex={-1} aria-label={`${nazov}: o kus menej`} disabled={!ma} onClick={() => nastav(pocet - 1)} className={cx(TLACIDLO, sirka)} data-rz="bunka-menej">
        <Icon name="minus" size={16} />
      </button>
      <span ref={ref} className="rounded-lg">
        <PoleBunky
          hodnota={String(pocet)}
          nazov={nazov}
          kluc={kluc}
          sirka={sirka}
          triedaCisla={ma ? 'font-extrabold text-accent-ink' : 'font-semibold text-ink-2'}
          prostredie={prostredie}
          onZivo={(t) => {
            const q = parseNum(t)
            if (q === null || !/^\d+$/.test(q)) return
            const n = Math.min(Number(q), NAJVIAC_KUSOV)
            if (n !== pocet) nastav(n)
          }}
          onSipka={(smer, t) => {
            const q = parseNum(t)
            const n = q !== null && /^\d+$/.test(q) ? Number(q) : pocet
            if (n + smer >= 0) nastav(n + smer)
          }}
          onKlaves={enter}
        />
      </span>
      <button type="button" tabIndex={-1} aria-label={`${nazov}: o kus viac`} onClick={() => nastav(pocet + 1)} className={cx(TLACIDLO, sirka)} data-rz="bunka-viac">
        <Icon name="plus" size={16} />
      </button>
    </span>
  )
})

/** Súčet stĺpca v pätke (blik pri zmene). */
function Spolu({ kluc, kusy }: { kluc: string; kusy: number }) {
  const ref = useZvyraznenie<HTMLSpanElement>(`ms:${kluc}`, String(kusy))
  return (
    <span ref={ref} className="inline-block min-w-[30px] rounded-md px-1 text-[15px] font-extrabold num" data-rz="spolu-stlpca">
      {kusy}
    </span>
  )
}

/** Súhrn karty miestnosti („6 zásuviek · 2 vypínače“) s blikom. */
function SuhrnKarty({ kluc, text }: { kluc: string; text: string }) {
  const ref = useZvyraznenie<HTMLSpanElement>(`mk:${kluc}`, text)
  return (
    <span ref={ref} className="-mx-0.5 block rounded-[5px] px-0.5 text-[12.5px] leading-snug text-ink-2 num" data-rz="suhrn-karty">
      {text}
    </span>
  )
}

export type AkcieMriezky = {
  /** počet v bunke – stabilný (memo `Bunka`), stĺpec podľa kľúča v aktuálnej mriežke */
  nastavBunku: (stlpec: string, kod: string | null, n: number) => void
  /** kontext pre pole bunky (písanie, Esc) – stabilný getter */
  prostredie: ProstredieBunky
  prepni: (s: StlpecMriezky) => void
  odober: (s: StlpecMriezky) => void
  navrhni: (r: RiadokMriezky) => void
}

/**
 * Mriežka miestnosti × veci (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §5 `MriezkaVeci`, UKS 1, 2, 5, 12): krok so
 * `zobrazenie: 'mriezka'`. Tabuľka od 600 px šírky boxu (container query – tabuľka aj karty sú v DOM, jedno skryje
 * šírka), riadky = miestnosti zákazky + čiarkovaný „Inde“, stĺpce = výskyty vecí (vec bez výskytu má prázdny stĺpec),
 * pätka „Spolu“; viac stĺpcov roluje vodorovne vo vlastnom obale (stránka nie). Pod 600 px karty miestností (rozbalená
 * jedna) a rad tlačidiel vecí. Hlavička stĺpca otvorí editor veci pod mriežkou. Kľúč stĺpca je `<vec>:<poradie>`,
 * nie id výskytu – písanie prvého čísla v stĺpci nestratí focus. Čísla a texty sú z pohľadu (`mriezka`) a jadra
 * (`nastavKusyVMiestnosti`, `vyplnZvycajne`, `odoberVyskyt`), komponent nič nepočíta.
 */
export function MriezkaVeci({ krok }: { krok: Krok }) {
  const dyn = useDynamicky()
  const { z, gen, sumy, konfig, zmen, akcia, upravy, otvoreny, otvor, idStlpca } = dyn
  const virtualne = useMemo(() => new Map(veciKroku(krok).map((dl) => [dl.id, idStlpca(dl.id)])), [krok, idStlpca])
  const m = useMemo(() => mriezka(z, krok, gen, sumy, { upravy, virtualne }), [z, krok, gen, sumy, upravy, virtualne])
  const [karta, setKarta] = useState<string | null>(null)
  const otvorenyStlpec = m.stlpce.find((s) => s.vyskyt.id === otvoreny) ?? null

  const zaklad = (s: StlpecMriezky) => (s.virtualny ? virtualnyKonfig(akcia, konfig, new Map([[s.dlazdica.id, s.vyskyt.id]])) : konfig)
  const nastav = (s: StlpecMriezky, kod: string | null, n: number) => {
    // prázdny stĺpec: 0 nič nemení; prvé číslo zhmotní výskyt s id stĺpca (editor ostane otvorený)
    if (s.virtualny && n <= 0) return
    zmen(nastavKusyVMiestnosti(akcia, zaklad(s), s.dlazdica.id, s.vyskyt.id, kod, n).konfig)
  }
  // stabilné odkazy pre memo bunky: aktuálne voľby a mriežka cez ref (bunka, ktorá sa neprekreslila, nemá starý stav)
  const aktualne = useRef({ dyn, m, nastav })
  useLayoutEffect(() => {
    aktualne.current = { dyn, m, nastav }
  })
  const nastavBunku = useCallback((stlpec: string, kod: string | null, n: number) => {
    const a = aktualne.current
    const s = a.m.stlpce.find((x) => x.kluc === stlpec)
    if (s) a.nastav(s, kod, n)
  }, [])
  const prostredie = useCallback<ProstredieBunky>(() => aktualne.current.dyn, [])
  const akcie: AkcieMriezky = {
    nastavBunku,
    prostredie,
    prepni: (s) => {
      const otvorit = otvoreny !== s.vyskyt.id
      flushSync(() => otvor(otvorit ? s.vyskyt.id : null))
      if (otvorit) document.getElementById(ID_EDITORA_STLPCA)?.scrollIntoView({ block: 'nearest' })
    },
    odober: (s) => {
      const prvy = m.stlpce.find((x) => x.dlazdica.id === s.dlazdica.id && x.poradie === 0)
      flushSync(() => {
        if (!zmen(odoberVyskyt(konfig, s.dlazdica.id, s.vyskyt.id), { oznam: `Odobratý stĺpec: ${s.nazov}`, fokus: selHlavickyStlpca(s.kluc) })) return
        if (otvoreny === s.vyskyt.id) otvor(null)
      })
      if (prvy) viditelnyPrvok(selHlavickyStlpca(prvy.kluc))?.focus({ preventScroll: true })
    },
    navrhni: (r) => {
      if (r.kod === null) return
      const v = vyplnZvycajne(akcia, konfig, krok.id, [r.kod])
      if (v.pridane.length === 0) return
      flushSync(() => {
        zmen(v.konfig, { oznam: `${r.nazov}: vyplnené zvyčajnými počtami` })
        setKarta(r.kod)
      })
      // „Navrhnúť“ zmizlo – focus na kartu miestnosti (mobil) alebo prvú bunku riadku (tabuľka)
      const ciel = viditelnyPrvok(`[data-rz="karta-miestnosti"][data-kod="${CSS.escape(r.kod)}"] [data-rz="karta-hlavicka"]`) ?? viditelnyPrvok(`[data-rz="riadok-mriezky"][data-kod="${CSS.escape(r.kod)}"] [data-rz="bunka-pole"] input`)
      ciel?.focus({ preventScroll: true })
    },
  }

  if (m.stlpce.length === 0) return null
  return (
    <>
      <section aria-label={krok.otazka} className="@container rounded-card bg-card ramik" data-rz="mriezka" data-krok={krok.id}>
        <TabulkaMriezky m={m} otvoreny={otvoreny} upravy={upravy} otazka={krok.otazka} inde={z.definicia.texty.inde ?? 'Inde'} akcie={akcie} />
        <KartyMriezky m={m} otvoreny={otvoreny} upravy={upravy} karta={karta} setKarta={setKarta} akcie={akcie} />
      </section>
      {upravy && otvorenyStlpec && <EditorStlpca key={otvorenyStlpec.kluc} s={otvorenyStlpec} onOdober={() => akcie.odober(otvorenyStlpec)} />}
    </>
  )
}

/** Tabuľka mriežky (od 600 px boxu): `th scope="col"` hlavičky stĺpcov, `th scope="row"` miestnosti, pätka „Spolu“. */
export function TabulkaMriezky({ m, otvoreny, upravy, otazka, inde, akcie }: { m: ReturnType<typeof mriezka>; otvoreny: string | null; upravy: boolean; otazka: string; inde: string; akcie: AkcieMriezky }) {
  const aktivny = (s: StlpecMriezky) => s.vyskyt.id === otvoreny
  // 5 stĺpcov sa pri 1 440 px zmestí (počítadlo 38 + 38 + 38 px), viac roluje vo vlastnom obale
  const bunka = 'w-[1%] border-t border-line px-0.5 py-[5px] text-center align-middle last:pr-2.5'
  return (
    <div className="hidden @min-[600px]:block" data-rz="mriezka-tabulka">
      {/* m-px: rámik boxu je vnútorný tieň (`ramik`) – nepriehľadný sticky stĺpec miestností by ho inak prekryl vľavo a hore */}
      <div className="m-px overflow-x-auto overscroll-x-contain rounded-[11px]">
        <table className="w-full border-separate border-spacing-0 num">
          <caption className="sr-only">{otazka}</caption>
          <thead>
            <tr>
              <th scope="col" className="sticky left-0 z-[1] min-w-[100px] rounded-tl-card bg-card pb-3.5 pl-4 pr-2 text-left align-bottom stitok-stlpca text-ink-2">
                Miestnosť
              </th>
              {m.stlpce.map((s) => (
                <th key={s.kluc} scope="col" className={cx('w-[1%] px-0.5 pb-1.5 pt-2 align-bottom font-normal last:pr-2.5', aktivny(s) && 'bg-vybrany')}>
                  <HlavickaStlpca
                    kluc={s.kluc}
                    ikona={s.dlazdica.ikona}
                    nazov={s.nazov}
                    popis={s.hlavicka}
                    vyskyt={s.vyskyt.id}
                    dlazdica={s.dlazdica.id}
                    otvoreny={aktivny(s)}
                    odobratelny={s.poradie > 0}
                    upravy={upravy}
                    onPrepni={() => akcie.prepni(s)}
                    onOdober={() => akcie.odober(s)}
                  />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {m.riadky.map((r, i) => (
              <tr key={r.kod ?? '-inde'} className="group" data-rz="riadok-mriezky" data-kod={r.kod ?? ''}>
                <th scope="row" className={cx('sticky left-0 z-[1] min-w-[100px] bg-card py-1 pl-4 pr-2 text-left align-middle font-normal transition-colors duration-150 group-hover:bg-pas', r.inde ? 'border-t border-dashed border-ramik' : 'border-t border-line')}>
                  <span className={cx('block text-[14px] font-bold leading-tight', r.inde ? 'text-ink-2' : 'text-ink')}>{r.nazov}</span>
                  {r.inde && <span className="block text-[12.5px] leading-tight text-ink-2">mimo miestností</span>}
                  {r.navrhnut && (
                    <button
                      type="button"
                      onClick={() => akcie.navrhni(r)}
                      className="relative mt-0.5 inline-flex items-center rounded text-[12.5px] font-bold text-accent-ink underline decoration-1 underline-offset-[3px] after:absolute after:-inset-x-1 after:-inset-y-2.5 after:content-[''] hover:bg-accent-soft"
                      data-rz="navrhnut"
                    >
                      Navrhnúť<span className="sr-only"> počty pre {r.nazov}</span>
                    </button>
                  )}
                </th>
                {m.stlpce.map((s) => (
                  <td key={s.kluc} className={cx(bunka, r.inde && 'border-dashed border-ramik', aktivny(s) ? 'bg-vybrany' : 'transition-colors duration-150 group-hover:bg-pas')}>
                    <Bunka
                      pocet={s.bunky[i]?.pocet ?? 0}
                      nazov={`${s.nazov} – ${r.inde ? inde : r.nazov}`}
                      kluc={`bunka:${s.kluc}:${i}`}
                      aktivny={aktivny(s)}
                      upravy={upravy}
                      stlpec={s.kluc}
                      kod={r.kod}
                      onPocet={akcie.nastavBunku}
                      prostredie={akcie.prostredie}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" className="sticky left-0 z-[1] rounded-bl-card border-t border-line bg-card pb-3 pl-4 pr-2 pt-2.5 text-left text-[13px] font-bold text-ink-2">
                Spolu
              </th>
              {m.stlpce.map((s) => (
                <td key={s.kluc} className={cx('border-t border-line px-0.5 pb-3 pt-2.5 text-center last:pr-2.5', aktivny(s) && 'bg-vybrany')}>
                  <Spolu kluc={s.kluc} kusy={s.kusy} />
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  )
}

/**
 * Karty pod 600 px boxu (ukážka 14 – 16): rad tlačidiel vecí („Zásuvky · 25“ – otvoria editor), karta miestnosti so
 * súhrnom („6 zásuviek · 2 vypínače …“ / „zatiaľ nič“ + „Navrhnúť“), rozbalená jedna s počítadlami ako v tabuľke.
 */
export function KartyMriezky({
  m,
  otvoreny,
  upravy,
  karta,
  setKarta,
  akcie,
}: {
  m: ReturnType<typeof mriezka>
  otvoreny: string | null
  upravy: boolean
  karta: string | null
  setKarta: (k: string | null) => void
  akcie: AkcieMriezky
}) {
  return (
    <div className="flex flex-col @min-[600px]:hidden" data-rz="mriezka-karty">
      {upravy && (
        <div role="group" aria-label="Nastavenie vecí" className="flex flex-wrap gap-1.5 px-3 pb-1 pt-3">
          {m.stlpce.map((s) => {
            const otv = s.vyskyt.id === otvoreny
            return (
              <button
                key={s.kluc}
                type="button"
                aria-expanded={otv}
                aria-controls={otv ? ID_EDITORA_STLPCA : undefined}
                onClick={() => akcie.prepni(s)}
                className={cx(CIP, otv ? CIP_VYBRANY : CIP_VOLNY, 'gap-1.5')}
                data-rz="vec-karty"
                data-stlpec={s.kluc}
                data-vyskyt={s.vyskyt.id}
              >
                <Icon name={ikonaDlazdice(s.dlazdica.ikona)} size={16} />
                <span className="num">
                  {s.nazov} · {s.kusy}
                </span>
              </button>
            )
          })}
        </div>
      )}
      <div className="flex flex-col gap-2 px-3 pb-3 pt-2">
        {m.riadky.map((r, i) => {
          const kluc = r.kod ?? ''
          const otv = karta === kluc
          return (
            <div key={kluc || '-inde'} className={cx('rounded-[10px] border bg-card', r.inde ? 'border-dashed border-ramik' : otv ? 'border-ramik' : 'border-line')} data-rz="karta-miestnosti" data-kod={kluc}>
              <div className="flex items-center gap-1 pr-2">
                <button
                  type="button"
                  aria-expanded={otv}
                  onClick={() => setKarta(otv ? null : kluc)}
                  className="flex min-h-14 min-w-0 flex-1 items-center gap-2.5 rounded-[10px] px-3 py-2 text-left"
                  data-rz="karta-hlavicka"
                >
                  <span className="min-w-0 flex-1">
                    <span className={cx('block font-bold leading-tight', r.inde ? 'text-ink-2' : 'text-ink')}>{r.nazov}</span>
                    <SuhrnKarty kluc={kluc} text={r.suhrn} />
                  </span>
                  <Icon name="dole" size={16} className={cx('shrink-0 text-ink-2 transition-transform duration-200', otv && 'rotate-180')} />
                </button>
                {r.navrhnut && (
                  <Button variant="secondary" size="sm" onClick={() => akcie.navrhni(r)} data-rz="navrhnut">
                    Navrhnúť<span className="sr-only"> počty pre {r.nazov}</span>
                  </Button>
                )}
              </div>
              {otv && (
                <div className="border-t border-line px-3 pb-1.5">
                  {m.stlpce.map((s) => (
                    <div key={s.kluc} className="flex min-h-[54px] items-center justify-between gap-2.5 border-t border-line first:border-t-0">
                      <span className="flex min-w-0 items-center gap-2 font-semibold text-ink">
                        <Icon name={ikonaDlazdice(s.dlazdica.ikona)} size={18} className="shrink-0 text-accent-ink" />
                        <span className="min-w-0">{s.nazov}</span>
                      </span>
                      <Bunka
                        pocet={s.bunky[i]?.pocet ?? 0}
                        nazov={`${s.nazov} – ${r.nazov}`}
                        kluc={`karta:${s.kluc}:${i}`}
                        aktivny={s.vyskyt.id === otvoreny}
                        karta
                        upravy={upravy}
                        stlpec={s.kluc}
                        kod={r.kod}
                        onPocet={akcie.nastavBunku}
                        prostredie={akcie.prostredie}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

/**
 * Editor stĺpca pod mriežkou (§5): `EditorVeci` bez „Kde a koľko“ (kusy sú v mriežke) s hlavičkou „Zásuvky ·
 * sadrokartón · 25 ks · spolu 743,57 €“, ✕ (zavrie, focus na hlavičku stĺpca) a „+ Pridať ďalšie zásuvky s iným
 * nastavením“ (nový stĺpec bez kusu, otvorí jeho editor). Prázdny stĺpec (vec bez výskytu) pracuje nad voľbami
 * s prázdnym výskytom (`virtualnyKonfig`): prvá zmena v editore ho zhmotní s tým istým id.
 */
function EditorStlpca({ s, onOdober }: { s: StlpecMriezky; onOdober: () => void }) {
  const h = useDynamicky()
  const { akcia, konfig, definicia, z, zmen, otvor, upravy } = h
  const virt = useMemo(() => (s.virtualny ? virtualnyKonfig(akcia, konfig, new Map([[s.dlazdica.id, s.vyskyt.id]])) : null), [s.virtualny, s.dlazdica.id, s.vyskyt.id, akcia, konfig])
  const virtGen = useMemo(() => (virt ? generujModul({ definicia, konfig: virt, miestnosti: z.miestnosti, vypocet: z.vypocet, zdroje: z.zdroje ?? {} }) : null), [virt, definicia, z.miestnosti, z.vypocet, z.zdroje])
  const hodnota = useMemo<HodnotaDynamicka>(() => (virt && virtGen ? { ...h, konfig: virt, gen: virtGen, z: { ...h.z, konfig: virt } } : h), [h, virt, virtGen])
  const spoluRef = useZvyraznenie<HTMLSpanElement>(`es:${s.kluc}`, s.spolu)
  const vysledok = hodnota.gen.vyskyty[s.vyskyt.id]
  const vyskyt = hodnota.konfig.dlazdice[s.dlazdica.id]?.vyskyty.find((v) => v.id === s.vyskyt.id) ?? s.vyskyt
  const dl = s.dlazdica

  const zavri = () => {
    flushSync(() => otvor(null))
    const ciel = viditelnyPrvok(selHlavickyStlpca(s.kluc)) ?? viditelnyPrvok(`[data-rz="vec-karty"][data-stlpec="${CSS.escape(s.kluc)}"]`)
    ciel?.focus({ preventScroll: true })
  }
  const pridajStlpec = () => {
    const p = pridajVyskyt(akcia, virt ?? konfig, dl.id)
    if (!p.vyskyt) return
    const vyskyty = p.konfig.dlazdice[dl.id]?.vyskyty ?? []
    const nazov = nazvyStlpcov(p.konfig, dl, vyskyty).at(-1)?.nazov ?? dl.nazov
    flushSync(() => {
      if (zmen(p.konfig, { oznam: `Nový stĺpec: ${nazov} – vyberte nastavenie a zadajte kusy v mriežke` }) && p.vyskyt) otvor(p.vyskyt)
    })
    const nadpis = document.getElementById(`${ID_EDITORA_STLPCA}-n`)
    nadpis?.focus({ preventScroll: true })
    nadpis?.scrollIntoView({ block: 'nearest' })
  }

  if (!vysledok) return null
  return (
    <PrekrytieDynamicky hodnota={hodnota}>
      <section id={ID_EDITORA_STLPCA} aria-labelledby={`${ID_EDITORA_STLPCA}-n`} className="flex scroll-mt-3 flex-col gap-3 rounded-card bg-card p-4 ramik-vybrany max-md:p-3" data-rz="editor-stlpca" data-stlpec={s.kluc} data-vyskyt={s.vyskyt.id}>
        <div className="flex items-start gap-3">
          <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent text-na-akcente">
            <Icon name={ikonaDlazdice(dl.ikona)} size={24} />
          </span>
          <div className="min-w-0 flex-1 pt-0.5">
            <h3 id={`${ID_EDITORA_STLPCA}-n`} tabIndex={-1} className="text-[17px] font-extrabold leading-tight text-ink outline-none" data-rz="nazov-stlpca">
              {s.nazov}
            </h3>
            <span ref={spoluRef} className="-mx-1 mt-0.5 block w-fit rounded-md px-1 text-[13px] text-ink-2 num" data-rz="spolu-stlpca-editor">
              {s.spolu}
            </span>
          </div>
          <button type="button" onClick={zavri} aria-label={`Zavrieť nastavenie: ${s.nazov}`} title="Zavrieť" className="grid size-11 shrink-0 place-items-center rounded-xl bg-card text-ink-2 ramik-pola transition-colors duration-150 hover:text-ink" data-rz="zavriet-editor">
            <Icon name="zavriet" size={16} />
          </button>
        </div>
        <div className="flex flex-col gap-3 border-t border-line pt-3" data-rz="editor-vyskytu">
          <EditorVeci dl={dl} vyskyt={vyskyt} vysledok={vysledok} />
        </div>
        {upravy && (dl.opakovanie || s.poradie > 0) && (
          <div className="flex flex-wrap items-center gap-2">
            {dl.opakovanie && (
              <Button variant="pridat" size="sm" className="max-md:whitespace-normal max-md:text-left" onClick={pridajStlpec} data-rz="pridat-stlpec">
                <Icon name="plus" size={16} />
                Pridať {dl.opakovanie.pridatText}
              </Button>
            )}
            {/* ďalší stĺpec sa dá odobrať aj tu – na mobile hlavičky stĺpcov s ✕ nie sú */}
            {s.poradie > 0 && (
              <Button variant="quiet" size="sm" onClick={onOdober} data-rz="odobrat-stlpec-editor">
                <Icon name="zavriet" size={16} />
                Odobrať tento stĺpec
              </Button>
            )}
          </div>
        )}
      </section>
    </PrekrytieDynamicky>
  )
}
