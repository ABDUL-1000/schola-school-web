// Loaded on demand (dynamic import) so @react-pdf stays out of the main bundle.
import { Document, Image, Link, Page, StyleSheet, Text, View, pdf } from '@react-pdf/renderer'
import type { ReactNode } from 'react'
import type { Style } from '@react-pdf/types'
import type { PrintableExam } from './exam-print.types'
import { splitMath } from '@/components/math/math-text'
import { type MathImages, mathKey } from './pdf-math'
import { pdfFileName, schoolAddress, schoolContacts, typeLabel } from './exam-print.types'

const s = StyleSheet.create({
  // Text styles live on `body`, not the Page: page-level text styles stop the fixed footer rendering.
  page: { paddingTop: 36, paddingBottom: 48, paddingHorizontal: 40 },
  body: { fontSize: 10.5, fontFamily: 'Helvetica', lineHeight: 1.4 },
  letterhead: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 2, borderBottomColor: '#000', paddingBottom: 8 },
  logo: { width: 60, height: 60, objectFit: 'contain' },
  logoSpace: { width: 60, height: 60 },
  headText: { flex: 1, alignItems: 'center' },
  schoolName: { fontSize: 16, lineHeight: 1.2, marginBottom: 3, fontFamily: 'Helvetica-Bold', textTransform: 'uppercase', textAlign: 'center' },
  small: { fontSize: 9, textAlign: 'center' },
  period: { marginTop: 8, fontSize: 11, fontFamily: 'Helvetica-Bold', textAlign: 'center', textTransform: 'uppercase' },
  title: { marginTop: 2, fontSize: 12, fontFamily: 'Helvetica-Bold', textAlign: 'center', textTransform: 'uppercase', textDecoration: 'underline' },
  infoRow: { flexDirection: 'row', borderLeftWidth: 1, borderTopWidth: 1, borderColor: '#000' },
  infoCell: { flex: 1, borderRightWidth: 1, borderBottomWidth: 1, borderColor: '#000', padding: 4, fontSize: 9 },
  bold: { fontFamily: 'Helvetica-Bold' },
  guide: { marginTop: 8, borderWidth: 1, borderColor: '#000', padding: 3, fontSize: 9, textAlign: 'center', fontFamily: 'Helvetica-Bold' },
  instructions: { marginTop: 8, fontSize: 9.5 },
  sectionTitle: { marginTop: 12, fontSize: 11, fontFamily: 'Helvetica-Bold', textTransform: 'uppercase' },
  sectionNote: { fontSize: 9, fontFamily: 'Helvetica-Oblique' },
  question: { flexDirection: 'row', marginTop: 7 },
  qNum: { width: 20, fontFamily: 'Helvetica-Bold' },
  qBody: { flex: 1 },
  qHead: { flexDirection: 'row', justifyContent: 'space-between' },
  qText: { flex: 1, paddingRight: 8 },
  marks: { fontSize: 9 },
  options: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 2 },
  option: { width: '50%', paddingRight: 8 },
  answer: { marginTop: 2, fontSize: 9, fontFamily: 'Helvetica-Oblique' },
  footerRule: { position: 'absolute', bottom: 32, left: 40, right: 40, height: 0.5, backgroundColor: '#000' },
  // Own lineHeight: inheriting the page's makes react-pdf drop absolutely-positioned text.
  footer: { position: 'absolute', bottom: 18, left: 40, right: 40, fontSize: 8, lineHeight: 1, textAlign: 'center' },
})

/**
 * Text with equations: words and equation pictures flow in a wrapping row, each
 * equation sitting on the text line. Text without equations stays a plain Text.
 */
