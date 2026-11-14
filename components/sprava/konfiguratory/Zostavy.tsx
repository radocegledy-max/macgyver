'use client'

import { useCallback, useMemo, useState } from 'react'
import { PridanieDoCiselnika } from '@/components/sprava/ciselniky/EditorRiadku'
import { BoxCasti, TeloBoxu } from '@/components/nastavenia/spolocne'
import { OznamPoradia, TlacidlaPoradia, usePoradie } from '@/components/sprava/ciselniky/Poradie'
import { Pole } from '@/components/ui/Pole'
import { Button } from '@/components/ui/Button'
import { Chip } from '@/components/ui/Chip'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { plural } from '@/lib/kalkulacia/format'
import { zalozZostavu, zoradZostavy } from '@/lib/sprava/akcie'
import type { BeznaVymera, PolozkaKonfiguratora, Zostava } from '@/lib/sprava/typy'
import { zostavaSchema } from '@/lib/sprava/vstupy'
import { useStavZoServera } from '../useStavZoServera'
import { PanelZostavySpravy } from './PanelZostavySpravy'

/** Štítok stĺpca tabuľky v boxe časti (tabuľka ide od okraja po okraj boxu, hlavička hore). */
const STLPEC = 'border-b border-line bg-hlavicka py-2.5 text-left stitok-stlpca text-ink-2'
/** Bunka s oddeľovačom nad riadkom (okrem prvého). */
const BUNKA = 'h-16 border-t border-line-2 py-2.5 align-middle [tr:first-child>&]:border-t-0'
/** Vodorovné odsadenie: prvý stĺpec 20 px od okraja boxu, ostatné 12 px; stĺpce s ovládaním na mobile tesnejšie. */
const PRVY = 'pl-5 pr-3'
const DALSI = 'px-3'
const OVLADANIE = 'px-0.5 md:px-3'

export type ZostavyKonfiguratoraProps = {
  modulKod: string
  nazovModulu: string
  zostavy: Zostava[]
  bezneVymery: BeznaVymera[]
  /** aktívne položky cenníka konfigurátora (pridanie do zostavy hľadaním) */
  cennik: PolozkaKonfiguratora[]
}

/**
 * Správa → Konfigurátory → jeden konfigurátor → Zostavy (iba Admin; Vzhľad B): box časti s tabuľkou zostáv (poradie,
 * názov a popis, počet položiek, stav, Hore / Dole, Upraviť) a pod ňou „Nová zostava“. Úprava v paneli (názov, popis,
 * aktívna, položky z cenníka s pravidlom množstva, voliteľnosťou a skupinou alternatív, poradie, odobrať; kópia
 * a zmazanie). Pod 768 px nie je stĺpec Por., počet položiek a stav sú pod názvom a Upraviť je iba ikona.
 */
