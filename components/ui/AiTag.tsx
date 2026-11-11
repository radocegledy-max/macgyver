import { cx } from './cx'

/**
 * Neutrálny štítok „AI“ (Main:316, 524, 754). Handoff ho uvádza v components/asistent, ale používa ho
 * aj Sprievodca a duchový riadok – preto je medzi základnými prvkami.
 */
export function AiTag({ className }: { className?: string }) {
  return <span className={cx('rounded-md bg-ai-soft px-1.5 py-0.5 text-[11px] font-bold tracking-wide text-ai', className)}>AI</span>
}
