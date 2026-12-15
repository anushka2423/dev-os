export type ConfidenceBand = 'high' | 'medium' | 'low'

export const LOW_CONFIDENCE_MESSAGE =
  'Low confidence — we recommend verifying this in the document directly.'

export function confidenceBand(score: number): ConfidenceBand {
  if (score >= 80) return 'high'
  if (score >= 50) return 'medium'
  return 'low'
}

export const BAND_LABEL: Record<ConfidenceBand, string> = {
  high: 'High',
  medium: 'Medium',
  low: 'Low',
}
