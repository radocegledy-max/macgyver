/** Krátky popis zariadenia z User-Agent (pre zoznam prihlásených zariadení). */
export function popisZariadenia(ua: string | null | undefined): string {
  if (!ua) return 'Neznáme zariadenie'
  const prehliadac = /Edg\//.test(ua)
    ? 'Edge'
    : /OPR\//.test(ua)
      ? 'Opera'
      : /Firefox\//.test(ua)
        ? 'Firefox'
        : /Chrome\//.test(ua)
          ? 'Chrome'
          : /Safari\//.test(ua)
            ? 'Safari'
            : 'Prehliadač'
  const system = /iPhone|iPad|iPod/.test(ua)
    ? 'iOS'
    : /Android/.test(ua)
      ? 'Android'
      : /Windows/.test(ua)
        ? 'Windows'
        : /Mac OS X|Macintosh/.test(ua)
          ? 'macOS'
          : /Linux/.test(ua)
            ? 'Linux'
            : null
  return system ? `${prehliadac} · ${system}` : prehliadac
}

const FORMAT_CASU = new Intl.DateTimeFormat('sk-SK', {
  timeZone: 'Europe/Bratislava',
  day: 'numeric',
  month: 'numeric',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

/** Dátum a čas v Europe/Bratislava (server beží v UTC). */
export function formatCasu(datum: Date | string): string {
  return FORMAT_CASU.format(typeof datum === 'string' ? new Date(datum) : datum)
}
