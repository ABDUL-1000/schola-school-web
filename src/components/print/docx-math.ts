import katex from 'katex'
import 'katex/contrib/mhchem'
import { splitMath } from '@/components/math/math-text'

/**
 * Equations for the Word download: `$…$` in question text becomes a real Word
 * equation (Office Math, editable in Word) instead of the raw code.
 * TeX → MathML (KaTeX) → Office Math. Covers what teachers type: fractions,
 * powers, roots, accents, sums/integrals, matrices and chemistry (\ce).
 * Shared by the school and staff portals (keep the copies the same).
 */

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const NARY = new Set(['∑', '∏', '∐', '∫', '∬', '∭', '∮', '⋃', '⋂', '⋁', '⋀'])
const ACCENTS = new Set(['¯', 'ˉ', '‾', '→', '⃗', '^', 'ˆ', '˙', '¨', '~', '˜', 'ˇ', '´', '`', '←', '↔'])

// Size of the equation text in half-points (set per equation).
let halfPoints = 24
function mRun(text: string, plain: boolean) {
  if (!text) return ''
  return `<m:r>${plain ? '<m:rPr><m:sty m:val="p"/></m:rPr>' : ''}<w:rPr><w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/><w:sz w:val="${halfPoints}"/></w:rPr><m:t xml:space="preserve">${esc(text)}</m:t></m:r>`
}

const kids = (el: Element) => Array.from(el.children)
const txt = (el: Element | undefined) => (el?.textContent ?? '').trim()

/** An n-ary operator (∑, ∫ …) as the base of a script element. */
function naryOf(el: Element): { chr: string; sub: Element | null; sup: Element | null } | null {
  const c = kids(el)
  const base = c.at(0)
  if (!base || base.localName !== 'mo' || !NARY.has(txt(base))) return null
  switch (el.localName) {
    case 'munderover':
    case 'msubsup':
      return { chr: txt(base), sub: c[1] ?? null, sup: c[2] ?? null }
    case 'munder':
    case 'msub':
      return { chr: txt(base), sub: c[1] ?? null, sup: null }
    case 'mover':
    case 'msup':
      return { chr: txt(base), sub: null, sup: c[1] ?? null }
    default:
      return null
  }
}

const SCRIPTS = new Set(['msub', 'msup', 'msubsup'])

/** A subscript/superscript with an empty base (chemistry: H then ₂) belongs to the piece before it. */
function script(el: Element, base: string) {
  const c = kids(el)
  const one = (i: number) => (c[i] ? conv(c[i]) : '')
  if (el.localName === 'msup') return `<m:sSup><m:e>${base}</m:e><m:sup>${one(1)}</m:sup></m:sSup>`
  if (el.localName === 'msub') return `<m:sSub><m:e>${base}</m:e><m:sub>${one(1)}</m:sub></m:sSub>`
  return `<m:sSubSup><m:e>${base}</m:e><m:sub>${one(1)}</m:sub><m:sup>${one(2)}</m:sup></m:sSubSup>`
}

/** A row of elements; an n-ary operator takes the next element as its body. */
function row(list: Array<Element>): string {
  const pieces: Array<string> = []
  for (let i = 0; i < list.length; i++) {
    const el = list[i]
    const nary = naryOf(el)
    if (nary) {
      const body = list[i + 1] ? conv(list[i + 1]) : ''
      if (list[i + 1]) i++
      const hide = `${nary.sub ? '' : '<m:subHide m:val="1"/>'}${nary.sup ? '' : '<m:supHide m:val="1"/>'}`
      pieces.push(`<m:nary><m:naryPr><m:chr m:val="${esc(nary.chr)}"/><m:limLoc m:val="undOvr"/>${hide}</m:naryPr><m:sub>${nary.sub ? conv(nary.sub) : ''}</m:sub><m:sup>${nary.sup ? conv(nary.sup) : ''}</m:sup><m:e>${body}</m:e></m:nary>`)
      continue
    }
    if (SCRIPTS.has(el.localName) && kids(el)[0] && !conv(kids(el)[0]) && pieces.length) {
      pieces.push(script(el, pieces.pop() ?? ''))
      continue
    }
    pieces.push(conv(el))
  }
  return pieces.join('')
}

