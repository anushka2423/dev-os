import { UploadForm } from '@/components/contracts/upload-form'

export default function NewContractPage() {
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 px-4 py-8 md:px-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-h4 text-content-primary">Review a contract</h1>
        <p className="text-body-sm text-content-secondary">
          Choose the contract type and upload a PDF. You can add your own key terms before the analysis starts.
        </p>
      </div>
      <UploadForm />
    </main>
  )
}
