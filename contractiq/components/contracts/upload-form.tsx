'use client'

import { useRef, useState, type DragEvent } from 'react'
import { useRouter } from 'next/navigation'
import { FileText, UploadCloud, X } from 'lucide-react'
import { Banner } from '@/components/ui/banner'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils/cn'
import { formatBytes } from '@/lib/utils/format'
import { MAX_FILE_BYTES } from '@/lib/constants'
import type { ApiError, ContractType } from '@/types'

const TYPES: { value: ContractType; label: string; hint: string }[] = [
  { value: 'NDA', label: 'NDA', hint: 'Non-Disclosure Agreement' },
  { value: 'MSA', label: 'MSA', hint: 'Master Service Agreement' },
]

function validateFile(file: File): string | null {
  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
  if (!isPdf) return 'Only PDF files are supported.'
  if (file.size === 0) return 'This file is empty.'
  if (file.size > MAX_FILE_BYTES) return 'This file is over 10 MB. Upload a smaller PDF.'
  return null
}

export function UploadForm() {
  const router = useRouter()
  const inputRef = useRef<HTMLInputElement>(null)
  const [contractType, setContractType] = useState<ContractType>('NDA')
  const [file, setFile] = useState<File | null>(null)
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)

  function choose(selected: File | undefined) {
    if (!selected) return
    const problem = validateFile(selected)
    setError(problem)
    setFile(problem ? null : selected)
  }

  function onDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault()
    setDragging(false)
    if (event.dataTransfer.files.length > 1) {
      setError('Upload one PDF at a time.')
      return
    }
    choose(event.dataTransfer.files[0])
  }

  async function upload() {
    if (!file) return
    setUploading(true)
    setError(null)
    try {
      const body = new FormData()
      body.append('file', file)
      body.append('contract_type', contractType)
      const response = await fetch('/api/contracts/upload', { method: 'POST', body })
      const json = (await response.json().catch(() => null)) as
        | ApiError
        | { contract_id: string }
        | null
      if (!response.ok || !json || !('contract_id' in json)) {
        setError(json && 'error' in json ? json.error.message : 'The upload failed. Please try again.')
        return
      }
      router.push(`/contracts/${json.contract_id}`)
    } catch {
      setError('We could not reach the server. Check your connection and try again.')
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <fieldset className="flex flex-col gap-2" disabled={uploading}>
        <legend className="mb-2 text-body-lg text-content-primary">1. Contract type</legend>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {TYPES.map((type) => (
            <label
              key={type.value}
              className={cn(
                'flex cursor-pointer items-center gap-3 rounded-card border p-3 transition-colors duration-fast',
                contractType === type.value
                  ? 'border-brand bg-brand-subtle'
                  : 'border-line bg-surface-card hover:bg-surface-subtle'
              )}
            >
              <input
                type="radio"
                name="contract_type"
                value={type.value}
                checked={contractType === type.value}
                onChange={() => setContractType(type.value)}
                className="h-4 w-4 accent-brand"
              />
              <span className="flex flex-col">
                <span className="text-body-lg text-content-primary">{type.label}</span>
                <span className="text-body-sm text-content-secondary">{type.hint}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="flex flex-col gap-2">
        <p className="text-body-lg text-content-primary">2. Upload the PDF</p>
        {file ? (
          <div className="flex items-center gap-3 rounded-card border border-line bg-surface-card p-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-button bg-surface-subtle text-content-secondary">
              <FileText className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-body-lg text-content-primary" title={file.name}>
                {file.name}
              </p>
              <p className="text-body-sm tabular-nums text-content-secondary">PDF · {formatBytes(file.size)}</p>
            </div>
            <Button
              variant="ghost"
              size="sm"
              disabled={uploading}
              onClick={() => {
                setFile(null)
                if (inputRef.current) inputRef.current.value = ''
              }}
              aria-label="Remove selected file"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        ) : (
          <label
            onDragOver={(event) => {
              event.preventDefault()
              setDragging(true)
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            className={cn(
              'flex cursor-pointer flex-col items-center gap-2 rounded-card border-2 border-dashed px-6 py-12 text-center transition-colors duration-fast',
              dragging ? 'border-brand bg-brand-subtle' : 'border-line-strong bg-surface-card hover:bg-surface-subtle',
              'focus-within:ring-2 focus-within:ring-brand focus-within:ring-offset-2'
            )}
          >
            <UploadCloud className="h-8 w-8 text-content-secondary" aria-hidden="true" />
            <span className="text-body-lg text-content-primary">
              {dragging ? 'Drop to upload' : 'Drag a PDF here or browse'}
            </span>
            <span className="text-body-sm text-content-secondary">
              Text PDFs only, up to 10 MB and 20 pages. Scanned documents are not supported yet.
            </span>
            <input
              ref={inputRef}
              type="file"
              accept="application/pdf,.pdf"
              className="sr-only"
              onChange={(event) => choose(event.target.files?.[0])}
            />
          </label>
        )}
      </div>

      {error ? <Banner tone="danger">{error}</Banner> : null}
      {uploading ? (
        <Banner tone="info">Uploading and reading your PDF… this usually takes a few seconds.</Banner>
      ) : null}

      <div>
        <Button onClick={upload} disabled={!file} loading={uploading}>
          {uploading ? 'Uploading…' : 'Upload and continue'}
        </Button>
      </div>
    </div>
  )
}
