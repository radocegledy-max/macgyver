'use client'

import Link from 'next/link'
import { Icon } from '@/components/ui/Icon'
import { trasaSpravy } from '@/lib/pohlady/sprava'
import { oznacenieKonfiguratora, type Brzda, type CielBrzdy, type NalezHlavicky } from '@/lib/pohlady/ponuka'

/** Text opravného činu podľa toho, kam vedie (Doplniť = chýba cena alebo množstvo). */
const TEXT_OPRAVY: Record<CielBrzdy, string> = {
  upozornenie: 'Doplniť',
  polozka: 'Skontrolovať',
  splatky: 'Upraviť splátky',
  prirazka: 'Zmeniť prirážku',
  modul: 'Otvoriť',
}

const CIN = 'ml-auto inline-flex min-h-11 shrink-0 items-center rounded-xl px-2 text-sm font-semibold text-warn-ink underline underline-offset-2 hover:bg-card/60'

export type KontrolaPonukyProps = {
  brzdy: readonly Brzda[]
  hlavicka: readonly NalezHlavicky[]
  /** rola smie meniť zákazku (údaje klienta) */
  upravy: boolean
  /** Admin – údaje firmy dopĺňa v Správe */
  admin: boolean
  onBrzda: (b: Brzda) => void
  onKlient: (pole: 'meno' | 'adresa') => void
}

/**
 * Kontrola pred odoslaním (Koncept 3 §4.5) – jeden blok: zelené „Ponuka je pripravená.“, alebo zoznam toho, čo chýba,
 * a pri každom bode čin, ktorý ho opraví: položky bez ceny / množstva a iné upozornenia enginu → skok do konfigurátora
 * na položku (`lib/konfigurator/skoky`), súčet splátok → platobné podmienky v Textoch ponuky, prirážka pod minimom →
 * dialóg prirážky, chýbajúci klient / adresa → dialóg údajov klienta (Admin a Rozpočtár), údaje firmy a logo → Správa ·
 * Firma a ponuka (Admin; ostatným veta). Doterajšie kontroly obrazovky Ponuka ostali všetky.
 */
export function KontrolaPonuky({ brzdy, hlavicka, upravy, admin, onBrzda, onKlient }: KontrolaPonukyProps) {
  const pripravena = brzdy.length === 0 && hlavicka.length === 0
  return (
    <section aria-labelledby="kontrola-ponuky" data-rz="kontrola-ponuky" data-stav={pripravena ? 'pripravena' : 'nalezy'} className="mt-6">
      <h2 id="kontrola-ponuky" className="sr-only">
        Kontrola pred odoslaním
      </h2>
      {pripravena ? (
        <p className="flex items-center gap-2 rounded-xl bg-profit-soft px-4 py-3.5 text-[15px] font-semibold text-profit">
          <Icon name="fajka" size={18} strokeWidth={2.4} />
          Ponuka je pripravená.
        </p>
      ) : (
        <div className="rounded-xl bg-warn-soft px-4 py-3 text-[15px] text-warn-ink">
          <p className="font-semibold">Pred odoslaním doplňte:</p>
          <ul className="mt-1" aria-label="Čo pred odoslaním chýba">
            {hlavicka.map((n) => (
              <li key={n.kluc} data-nalez={n.kluc} className="flex flex-wrap items-center gap-x-3 border-t border-warn-ink/15 py-1 first:border-t-0">
                <span className="min-w-0 flex-[1_1_220px] py-2">
                  {n.text}
                  {n.kluc === 'firma' && (admin ? '.' : ` – doplní ${n.text.startsWith('Chýba logo') ? 'ho' : 'ich'} administrátor v Správe.`)}
                </span>
                {n.kluc === 'firma'
                  ? admin && (
                      <Link href={trasaSpravy('firma')} className={CIN}>
                        Doplniť v Správe<span className="sr-only"> – údaje firmy a logo</span>
                      </Link>
                    )
                  : upravy && (
                      <button type="button" className={CIN} onClick={() => onKlient(n.kluc === 'klient' ? 'meno' : 'adresa')}>
                        Doplniť<span className="sr-only"> {n.kluc === 'klient' ? 'meno klienta' : 'adresu klienta'}</span>
                      </button>
                    )}
              </li>
            ))}
            {brzdy.map((b) => (
              <li key={b.kod} data-nalez={b.kod} className="flex flex-wrap items-center gap-x-3 border-t border-warn-ink/15 py-1 first:border-t-0">
                <span className="min-w-0 flex-[1_1_220px] py-2">
                  <span className="font-semibold">{oznacenieKonfiguratora(b)}:</span> {b.text}
                </span>
                {/* „Zmeniť prirážku“ a „Upraviť splátky“ menia ponuku – iba s úpravami; skok do konfigurátora aj na čítanie */}
                {(upravy || b.ciel === 'upozornenie' || b.ciel === 'polozka' || b.ciel === 'modul') && (
                  <button type="button" className={CIN} onClick={() => onBrzda(b)} aria-label={`${TEXT_OPRAVY[b.ciel]} – ${b.nazov}: ${b.text}`}>
                    {TEXT_OPRAVY[b.ciel]}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
