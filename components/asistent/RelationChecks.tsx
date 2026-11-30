'use client'

import { useRef } from 'react'
import { Button, ButtonLink } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { textVlastnejPolozky } from '@/lib/agent/vlastna-polozka'
import { textPraceSuvislosti } from '@/lib/asistent/pohlad'
import { useAsistent } from './AsistentKontext'

/** Kruh stavu (Main:1836): ✓ splnené, ! chýba. Tmavý text na jantárovej aj v tmavom režime (rozbor §3.10). */
const ikona = (ok: boolean) =>
  cx('grid size-6 shrink-0 place-items-center rounded-full text-xs font-extrabold', ok ? 'bg-profit-soft text-profit' : 'bg-warn-soft text-warn-ink')

/**
 * Kontrola súvislostí (Main:804–815): pravidlá v kóde (`lib/ai/suvislosti.ts` – v Stavbe stierkovanie → penetrácia,
 * obklad → špárovanie a silikón, dlažba → nivelácia, sprcha → hydroizolácia; pravidlá ďalších modulov) – fungujú bez AI.
 * „Pridať položku“ pridá chýbajúcu položku bez množstva, MJ a ceny na koniec sekcie (jedna dávka, jedno Späť), sekcia sa
 * otvorí a riadok sa zvýrazní (Main:1710–1717). Chýbajúca položka, ktorá patrí do iného konfigurátora (dvere →
 * osadenie v Stavbe – práca), tlačidlo nemá – tichá poznámka pod textom povie, kam ju doplniť.
 *
 * V dynamickom konfigurátore (kolo k12): keď na chýbajúcu vec je v konfigurátore práca, ktorej zapnutie ju naozaj
 * pridá, riadok ponúkne „Pridať prácu“ a pod textom povie, ktorá to bude („Práca: Silikónovanie (Obklady)“). Klik ju
 * zapne ako klik na dlaždicu (veta s Vrátiť je vo výsledku panela), riadok sa sám zmení na splnený a focus ostane pri
 * ňom (tlačidlo zmizlo).
 *
 * Kolo k16 (prepojenie 05 Podlaha na pokládku v 01): pod pravidlami riadky po miestnostiach – podlaha bez pokládky
 * s odkazom „Otvoriť Stavbu – práca“ (krok podláh) a pokládka bez podlahy s tlačidlom pásu návrhu („Laminát do tých
 * istých miestností“ – ako pás, veta s Vrátiť vo výsledku panela).
 *
 * Kolo k17 (celá rodina súvislostí – `suvislostiModulu`): aj veci a plochy práce z iného konfigurátora, zhoda počtov
 * („Okná – tu 4, v Stavbe – práca 2.“ + odkaz) a súvislosti zákazky („Odobrať“, „Doplniť“ – cez panel Agent, veta
 * s Vrátiť). Nič z toho neblokuje PDF ani odoslanie.
 *
 * Kolo k23: súvislosť, ktorá menuje iný konfigurátor zákazky, má „Otvoriť <konfigurátor>“ na krok, kde vec rieši
 * dlaždica (a-C4); „Pridať položku“ v Skladaní konfigurátora s dlaždicami otvorí vlastnú položku kroku s predvyplneným
 * názvom a ostane v Skladaní, bez nej veta, kam vec patrí (a-B8); odkaz na telefóne panel zavrie.
 */
