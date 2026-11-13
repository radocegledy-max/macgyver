'use client'

/**
 * Sprievodca nového rozpočtu s AI plánom (Main:287–360, rozbor §3.7): karta „Vstupy“ a karta „AI plán – kontrolný
 * zoznam“; od 1 024 px vedľa seba (5fr / 6fr).
 *
 * Tok: formulár → overenie pri poliach → POST /api/ai/sprievodca (stream NDJSON, priebeh v tichom riadku – R28) →
 * plán (konfigurátory s dôvodom sa dajú pred použitím vypnúť / zapnúť) → „Založiť rozpočet“ = `pouziPlan` (jedna
 * transakcia, zákazka sa aktivuje) → rozcestník s hláškou a jedným „Späť“ (HlaskaPlanu). Bez AI príde plán
 * z deterministického základu s pokojnou vetou. Všetky sumy počítal engine na serveri; tu sa iba zobrazujú.
 *
 * Mriežky majú `grid-cols-1` (minmax(0, 1fr)) navyše oproti dizajnu: bez neho by pri 390 px nezalomený názov
 * konfigurátora 9 rozšíril stĺpec a karta by pretiekla na 426 px (prototyp to robí tiež).
 *
 * Animácie (§6.1): karty stránky nabehnú po prechode v aplikácii (`useNabehStranky` – opacity, y 20 → 0, 280 ms,
 * stagger 40), časti plánu po vytvorení (y 12 → 0, 240 ms, stagger 25); pri obmedzenom pohybe nič.
 */
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { AiTag } from '@/components/ui/AiTag'
import { Icon } from '@/components/ui/Icon'
import { TRASY } from '@/lib/moduly'
import { pouziPlan } from '@/lib/ai/akcie'
import { citajStreamAi, jePokojnaChyba } from '@/lib/ai/stream-klient'
import type { PlanSprievodcu as Plan, VysledokSprievodcu } from '@/lib/ai/typy'
import { useNabehStranky } from '@/lib/anim/useNabehStranky'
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
import { PlanSprievodcu } from './PlanSprievodcu'
import { RiadokStavu } from './RiadokStavu'
import { VstupySprievodcu } from './VstupySprievodcu'

const CHYBA_SIETE = 'Plán sa nepodarilo vytvoriť – skontrolujte pripojenie a skúste to znova.'

