'use client'

import { Button } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { nadpisNavrhovCien, suhrnBezNavrhu } from '@/lib/asistent/pohlad'
import { useSkokNaCiel } from '@/components/modul/useSkokNaCiel'
import { useAsistent } from './AsistentKontext'

/**
 * Návrhy cien pre položky bez ceny (Main:783–802): položka, nákup / MJ so zdrojom („35,00 €/ks – priemer zo 6 zákaziek
 * za 12 mesiacov“) ako riadky v boxe, Prijať / Zamietnuť / Ukázať položku (otvorí jej sekciu a riadok) a „Prijať všetky“ (jedno Späť). Ceny sú iba zo zdroja (katalóg,
 * história zákaziek); bez zdroja riadok vecne povie, že cena sa nenavrhla (PROMPT 3.11 – zástupné texty už neplatia).
 * Prijatý návrh sa zapíše až po Prijať; ten istý návrh ukazuje aj duchový riadok v mriežke. Bez práva meniť (Len na
 * čítanie, odoslaná alebo staršia verzia) zoznam ostane, ale bez akcií na zápis (iba „Ukázať riadok“).
 */
export function PriceSuggestions() {
  const { navrhyCien, upravy, hladanieCien, chybaCien, prijmiCenu, zamietniCenu, prijmiVsetkyCeny, modalny, zavri } = useAsistent()
  // pôvodná položka dynamického konfigurátora → tabuľkový pohľad, klasický konfigurátor → riadok skladania (§6.5)
  const skocNaCiel = useSkokNaCiel()
  const niektoryPrijatelny = navrhyCien.some((r) => r.stav === 'navrh' && r.prijatelny)
  const ukaz = (id: string) => {
    // pod 768 px panel prekrýva celý konfigurátor – riadok by nebolo vidno
    if (modalny) zavri({ fokus: false })
    skocNaCiel(id)
  }

  // kolo k19 (B7): riadky bez navrhnutej ceny („— €/ks“ so sivým Prijať) sú jedna tichá veta pod návrhmi
  const sNavrhom = navrhyCien.filter((r) => r.stav === 'navrh')
  const suhrn = suhrnBezNavrhu(navrhyCien)

  // prázdna časť sa neukáže (pokojný panel) – živá oblasť stavu hľadania ostáva, aby čítačka oznámila „Hľadám…“
  if (navrhyCien.length === 0 && !hladanieCien && !chybaCien) return <div role="status" data-rz="ceny-stav" />
  return (
    <section className="mt-6" aria-labelledby="rz-a2">
      <div className="flex items-center justify-between gap-2">
        <h3 id="rz-a2" className="stitok-stlpca text-ink-2">
          {nadpisNavrhovCien(navrhyCien.length)}
        </h3>
        {navrhyCien.length > 0 && upravy && (
          <Button variant="quiet" size="tight" onClick={prijmiVsetkyCeny} disabled={!niektoryPrijatelny}>
            Prijať všetky
          </Button>
        )}
      </div>
      <div role="status" data-rz="ceny-stav">
        {hladanieCien && <p className="mt-1 text-[13px] text-ink-2">{hladanieCien}</p>}
        {chybaCien && <p className="mt-1 rounded-xl bg-warn-soft px-3 py-2 text-[13px] font-semibold text-warn-ink">{chybaCien}</p>}
      </div>
      <ul className={cx('mt-1.5', sNavrhom.length > 0 && 'overflow-hidden rounded-card border border-line')}>
        {sNavrhom.map((r) => (
          <li key={r.polozkaId} data-navrh-ceny={r.polozkaId} data-stav={r.stav} className="border-t border-line-2 px-3.5 py-2.5 first:border-t-0">
            <p id={`rz-cena-${r.polozkaId}`} className="text-[15px] font-bold leading-5">
              {r.nazov}
            </p>
            <p className="mt-0.5 text-[13px] num">
              <span className="font-bold">{r.cena}</span> <span className="text-ink-2">– {r.preco}</span>
            </p>
            <div className="mt-1.5 flex gap-2">
              {upravy && (
                <>
                  <Button variant="secondary" size="sm" onClick={() => r.navrhId && prijmiCenu(r.navrhId)} disabled={!r.prijatelny} aria-describedby={`rz-cena-${r.polozkaId}`}>
                    Prijať
                  </Button>
                  <Button variant="quiet" size="sm" onClick={() => zamietniCenu(r.polozkaId, r.navrhId)} aria-describedby={`rz-cena-${r.polozkaId}`}>
                    Zamietnuť
                  </Button>
                </>
              )}
              <Button variant="link" size="tight" onClick={() => ukaz(r.polozkaId)} aria-describedby={`rz-cena-${r.polozkaId}`} className="ml-auto">
                Ukázať položku
              </Button>
            </div>
          </li>
        ))}
      </ul>
      {suhrn.map((s) => (
        <p key={s.stav} data-rz="ceny-bez-navrhu" data-stav={s.stav} className="mt-1.5 text-[13px] text-ink-2 num">
          {s.text}
        </p>
      ))}
    </section>
  )
}