function Rich({ text, style, math, size = 10.5 }: { text: string; style?: Style | Array<Style>; math: MathImages; size?: number }) {
  const parts = text.includes('$') ? splitMath(text) : []
  if (!parts.some((p) => p.kind === 'math' && math.has(mathKey(p.value, p.display)))) return <Text style={style}>{text}</Text>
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
        items.push(<Text key={k++} style={{ marginLeft: at.gap ? space : 0 }}>{`$${p.value}$`}</Text>)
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
            style={{ width: img.widthEx * ex, height: img.heightEx * ex, marginLeft: at.gap ? space : 0, marginBottom: baseline - img.depthEx * ex }}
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
        items.push(<Text key={k++} style={{ marginLeft: at.gap || m[1] ? space : 0 }}>{m[2]}</Text>)
        at.gap = false
      }
      if (/\s$/.test(line)) at.gap = true
    })
  }
  const base: Array<Style> = Array.isArray(style) ? style : style ? [style] : []
  return <View style={[...base, { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end' }]}>{items}</View>
}

type Pictures = Map<string, { src: string; w: number; h: number }>

export function ExamPdf({ data, logo, math = new Map(), pictures = new Map() }: { data: PrintableExam; logo: string | null; math?: MathImages; pictures?: Pictures }) {
  const { school, paper } = data
  let n = 0
  return (
    <Document title={paper.title} author={school?.schoolName || 'Schola'} subject={`${paper.subjectName} — ${paper.className}`}>
      <Page size="A4" style={s.page} wrap>
        <View style={s.body}>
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

        {paper.showAnswers ? <Text style={s.guide}>MARKING GUIDE — NOT FOR STUDENTS</Text> : null}
        {paper.instructions ? (
          <View style={[s.instructions, { flexDirection: 'row' }]}>
            <Text style={s.bold}>INSTRUCTIONS: </Text>
            <Rich text={paper.instructions} math={math} size={9.5} style={{ flex: 1 }} />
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
            {section.instructions ? <Rich style={s.sectionNote} text={section.instructions} math={math} size={9} /> : null}
            {section.questions.map((q, qi) => {
              n += 1
              return (
                <View key={qi} style={s.question} wrap={false}>
                  <Text style={s.qNum}>{n}.</Text>
                  <View style={s.qBody}>
                    <View style={s.qHead}>
                      <Rich style={s.qText} text={q.text} math={math} />
                      {q.marks ? <Text style={s.marks}>[{q.marks}]</Text> : null}
                    </View>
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
                      <View style={s.options}>
                        {q.options.map((o, oi) => (
                          <Rich
                            key={oi}
                            style={[s.option, paper.showAnswers && q.answer === o ? s.bold : {}]}
                            text={`(${String.fromCharCode(97 + oi)}) ${o}${paper.showAnswers && q.answer === o ? '  (answer)' : ''}`}
                            math={math}
                          />
                        ))}
                      </View>
                    ) : null}
                    {paper.showAnswers && q.answer && q.options.length === 0 ? (
                      <Rich style={s.answer} text={`Answer: ${q.answer}`} math={math} size={9} />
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

export async function downloadExamPdf(data: PrintableExam) {
  const logo = await logoDataUrl(data.school?.logo)
  // Equations are drawn as pictures (the PDF font can't draw maths). If that fails, they print as typed.
  const texts = [data.paper.instructions, ...data.paper.sections.flatMap((sec) => [sec.instructions, ...sec.questions.flatMap((q) => [q.text, q.answer, ...q.options])])]
  const math = texts.some((t) => t?.includes('$'))
    ? await import('./pdf-math').then((m) => m.drawEquations(texts)).catch(() => new Map())
    : new Map()
  const pictures: Pictures = new Map()
  for (const u of new Set(data.paper.sections.flatMap((sec) => sec.questions.flatMap((q) => q.images ?? [])))) {
    const p = await pictureData(u, 1000)
    if (p) pictures.set(u, p)
  }
  const blob = await pdf(<ExamPdf data={data} logo={logo} math={math} pictures={pictures} />).toBlob()
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = pdfFileName(data.paper)
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
