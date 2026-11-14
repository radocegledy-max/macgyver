'use client'

import { Button, ButtonLink } from '@/components/ui/Button'
import { PonukaAkcii, type PolozkaPonuky } from '@/components/ui/PonukaAkcii'
import { Rozbalenie } from '@/components/ui/Rozbalenie'
import { eur, pct } from '@/lib/kalkulacia/format'
import { cisloNaDveMiesta, TRASY } from '@/lib/moduly'
import { adresaPdf, adresaTabulky, POZNAMKA_PRENESENIA, popisRiadku, type ObsahPonuky, type RiadokObsahu } from '@/lib/pohlady/ponuka'

export type ZoznamPonukyProps = {
  obsah: ObsahPonuky
  /** prepínač „Zobraziť náklad a zisk“ */
  interne: boolean
  /** úpravy povolené (rozpracovaná najnovšia verzia, rola, ktorá smie meniť) */
  menitelna: boolean
  onVypni: (r: RiadokObsahu) => void
  onZapni: (r: RiadokObsahu) => void
  onPrirazka: (r: RiadokObsahu) => void
  onDph: () => void
  /** stiahnutie PDF jedného konfigurátora (počká na uloženie) */
  onPdf: (href: string) => void
}

/** Tichý riadok s internými údajmi konfigurátora; prirážka sa dá zmeniť (dialóg), ak sú úpravy povolené. */
function InterneRiadku({ r, menitelna, onPrirazka }: { r: RiadokObsahu; menitelna: boolean; onPrirazka: () => void }) {
  const prirazka = `prirážka ${pct(r.prirazka)}`
  return (
    <span data-rz="interne-riadku">
      {' · '}náklad <span className="num">{eur(r.naklad)}</span> · zisk <span className="num">{eur(r.zisk)}</span> ·{' '}
      {menitelna ? (
        <button
          type="button"
          onClick={onPrirazka}
          aria-label={`${prirazka} – zmeniť prirážku ${r.nazov}`}
          className="-my-2 inline-flex min-h-11 items-center rounded-lg px-1 font-medium text-ink underline decoration-dotted underline-offset-4 transition-colors duration-150 hover:bg-card-2"
        >
          {prirazka}
        </button>
      ) : (
        prirazka
      )}
    </span>
  )
}

/**
 * Zoznam konfigurátorov s položkami (predloha `jePonuka`): jeden rámik, riadok = číslo, názov, počet položiek,
 * predaj bez DPH, tiché Upraviť (→ skladanie konfigurátora) a ponuka ⋯ (Vypnúť z ponuky, Upraviť v tabuľke, PDF iba
 * tohto konfigurátora). Pod riadkami Spolu bez DPH, DPH (tiché „Zmeniť“ – sadzba a prenesenie daňovej povinnosti,
 * doteraz na Zhrnutí) a Spolu s DPH – jediné veľké číslo obrazovky. S internými údajmi pribudne pri riadku náklad,
 * zisk a prirážka a pod súčtami „Zisk spolu“ s prirážkou a maržou celku. Vypnuté konfigurátory s položkami sú pod
 * rámikom v tichom zbalenom riadku s možnosťou zapnúť. Rola bez úprav (aj odoslaná verzia): iba na čítanie.
 */