export function Sprievodca() {
  const router = useRouter()
  const [formular, setFormular] = useState<FormularSprievodcu>(PRAZDNY_FORMULAR)
  const [chyby, setChyby] = useState<ChybyFormulara>({})
  const [pdf, setPdf] = useState<File | null>(null)
  const [chybaSuboru, setChybaSuboru] = useState<string | null>(null)
  /** priebeh streamu („Pripravujem plán…“, „Odhadujem výmery…“); null = nebeží */
  const [priebeh, setPriebeh] = useState<string | null>(null)
  const [chybaPlanu, setChybaPlanu] = useState<string | null>(null)
  /** chyba plánu nie je porucha (bez práva, neprihlásený) – tichý riadok warn, nie error */
  const [chybaPlanuPokojna, setChybaPlanuPokojna] = useState(false)
  const [plan, setPlan] = useState<Plan | null>(null)
  const [zapnute, setZapnute] = useState<ReadonlySet<string>>(new Set())
  const [nazov, setNazov] = useState('')
  const [chybaNazvuZakazky, setChybaNazvuZakazky] = useState<string | null>(null)
  const [zaklada, setZaklada] = useState(false)
  const [chybaZalozenia, setChybaZalozenia] = useState<string | null>(null)
  const nazovUpraveny = useRef(false)
  const prebieha = useRef<AbortController | null>(null)
  const formularRef = useRef<HTMLFormElement | null>(null)

  // stream sa pri odchode zo stránky zruší
  useEffect(() => () => prebieha.current?.abort(), [])

  // nábeh kariet stránky (Main:1408–1412) – iba po prechode v aplikácii, ako Výmery a Zákazky
  const { ref } = useNabehStranky<HTMLElement>()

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
      setChyby(chybyPoli)
      const prve = prvePoleSChybou(chybyPoli)
      const pole = prve ? formularRef.current?.querySelector<HTMLElement>(`[data-w="${prve}"]`) : formularRef.current?.querySelector<HTMLElement>('[data-w="pdf"]')
      pole?.focus()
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
    setPlan(vysledok.plan)
    setZapnute(zapnutePodlaPlanu(vysledok.plan))
    if (!nazovUpraveny.current) setNazov(predvolenyNazov(formular))
    setChybaNazvuZakazky(null)
  }

  async function zalozit() {
    if (!plan || zaklada) return
    const chyba = chybaNazvu(nazov)
    setChybaNazvuZakazky(chyba)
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
      // nová zákazka je aktívna (cookie); rozcestník ponúkne jedným krokom vrátiť plán
      odlozVratenie({ verziaId: v.verziaId, inverzne: v.inverzne })
      router.push('/')
    } catch {
      setChybaZalozenia('Rozpočet sa nepodarilo založiť – skontrolujte pripojenie a skúste to znova.')
      setZaklada(false)
    }
  }

  const pohlad = plan ? pohladPlanu(plan, zapnute) : null

  return (
    <main ref={ref} data-g="interier" className="mx-auto max-w-[1400px] px-4 pb-20 pt-4 md:px-6 xl:px-10 xl:pt-6">
      {/* sprievodca je jeden zo zdrojov novej zákazky – cesta späť na výber zdroja */}
      <Link
        href={TRASY.novaZakazka}
        data-rz="spat-na-novu-zakazku"
        className="inline-flex h-11 items-center gap-2 rounded-2xl bg-card px-3.5 text-sm font-medium elev-card"
      >
        <Icon name="spat" />
        Späť na novú zákazku
      </Link>
      <h1 className="mt-4 font-display text-[32px] font-extrabold leading-tight tracking-tight md:text-[44px]">Sprievodca s AI plánom</h1>
      <div className="mt-8 grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <section data-pcard className="rounded-3xl bg-card p-5 elev-card md:p-6" aria-labelledby="rz-w1">
          <h2 id="rz-w1" className="font-display text-lg font-bold tracking-tight">
            Vstupy
          </h2>
          <form ref={formularRef} noValidate onSubmit={vytvorPlan} aria-busy={priebeh !== null}>
            <VstupySprievodcu formular={formular} chyby={chyby} chybaSuboru={chybaSuboru} nazovPdf={pdf?.name ?? null} onZmena={zmenPole} onPdf={zmenPdf} />
            <button
              type="submit"
              disabled={priebeh !== null}
              className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-ink px-5 text-sm font-semibold text-bg disabled:cursor-default disabled:opacity-50"
            >
              Vytvoriť AI plán
            </button>
            <div role="status" data-rz="stav-vstupov">
              {Object.keys(chyby).length > 0 && <RiadokStavu ton="error">Skontrolujte zvýraznené polia.</RiadokStavu>}
            </div>
          </form>
        </section>
        <section data-pcard className="rounded-3xl bg-card p-5 elev-card md:p-6" aria-labelledby="rz-w2" aria-busy={priebeh !== null}>
          <div className="flex items-center gap-3">
            <h2 id="rz-w2" className="font-display text-lg font-bold tracking-tight">
              AI plán – kontrolný zoznam
            </h2>
            <AiTag />
          </div>
          <div role="status" data-rz="stav-planu">
            {priebeh !== null && <RiadokStavu ton="ai">{priebeh}</RiadokStavu>}
            {chybaPlanu && <RiadokStavu ton={chybaPlanuPokojna ? 'warn' : 'error'}>{chybaPlanu}</RiadokStavu>}
            {pohlad?.bezAi && priebeh === null && <RiadokStavu ton="warn">{pohlad.bezAi}</RiadokStavu>}
          </div>
          {!pohlad && priebeh === null && <p className="mt-4 text-sm text-ink-2">Plán sa zobrazí po kliknutí na „Vytvoriť AI plán“.</p>}
          {pohlad && plan && (
            <PlanSprievodcu
              key={plan.id}
              pohlad={pohlad}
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
          )}
        </section>
      </div>
    </main>
  )
}
