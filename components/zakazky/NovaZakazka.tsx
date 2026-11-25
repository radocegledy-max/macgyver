'use client'

import { useRouter } from 'next/navigation'
import { useId, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Button, ButtonLink } from '@/components/ui/Button'
import { Dialog, PATA_DIALOGU_V_TELE } from '@/components/ui/Dialog'
import { Pole } from '@/components/ui/Pole'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { Segmented } from '@/components/ui/Segmented'
import { TichyBlok } from '@/components/ui/TichyBlok'
import { VyberSuboru } from '@/components/ui/VyberSuboru'
import { nahladImportu, zalozZakazku, zalozZakazkuZExcelu, type NahladImportu } from '@/lib/data/zakazky'
import { ukazatVyberFirmy, type FirmaNaVyber } from '@/lib/firmy/vstupy'
import { eur, plural } from '@/lib/kalkulacia/format'
import { TRASY } from '@/lib/moduly'
import { HLASKA_VELKY_SUBOR, MAX_SUBOR_B, MAX_SUBOR_TEXT } from '@/lib/subory'
import { zoskupProblemy } from '@/lib/pohlady/zakazky'
import { ProblemyImportu } from './ProblemyImportu'
import { predvolenaFirmaId, VyberFirmy } from './VyberFirmy'

export type ZdrojZakazky = 'vzor' | 'prazdna' | 'excel' | 'sprievodca'

/** Server action zlyhala skôr, než odpovedala (sieť, limit tela) – pokojná veta namiesto výnimky. */
const CHYBA_ODOSLANIA = `Súbor sa nepodarilo odoslať. Skontrolujte pripojenie a veľkosť súboru (najviac ${MAX_SUBOR_TEXT}) a skúste to znova.`

const ZDROJE: { value: ZdrojZakazky; label: string }[] = [
  { value: 'prazdna', label: 'Prázdna' },
  { value: 'vzor', label: 'Zo vzoru' },
  { value: 'excel', label: 'Z Excelu' },
  { value: 'sprievodca', label: 'S AI sprievodcom' },
]

/** Jedna veta pod výberom spôsobu: čo nová zákazka bude obsahovať. */
const POPIS_ZDROJA: Record<ZdrojZakazky, string> = {
  prazdna: 'Konfigurátory s krokmi, prirážkami a textami zo Správy, zatiaľ bez položiek – vyberiete ich z cenníka.',
  vzor: 'Kópia vzorovej zákazky „VZOR – s klimatizáciami“ so všetkými položkami, cenami a výmerami.',
  excel: `Zákazka zo zošita Excelu (.xlsx, najviac ${MAX_SUBOR_TEXT}). Pred uložením uvidíte, čo importér našiel.`,
  sprievodca: 'Zadáte typ objektu, rozsah a plochu – AI navrhne konfigurátory, výmery a odhad sumy a vy plán pred založením skontrolujete.',
}

export type NovaZakazkaProps = {
  otvoreny: boolean
  /** firmy, ktoré vystavujú ponuku (server stránky Zákazky); výber sa ukáže iba pri dvoch a viac aktívnych */
  firmy: readonly FirmaNaVyber[]
  onZavri: () => void
  /** spôsob založenia na začiatku (paleta Ctrl K: „Založiť zákazku zo vzoru“ …); iný než prázdna rozbalí „Iný spôsob“ */
  zdrojNaZaciatku?: ZdrojZakazky
}

/**
 * Nová zákazka (Koncept 3 §4.1) – krátky dialóg: názov, klient a adresa (nepovinné) → Založiť zákazku → krok 1.
 * Ostatné spôsoby (zo vzoru, z Excelu, s AI sprievodcom) sú schované pod jedným tichým odkazom „Iný spôsob založenia“
 * v tom istom dialógu. Akcie a overenia sú doterajšie (`zalozZakazku`, `nahladImportu`, `zalozZakazkuZExcelu`; import
 * z Excelu má náhľad pred uložením – počet položiek, súčty z enginu a problémy importéra).
 *
 * Pri dvoch a viac aktívnych firmách (kolo k9) je pod klientom voľba **Ponuku vystavuje** (firma – čipy, predvybraná predvolená firma) –
 * ide do prázdnej zákazky, zákazky zo vzoru aj z Excelu. S jednou firmou sa nepýta nič (zákazka dostane predvolenú).
 * AI sprievodca ide vlastnou cestou a použije predvolenú firmu.
 */
export function NovaZakazka({ otvoreny, onZavri, firmy, zdrojNaZaciatku = 'prazdna' }: NovaZakazkaProps) {
  return (
    <Dialog otvoreny={otvoreny} onZavri={onZavri} nadpis="Nová zákazka" rz="nova-zakazka" sirka="siroky">
      <Formular key={zdrojNaZaciatku} zdrojNaZaciatku={zdrojNaZaciatku} firmy={firmy} onZrus={onZavri} />
    </Dialog>
  )
}

