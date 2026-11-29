'use client'

import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Pole, VyberPola } from '@/components/ui/Pole'
import { Segmented } from '@/components/ui/Segmented'
import type { Dlazdica, Sablona, TextyDefinicie } from '@/lib/kalkulacia/konfigurator/typy'
import { nahladNazvu, popisTokenu, sablonaZTokenov, tokenyZoSablony, type Token } from '@/lib/sprava/definicia/sablona'
import { miestnostiNahladu } from '@/lib/sprava/definicia/nahlad'
import { posunVZozname } from '@/lib/sprava/definicia/upravy'
import { useEditor, useMenoZnacky } from './kontext'
import { PodmienkaVyskytuEditor } from './Podmienka'
import { RIADOK_PANELA, TlacidlaRiadku, Zaskrtni } from './prvky'

const NAZVY: Record<Token['druh'], string> = {
  text: 'Text',
  parameter: 'Voľba parametra',
  miestnosti: 'Miestnosti',
  rozmer: 'Rozmer',
  podmienka: 'Text s podmienkou',
  material: 'Názov materiálu',
}

export type SablonaNazvuProps = {
  sablona: Sablona
  onZmen: (s: Sablona) => void
  /** dlaždica (parametre, zdroj množstva – náhľad) */
  dlazdica: Dlazdica
  texty: TextyDefinicie
  /** text, ktorý ostane, keď Admin odoberie všetko */
  nahradny: string
  /** riadok materiálu k práci: dá sa pridať „Názov materiálu“ (položka cenníka riadku); text je názov do náhľadu */
  sMaterialom?: boolean
  /** názov položky cenníka aj mimo materiálu k práci (05 – riadok podlahy z položky karty) */
  ajMaterial?: boolean
  material?: string
  rz?: string
}

/**
 * Šablóna názvu riadku ako tokeny (text, voľba parametra, miestnosti, rozmer, text s podmienkou) s náhľadom na
 * ukážkovom výskyte (predvolené voľby; miestnosti šablóny, kam dlaždica ide – kolo k21 C8). Prázdny text sa pri
 * uložení vynechá, susedné texty sa zlúčia. Značky v podmienkach ľudsky (k21 C7).
 */