export function ZostavyKonfiguratora({ modulKod, nazovModulu, zostavy: zoServera, bezneVymery, cennik }: ZostavyKonfiguratoraProps) {
  const [zostavy, setZostavy] = useStavZoServera(zoServera)
  const [otvorena, setOtvorena] = useState<string | null>(null)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const cennikPodlaId = useMemo(() => new Map(cennik.map((p) => [p.id, p])), [cennik])

  const zorad = useCallback(
    async (ids: string[]) => {
      const v = await zoradZostavy(modulKod, ids)
      return v.ok ? { ok: true as const, zoznam: v.zostavy } : { ok: false as const, sprava: v.sprava }
    },
    [modulKod],
  )
  const onChyba = useCallback((sprava: string) => setHlasenie({ druh: 'chyba', text: sprava }), [])
  const { posun, oznam, kontajner, uklada } = usePoradie({ polozky: zostavy, nastav: setZostavy, kluc: (z: Zostava) => z.id, nazov: (z: Zostava) => z.nazov, uloz: zorad, onChyba })
  const zostava = zostavy.find((z) => z.id === otvorena) ?? null

  return (
    // „Nová zostava“ stojí pod boxom tabuľky ako „Nová sekcia“ (Kroky) a „Nová merná jednotka“ – formulár, ktorý
    // rozbalí, je vlastný box (nie box v boxe)
    <div data-rz="zostavy-konfiguratora">
      <BoxCasti
        nadpis="Zostavy"
        popis="Hotové sady položiek z cenníka tohto konfigurátora, ktoré rozpočtár v skladaní pridá jedným tlačidlom. Množstvo každej položky sa vezme z výmery zákazky, z pevného čísla alebo z cenníka."
      >
        {zostavy.length === 0 ? (
          <TeloBoxu>
            <p role="status" className="text-sm font-medium text-ink-2">
              Konfigurátor zatiaľ nemá žiadnu zostavu – napríklad sadu prác, ktorú dávate takmer do každej zákazky.
            </p>
          </TeloBoxu>
        ) : (
          <div ref={kontajner} aria-busy={uklada || undefined} data-rz="zoznam-zostav">
            <table aria-label={`Zostavy konfigurátora ${nazovModulu}`} className="w-full border-separate border-spacing-0 text-left">
              <thead>
                <tr>
                  <th scope="col" className={cx(STLPEC, PRVY, 'hidden w-16 md:table-cell')}>
                    Por.
                  </th>
                  <th scope="col" className={cx(STLPEC, DALSI, 'max-md:pl-5')}>
                    Zostava
                  </th>
                  <th scope="col" className={cx(STLPEC, DALSI, 'hidden text-right md:table-cell')}>
                    Položky
                  </th>
                  <th scope="col" className={cx(STLPEC, DALSI, 'hidden md:table-cell')}>
                    Stav
                  </th>
                  <th scope="col" className={cx(STLPEC, OVLADANIE, 'w-24')}>
                    <span className="max-md:sr-only">Poradie</span>
                  </th>
                  <th scope="col" className={cx(STLPEC, OVLADANIE, 'w-12 pr-2 md:w-28 md:pr-5')}>
                    <span className="sr-only">Úprava</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {zostavy.map((z, i) => {
                  const vynecha = z.polozky.some((p) => !p.aktivna || p.modulKod !== modulKod)
                  const polozkyText = plural(z.polozky.length, 'položka', 'položky', 'položiek')
                  return (
                    <tr key={z.id} data-zostava={z.id}>
                      <td className={cx(BUNKA, PRVY, 'hidden text-sm font-extrabold text-ink-2 num md:table-cell')}>
                        <span className="sr-only">Poradie </span>
                        {i + 1}.
                      </td>
                      <td className={cx(BUNKA, DALSI, 'max-md:pl-5')}>
                        <span className={cx('block text-[15px] font-bold [overflow-wrap:anywhere]', z.aktivna ? 'text-ink' : 'text-ink-2')}>{z.nazov}</span>
                        {z.popis && <span className="line-clamp-2 block text-sm font-medium text-ink-2 [overflow-wrap:anywhere]">{z.popis}</span>}
                        <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium text-ink-2 md:hidden">
                          <span className="num">{polozkyText}</span>
                          {!z.aktivna && <Chip>neaktívna</Chip>}
                        </span>
                        {vynecha && <span className="mt-0.5 block text-[13px] font-bold text-warn-ink md:hidden">niektorá sa vynechá</span>}
                      </td>
                      <td className={cx(BUNKA, DALSI, 'hidden text-right md:table-cell')}>
                        <span className="block font-semibold num">{polozkyText}</span>
                        {vynecha && <span className="block text-[13px] font-bold text-warn-ink">niektorá sa vynechá</span>}
                      </td>
                      <td className={cx(BUNKA, DALSI, 'hidden md:table-cell')}>{z.aktivna ? <span className="text-sm font-medium text-ink-2">aktívna</span> : <Chip>neaktívna</Chip>}</td>
                      <td className={cx(BUNKA, OVLADANIE, 'py-1')}>
                        <TlacidlaPoradia nazov={z.nazov} kluc={z.id} prvy={i === 0} posledny={i === zostavy.length - 1} onPosun={(smer) => posun(i, smer)} />
                      </td>
                      <td className={cx(BUNKA, OVLADANIE, 'py-1 pr-2 text-right md:pr-5')}>
                        {/* na mobile iba ikona (názov pre čítačku ostáva) – stĺpec Zostava má viac miesta */}
                        <Button variant="quiet" size="tight" aria-haspopup="dialog" aria-label={`Upraviť zostavu ${z.nazov}`} onClick={() => setOtvorena(z.id)} className="max-md:size-11 max-md:px-0">
                          <Icon name="ceruzka" size={16} />
                          <span className="max-md:sr-only">Upraviť</span>
                        </Button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </BoxCasti>
      <OznamPoradia text={oznam} />
      <RiadokStavu hlasenie={hlasenie} />
      <NovaZostava
        modulKod={modulKod}
        zostavy={zostavy}
        onPridana={(zoznam, nova) => {
          setZostavy(zoznam)
          setHlasenie({ druh: 'ok', text: `Zostava „${nova.nazov}“ je založená – pridajte do nej položky z cenníka.` })
          setOtvorena(nova.id)
        }}
      />
      {zostava && (
        <PanelZostavySpravy
          key={zostava.id}
          zostava={zostava}
          bezneVymery={bezneVymery}
          cennik={cennik}
          cennikPodlaId={cennikPodlaId}
          onZoznam={setZostavy}
          onHlasenie={setHlasenie}
          onOtvor={setOtvorena}
          onZavri={() => setOtvorena(null)}
        />
      )}
    </div>
  )
}

function NovaZostava({ modulKod, zostavy, onPridana }: { modulKod: string; zostavy: readonly Zostava[]; onPridana: (zoznam: Zostava[], nova: Zostava) => void }) {
  const [nazov, setNazov] = useState('')
  const [popis, setPopis] = useState('')
  const [chyby, setChyby] = useState<{ nazov?: string; popis?: string }>({})
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  return (
    <PridanieDoCiselnika
      nazov="Nová zostava"
      tlacidlo="Založiť zostavu"
      hlasenie={hlasenie}
      onPridaj={async () => {
        const v = zostavaSchema.safeParse({ modulKod, nazov, popis })
        if (!v.success) {
          const c: { nazov?: string; popis?: string } = {}
          for (const i of v.error.issues) if (i.path[0] === 'nazov' || i.path[0] === 'popis') c[i.path[0]] ??= i.message
          return setChyby(c)
        }
        const ista = zostavy.find((z) => z.nazov.toLocaleLowerCase('sk') === v.data.nazov.toLocaleLowerCase('sk'))
        if (ista) return setChyby({ nazov: `Zostava „${ista.nazov}“ už v tomto konfigurátore je.` })
        setChyby({})
        setHlasenie({ druh: 'pracuje', text: 'Zakladá sa…' })
        const o = await zalozZostavu({ modulKod, nazov, popis })
        if (!o.ok) {
          setHlasenie(null)
          return o.pole === 'nazov' || o.pole === 'popis' ? setChyby({ [o.pole]: o.sprava }) : setHlasenie({ druh: 'chyba', text: o.sprava })
        }
        setHlasenie(null)
        setNazov('')
        setPopis('')
        if (o.zostava) onPridana(o.zostavy, o.zostava)
      }}
    >
      <Pole
        popis="Názov zostavy"
        value={nazov}
        onChange={(e) => {
          setNazov(e.currentTarget.value)
          setChyby((c) => ({ ...c, nazov: undefined }))
        }}
        chyba={chyby.nazov ?? null}
        maxLength={200}
        placeholder="napr. Maľovanie bytu"
        className="flex-1 basis-56"
      />
      <Pole
        popis="Krátky popis (nepovinný)"
        value={popis}
        onChange={(e) => {
          setPopis(e.currentTarget.value)
          setChyby((c) => ({ ...c, popis: undefined }))
        }}
        chyba={chyby.popis ?? null}
        maxLength={320}
        placeholder="napr. Penetrácia a maľba stien a stropov"
        className="flex-[2] basis-64"
      />
    </PridanieDoCiselnika>
  )
}
