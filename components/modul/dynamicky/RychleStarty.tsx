'use client'

import { useMemo } from 'react'
import { Icon, ikonaDlazdice } from '@/components/ui/Icon'
import { rychlyStart } from '@/lib/konfigurator/dynamicky/akcie'
import { chybajuceVDruhu, oznamDruhu, pridajToIste, tlacidloDruhu } from '@/lib/konfigurator/dynamicky/druh'
import { rychleStarty, vetaPovodnychOznamu, vetaPovodnychStartu, viditelneKroky } from '@/lib/konfigurator/dynamicky/pohlad'
import { useKonfigurator } from '../KonfiguratorKontext'
import { useDynamicky } from './KontextDynamicky'

/**
 * Rýchle štarty (predloha `#rychly`, „Začnite jedným klikom“) – kým modul nemá žiadny výskyt (pôvodné položky sa
 * nerátajú): vedľajšie tlačidlá s ikonou, názvom a odhadom z enginu („30 položiek · 11 479 €“). Klik nastaví voľby
 * štartu jednou dávkou (oznam „Nastavené: …“ s Vrátiť) a otvorí prvý krok. Na mobile vodorovný pás so zachytávaním (iba keď je v ňom karta na ťuknutie – inak karty pod sebou, fáza C k22).
 * Štart, ktorý pridá menej než v zákazke so šablónami firmy (vec nemá kam ísť, miestnosť nemá označenie svojej šablóny,
 * zákazka nemá miestnosti, iný konfigurátor nemá, podľa čoho – `nepridaneZoStartu`), povie pod sumou čo a prečo
 * a oznam po ťuku to zopakuje; štart, ktorý by nepridal nič, je stíšená karta bez kliku s vetou, čo treba urobiť
 * („Najprv pridajte miestnosť s oknom.“). Modul s pôvodnými položkami (staršia zákazka) má nad kartami tichú vetu „V tomto
 * konfigurátore sú pôvodné položky (51 · 9 133,58 €). Štart sa pridá k nim – …“ a oznam po ťuku ju zopakuje (kolo k19 A1).
 * Tri karty v rade iba od 560 px šírky sekcie (container query) – pri 1 024 px s panelom Agent dve, aby sa „rekonštrukcia“
 * zmestila do karty (fáza C k20).
 */
