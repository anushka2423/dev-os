'use client'

import { useCallback, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Banner } from '@/components/ui/banner'
import { buttonClasses } from '@/components/ui/button'
import { DisclaimerBanner } from '@/components/shared/disclaimer-banner'
import { DeleteContractButton } from '@/components/dashboard/delete-contract-button'
import { ContractViewer } from '@/components/contracts/contract-viewer'
import { KeyTermsPanel } from '@/components/contracts/key-terms-panel'
import { FeedbackWidget } from '@/components/contracts/feedback-widget'
import { ChatPanel } from '@/components/chat/chat-panel'
import { cn } from '@/lib/utils/cn'
import type { ContractDetail, Feedback, KeyTerm, ParsedPage, ViewerTarget } from '@/types'

type Tab = 'terms' | 'chat'

type Props = {
  contract: ContractDetail
  initialTerms: KeyTerm[]
  pages: ParsedPage[]
  feedback: Feedback | null
}

export function ResultsView({ contract, initialTerms, pages, feedback }: Props) {
  const [terms, setTerms] = useState(initialTerms)
  const [tab, setTab] = useState<Tab>('terms')
  const [target, setTarget] = useState<ViewerTarget | null>(null)

  const navigate = useCallback((page: number, sentence?: string | null) => {
    setTarget((current) => ({ page, sentence, nonce: (current?.nonce ?? 0) + 1 }))
  }, [])

  const replaceTerm = useCallback((updated: KeyTerm) => {
    setTerms((current) => current.map((term) => (term.id === updated.id ? updated : term)))
  }, [])

  const mismatch = contract.detected_type !== null && contract.detected_type !== contract.contract_type

  return (
    <main className="mx-auto flex max-w-screen-2xl flex-col gap-4 px-4 py-6 md:px-6">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/dashboard" className={buttonClasses('ghost', 'sm')} aria-label="Back to dashboard">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        </Link>
        <h1 className="min-w-0 truncate text-h5 text-content-primary" title={contract.name}>
          {contract.name}
        </h1>
        <Badge tone="neutral">{contract.contract_type}</Badge>
        <span className="text-body-sm tabular-nums text-content-secondary">
          {contract.page_count} {contract.page_count === 1 ? 'page' : 'pages'}
        </span>
        <div className="ml-auto">
          <DeleteContractButton id={contract.id} name={contract.name} redirectTo="/dashboard" />
        </div>
      </div>

      <DisclaimerBanner />
      {mismatch ? (
        <Banner tone="warning">
          This looks more like {contract.detected_type === 'OTHER' ? 'a different kind of contract' : `an ${contract.detected_type}`}{' '}
          than the {contract.contract_type} you selected. Terms may be less accurate, so verify them carefully.
        </Banner>
      ) : null}

      <div className="grid grid-cols-1 gap-4 lg:h-[calc(100vh-14rem)] lg:min-h-[560px] lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <div className="h-[70vh] min-h-0 lg:h-full">
          <ContractViewer contractId={contract.id} hasPdf={Boolean(contract.file_path)} pages={pages} target={target} />
        </div>

        <section aria-label="Analysis" className="flex min-h-[480px] min-w-0 flex-col overflow-hidden rounded-card border border-line bg-surface-page lg:h-full lg:min-h-0">
          <div role="tablist" aria-label="Analysis views" className="flex border-b border-line bg-surface-card">
            {(
              [
                { key: 'terms', label: `Key terms (${terms.length})` },
                { key: 'chat', label: 'Chat with contract' },
              ] as const
            ).map((item) => (
              <button
                key={item.key}
                id={`tab-${item.key}`}
                role="tab"
                type="button"
                aria-selected={tab === item.key}
                aria-controls={`panel-${item.key}`}
                onClick={() => setTab(item.key)}
                className={cn(
                  'flex-1 border-b-2 px-4 py-3 text-body-lg transition-colors duration-fast',
                  tab === item.key
                    ? 'border-brand text-brand'
                    : 'border-transparent text-content-secondary hover:bg-surface-subtle'
                )}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div
            id="panel-terms"
            role="tabpanel"
            aria-labelledby="tab-terms"
            hidden={tab !== 'terms'}
            className="min-h-0 flex-1 overflow-y-auto p-4"
          >
            <div className="flex flex-col gap-4">
              <KeyTermsPanel terms={terms} onTermChange={replaceTerm} onNavigate={navigate} />
              <FeedbackWidget contractId={contract.id} initial={feedback} />
            </div>
          </div>

          <div
            id="panel-chat"
            role="tabpanel"
            aria-labelledby="tab-chat"
            hidden={tab !== 'chat'}
            className="min-h-0 flex-1 bg-surface-page"
          >
            <ChatPanel contractId={contract.id} onCite={(page) => navigate(page)} />
          </div>
        </section>
      </div>
    </main>
  )
}
