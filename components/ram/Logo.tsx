import Link from 'next/link'
import { useId } from 'react'
import { cx } from '@/components/ui/cx'
import { TRASY } from '@/lib/moduly'

/**
 * Znak loga MacGyver by SPRÁVCOVIA (variant 02 – Skladací meter M, docs/dizajn-manual/MACGYVER_Dizajn_Manual.pdf):
 * oficiálny šesťuholníkový domček s komínom (púdrová ružová #F6B4C0, modrá #8496CC, grafitová strecha resp. biela
 * na tmavom paneli) a vnútri skladací meter tvoriaci písmeno M s vidlicovým kľúčom v strede.
 * Pri `tmave={false}` používa `currentColor`, takže sa na adaptívnom pozadí automaticky prispôsobí svetlému aj tmavému režimu.
 */
export function ZnakLoga({ tmave = false, className }: { tmave?: boolean; className?: string }) {
  const uid = useId().replace(/:/g, '')
  const maskaSvetla = `mg-rb-${uid}`
  const maskaTmavaVnutro = `mg-rdi-${uid}`
  const maskaTmavaVon = `mg-rdo-${uid}`
  const primarna = tmave ? '#FFFFFF' : 'currentColor'

  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 240 240"
      className={cx('size-8 shrink-0', tmave ? 'text-white' : 'text-ink-2 dark:text-ink', className)}
    >
      {/* Oficiálny 3-segmentový šesťuholník s komínom (Správcovia) */}
      <g transform="translate(-39.286,-180.806)">
        <path
          transform="matrix(1,0,0,-1,220.9775,268.0381)"
          d="M0 0V-69.114L-59.839-103.657V-131.86C-57.939-131.713-56.082-131.136-54.413-130.176L19.264-87.644C23.218-85.353 25.679-81.095 25.679-76.521V8.551C25.679 10.472 25.246 12.372 24.422 14.098Z"
          fill="#8496CC"
        />
        <path
          transform="matrix(1,0,0,-1,71.9165,259.42634)"
          d="M0 0V-85.059C0-89.599 2.44-93.823 6.368-96.092L80.037-138.627C81.648-139.554 83.454-140.118 85.303-140.286V-112.271L25.461-77.723 25.464-8.609 1.202 5.4C.412 3.708 0 1.863 0 0"
          fill="#F6B4C0"
        />
        <path
          transform="matrix(1,0,0,-1,239.3828,246.4624)"
          d="M0 0-21.802 12.569V40.121C-21.802 42.644-23.848 44.689-26.371 44.689H-42.354C-44.877 44.689-46.922 42.644-46.922 40.121V27.05L-73.691 42.482C-77.624 44.749-82.502 44.745-86.43 42.476L-160.074-.104C-161.681-1.037-163.071-2.319-164.14-3.838L-139.87-17.83-80.052 16.759-20.176-17.761 4.078-3.738C3.006-2.208 1.614-.93 0 0"
          fill={primarna}
        />
      </g>

      {/* Vnútorný znak: Skladací meter M s kľúčom (100 % priehľadná maska) */}
      {tmave ? (
        <>
          <defs>
            <mask id={maskaTmavaVnutro}>
              <rect x="0" y="0" width="240" height="240" fill="#fff" />
              <g transform="translate(88,121) rotate(17)">
                <rect x="-9.5" y="-39.5" width="19" height="79" rx="9.5" fill="#000" />
              </g>
              <g transform="translate(152,121) rotate(-17)">
                <rect x="-9.5" y="-39.5" width="19" height="79" rx="9.5" fill="#000" />
              </g>
              <path
                d="M120 122.5 C109 122.5 100.8 130.8 100.8 141.8 C100.8 149.8 105.4 156.5 112 159.4 L114.1 146.2 C114.5 144 116.3 142.4 118.6 142.4 L121.4 142.4 C123.7 142.4 125.5 144 125.9 146.2 L128 159.4 C134.6 156.5 139.2 149.8 139.2 141.8 C139.2 130.8 131 122.5 120 122.5 Z"
                fill="#000"
              />
            </mask>
            <mask id={maskaTmavaVon}>
              <rect x="0" y="0" width="240" height="240" fill="#fff" />
              <g transform="translate(88,121) rotate(17)">
                <circle cx="0" cy="-29" r="2.8" fill="#000" />
              </g>
              <g transform="translate(152,121) rotate(-17)">
                <circle cx="0" cy="-29" r="2.8" fill="#000" />
              </g>
            </mask>
          </defs>
          <g>
            <g mask={`url(#${maskaTmavaVnutro})`}>
              <g transform="translate(109.5,113.5) rotate(-28)">
                <rect x="-6.5" y="-31" width="13" height="62" rx="6.5" fill="#FFFFFF" />
              </g>
              <g transform="translate(130.5,113.5) rotate(28)">
                <rect x="-6.5" y="-31" width="13" height="62" rx="6.5" fill="#FFFFFF" />
              </g>
            </g>
            <g mask={`url(#${maskaTmavaVon})`}>
              <g transform="translate(88,121) rotate(17)">
                <rect x="-7" y="-37" width="14" height="74" rx="7" fill="#FFFFFF" />
                <path d="M-4.6 22 L4.6 22 L4.6 30.2 C4.6 32.8 2.6 34.8 0 34.8 C-2.6 34.8 -4.6 32.8 -4.6 30.2 Z" fill="#F6B4C0" />
              </g>
              <g transform="translate(152,121) rotate(-17)">
                <rect x="-7" y="-37" width="14" height="74" rx="7" fill="#FFFFFF" />
                <path d="M-4.6 22 L4.6 22 L4.6 30.2 C4.6 32.8 2.6 34.8 0 34.8 C-2.6 34.8 -4.6 32.8 -4.6 30.2 Z" fill="#8496CC" />
              </g>
            </g>
            <path
              d="M120 125.5 C110.6 125.5 103.5 132.6 103.5 141.8 C103.5 148.5 107.2 154.2 112.6 157 L114.4 146 C114.8 143.6 116.8 142 119.1 142 L120.9 142 C123.2 142 125.2 143.6 125.6 146 L127.4 157 C132.8 154.2 136.5 148.5 136.5 141.8 C136.5 132.6 129.4 125.5 120 125.5 Z"
              fill="#FFFFFF"
            />
          </g>
        </>
      ) : (
        <>
          <defs>
            <mask id={maskaSvetla}>
              <rect x="0" y="0" width="240" height="240" fill="#fff" />
              <g transform="translate(88,121) rotate(17)">
                <rect x="-7.5" y="-37.5" width="15" height="75" rx="7.5" fill="#000" />
              </g>
              <g transform="translate(152,121) rotate(-17)">
                <rect x="-7.5" y="-37.5" width="15" height="75" rx="7.5" fill="#000" />
              </g>
              <path
                d="M120 123 C109 123 101 131.2 101 141.5 C101 149.2 105.4 155.8 111.8 158.8 L113.8 146 C114.2 143.8 116.1 142.2 118.4 142.2 L121.6 142.2 C123.9 142.2 125.8 143.8 126.2 146 L128.2 158.8 C134.6 155.8 139 149.2 139 141.5 C139 131.2 131 123 120 123 Z"
                fill="#000"
              />
            </mask>
          </defs>
          <g>
            <g mask={`url(#${maskaSvetla})`}>
              <g transform="translate(109.5,113.5) rotate(-28)">
                <rect x="-6.5" y="-31" width="13" height="62" rx="6.5" fill="none" stroke="currentColor" strokeWidth="4.2" />
              </g>
              <g transform="translate(130.5,113.5) rotate(28)">
                <rect x="-6.5" y="-31" width="13" height="62" rx="6.5" fill="none" stroke="currentColor" strokeWidth="4.2" />
              </g>
            </g>
            <g transform="translate(88,121) rotate(17)">
              <path d="M-5.2 22 L5.2 22 L5.2 30.5 C5.2 33.4 2.9 35.6 0 35.6 C-2.9 35.6 -5.2 33.4 -5.2 30.5 Z" fill="#F6B4C0" />
              <rect x="-7" y="-37" width="14" height="74" rx="7" fill="none" stroke="currentColor" strokeWidth="4.2" />
              <circle cx="0" cy="-29" r="2.6" fill="currentColor" />
            </g>
            <g transform="translate(152,121) rotate(-17)">
              <path d="M-5.2 22 L5.2 22 L5.2 30.5 C5.2 33.4 2.9 35.6 0 35.6 C-2.9 35.6 -5.2 33.4 -5.2 30.5 Z" fill="#8496CC" />
              <rect x="-7" y="-37" width="14" height="74" rx="7" fill="none" stroke="currentColor" strokeWidth="4.2" />
              <circle cx="0" cy="-29" r="2.6" fill="currentColor" />
            </g>
            <path
              d="M120 125.5 C110.6 125.5 103.5 132.6 103.5 141.8 C103.5 148.5 107.2 154.2 112.6 157 L114.4 146 C114.8 143.6 116.8 142 119.1 142 L120.9 142 C123.2 142 125.2 143.6 125.6 146 L127.4 157 C132.8 154.2 136.5 148.5 136.5 141.8 C136.5 132.6 129.4 125.5 120 125.5 Z"
              fill="currentColor"
            />
          </g>
        </>
      )}
    </svg>
  )
}

