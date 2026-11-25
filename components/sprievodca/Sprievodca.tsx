'use client'

/**
 * AI sprievodca novej zákazky (Vzhľad B §4.8) – dva kroky, vždy s jedným hlavným činom:
 *
 * 1. **Zadanie** – „Čo sa bude rekonštruovať?“: formulár v boxe – povinné polia (typ, rozsah, plocha, štandard),
 *    ostatné pod „Ďalšie údaje“; v pätke boxu hlavný čin „Navrhnúť plán“ vpravo, priebeh streamu a chyby vľavo pod ním.
 * 2. **Plán** – „Skontrolujte plán“: zadanie zbalené do tichého boxu s „Upraviť zadanie“, plán v boxoch (odhad sumy,
 *    konfigurátory ako riadky so zaškrtnutím, výmery ako tabuľka, otázky) a jediné hlavné tlačidlo „Založiť zákazku“.
 *    „Upraviť zadanie“ vráti formulár s doterajšími hodnotami („Navrhnúť nový plán“ / „Späť na plán“ bez zmeny).
 *
 * Tok sa nemení: overenie pri poliach → POST /api/ai/sprievodca (stream NDJSON, priebeh v riadku stavu – R28) → plán
 * (konfigurátory sa dajú pred použitím vypnúť / zapnúť) → „Založiť zákazku“ = `pouziPlan` (jedna transakcia, zákazka
 * sa aktivuje) → krok 1 novej zákazky s hláškou a jedným „Späť“ (HlaskaPlanu). Bez AI príde plán z deterministického
 * základu s pokojnou vetou. Všetky sumy počítal engine na serveri; tu sa iba zobrazujú. Focus: po pláne na jeho
 * začiatok, po „Upraviť zadanie“ na prvé pole, pri chybe na prvé chybné pole (aj v zbalených „Ďalších údajoch“).
 */
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { flushSync } from 'react-dom'
import { Stranka } from '@/components/ram/Stranka'
import { Button } from '@/components/ui/Button'
import { HlavickaObrazovky } from '@/components/ui/HlavickaObrazovky'
import { RiadokStavu } from '@/components/ui/RiadokStavu'
import { TichyBlok } from '@/components/ui/TichyBlok'
import { TRASY } from '@/lib/moduly'
import { pouziPlan } from '@/lib/ai/akcie'
import { citajStreamAi, jePokojnaChyba } from '@/lib/ai/stream-klient'
import type { PlanSprievodcu as Plan, VysledokSprievodcu } from '@/lib/ai/typy'
import {
  chybaNazvu,
  chybaPdf,
  naFormData,
  overFormular,
  PRAZDNY_FORMULAR,
  predvolenyNazov,
  prvePoleSChybou,
  type ChybyFormulara,
  type FormularSprievodcu,
  type PoleFormulara,
} from '@/lib/sprievodca/formular'
import { pohladPlanu, zapnuteNaVolbu, zapnutePodlaPlanu } from '@/lib/sprievodca/plan'
import { odlozVratenie } from '@/lib/sprievodca/vratenie'
import { Hlaska } from './Hlaska'
import { KontextSprievodcu } from './KontextSprievodcu'
import { PlanSprievodcu } from './PlanSprievodcu'
import { VstupySprievodcu } from './VstupySprievodcu'
import { jeDalsiePole, maDalsieUdaje, suhrnZadania } from './zadanie'

const CHYBA_SIETE = 'Plán sa nepodarilo vytvoriť – skontrolujte pripojenie a skúste to znova.'

/** Zadanie, z ktorého vznikol zobrazený plán (súhrn nad plánom, „Späť na plán“ ho vráti do formulára). */
type ZadaniePlanu = { formular: FormularSprievodcu; pdf: File | null }

