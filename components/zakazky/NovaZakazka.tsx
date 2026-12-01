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
import { zalozZakazkuSoSkriptom } from '@/lib/agent/akcie'
import { ZAPNUTE } from '@/lib/agent/texty'
import { odlozVratenie } from '@/lib/sprievodca/vratenie'
import { CIP, CIP_VOLNY, CIP_VYBRANY } from '@/components/ui/Volba'
import { TRIEDA_STITKU } from '@/components/ui/Pole'
import { cx } from '@/components/ui/cx'
import { ukazatVyberFirmy, type FirmaNaVyber } from '@/lib/firmy/vstupy'
import { eur, plural } from '@/lib/kalkulacia/format'
import { TRASY } from '@/lib/moduly'
import { HLASKA_VELKY_SUBOR, MAX_SUBOR_B, MAX_SUBOR_TEXT } from '@/lib/subory'
import { useInterneUdaje } from '@/lib/interne-udaje'
import { zoskupProblemy } from '@/lib/pohlady/zakazky'
import { vetaPrevzatychKontaktov, type KlientZakazky } from '@/lib/data/klienti'
import { PoleKlienta } from './PoleKlienta'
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
  prazdna: 'Konfigurátory s krokmi, prirážkami a textami zo Správy, zatiaľ prázdne – poskladáte ich dlaždicami.',
  vzor: 'Kópia vzorovej zákazky „VZOR – s klimatizáciami“ so všetkými položkami, cenami a výmerami.',
  excel: `Zákazka zo zošita Excelu (.xlsx, najviac ${MAX_SUBOR_TEXT}). Pred uložením uvidíte, čo importér našiel.`,
  sprievodca: 'Zadáte typ objektu, rozsah a plochu – AI navrhne konfigurátory, výmery a odhad sumy a vy plán pred založením skontrolujete.',
}

/** Skript firmy na výber v riadku „Začať skriptom“ (aktívne skripty – `stavAgenta`). */
export type SkriptNovejZakazky = { id: string; nazov: string; popis: string }

