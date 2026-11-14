'use client'

import { Button, ButtonLink } from '@/components/ui/Button'
import { HlavickaObrazovky } from '@/components/ui/HlavickaObrazovky'
import { TichyBlok } from '@/components/ui/TichyBlok'
import { TRASY } from '@/lib/moduly'

/**
 * Obsah stránky „chyba aplikácie“ (Vzhľad B §4.8) – neočakávaná chyba pri vykreslení obrazovky: tichý kontext,
 * nadpis, jedna veta a tichý box s činmi Skúsiť znova (hlavné – nanovo vykreslí obrazovku) a Na zákazky. Kód chyby
 * (`digest` zo servera) je pre správcu – v logu servera je k nemu celý záznam; text chyby sa nezobrazuje.
 */
export function ChybaAplikacie({ kod, onZnova }: { kod?: string; onZnova: () => void }) {
  return (
    <div data-rz="chyba-aplikacie">
      <HlavickaObrazovky
        nadtitul="Chyba aplikácie"
        nadpis="Niečo sa pokazilo"
        popis="Obrazovku sa nepodarilo zobraziť. Uložené zmeny sú v poriadku – skúste to znova."
      />
      <TichyBlok ikona="vratit" className="mt-6 max-w-[760px]">
        <p className="min-w-0 flex-[1_1_320px] text-sm font-medium text-ink-2">
          Ak sa chyba opakuje, pošlite správcovi čas a adresu stránky
          {kod ? (
            <>
              {' '}
              a kód <span className="font-bold text-ink num">{kod}</span>
            </>
          ) : null}
          .
        </p>
        <span className="flex flex-wrap gap-2">
          <Button onClick={onZnova}>Skúsiť znova</Button>
          <ButtonLink href={TRASY.zakazky} variant="secondary">
            Na zákazky
          </ButtonLink>
        </span>
      </TichyBlok>
    </div>
  )
}
