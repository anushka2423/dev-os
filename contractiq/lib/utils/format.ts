export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
}

export function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
}

// Keeps only characters that are safe in a storage object name.
export function safeFileName(name: string) {
  const cleaned = name.replace(/[^A-Za-z0-9._ -]/g, '').replace(/\s+/g, ' ').trim()
  const base = cleaned || 'contract.pdf'
  const withExt = base.toLowerCase().endsWith('.pdf') ? base : `${base}.pdf`
  return withExt.slice(-120)
}

export function effectiveValue(term: { original_value: string | null; edited_value: string | null; is_edited: boolean }) {
  return term.is_edited && term.edited_value !== null ? term.edited_value : term.original_value
}
