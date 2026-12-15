import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Brand } from '@/components/shared/brand'
import { SiteFooter } from '@/components/shared/site-footer'
import { SignOutButton } from '@/components/auth/sign-out-button'
import { buttonClasses } from '@/components/ui/button'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-line bg-surface-card">
        <div className="mx-auto flex h-14 max-w-screen-2xl items-center justify-between gap-4 px-4 md:px-6">
          <div className="flex items-center gap-6">
            <Brand href="/dashboard" />
            <nav aria-label="Main" className="hidden items-center gap-1 sm:flex">
              <Link href="/dashboard" className={buttonClasses('ghost', 'sm')}>
                Dashboard
              </Link>
              <Link href="/contracts/new" className={buttonClasses('ghost', 'sm')}>
                Review a contract
              </Link>
            </nav>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden max-w-[220px] truncate text-body-sm text-content-secondary md:inline" title={user.email}>
              {user.email}
            </span>
            <SignOutButton />
          </div>
        </div>
      </header>
      <div className="flex-1">{children}</div>
      <SiteFooter />
    </div>
  )
}