export function ZoznamPonuky({ obsah, interne, menitelna, onVypni, onZapni, onPrirazka, onDph, onPdf }: ZoznamPonukyProps) {
  const s = obsah.sucty
  const akcie = (r: RiadokObsahu): PolozkaPonuky[] => [
    ...(menitelna ? ([{ text: 'Vypnúť z ponuky', onClick: () => onVypni(r), rz: 'vypnut' }] satisfies PolozkaPonuky[]) : []),
    { druh: 'odkaz', text: menitelna ? 'Upraviť v tabuľke' : 'Zobraziť v tabuľke', href: adresaTabulky(r.kod), rz: 'tabulka' },
    { text: 'PDF iba tohto konfigurátora', onClick: () => onPdf(adresaPdf(r.kod)), rz: 'pdf-konfiguratora' },
  ]
  return (
    <>
      <section aria-labelledby="ponuka-zoznam" data-rz="obsah-ponuky" className="mt-7 rounded-card px-4 pb-5 pt-1 ramik md:px-5">
        <h2 id="ponuka-zoznam" className="sr-only">
          Konfigurátory v ponuke
        </h2>
        <ul aria-labelledby="ponuka-zoznam">
          {obsah.vPonuke.map((r) => (
            <li key={r.kod} data-modul={r.kod} className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line py-4">
              <span className="w-7 shrink-0 font-semibold text-ink-2 num">{cisloNaDveMiesta(r.cislo)}</span>
              <span className="min-w-0 flex-[1_1_220px]">
                <span className="block font-semibold">{r.nazov}</span>
                <span className="block text-sm text-ink-2" data-rz="popis-riadku">
                  {popisRiadku(r)}
                  {interne && <InterneRiadku r={r} menitelna={menitelna} onPrirazka={() => onPrirazka(r)} />}
                </span>
              </span>
              <span className="ml-auto flex items-center gap-1">
                <span data-rz="predaj" className="min-w-[110px] text-right font-bold num">
                  {eur(r.predaj)}
                </span>
                {menitelna && (
                  <ButtonLink href={TRASY.modul(r.kod)} variant="quiet" size="tight" aria-label={`Upraviť ${r.nazov}`}>
                    Upraviť
                  </ButtonLink>
                )}
                <PonukaAkcii nazov={`Ďalšie akcie – ${r.nazov}`} polozky={akcie(r)} rz="akcie-konfiguratora" />
              </span>
            </li>
          ))}
        </ul>
        <dl data-rz="sucty-ponuky" className="pt-4">
          <div className="flex justify-between gap-4 text-ink-2">
            <dt>Spolu bez DPH</dt>
            <dd className="num">{eur(s.bezDph)}</dd>
          </div>
          <div className="flex min-h-11 items-center justify-between gap-4 text-ink-2">
            <dt className="flex items-center gap-1">
              {s.textDph}
              {menitelna && (
                <Button variant="quiet" size="tight" onClick={onDph} aria-label="Zmeniť DPH zákazky">
                  Zmeniť
                </Button>
              )}
            </dt>
            <dd className="num">{eur(s.dph)}</dd>
          </div>
          <div className="flex items-baseline justify-between gap-4 pt-1">
            <dt className="text-lg font-bold">Spolu s DPH</dt>
            <dd data-rz="spolu-s-dph" className="text-[26px] font-bold leading-tight num">
              {eur(s.sDph)}
            </dd>
          </div>
          {interne && (
            <div data-rz="zisk-spolu" className="mt-4 flex flex-wrap justify-between gap-x-4 border-t border-line pt-4 text-ink-2">
              <dt>
                Zisk spolu{' '}
                <span className="text-sm">
                  · prirážka {pct(s.prirazka)} · marža {pct(s.marza)}
                </span>
              </dt>
              <dd className="font-semibold text-ink num">{eur(s.zisk)}</dd>
            </div>
          )}
        </dl>
        {s.prenesenie && (
          <p data-rz="prenesenie" className="mt-3 text-sm text-ink-2">
            {POZNAMKA_PRENESENIA}
          </p>
        )}
      </section>
      <Vypnute obsah={obsah} menitelna={menitelna} onZapni={onZapni} />
    </>
  )
}

/** Vypnuté konfigurátory s položkami – tichý zbalený riadok pod zoznamom s možnosťou zapnúť. */
export function Vypnute({ obsah, menitelna, onZapni, className = 'mt-3' }: { obsah: ObsahPonuky; menitelna: boolean; onZapni: (r: RiadokObsahu) => void; className?: string }) {
  if (obsah.vypnute.length === 0) return null
  return (
    <Rozbalenie nazov={`Vypnuté z ponuky (${obsah.vypnute.length})`} rz="vypnute-z-ponuky" className={className} triedaObsahu="px-1 pb-2">
      <p className="mt-1 text-sm text-ink-2">Položky ostali v zákazke, do ponuky a súčtov nejdú.</p>
      <ul className="mt-2" aria-label="Vypnuté z ponuky">
        {obsah.vypnute.map((r) => (
          <li key={r.kod} data-modul={r.kod} className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line py-2">
            <span className="min-w-0 flex-[1_1_220px]">
              <span className="font-semibold text-ink-2 num">{cisloNaDveMiesta(r.cislo)}</span> {r.nazov}
              <span className="block text-sm text-ink-2">
                {popisRiadku(r)} · <span className="num">{eur(r.predaj)}</span>
              </span>
            </span>
            {menitelna && (
              <Button variant="secondary" size="sm" className="ml-auto" onClick={() => onZapni(r)} aria-label={`Zapnúť do ponuky ${r.nazov}`}>
                Zapnúť
              </Button>
            )}
          </li>
        ))}
      </ul>
    </Rozbalenie>
  )
}
