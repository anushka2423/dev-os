export type QueryClass = 'contract' | 'history' | 'both'

const HISTORY_PATTERNS = [
  /\bearlier\b/i,
  /\byou (said|mentioned|told|answered)\b/i,
  /\bprevious(ly)?\b/i,
  /\blast (answer|question|message)\b/i,
  /\bso far\b/i,
  /\bwe (discussed|talked)\b/i,
  /\bwhat did (i|you)\b/i,
]

const CONTRACT_PATTERNS = [
  /\b(contract|agreement|clause|section|party|parties|term|terms|nda|msa|liab|indemn|payment|terminat)/i,
]

// Rule-based so it costs no extra model call.
export function classifyQuery(message: string): QueryClass {
  const mentionsHistory = HISTORY_PATTERNS.some((pattern) => pattern.test(message))
  if (!mentionsHistory) return 'contract'
  const mentionsContract = CONTRACT_PATTERNS.some((pattern) => pattern.test(message))
  return mentionsContract ? 'both' : 'history'
}
