'use client'

import { useMemo } from 'react'
import { flushSync } from 'react-dom'
import { Dialog } from '@/components/ui/Dialog'
import { RiadokZoznamu, ZoznamRiadkov } from '@/components/ui/RiadokZoznamu'
import { eur, plural } from '@/lib/kalkulacia/format'
import { adresaSkladania, cisloKonfiguratora, textKrokuPrehladu, zapnuteKonfiguratory } from '@/lib/konfigurator/skladanie'
import { suhrnKroku } from '@/lib/konfigurator/vyber'
import { modulPodlaKodu } from '@/lib/moduly'
import type { Zostava } from '@/lib/sprava/typy'
import { useRozpocet, useVysledok } from '@/lib/store/react'
import type { ZostavaPasu } from '@/lib/zostavy'
import { useKonfigurator } from '../KonfiguratorKontext'

/** Nadpis časti prehľadu (tichý, 14 px). */
const NADPIS = 'mb-1 mt-6 text-sm font-semibold text-ink-2 first:mt-0'

/**
 * Prehľad postupu (klik na tichý riadok nad nadpisom kroku): kroky tohto konfigurátora so stavom (počet položiek a
 * suma, „bez ceny“, „Nič nevybrané“), zostavy konfigurátora a ostatné zapnuté konfigurátory zákazky s položkami
 * a sumou. Klik skočí na krok, otvorí zostavu alebo prvý krok iného konfigurátora. Je to jediná navigácia v kroku
 * okrem spodnej lišty.
 */
export function PrehladKrokov({ zostavy, onZostava, onZavri }: { zostavy: readonly ZostavaPasu<Zostava>[]; onZostava: (id: string) => void; onZavri: () => void }) {
  const { kod, katalog, kroky, index, prejdi } = useKonfigurator()
  const vm = useVysledok((v) => v.moduly[kod])
  const moduly = useRozpocet((s) => s.rozpocet.moduly)
  const poradie = useVysledok((v) => v.poradieModulov)
  const vysledky = useVysledok((v) => v.moduly)
  const zapnute = useMemo(() => zapnuteKonfiguratory(moduly, poradie), [moduly, poradie])
  if (!vm) return null

  const skoc = (i: number) => {
    flushSync(onZavri)
    prejdi({ index: i })
  }
  const otvorZostavu = (id: string) => {
    flushSync(onZavri)
    onZostava(id)
  }

  return (
    <Dialog
      otvoreny
      onZavri={onZavri}
      vzhlad="panel"
      nadpis={`${cisloKonfiguratora(katalog.cislo)} ${katalog.nazov}`}
      popis={`${plural(kroky.length, 'krok', 'kroky', 'krokov')} · ${eur(vm.predaj.zaokruhlene)} bez DPH`}
      rz="prehlad-krokov"
    >
      <h3 className={NADPIS}>Kroky</h3>
      <ZoznamRiadkov aria-label="Kroky konfigurátora">
        {kroky.map((k, i) => {
          const t = textKrokuPrehladu(suhrnKroku(k, vm))
          return (
            <RiadokZoznamu
              key={k.id}
              nazov={`${i + 1}. ${k.nazov}`}
              popis={
                <>
                  <span className={t.upozornenie ? 'font-medium text-warn-ink' : undefined}>{t.text}</span>
                  {i === index && ' · práve tu'}
                </>
              }
              aktualny={i === index}
              onClick={() => skoc(i)}
              className={i === index ? 'bg-pas' : undefined}
              liProps={{ 'data-krok': String(i + 1) }}
            />
          )
        })}
      </ZoznamRiadkov>

      {zostavy.length > 0 && (
        <>
          <h3 className={NADPIS}>Zostavy konfigurátora</h3>
          <ZoznamRiadkov aria-label="Zostavy konfigurátora">
            {zostavy.map(({ zostava: z, pocet }) => (
              <RiadokZoznamu
                key={z.id}
                nazov={`Hotová zostava: ${z.nazov}`}
                popis={plural(pocet, 'položka', 'položky', 'položiek')}
                onClick={() => otvorZostavu(z.id)}
                liProps={{ 'data-zostava': z.id }}
              />
            ))}
          </ZoznamRiadkov>
        </>
      )}

      {zapnute.length > 1 && (
        <>
          <h3 className={NADPIS}>Konfigurátory zákazky</h3>
          <ZoznamRiadkov aria-label="Konfigurátory zákazky">
            {zapnute.map((k) => {
              const m = modulPodlaKodu(k)
              const v = vysledky[k]
              if (!m) return null
              const popis = v && v.pocetPoloziek > 0 ? `${plural(v.pocetPoloziek, 'položka', 'položky', 'položiek')} · ${eur(v.predaj.zaokruhlene)}` : 'Nič nevybrané'
              const nazov = `${cisloKonfiguratora(m.cislo)} ${m.nazov}`
              if (k === kod)
                return (
                  <li key={k} data-konfigurator={k} aria-current="true" className="flex min-h-11 items-center gap-4 border-t border-line bg-pas px-1 py-[18px]">
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold wrap-break-word">{nazov}</span>
                      <span className="block text-sm text-ink-2">{popis} · práve tu</span>
                    </span>
                  </li>
                )
              return <RiadokZoznamu key={k} nazov={nazov} popis={popis} href={adresaSkladania(k)} liProps={{ 'data-konfigurator': k }} />
            })}
          </ZoznamRiadkov>
        </>
      )}
    </Dialog>
  )
}
