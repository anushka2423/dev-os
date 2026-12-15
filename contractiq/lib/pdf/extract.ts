import pdfParse from 'pdf-parse/lib/pdf-parse.js'
import { MAX_PAGES } from '@/lib/constants'

export type ExtractedPdf = { pages: string[]; numPages: number }

// Server-side only. Collects text page by page; parses at most MAX_PAGES + 1 pages so oversized
// documents are detected without processing all of them.
export async function extractPdfPages(buffer: Buffer): Promise<ExtractedPdf> {
  const pages: string[] = []

  const result = await pdfParse(buffer, {
    max: MAX_PAGES + 1,
    pagerender: async (pageData) => {
      const content = await pageData.getTextContent()
      let lastY: number | null = null
      let text = ''
      for (const item of content.items) {
        const y = item.transform[5]
        if (lastY !== null && Math.abs(y - lastY) > 2) {
          text += '\n'
        } else if (lastY !== null && text && !text.endsWith(' ')) {
          text += ' '
        }
        text += item.str
        lastY = y
      }
      const cleaned = text.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
      pages.push(cleaned)
      return cleaned
    },
  })

  return { pages, numPages: result.numpages }
}
