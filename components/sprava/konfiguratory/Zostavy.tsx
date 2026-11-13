'use client'

import { useCallback, useId, useMemo, useState } from 'react'
import { KARTA_SPRAVY, NADPIS_KARTY } from '@/components/nastavenia/spolocne'
import { PridanieDoCiselnika } from '@/components/sprava/ciselniky/EditorRiadku'
import { OznamPoradia, TlacidlaPoradia, usePoradie } from '@/components/sprava/ciselniky/Poradie'
import { HLAVICKA_STLPCOV, PoleSpravy } from '@/components/sprava/ciselniky/spolocne'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { Stitok } from '@/components/zakazky/spolocne'
import { plural } from '@/lib/kalkulacia/format'
import { zalozZostavu, zoradZostavy } from '@/lib/sprava/akcie'
import type { BeznaVymera, PolozkaKonfiguratora, Zostava } from '@/lib/sprava/typy'
import { zostavaSchema } from '@/lib/sprava/vstupy'
import { useStavZoServera } from '../useStavZoServera'
import { PanelZostavySpravy } from './PanelZostavySpravy'

/** Stĺpce zoznamu od 768 px: poradie · zostava · položky · stav · Hore/Dole · Upraviť. */
const STLPCE = 'md:grid-cols-[32px_minmax(0,1.6fr)_minmax(0,0.6fr)_104px_88px_104px]'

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
    <section id="zostavy" aria-labelledby={`${id}-n`} className={cx('mt-4 scroll-mt-24', KARTA_SPRAVY, 'max-md:p-3')} data-pcard data-rz="zostavy-konfiguratora">
      <div className="max-w-2xl max-md:px-2 max-md:pt-2">
        <h2 id={`${id}-n`} className={NADPIS_KARTY}>
          Zostavy
        </h2>
        <p className="mt-1 text-sm text-ink-2">
          Hotové sady položiek z cenníka tohto konfigurátora, ktoré rozpočtár pridá do ponuky jedným výberom. Množstvo každej položky sa vezme z výmery
          zákazky, z pevného čísla alebo z cenníka. Zákazky, ktoré už sú, sa nezmenia.
        </p>
      </div>
      <RiadokStavu hlasenie={hlasenie} className="max-md:px-2" />
      {zostavy.length === 0 ? (
        <p role="status" className="px-2 py-6 text-sm text-ink-2">
          Konfigurátor zatiaľ nemá žiadnu zostavu. Založte prvú nižšie – napríklad sadu prác, ktorú dávate takmer do každej zákazky.
        </p>
      ) : (
        <div ref={kontajner} aria-busy={uklada || undefined} className="mt-3" data-rz="zoznam-zostav">
          <div aria-hidden="true" className={cx(HLAVICKA_STLPCOV, 'md:grid', STLPCE)}>
            <span>Por.</span>
            <span>Zostava</span>
            <span>Položky</span>
            <span>Stav</span>
            <span>Poradie</span>
            <span />
          </div>
          <ul aria-label={`Zostavy konfigurátora ${nazovModulu}`}>
            {zostavy.map((z, i) => (
              <li key={z.id} data-zostava={z.id} className="border-b border-line last:border-b-0">
                <div className={cx('grid min-h-11 grid-cols-[32px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-xl px-2 py-2', STLPCE, !z.aktivna && 'opacity-80')}>
                  <span className="row-start-1 self-start pt-0.5 text-[13px] text-ink-3 num md:col-start-1 md:self-center md:pt-0">
                    <span className="sr-only">Poradie </span>
                    {i + 1}.
                  </span>
                  <span className="col-start-2 row-start-1 min-w-0 md:contents">
                    <span className="block min-w-0 md:col-start-2 md:row-start-1">
                      <span className="block text-sm font-semibold [overflow-wrap:anywhere]">{z.nazov}</span>
                      {z.popis && <span className="block text-[13px] text-ink-2 [overflow-wrap:anywhere] md:line-clamp-2">{z.popis}</span>}
                    </span>
                    <span className="block text-[13px] text-ink-2 num md:col-start-3 md:row-start-1 md:text-sm md:text-ink">
                      {plural(z.polozky.length, 'položka', 'položky', 'položiek')}
                      {z.polozky.some((p) => !p.aktivna || p.modulKod !== modulKod) && <span className="block text-xs font-medium text-warn-ink">niektorá sa vynechá</span>}
                    </span>
                  </span>
                  <span className="col-start-3 row-start-1 self-start md:col-start-6 md:self-center md:justify-self-end">
                    <Button variant="ghost" size="tight" aria-haspopup="dialog" aria-label={`Upraviť zostavu ${z.nazov}`} onClick={() => setOtvorena(z.id)}>
                      Upraviť
                    </Button>
                  </span>
                  <span className="col-span-2 col-start-2 row-start-2 flex items-center justify-between gap-2 md:contents">
                    <span className="md:col-start-4 md:row-start-1">{z.aktivna ? <Badge tone="profit">aktívna</Badge> : <Stitok>neaktívna</Stitok>}</span>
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
