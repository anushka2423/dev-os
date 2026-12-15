import { z } from 'zod'
import {
  MAX_CHAT_INPUT,
  MAX_CUSTOM_TERMS,
  MAX_EDIT_VALUE,
  MAX_FEEDBACK_COMMENT,
} from '@/lib/constants'

// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/

export const contractTypeSchema = z.enum(['NDA', 'MSA'])

export const emailSchema = z.string().trim().toLowerCase().email('Enter a valid email address').max(254)
export const passwordSchema = z.string().min(8, 'Password must be at least 8 characters').max(72)

export const credentialsSchema = z.object({ email: emailSchema, password: passwordSchema }).strict()

export const customTermSchema = z
  .string()
  .trim()
  .min(2, 'Term must be at least 2 characters')
  .max(80, 'Term must be 80 characters or fewer')
  .refine((value) => !CONTROL_CHARS.test(value), 'Term contains invalid characters')

export const processRequestSchema = z
  .object({
    custom_terms: z.array(customTermSchema).max(MAX_CUSTOM_TERMS, `You can add up to ${MAX_CUSTOM_TERMS} custom terms`),
  })
  .strict()

export const keyTermPatchSchema = z.union([
  z.object({ value: z.string().trim().min(1, 'Value cannot be empty').max(MAX_EDIT_VALUE) }).strict(),
  z.object({ revert: z.literal(true) }).strict(),
])

export const chatRequestSchema = z
  .object({
    contract_id: z.string().uuid(),
    message: z.string().trim().min(1, 'Message cannot be empty').max(MAX_CHAT_INPUT),
  })
  .strict()

export const feedbackRequestSchema = z
  .object({
    contract_id: z.string().uuid(),
    rating: z.enum(['up', 'down']),
    comment: z.string().trim().max(MAX_FEEDBACK_COMMENT).optional(),
  })
  .strict()

export const dashboardQuerySchema = z.object({
  sort: z.enum(['created_at', 'name', 'contract_type', 'status']).catch('created_at'),
  order: z.enum(['asc', 'desc']).catch('desc'),
})

// Only same-origin relative paths are allowed as post-login redirects.
export function safeNextPath(value: string | null | undefined, fallback = '/dashboard') {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) {
    return fallback
  }
  return value
}
