type Props = { total: number; nda: number; msa: number }

export function SummaryTiles({ total, nda, msa }: Props) {
  const tiles = [
    { label: 'Contracts reviewed', value: total },
    { label: 'NDAs', value: nda },
    { label: 'MSAs', value: msa },
  ]
  return (
    <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
      {tiles.map((tile) => (
        <div key={tile.label} className="flex flex-col gap-2 rounded-card border border-line bg-surface-card p-6">
          <dt className="text-body-sm text-content-secondary">{tile.label}</dt>
          <dd className="text-h4 tabular-nums text-content-primary">{tile.value}</dd>
        </div>
      ))}
    </dl>
  )
}
