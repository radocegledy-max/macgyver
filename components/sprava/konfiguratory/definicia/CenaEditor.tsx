'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Pole, VyberPola } from '@/components/ui/Pole'
import type { Cena, Dlazdica, ParameterSVolbami, PravidloRozsahu } from '@/lib/kalkulacia/konfigurator/typy'
import { cislo, d } from '@/lib/kalkulacia/desatinne'
import { fcislo } from '@/lib/kalkulacia/format'
import { PoleCisla, RIADOK_PANELA, TlacidlaRiadku, Zaskrtni } from './prvky'
import { VyberPolozky } from './VyberPolozky'

type NavrhPolozky = { nazov: string; mj: string; sekcia: string }

const PODLA: { value: PravidloRozsahu['podla']; text: string; jednotka: string }[] = [
  { value: 'dlhsiaStrana', text: 'dlhšej strany voľby', jednotka: 'cm' },
  { value: 'kratsiaStrana', text: 'kratšej strany voľby', jednotka: 'cm' },
  { value: 'plocha', text: 'plochy voľby (a × b)', jednotka: 'cm²' },
]

/** Predvolené pásma: do 60 cm a nad. */
const NOVE_PRAVIDLO: PravidloRozsahu = {
  podla: 'dlhsiaStrana',
  pasma: [
    { do: '60', katalog: null, popis: 'formát do 60 cm' },
    { do: null, katalog: null, popis: 'formát nad 60 cm' },
  ],
}

/**
 * Cenové pravidlo s pásmami (voľba s rozmerom bez vlastnej položky dostane položku pásma): podľa čoho, pásma „do X“
 * vzostupne, posledné „nad“, pri každom položka cenníka a popis do rozpočtu.
 */
export function PravidloEditor({ pravidlo, onZmen, nova }: { pravidlo: PravidloRozsahu | null; onZmen: (p: PravidloRozsahu | null) => void; nova: NavrhPolozky }) {
  const podla = PODLA.find((x) => x.value === pravidlo?.podla) ?? PODLA[0]!
  return (
    <div data-rz="pravidlo-pasiem">
      <Zaskrtni
        popis="Cena podľa veľkosti voľby (pásma)"
        napoveda="Voľba s rozmerom bez vlastnej položky cenníka dostane položku pásma – aj vlastný rozmer zo zákazky."
        checked={pravidlo !== null}
        onZmen={(x) => onZmen(x ? NOVE_PRAVIDLO : null)}
      />
      {pravidlo && (
        <div className="mt-1 grid gap-2">
          <VyberPola popis="Pásmo podľa" value={pravidlo.podla} onChange={(e) => onZmen({ ...pravidlo, podla: e.currentTarget.value as PravidloRozsahu['podla'] })} className="max-w-xs">
            {PODLA.map((x) => (
              <option key={x.value} value={x.value}>
                {x.text}
              </option>
            ))}
          </VyberPola>
          <ol className="grid gap-2" aria-label="Pásma">
            {pravidlo.pasma.map((p, i) => {
              const posledne = i === pravidlo.pasma.length - 1
              const zmen = (x: Partial<PravidloRozsahu['pasma'][number]>) => onZmen({ ...pravidlo, pasma: pravidlo.pasma.map((y, j) => (j === i ? { ...y, ...x } : y)) })
              const predosle = pravidlo.pasma[i - 1]?.do
              return (
                <li key={i} className={RIADOK_PANELA} data-rz="pasmo">
                  <div className="flex items-start gap-2">
                    {posledne ? (
                      <p className="min-w-0 flex-1 pt-2 text-sm font-bold text-ink">
                        Nad {predosle ? `${fcislo(predosle, 0, 2)} ${podla.jednotka}` : 'poslednou hranicou'}
                      </p>
                    ) : (
                      <PoleCisla popis="Do" hodnota={p.do} onZmen={(x) => zmen({ do: x })} jednotka={podla.jednotka} className="w-36" />
                    )}
                    <span className="ml-auto">
                      <TlacidlaRiadku nazov={`pásmo ${i + 1}`} prvy posledny onOdober={pravidlo.pasma.length > 1 && !posledne ? () => onZmen({ ...pravidlo, pasma: pravidlo.pasma.filter((_, j) => j !== i) }) : undefined} />
                    </span>
                  </div>
                  <div className="mt-2 grid gap-2">
                    <VyberPolozky popis="Položka cenníka pásma" hodnota={p.katalog} onZmen={(katalog) => zmen({ katalog })} nova={{ ...nova, nazov: `${nova.nazov} – ${p.popis}` }} />
                    <Pole popis="Popis pri cene" value={p.popis} maxLength={120} onChange={(e) => zmen({ popis: e.currentTarget.value })} napoveda="Ukáže sa pri cene v zákazke, napr. „formát do 60 cm“." />
                  </div>
                </li>
              )
            })}
          </ol>
          <Button
            variant="pridat"
            size="sm"
            className="justify-self-start"
            onClick={() => {
              const hranice = pravidlo.pasma.slice(0, -1)
              const posledna = hranice[hranice.length - 1]?.do
              const nove = cislo(d(posledna ?? '0').plus(30))
              onZmen({ ...pravidlo, pasma: [...hranice, { do: nove, katalog: null, popis: `formát do ${nove} cm` }, pravidlo.pasma[pravidlo.pasma.length - 1]!] })
            }}
          >
            + Pásmo
          </Button>
        </div>
      )}
    </div>
  )
}