export function Sprievodca({ popis = '' }: { /** predvyplnená poznámka zadania (agent: „nová zákazka <popis>“ → `/novy?popis=…`) */ popis?: string } = {}) {
  const router = useRouter()
  const [formular, setFormular] = useState<FormularSprievodcu>(() => (popis.trim() ? { ...PRAZDNY_FORMULAR, poznamka: popis.trim() } : PRAZDNY_FORMULAR))
  const [chyby, setChyby] = useState<ChybyFormulara>({})
  const [pdf, setPdf] = useState<File | null>(null)
  const [chybaSuboru, setChybaSuboru] = useState<string | null>(null)
  // predvyplnený popis je v poznámke pod „Ďalšie údaje“ – časť sa ukáže rozbalená, aby ho bolo vidno
  const [dalsieOtvorene, setDalsieOtvorene] = useState(() => popis.trim() !== '')
  /** priebeh streamu („Pripravujem plán…“, „Odhadujem výmery…“); null = nebeží */
  const [priebeh, setPriebeh] = useState<string | null>(null)
  const [chybaPlanu, setChybaPlanu] = useState<string | null>(null)
  /** chyba plánu nie je porucha (bez práva, neprihlásený) – tichá plocha upozornenia, nie chyba */
  const [chybaPlanuPokojna, setChybaPlanuPokojna] = useState(false)
  const [plan, setPlan] = useState<Plan | null>(null)
  const [zadaniePlanu, setZadaniePlanu] = useState<ZadaniePlanu | null>(null)
  /** plán existuje, ale používateľ upravuje zadanie (formulár namiesto plánu) */
  const [upravaZadania, setUpravaZadania] = useState(false)
  const [zapnute, setZapnute] = useState<ReadonlySet<string>>(new Set())
  const [nazov, setNazov] = useState('')
  const [chybaNazvuZakazky, setChybaNazvuZakazky] = useState<string | null>(null)
  const [zaklada, setZaklada] = useState(false)
  const [chybaZalozenia, setChybaZalozenia] = useState<string | null>(null)
  const nazovUpraveny = useRef(false)
  const prebieha = useRef<AbortController | null>(null)
  const formularRef = useRef<HTMLFormElement | null>(null)
  const planRef = useRef<HTMLElement | null>(null)

  // stream sa pri odchode zo stránky zruší
  useEffect(() => () => prebieha.current?.abort(), [])

  const navrhnute = useMemo(() => (plan ? zapnutePodlaPlanu(plan) : new Set<string>()), [plan])
  const pohlad = plan ? pohladPlanu(plan, zapnute) : null
  const zobrazPlan = pohlad !== null && plan !== null && !upravaZadania

  const zmenPole = (k: PoleFormulara, v: string) => {
    setFormular((f) => ({ ...f, [k]: v }))
    // hláška pri poli zmizne, keď ho používateľ opravuje (znova sa overí pri odoslaní)
    if (chyby[k]) {
      setChyby((c) => {
        const ostatne = { ...c }
        delete ostatne[k]
        return ostatne
      })
    }
  }

  const zmenPdf = (subor: File | null) => {
    setPdf(subor)
    setChybaSuboru(chybaPdf(subor))
  }

  async function vytvorPlan(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (priebeh !== null) return
    const overeny = overFormular(formular)
    const zlyPdf = chybaPdf(pdf)
    setChybaSuboru(zlyPdf)
    if (!overeny.ok || zlyPdf) {
      const chybyPoli = overeny.ok ? {} : overeny.chyby
      const prve: PoleFormulara | 'pdf' = prvePoleSChybou(chybyPoli) ?? 'pdf'
      // hlášky pri poliach sa vykreslia pred focusom (čítačka prečíta aj chybu); pole v zbalených „Ďalších údajoch“
      // ich najprv rozbalí
      flushSync(() => {
        setChyby(chybyPoli)
        if (jeDalsiePole(prve)) setDalsieOtvorene(true)
      })
      formularRef.current?.querySelector<HTMLElement>(`[data-w="${prve}"]`)?.focus()
      return
    }
    setChyby({})
    setChybaPlanu(null)
    setChybaZalozenia(null)
    setPriebeh('Odosielam vstupy…')
    const ac = new AbortController()
    prebieha.current = ac
    let vysledok: VysledokSprievodcu | null = null
    let pokojna = false
    try {
      const odpoved = await fetch('/api/ai/sprievodca', { method: 'POST', body: naFormData(overeny.vstup, pdf), signal: ac.signal })
      for await (const u of citajStreamAi<VysledokSprievodcu>(odpoved)) {
        if (u.typ === 'stav') setPriebeh(u.text)
        else if (u.typ === 'nastroj') setPriebeh(u.popis)
        else if (u.typ === 'vysledok') vysledok = u.vysledok
        else if (u.typ === 'chyba') {
          vysledok = { stav: 'chyba', sprava: u.sprava }
          pokojna = jePokojnaChyba(u)
        }
      }
    } catch {
      if (ac.signal.aborted) return
      vysledok = { stav: 'chyba', sprava: CHYBA_SIETE }
    } finally {
      if (prebieha.current === ac) prebieha.current = null
    }
    setPriebeh(null)
    if (!vysledok || vysledok.stav === 'chyba') {
      setChybaPlanu(vysledok?.sprava ?? CHYBA_SIETE)
      setChybaPlanuPokojna(pokojna)
      return
    }
    const novy = vysledok.plan
    flushSync(() => {
      setPlan(novy)
      setZapnute(zapnutePodlaPlanu(novy))
      setZadaniePlanu({ formular, pdf })
      setUpravaZadania(false)
      if (!nazovUpraveny.current) setNazov(predvolenyNazov(formular))
      setChybaNazvuZakazky(null)
    })
    planRef.current?.focus()
    window.scrollTo({ top: 0 })
  }

  function upravZadanie() {
    flushSync(() => {
      setUpravaZadania(true)
      setDalsieOtvorene(maDalsieUdaje(formular, pdf?.name ?? null))
    })
    formularRef.current?.querySelector<HTMLElement>('[data-w="typ"]')?.focus()
  }

  /** Späť na plán bez nového návrhu – formulár sa vráti na zadanie, z ktorého plán vznikol. */
  function spatNaPlan() {
    flushSync(() => {
      if (zadaniePlanu) {
        setFormular(zadaniePlanu.formular)
        setPdf(zadaniePlanu.pdf)
      }
      setChyby({})
      setChybaSuboru(null)
      setChybaPlanu(null)
      setUpravaZadania(false)
    })
    planRef.current?.focus()
  }

  async function zalozit() {
    if (!plan || zaklada) return
    const chyba = chybaNazvu(nazov)
    flushSync(() => setChybaNazvuZakazky(chyba))
    if (chyba) {
      document.getElementById('rz-w-nazov')?.focus()
      return
    }
    setZaklada(true)
    setChybaZalozenia(null)
    try {
      const v = await pouziPlan(plan.id, { nazov: nazov.trim(), zapnuteModuly: zapnuteNaVolbu(zapnute) })
      if (!v.ok) {
        setChybaZalozenia(v.sprava)
        setZaklada(false)
        return
      }
      // nová zákazka je aktívna (cookie); krok 1 ponúkne jedným krokom vrátiť plán
      odlozVratenie({ verziaId: v.verziaId, inverzne: v.inverzne })
      router.push(TRASY.konfiguratory)
    } catch {
      setChybaZalozenia('Zákazku sa nepodarilo založiť – skontrolujte pripojenie a skúste to znova.')
      setZaklada(false)
    }
  }

  return (
    <Stranka>
      {zobrazPlan ? (
        <section ref={planRef} tabIndex={-1} aria-labelledby="rz-w-nadpis-planu" data-rz="plan" className="focus:outline-none">
          <HlavickaObrazovky
            id="rz-w-nadpis-planu"
            nadtitul={<KontextSprievodcu />}
            nadpis="Skontrolujte plán"
            popis="Vypnite, čo v zákazke nebude, a založte ju. Všetko zmeníte aj neskôr."
          />
          <TichyBlok ikona="asistent" data-rz="zadanie" className="mt-6">
            <p className="min-w-0 flex-[1_1_320px]">
              <span className="block text-[13px] font-medium text-ink-2">Zadanie</span>
              <span className="block font-extrabold">{zadaniePlanu ? suhrnZadania(zadaniePlanu.formular, zadaniePlanu.pdf?.name ?? null) : ''}</span>
            </p>
            <Button variant="secondary" size="md" onClick={upravZadanie} disabled={zaklada}>
              Upraviť zadanie
            </Button>
          </TichyBlok>
          <div role="status" data-rz="stav-planu">
            {pohlad.bezAi && <Hlaska ton="warn">{pohlad.bezAi}</Hlaska>}
          </div>
          <PlanSprievodcu
            key={plan.id}
            pohlad={pohlad}
            navrhnute={navrhnute}
            onPrepni={(kod) =>
              setZapnute((z) => {
                const nove = new Set(z)
                if (nove.has(kod)) nove.delete(kod)
                else nove.add(kod)
                return nove
              })
            }
            nazov={nazov}
            chybaNazvu={chybaNazvuZakazky}
            onNazov={(t) => {
              nazovUpraveny.current = true
              setNazov(t)
              if (chybaNazvuZakazky) setChybaNazvuZakazky(null)
            }}
            zaklada={zaklada}
            chybaZalozenia={chybaZalozenia}
            onZalozit={zalozit}
          />
        </section>
      ) : (
        <>
          <HlavickaObrazovky
            nadtitul={<KontextSprievodcu />}
            nadpis="Čo sa bude rekonštruovať?"
            popis="Podľa zadania AI navrhne konfigurátory, výmery a odhad sumy. Pred založením ich skontrolujete."
          />
          <form
            ref={formularRef}
            noValidate
            onSubmit={vytvorPlan}
            aria-busy={priebeh !== null}
            aria-label="Zadanie zákazky"
            className="mt-6 max-w-[760px] rounded-card border border-line bg-card"
          >
            <VstupySprievodcu
              formular={formular}
              chyby={chyby}
              chybaSuboru={chybaSuboru}
              nazovPdf={pdf?.name ?? null}
              onZmena={zmenPole}
              onPdf={zmenPdf}
              dalsieOtvorene={dalsieOtvorene}
              onDalsie={setDalsieOtvorene}
            />
            {/* pätka boxu ako PataFormulara: tlačidlá vpravo (vedľajšie vľavo od hlavného), stav vľavo pod nimi */}
            <div className="border-t border-line-2 px-5 py-3">
              <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2">
                {plan && (
                  <Button variant="quiet" onClick={spatNaPlan} disabled={priebeh !== null}>
                    Späť na plán
                  </Button>
                )}
                <Button type="submit" disabled={priebeh !== null}>
                  {plan ? 'Navrhnúť nový plán' : 'Navrhnúť plán'}
                </Button>
              </div>
              <div data-rz="stav-vstupov">
                <RiadokStavu hlasenie={Object.keys(chyby).length > 0 ? { druh: 'chyba', text: 'Skontrolujte zvýraznené polia.' } : null} />
              </div>
              <div role="status" data-rz="stav-planu">
                {priebeh !== null && <Hlaska ton="pracuje">{priebeh}</Hlaska>}
                {chybaPlanu && <Hlaska ton={chybaPlanuPokojna ? 'warn' : 'error'}>{chybaPlanu}</Hlaska>}
              </div>
            </div>
          </form>
        </>
      )}
    </Stranka>
  )
}
