import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { parsePages } from '@/lib/pdf/pages'
import { buttonClasses } from '@/components/ui/button'
import { ContractProcessor } from '@/components/contracts/contract-processor'
import { ResultsView } from '@/components/contracts/results-view'
import type { ContractDetail, ContractType, Feedback, KeyTerm } from '@/types'

export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function ContractPage({ params }: { params: { id: string } }) {
  if (!UUID.test(params.id)) notFound()

  const supabase = createClient()
  const { data: contract } = await supabase
    .from('contracts')
    .select(
      'id, name, contract_type, status, created_at, updated_at, detected_type, error_message, file_path, page_count, contract_text'
    )
    .eq('id', params.id)
    .maybeSingle()
  if (!contract) notFound()

  if (contract.status !== 'completed') {
    return (
      <main className="flex flex-col gap-6 px-4 py-8 md:px-6">
        <div className="mx-auto w-full max-w-2xl">
          <Link href="/dashboard" className={buttonClasses('ghost', 'sm')}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Dashboard
          </Link>
        </div>
        <ContractProcessor
          contractId={contract.id}
          contractType={contract.contract_type as ContractType}
          status={contract.status}
          errorMessage={contract.error_message}
        />
      </main>
    )
  }

  const [{ data: terms }, { data: feedback }] = await Promise.all([
    supabase
      .from('key_terms')
      .select(
        'id, contract_id, term_name, is_custom, original_value, edited_value, is_edited, page_number, confidence_score, source_sentence, sort_order'
      )
      .eq('contract_id', contract.id)
      .order('sort_order'),
    supabase.from('user_feedback').select('rating, comment').eq('contract_id', contract.id).maybeSingle(),
  ])

  // Retention bookkeeping only; failures here must never block the page.
  void createAdminClient()
    .from('contracts')
    .update({ last_accessed_at: new Date().toISOString() })
    .eq('id', contract.id)
    .then(() => undefined)

  const { contract_text: contractText, ...detail } = contract

  return (
    <ResultsView
      contract={detail as ContractDetail}
      initialTerms={(terms ?? []) as KeyTerm[]}
      pages={parsePages(contractText)}
      feedback={(feedback ?? null) as Feedback | null}
    />
  )
}
