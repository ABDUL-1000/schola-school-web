// Loaded on demand (dynamic import) so @react-pdf stays out of the main bundle.
import { Document, Font, Image, Link, Page, StyleSheet, Text, View, pdf } from '@react-pdf/renderer'
import type { ReactNode } from 'react'
import type { Style } from '@react-pdf/types'
import type { PrintOptions, PrintableExam } from './exam-print.types'
import type { DiagramPictures } from './diagram-print'
import { drawDiagrams, optionDiagram, printParts, questionTexts } from './diagram-print'
import { splitMath } from '@/components/math/math-text'
import { type MathImages, mathKey } from './pdf-math'
import { defaultPrintOptions, pdfFileName, schoolAddress, schoolContacts, typeLabel } from './exam-print.types'
import { hasRtl, startsRtl } from '@/lib/rtl'

/*
 * Arabic: Helvetica has no Arabic letters, so a paper with Arabic in it also gets
 * Amiri (a classic Naskh font whose letters carry their own dots) as a fallback font, and Arabic paragraphs are laid out right to
 * left. Papers without Arabic come out exactly as before.
 */
let arabicReady = false
function registerArabic(base = '') {
  if (arabicReady) return
  Font.register({ family: 'Amiri', src: `${base}/fonts/Amiri-Regular.ttf` })
  Font.register({ family: 'AmiriBold', src: `${base}/fonts/Amiri-Bold.ttf` })
  arabicReady = true
}
const FAMILIES = {
  en: { regular: 'Helvetica', bold: 'Helvetica-Bold', italic: 'Helvetica-Oblique' } as Record<'regular' | 'bold' | 'italic', string | Array<string>>,
  ar: {
    regular: ['Helvetica', 'Amiri'],
    bold: ['Helvetica-Bold', 'AmiriBold'],
    italic: ['Helvetica-Oblique', 'Amiri'],
  } as Record<'regular' | 'bold' | 'italic', string | Array<string>>,
}
const RTL_TEXT: Style = { direction: 'rtl', textAlign: 'right' }

/**
 * Sizes for the two layouts. Large print (nursery / lower primary): 14 pt text, 16 pt headings and
 * 2 cm margins, which leaves about 17 cm of line so a full-width diagram (about 16 cm) fits beside the number.
 */
const LAYOUTS = {
  normal: { body: 10.5, heading: 11, small: 9, margin: 40, qNum: 20 },
  large: { body: 14, heading: 16, small: 12, margin: 57, qNum: 28 },
}
type Layout = (typeof LAYOUTS)['normal']

