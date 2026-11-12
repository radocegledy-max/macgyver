import { ClientPreview } from '@/components/modul/ClientPreview'
import { DOLOZKA_PRENESENIA, textDatumu, textDph, textSumy, ZASTUPNE } from '@/lib/klient/zobrazenie'
import type { HlavickaPonuky, PonukaPreKlienta, RiadokZhrnutia, SumyPreKlienta } from '@/lib/klient/typy'
import { cisloNaDveMiesta } from '@/lib/moduly'
import { popisModulovPonuky } from '@/lib/pohlady/ponuka'

/** Malý nadpis bloku hlavičky ako v PDF („Dodávateľ“, „Odberateľ“, „Ponuka“). */
const NADPIS_BLOKU = 'text-[11px] font-semibold uppercase tracking-wide text-ink-3'

function Hlavicka({ h }: { h: HlavickaPonuky }) {
  return (
    <>
      <header className="flex flex-wrap items-start justify-between gap-4">
        {h.firma.logo ? (
          // logo z Nastavení ako data: URI (bez sieťovej požiadavky), ako v náhľade pre klienta a PDF
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`data:${h.firma.logo.typ};base64,${h.firma.logo.base64}`} alt={h.firma.nazov} className="h-14 w-auto max-w-44 object-contain" />
        ) : (
          <span className="grid h-14 w-44 place-items-center rounded-xl border-2 border-dashed border-line text-sm font-semibold text-ink-2">
            {ZASTUPNE.logo}
          </span>
        )}
        <div className="text-right">
          <p className="text-[13px] text-ink-2">Cenová ponuka</p>
          <p className="font-display text-lg font-bold">{h.cisloPonuky}</p>
        </div>
      </header>
      {/* štítky blokov sú odseky, nie nadpisy – poradie nadpisov ostáva h1 obrazovky → h2 zákazky (axe heading-order) */}
      <div className="mt-6 grid gap-5 text-sm @tab:grid-cols-3">
        <div>
          <p className={NADPIS_BLOKU}>Dodávateľ</p>
          <p className="mt-1 font-semibold">{h.firma.nazov}</p>
          <p className="whitespace-pre-line text-ink-2">{h.firma.adresa}</p>
          <p className="text-ink-2">
            IČO {h.firma.ico} · DIČ {h.firma.dic}
          </p>
          <p className="text-ink-2">IČ DPH {h.firma.icDph}</p>
        </div>
        <div>
          <p className={NADPIS_BLOKU}>Odberateľ</p>
          <p className="mt-1 font-semibold">{h.klient}</p>
          <p className="whitespace-pre-line text-ink-2">{h.adresa}</p>
        </div>
        <div>
          <p className={NADPIS_BLOKU}>Ponuka</p>
          <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
            <dt className="text-ink-2">Dátum vystavenia</dt>
            <dd className="text-right num">{textDatumu(h.datum)}</dd>
            <dt className="text-ink-2">Platnosť do</dt>
            <dd className="text-right num">{textDatumu(h.platnostDo)}</dd>
            <dt className="text-ink-2">Verzia</dt>
            <dd className="text-right num">{h.verzia}</dd>
          </dl>
        </div>
      </div>
      <h2 className="mt-8 font-display text-[26px] font-extrabold tracking-tight">{h.zakazka}</h2>
      <p className="text-sm text-ink-2">
        Cenová ponuka {h.cisloPonuky} · verzia {h.verzia}
      </p>
    </>
  )
}

function Riadok({ r }: { r: RiadokZhrnutia }) {
  return (
    <div data-g={r.skupina} className="grid grid-cols-[28px_minmax(0,1fr)_auto] items-baseline gap-x-3 border-b border-line py-2 text-sm">
      <span className="text-[13px] text-ink-3 num">{cisloNaDveMiesta(r.cislo)}</span>
      <span className="flex min-w-0 items-baseline gap-2">
        <span aria-hidden="true" className="size-2 shrink-0 translate-y-[-1px] rounded-full bg-(--g)" />
        {r.nazov}
      </span>
      <span className="text-right font-medium num">{textSumy(r.suma)}</span>
    </div>
  )
}

function Sucty({ s, prenesenie }: { s: SumyPreKlienta; prenesenie: boolean }) {
  return (
    <>
      <dl className="ml-auto mt-6 grid max-w-sm grid-cols-[1fr_auto] gap-x-6 gap-y-1.5 text-sm">
        <dt className="text-ink-2">Spolu bez DPH</dt>
        <dd className="text-right font-semibold num">{textSumy(s.zaklad)}</dd>
        <dt className="text-ink-2">{textDph(s.sadzbaDph)}</dt>
        <dd className="text-right font-semibold num">{textSumy(s.dph)}</dd>
        <dt className="font-display text-lg font-bold">Spolu s DPH</dt>
        <dd className="text-right font-display text-lg font-bold num">{textSumy(s.sDph)}</dd>
      </dl>
      {prenesenie ? <p className="ml-auto mt-3 max-w-sm text-[13px] text-ink-2">{DOLOZKA_PRENESENIA}</p> : null}
    </>
  )
}

