'use client'

import { Button } from '@/components/ui/Button'
import { nadpisNavrhovCien } from '@/lib/asistent/pohlad'
import { useKonfigurator } from '@/components/modul/KonfiguratorKontext'
import { useAsistent } from './AsistentKontext'

/**
 * Návrhy cien pre položky bez ceny (Main:783–802): položka, nákup / MJ so zdrojom („35,00 €/ks – priemer zo 6 zákaziek
 * za 12 mesiacov“), Prijať / Zamietnuť / Ukázať položku (otvorí jej krok a kartu) a „Prijať všetky“ (jedno Späť). Ceny sú iba zo zdroja (katalóg,
 * história zákaziek); bez zdroja riadok vecne povie, že cena sa nenavrhla (PROMPT 3.11 – zástupné texty už neplatia).
 * Prijatý návrh sa zapíše až po Prijať; ten istý návrh ukazuje aj duchový riadok v mriežke. Bez práva meniť (Len na
 * čítanie, odoslaná alebo staršia verzia) zoznam ostane, ale bez akcií na zápis (iba „Ukázať riadok“).
 */
export function PriceSuggestions() {
  const { navrhyCien, upravy, hladanieCien, chybaCien, prijmiCenu, zamietniCenu, prijmiVsetkyCeny, modalny, zavri } = useAsistent()
  const { skocNaPolozku } = useKonfigurator()
  const niektoryPrijatelny = navrhyCien.some((r) => r.stav === 'navrh' && r.prijatelny)
  const ukaz = (id: string) => {
    // pod 768 px panel prekrýva celý konfigurátor – riadok by nebolo vidno
    if (modalny) zavri({ fokus: false })
    skocNaPolozku(id)
  }

  // prázdna časť sa neukáže (pokojný panel) – živá oblasť stavu hľadania ostáva, aby čítačka oznámila „Hľadám…“
  if (navrhyCien.length === 0 && !hladanieCien && !chybaCien) return <div role="status" data-rz="ceny-stav" />
  return (
    <section className="mt-7" aria-labelledby="rz-a2">
      <div className="flex items-center justify-between gap-2">
        <h3 id="rz-a2" className="text-sm font-semibold text-ink-2">
          {nadpisNavrhovCien(navrhyCien.length)}
        </h3>
        {navrhyCien.length > 0 && upravy && (
          <Button variant="quiet" size="tight" onClick={prijmiVsetkyCeny} disabled={!niektoryPrijatelny}>
            Prijať všetky
          </Button>
        )}
      </div>
      <div role="status" data-rz="ceny-stav">
        {hladanieCien && <p className="mt-1 text-sm text-ink-2">{hladanieCien}</p>}
        {chybaCien && <p className="mt-1 rounded-xl bg-warn-soft px-3 py-2 text-sm font-medium text-warn-ink">{chybaCien}</p>}
      </div>
      <ul className="mt-1 flex flex-col gap-2">
        {navrhyCien.map((r) => (
          <li key={r.polozkaId} data-navrh-ceny={r.polozkaId} data-stav={r.stav} className="rounded-xl bg-card p-3 ramik">
            <p id={`rz-cena-${r.polozkaId}`} className="text-sm font-semibold">
              {r.nazov}
            </p>
            <p className="mt-0.5 text-sm num">
              <span className="font-semibold">{r.cena}</span> <span className="text-ink-2">– {r.preco}</span>
            </p>
            <div className="mt-2 flex gap-2">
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
    </section>
  )
}