export function SablonaNazvu({ sablona, onZmen, dlazdica, texty, nahradny, sMaterialom = false, ajMaterial = false, material, rz }: SablonaNazvuProps) {
  const { definicia, data } = useEditor()
  const meno = useMenoZnacky()
  const miestnosti = useMemo(() => miestnostiNahladu(data.sablonaMiestnosti, definicia), [data.sablonaMiestnosti, definicia])
  const [tokeny, setTokeny] = useState<Token[]>(() => tokenyZoSablony(sablona))
  const [posledna, setPosledna] = useState<Sablona>(sablona)
  // šablóna zvonka (Vrátiť, iná dlaždica) – tokeny znova
  if (sablona !== posledna) {
    setPosledna(sablona)
    if (JSON.stringify(sablonaZTokenov(tokeny, nahradny)) !== JSON.stringify(sablona)) setTokeny(tokenyZoSablony(sablona))
  }
  const zmen = (t: Token[]) => {
    setTokeny(t)
    const s = sablonaZTokenov(t, nahradny)
    setPosledna(s)
    onZmen(s)
  }
  const parametre = dlazdica.parametre
  const nahlad = nahladNazvu(sablonaZTokenov(tokeny, nahradny), dlazdica, texty, {}, material, { miestnosti, def: definicia })
  const pridaj = (druh: Token['druh']) => {
    const p = parametre[0]
    const novy: Token | null =
      druh === 'text'
        ? { druh, text: ' ' }
        : druh === 'parameter'
          ? p
            ? { druh, parameter: p.id, tvar: 'nazov', predpona: ' ', vynechatNeutralnu: false }
            : null
          : druh === 'podmienka'
            ? p
              ? { druh, text: ', ', ak: 'volby' in p ? { parameter: p.id, je: [p.volby[0]?.id ?? ''] } : { parameter: p.id, zapnuty: true } }
              : null
            : { druh }
    if (novy) zmen([...tokeny, novy])
  }
  return (
    <div data-rz={rz ?? 'sablona-nazvu'}>
      <p className="rounded-xl bg-card-2 px-3 py-2.5 text-sm font-medium text-ink-2">
        Náhľad: <strong className="font-bold text-ink" data-rz="nahlad-nazvu">{nahlad || '—'}</strong>
      </p>
      <ol className="mt-2.5 grid gap-2" aria-label="Časti názvu">
        {tokeny.map((t, i) => (
          <li key={i} className={RIADOK_PANELA}>
            <div className="flex items-center gap-2">
              <p className="min-w-0 flex-1 text-sm font-bold text-ink">
                {i + 1}. {NAZVY[t.druh]}
                {t.druh !== 'text' && <span className="ml-2 font-medium text-ink-2">{popisTokenu(t, dlazdica, meno)}</span>}
              </p>
              <TlacidlaRiadku
                nazov={`časť ${i + 1}`}
                prvy={i === 0}
                posledny={i === tokeny.length - 1}
                onPosun={(smer) => {
                  const n = posunVZozname(tokeny, i, smer)
                  if (n) zmen(n)
                }}
                onOdober={() => zmen(tokeny.filter((_, j) => j !== i))}
              />
            </div>
            {t.druh === 'text' && (
              <Pole
                popis="Text"
                value={t.text}
                onChange={(e) => zmen(tokeny.map((x, j) => (j === i ? { druh: 'text', text: e.currentTarget.value } : x)))}
                napoveda="Medzery na začiatku a na konci sa zachovajú."
                className="mt-1"
              />
            )}
            {t.druh === 'parameter' && (
              <div className="mt-1 grid gap-2">
                <div className="flex flex-wrap items-end gap-2">
                  <VyberPola popis="Parameter" value={t.parameter} onChange={(e) => zmen(tokeny.map((x, j) => (j === i ? { ...t, parameter: e.currentTarget.value } : x)))} className="min-w-0 flex-1 basis-40">
                    {parametre.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nazov}
                      </option>
                    ))}
                  </VyberPola>
                  <Pole popis="Pred ním" value={t.predpona} onChange={(e) => zmen(tokeny.map((x, j) => (j === i ? { ...t, predpona: e.currentTarget.value } : x)))} className="w-28" />
                </div>
                <Segmented
                  label="Písmo voľby"
                  value={t.tvar}
                  onChange={(tvar) => zmen(tokeny.map((x, j) => (j === i ? { ...t, tvar } : x)))}
                  options={[
                    { value: 'nazov', label: 'Ako voľba' },
                    { value: 'male', label: 'Malými' },
                  ]}
                  className="max-w-xs"
                />
                <Zaskrtni
                  popis="Neutrálnu voľbu vynechať"
                  napoveda="Napríklad „Rovno“ pri kladení sa do názvu nedá."
                  checked={t.vynechatNeutralnu}
                  onZmen={(x) => zmen(tokeny.map((y, j) => (j === i ? { ...t, vynechatNeutralnu: x } : y)))}
                />
              </div>
            )}
            {t.druh === 'miestnosti' && <p className="mt-1 text-[13px] font-medium text-ink-2">„ – Kúpeľňa, WC“, „ – {texty.vsetkyMiestnosti}“ alebo „ – {texty.vlastneMnozstvo}“.</p>}
            {t.druh === 'rozmer' && <p className="mt-1 text-[13px] font-medium text-ink-2">„, 5,20 × 2,60 m“ pri množstve dĺžka × výška.</p>}
            {t.druh === 'material' && (
              <p className="mt-1 text-[13px] font-medium text-ink-2">
                {ajMaterial && !sMaterialom
                  ? 'Názov položky cenníka zvolenej voľby (karty) – napríklad „Podlaha laminátová HOME Classic, klik sys.“; vlastná voľba zo zákazky dá svoj názov.'
                  : 'Názov položky cenníka riadku (pri variante zvoleného výrobku) – napríklad „Lepidlo S-line LFLEX20 flex“.'}
              </p>
            )}
            {t.druh === 'podmienka' && (
              <div className="mt-1 grid gap-2">
                <Pole popis="Text" value={t.text} onChange={(e) => zmen(tokeny.map((x, j) => (j === i ? { ...t, text: e.currentTarget.value } : x)))} />
                <PodmienkaVyskytuEditor
                  popis="Pridať, keď"
                  hodnota={t.ak}
                  vzdy="Vždy"
                  onZmen={(ak) => zmen(tokeny.map((x, j) => (j === i ? (ak ? { ...t, ak } : { druh: 'text', text: t.text }) : x)))}
                  dlazdica={dlazdica}
                />
              </div>
            )}
          </li>
        ))}
      </ol>
      <div className="mt-2 flex flex-wrap gap-2">
        {(sMaterialom ? (['text', 'material'] as const) : ajMaterial ? (['text', 'material', 'parameter', 'miestnosti', 'rozmer', 'podmienka'] as const) : (['text', 'parameter', 'miestnosti', 'rozmer', 'podmienka'] as const))
          .filter((d) => (d === 'parameter' || d === 'podmienka' ? parametre.length > 0 : true))
          .map((d) => (
            <Button key={d} variant="pridat" size="sm" onClick={() => pridaj(d)}>
              + {NAZVY[d]}
            </Button>
          ))}
      </div>
    </div>
  )
}