function conv(el: Element): string {
  const c = kids(el)
  const one = (i: number) => (c[i] ? conv(c[i]) : '')
  switch (el.localName) {
    case 'annotation':
    case 'annotation-xml':
    case 'mphantom':
    case 'mspace':
    case 'none':
      return ''
    case 'mi': {
      const t = el.textContent
      return mRun(t, t.length > 1 || el.getAttribute('mathvariant') === 'normal')
    }
    case 'mo':
      // Invisible operators (function application, invisible times) add nothing in Word.
      if (/^[\u2061-\u2064]+$/.test(el.textContent)) return ''
      return mRun(el.textContent.replace(/\u00a0/g, ' '), true)
    case 'mn':
    case 'mtext':
    case 'ms':
      return mRun(el.textContent.replace(/\u00a0/g, ' '), true)
    case 'mfrac': {
      const noBar = el.getAttribute('linethickness') === '0' || el.getAttribute('linethickness') === '0px'
      return `<m:f>${noBar ? '<m:fPr><m:type m:val="noBar"/></m:fPr>' : ''}<m:num>${one(0)}</m:num><m:den>${one(1)}</m:den></m:f>`
    }
    case 'msup':
      return `<m:sSup><m:e>${one(0)}</m:e><m:sup>${one(1)}</m:sup></m:sSup>`
    case 'msub':
      return `<m:sSub><m:e>${one(0)}</m:e><m:sub>${one(1)}</m:sub></m:sSub>`
    case 'msubsup':
      return `<m:sSubSup><m:e>${one(0)}</m:e><m:sub>${one(1)}</m:sub><m:sup>${one(2)}</m:sup></m:sSubSup>`
    case 'mmultiscripts':
      // Isotopes and the like: keep the parts in order.
      return row(c.filter((x) => x.localName !== 'mprescripts'))
    case 'msqrt':
      return `<m:rad><m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/><m:e>${row(c)}</m:e></m:rad>`
    case 'mroot':
      return `<m:rad><m:deg>${one(1)}</m:deg><m:e>${one(0)}</m:e></m:rad>`
    case 'mover': {
      const mark = txt(c[1])
      if (el.getAttribute('accent') === 'true' || (c[1]?.localName === 'mo' && ACCENTS.has(mark))) {
        const chr = mark === '¯' || mark === '‾' || mark === 'ˉ' ? '̅' : mark === '→' ? '⃗' : mark
        return `<m:acc><m:accPr><m:chr m:val="${esc(chr)}"/></m:accPr><m:e>${one(0)}</m:e></m:acc>`
      }
      return `<m:limUpp><m:e>${one(0)}</m:e><m:lim>${one(1)}</m:lim></m:limUpp>`
    }
    case 'munder':
      return `<m:limLow><m:e>${one(0)}</m:e><m:lim>${one(1)}</m:lim></m:limLow>`
    case 'munderover':
      return `<m:limUpp><m:e><m:limLow><m:e>${one(0)}</m:e><m:lim>${one(1)}</m:lim></m:limLow></m:e><m:lim>${one(2)}</m:lim></m:limUpp>`
    case 'mtable':
      return `<m:m>${c
        .filter((r) => r.localName === 'mtr' || r.localName === 'mlabeledtr')
        .map((r) => `<m:mr>${kids(r).map((cell) => `<m:e>${row(kids(cell))}</m:e>`).join('')}</m:mr>`)
        .join('')}</m:m>`
    default:
      // math, semantics, mrow, mstyle, mpadded, menclose, …
      return row(c)
  }
}

/** One TeX equation as Office Math (`<m:oMath>`), or null if it can't be read. */
export function texToOmml(tex: string, sizePt = 12): string | null {
  halfPoints = Math.round(sizePt * 2)
  try {
    const html = katex.renderToString(tex, { output: 'mathml', throwOnError: true, strict: 'ignore' })
    const math = new DOMParser().parseFromString(html, 'text/html').querySelector('math')
    if (!math) return null
    const inner = conv(math)
    return inner ? `<m:oMath>${inner}</m:oMath>` : null
  } catch {
    return null
  }
}

/**
 * Question text as Word runs: plain text through `run`, each `$…$` as a Word
 * equation (left as its code if it can't be read).
 */
export function docxRuns(text: string, run: (t: string) => string, sizePt = 12): string {
  if (!text.includes('$')) return run(text)
  return splitMath(text)
    .map((p) => (p.kind === 'text' ? run(p.value) : (texToOmml(p.value, sizePt) ?? run(`$${p.value}$`))))
    .join('')
}

/** The namespace the document root needs for equations. */
export const MATH_NS = 'xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"'
