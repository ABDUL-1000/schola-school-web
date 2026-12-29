import { partsOf, renderBlock } from '@/components/diagram-blocks'
import type { DiagramBlock, QuestionPart } from '@/components/diagram-blocks'
import type { PrintableExam, PrintablePaper, PrintableQuestion } from './exam-print.types'

/**
 * Diagram blocks for the printed paper, PDF and Word file.
 * Each diagram is drawn once by the shared renderer: the SVG (sharp in Word) and a 300 dpi PNG
 * (for the PDF, and for Word versions that can't show SVG).
 * Shared by the school and staff portals (keep the copies in step).
 */

/** Diagram units are pixels at 96 dpi; the PNG is drawn at about 300 dpi. */
const PNG_SCALE = 3

export interface DiagramPicture {
  svg: string
  png: Uint8Array
  dataUrl: string
  /** Size at print scale, in 96-dpi pixels (1 px = 0.75 pt). */
  w: number
  h: number
}
export type DiagramPictures = Map<DiagramBlock, DiagramPicture>

/** A question's text and diagrams in order (older questions: just the text). */
export const printParts = (q: PrintableQuestion): Array<QuestionPart> => {
  const parts = partsOf(q)
  return parts.length ? parts : [{ kind: 'text', text: q.text }]
}

/** The diagram as SVG: the teacher's copy shows answers in blue. */
export const diagramSvg = (block: DiagramBlock, paper: PrintablePaper, q: PrintableQuestion) =>
  renderBlock(block, { copy: paper.showAnswers ? 'teacher' : 'student', answerMode: q.answerMode })

async function toPng(svg: string, w: number, h: number): Promise<{ png: Uint8Array; dataUrl: string } | null> {
  try {
    const img = new Image()
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
    await img.decode()
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(w * PNG_SCALE))
    canvas.height = Math.max(1, Math.round(h * PNG_SCALE))
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    const dataUrl = canvas.toDataURL('image/png')
    const bin = atob(dataUrl.slice(dataUrl.indexOf(',') + 1))
    const png = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) png[i] = bin.charCodeAt(i)
    return { png, dataUrl }
  } catch {
    return null
  }
}

/** The picture on option `i`, if it has one. */
export const optionDiagram = (q: PrintableQuestion, i: number): DiagramBlock | null => q.optionDiagrams?.[i] ?? null

/** Every diagram on the paper (in the question and on its options), drawn once. One that can't be drawn is left out (its text still prints). */
export async function drawDiagrams({ paper }: PrintableExam): Promise<DiagramPictures> {
  const out: DiagramPictures = new Map()
  for (const s of paper.sections) {
    for (const q of s.questions) {
      const blocks = [...(q.parts ?? []).flatMap((p) => (p.kind === 'diagram' ? [p.diagram] : [])), ...(q.optionDiagrams ?? []).filter((b): b is DiagramBlock => !!b)]
      for (const block of blocks) {
        if (out.has(block)) continue
        const r = diagramSvg(block, paper, q)
        if (!r.width || !r.height) continue
        const png = await toPng(r.svg, r.width, r.height)
        if (png) out.set(block, { svg: r.svg, ...png, w: r.width, h: r.height })
      }
    }
  }
  return out
}

/** All the text on the paper, including text parts (for equations and Arabic). */
export const questionTexts = (q: PrintableQuestion): Array<string | null> => [
  ...printParts(q).flatMap((p) => (p.kind === 'text' ? [p.text] : [])),
  q.answer,
  ...q.options,
]
