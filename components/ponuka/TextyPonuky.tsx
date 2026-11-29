'use client'

import Link from 'next/link'
import { Rozbalenie } from '@/components/ui/Rozbalenie'
import { oznacenieKonfiguratora, suhrnTextov, type RiadokObsahu } from '@/lib/pohlady/ponuka'
import { adresaFirmyVSprave } from '@/lib/pohlady/sprava'
import { useRozpocet } from '@/lib/store/react'
import { PlatbyKonfiguratora } from './PlatbyKonfiguratora'
import { PoznamkyKonfiguratora } from './PoznamkyKonfiguratora'
import { TerminKonfiguratora } from './TerminKonfiguratora'

/**
 * Texty ponuky (úvod, záver) firmy zákazky (Správa · Firmy a ponuka) – stránka ich dodá z podkladov ponuky
 * (`nacitajPodkladyPonuky().texty`; odoslaná verzia zo snímky z času odoslania).
 */
export type TextyPonuky = { uvod: string; zaver: string } | null

export type TextyPonukyProps = {
  texty: TextyPonuky
  /** konfigurátory v ponuke (zapnuté, s položkami) */
  konfiguratory: readonly RiadokObsahu[]
  /** Admin – odkaz na úpravu úvodu a záveru v Správe */
  admin: boolean
  /** firma zákazky – úvod a záver sú pri nej (Správa → Firmy a ponuka) */
  firmaId: string
  /** celá časť rozbalená */
  otvorene: boolean
  onPrepni: (otvorene: boolean) => void
  /** rozbalené konfigurátory (kód) */
  otvoreneKonfiguratory: ReadonlySet<string>
  onPrepniKonfigurator: (kod: string, otvorene: boolean) => void
}

/** Jeden konfigurátor v Textoch ponuky: zbalený riadok so súhrnom, po rozbalení poznámky, termín a platby. */
function TextyKonfiguratora({ r, admin, otvorene, onPrepni }: { r: RiadokObsahu; admin: boolean; otvorene: boolean; onPrepni: (o: boolean) => void }) {
  const modul = useRozpocet((s) => s.rozpocet.moduly.find((m) => m.kod === r.kod))
  if (!modul) return null
  return (
    <li data-texty={r.kod} className="border-t border-line-2 px-3 py-1">
      <Rozbalenie
        nazov={oznacenieKonfiguratora(r)}
        popis={suhrnTextov(modul)}
        otvorene={otvorene}
        onPrepni={onPrepni}
        triedaTlacidla="py-2 text-[15px] text-ink"
        triedaObsahu="grid gap-6 px-2 pb-5 pt-2 md:pl-8"
      >
        <PoznamkyKonfiguratora kod={r.kod} nazov={r.nazov} />
        <TerminKonfiguratora kod={r.kod} nazov={r.nazov} admin={admin} />
        <PlatbyKonfiguratora kod={r.kod} nazov={r.nazov} />
      </Rozbalenie>
    </li>
  )
}

/**
 * Texty ponuky (Koncept 3 §4.5) – zbalené pod tichým riadkom „Texty ponuky – úvod, poznámky, termíny a platby“: úvod
 * a záver ponuky (sú v Správe – tu na čítanie, Admin má odkaz do Správy) a pre každý konfigurátor v ponuke jeho
 * poznámky, termín a platobné podmienky (doterajšie karty z modulu; predvolené texty zo Správy sa uplatňujú ako doteraz
 * – pri zapnutí konfigurátora). Konfigurátory sú zbalené, aby sa časť nezaplnila; kontrola pred odoslaním ich otvorí
 * (súčet splátok).
 */
export function TextyPonuky({ texty, konfiguratory, admin, firmaId, otvorene, onPrepni, otvoreneKonfiguratory, onPrepniKonfigurator }: TextyPonukyProps) {
  const uvod = texty?.uvod.trim() ?? ''
  const zaver = texty?.zaver.trim() ?? ''
  return (
    <section aria-labelledby="texty-ponuky" data-rz="texty-ponuky">
      <h2 id="texty-ponuky" className="sr-only">
        Texty ponuky
      </h2>
      <Rozbalenie nazov="Texty ponuky – úvod, poznámky, termíny a platby" otvorene={otvorene} onPrepni={onPrepni} triedaObsahu="mt-1 rounded-card bg-card ramik">
        <section aria-labelledby="uvod-zaver" data-rz="uvod-zaver" className="px-5 pb-3 pt-4">
          <h3 id="uvod-zaver" className="text-[15px] font-extrabold">
            Úvod a záver ponuky
          </h3>
          {uvod || zaver ? (
            <div className="mt-1 grid gap-2 text-[14px] text-ink-2">
              {uvod && <p className="whitespace-pre-line">{uvod}</p>}
              {zaver && <p className="whitespace-pre-line">{zaver}</p>}
            </div>
          ) : (
            <p className="mt-1 text-[14px] text-ink-2">Úvod ani záver ponuky nie sú nastavené.</p>
          )}
          <p className="mt-1 text-[13px] font-medium text-ink-2">
            Sú spoločné pre všetky ponuky firmy.{' '}
            {admin ? (
              <Link href={adresaFirmyVSprave(firmaId)} className="inline-flex min-h-11 items-center font-bold text-accent-ink underline-offset-2 hover:underline">
                Upraviť v Správe
              </Link>
            ) : (
              'Mení ich administrátor v Správe.'
            )}
          </p>
        </section>
        <ul aria-label="Texty konfigurátorov">
          {konfiguratory.map((r) => (
            <TextyKonfiguratora key={r.kod} r={r} admin={admin} otvorene={otvoreneKonfiguratory.has(r.kod)} onPrepni={(o) => onPrepniKonfigurator(r.kod, o)} />
          ))}
        </ul>
      </Rozbalenie>
    </section>
  )
}