export function RychleStarty() {
  const { z, konfig, zmen, akcia, otvor, definicia, prace, upravy } = useDynamicky()
  const { prejdi } = useKonfigurator()
  const starty = useMemo(() => rychleStarty(z), [z])
  if (starty.length === 0) return null
  const povodne = z.povodne ?? null
  // fáza C k22 (axe scrollable-region-focusable): pás pod 768 px sa posúva iba vtedy, keď je v ňom aspoň jedna karta na
  // ťuknutie (klávesnica sa naň dostane cez ňu); samé stíšené karty („Najprv pridajte miestnosť …“) idú pod seba
  const posuvny = starty.some((s) => s.nedostupny === null)
  const karta = posuvny ? 'shrink-0 basis-[78%] snap-start md:basis-auto' : ''
  return (
    <section aria-labelledby="rychle-starty" aria-describedby={povodne ? 'rychle-starty-povodne' : undefined} className="@container flex flex-col gap-2" data-rz="rychle-starty">
      <h2 id="rychle-starty" className="stitok-stlpca text-ink-2">
        Začnite jedným klikom
      </h2>
      {povodne && (
        <p id="rychle-starty-povodne" className="text-[13px] text-ink-2 num" data-rz="starty-povodne">
          {vetaPovodnychStartu(povodne)}
        </p>
      )}
      <div
        className={`-m-0.5 flex gap-2.5 p-0.5 md:grid md:overflow-visible ${posuvny ? 'snap-x snap-mandatory overflow-x-auto [scrollbar-width:none]' : 'flex-col'} ${starty.length === 2 ? 'md:grid-cols-2' : 'md:grid-cols-2 md:@min-[560px]:grid-cols-3'}`}
      >
        {starty.map((s) =>
          s.nedostupny !== null ? (
            // štart by nepridal nič (vec nemá kam ísť) – stíšená karta bez kliku, namiesto „0 položiek“ čo treba urobiť
            <div
              key={s.id}
              data-rz="rychly-start"
              data-start={s.id}
              data-nedostupny=""
              className={`flex min-h-[62px] items-center gap-3 rounded-card bg-card-2 px-3.5 py-2.5 text-left ramik ${karta}`}
            >
              <span aria-hidden="true" className="grid size-[38px] shrink-0 place-items-center rounded-xl bg-card text-ink-2">
                <Icon name={ikonaDlazdice(s.ikona)} size={20} />
              </span>
              <span className="min-w-0">
                <span className="block font-bold leading-tight text-ink-2 wrap-break-word">{s.nazov}</span>
                <span className="mt-px block text-[12.5px] text-ink-2" data-rz="start-nedostupny">
                  {s.nedostupny}
                </span>
              </span>
            </div>
          ) : (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                const novy = rychlyStart(akcia, konfig, s.id)
                // oznam po ťuku povie to isté, čo karta pred ním (čo štart nepridal a prečo – kolo k18 R3), miestnosti
                // rovnakého druhu v minulom čase (kolo k24 a-A1); pôvodné položky ostali – oznam to povie (kolo k19 A1)
                const dovetok = povodne ? ` ${vetaPovodnychOznamu(povodne)}` : ''
                const nepridane = s.nepridanePo ?? s.nepridane
                const oznam = nepridane === null ? `Nastavené: ${s.nazov}${povodne ? '.' : ''}${dovetok}` : `Nastavené: ${s.nazov}. ${nepridane}.${dovetok}`
                // Kúpeľňa 2 a WC 2 bez vecí, ktoré štart dal prvej kúpeľni a WC: „Pridať to isté aj do …“ – jedna zmena s Vrátiť
                const vDruhu = chybajuceVDruhu(definicia, novy, akcia.miestnosti)
                const cin = vDruhu
                  ? { text: tlacidloDruhu(vDruhu), rz: 'pridat-to-iste', onClick: () => void zmen(pridajToIste(novy, vDruhu), { oznam: oznamDruhu(vDruhu), fokus: '[data-rz="nadpis-kroku"]' }) }
                  : undefined
                if (!zmen(novy, { oznam, fokus: `[data-rz="rychly-start"][data-start="${s.id}"]`, plochyInde: true, ...(cin ? { cin } : {}) })) return
                otvor(null)
                // prvý krok, ktorý sa po štarte kreslí (materiál z prác skryje kroky bez prác)
                prejdi({ index: viditelneKroky(definicia, novy, upravy, -1, prace)[0] ?? 0 })
              }}
              data-rz="rychly-start"
              data-start={s.id}
              className={`flex min-h-[62px] items-center gap-3 rounded-card bg-card px-3.5 py-2.5 text-left ramik transition-shadow duration-150 hover:ramik-vybrany ${karta}`}
            >
              <span aria-hidden="true" className="grid size-[38px] shrink-0 place-items-center rounded-xl bg-accent-soft text-accent-ink">
                <Icon name={ikonaDlazdice(s.ikona)} size={20} />
              </span>
              <span className="min-w-0">
                <span className="block font-bold leading-tight text-ink wrap-break-word">{s.nazov}</span>
                <span className="mt-px block text-[12.5px] text-ink-2 num">{s.popis}</span>
                {/* štart „Podľa zákazky“ (kolo k17 U11): podľa ktorých konfigurátorov pridá */}
                {s.podla !== undefined && (
                  <span className="mt-px block text-[12.5px] text-ink-2" data-rz="start-podla">
                    {s.podla}
                  </span>
                )}
                {s.nepridane !== null && (
                  <span className="mt-px block text-[12.5px] text-ink-2" data-rz="start-nepridane">
                    {s.nepridane}
                  </span>
                )}
              </span>
            </button>
          ),
        )}
      </div>
    </section>
  )
}
