'use client'

import Link from 'next/link'
import { buttonClass } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { cx } from '@/components/ui/cx'
import { useRoll } from '@/lib/anim/useRoll'
import { eur, NB, plural, type Cislo } from '@/lib/kalkulacia'
import { TRASY } from '@/lib/moduly'
import { useRozpocet, useVysledok } from '@/lib/store/react'
import { useKonfigurator } from '../KonfiguratorKontext'
import { MarkupControl } from '../MarkupControl'

/** Obrazovka Ponuka aktívnej zákazky. */
const TRASA_PONUKY = TRASY.ponuka

function Suma({ hodnota, className }: { hodnota: Cislo; className: string }) {
  const ref = useRoll<HTMLParagraphElement>(hodnota, eur)
  return (
    <p ref={ref} className={className}>
      {eur(hodnota)}
    </p>
  )
}

/** Upozornenia modulu ako tlačidlá – skok na ďalšiu položku bez ceny / bez množstva (tvar štítku v hlavičke modulu). */
function Upozornenia({ bezCeny, bezMnozstva, kompaktne = false }: { bezCeny: number; bezMnozstva: number; kompaktne?: boolean }) {
  const { dalsiaBezCeny, dalsiaBezMnozstva } = useKonfigurator()
  const tlacidlo = (text: string, onClick: () => void) => (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        'inline-flex h-11 items-center gap-2 rounded-full bg-warn-soft font-semibold text-warn-ink',
        kompaktne ? 'px-3 text-[13px]' : 'px-4 text-sm',
      )}
    >
      <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-warn" />
      {text}
      <Icon name="sipkaDole" size={14} />
    </button>
  )
  if (bezCeny === 0 && bezMnozstva === 0) return null
  return (
    <>
      {bezCeny > 0 && tlacidlo(`${bezCeny}${NB}bez ceny`, () => dalsiaBezCeny())}
      {bezMnozstva > 0 && tlacidlo(`${bezMnozstva}${NB}bez množstva`, () => dalsiaBezMnozstva())}
    </>
  )
}

/**
 * Súhrn konfigurátora (KONCEPT-2 §3.1): predaj bez DPH veľkým číslom, náklad, zisk, prirážka modulu (posuvník),
 * počet položiek, upozornenia so skokom na položku, „Ponuka pre klienta“ (obrazovka Ponuka) a náhľad tohto
 * konfigurátora. Od 1 280 px karta vpravo (lepí sa), pod tým lepkavý pás dole – nad / vedľa tlačidla asistenta.
 * Čísla sú z enginu a pri zmene sa pretočia.
 */
export function SuhrnKonfiguratora() {
  const { kod, nastavPohlad } = useKonfigurator()
  const vm = useVysledok((v) => v.moduly[kod])
  const zapnuty = useRozpocet((s) => s.rozpocet.moduly.find((m) => m.kod === kod)?.zapnuty ?? true)
  if (!vm) return null
  const pocet = plural(vm.pocetPoloziek, 'položka', 'položky', 'položiek')
  return (
    <aside aria-label="Súhrn konfigurátora" className="hidden rounded-3xl bg-card p-5 elev-card @desk:sticky @desk:top-4 @desk:block">
      <p className="text-[13px] text-ink-2">Predaj bez DPH</p>
      <Suma hodnota={vm.predaj.zaokruhlene} className="font-display text-[34px] font-extrabold leading-10 tracking-tight num" />
      <Link href={TRASA_PONUKY} className={buttonClass({ variant: 'primary', size: 'xl', className: 'mt-4' })}>
        Ponuka pre klienta
        <Icon name="sipkaVpravo" size={16} />
      </Link>
      <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3">
        <div>
          <p className="text-xs text-ink-2">Náklad</p>
          <Suma hodnota={vm.naklad.zaokruhlene} className="text-[15px] font-semibold whitespace-nowrap num" />
        </div>
        <div>
          <p className="text-xs text-ink-2">Zisk</p>
          <Suma hodnota={vm.zisk.zaokruhlene} className="text-[15px] font-semibold whitespace-nowrap text-profit num" />
        </div>
        <div>
          <p className="text-xs text-ink-2">V ponuke</p>
          {/* vypnutý konfigurátor do ponuky nejde – nie „N položiek v ponuke“ */}
          <p className={cx('text-[15px] font-semibold whitespace-nowrap num', !zapnuty && 'text-warn-ink')}>{zapnuty ? pocet : 'nie – vypnutý'}</p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2 empty:hidden">
        <Upozornenia bezCeny={vm.bezCeny} bezMnozstva={vm.bezMnozstva} kompaktne />
      </div>
      {/* názov nad posuvníkom, presné pole vedľa neho (úzka karta) */}
      <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-2xl bg-card-2 p-3 [&>input]:w-full [&>input]:min-w-0 [&>label:first-child]:col-span-2 [&>label:last-child]:bg-card">
        <MarkupControl />
      </div>
      <button type="button" onClick={() => nastavPohlad('klient')} className={buttonClass({ variant: 'secondary', size: 'xl', className: 'mt-3' })}>
        Náhľad tohto konfigurátora
      </button>
    </aside>
  )
}

/**
 * Lepkavý pás súhrnu pod 1 280 px: predaj bez DPH a počet položiek, upozornenia, „Ponuka pre klienta“. Vždy v jednom
 * riadku s tlačidlom asistenta (vpravo ostáva miesto: pod 768 px pre okrúhle tlačidlo 56 px, od 768 px pre celé) –
 * spolu zaberú iba spodný pás obrazovky. Pod 768 px je text tlačidla „Ponuka“ (celý názov ostáva pre čítačku).
 */
export function PasSuhrnu() {
  const { kod, nastavPohlad } = useKonfigurator()
  const vm = useVysledok((v) => v.moduly[kod])
  if (!vm) return null
  return (
    <div className="sticky bottom-5 z-10 mt-6 mr-[68px] @tab:mr-[236px] @desk:hidden">
      <section
        aria-label="Súhrn konfigurátora"
        className="flex items-center gap-x-3 gap-y-2 rounded-3xl bg-card px-4 py-3 elev-pop @tab:flex-wrap @tab:gap-x-4 @tab:px-5"
      >
        <div className="min-w-0 flex-1 @tab:flex-none">
          <p className="text-xs text-ink-2">
            Predaj bez DPH · <span className="num">{plural(vm.pocetPoloziek, 'položka', 'položky', 'položiek')}</span>
          </p>
          <Suma hodnota={vm.predaj.zaokruhlene} className="font-display text-[22px] font-extrabold leading-7 tracking-tight num" />
        </div>
        {/* pod 768 px pás iba so sumou a tlačidlom (upozornenia sú v hlavičke a pri krokoch) */}
        <div className="hidden flex-wrap gap-2 empty:hidden @tab:flex">
          <Upozornenia bezCeny={vm.bezCeny} bezMnozstva={vm.bezMnozstva} kompaktne />
        </div>
        <span className="ml-auto flex shrink-0 flex-wrap justify-end gap-2">
          <span className="hidden @lap:contents">
            <button type="button" onClick={() => nastavPohlad('klient')} className={buttonClass({ variant: 'secondary', size: 'md' })}>
              Náhľad
            </button>
          </span>
          <Link href={TRASA_PONUKY} className={buttonClass({ variant: 'primary', size: 'sm' })}>
            <span>
              Ponuka<span className="sr-only @tab:not-sr-only"> pre klienta</span>
            </span>
          </Link>
        </span>
      </section>
    </div>
  )
}
