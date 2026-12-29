import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Download, Eye, EyeOff, FileText, Loader2, Printer, School, Type } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api'
import { toast } from '@/lib/toast'
import { ExamPaperSheet } from './exam-paper-sheet'
import type { PrintOptions, PrintableExam } from './exam-print.types'
import { defaultPrintOptions, pdfFileName } from './exam-print.types'

export function usePrintableExam(basePath: string, kind: string, id: string, answers: boolean) {
  return useQuery({
    queryKey: ['printable-exam', basePath, kind, id, answers],
    queryFn: async (): Promise<PrintableExam> =>
      (await api.get(`${basePath}/${kind}/${id}`, { params: { answers } })).data?.data,
    enabled: !!kind && !!id,
  })
}

/** Download as a real PDF file. Fetches the printable data first if needed. */
export async function downloadPrintable(basePath: string, kind: string, id: string, answers = false) {
  const data: PrintableExam = (await api.get(`${basePath}/${kind}/${id}`, { params: { answers } })).data?.data
  const { downloadExamPdf } = await import('./exam-paper-pdf')
  await downloadExamPdf(data)
}

/** Download as a Word (.docx) file the teacher can edit. */
export async function downloadPrintableWord(basePath: string, kind: string, id: string, answers = false) {
  const data: PrintableExam = (await api.get(`${basePath}/${kind}/${id}`, { params: { answers } })).data?.data
  const { downloadExamDocx } = await import('./exam-paper-docx')
  await downloadExamDocx(data)
}

/**
 * Full printable page: letterhead preview + Print + Download PDF, with an
 * optional marking-guide toggle for people allowed to see answers.
 */
export function PrintableExamView({ basePath, kind, id }: { basePath: string; kind: string; id: string }) {
  const [answers, setAnswers] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [wording, setWording] = useState(false)
  const { data, isLoading, error } = usePrintableExam(basePath, kind, id, answers)
  // Layout switches: unset until the teacher changes them, so each paper starts with its own defaults.
  const [picked, setPicked] = useState<Partial<PrintOptions>>({})
  const options: PrintOptions | null = data ? { ...defaultPrintOptions(data), ...picked } : null

  const print = () => {
    if (!data) return
    // Browsers use the document title as the default "Save as PDF" file name.
    const previous = document.title
    document.title = pdfFileName(data.paper).replace(/\.pdf$/, '')
    window.print()
    document.title = previous
  }

  const download = async () => {
    if (!data) return
    setDownloading(true)
    try {
      const { downloadExamPdf } = await import('./exam-paper-pdf')
      await downloadExamPdf(data, options ?? undefined)
    } catch (e: any) {
      toast.error('Could not create the PDF', e?.message || 'Use Print → Save as PDF instead.')
    } finally {
      setDownloading(false)
    }
  }

  const downloadWord = async () => {
    if (!data) return
    setWording(true)
    try {
      const { downloadExamDocx } = await import('./exam-paper-docx')
      await downloadExamDocx(data, options ?? undefined)
    } catch (e: any) {
      toast.error('Could not create the Word file', e?.message || 'Please try again.')
    } finally {
      setWording(false)
    }
  }

  if (isLoading) return <Loader2 className="mx-auto mt-12 size-6 animate-spin text-primary" />
  if (error || !data || !options) {
    return <p className="text-sm text-muted-foreground">{(error as any)?.message || 'This exam could not be loaded.'}</p>
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-end gap-2 print:hidden">
        <Button
          variant={options.large ? 'default' : 'outline'}
          size="sm"
          className="sm:h-9 sm:px-4"
          onClick={() => setPicked((p) => ({ ...p, large: !options.large }))}
          title="14 pt text and 16 pt headings, for nursery and lower primary"
          aria-pressed={options.large}
        >
          <Type className="me-1.5 size-4" /> Large print
        </Button>
        <Button
          variant={options.schoolHeader ? 'default' : 'outline'}
          size="sm"
          className="sm:h-9 sm:px-4"
          onClick={() => setPicked((p) => ({ ...p, schoolHeader: !options.schoolHeader }))}
          title="The school's name, logo and address at the top"
          aria-pressed={options.schoolHeader}
        >
          <School className="me-1.5 size-4" /> School header
        </Button>
        {data.paper.canShowAnswers && (
          <Button variant="outline" size="sm" className="sm:h-9 sm:px-4" onClick={() => setAnswers((a) => !a)}>
            {answers ? <EyeOff className="me-1.5 size-4" /> : <Eye className="me-1.5 size-4" />}
            {answers ? 'Hide answers' : 'Show marking guide'}
          </Button>
        )}
        <Button variant="outline" size="sm" className="sm:h-9 sm:px-4" onClick={print}>
          <Printer className="me-1.5 size-4" /> Print
        </Button>
        <Button variant="outline" size="sm" className="sm:h-9 sm:px-4" onClick={downloadWord} disabled={wording}>
          {wording ? <Loader2 className="me-1.5 size-4 animate-spin" /> : <FileText className="me-1.5 size-4" />}
          Word
        </Button>
        <Button size="sm" className="sm:h-9 sm:px-4" onClick={download} disabled={downloading}>
          {downloading ? <Loader2 className="me-1.5 size-4 animate-spin" /> : <Download className="me-1.5 size-4" />}
          PDF
        </Button>
      </div>
      {/* On phones the A4 sheet keeps its shape; swipe sideways if it's wider than the screen. */}
      <div className="-mx-2 overflow-x-auto rounded-lg bg-muted/40 p-2 sm:mx-0 sm:p-4 print:mx-0 print:overflow-visible print:bg-transparent print:p-0">
        <ExamPaperSheet data={data} options={options} />
      </div>
    </div>
  )
}
