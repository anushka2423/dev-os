'use client'

import { useState, type FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Eye, EyeOff, MailCheck } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { credentialsSchema } from '@/lib/validation/schemas'
import { Banner } from '@/components/ui/banner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { ApiError } from '@/types'

type Props = { mode: 'login' | 'signup'; next: string; initialError?: string | null }

const COPY = {
  login: {
    title: 'Log in',
    description: 'Welcome back. Pick up where you left off.',
    submit: 'Log in',
    switchText: 'New to ContractIQ?',
    switchLink: 'Create an account',
    switchHref: '/signup',
  },
  signup: {
    title: 'Create your account',
    description: 'Review your first NDA or MSA in minutes.',
    submit: 'Create account',
    switchText: 'Already have an account?',
    switchLink: 'Log in',
    switchHref: '/login',
  },
} as const

export function AuthForm({ mode, next, initialError = null }: Props) {
  const router = useRouter()
  const copy = COPY[mode]
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(initialError)
  const [submitting, setSubmitting] = useState(false)
  const [checkEmail, setCheckEmail] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    const parsed = credentialsSchema.safeParse({ email, password })
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check your details and try again.')
      return
    }

    setSubmitting(true)
    try {
      if (mode === 'login') {
        const response = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(parsed.data),
        })
        if (!response.ok) {
          const body = (await response.json().catch(() => null)) as ApiError | null
          setError(body?.error.message ?? 'We could not log you in. Please try again.')
          return
        }
        router.replace(next)
        router.refresh()
        return
      }

      const supabase = createClient()
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: parsed.data.email,
        password: parsed.data.password,
        options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
      })
      if (signUpError) {
        setError(signUpError.message)
        return
      }
      if (data.session) {
        router.replace(next)
        router.refresh()
        return
      }
      // Email confirmation is on (also shown for already-registered emails to avoid account enumeration).
      setCheckEmail(true)
    } catch {
      setError('Something went wrong. Check your connection and try again.')
    } finally {
      setSubmitting(false)
    }
  }

  if (checkEmail) {
    return (
      <div className="flex flex-col items-center gap-3 text-center" role="status">
        <MailCheck className="h-8 w-8 text-brand" aria-hidden="true" />
        <h1 className="text-h5 text-content-primary">Check your email</h1>
        <p className="text-body-sm text-content-secondary">
          We sent a confirmation link to <span className="font-medium text-content-primary">{email}</span>. Open it to
          finish creating your account, then log in.
        </p>
        <Link href="/login" className="text-body-sm text-brand hover:underline">
          Back to log in
        </Link>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-h5 text-content-primary">{copy.title}</h1>
        <p className="text-body-sm text-content-secondary">{copy.description}</p>
      </div>

      {error ? <Banner tone="danger">{error}</Banner> : null}

      <div className="flex flex-col gap-4">
        <label className="flex flex-col gap-2 text-body-sm text-content-secondary">
          Email
          <Input
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            disabled={submitting}
            invalid={Boolean(error)}
            required
          />
        </label>
        <label className="flex flex-col gap-2 text-body-sm text-content-secondary">
          Password
          <span className="relative">
            <Input
              type={showPassword ? 'text' : 'password'}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              disabled={submitting}
              invalid={Boolean(error)}
              className="pr-10"
              required
              minLength={8}
            />
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-1 top-1 flex h-8 w-8 items-center justify-center rounded-button text-content-secondary hover:bg-surface-subtle"
            >
              {showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
            </button>
          </span>
          {mode === 'signup' ? <span className="text-body-sm text-content-secondary">At least 8 characters.</span> : null}
        </label>
      </div>

      <Button type="submit" loading={submitting} className="w-full">
        {submitting ? 'Please wait…' : copy.submit}
      </Button>

      <p className="text-center text-body-sm text-content-secondary">
        {copy.switchText}{' '}
        <Link href={copy.switchHref} className="text-brand hover:underline">
          {copy.switchLink}
        </Link>
      </p>
    </form>
  )
}
