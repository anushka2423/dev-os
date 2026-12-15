declare module 'pdf-parse/lib/pdf-parse.js' {
  type PageData = {
    getTextContent(options?: Record<string, unknown>): Promise<{
      items: { str: string; transform: number[] }[]
    }>
  }

  type PdfParseOptions = {
    max?: number
    pagerender?: (pageData: PageData) => string | Promise<string>
  }

  type PdfParseResult = {
    numpages: number
    numrender: number
    text: string
  }

  export default function pdfParse(data: Buffer, options?: PdfParseOptions): Promise<PdfParseResult>
}
