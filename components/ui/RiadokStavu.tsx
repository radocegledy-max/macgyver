import { cx } from './cx'

/**
 * Hláška do tichého riadku stavu: pracuje / hotovo / chyba, voliteľne s jednou akciou („Vrátiť“, „Skúsiť znova“). Kolo
 * k24 (a-A1): `dalsia` = čin pred akciou pri hláške s akciou („Pridať to isté aj do miestností … · Vrátiť“).
 */
export type Hlasenie = { druh: 'ok' | 'chyba' | 'pracuje'; text: string; akcia?: { text: string; onClick: () => void }; dalsia?: { text: string; onClick: () => void; rz?: string } }

const BOX = 'mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl px-3 py-2 text-sm font-semibold'
const AKCIA_V_SKUPINE = 'inline-flex min-h-11 items-center rounded-xl px-2 text-sm font-bold underline underline-offset-2'
const AKCIA = `ml-auto ${AKCIA_V_SKUPINE}`

/**
 * Tichý riadok stavu `role="status"` (R42): pracuje / hotovo tichým textom, chyba na ploche `error-soft`, hláška
 * s akciou na tichej ploche. Prázdny riadok (bez hlášky) ostáva v DOM – čítačka oznámi ďalšiu zmenu.
 *
 * ```tsx
 * const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
 * <RiadokStavu hlasenie={hlasenie} />
 * setHlasenie({ druh: 'ok', text: 'Zákazka je archivovaná.', akcia: { text: 'Vrátiť', onClick: obnov } })
 * ```
 */
export function RiadokStavu({ hlasenie, className }: { hlasenie: Hlasenie | null; className?: string }) {
  return (
    <div role="status" className={className}>
      {hlasenie &&
        (hlasenie.druh === 'chyba' ? (
          <p className={cx(BOX, 'bg-error-soft text-error')}>
            <span className="min-w-0 flex-1">{hlasenie.text}</span>
            {hlasenie.akcia && (
              <button type="button" onClick={hlasenie.akcia.onClick} className={AKCIA}>
                {hlasenie.akcia.text}
              </button>
            )}
          </p>
        ) : hlasenie.akcia ? (
          <p className={cx(BOX, 'bg-card text-ink-2 ramik')}>
            <span className="min-w-0 flex-1">{hlasenie.text}</span>
            {hlasenie.dalsia ? (
              // dva činy v jednom riadku: čin oznamu akcentom (na úzkej obrazovke pod textom, zalomí sa), potom Vrátiť vpravo
              <span className="ml-auto flex w-full items-center justify-between gap-x-2 sm:w-auto sm:justify-end">
                <button type="button" onClick={hlasenie.dalsia.onClick} data-rz={hlasenie.dalsia.rz} className={`${AKCIA_V_SKUPINE} min-w-0 text-left text-accent-ink`}>
                  {hlasenie.dalsia.text}
                </button>
                <button type="button" onClick={hlasenie.akcia.onClick} className={AKCIA_V_SKUPINE}>
                  {hlasenie.akcia.text}
                </button>
              </span>
            ) : (
              <button type="button" onClick={hlasenie.akcia.onClick} className={AKCIA}>
                {hlasenie.akcia.text}
              </button>
            )}
          </p>
        ) : (
          <p className="mt-2 px-1 text-sm font-medium text-ink-2">{hlasenie.text}</p>
        ))}
    </div>
  )
}
