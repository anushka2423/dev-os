import Link from 'next/link'
import { FileText, Plus } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { dashboardQuerySchema } from '@/lib/validation/schemas'
import { SummaryTiles } from '@/components/dashboard/summary-tiles'
import { ContractTable } from '@/components/dashboard/contract-table'
import { Banner } from '@/components/ui/banner'
import { buttonClasses } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import type { ContractSummary } from '@/types'

export const dynamic = 'force-dynamic'

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: { sort?: string; order?: string }
}) {
  const { sort, order } = dashboardQuerySchema.parse({ sort: searchParams.sort, order: searchParams.order })

  const supabase = createClient()
  const { data, error } = await supabase
    .from('contracts')
    .select('id, name, contract_type, status, created_at')
    .order(sort, { ascending: order === 'asc' })
    .limit(200)

  const items = (data ?? []) as ContractSummary[]
  const nda = items.filter((item) => item.contract_type === 'NDA').length
  const msa = items.filter((item) => item.contract_type === 'MSA').length

  return (
    <main className="mx-auto flex max-w-screen-xl flex-col gap-6 px-4 py-8 md:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-h4 text-content-primary">Dashboard</h1>
        <Link href="/contracts/new" className={buttonClasses('primary')}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          Review a contract
        </Link>
      </div>

      {error ? (
        <Banner
          tone="danger"
          action={
            <Link href="/dashboard" className={buttonClasses('secondary', 'sm')}>
              Retry
            </Link>
          }
        >
          We could not load your contracts. Please try again.
        </Banner>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<FileText className="h-8 w-8" aria-hidden="true" />}
          title="No contracts reviewed yet"
          description="Upload your first contract to begin."
          action={
            <Link href="/contracts/new" className={buttonClasses('primary')}>
              Review a contract
            </Link>
          }
        />
      ) : (
        <>
          <SummaryTiles total={items.length} nda={nda} msa={msa} />
          <section aria-labelledby="history-title" className="flex flex-col gap-3">
            <h2 id="history-title" className="text-h5 text-content-primary">
              Your contracts
            </h2>
            <ContractTable items={items} sort={sort} order={order} />
          </section>
        </>
      )}
    </main>
  )
}
