import { Skeleton } from '@/components/ui/skeleton'

export default function ContractLoading() {
  return (
    <main className="mx-auto flex max-w-screen-2xl flex-col gap-4 px-4 py-6 md:px-6" aria-busy="true">
      <Skeleton className="h-8 w-72" />
      <Skeleton className="h-10 w-full" />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <Skeleton className="h-[60vh]" />
        <Skeleton className="h-[60vh]" />
      </div>
    </main>
  )
}