/** Text ponuky z Nastavení (úvod, záver) – prázdny = nič; riadky ostávajú. Ako v PDF. */
function TextPonuky({ text, druh }: { text: string; druh: 'uvod' | 'zaver' }) {
  if (text.trim() === '') return null
  return (
    <p data-rz={`text-ponuky-${druh}`} className={druh === 'uvod' ? 'mt-5 whitespace-pre-line text-[15px]' : 'mt-8 whitespace-pre-line text-[15px]'}>
      {text.trim()}
    </p>
  )
}

export type NahladPonukyProps = {
  /** objekt zo servera (`nahladPonuky`, ten istý ako pre PDF) – nemá nákup, prirážku, zisk ani dodávateľa */
  ponuka: PonukaPreKlienta
  /** náhľad sa práve obnovuje (ukazuje sa posledný načítaný) */
  nacitava?: boolean
}

/**
 * Náhľad celej ponuky tak, ako pôjde klientovi (rovnaká štruktúra ako PDF – lib/export/pdf/sablona.ts): titulná
 * strana s logom, dodávateľom, odberateľom, dátumom a platnosťou, úvod ponuky, zhrnutie konfigurátorov s réžiou zvlášť
 * a súčtami, záver ponuky (texty z Nastavení; prázdne sa nekreslia), potom každý konfigurátor ako náhľad pre klienta v module (ClientPreview). Vykresľuje iba objekt pre klienta,
 * nič nepočíta; interné upozornenia v ňom nie sú (tie má obrazovka Ponuka zvlášť).
 */
export function NahladPonuky({ ponuka, nacitava = false }: NahladPonukyProps) {
  const h = ponuka.hlavicka
  const z = ponuka.zhrnutie
  return (
    <div data-rz="nahlad-ponuky" aria-busy={nacitava || undefined} className="@container">
      <article className="mx-auto max-w-[940px] rounded-3xl bg-card p-5 elev-card @tab:p-10">
        <Hlavicka h={h} />
        <TextPonuky text={ponuka.texty.uvod} druh="uvod" />
        {z && (
          <section aria-label="Zhrnutie ponuky" className="mt-6">
            <h3 className="border-b-2 border-ink pb-1.5 font-display text-base font-bold">Zhrnutie</h3>
            {z.moduly.map((r) => (
              <Riadok key={r.kod} r={r} />
            ))}
            {z.zaokruhlenieModulov && (
              <div className="grid grid-cols-[28px_minmax(0,1fr)_auto] gap-x-3 border-b border-line py-2 text-sm text-ink-2">
                <span />
                <span>Zaokrúhlenie</span>
                <span className="text-right num">{textSumy(z.zaokruhlenieModulov)}</span>
              </div>
            )}
            {z.moduly.length > 0 && (
              <div className="flex justify-between gap-3 py-2 text-sm font-semibold">
                <span>{popisModulovPonuky(z.moduly.map((m) => m.cislo))}</span>
                <span className="num">{textSumy(z.spoluBezRezie)}</span>
              </div>
            )}
            {z.rezia.length > 0 && (
              <>
                <h3 className="mt-4 border-b-2 border-ink pb-1.5 font-display text-base font-bold">Režijné náklady</h3>
                {z.rezia.map((r) => (
                  <Riadok key={r.kod} r={r} />
                ))}
                {z.zaokruhlenieCelku && (
                  <div className="grid grid-cols-[28px_minmax(0,1fr)_auto] gap-x-3 border-b border-line py-2 text-sm text-ink-2">
                    <span />
                    <span>Zaokrúhlenie</span>
                    <span className="text-right num">{textSumy(z.zaokruhlenieCelku)}</span>
                  </div>
                )}
              </>
            )}
            <Sucty s={z.sumy} prenesenie={ponuka.prenesenieDanovejPovinnosti} />
          </section>
        )}
        <TextPonuky text={ponuka.texty.zaver} druh="zaver" />
      </article>
      {ponuka.moduly.map((m) => (
        <ClientPreview key={m.kod} modul={{ ...m, hlavicka: h, prenesenieDanovejPovinnosti: ponuka.prenesenieDanovejPovinnosti, upozornenia: [] }} />
      ))}
    </div>
  )
}
