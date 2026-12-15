import { Brand } from '@/components/shared/brand'
import { AuthForm } from '@/components/auth/auth-form'
import { safeNextPath } from '@/lib/validation/schemas'

export default function SignupPage({ searchParams }: { searchParams: { next?: string } }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 px-6 py-12">
      <Brand />
      <div className="w-full max-w-md rounded-card border border-line bg-surface-card p-8">
        <AuthForm mode="signup" next={safeNextPath(searchParams.next)} />
      </div>
    </main>
  )
}