const makeStyles = (f: (typeof FAMILIES)['en'], L: Layout) => StyleSheet.create({
  // Text styles live on `body`, not the Page: page-level text styles stop the fixed footer rendering.
  page: { paddingTop: 36, paddingBottom: 48, paddingHorizontal: L.margin },
  body: { fontSize: L.body, fontFamily: f.regular, lineHeight: 1.4 },
  letterhead: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 2, borderBottomColor: '#000', paddingBottom: 8 },
  logo: { width: 60, height: 60, objectFit: 'contain' },
  logoSpace: { width: 60, height: 60 },
  headText: { flex: 1, alignItems: 'center' },
  schoolName: { fontSize: 16, lineHeight: 1.2, marginBottom: 3, fontFamily: f.bold, textTransform: 'uppercase', textAlign: 'center' },
  small: { fontSize: 9, textAlign: 'center' },
  period: { marginTop: 8, fontSize: 11, fontFamily: f.bold, textAlign: 'center', textTransform: 'uppercase' },
  title: { marginTop: 2, fontSize: 12, fontFamily: f.bold, textAlign: 'center', textTransform: 'uppercase', textDecoration: 'underline' },
  infoRow: { flexDirection: 'row', borderLeftWidth: 1, borderTopWidth: 1, borderColor: '#000' },
  infoCell: { flex: 1, borderRightWidth: 1, borderBottomWidth: 1, borderColor: '#000', padding: 4, fontSize: 9 },
  bold: { fontFamily: f.bold },
  guide: { marginTop: 8, borderWidth: 1, borderColor: '#000', padding: 3, fontSize: L.small, textAlign: 'center', fontFamily: f.bold },
  instructions: { marginTop: 8, fontSize: L === LAYOUTS.large ? L.small : 9.5 },
  sectionTitle: { marginTop: 12, fontSize: L.heading, fontFamily: f.bold, textTransform: 'uppercase' },
  sectionNote: { fontSize: L.small, fontFamily: f.italic },
  question: { flexDirection: 'row', marginTop: L === LAYOUTS.large ? 12 : 7 },
  qNum: { width: L.qNum, fontFamily: f.bold },
  qBody: { flex: 1 },
  qHead: { flexDirection: 'row', justifyContent: 'space-between' },
  qText: { flex: 1, paddingRight: 8 },
  marks: { fontSize: L.small },
  options: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 2 },
  option: { width: '50%', paddingRight: 8 },
  answer: { marginTop: 2, fontSize: L.small, fontFamily: f.italic },
  // Large print header: term and test name, then one line for Name / Subject / Class.
  bigPeriod: { marginTop: 6, fontSize: L.heading, fontFamily: f.bold, textAlign: 'center', textTransform: 'uppercase' },
  bigTitle: { marginTop: 2, fontSize: L.heading, fontFamily: f.bold, textAlign: 'center' },
  nameRow: { flexDirection: 'row', marginTop: 12, paddingBottom: 6, borderBottomWidth: 1, borderBottomColor: '#000' },
  diagram: { marginTop: 6, marginBottom: 2 },
  footerRule: { position: 'absolute', bottom: 32, left: L.margin, right: L.margin, height: 0.5, backgroundColor: '#000' },
  // Own lineHeight: inheriting the page's makes react-pdf drop absolutely-positioned text.
  footer: { position: 'absolute', bottom: 18, left: L.margin, right: L.margin, fontSize: 8, lineHeight: 1, textAlign: 'center' },
})
const STYLES = {
  en: { normal: makeStyles(FAMILIES.en, LAYOUTS.normal), large: makeStyles(FAMILIES.en, LAYOUTS.large) },
  ar: { normal: makeStyles(FAMILIES.ar, LAYOUTS.normal), large: makeStyles(FAMILIES.ar, LAYOUTS.large) },
}
/** A4 width in points. */
const PAGE_W = 595.28
/** Questions taller than this may break across pages; shorter ones are kept whole. */
const KEEP_WHOLE_PT = 640

/**
 * Text with equations: words and equation pictures flow in a wrapping row, each
 * equation sitting on the text line. Text without equations stays a plain Text.
 */
function Rich({ text, style, math, size = 10.5, rtl = startsRtl(text) }: { text: string; style?: Style | Array<Style>; math: MathImages; size?: number; rtl?: boolean }) {
  const parts = text.includes('$') ? splitMath(text) : []
  const base: Array<Style> = Array.isArray(style) ? style : style ? [style] : []
  if (!parts.some((p) => p.kind === 'math' && math.has(mathKey(p.value, p.display)))) return <Text style={rtl ? [...base, RTL_TEXT] : style}>{text}</Text>
  const ex = size * 0.45 // MathJax sizes equations in "ex"
  const space = size * 0.27
  const baseline = size * 0.42 // text baseline above the bottom of its line box
  const items: Array<ReactNode> = []
  // Whether a space came before the next piece (read inside callbacks, so kept in an object).
  const at = { gap: false }
  let k = 0
  for (const p of parts) {
    if (p.kind === 'math') {
      const img = math.get(mathKey(p.value, p.display))
      if (!img) {
        items.push(<Text key={k++} style={rtl ? { marginRight: at.gap ? space : 0 } : { marginLeft: at.gap ? space : 0 }}>{`$${p.value}$`}</Text>)
      } else if (p.display) {
        items.push(
          <View key={k++} style={{ width: '100%', alignItems: 'center', marginVertical: 3 }}>
            <Image src={img.src} style={{ width: img.widthEx * ex, height: img.heightEx * ex }} />
          </View>,
        )
      } else {
        items.push(
          <Image
            key={k++}
            src={img.src}
            style={rtl ? { width: img.widthEx * ex, height: img.heightEx * ex, marginRight: at.gap ? space : 0, marginBottom: baseline - img.depthEx * ex } : { width: img.widthEx * ex, height: img.heightEx * ex, marginLeft: at.gap ? space : 0, marginBottom: baseline - img.depthEx * ex }}
          />,
        )
      }
      at.gap = false
      continue
    }
    p.value.split('\n').forEach((line, li) => {
      if (li > 0) {
        items.push(<View key={k++} style={{ width: '100%', height: 0 }} />)
        at.gap = false
      }
      for (const m of line.matchAll(/(\s*)(\S+)/g)) {
        const gap = at.gap || m[1] ? space : 0
        items.push(<Text key={k++} style={rtl ? { marginRight: gap, direction: 'rtl' } : { marginLeft: gap }}>{m[2]}</Text>)
        at.gap = false
      }
      if (/\s$/.test(line)) at.gap = true
    })
  }
  // Right-to-left text: words and equations flow from the right.
  return <View style={[...base, { flexDirection: rtl ? 'row-reverse' : 'row', flexWrap: 'wrap', alignItems: 'flex-end' }]}>{items}</View>
}

