/**
 * Zástupný obsah konfigurátorov 2–18 presne podľa dizajnu (Main:663–668): prerušovaný blok s textom
 * „[KONFIGURÁTOR NN · NÁZOV – obsah vznikne podľa vzoru „1 · Stavba – práca“]“.
 */
export function ZastupnyObsahModulu({ text }: { text: string }) {
  return (
    <div data-rise className="mt-4 grid min-h-56 place-items-center rounded-3xl border-2 border-dashed border-line p-8 text-center">
      <p className="max-w-xl text-sm font-semibold text-ink-2">{text}</p>
    </div>
  )
}
