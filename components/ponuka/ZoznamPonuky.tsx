'use client'

import Link from 'next/link'
import type { ReactNode } from 'react'
import { Button, buttonClass } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { IkonaKonfiguratora } from '@/components/ui/IkonaKonfiguratora'
import { PonukaAkcii, type PolozkaPonuky } from '@/components/ui/PonukaAkcii'
import { Rozbalenie } from '@/components/ui/Rozbalenie'
import { TABULKA, TABULKA_NAD_RIADKOM, TabulkaBunka, TabulkaHlavicka, TabulkaRiadok, TabulkaStlpec } from '@/components/ui/Tabulka'
import { eur, pct } from '@/lib/kalkulacia/format'
import { cisloNaDveMiesta, TRASY } from '@/lib/moduly'
import { adresaPdf, adresaTabulky, POZNAMKA_PRENESENIA, popisRiadku, vetaNeplatitela, type ObsahPonuky, type RiadokObsahu } from '@/lib/pohlady/ponuka'

export type ZoznamPonukyProps = {
  obsah: ObsahPonuky
  /** prepínač „Zobraziť náklad a zisk“ */
  interne: boolean
  /** prepínač interných údajov v pätke boxu (pod tabuľkou vľavo od súčtov) */
  prepinac: ReactNode
  /** úpravy povolené (rozpracovaná najnovšia verzia, rola, ktorá smie meniť) */
  menitelna: boolean
  onVypni: (r: RiadokObsahu) => void
  onPrirazka: (r: RiadokObsahu) => void
  onDph: () => void
  /** stiahnutie PDF jedného konfigurátora (počká na uloženie) */
  onPdf: (href: string) => void
  /**
   * firma, ktorá ponuku vystavuje – pri neplatiteľovi DPH veta „<Firma> nie je platiteľ DPH – ponuka je bez DPH.“;
   * `sprava` = odkaz Admina na úpravu tej firmy v Správe (null = bez odkazu)
   */
  firma: { nazov: string; sprava: string | null }
}

/** Číslo v internom stĺpci (náklad, zisk) – tichšie než predaj. */
const INTERNE = 'text-[14px] font-semibold text-ink-2'

/** Prirážka konfigurátora v internom stĺpci; dá sa zmeniť (dialóg), ak sú úpravy povolené. */
function Prirazka({ r, menitelna, onPrirazka }: { r: RiadokObsahu; menitelna: boolean; onPrirazka: () => void }) {
  const text = pct(r.prirazka)
  if (!menitelna) return <>{text}</>
  return (
    <button
      type="button"
      onClick={onPrirazka}
      aria-label={`${text} – zmeniť prirážku ${r.nazov}`}
      className="-my-2 -mr-1.5 inline-flex min-h-11 items-center rounded-lg px-1.5 font-bold text-ink underline decoration-ramik-2 decoration-dotted underline-offset-4 transition-colors duration-150 hover:bg-card-2"
    >
      {text}
    </button>
  )
}

/**
 * Konfigurátory ponuky v boxe (Vzhľad B §4.5): tabuľka s hlavičkou – Č., Konfigurátor, Položiek, [Náklad, Zisk,
 * Prirážka – iba so zapnutým „Zobraziť náklad a zisk“], Predaj bez DPH (15 px / 800), Upraviť (→ skladanie
 * konfigurátora) a ⋯ (Vypnúť, Upraviť v tabuľke, PDF iba tohto konfigurátora). Pod tabuľkou v tom istom boxe
 * vľavo prepínač interných údajov a vpravo súčty: tichý riadok Zaokrúhlenie (iba keď nie je nula – ako Náhľad
 * a PDF, kolo k19 B1), Spolu bez DPH, DPH (tiché „Zmeniť“ – sadzba a prenesenie) a **Spolu
 * s DPH** 26 px / 800 – jediné veľké číslo obrazovky; s internými údajmi „Zisk spolu“ s prirážkou a maržou celku.
 * Firma zákazky nie je platiteľ DPH (kolo k10): jedna suma **Spolu** 26 px / 800 a pod ňou pokojná veta „<Firma> nie
 * je platiteľ DPH – ponuka je bez DPH.“ (Admin s odkazom do Správy na tú firmu) – bez DPH a bez „Zmeniť“; stĺpec
 * Predaj bez „bez DPH“.
 * Pod 768 px sú číslo a počet položiek pod názvom; v boxe užšom než 640 px (mobil, stĺpec vedľa Kontroly pri 1 280 – 1 439 px)
 * je Upraviť iba ikona (s prístupným názvom); s internými údajmi sa tabuľka pod 1 280 px posúva vo vlastnom boxe.
 * Rola bez úprav (aj odoslaná verzia): bez Upraviť, prirážky a Zmeniť.
 */