type Pictures = Map<string, { src: string; w: number; h: number }>

export function ExamPdf({
  data,
  logo,
  math = new Map(),
  pictures = new Map(),
  diagrams = new Map(),
  arabic = false,
  options = defaultPrintOptions(data),
}: {
  data: PrintableExam
  logo: string | null
  math?: MathImages
  pictures?: Pictures
  diagrams?: DiagramPictures
  arabic?: boolean
  options?: PrintOptions
}) {
  const { school, paper } = data
  const L = options.large ? LAYOUTS.large : LAYOUTS.normal
  const s = STYLES[arabic ? 'ar' : 'en'][options.large ? 'large' : 'normal']
  // Room for a diagram beside the question number (points). Diagram units are 96-dpi pixels: 1 px = 0.75 pt.
  const room = PAGE_W - 2 * L.margin - L.qNum
  const fit = (w: number) => Math.min(0.75, room / w)
  let n = 0
  return (
    <Document title={paper.title} author={school?.schoolName || 'Schola'} subject={`${paper.subjectName} — ${paper.className}`}>
      <Page size="A4" style={s.page} wrap>
        <View style={s.body}>
        {options.schoolHeader ? (
        <View style={s.letterhead}>
          {logo ? <Image src={logo} style={s.logo} /> : <View style={s.logoSpace} />}
          <View style={s.headText}>
            <Text style={s.schoolName}>{school?.schoolName}</Text>
            {schoolAddress(school) ? <Text style={s.small}>{schoolAddress(school)}</Text> : null}
            {schoolContacts(school) ? <Text style={s.small}>{schoolContacts(school)}</Text> : null}
            {paper.branch?.name ? <Text style={s.small}>{paper.branch.name}</Text> : null}
          </View>
          <View style={s.logoSpace} />
        </View>
        ) : null}

        {options.large ? (
          <View>
            <Text style={s.bigPeriod}>{paper.term ? `${paper.term.name} — ` : ''}{typeLabel(paper.type)}</Text>
            <Text style={s.bigTitle}>{paper.title}</Text>
            <View style={s.nameRow}>
              <View style={{ flex: 5, flexDirection: 'row', marginRight: 14 }}>
                <Text style={s.bold}>Name: </Text>
                <View style={{ flex: 1, borderBottomWidth: 1, borderBottomColor: '#000', marginBottom: 4 }} />
              </View>
              <Text style={{ flex: 3 }}><Text style={s.bold}>Subject: </Text>{paper.subjectName}</Text>
              <Text style={{ flex: 3, textAlign: 'right' }}><Text style={s.bold}>Class: </Text>{paper.className}</Text>
            </View>
          </View>
        ) : null}

        {options.large ? null : (
        <>
        {paper.term ? (
          <Text style={s.period}>{paper.term.sessionName} Academic Session — {paper.term.name}</Text>
        ) : null}
        <Text style={s.title}>{typeLabel(paper.type)}: {paper.title}</Text>

        <View style={[s.infoRow, { marginTop: 8 }]}>
          <Text style={s.infoCell}><Text style={s.bold}>Subject: </Text>{paper.subjectName}</Text>
          <Text style={s.infoCell}><Text style={s.bold}>Class: </Text>{paper.className}</Text>
          <Text style={s.infoCell}><Text style={s.bold}>Time: </Text>{paper.durationMinutes ? `${paper.durationMinutes} mins` : '—'}</Text>
          <Text style={s.infoCell}><Text style={s.bold}>Marks: </Text>{paper.totalMarks ?? '—'}</Text>
        </View>
        <View style={[s.infoRow, { borderTopWidth: 0 }]}>
          <Text style={[s.infoCell, { flex: 3, paddingVertical: 7 }]}><Text style={s.bold}>Name: </Text>____________________________________________</Text>
          <Text style={[s.infoCell, { paddingVertical: 7 }]}><Text style={s.bold}>Reg. No: </Text>__________</Text>
        </View>
        </>
        )}

        {paper.showAnswers ? <Text style={s.guide}>MARKING GUIDE — NOT FOR STUDENTS</Text> : null}
        {paper.instructions ? (
          <View style={[s.instructions, { flexDirection: 'row' }]}>
            <Text style={s.bold}>INSTRUCTIONS: </Text>
            <Rich text={paper.instructions} math={math} size={options.large ? L.small : 9.5} style={{ flex: 1 }} />
          </View>
        ) : null}
        {paper.attachment ? (
          <Text style={s.instructions}>
            Attached file: <Link src={paper.attachment.url}>{paper.attachment.name || paper.attachment.url}</Link>
          </Text>
        ) : null}

        {paper.sections.map((section, si) => (
          <View key={si}>
            <Text style={s.sectionTitle} minPresenceAhead={40}>{section.title}</Text>
            {section.instructions ? <Rich style={s.sectionNote} text={section.instructions} math={math} size={L.small} /> : null}
            {section.questions.map((q, qi) => {
              n += 1
              // Text and diagrams in order; the first text sits beside the number and the marks.
              const parts = printParts(q)
              const lead = parts[0].kind === 'text' ? parts[0].text : ''
              const rest = parts[0].kind === 'text' ? parts.slice(1) : parts
              const rtl = startsRtl(lead)
              const tall = rest.reduce((h, p) => {
                const d = p.kind === 'diagram' ? diagrams.get(p.diagram) : undefined
                return h + (d ? d.h * fit(d.w) + 8 : 0)
              }, 0)
              return (
                <View key={qi} style={rtl ? [s.question, { flexDirection: 'row-reverse' }] : s.question} wrap={tall > KEEP_WHOLE_PT}>
                  <Text style={rtl ? [s.qNum, { textAlign: 'right' }] : s.qNum}>{n}.</Text>
                  <View style={s.qBody}>
                    <View style={rtl ? [s.qHead, { flexDirection: 'row-reverse' }] : s.qHead}>
                      <Rich style={rtl ? [s.qText, { paddingRight: 0, paddingLeft: 8 }] : s.qText} text={lead} math={math} rtl={rtl} size={L.body} />
                      {q.marks ? <Text style={s.marks}>[{q.marks}]</Text> : null}
                    </View>
                    {rest.map((p, pi) => {
                      if (p.kind === 'text') return p.text.trim() ? <Rich key={pi} style={{ marginTop: 4 }} text={p.text} math={math} size={L.body} /> : null
                      const d = diagrams.get(p.diagram)
                      if (!d) return null
                      const k = fit(d.w)
                      return (
                        <View key={pi} style={s.diagram} wrap={false}>
                          <Image src={d.dataUrl} style={{ width: d.w * k, height: d.h * k }} />
                        </View>
                      )
                    })}
                    {(q.images ?? []).some((u) => pictures.has(u)) ? (
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 4, marginBottom: 2 }}>
                        {(q.images ?? []).map((u, ii) => {
                          const p = pictures.get(u)
                          if (!p) return null
                          // Up to about 9 × 5.5 cm (pt), never enlarged.
                          const k = Math.min(255 / p.w, 155 / p.h, 0.75)
                          return <Image key={ii} src={p.src} style={{ width: p.w * k, height: p.h * k, marginRight: 10, marginBottom: 4 }} />
                        })}
                      </View>
                    ) : null}
                    {q.options.length > 0 ? (
                      <View style={rtl ? [s.options, { flexDirection: 'row-reverse' }] : s.options}>
                        {q.options.map((o, oi) => {
                          const right = paper.showAnswers && q.answer === o
                          const pic = optionDiagram(q, oi)
                          const d = pic ? diagrams.get(pic) : undefined
                          if (d) {
                            // A picture option: only the picture, up to about 2 × 1.5 cm (more in large print).
                            const k = Math.min(0.75, (options.large ? 85 : 60) / d.h, 150 / d.w)
                            return (
                              <View key={oi} style={[s.option, { flexDirection: 'row', alignItems: 'center', marginVertical: 3 }]} wrap={false}>
                                <Text>({String.fromCharCode(97 + oi)}) </Text>
                                <View style={right ? { borderWidth: 1.5, borderColor: '#1d4ed8', borderRadius: 3, padding: 1.5 } : { padding: 3 }}>
                                  <Image src={d.dataUrl} style={{ width: d.w * k, height: d.h * k }} />
                                </View>
                                {right ? <Text style={{ color: '#1d4ed8', fontSize: L.small, marginLeft: 4 }}>answer</Text> : null}
                              </View>
                            )
                          }
                          return (
                            <Rich
                              key={oi}
                              style={[s.option, right ? s.bold : {}]}
                              text={`(${String.fromCharCode(97 + oi)}) ${o}${right ? '  (answer)' : ''}`}
                              math={math}
                              rtl={startsRtl(o)}
                            />
                          )
                        })}
                      </View>
                    ) : null}
                    {paper.showAnswers && q.answer && q.options.length === 0 ? (
                      <Rich style={s.answer} text={`Answer: ${q.answer}`} math={math} size={L.small} />
                    ) : null}
                  </View>
                </View>
              )
            })}
          </View>
        ))}
        </View>

        <View style={s.footerRule} fixed />
        <Text style={s.footer} fixed>
          {paper.subjectName} · {paper.className} · {school?.schoolName || ''}
        </Text>
      </Page>
    </Document>
  )
}

