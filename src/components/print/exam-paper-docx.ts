import type { PrintOptions, PrintableExam } from './exam-print.types'
import { defaultPrintOptions, pdfFileName, schoolAddress, schoolContacts, typeLabel } from './exam-print.types'
import { drawDiagrams, optionDiagram, printParts } from './diagram-print'
import { tableOf } from '@/components/diagram-blocks'
import { MATH_NS, docxRuns } from './docx-math'
import { hasRtl, splitRtl, startsRtl } from '@/lib/rtl'

/**
 * The exam/test as a Word document (.docx) the teacher can edit, built in the
 * browser with no extra packages: a few XML files zipped together. Same content
 * as the printed/PDF paper (letterhead, details table, sections, options, marks,
 * and the marking guide when it's switched on).
 * Shared by the school and staff portals (keep the copies in step).
 */

// ── tiny zip writer (files stored, not compressed: Word opens them fine) ──
const CRC_TABLE = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()
function crc32(b: Uint8Array) {
  let c = 0xffffffff
  for (const x of b) c = CRC_TABLE[(c ^ x) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
function zip(files: Array<{ name: string; data: Uint8Array }>): Blob {
  const enc = new TextEncoder()
  const parts: Array<Uint8Array> = []
  const central: Array<Uint8Array> = []
  let offset = 0
  for (const f of files) {
    const name = enc.encode(f.name)
    const crc = crc32(f.data)
    const local = new DataView(new ArrayBuffer(30))
    local.setUint32(0, 0x04034b50, true)
    local.setUint16(4, 20, true)
    local.setUint16(8, 0, true) // stored
    local.setUint32(14, crc, true)
    local.setUint32(18, f.data.length, true)
    local.setUint32(22, f.data.length, true)
    local.setUint16(26, name.length, true)
    parts.push(new Uint8Array(local.buffer), name, f.data)
    const cen = new DataView(new ArrayBuffer(46))
    cen.setUint32(0, 0x02014b50, true)
    cen.setUint16(4, 20, true)
    cen.setUint16(6, 20, true)
    cen.setUint32(16, crc, true)
    cen.setUint32(20, f.data.length, true)
    cen.setUint32(24, f.data.length, true)
    cen.setUint16(28, name.length, true)
    cen.setUint32(42, offset, true)
    central.push(new Uint8Array(cen.buffer), name)
    offset += 30 + name.length + f.data.length
  }
  const size = central.reduce((a, b) => a + b.length, 0)
  const end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054b50, true)
  end.setUint16(8, files.length, true)
  end.setUint16(10, files.length, true)
  end.setUint32(12, size, true)
  end.setUint32(16, offset, true)
  return new Blob([...parts, ...central, new Uint8Array(end.buffer)].map((p) => p.slice().buffer), {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  })
}

// ── WordprocessingML helpers ──
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const FONT = '<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>'

interface RunOpts {
  bold?: boolean
  italic?: boolean
  underline?: boolean
  size?: number // points
  caps?: boolean
  rtl?: boolean
  /** e.g. '#1d4ed8' for answers on the teacher's copy. */
  colour?: string
  /** Raise the text by this many points (e.g. to sit level with the middle of a picture). */
  raise?: number
}
function run(text: string, o: RunOpts = {}): string {
  // Arabic pieces are marked right-to-left so Word joins and orders the letters properly.
  // English-only text comes out exactly as before.
  if (o.rtl === undefined && hasRtl(text)) return splitRtl(text).map((p) => run(p.text, { ...o, rtl: p.rtl })).join('')
  const cs = (tag: string) => (o.rtl ? tag : '')
  const half = (o.size ?? L.body) * 2
  const colour = o.colour && !/^#?0{3}(0{3})?$/.test(o.colour) ? `<w:color w:val="${o.colour.replace('#', '').toUpperCase()}"/>` : ''
  const pr = `<w:rPr>${FONT}${colour}${o.bold ? `<w:b/>${cs('<w:bCs/>')}` : ''}${o.italic ? `<w:i/>${cs('<w:iCs/>')}` : ''}${o.underline ? '<w:u w:val="single"/>' : ''}${o.caps ? '<w:caps/>' : ''}${o.raise ? `<w:position w:val="${Math.round(o.raise * 2)}"/>` : ''}<w:sz w:val="${half}"/>${cs(`<w:szCs w:val="${half}"/>`)}${cs('<w:rtl/>')}</w:rPr>`
  // Keep line breaks and tabs from the question text.
  const pieces = text.split('\n').map((line) =>
    line
      .split('\t')
      .map((t) => `<w:t xml:space="preserve">${esc(t)}</w:t>`)
      .join('<w:tab/>'),
  )
  return `<w:r>${pr}${pieces.join('<w:br/>')}</w:r>`
}
/**
 * Page layout. Large print (nursery / lower primary): 14 pt text, 16 pt headings, 2 cm margins.
 * Set once at the start of buildExamDocx; the helpers below read it.
 */
const LAYOUTS = {
  normal: { body: 12, heading: 12, small: 10, margin: 1000 },
  large: { body: 14, heading: 16, small: 12, margin: 1134 },
}
let L = LAYOUTS.normal
/** Width of the text area in twips: A4 (11906 twips) less the two margins. */
let TEXT_WIDTH = 11906 - 2 * L.margin
interface ParaOpts {
  align?: 'left' | 'center' | 'right' | 'both'
  after?: number // points of space after
  before?: number
  indent?: number // twips from the left
  hanging?: number
  keepNext?: boolean
  tabs?: Array<number>
  border?: 'bottom' | 'box'
  /** Force the direction (e.g. options follow their question). Otherwise the first letter decides. */
  rtl?: boolean
}
function para(runs: string, o: ParaOpts = {}) {
  // A paragraph whose first letter is Arabic reads right to left (numbers and option letters don't count).
  const bidi = o.rtl ?? startsRtl(textOf(runs))
  const pr = [
    o.keepNext ? '<w:keepNext/>' : '',
    o.border === 'bottom' ? '<w:pBdr><w:bottom w:val="single" w:sz="12" w:space="4" w:color="000000"/></w:pBdr>' : '',
    o.border === 'box'
      ? '<w:pBdr><w:top w:val="single" w:sz="6" w:space="2" w:color="000000"/><w:left w:val="single" w:sz="6" w:space="4" w:color="000000"/><w:bottom w:val="single" w:sz="6" w:space="2" w:color="000000"/><w:right w:val="single" w:sz="6" w:space="4" w:color="000000"/></w:pBdr>'
      : '',
    // Word measures tab stops from the left edge even in right-to-left paragraphs, so mirror them there.
    o.tabs?.length ? `<w:tabs>${o.tabs.map((t) => `<w:tab w:val="${bidi ? 'right' : 'left'}" w:pos="${bidi ? TEXT_WIDTH - t : t}"/>`).join('')}</w:tabs>` : '',
    bidi ? '<w:bidi/>' : '',
    `<w:spacing w:before="${(o.before ?? 0) * 20}" w:after="${(o.after ?? 4) * 20}"/>`,
    // In a right-to-left paragraph the indent goes on the right (its starting side).
    o.indent || o.hanging ? `<w:ind w:${bidi ? 'right' : 'left'}="${o.indent ?? 0}"${o.hanging ? ` w:hanging="${o.hanging}"` : ''}/>` : '',
    o.align ? `<w:jc w:val="${o.align}"/>` : '',
  ].join('')
  return `<w:p><w:pPr>${pr}</w:pPr>${runs}</w:p>`
}
/** The plain text inside some runs, used to work out a paragraph's direction. */
const textOf = (runs: string) => [...runs.matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map((m) => m[1]).join('')
const cell = (content: string, opts: { width: number; span?: number }) =>
  `<w:tc><w:tcPr><w:tcW w:w="${opts.width}" w:type="dxa"/>${opts.span ? `<w:gridSpan w:val="${opts.span}"/>` : ''}</w:tcPr>${content}</w:tc>`

/** A picture as PNG (Word can't show WebP): the logo, or a question's diagram. */
async function logoPng(url: string, maxPx = 300): Promise<{ data: Uint8Array; w: number; h: number } | null> {
  try {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.src = url
    await img.decode()
    const scale = Math.min(1, maxPx / Math.max(img.naturalWidth, img.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'))
    if (!blob) return null
    return { data: new Uint8Array(await blob.arrayBuffer()), w: canvas.width, h: canvas.height }
  } catch {
    return null
  }
}

/** An inline picture fitted inside boxW × boxH (EMU; 1 cm = 360000), never enlarged past natural size at 96 dpi. */
function pictureRun(w: number, h: number, rId: string, id: number, boxW: number, boxH: number, svgRId?: string) {
  const s = Math.min(boxW / w, boxH / h, 9525)
  const cx = Math.round(w * s)
  const cy = Math.round(h * s)
  return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${id}" name="Picture ${id}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${id}" name="picture${id}.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rId}">${svgRId ? `<a:extLst><a:ext uri="{96DAC541-7B7A-43D3-8B79-37D633B846F1}"><asvg:svgBlip xmlns:asvg="http://schemas.microsoft.com/office/drawing/2016/SVG/main" r:embed="${svgRId}"/></a:ext></a:extLst>` : ''}</a:blip><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`
}

function logoRun(w: number, h: number) {
  // Fit inside about 2 cm square. 1 cm = 360000 EMU.
  const box = 720000
  const s = Math.min(box / w, box / h)
  const cx = Math.round(w * s)
  const cy = Math.round(h * s)
  return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="1" name="Logo"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="1" name="logo.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdLogo"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`
}

/** A table diagram as a real, editable Word table: borders, bold headings, answers in their colour. Rows never split. */
function wordTable(rows: Array<Array<{ text: string; bold?: boolean; colour?: string }>>, keepNext: boolean, writeIn: boolean) {
  const cols = Math.max(1, ...rows.map((r) => r.length))
  const colW = Math.floor(Math.min(TEXT_WIDTH - 454, cols * 2600) / cols)
  const borders = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((b) => `<w:${b} w:val="single" w:sz="8" w:color="000000"/>`).join('')
  const trs = rows
    .map((r, ri) => {
      const tds = Array.from({ length: cols }, (_, c) => {
        const x = r[c] as (typeof r)[number] | undefined
        // Every row keeps with the next, so the table stays with its question.
        const p = para(run(x?.text ?? '', { bold: x?.bold, colour: x?.colour }), { after: 0, before: 0, keepNext: keepNext || ri < rows.length - 1 })
        return `<w:tc><w:tcPr><w:tcW w:w="${colW}" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr>${p}</w:tc>`
      }).join('')
      return `<w:tr><w:trPr><w:cantSplit/>${writeIn && ri > 0 ? '<w:trHeight w:val="560"/>' : ''}</w:trPr>${tds}</w:tr>`
    })
    .join('')
  return `<w:tbl><w:tblPr><w:tblW w:w="${colW * cols}" w:type="dxa"/><w:tblInd w:w="454" w:type="dxa"/><w:tblBorders>${borders}</w:tblBorders><w:tblCellMar><w:top w:w="40" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="40" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${`<w:gridCol w:w="${colW}"/>`.repeat(cols)}</w:tblGrid>${trs}</w:tbl>`
}

export async function buildExamDocx(data: PrintableExam, options: PrintOptions = defaultPrintOptions(data)): Promise<Blob> {
  const { school, paper } = data
  const logo = options.schoolHeader && school?.logo ? await logoPng(school.logo) : null
  // Diagrams: SVG (sharp) with a PNG for Word versions that can't show SVG.
  const drawn = await drawDiagrams(data)
  // Word draws the tiny round dots of tracing letters as nearly nothing, so those go in as the PNG only.
  const dotted = (svg: string) => /stroke-dasharray="0\.1 /.test(svg)
  // Tables go in as real Word tables (editable), so they need no picture.
  const dg = new Map([...drawn].filter(([block]) => !tableOf(block)).map(([block, d], i) => [block, { ...d, rId: `rIdDg${i + 1}`, svgRId: dotted(d.svg) ? undefined : `rIdDgS${i + 1}`, file: `diagram${i + 1}` }]))
  L = options.large ? LAYOUTS.large : LAYOUTS.normal
  TEXT_WIDTH = 11906 - 2 * L.margin
  const body: Array<string> = []
  // Question pictures, fetched once each.
  const pics = new Map<string, { data: Uint8Array; w: number; h: number; rId: string; file: string } | null>()
  for (const url of paper.sections.flatMap((s) => s.questions.flatMap((q) => q.images ?? []))) {
    if (pics.has(url)) continue
    const png = await logoPng(url, 1200)
    const k = pics.size + 1
    pics.set(url, png ? { ...png, rId: `rIdPic${k}`, file: `pic${k}.png` } : null)
  }
  let drawingId = 10

  // Letterhead
  if (options.schoolHeader) {
    if (logo) body.push(para(logoRun(logo.w, logo.h), { align: 'center', after: 2 }))
    body.push(para(run(school?.schoolName ?? '', { bold: true, size: 16, caps: true }), { align: 'center', after: 0 }))
    if (schoolAddress(school)) body.push(para(run(schoolAddress(school), { size: 9 }), { align: 'center', after: 0 }))
    if (schoolContacts(school)) body.push(para(run(schoolContacts(school), { size: 9 }), { align: 'center', after: 0 }))
    if (paper.branch?.name) body.push(para(run(paper.branch.name, { size: 9, italic: true }), { align: 'center', after: 0 }))
    body.push(para('', { border: 'bottom', after: 6 }))
  }

  if (options.large) {
    // Large print: term and test name, then Name / Subject / Class on one line.
    body.push(para(run(`${paper.term ? `${paper.term.name} — ` : ''}${typeLabel(paper.type)}`, { bold: true, size: L.heading, caps: true }), { align: 'center', after: 2 }))
    body.push(para(run(paper.title, { bold: true, size: L.heading }), { align: 'center', after: 10 }))
    body.push(
      para(run('Name: ', { bold: true }) + run('________________________\t') + run('Subject: ', { bold: true }) + run(`${paper.subjectName}\t`) + run('Class: ', { bold: true }) + run(paper.className), {
        tabs: [Math.round(TEXT_WIDTH * 0.48), Math.round(TEXT_WIDTH * 0.76)],
        border: 'bottom',
        after: 10,
        rtl: false,
      }),
    )
  } else {
  if (paper.term) body.push(para(run(`${paper.term.sessionName} Academic Session — ${paper.term.name}`, { bold: true, size: 11, caps: true }), { align: 'center', after: 2 }))
  body.push(para(run(`${typeLabel(paper.type)}: ${paper.title}`, { bold: true, size: 13, underline: true, caps: true }), { align: 'center', after: 8 }))

  // Details table: 4 equal columns over 9906 twips.
  const W = 2476
  const bold = (label: string, value: string) => para(run(`${label} `, { bold: true, size: 10 }) + run(value, { size: 10 }), { after: 0 })
  body.push(
    `<w:tbl><w:tblPr><w:tblW w:w="${W * 4}" w:type="dxa"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV']
      .map((b) => `<w:${b} w:val="single" w:sz="6" w:color="000000"/>`)
      .join('')}</w:tblBorders><w:tblCellMar><w:left w:w="80" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${'<w:gridCol w:w="2476"/>'.repeat(4)}</w:tblGrid>` +
      `<w:tr>${cell(bold('Subject:', paper.subjectName), { width: W })}${cell(bold('Class:', paper.className), { width: W })}${cell(bold('Time:', paper.durationMinutes ? `${paper.durationMinutes} mins` : '—'), { width: W })}${cell(bold('Marks:', paper.totalMarks != null ? String(paper.totalMarks) : '—'), { width: W })}</w:tr>` +
      `<w:tr>${cell(bold('Name:', '_____________________________________________'), { width: W * 3, span: 3 })}${cell(bold('Reg. No:', '__________'), { width: W })}</w:tr></w:tbl>`,
  )
  body.push(para('', { after: 4 }))
  }

  if (paper.showAnswers) body.push(para(run('MARKING GUIDE — NOT FOR STUDENTS', { bold: true, size: L.small }), { align: 'center', border: 'box', after: 6 }))
  if (paper.instructions) body.push(para(run('INSTRUCTIONS: ', { bold: true, size: L.small }) + docxRuns(paper.instructions, (t) => run(t, { size: L.small }), L.small), { after: 6 }))

  let n = 0
  for (const section of paper.sections) {
    body.push(para(run(section.title, { bold: true, size: L.heading, caps: true }), { before: 8, after: 2, keepNext: true }))
    if (section.instructions) body.push(para(docxRuns(section.instructions, (t) => run(t, { italic: true, size: L.small }), L.small), { after: 4, keepNext: true }))
    for (const q of section.questions) {
      n += 1
      const marks = q.marks ? `\t[${q.marks}]` : ''
      const qPics = (q.images ?? []).map((u) => pics.get(u)).filter((p): p is NonNullable<typeof p> => !!p)
      // Text and diagrams in order; the first text goes beside the number and the marks.
      const parts = printParts(q)
      const lead = parts[0].kind === 'text' ? parts[0].text : ''
      const rest = parts[0].kind === 'text' ? parts.slice(1) : parts
      // An Arabic question's options, pictures and answer read right to left with it.
      const rtl = startsRtl(lead)
      const more = rest.length > 0 || q.options.length > 0 || qPics.length > 0
      body.push(para(run(`${n}.\t`, { bold: true }) + docxRuns(lead, (t) => run(t), L.body) + (marks ? run(marks, { size: L.small }) : ''), { indent: 454, hanging: 454, after: more ? 2 : 6, keepNext: more, tabs: [454, TEXT_WIDTH - 500] }))
      // Every paragraph of a question keeps with the next, so the question stays on one page.
      rest.forEach((p, i) => {
        const last = i === rest.length - 1 && !q.options.length && !qPics.length
        if (p.kind === 'text') {
          if (p.text.trim()) body.push(para(docxRuns(p.text, (t) => run(t), L.body), { indent: 454, after: last ? 6 : 2, keepNext: !last }))
          return
        }
        const tbl = tableOf(p.diagram, { copy: paper.showAnswers ? 'teacher' : 'student', answerMode: q.answerMode })
        if (tbl) {
          body.push(wordTable(tbl.rows, !last, (q.answerMode ?? 'write') === 'write'))
          // Word needs a paragraph after a table; this one keeps the question together.
          body.push(para('', { after: last ? 6 : 2, keepNext: !last }))
          return
        }
        const d = dg.get(p.diagram)
        if (!d) return
        // Diagram units are 96-dpi pixels (9525 EMU each); never wider than the line beside the number.
        body.push(para(pictureRun(d.w, d.h, d.rId, ++drawingId, (TEXT_WIDTH - 454) * 635, 8000000, d.svgRId), { indent: 454, before: 4, after: last ? 6 : 4, keepNext: !last, rtl: false }))
      })
      if (qPics.length) {
        // Up to about 7.5 × 5.3 cm each, so two sit side by side; kept with the question.
        body.push(para(qPics.map((p) => pictureRun(p.w, p.h, p.rId, ++drawingId, 2700000, 1900000)).join(run('    ')), { indent: 454, after: q.options.length ? 4 : 6, keepNext: q.options.length > 0, rtl }))
      }
      // Two options per line.
      for (let i = 0; i < q.options.length; i += 2) {
        const pair = q.options.slice(i, i + 2).map((o, j) => {
          const right = paper.showAnswers && q.answer === o
          const pic = optionDiagram(q, i + j)
          const d = pic ? dg.get(pic) : undefined
          // A picture option prints only the picture (about 2.5 × 1.6 cm, more in large print).
          if (d) {
            const boxH = options.large ? 800000 : 580000
            // The letter sits level with the middle of the picture (picture height in points, from EMU).
            const raise = Math.max(0, (d.h * Math.min(1400000 / d.w, boxH / d.h, 9525)) / 12700 / 2 - L.body / 3)
            return run(`(${String.fromCharCode(97 + i + j)}) `, { raise }) + pictureRun(d.w, d.h, d.rId, ++drawingId, 1400000, boxH, d.svgRId) + (right ? run('  answer', { bold: true, colour: '1d4ed8', raise }) : '')
          }
          return docxRuns(`(${String.fromCharCode(97 + i + j)}) ${o}`, (t) => run(t, { bold: right, underline: right }))
        })
        const last = i + 2 >= q.options.length
        body.push(para(pair.join(run('\t')), { indent: 454, tabs: [Math.round(TEXT_WIDTH * 0.525)], after: last ? 6 : 0, keepNext: !last, rtl }))
      }
      if (paper.showAnswers && q.answer && q.options.length === 0) body.push(para(run('Answer: ', { bold: true, italic: true, size: L.small }) + docxRuns(q.answer, (t) => run(t, { italic: true, size: L.small }), L.small), { indent: 454, after: 6 }))
    }
  }
  body.push(para(run(`${paper.subjectName} · ${paper.className} · Set by ${paper.teacherName} · ${school?.schoolName ?? ''}`, { size: 8 }), { align: 'center', before: 18 }))

  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" ${MATH_NS}><w:body>${body.join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1000" w:right="${L.margin}" w:bottom="1000" w:left="${L.margin}" w:header="500" w:footer="500" w:gutter="0"/></w:sectPr></w:body></w:document>`

  const enc = new TextEncoder()
  const files: Array<{ name: string; data: Uint8Array }> = [
    {
      name: '[Content_Types].xml',
      data: enc.encode(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="svg" ContentType="image/svg+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`,
      ),
    },
    {
      name: '_rels/.rels',
      data: enc.encode(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
      ),
    },
    {
      name: 'word/_rels/document.xml.rels',
      data: enc.encode(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${logo ? '<Relationship Id="rIdLogo" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/logo.png"/>' : ''}${[...pics.values()]
          .filter((p) => !!p)
          .map((p) => `<Relationship Id="${p.rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${p.file}"/>`)
          .join('')}${[...dg.values()]
          .map((d) => `<Relationship Id="${d.rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${d.file}.png"/>${d.svgRId ? `<Relationship Id="${d.svgRId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${d.file}.svg"/>` : ''}`)
          .join('')}</Relationships>`,
      ),
    },
    { name: 'word/document.xml', data: enc.encode(document) },
  ]
  if (logo) files.push({ name: 'word/media/logo.png', data: logo.data })
  for (const p of pics.values()) if (p) files.push({ name: `word/media/${p.file}`, data: p.data })
  for (const d of dg.values()) {
    files.push({ name: `word/media/${d.file}.png`, data: d.png })
    if (d.svgRId) files.push({ name: `word/media/${d.file}.svg`, data: enc.encode(d.svg) })
  }
  return zip(files)
}

export async function downloadExamDocx(data: PrintableExam, options: PrintOptions = defaultPrintOptions(data)) {
  const blob = await buildExamDocx(data, options)
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = pdfFileName(data.paper).replace(/\.pdf$/, '.docx')
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