function Formular({ zdrojNaZaciatku, firmy, onZrus }: { zdrojNaZaciatku: ZdrojZakazky; firmy: readonly FirmaNaVyber[]; onZrus: () => void }) {
  const router = useRouter()
  const id = useId()
  const [zdroj, setZdroj] = useState<ZdrojZakazky>(zdrojNaZaciatku)
  const [inySposob, setInySposob] = useState(zdrojNaZaciatku !== 'prazdna')
  const [udaje, setUdaje] = useState({ nazov: '', meno: '', adresa: '' })
  const vyberFirmy = ukazatVyberFirmy(firmy)
  const [firmaId, setFirmaId] = useState(() => predvolenaFirmaId(firmy))
  // bez výberu (jedna firma) sa firma neposiela – zákazka dostane predvolenú v databáze
  const zvolenaFirma = vyberFirmy && firmaId ? firmaId : undefined
  // náhľad importu: firma, ktorá nie je platiteľ DPH (kolo k10), má jednu sumu „Spolu“ (= základ z enginu)
  const platitelDph = firmy.find((f) => f.id === firmaId)?.platitelDph ?? true
  const [subor, setSubor] = useState<File | null>(null)
  const [nahlad, setNahlad] = useState<NahladImportu | null>(null)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const poleSuboru = useRef<HTMLInputElement>(null)
  const oblastSposobu = useRef<HTMLDivElement>(null)
  const pracuje = hlasenie?.druh === 'pracuje'

  const formular = () => {
    const f = new FormData()
    if (subor) f.set('subor', subor)
    f.set('nazov', udaje.nazov)
    f.set('klientMeno', udaje.meno)
    f.set('klientAdresa', udaje.adresa)
    if (zvolenaFirma) f.set('firmaId', zvolenaFirma)
    return f
  }

  const skontroluj = async () => {
    // veľkosť sa kontroluje pred odoslaním (server to overí znova); väčší súbor by narazil na limit tela Next.js
    if (subor && subor.size > MAX_SUBOR_B) return setHlasenie({ druh: 'chyba', text: HLASKA_VELKY_SUBOR })
    setHlasenie({ druh: 'pracuje', text: 'Súbor sa kontroluje…' })
    setNahlad(null)
    let v: Awaited<ReturnType<typeof nahladImportu>>
    try {
      v = await nahladImportu(formular())
    } catch {
      return setHlasenie({ druh: 'chyba', text: CHYBA_ODOSLANIA })
    }
    if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.sprava })
    setHlasenie(null)
    setNahlad(v)
  }

  const zaloz = async () => {
    setHlasenie({ druh: 'pracuje', text: 'Zákazka sa zakladá…' })
    let v: Awaited<ReturnType<typeof zalozZakazku>> | Awaited<ReturnType<typeof zalozZakazkuZExcelu>>
    try {
      v =
        zdroj === 'excel'
          ? await zalozZakazkuZExcelu(formular())
          : await zalozZakazku(
              { nazov: udaje.nazov, ...(zvolenaFirma ? { firmaId: zvolenaFirma } : {}), klient: { meno: udaje.meno, adresa: udaje.adresa } },
              zdroj === 'vzor' ? 'vzor' : 'prazdna',
            )
    } catch {
      return setHlasenie({ druh: 'chyba', text: CHYBA_ODOSLANIA })
    }
    if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.sprava })
    setHlasenie({ druh: 'pracuje', text: 'Zákazka je založená, otvára sa…' })
    router.push(TRASY.konfiguratory)
  }

  const zmenZdroj = (z: ZdrojZakazky) => {
    setZdroj(z)
    setHlasenie(null)
  }

  return (
    <form
      noValidate
      aria-label="Nová zákazka"
      onSubmit={(e) => {
        e.preventDefault()
        if (zdroj === 'sprievodca') router.push(TRASY.novy)
        else if (zdroj === 'excel' && !nahlad) void skontroluj()
        else void zaloz()
      }}
    >
      {inySposob && (
        <div ref={oblastSposobu} id={`${id}-sposob`} data-rz="iny-sposob" className="mb-5">
          <Segmented label="Spôsob založenia" value={zdroj} onChange={zmenZdroj} options={ZDROJE} className="flex-wrap" />
          <p className="mt-2 px-1 text-[13px] font-medium text-ink-2" data-rz="popis-zdroja">
            {POPIS_ZDROJA[zdroj]}
          </p>
        </div>
      )}

      {zdroj !== 'sprievodca' && (
        <div className="grid gap-4 md:grid-cols-2">
          <Pole
            popis="Názov zákazky"
            value={udaje.nazov}
            onChange={(e) => setUdaje({ ...udaje, nazov: e.target.value })}
            required
            data-autofocus=""
            placeholder="napr. Byt Nováková – kúpeľňa"
            className="md:col-span-2"
          />
          <Pole popis="Klient (nepovinné)" value={udaje.meno} onChange={(e) => setUdaje({ ...udaje, meno: e.target.value })} placeholder="napr. Ján Novák" />
          <Pole popis="Adresa (nepovinné)" value={udaje.adresa} onChange={(e) => setUdaje({ ...udaje, adresa: e.target.value })} placeholder="napr. Hlavná 1, Bratislava" />
          {vyberFirmy && <VyberFirmy firmy={firmy} value={firmaId} onVyber={setFirmaId} className="md:col-span-2" />}
          {zdroj === 'excel' && (
            <label className="flex flex-col gap-1.5 text-sm font-semibold md:col-span-2">
              Súbor Excelu
              <VyberSuboru
                ref={poleSuboru}
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                nazovSuboru={subor?.name ?? null}
                onChange={(e) => {
                  const novy = e.target.files?.[0] ?? null
                  setSubor(novy)
                  setNahlad(null)
                  setHlasenie(novy && novy.size > MAX_SUBOR_B ? { druh: 'chyba', text: HLASKA_VELKY_SUBOR } : null)
                }}
                className="font-normal"
              />
            </label>
          )}
        </div>
      )}

      {zdroj === 'excel' && nahlad && (
        <TichyBlok as="section" aria-label="Náhľad importu" data-rz="nahlad-importu" className="mt-4">
          <p className="text-sm font-medium">
            <span className="font-bold">{nahlad.nazovSuboru}</span> · {plural(nahlad.pocetPoloziek, 'položka', 'položky', 'položiek')} ·{' '}
            {plural(nahlad.prehlad.filter((h) => h.harok !== null).length, 'hárok', 'hárky', 'hárkov')}
          </p>
          <dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-6 gap-y-1 text-sm md:max-w-md">
            {platitelDph ? (
              <>
                <dt className="font-medium text-ink-2">Spolu bez DPH</dt>
                <dd className="text-right font-bold num">{eur(nahlad.sumy.bezDph)}</dd>
                <dt className="font-medium text-ink-2">Spolu s DPH</dt>
                <dd className="text-right font-bold num">{eur(nahlad.sumy.sDph)}</dd>
              </>
            ) : (
              <>
                <dt className="font-medium text-ink-2">Spolu</dt>
                <dd className="text-right font-bold num">{eur(nahlad.sumy.bezDph)}</dd>
              </>
            )}
            <dt className="font-medium text-ink-2">Zisk</dt>
            <dd className="text-right font-bold num">{eur(nahlad.sumy.zisk)}</dd>
          </dl>
          <div className="mt-4 border-t border-line-2 pt-3">
            <h3 className="text-[14px] font-extrabold">
              Čo importér našiel <span className="font-bold text-ink-2 num">({nahlad.problemy.length})</span>
            </h3>
            <ProblemyImportu skupiny={zoskupProblemy(nahlad.problemy)} />
          </div>
        </TichyBlok>
      )}

      {!inySposob && (
        <Button
          variant="link"
          size="tight"
          aria-expanded={false}
          data-rz="iny-sposob-odkaz"
          onClick={() => {
            // odkaz zmizne – focus na vybraný spôsob v rozbalenej časti (hore v dialógu)
            flushSync(() => setInySposob(true))
            oblastSposobu.current?.querySelector<HTMLElement>('button[aria-pressed="true"]')?.focus()
          }}
          className="mt-3 -ml-2"
        >
          Iný spôsob založenia
        </Button>
      )}

      <RiadokStavu hlasenie={hlasenie} />

      <div className={PATA_DIALOGU_V_TELE}>
        <Button variant="quiet" onClick={onZrus}>
          Zrušiť
        </Button>
        {zdroj === 'excel' && nahlad && (
          <Button
            variant="secondary"
            disabled={pracuje}
            onClick={() => {
              setNahlad(null)
              setSubor(null)
              if (poleSuboru.current) poleSuboru.current.value = ''
            }}
          >
            Iný súbor
          </Button>
        )}
        {zdroj === 'sprievodca' ? (
          <ButtonLink href={TRASY.novy}>Otvoriť sprievodcu</ButtonLink>
        ) : zdroj === 'excel' && !nahlad ? (
          <Button type="submit" disabled={pracuje || !subor || subor.size > MAX_SUBOR_B}>
            Skontrolovať súbor
          </Button>
        ) : (
          <Button type="submit" disabled={pracuje}>
            {zdroj === 'excel' ? 'Založiť zákazku z Excelu' : 'Založiť zákazku'}
          </Button>
        )}
      </div>
    </form>
  )
}