/**
 * Fetch the logo and re-encode it as PNG so any format (WebP, SVG, GIF…) can
 * be embedded — react-pdf only reads PNG/JPEG. Returns null if the image host
 * blocks cross-origin reads; the PDF is then produced without the logo.
 */
async function logoDataUrl(url?: string | null): Promise<string | null> {
  return (await pictureData(url, 256))?.src ?? null
}

/** Any picture as a PNG data URL with its size (react-pdf reads only PNG/JPEG). */
async function pictureData(url: string | null | undefined, size: number): Promise<{ src: string; w: number; h: number } | null> {
  if (!url) return null
  try {
    const res = await fetch(url, { mode: 'cors' })
    if (!res.ok) return null
    const blob = await res.blob()
    const objectUrl = URL.createObjectURL(blob)
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new window.Image()
        el.onload = () => resolve(el)
        el.onerror = reject
        el.src = objectUrl
      })
      const scale = Math.min(size / (img.naturalWidth || size), size / (img.naturalHeight || size), 1)
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round((img.naturalWidth || size) * scale))
      canvas.height = Math.max(1, Math.round((img.naturalHeight || size) * scale))
      canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height)
      return { src: canvas.toDataURL('image/png'), w: canvas.width, h: canvas.height }
    } finally {
      URL.revokeObjectURL(objectUrl)
    }
  } catch {
    return null
  }
}

