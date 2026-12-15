import { Brand } from '@/components/shared/brand'
import { AuthForm } from '@/components/auth/auth-form'
import { safeNextPath } from '@/lib/validation/schemas'

export default function LoginPage({ searchParams }: { searchParams: { next?: string; error?: string } }) {
  const initialError =
    searchParams.error === 'callback' ? 'That confirmation link is invalid or has expired. Please try again.' : null

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 px-6 py-12">
      <Brand />
      <div className="w-full max-w-md rounded-card border border-line bg-surface-card p-8">
        <AuthForm mode="login" next={safeNextPath(searchParams.next)} initialError={initialError} />
      </div>
    </main>
  )
}