export type NovaZakazkaProps = {
  otvoreny: boolean
  /** firmy, ktoré vystavujú ponuku (server stránky Zákazky); výber sa ukáže iba pri dvoch a viac aktívnych */
  firmy: readonly FirmaNaVyber[]
  onZavri: () => void
  /** spôsob založenia na začiatku (paleta Ctrl K: „Založiť zákazku zo vzoru“ …); iný než prázdna rozbalí „Iný spôsob“ */
  zdrojNaZaciatku?: ZdrojZakazky
  /** aktívne skripty firmy – riadok „Začať skriptom“ pri prázdnej zákazke (bez skriptov riadok nie je) */
  skripty?: readonly SkriptNovejZakazky[]
  /** predvyplnený názov (príkaz agenta „nová zákazka <názov>“) */
  nazovNaZaciatku?: string
  /** skript zvolený v paneli agenta (čip skriptu na Zákazkách); inak nič zvolené */
  skriptNaZaciatku?: string | null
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
export function NovaZakazka({ otvoreny, onZavri, firmy, zdrojNaZaciatku = 'prazdna', skripty = [], nazovNaZaciatku = '', skriptNaZaciatku = null }: NovaZakazkaProps) {
  const skript = skripty.some((s) => s.id === skriptNaZaciatku) ? skriptNaZaciatku : null
  return (
    <Dialog otvoreny={otvoreny} onZavri={onZavri} nadpis="Nová zákazka" rz="nova-zakazka" sirka="siroky">
      <Formular
        key={`${zdrojNaZaciatku}|${nazovNaZaciatku}|${skript ?? ''}`}
        zdrojNaZaciatku={zdrojNaZaciatku}
        firmy={firmy}
        onZrus={onZavri}
        skripty={skripty}
        nazovNaZaciatku={nazovNaZaciatku}
        skriptNaZaciatku={skript}
      />
    </Dialog>
  )
}

/**
 * „Začať skriptom“ (kolo k10): čipy aktívnych skriptov firmy, nič vybrané vopred; klik vyberie skript, ďalší klik na
 * ten istý ho zruší. Zákazka sa potom založí a skript použije v jednej transakcii.
 */
function ZacatSkriptom({ skripty, value, onVyber }: { skripty: readonly SkriptNovejZakazky[]; value: string | null; onVyber: (id: string | null) => void }) {
  const id = useId()
  const zvoleny = skripty.find((s) => s.id === value) ?? null
  return (
    <div className="md:col-span-2" data-rz="zacat-skriptom">
      <p id={id} className={cx(TRIEDA_STITKU, 'mb-1.5')}>
        Začať skriptom <span className="font-medium text-ink-2">(nepovinné)</span>
      </p>
      <div role="group" aria-labelledby={id} className="flex min-w-0 flex-wrap items-center gap-2">
        {skripty.map((s) => (
          <button
            key={s.id}
            type="button"
            data-rz="skript-novej-zakazky"
            aria-pressed={s.id === value}
            title={s.popis || undefined}
            onClick={() => onVyber(s.id === value ? null : s.id)}
            className={cx(CIP, s.id === value ? CIP_VYBRANY : CIP_VOLNY)}
          >
            <span className="block max-w-[15rem] truncate">{s.nazov}</span>
          </button>
        ))}
      </div>
      <p className="mt-2 px-1 text-[13px] font-medium text-ink-2" aria-live="polite">
        {zvoleny
          ? `Skript „${zvoleny.nazov}“ hneď pridá, čo v ňom je.${zvoleny.popis ? ` ${zvoleny.popis}` : ''} Vrátiť sa dá jedným klikom.`
          : 'Bez skriptu začnete s prázdnou zákazkou.'}
      </p>
    </div>
  )
}

function Formular({
  zdrojNaZaciatku,
  firmy,
  onZrus,
  skripty,
  nazovNaZaciatku,
  skriptNaZaciatku,
}: {
  zdrojNaZaciatku: ZdrojZakazky
  firmy: readonly FirmaNaVyber[]
  onZrus: () => void
  skripty: readonly SkriptNovejZakazky[]
  nazovNaZaciatku: string
  skriptNaZaciatku: string | null
}) {
  const router = useRouter()
  const id = useId()
  const [zdroj, setZdroj] = useState<ZdrojZakazky>(zdrojNaZaciatku)
  const [interne] = useInterneUdaje()
  const [inySposob, setInySposob] = useState(zdrojNaZaciatku !== 'prazdna')
  const [udaje, setUdaje] = useState({ nazov: nazovNaZaciatku, meno: '', adresa: '' })
  // klient vybraný z predošlých zákaziek (kolo k24 a-B6) – jeho kontakty pôjdu so zákazkou, kým sa meno nezmení
  const [vybranyKlient, setVybranyKlient] = useState<KlientZakazky | null>(null)
  const kontakty = vybranyKlient && vybranyKlient.meno === udaje.meno ? vybranyKlient : null
  const klient = {
    meno: udaje.meno,
    adresa: udaje.adresa,
    ...(kontakty ? { email: kontakty.email, telefon: kontakty.telefon, ico: kontakty.ico, dic: kontakty.dic, icDph: kontakty.icDph, vies: kontakty.vies } : {}),
  }
  const [skriptId, setSkriptId] = useState<string | null>(skriptNaZaciatku)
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
    if (kontakty) {
      const { email, telefon, ico, dic, icDph, vies } = kontakty
      f.set('klientKontakty', JSON.stringify({ email, telefon, ico, dic, icDph, vies }))
    }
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

  const zalozSoSkriptom = async (id: string) => {
    setHlasenie({ druh: 'pracuje', text: 'Zákazka sa zakladá a skript sa používa…' })
    let v: Awaited<ReturnType<typeof zalozZakazkuSoSkriptom>>
    try {
      v = await zalozZakazkuSoSkriptom({ nazov: udaje.nazov, ...(zvolenaFirma ? { firmaId: zvolenaFirma } : {}), klient }, id)
    } catch {
      return setHlasenie({ druh: 'chyba', text: CHYBA_ODOSLANIA })
    }
    if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.sprava })
    // výsledok skriptu s „Vrátiť“ ukáže krok 1 (hláška nad obrazovkou, ako po pláne sprievodcu)
    if (v.inverzne.length > 0) {
      odlozVratenie({
        verziaId: v.verziaId,
        inverzne: v.inverzne,
        texty: {
          zalozene: [`Zákazka je založená so skriptom „${v.nazovSkriptu}“. ${v.vety.hlavna}`, ...v.vety.dalsie.filter((x) => !x.startsWith(ZAPNUTE))].join(' '),
          akcia: 'Vrátiť',
          vratene: 'Skript je vrátený – zákazka je prázdna.',
          nevratene: 'Skript sa nepodarilo vrátiť',
        },
      })
    }
    setHlasenie({ druh: 'pracuje', text: 'Zákazka je založená, otvára sa…' })
    router.push(TRASY.konfiguratory)
  }

  const zaloz = async () => {
    if (zdroj === 'prazdna' && skriptId && skripty.some((s) => s.id === skriptId)) return zalozSoSkriptom(skriptId)
    setHlasenie({ druh: 'pracuje', text: 'Zákazka sa zakladá…' })
    let v: Awaited<ReturnType<typeof zalozZakazku>> | Awaited<ReturnType<typeof zalozZakazkuZExcelu>>
    try {
      v =
        zdroj === 'excel'
          ? await zalozZakazkuZExcelu(formular())
          : await zalozZakazku(
              { nazov: udaje.nazov, ...(zvolenaFirma ? { firmaId: zvolenaFirma } : {}), klient },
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
          <PoleKlienta
            popis="Klient (nepovinné)"
            value={udaje.meno}
            onChange={(meno) => setUdaje({ ...udaje, meno })}
            onVyber={(k) => {
              setUdaje({ ...udaje, meno: k.meno, adresa: k.adresa })
              setVybranyKlient(k)
            }}
            okrem={udaje}
            placeholder="napr. Ján Novák"
          />
          <Pole popis="Adresa (nepovinné)" value={udaje.adresa} onChange={(e) => setUdaje({ ...udaje, adresa: e.target.value })} placeholder="napr. Hlavná 1, Bratislava" />
          {kontakty && vetaPrevzatychKontaktov(kontakty) && (
            <p data-rz="prevzate-kontakty" className="-mt-1 px-1 text-[13px] font-medium text-ink-2 md:col-span-2">
              {vetaPrevzatychKontaktov(kontakty)}
            </p>
          )}
          {vyberFirmy && <VyberFirmy firmy={firmy} value={firmaId} onVyber={setFirmaId} className="md:col-span-2" />}
          {zdroj === 'prazdna' && skripty.length > 0 && <ZacatSkriptom skripty={skripty} value={skriptId} onVyber={setSkriptId} />}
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
            {/* zisk je interný údaj – iba pri zapnutom „Zobraziť náklad a zisk“ (kolo k20 C4) */}
            {interne && (
              <>
                <dt className="font-medium text-ink-2">Zisk</dt>
                <dd className="text-right font-bold num">{eur(nahlad.sumy.zisk)}</dd>
              </>
            )}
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