export function ZoznamPonuky({ obsah, interne, prepinac, menitelna, onVypni, onPrirazka, onDph, onPdf, firma }: ZoznamPonukyProps) {
  const s = obsah.sucty
  const akcie = (r: RiadokObsahu): PolozkaPonuky[] => [
    // jedno slovo „vypnutý / vypnúť“ ako krok 1 a obrazovka konfigurátora (kolo k23 a-C5)
    ...(menitelna ? ([{ text: 'Vypnúť', onClick: () => onVypni(r), rz: 'vypnut' }] satisfies PolozkaPonuky[]) : []),
    { druh: 'odkaz', text: menitelna ? 'Upraviť v tabuľke' : 'Zobraziť v tabuľke', href: adresaTabulky(r.kod), rz: 'tabulka' },
    { text: 'PDF iba tohto konfigurátora', onClick: () => onPdf(adresaPdf(r.kod)), rz: 'pdf-konfiguratora' },
  ]
  return (
    <section aria-labelledby="ponuka-zoznam" data-rz="obsah-ponuky" className={cx(TABULKA.box, '@container')}>
      <h2 id="ponuka-zoznam" className="sr-only">
        Konfigurátory v ponuke
      </h2>
      <div className={TABULKA.posun}>
        <table aria-labelledby="ponuka-zoznam" className="w-full border-collapse text-left" style={interne ? { minWidth: 860 } : undefined}>
          <TabulkaHlavicka>
            <TabulkaStlpec className="hidden w-12 pr-1 md:table-cell">
              <abbr title="Číslo" className="no-underline">
                Č.
              </abbr>
            </TabulkaStlpec>
            <TabulkaStlpec className="max-md:pr-2">Konfigurátor</TabulkaStlpec>
            <TabulkaStlpec className="hidden w-px md:table-cell">Položiek</TabulkaStlpec>
            {interne && (
              <>
                <TabulkaStlpec cislo className="w-px">
                  Náklad
                </TabulkaStlpec>
                <TabulkaStlpec cislo className="w-px">
                  Zisk
                </TabulkaStlpec>
                <TabulkaStlpec cislo className="w-px">
                  Prirážka
                </TabulkaStlpec>
              </>
            )}
            <TabulkaStlpec cislo className="w-px whitespace-nowrap max-md:px-2">
              Predaj {s.platitelDph && <span className="max-md:sr-only">bez DPH</span>}
            </TabulkaStlpec>
            <TabulkaStlpec className="w-px">
              <span className="sr-only">Akcie</span>
            </TabulkaStlpec>
          </TabulkaHlavicka>
          <tbody>
            {obsah.vPonuke.map((r) => (
              <TabulkaRiadok key={r.kod} data-modul={r.kod}>
                <TabulkaBunka className="hidden w-12 pr-1 text-[13px] font-extrabold text-ink-2 num md:table-cell">{cisloNaDveMiesta(r.cislo)}</TabulkaBunka>
                <TabulkaBunka className="max-md:pr-2">
                  <div className="flex items-center gap-3">
                    <IkonaKonfiguratora cislo={r.cislo} velkost="sm" />
                    <div className="min-w-0">
                      <span className="block text-[15px] font-bold leading-snug wrap-break-word">{r.nazov}</span>
                      <span className="block text-[13px] font-medium text-ink-2 md:hidden">
                        <span className="font-extrabold num">{cisloNaDveMiesta(r.cislo)}</span> · {popisRiadku(r)}
                      </span>
                    </div>
                  </div>
                </TabulkaBunka>
                <TabulkaBunka data-rz="popis-riadku" className="hidden min-w-28 text-[13px] font-medium text-ink-2 md:table-cell">
                  {popisRiadku(r)}
                </TabulkaBunka>
                {interne && (
                  <>
                    <TabulkaBunka cislo data-rz="naklad" className={INTERNE}>
                      {eur(r.naklad)}
                    </TabulkaBunka>
                    <TabulkaBunka cislo data-rz="zisk" className={INTERNE}>
                      {eur(r.zisk)}
                    </TabulkaBunka>
                    <TabulkaBunka cislo data-rz="prirazka" className={cx(INTERNE, 'text-ink')}>
                      <Prirazka r={r} menitelna={menitelna} onPrirazka={() => onPrirazka(r)} />
                    </TabulkaBunka>
                  </>
                )}
                <TabulkaBunka cislo data-rz="predaj" className="text-[15px] font-extrabold max-md:px-2">
                  {eur(r.predaj)}
                </TabulkaBunka>
                <TabulkaBunka className="pl-1 max-md:pr-1!">
                  <span className="flex items-center justify-end gap-0.5">
                    {menitelna && (
                      <Link href={TRASY.modul(r.kod)} aria-label={`Upraviť ${r.nazov}`} className={buttonClass({ variant: 'quiet', size: 'tight', className: 'px-2.5' })}>
                        <Icon name="ceruzka" size={16} />
                        <span className="@max-[40rem]:sr-only">Upraviť</span>
                      </Link>
                    )}
                    <PonukaAkcii nazov={`Ďalšie akcie – ${r.nazov}`} polozky={akcie(r)} rz="akcie-konfiguratora" className={TABULKA_NAD_RIADKOM} />
                  </span>
                </TabulkaBunka>
              </TabulkaRiadok>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-3 border-t border-line px-5 py-4">
        <div className="min-w-0 flex-[1_1_240px]">{prepinac}</div>
        <dl data-rz="sucty-ponuky" className="w-full text-[14px] md:w-[340px]">
          {s.zaokruhlenie !== null && (
            // tichý riadok ako v Náhľade a PDF (kolo k19 B1): sumy konfigurátorov sú na centy, Spolu je zaokrúhlený súčet
            <div data-rz="zaokruhlenie" className="flex min-h-8 items-center justify-between gap-4 text-ink-2">
              <dt className="font-medium">Zaokrúhlenie</dt>
              <dd className="font-medium num">{eur(s.zaokruhlenie)}</dd>
            </div>
          )}
          {s.platitelDph ? (
            <>
              <div className="flex min-h-8 items-center justify-between gap-4">
                <dt className="font-medium text-ink-2">Spolu bez DPH</dt>
                <dd className="font-bold num">{eur(s.bezDph)}</dd>
              </div>
              <div className="flex min-h-11 items-center justify-between gap-4">
                <dt className="flex items-center gap-1 font-medium text-ink-2">
                  {s.textDph}
                  {menitelna && (
                    <Button variant="quiet" size="tight" onClick={onDph} aria-label="Zmeniť DPH zákazky" className="text-[13px]">
                      Zmeniť
                    </Button>
                  )}
                </dt>
                <dd className="font-bold num">{eur(s.dph)}</dd>
              </div>
              <div className="mt-1 flex items-baseline justify-between gap-4 border-t border-line-2 pt-3">
                <dt className="text-[15px] font-extrabold">Spolu s DPH</dt>
                <dd data-rz="spolu-s-dph" className="text-[26px] font-extrabold leading-tight tracking-[-0.01em] num">
                  {eur(s.sDph)}
                </dd>
              </div>
            </>
          ) : (
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-[15px] font-extrabold">Spolu</dt>
              <dd data-rz="spolu" className="text-[26px] font-extrabold leading-tight tracking-[-0.01em] num">
                {eur(s.bezDph)}
              </dd>
            </div>
          )}
          {interne && (
            <div data-rz="zisk-spolu" className="mt-3 flex items-start justify-between gap-x-4 border-t border-line-2 pt-3">
              <dt className="font-medium text-ink-2">
                Zisk spolu
                <span className="block text-[13px]">
                  prirážka {pct(s.prirazka)} · marža {pct(s.marza)}
                </span>
              </dt>
              <dd className="font-bold num">{eur(s.zisk)}</dd>
            </div>
          )}
        </dl>
        {s.prenesenie && (
          <p data-rz="prenesenie" className="w-full text-[13px] font-medium text-ink-2 md:ml-auto md:w-[340px]">
            {POZNAMKA_PRENESENIA}
          </p>
        )}
        {!s.platitelDph && (
          <p data-rz="neplatitel-dph" className="w-full text-[13px] font-medium text-ink-2 md:ml-auto md:w-[340px]">
            {vetaNeplatitela(firma.nazov)}
            {firma.sprava && (
              <>
                {' '}
                <Link href={firma.sprava} className="inline-flex min-h-11 items-center font-bold text-accent-ink underline-offset-2 hover:underline">
                  Upraviť v Správe
                </Link>
              </>
            )}
          </p>
        )}
      </div>
    </section>
  )
}

/** Vypnuté konfigurátory s položkami – tiché rozbalenie pod boxom ponuky s možnosťou zapnúť. */
export function Vypnute({ obsah, menitelna, onZapni, className = 'mt-3' }: { obsah: ObsahPonuky; menitelna: boolean; onZapni: (r: RiadokObsahu) => void; className?: string }) {
  if (obsah.vypnute.length === 0) return null
  return (
    <Rozbalenie nazov={`Vypnuté konfigurátory (${obsah.vypnute.length})`} rz="vypnute-z-ponuky" className={className} triedaObsahu="pt-1">
      <div className={TABULKA.box}>
        <p className="border-b border-line bg-hlavicka px-5 py-2.5 text-[13px] font-medium text-ink-2">Položky ostali v zákazke, do ponuky a súčtov nejdú.</p>
        <ul aria-label="Vypnuté konfigurátory">
          {obsah.vypnute.map((r) => (
            <li key={r.kod} data-modul={r.kod} className={cx(TABULKA.riadok, 'flex flex-wrap items-center gap-x-3.5 gap-y-1 px-5 py-2.5')}>
              <span className="w-7 shrink-0 text-[13px] font-extrabold text-ink-2 num">{cisloNaDveMiesta(r.cislo)}</span>
              <IkonaKonfiguratora cislo={r.cislo} velkost="sm" ticha />
              <span className="min-w-0 flex-[1_1_200px]">
                <span className="block font-bold text-ink-2">{r.nazov}</span>
                <span className="block text-[13px] font-medium text-ink-2">{popisRiadku(r)}</span>
              </span>
              <span className="font-bold text-ink-2 num">{eur(r.predaj)}</span>
              {menitelna && (
                <Button variant="secondary" size="sm" onClick={() => onZapni(r)} aria-label={`Zapnúť ${r.nazov}`}>
                  Zapnúť
                </Button>
              )}
            </li>
          ))}
        </ul>
      </div>
    </Rozbalenie>
  )
}