export function RelationChecks() {
  const { suvislosti, upravy, pridava, chybaSuvislosti, pridajSuvislost, pridajPracu, otvorVlastnu, sPracami, prepojenia, vykonajCin, modalny, zavri } = useAsistent()
  const zoznam = useRef<HTMLUListElement>(null)
  // bez pravidiel pre konfigurátor sa časť neukáže (pokojný panel)
  if (suvislosti.length === 0 && prepojenia.length === 0 && !chybaSuvislosti) return null
  const naPracu = (pravidlo: string) => {
    if (!pridajPracu(pravidlo)) return
    requestAnimationFrame(() => zoznam.current?.querySelector<HTMLElement>(`li[data-pravidlo="${CSS.escape(pravidlo)}"]`)?.focus({ preventScroll: true }))
  }
  // odkaz na iný konfigurátor: na telefóne panel cez celé okno zakryje cieľ – zavrie sa (kolo k23 a-C4)
  const naOdkaz = () => {
    if (modalny) zavri({ fokus: false })
  }
  return (
    <section className="mt-6" aria-labelledby="rz-a3">
      <h3 id="rz-a3" className="stitok-stlpca text-ink-2">
        Kontrola súvislostí
      </h3>
      <ul ref={zoznam} className={cx('mt-1.5', suvislosti.length + prepojenia.length > 0 && 'overflow-hidden rounded-card border border-line')}>
        {suvislosti.map((s) => {
          const praca = s.pridat && upravy ? s.praca : null
          const idPrace = `rz-praca-${s.pravidlo}`
          // kolo k23 (a-B8): v Skladaní konfigurátora s dlaždicami „Pridať položku“ = vlastná položka kroku s názvom;
          // bez nej veta, kam vec patrí (nikdy nie Tabuľka bez slova)
          const vlastna = s.pridat && upravy && !praca ? s.vlastna : null
          const idVlastnej = `rz-vlastna-${s.pravidlo}`
          return (
            <li
              key={s.pravidlo}
              data-pravidlo={s.pravidlo}
              data-ok={s.ok}
              data-praca={praca?.dlazdica}
              // po „Pridať prácu“ sem ide focus (tlačidlo zmizlo); obrys vnútri – zoznam orezáva okraje
              tabIndex={sPracami ? -1 : undefined}
              className={cx('flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-line-2 px-3.5 py-1.5 text-[14px] first:border-t-0', sPracami && 'focus-visible:-outline-offset-2')}
            >
              <span aria-hidden="true" className={ikona(s.ok)}>
                {s.ok ? '✓' : '!'}
              </span>
              <span className="min-w-0 flex-1">
                {s.text}
                {s.poznamka && <span className="block text-[13px] text-ink-2">{s.poznamka}</span>}
                {praca && (
                  <span id={idPrace} data-rz="praca-suvislosti" className="block text-[13px] text-ink-2">
                    {textPraceSuvislosti(praca)}
                  </span>
                )}
                {vlastna && (
                  <span id={idVlastnej} data-rz="vlastna-suvislosti" className="block text-[13px] text-ink-2">
                    {textVlastnejPolozky(vlastna)}
                  </span>
                )}
              </span>
              {praca ? (
                <Button variant="secondary" size="sm" onClick={() => naPracu(s.pravidlo)} disabled={pridava !== null} aria-describedby={idPrace} className="shrink-0">
                  Pridať prácu
                </Button>
              ) : vlastna ? (
                !('bez' in vlastna) && (
                  <Button variant="secondary" size="sm" onClick={() => otvorVlastnu(s.pravidlo)} aria-describedby={idVlastnej} className="shrink-0" data-rz="pridat-vlastnu">
                    Pridať položku
                  </Button>
                )
              ) : (
                s.pridat &&
                upravy && (
                  <Button variant="secondary" size="sm" onClick={() => pridajSuvislost(s.pravidlo)} disabled={pridava !== null} aria-busy={pridava === s.pravidlo || undefined} className="shrink-0">
                    Pridať položku
                  </Button>
                )
              )}
              {/* súvislosť, ktorá menuje iný konfigurátor zákazky (kolo k23 a-C4) – pod vetou, cez celú šírku riadku */}
              {s.odkazy.length > 0 && (
                <span className="flex basis-full flex-wrap gap-2 pl-9">
                  {s.odkazy.map((o) => (
                    <ButtonLink key={o.kod} href={o.href} variant="secondary" size="sm" data-rz="odkaz-suvislosti" onClick={naOdkaz} className="max-w-full whitespace-normal text-left">
                      {o.text}
                    </ButtonLink>
                  ))}
                </span>
              )}
            </li>
          )
        })}
        {/* súvislosti prepojenia po miestnostiach (kolo k16): podlaha bez pokládky → odkaz, pokládka bez podlahy → pás návrhu */}
        {prepojenia.map(({ kod, text, cin }) => (
          <li key={kod} data-pravidlo={kod} data-rz="suvislost-prepojenia" data-ok={false} className="flex min-h-12 items-start gap-3 border-t border-line-2 px-3.5 py-2 text-[14px] first:border-t-0">
            <span aria-hidden="true" className={cx(ikona(false), 'mt-0.5')}>
              !
            </span>
            {/* veta je dlhšia než pri pravidlách – čin pod ňou (vedľa by vetu stlačil do úzkeho stĺpca) */}
            <span className="flex min-w-0 flex-1 flex-col items-start gap-2">
              <span>{text}</span>
              {cin.druh === 'odkaz' ? (
                <ButtonLink href={cin.href} variant="secondary" size="sm" onClick={naOdkaz} className="max-w-full whitespace-normal text-left">
                  {cin.text}
                </ButtonLink>
              ) : (
                upravy && (
                  <Button variant="secondary" size="sm" onClick={() => vykonajCin(cin)} disabled={pridava !== null} className="max-w-full whitespace-normal text-left">
                    {cin.text}
                  </Button>
                )
              )}
            </span>
          </li>
        ))}
      </ul>
      <div role="status">
        {chybaSuvislosti && <p className="mt-1 rounded-xl bg-warn-soft px-3 py-2 text-[13px] font-semibold text-warn-ink">{chybaSuvislosti}</p>}
      </div>
    </section>
  )
}
