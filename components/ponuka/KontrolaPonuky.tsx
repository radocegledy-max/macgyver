'use client'

import Link from 'next/link'
import { useRef, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/Button'
import { Chip } from '@/components/ui/Chip'
import { Icon } from '@/components/ui/Icon'
import { NADPIS_CASTI } from '@/components/ui/Nadpisy'
import { adresaFirmyVSprave } from '@/lib/pohlady/sprava'
import { oznacenieKonfiguratora, type Brzda, type CielBrzdy, type NalezHlavicky } from '@/lib/pohlady/ponuka'

/** Text opravného činu podľa toho, kam vedie (Doplniť = chýba cena alebo množstvo). */
const TEXT_OPRAVY: Record<CielBrzdy, string> = {
  upozornenie: 'Doplniť',
  polozka: 'Skontrolovať',
  splatky: 'Upraviť splátky',
  prirazka: 'Zmeniť prirážku',
  modul: 'Otvoriť',
}

/** Rola bez úprav (Čitateľ) nič nedoplní – skok na chýbajúcu cenu / množstvo iba ukáže (kolo k19 C8). */
const textOpravy = (ciel: CielBrzdy, upravy: boolean): string => (ciel === 'upozornenie' && !upravy ? 'Ukázať' : TEXT_OPRAVY[ciel])

/** Koľko nálezov ukázať, kým používateľ nerozbalí všetky (pri 7 a viac). */
const NALEZOV_SKRATENE = 5

/** Riadok nálezu so skokom: celý riadok je čin (cieľ ≥ 44 px), pri prejdení myšou tichá plocha; obrys focusu dnu (box orezáva). */
const RIADOK = 'flex w-full gap-3 px-5 py-3 text-left transition-colors duration-150 hover:bg-pas focus-visible:-outline-offset-2'

/**
 * Súvislosť medzi konfigurátormi po miestnostiach (kolo k16 – podlaha 05 bez pokládky v 01, pokládka bez podlahy):
 * neblokuje, celý riadok je odkaz do konfigurátora, kde sa rieši.
 */
export type NalezSuvislosti = { kluc: string; text: string; oznacenie: string; href: string }

/**
 * Tichý bod s činom bez dialógu (kolo k24 a-A1): miestnosti rovnakého druhu bez vecí prvej miestnosti toho druhu
 * („03 Zdravotechnika: Kúpeľňa 2 a WC 2 nemajú to, čo Kúpeľňa a WC: …“ · „Pridať to isté aj do miestností …“) – neblokuje
 * „Ponuka je pripravená“ (či má „kompletná“ kúpeľňa ísť do každej kúpeľne, je otázka pre zadávateľa).
 */
export type NalezDruhu = { kluc: string; oznacenie: string; text: string; cin: string }

export type KontrolaPonukyProps = {
  brzdy: readonly Brzda[]
  hlavicka: readonly NalezHlavicky[]
  /** súvislosti prepojenia (kolo k16); vynechané = žiadne */
  suvislosti?: readonly NalezSuvislosti[]
  /** rola smie meniť zákazku (údaje klienta) */
  upravy: boolean
  /** Admin – údaje firmy dopĺňa v Správe */
  admin: boolean
  /** firma zákazky (odkaz „Doplniť v Správe“ vedie na jej úpravu) */
  firmaId: string
  onBrzda: (b: Brzda) => void
  /** úprava klienta s focusom na chýbajúcom poli (IČ DPH = s rozbalenými firemnými údajmi) */
  onKlient: (pole: 'meno' | 'adresa' | 'icDph') => void
  /**
   * čin nálezu bez dialógu (kolo k23): „Zapnúť“ prenesenie daňovej povinnosti, „Načítať všetky“ ceny z cenníka – jedna
   * zmena s Vrátiť; vynechané = nálezy bez činu
   */
  onCin?: (kluc: 'prenesenie' | 'ceny') => void
  /** miestnosti rovnakého druhu bez vecí (kolo k24 a-A1) – tiché body s činom; vynechané = žiadne */
  druhy?: readonly NalezDruhu[]
  /** čin bodu `druhy` – jedna zmena s Vrátiť */
  onDruh?: (kluc: string) => void
}

type Skok = { druh: 'tlacidlo'; onClick: () => void } | { druh: 'odkaz'; href: string }

/**
 * Riadok nálezu: bodka upozornenia, čo chýba a pod tým akcentom čin („Doplniť →“). So skokom je celý riadok tlačidlo
 * alebo odkaz – prístupný názov = čin (`cin`, napr. „Doplniť – 01 Stavba – práca“) a text nálezu; bez skoku (rola,
 * ktorá ho opraviť nemôže) iba text.
 */
function Nalez({ kluc, children, cin, popisCinu, skok }: { kluc: string; children: ReactNode; cin: string; popisCinu: string; skok: Skok | null }) {
  const obsah = (
    <>
      <span aria-hidden="true" className="mt-[7px] size-2 shrink-0 rounded-full bg-warn" />
      <span className="min-w-0 flex-1">
        {skok && <span className="sr-only">{popisCinu} – </span>}
        <span className="block text-[14px] font-medium leading-snug text-ink">{children}</span>
        {skok && (
          <span aria-hidden="true" className="mt-1 flex items-center gap-1 text-[13px] font-extrabold text-accent-ink">
            {cin}
            <Icon name="sipkaVpravo" size={14} strokeWidth={2.4} />
          </span>
        )}
      </span>
    </>
  )
  return (
    <li data-nalez={kluc} className="border-t border-line-2 first:border-t-0">
      {skok?.druh === 'odkaz' ? (
        <Link href={skok.href} className={RIADOK}>
          {obsah}
        </Link>
      ) : skok ? (
        <button type="button" onClick={skok.onClick} className={RIADOK}>
          {obsah}
        </button>
      ) : (
        <div className="flex gap-3 px-5 py-3">{obsah}</div>
      )}
    </li>
  )
}

/**
 * Bod cien v paneli Agent na obrazovke Ponuka (kolo k23 R7, fáza C): tá istá veta a ten istý čin ako bod Kontroly pred
 * odoslaním („1 položka má v cenníku inú cenu (+136,80 €).“ · Načítať všetky); oznam s Vrátiť je vo výsledku panela.
 * Iba rozpracovaná verzia s úpravami (bod inak nevznikne).
 */
export function BodCienVPaneli({ nalez, onCin }: { nalez: NalezHlavicky; onCin: () => void }) {
  return (
    <section className="mt-6" aria-labelledby="rz-ceny-zakazky" data-rz="agent-bod-cien">
      <h3 id="rz-ceny-zakazky" className="stitok-stlpca text-ink-2">
        Ceny v zákazke
      </h3>
      <ul className="mt-1.5 overflow-hidden rounded-card border border-line">
        <li data-nalez={nalez.kluc} className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1.5 px-3.5 py-2 text-[14px]">
          <span aria-hidden="true" className="grid size-6 shrink-0 place-items-center rounded-full bg-warn-soft text-xs font-extrabold text-warn-ink">
            !
          </span>
          <span className="min-w-0 flex-1 basis-40">{nalez.text}</span>
          <Button variant="secondary" size="sm" data-rz="agent-nacitat-ceny" onClick={onCin}>
            {nalez.cin}
          </Button>
        </li>
      </ul>
    </section>
  )
}

/**
 * Box **Kontrola pred odoslaním** (Vzhľad B §4.5, stĺpec vpravo od tabuľky ponuky): nadpis s počtom nálezov a pod ním
 * nálezy ako riadky – bodka upozornenia, čo chýba, a celý riadok je skok, ktorý to opraví: položky bez ceny / množstva a iné
 * upozornenia enginu → skok do konfigurátora na položku (`lib/konfigurator/skoky`), súčet splátok → platobné
 * podmienky v Textoch ponuky, prirážka pod minimom → dialóg prirážky, chýbajúci klient / adresa → dialóg údajov
 * klienta (Admin a Rozpočtár), údaje firmy a logo → Správa · Firmy a ponuka, úprava firmy zákazky (Admin; ostatným veta), prenesenie daňovej
 * povinnosti bez platne overeného IČ DPH klienta (kolo k9, neblokuje) → úprava klienta s rozbalenými firemnými údajmi
 * a focusom na IČ DPH (Admin a Rozpočtár). Všetko v poriadku = zelený riadok „Ponuka je pripravená.“ Rola bez úprav
 * (Čitateľ): „Na doplnenie:“ a skok na chýbajúcu cenu / množstvo „Ukázať“ (kolo k19 C8).
 */
export function KontrolaPonuky({ brzdy, hlavicka: vsetkyHlavicky, suvislosti = [], upravy, admin, firmaId, onBrzda, onKlient, onCin, druhy = [], onDruh }: KontrolaPonukyProps) {
  // tiché body (kolo k23 a-B9 – prenesenie daňovej povinnosti) sa nerátajú a nebrzdia „Ponuka je pripravená.“
  const hlavicka = vsetkyHlavicky.filter((n) => !n.tichy)
  const tiche = vsetkyHlavicky.filter((n) => n.tichy)
  const pocet = brzdy.length + hlavicka.length + suvislosti.length
  const pripravena = pocet === 0
  // dlhý zoznam (úzky stĺpec vedľa krátkej tabuľky) – prvých 5 nálezov a „Zobraziť všetky (N)“
  const [vsetky, setVsetky] = useState(false)
  const skratene = !vsetky && pocet > NALEZOV_SKRATENE + 1
  const zoznam = useRef<HTMLUListElement>(null)
  /** rozbalí všetky nálezy a focus dá na prvý doteraz skrytý (tlačidlo zmizne) */
  const rozbal = () => {
    setVsetky(true)
    requestAnimationFrame(() => {
      const prvy = zoznam.current?.children[NALEZOV_SKRATENE]?.querySelector<HTMLElement>('a, button')
      ;(prvy ?? zoznam.current)?.focus()
    })
  }
  return (
    <section aria-labelledby="kontrola-ponuky" data-rz="kontrola-ponuky" data-stav={pripravena ? 'pripravena' : 'nalezy'} className="overflow-hidden rounded-card border border-line bg-card">
      <div className="flex items-center justify-between gap-3 px-5 pb-1 pt-4">
        <h2 id="kontrola-ponuky" className={NADPIS_CASTI}>
          Kontrola pred odoslaním
        </h2>
        {!pripravena && (
          <Chip tone="upozornenie" className="num">
            {pocet}
          </Chip>
        )}
      </div>
      {pripravena ? (
        <div className="px-5 pb-4 pt-2">
          <p className="flex items-center gap-2.5 rounded-xl bg-profit-soft px-3.5 py-3 text-[14px] font-bold text-profit">
            <span aria-hidden="true" className="grid size-6 shrink-0 place-items-center rounded-full bg-profit text-card">
              <Icon name="fajka" size={13} strokeWidth={3.2} />
            </span>
            Ponuka je pripravená.
          </p>
        </div>
      ) : (
        <>
          <p className="px-5 text-[13px] font-medium text-ink-2">{upravy ? 'Pred odoslaním doplňte:' : 'Na doplnenie:'}</p>
          <ul ref={zoznam} tabIndex={-1} className="mt-2 border-t border-line-2 pb-1 focus:outline-none" aria-label="Čo pred odoslaním chýba">
            {[
              ...hlavicka.map((n) => {
              const klient = n.kluc === 'klient'
              const icDph = n.kluc === 'icDph'
              // „N položiek má v cenníku inú cenu · Načítať všetky“ (kolo k23 R7)
              if (n.kluc === 'ceny' || n.kluc === 'prenesenie') {
                const kluc = n.kluc
                return (
                  <Nalez key={kluc} kluc={kluc} skok={upravy && onCin ? { druh: 'tlacidlo', onClick: () => onCin(kluc) } : null} cin={n.cin ?? ''} popisCinu={n.cin ?? ''}>
                    {n.text}
                  </Nalez>
                )
              }
              const skok: Skok | null =
                n.kluc === 'firma'
                  ? admin
                    ? { druh: 'odkaz', href: adresaFirmyVSprave(firmaId) }
                    : null
                  : upravy
                    ? { druh: 'tlacidlo', onClick: () => onKlient(icDph ? 'icDph' : klient ? 'meno' : 'adresa') }
                    : null
              const firma = n.kluc === 'firma'
              const cin = firma ? 'Doplniť v Správe' : icDph ? (n.cin ?? 'Doplniť IČ DPH') : 'Doplniť'
              return (
                <Nalez
                  key={n.kluc}
                  kluc={n.kluc}
                  skok={skok}
                  cin={cin}
                  popisCinu={firma || icDph ? cin : `Doplniť ${klient ? 'meno klienta' : 'adresu klienta'}`}
                >
                  {n.text}
                  {firma && (admin ? '.' : ` – doplní ${n.text.startsWith('Chýba logo') ? 'ho' : 'ich'} administrátor v Správe.`)}
                </Nalez>
              )
            }),
              ...brzdy.map((b) => (
              <Nalez
                key={b.kod}
                kluc={b.kod}
                // „Zmeniť prirážku“ a „Upraviť splátky“ menia ponuku – iba s úpravami; skok do konfigurátora aj na čítanie
                skok={upravy || b.ciel === 'upozornenie' || b.ciel === 'polozka' || b.ciel === 'modul' ? { druh: 'tlacidlo', onClick: () => onBrzda(b) } : null}
                cin={textOpravy(b.ciel, upravy)}
                popisCinu={textOpravy(b.ciel, upravy)}
              >
                <span className="font-bold">{oznacenieKonfiguratora(b)}:</span> {b.text}
              </Nalez>
            )),
              ...suvislosti.map((x) => (
                <Nalez key={x.kluc} kluc={x.kluc} skok={{ druh: 'odkaz', href: x.href }} cin="Otvoriť" popisCinu={`Otvoriť – ${x.oznacenie}`}>
                  <span className="font-bold">{x.oznacenie}:</span> {x.text}
                </Nalez>
              )),
            ].slice(0, skratene ? NALEZOV_SKRATENE : undefined)}
          </ul>
          {skratene && (
            <div className="border-t border-line-2 px-3 py-1.5">
              <Button variant="quiet" size="sm" aria-expanded={false} data-rz="vsetky-nalezy" onClick={rozbal}>
                {`Zobraziť všetky (${pocet})`}
              </Button>
            </div>
          )}
        </>
      )}
      {/* tichý bod (kolo k23 a-B9): bez bodky upozornenia, čin vedľa vety – iba s úpravami */}
      {upravy && tiche.length + druhy.length > 0 && (
        <ul className="border-t border-line-2" aria-label="Odporúčanie pred odoslaním">
          {tiche.map(({ kluc, text, cin }) => (
            <li key={kluc} data-nalez={kluc} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-5 py-3 text-[13px] font-medium text-ink-2">
              <span className="min-w-0 flex-1 basis-48">{text}</span>
              {onCin && (kluc === 'prenesenie' || kluc === 'ceny') && (
                <Button variant="secondary" size="sm" data-rz={`cin-${kluc}`} onClick={() => onCin(kluc)}>
                  {cin}
                </Button>
              )}
            </li>
          ))}
          {druhy.map((x) => (
            <li key={x.kluc} data-nalez={x.kluc} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-line-2 px-5 py-3 text-[13px] font-medium text-ink-2 first:border-t-0">
              <span className="min-w-0 flex-1 basis-48">
                <span className="font-bold text-ink">{x.oznacenie}:</span> {x.text}
              </span>
              {onDruh && (
                <Button variant="secondary" size="sm" data-rz="cin-druh" onClick={() => onDruh(x.kluc)} className="py-1.5">
                  {x.cin}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
