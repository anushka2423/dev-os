import type { ContractType } from '@/types'

export type TermDefinition = { name: string; description: string }

export const STANDARD_TERMS: Record<ContractType, TermDefinition[]> = {
  NDA: [
    { name: 'Parties', description: 'Who is bound by the agreement.' },
    { name: 'Effective Date', description: 'The date the agreement starts.' },
    { name: 'Confidentiality Obligations', description: 'What you must keep secret and how carefully.' },
    { name: 'Permitted Disclosures', description: 'Who you may share confidential information with.' },
    { name: 'Term & Duration', description: 'How long the agreement and the secrecy duty last.' },
    { name: 'Governing Law', description: 'Which jurisdiction’s law interprets the agreement.' },
    { name: 'Jurisdiction', description: 'Which courts hear any dispute.' },
    { name: 'IP Ownership', description: 'Who owns the information and any resulting ideas.' },
    { name: 'Non-Solicitation', description: 'Limits on hiring or approaching the other side’s people or clients.' },
    { name: 'Breach & Remedy', description: 'What happens if the agreement is broken.' },
  ],
  MSA: [
    { name: 'Parties', description: 'Who is bound by the agreement.' },
    { name: 'Service Scope', description: 'What work or services are covered.' },
    { name: 'Payment Terms', description: 'How much is paid and when.' },
    { name: 'Invoice Schedule', description: 'How often invoices are issued.' },
    { name: 'Late Payment Penalty', description: 'Fees or interest charged on late payments.' },
    { name: 'Liability Cap', description: 'The maximum amount either side can be held liable for.' },
    { name: 'Indemnification', description: 'Who must cover the other side’s losses in certain cases.' },
    { name: 'IP Ownership', description: 'Who owns the work product and existing materials.' },
    { name: 'Termination Clause', description: 'How and when the agreement can be ended.' },
    { name: 'Governing Law', description: 'Which jurisdiction’s law interprets the agreement.' },
    { name: 'Dispute Resolution', description: 'How disagreements are handled (courts, arbitration, mediation).' },
    { name: 'Notice Period', description: 'How much warning is needed to terminate or change terms.' },
  ],
}

export function standardTermNames(type: ContractType) {
  return STANDARD_TERMS[type].map((term) => term.name)
}

export function isStandardTermName(name: string) {
  const lowered = name.trim().toLowerCase()
  return (['NDA', 'MSA'] as ContractType[]).some((type) =>
    STANDARD_TERMS[type].some((term) => term.name.toLowerCase() === lowered)
  )
}