export type CenaEditorProps = {
  popis: string
  cena: Cena
  onZmen: (c: Cena) => void
  dlazdica: Dlazdica
  nova: NavrhPolozky
  /** riadok materiálu: MJ, v akej riadok počíta (veta pri položke v inej MJ) */
  mjRiadku?: string
  rz?: string
}

/**
 * Cena riadku (hlavného alebo súčasti): položka cenníka, podľa voľby parametra, alebo bez ceny. V riadku materiálu
 * k práci „podľa variantu“ – položka pri každom variante výrobku (bez pásiem podľa rozmeru).
 */
export function CenaEditor({ popis, cena, onZmen, dlazdica, nova, mjRiadku, rz }: CenaEditorProps) {
  const material = dlazdica.mnozstvo.druh === 'zPrace'
  // materiál k práci a vec bez hlavného riadku: položka pri každej voľbe, bez pásiem a „pri ostatných voľbách“ (ak nie sú)
  const jednoducha = material || dlazdica.bezHlavnehoRiadku === true
  const sVolbami = dlazdica.parametre.filter((p): p is ParameterSVolbami => 'volby' in p && (!material || p.typ === 'cena'))
  // „Položka cenníka“ bez vybranej položky (kým ju Admin nenájde) – cena je zatiaľ bez ceny
  const [cakaNaPolozku, setCakaNaPolozku] = useState(false)
  const druh = cakaNaPolozku && cena.druh === 'ziadna' ? 'katalog' : cena.druh
  return (
    <div className="grid gap-2" data-rz={rz ?? 'cena-editor'}>
      <VyberPola
        popis={popis}
        value={druh}
        onChange={(e) => {
          const x = e.currentTarget.value as Cena['druh']
          setCakaNaPolozku(x === 'katalog')
          if (x === 'ziadna') onZmen({ druh: 'ziadna' })
          if (x === 'katalog') onZmen({ druh: 'ziadna' })
          if (x === 'podlaParametra' && sVolbami[0]) onZmen({ druh: 'podlaParametra', parameter: sVolbami[0].id, volby: {}, pravidlo: null, inak: null })
        }}
      >
        <option value="katalog">Položka cenníka</option>
        {sVolbami.length > 0 && <option value="podlaParametra">{material ? 'Podľa variantu' : 'Podľa voľby parametra'}</option>}
        <option value="ziadna">Bez ceny – doplní rozpočtár v zákazke</option>
      </VyberPola>
      {druh === 'katalog' && (
        <VyberPolozky
          popis="Položka cenníka"
          hodnota={cena.druh === 'katalog' ? cena.katalog : null}
          onZmen={(id) => {
            setCakaNaPolozku(id === null)
            onZmen(id ? { druh: 'katalog', katalog: id } : { druh: 'ziadna' })
          }}
          nova={nova}
          mjRiadku={mjRiadku}
        />
      )}
      {cena.druh === 'podlaParametra' && (
        <div className="grid gap-2">
          <VyberPola popis={material ? 'Variant' : 'Parameter'} value={cena.parameter} onChange={(e) => onZmen({ ...cena, parameter: e.currentTarget.value, volby: {} })}>
            {sVolbami.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nazov}
              </option>
            ))}
          </VyberPola>
          {(sVolbami.find((p) => p.id === cena.parameter)?.volby ?? []).map((v) => (
            <VyberPolozky
              key={v.id}
              popis={`Pri voľbe ${v.nazov}`}
              hodnota={cena.volby[v.id] ?? null}
              onZmen={(id) => {
                const volby = { ...cena.volby }
                if (id) volby[v.id] = id
                else delete volby[v.id]
                onZmen({ ...cena, volby })
              }}
              nova={{ ...nova, nazov: `${nova.nazov} ${v.nazov}` }}
              mjRiadku={mjRiadku}
            />
          ))}
          {(!jednoducha || cena.pravidlo !== null) && <PravidloEditor pravidlo={cena.pravidlo} onZmen={(pravidlo) => onZmen({ ...cena, pravidlo })} nova={nova} />}
          {(!jednoducha || cena.inak !== null) && <VyberPolozky popis="Pri ostatných voľbách" hodnota={cena.inak} onZmen={(inak) => onZmen({ ...cena, inak })} nova={nova} mjRiadku={mjRiadku} />}
        </div>
      )}
    </div>
  )
}
