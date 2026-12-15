import Link from 'next/link'
import { FileSearch, MessageSquareText, UploadCloud } from 'lucide-react'
import { Brand } from '@/components/shared/brand'
import { SiteFooter } from '@/components/shared/site-footer'
import { buttonClasses } from '@/components/ui/button'
import { DISCLAIMER } from '@/lib/constants'

const STEPS = [
  {
    title: 'Upload',
    body: 'Drop in an NDA or MSA as a text PDF, up to 20 pages.',
    Icon: UploadCloud,
  },
  {
    title: 'Review',
    body: 'See each key term with its page number, the exact sentence it came from, and a confidence score.',
    Icon: FileSearch,
  },
  {
    title: 'Ask',
    body: 'Chat with the contract in plain English. Answers come only from your document and cite the page.',
    Icon: MessageSquareText,
  },
]

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="mx-auto flex w-full max-w-screen-xl items-center justify-between px-4 py-4 md:px-6">
        <Brand />
        <nav aria-label="Account" className="flex items-center gap-2">
          <Link href="/login" className={buttonClasses('secondary')}>
            Sign in
          </Link>
          <Link href="/signup" className={buttonClasses('primary')}>
            Get started free
          </Link>
        </nav>
      </header>

      <main className="mx-auto flex w-full max-w-screen-xl flex-1 flex-col gap-16 px-4 py-16 md:px-6 md:py-24">
        <section className="flex max-w-3xl flex-col gap-6" aria-labelledby="hero-title">
          <h1 id="hero-title" className="text-h2 text-content-primary md:text-h1">
            Understand any NDA or MSA before you sign it.
          </h1>
          <p className="text-body-lg font-normal text-content-secondary">
            ContractIQ pulls out the terms that matter, shows where each one lives in the document, and tells you how
            sure it is. Review in about 15 minutes instead of 90.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/signup" className={buttonClasses('primary')}>
              Get started free
            </Link>
            <Link href="/login" className={buttonClasses('secondary')}>
              Sign in
            </Link>
          </div>
        </section>

        <section className="flex flex-col gap-6" aria-labelledby="how-title">
          <h2 id="how-title" className="text-h5 text-content-primary">
            How it works
          </h2>
          <ol className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {STEPS.map(({ title, body, Icon }, index) => (
              <li key={title} className="flex flex-col gap-3 rounded-card border border-line bg-surface-card p-6">
                <span className="flex h-10 w-10 items-center justify-center rounded-button bg-brand-subtle text-brand">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <h3 className="text-body-lg text-content-primary">
                  {index + 1}. {title}
                </h3>
                <p className="text-body-sm text-content-secondary">{body}</p>
              </li>
            ))}
          </ol>
        </section>

        <p className="max-w-3xl text-body-sm text-content-secondary">{DISCLAIMER}</p>
      </main>

      <SiteFooter />
    </div>
  )
}
