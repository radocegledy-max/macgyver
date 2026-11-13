/**
 * Asistent a kontrola (Handoff: AssistantPanel, CommandLine, PriceSuggestions, RelationChecks,
 * WarningList; AiTag je v components/ui). Do konfigurátora sa vkladá ako `<KonfiguratorModulu kod={kod} asistent={<AsistentModulu />} />`.
 */
export { AsistentModulu } from './AsistentModulu'
export { AsistentProvider, useAsistent, type HodnotaAsistenta } from './AsistentKontext'
export { AssistantPanel } from './AssistantPanel'
export { CommandLine } from './CommandLine'
export { PriceSuggestions } from './PriceSuggestions'
export { RelationChecks } from './RelationChecks'
export { WarningList } from './WarningList'
export { zamietniNavrhVsade } from './zamietnutie'
