'use client'

import { nadpisNavrhovCien } from '@/lib/asistent/pohlad'
import { useKonfigurator } from '@/components/modul/KonfiguratorKontext'
import { useAsistent } from './AsistentKontext'

/**
 * Návrhy cien pre položky bez ceny (Main:783–802): položka, nákup / MJ so zdrojom („35,00 €/ks – priemer zo 6 zákaziek
 * za 12 mesiacov“), Prijať / Zamietnuť / Ukázať riadok a „Prijať všetky“ (jedno Späť). Ceny sú iba zo zdroja (katalóg,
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

  return (
    <section className="mt-7" aria-labelledby="rz-a2">
      <div className="flex items-center justify-between gap-2">
        <h3 id="rz-a2" className="text-[13px] font-semibold text-ink-2">
          {nadpisNavrhovCien(navrhyCien.length)}
        </h3>
        {navrhyCien.length > 0 && upravy && (
          <button
            type="button"
            onClick={prijmiVsetkyCeny}
            disabled={!niektoryPrijatelny}
            className="h-11 rounded-xl px-2 text-sm font-semibold text-(--g-ink) disabled:cursor-default disabled:opacity-50"
          >
            Prijať všetky
          </button>
        )}
      </div>
      <div role="status" data-rz="ceny-stav">
        {hladanieCien && <p className="mt-1 text-[13px] text-ink-2">{hladanieCien}</p>}
        {chybaCien && <p className="mt-1 rounded-xl bg-warn-soft px-3 py-2 text-[13px] font-medium text-warn-ink">{chybaCien}</p>}
      </div>
      {navrhyCien.length === 0 && <p className="mt-1 text-sm text-ink-2">Žiadne návrhy.</p>}
      <ul className="mt-1 flex flex-col gap-2">
        {navrhyCien.map((r) => (
          <li key={r.polozkaId} data-navrh-ceny={r.polozkaId} data-stav={r.stav} className="rounded-2xl bg-card-2 p-3">
            <p id={`rz-cena-${r.polozkaId}`} className="text-sm font-semibold">
              {r.nazov}
            </p>
            <p className="mt-0.5 text-sm num">
              <span className="font-semibold">{r.cena}</span> <span className="text-ink-2">– {r.preco}</span>
            </p>
            <div className="mt-2 flex gap-2">
              {upravy && (
                <>
                  <button
                    type="button"
                    onClick={() => r.navrhId && prijmiCenu(r.navrhId)}
                    disabled={!r.prijatelny}
                    aria-describedby={`rz-cena-${r.polozkaId}`}
                    className="h-11 rounded-xl bg-ink px-4 text-sm font-semibold text-bg disabled:cursor-default disabled:opacity-50"
                  >
                    Prijať
                  </button>
                  <button
                    type="button"
                    onClick={() => zamietniCenu(r.polozkaId, r.navrhId)}
                    aria-describedby={`rz-cena-${r.polozkaId}`}
                    className="h-11 rounded-xl bg-card px-4 text-sm font-semibold"
                  >
                    Zamietnuť
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => ukaz(r.polozkaId)}
                aria-describedby={`rz-cena-${r.polozkaId}`}
                className="ml-auto h-11 rounded-xl px-2 text-sm font-semibold text-(--g-ink)"
              >
                Ukázať riadok
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
