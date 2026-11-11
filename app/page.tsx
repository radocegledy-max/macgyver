import { PrepinacTemy } from './_ukazka/PrepinacTemy'

// DOČASNÁ úvodná stránka kostry: ukazuje tokeny naživo (písma, farby, tieň, bodky, téma).
// Nahradí ju rozcestník app/(rozpocet)/page.tsx – vtedy zmazať tento súbor aj priečinok app/_ukazka.

const SKUPINY = [
  { kluc: 'stavba', nazov: 'Stavebné práce a inštalácie' },
  { kluc: 'povrchy', nazov: 'Povrchy, okná a dvere' },
  { kluc: 'interier', nazov: 'Interiér a vybavenie' },
  { kluc: 'rezia', nazov: 'Réžia a súhrn' },
] as const

export default function UkazkaTokenov() {
  return (
    <main className="mx-auto max-w-[1400px] px-4 py-10 md:px-6 xl:px-10">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-3">Kostra aplikácie · dočasná stránka</p>
      <h1 className="mt-2 font-display text-[28px] font-extrabold leading-tight tracking-tight md:text-[34px] xl:text-[40px]">
        Rozpočet – ukážka tokenov
      </h1>
      <p className="mt-2 max-w-2xl text-ink-2">
        Overenie písiem, farieb, tieňov a tmavého režimu z dizajnu. Stránku nahradí rozcestník.
      </p>

      <div className="mt-6">
        <PrepinacTemy />
      </div>

      <section aria-labelledby="typografia" className="mt-8 rounded-3xl bg-card p-6 elev-card">
        <h2 id="typografia" className="font-display text-[22px] font-bold tracking-tight">
          Typografia
        </h2>
        <div className="mt-4">
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-line py-3">
            <span className="font-display text-[42px] font-extrabold leading-none tracking-tight num md:text-[60px] xl:text-[82px]">
              66 131,21 €
            </span>
            <span className="text-[13px] text-ink-2">Sora 800 · suma zákazky</span>
          </div>
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-line py-3">
            <span className="font-display text-[25px] font-bold tracking-tight">Stavebné práce a inštalácie</span>
            <span className="text-[13px] text-ink-2">Sora 700 · nadpis skupiny</span>
          </div>
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-line py-3">
            <span className="text-[15px]">Montáž sádrokartónových stropov</span>
            <span className="text-[13px] text-ink-2">Inter 400 · text</span>
          </div>
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-line py-3">
            <span className="text-sm font-semibold num">1 296,00 € · 36,00 m² · 20,0 %</span>
            <span className="text-[13px] text-ink-2">Inter 600 · čísla, tabulárne</span>
          </div>
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-3">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-3">Predaj / MJ</span>
            <span className="text-[13px] text-ink-2">Inter 600 · hlavička stĺpca</span>
          </div>
        </div>
      </section>

      <section aria-labelledby="skupiny" className="mt-6">
        <h2 id="skupiny" className="font-display text-[22px] font-bold tracking-tight">
          Skupiny (data-g)
        </h2>
        <ul className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {SKUPINY.map((s) => (
            <li key={s.kluc} data-g={s.kluc} className="rounded-3xl bg-card p-4 elev-card">
              <span className="relative block h-24 rounded-[20px] bg-(--g-soft) dots-g">
                <span className="absolute left-4 top-4 size-6 rounded-[5px] bg-(--g)" />
              </span>
              <span className="mt-3 block font-display text-[17px] font-bold tracking-tight text-(--g-ink)">{s.nazov}</span>
              <span className="mt-1 block text-[13px] text-ink-2">
                <code>data-g=&quot;{s.kluc}&quot;</code> · --g, --g-ink, --g-soft
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="stavy" className="mt-6 grid gap-4 md:grid-cols-2">
        <div className="rounded-3xl bg-card p-6 elev-card">
          <h2 id="stavy" className="font-display text-[17px] font-bold tracking-tight">
            Stavy
          </h2>
          <ul className="mt-3 flex flex-wrap gap-2 text-[13px]">
            <li className="rounded-lg bg-warn px-2 py-0.5 font-semibold text-[#12141C]">bez ceny</li>
            <li className="rounded-lg bg-profit-soft px-2 py-0.5 font-semibold text-profit">Hotové</li>
            <li className="rounded-lg bg-error-soft px-2 py-0.5 font-semibold text-error">Súčet splátok nie je 100 %</li>
            <li className="rounded-lg border border-dashed border-ai bg-ai-soft px-2 py-0.5 font-semibold text-ai">AI</li>
          </ul>
          <label className="mt-4 block text-[13px] font-medium text-ink-2" htmlFor="ukazka-pole">
            Pole s placeholderom
          </label>
          <input
            id="ukazka-pole"
            className="mt-1 h-11 w-full rounded-xl bg-card-2 px-3 text-sm"
            placeholder="Hľadať konfigurátor, obrazovku alebo položku"
          />
        </div>
        <div className="rounded-3xl bg-night p-6 text-night-ink elev-pop">
          <p className="font-display text-[17px] font-bold tracking-tight">Zhrnutie</p>
          <p className="mt-1 text-[13px] opacity-80">bg-night · elev-pop</p>
          <p className="mt-4 font-display text-[22px] font-bold tracking-tight num">81 341,39 €</p>
        </div>
      </section>
    </main>
  )
}
