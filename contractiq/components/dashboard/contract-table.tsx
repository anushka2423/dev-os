import Link from 'next/link'
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react'
import { StatusBadge } from '@/components/contracts/status-badge'
import { DeleteContractButton } from '@/components/dashboard/delete-contract-button'
import { Badge } from '@/components/ui/badge'
import { buttonClasses } from '@/components/ui/button'
import { formatDate } from '@/lib/utils/format'
import type { ContractSummary } from '@/types'

export type SortKey = 'created_at' | 'name' | 'contract_type' | 'status'
export type SortOrder = 'asc' | 'desc'

const COLUMNS: { key: SortKey; label: string }[] = [
  { key: 'name', label: 'Contract' },
  { key: 'contract_type', label: 'Type' },
  { key: 'created_at', label: 'Uploaded' },
  { key: 'status', label: 'Status' },
]

function actionLabel(status: ContractSummary['status']) {
  if (status === 'completed') return 'Open'
  if (status === 'error') return 'Retry'
  return 'Continue'
}

export function ContractTable({
  items,
  sort,
  order,
}: {
  items: ContractSummary[]
  sort: SortKey
  order: SortOrder
}) {
  return (
    <div className="overflow-x-auto rounded-card border border-line bg-surface-card">
      <table className="w-full min-w-[640px] border-collapse text-left">
        <thead>
          <tr className="border-b border-line bg-surface-page">
            {COLUMNS.map((column) => {
              const active = sort === column.key
              const nextOrder: SortOrder = active && order === 'asc' ? 'desc' : 'asc'
              const Icon = !active ? ArrowUpDown : order === 'asc' ? ArrowUp : ArrowDown
              return (
                <th
                  key={column.key}
                  scope="col"
                  aria-sort={active ? (order === 'asc' ? 'ascending' : 'descending') : 'none'}
                  className="px-4 py-3 text-body-sm font-medium text-content-secondary"
                >
                  <Link
                    href={`/dashboard?sort=${column.key}&order=${nextOrder}`}
                    className="inline-flex items-center gap-1 rounded-badge hover:text-content-primary"
                  >
                    {column.label}
                    <Icon className="h-3 w-3" aria-hidden="true" />
                  </Link>
                </th>
              )
            })}
            <th scope="col" className="px-4 py-3 text-right text-body-sm font-medium text-content-secondary">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.id} className="border-b border-surface-subtle last:border-0 hover:bg-surface-page">
              <td className="max-w-[320px] px-4 py-3">
                <Link
                  href={`/contracts/${item.id}`}
                  title={item.name}
                  className="block truncate text-body-lg text-content-primary hover:text-brand"
                >
                  {item.name}
                </Link>
              </td>
              <td className="px-4 py-3">
                <Badge tone="neutral">{item.contract_type}</Badge>
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-body-sm text-content-secondary">
                {formatDate(item.created_at)}
              </td>
              <td className="px-4 py-3">
                <StatusBadge status={item.status} />
              </td>
              <td className="px-4 py-3">
                <div className="flex items-center justify-end gap-2">
                  <Link href={`/contracts/${item.id}`} className={buttonClasses('secondary', 'sm')}>
                    {actionLabel(item.status)}
                  </Link>
                  <DeleteContractButton id={item.id} name={item.name} />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
