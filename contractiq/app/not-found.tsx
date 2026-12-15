import Link from 'next/link'
import { buttonClasses } from '@/components/ui/button'

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="text-h5 text-content-primary">Page not found</h1>
      <p className="max-w-md text-body-sm text-content-secondary">
        The page you are looking for does not exist, or you do not have access to it.
      </p>
      <Link href="/dashboard" className={buttonClasses('primary')}>
        Go to dashboard
      </Link>
    </main>
  )
}
