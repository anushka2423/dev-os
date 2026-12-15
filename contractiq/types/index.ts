export type ApiError = {
  error: { code: string; message: string }
}

export type ContractType = 'NDA' | 'MSA'
export type DetectedType = ContractType | 'OTHER'
export type ContractStatus = 'uploaded' | 'processing' | 'completed' | 'error'

export type ContractSummary = {
  id: string
  name: string
  contract_type: ContractType
  status: ContractStatus
  created_at: string
}

export type ContractDetail = ContractSummary & {
  detected_type: DetectedType | null
  error_message: string | null
  file_path: string | null
  page_count: number
  updated_at: string
}

export type KeyTerm = {
  id: string
  contract_id: string
  term_name: string
  is_custom: boolean
  original_value: string | null
  edited_value: string | null
  is_edited: boolean
  page_number: number | null
  confidence_score: number
  source_sentence: string | null
  sort_order: number
}

export type ChatRole = 'user' | 'assistant'

export type ChatMessage = {
  id: string
  role: ChatRole
  content: string
  cited_pages: number[]
  created_at: string
}

export type Feedback = {
  rating: 'up' | 'down'
  comment: string | null
}

export type ParsedPage = { page: number; text: string }

export type ViewerTarget = { page: number; nonce: number; sentence?: string | null }