/** Any Arabic anywhere on the paper (questions, names, headings) switches on the Arabic font. */
export function paperHasArabic({ school, paper }: PrintableExam) {
  const texts: Array<string | null | undefined> = [school?.schoolName, schoolAddress(school), paper.title, paper.subjectName, paper.className, paper.teacherName, paper.instructions, paper.branch?.name, paper.term?.name, paper.term?.sessionName]
  for (const sec of paper.sections) texts.push(sec.title, sec.instructions, ...sec.questions.flatMap(questionTexts))
  return texts.some((t) => hasRtl(t))
}

/** For a test render outside the browser: register the Arabic font from a folder or URL. */
export const registerArabicFont = registerArabic

export async function downloadExamPdf(data: PrintableExam, options: PrintOptions = defaultPrintOptions(data)) {
  const logo = options.schoolHeader ? await logoDataUrl(data.school?.logo) : null
  // Equations are drawn as pictures (the PDF font can't draw maths). If that fails, they print as typed.
  const texts = [data.paper.instructions, ...data.paper.sections.flatMap((sec) => [sec.instructions, ...sec.questions.flatMap(questionTexts)])]
  const math = texts.some((t) => t?.includes('$'))
    ? await import('./pdf-math').then((m) => m.drawEquations(texts)).catch(() => new Map())
    : new Map()
  const pictures: Pictures = new Map()
  for (const u of new Set(data.paper.sections.flatMap((sec) => sec.questions.flatMap((q) => q.images ?? [])))) {
    const p = await pictureData(u, 1000)
    if (p) pictures.set(u, p)
  }
  const arabic = paperHasArabic(data)
  if (arabic) registerArabic(window.location.origin)
  const diagrams = await drawDiagrams(data)
  const blob = await pdf(<ExamPdf data={data} logo={logo} math={math} pictures={pictures} diagrams={diagrams} arabic={arabic} options={options} />).toBlob()
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = pdfFileName(data.paper)
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
