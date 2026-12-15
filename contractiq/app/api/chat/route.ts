import { ApiError, handleError, ok, readJson } from '@/lib/http/api'
import { requireAuth } from '@/lib/security/authGuard'
import { enforceRateLimit } from '@/lib/security/rateLimiter'
import { chatRequestSchema } from '@/lib/validation/schemas'
import { sanitizeForLLM } from '@/lib/security/promptInjectionGuard'
import { verifyContractOwnership, verifySessionOwnership } from '@/lib/security/chatSecurity'
import { createAdminClient } from '@/lib/supabase/admin'
import { classifyQuery } from '@/lib/ai/classify'
import { historyLimit, runChat } from '@/lib/ai/chat'
import { MAX_CHAT_MESSAGES } from '@/lib/constants'

export const runtime = 'nodejs'
export const maxDuration = 60

const MESSAGE_COLUMNS = 'id, role, content, cited_pages, created_at'

export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireAuth()
    const parsed = chatRequestSchema.parse(await readJson(request))
    const contract_id = parsed.contract_id
    // Injection attempts are rejected here, before any database or AI call.
    const message = sanitizeForLLM(parsed.message)

    const contract = await verifyContractOwnership(supabase, user.id, contract_id, { requireCompleted: true })

    const admin = createAdminClient()
    let session = await verifySessionOwnership(supabase, user.id, contract_id)

    let history: { role: 'user' | 'assistant'; content: string }[] = []
    if (session) {
      const { data: rows } = await supabase
        .from('chat_messages')
        .select('role, content')
        .eq('session_id', session.id)
        .order('created_at', { ascending: true })
        .limit(MAX_CHAT_MESSAGES)
      history = rows ?? []
      if (history.length >= MAX_CHAT_MESSAGES) {
        throw new ApiError(429, 'CHAT_LIMIT', 'This chat has reached its message limit.')
      }
    }

    await enforceRateLimit(user.id, 'chat')

    if (!session) {
      const { data: created, error } = await admin
        .from('chat_sessions')
        .upsert({ contract_id, user_id: user.id }, { onConflict: 'contract_id' })
        .select('id')
        .single()
      if (error || !created) throw new ApiError(500, 'INTERNAL_ERROR', 'We could not start the chat. Please try again.')
      session = created
    }

    const { data: termRows } = await supabase
      .from('key_terms')
      .select('term_name, original_value, edited_value, page_number')
      .eq('contract_id', contract_id)
      .order('sort_order')
    const keyTerms = (termRows ?? []).map((row) => ({
      name: row.term_name,
      value: row.edited_value ?? row.original_value,
      page: row.page_number,
    }))

    const queryClass = classifyQuery(message)
    const result = await runChat({
      userId: user.id,
      contractType: contract.contract_type,
      contractText: contract.contract_text,
      pageCount: contract.page_count,
      queryClass,
      keyTerms,
      history: history.slice(-historyLimit()),
      message,
    })

    // Distinct timestamps keep the pair in order (one statement would share now()).
    const userAt = new Date()
    const assistantAt = new Date(userAt.getTime() + 1)
    const { data: saved, error: saveError } = await admin
      .from('chat_messages')
      .insert([
        {
          session_id: session.id,
          user_id: user.id,
          role: 'user',
          content: message,
          cited_pages: [],
          query_class: queryClass,
          created_at: userAt.toISOString(),
        },
        {
          session_id: session.id,
          user_id: user.id,
          role: 'assistant',
          content: result.content,
          cited_pages: result.citedPages,
          query_class: queryClass,
          created_at: assistantAt.toISOString(),
        },
      ])
      .select(MESSAGE_COLUMNS)
      .order('created_at', { ascending: true })
    if (saveError || !saved || saved.length !== 2) {
      throw new ApiError(500, 'INTERNAL_ERROR', 'We could not save the conversation. Please try again.')
    }

    return ok({ user_message: saved[0], assistant_message: saved[1], query_class: queryClass })
  } catch (error) {
    return handleError(error)
  }
}
