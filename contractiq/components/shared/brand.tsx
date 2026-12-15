import Link from 'next/link'
import { FileCheck2 } from 'lucide-react'

export function Brand({ href = '/' }: { href?: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2 rounded-button text-h5 text-content-primary">
      <span className="flex h-8 w-8 items-center justify-center rounded-button bg-brand text-content-inverse">
        <FileCheck2 className="h-5 w-5" aria-hidden="true" />
      </span>
      ContractIQ
    </Link>
  )
}