/**
 * Logo ako text (prihlásenie – nie je odkaz): znak v zaoblenej aplikačnej ikone (Geppetto lockup) a slovo „MacGyver“
 * s voliteľným podtitulom „by Správcovia“.
 */
export function TextLoga({
  tmave = false,
  podtitul = false,
  kompakt = false,
  ikonaBox = false,
  className,
}: {
  tmave?: boolean
  podtitul?: boolean
  kompakt?: boolean
  /** zaoblený štvorcový box aplikačnej ikony (ako v Geppette bočnom paneli) */
  ikonaBox?: boolean
  className?: string
}) {
  return (
    <span className={cx('inline-flex items-center', kompakt ? 'gap-2.5' : 'gap-3', tmave ? 'text-white' : 'text-ink', className)}>
      {ikonaBox ? (
        <span
          aria-hidden="true"
          className={cx(
            'grid shrink-0 place-items-center border',
            kompakt ? 'size-9 rounded-[10px]' : 'size-11 rounded-[12px]',
            tmave
              ? 'border-white/25 bg-white/12'
              : 'border-panel-line bg-card',
          )}
        >
          <ZnakLoga tmave={tmave} className={kompakt ? 'size-6' : 'size-7'} />
        </span>
      ) : (
        <ZnakLoga tmave={tmave} className={podtitul ? 'size-10' : 'size-8'} />
      )}
      <span className="flex min-w-0 flex-col leading-none">
        <span
          className={cx(
            'font-extrabold tracking-[-0.028em]',
            kompakt ? 'text-[18px]' : podtitul ? 'text-[21px]' : 'text-[19px]',
          )}
        >
          MacGyver
        </span>
        {podtitul && (
          <span
            className={cx(
              'mt-[3px] text-[9.5px] font-bold uppercase tracking-[0.16em]',
              tmave ? 'text-white/80' : 'text-panel-ink-2',
            )}
          >
            by Správcovia
          </span>
        )}
      </span>
    </span>
  )
}

/**
 * Logo MacGyver v bočnom paneli a hornej lište na mobile (Geppetto `.shop-brand` lockup): zaoblená aplikačná ikona
 * so skladacím metrom M, názov „MacGyver“ a podtitul „by Správcovia“, vedie na Dashboard (`/`).
 * Prístupný názov začína viditeľným textom („MacGyver – Dashboard“, WCAG 2.5.3).
 */
export function Logo({
  href = TRASY.dashboard,
  ciel = 'Dashboard',
  tmave = false,
  kompakt = false,
  className,
}: {
  href?: string
  ciel?: string
  tmave?: boolean
  kompakt?: boolean
  className?: string
}) {
  return (
    <Link
      href={href}
      aria-label={`MacGyver – ${ciel}`}
      className={cx(
        'flex min-h-11 shrink-0 items-center rounded-xl pr-1 transition-opacity duration-150 hover:opacity-90',
        tmave && 'focus-visible:outline-panel-accent',
        className,
      )}
    >
      <TextLoga tmave={tmave} podtitul ikonaBox kompakt={kompakt} />
    </Link>
  )
}
