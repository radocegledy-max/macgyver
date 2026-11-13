'use client'

import { useCallback, useId, useMemo, useState } from 'react'
import { PridanieDoCiselnika } from '@/components/sprava/ciselniky/EditorRiadku'
import { OznamPoradia, TlacidlaPoradia, usePoradie } from '@/components/sprava/ciselniky/Poradie'
import { HLAVICKA_STLPCOV, PoleSpravy } from '@/components/sprava/ciselniky/spolocne'
import { Button } from '@/components/ui/Button'
import { Chip } from '@/components/ui/Chip'
import { cx } from '@/components/ui/cx'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { plural } from '@/lib/kalkulacia/format'
import { zalozZostavu, zoradZostavy } from '@/lib/sprava/akcie'
import type { BeznaVymera, PolozkaKonfiguratora, Zostava } from '@/lib/sprava/typy'
import { zostavaSchema } from '@/lib/sprava/vstupy'
import { useStavZoServera } from '../useStavZoServera'
import { PanelZostavySpravy } from './PanelZostavySpravy'

/** Stĺpce zoznamu od 768 px: poradie · zostava · položky · stav · Hore/Dole · Upraviť. */
const STLPCE = 'md:grid-cols-[32px_minmax(0,1.6fr)_minmax(0,0.6fr)_96px_88px_104px]'

export type ZostavyKonfiguratoraProps = {
  modulKod: string
  nazovModulu: string
  zostavy: Zostava[]
  bezneVymery: BeznaVymera[]
  /** aktívne položky cenníka konfigurátora (pridanie do zostavy hľadaním) */
  cennik: PolozkaKonfiguratora[]
}

/**
 * Správa → Konfigurátory → jeden konfigurátor → Zostavy (iba Admin): zoznam zostáv (názov, popis, počet položiek,
 * aktívna) s poradím Hore / Dole, úprava v paneli (názov, popis, aktívna, položky z cenníka s pravidlom množstva,
 * voliteľnosťou a skupinou alternatív, poradie, odobrať; kópia a zmazanie) a nová zostava.
 */
export function ZostavyKonfiguratora({ modulKod, nazovModulu, zostavy: zoServera, bezneVymery, cennik }: ZostavyKonfiguratoraProps) {
  const id = useId()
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
    <section aria-labelledby={`${id}-n`} data-rz="zostavy-konfiguratora">
      <div className="max-w-2xl">
        <h2 id={`${id}-n`} className="text-lg font-bold leading-7 text-ink">
          Zostavy
        </h2>
        <p className="mt-1 text-sm text-ink-2">
          Hotové sady položiek z cenníka tohto konfigurátora, ktoré rozpočtár v skladaní pridá jedným tlačidlom. Množstvo každej položky sa vezme z výmery
          zákazky, z pevného čísla alebo z cenníka.
        </p>
      </div>
      <RiadokStavu hlasenie={hlasenie} />
      {zostavy.length === 0 ? (
        <p role="status" className="mt-4 rounded-card bg-card-2 px-[18px] py-4 text-sm text-ink-2">
          Konfigurátor zatiaľ nemá žiadnu zostavu – napríklad sadu prác, ktorú dávate takmer do každej zákazky.
        </p>
      ) : (
        <div ref={kontajner} aria-busy={uklada || undefined} className="mt-4" data-rz="zoznam-zostav">
          <div aria-hidden="true" className={cx(HLAVICKA_STLPCOV, 'md:grid', STLPCE)}>
            <span>Por.</span>
            <span>Zostava</span>
            <span>Položky</span>
            <span>Stav</span>
            <span>Poradie</span>
            <span />
          </div>
          <ul aria-label={`Zostavy konfigurátora ${nazovModulu}`} className="border-b border-line">
            {zostavy.map((z, i) => (
              <li key={z.id} data-zostava={z.id} className="border-t border-line">
                <div className={cx('grid min-h-11 grid-cols-[32px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-1 py-2', STLPCE)}>
                  <span className="row-start-1 self-start pt-0.5 text-sm text-ink-2 num md:col-start-1 md:self-center md:pt-0">
                    <span className="sr-only">Poradie </span>
                    {i + 1}.
                  </span>
                  <span className="col-start-2 row-start-1 min-w-0 md:contents">
                    <span className="block min-w-0 md:col-start-2 md:row-start-1">
                      <span className={cx('block text-[15px] font-semibold [overflow-wrap:anywhere]', z.aktivna ? 'text-ink' : 'text-ink-2')}>{z.nazov}</span>
                      {z.popis && <span className="block text-sm text-ink-2 [overflow-wrap:anywhere] md:line-clamp-2">{z.popis}</span>}
                    </span>
                    <span className="block text-sm text-ink-2 num md:col-start-3 md:row-start-1 md:text-[15px]">
                      {plural(z.polozky.length, 'položka', 'položky', 'položiek')}
                      {z.polozky.some((p) => !p.aktivna || p.modulKod !== modulKod) && <span className="block text-[13px] font-medium text-warn-ink">niektorá sa vynechá</span>}
                    </span>
                  </span>
                  <span className="col-start-3 row-start-1 self-start md:col-start-6 md:self-center md:justify-self-end">
                    <Button variant="quiet" size="tight" aria-haspopup="dialog" aria-label={`Upraviť zostavu ${z.nazov}`} onClick={() => setOtvorena(z.id)}>
                      Upraviť
                    </Button>
                  </span>
                  <span className="col-span-2 col-start-2 row-start-2 flex items-center justify-between gap-2 md:contents">
                    <span className="md:col-start-4 md:row-start-1">{!z.aktivna && <Chip>neaktívna</Chip>}</span>
                    <TlacidlaPoradia
                      nazov={z.nazov}
                      kluc={z.id}
                      prvy={i === 0}
                      posledny={i === zostavy.length - 1}
                      onPosun={(smer) => posun(i, smer)}
                      className="md:col-start-5 md:row-start-1"
                    />
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
      <OznamPoradia text={oznam} />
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
    </section>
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
      <PoleSpravy
        popis="Názov zostavy"
        naSivom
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
      <PoleSpravy
        popis="Krátky popis (nepovinný)"
        naSivom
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
