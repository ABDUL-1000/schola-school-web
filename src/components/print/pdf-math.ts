import { mathjax } from 'mathjax-full/js/mathjax.js'
import { TeX } from 'mathjax-full/js/input/tex.js'
import { SVG } from 'mathjax-full/js/output/svg.js'
import { liteAdaptor } from 'mathjax-full/js/adaptors/liteAdaptor.js'
import { RegisterHTMLHandler } from 'mathjax-full/js/handlers/html.js'
import { AllPackages } from 'mathjax-full/js/input/tex/AllPackages.js'
import { splitMath } from '@/components/math/math-text'

/**
 * Equations for the PDF download. The PDF's built-in font can't draw maths, so each
 * `$…$` is drawn by MathJax (as shapes, no fonts needed) and placed as a sharp image.
 * Loaded only when a PDF is made. Shared by the school and staff portals (keep the
 * copies the same).
 */

export interface MathImage {
  src: string
  /** Size in "ex" (about half the text height), so the PDF can scale it to its font. */
  widthEx: number
  heightEx: number
  /** How far below the text line it reaches, in ex. */
  depthEx: number
}
export type MathImages = Map<string, MathImage>

export const mathKey = (tex: string, display: boolean) => `${display ? 'D' : 'I'}:${tex}`

let doc: ReturnType<typeof mathjax.document> | null = null
let adaptor: ReturnType<typeof liteAdaptor> | null = null
function engine() {
  if (!doc) {
    adaptor = liteAdaptor()
    RegisterHTMLHandler(adaptor)
    doc = mathjax.document('', {
      InputJax: new TeX({ packages: AllPackages }),
      OutputJax: new SVG({ fontCache: 'none' }),
    })
  }
  return { doc, adaptor: adaptor! }
}

const PX_PER_EX = 8
const SCALE = 4 // drawn 4× for print sharpness

async function draw(tex: string, display: boolean): Promise<MathImage | null> {
  const { doc: d, adaptor: a } = engine()
  const node = d.convert(tex, { display, em: 16, ex: PX_PER_EX, containerWidth: 80 * 16 })
  const svg = a.innerHTML(node)
  if (!svg.includes('<svg') || svg.includes('data-mjx-error')) return null
  const w = parseFloat(svg.match(/width="([\d.]+)ex"/)?.[1] ?? '')
  const h = parseFloat(svg.match(/height="([\d.]+)ex"/)?.[1] ?? '')
  const depth = Math.max(0, -parseFloat(svg.match(/vertical-align:\s*(-?[\d.]+)ex/)?.[1] ?? '0'))
  if (!w || !h) return null
  const pw = Math.ceil(w * PX_PER_EX * SCALE)
  const ph = Math.ceil(h * PX_PER_EX * SCALE)
  const sized = svg
    .replace(/width="[\d.]+ex"/, `width="${pw}"`)
    .replace(/height="[\d.]+ex"/, `height="${ph}"`)
    .replace(/currentColor/g, '#000')
  const url = URL.createObjectURL(new Blob([sized], { type: 'image/svg+xml' }))
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const canvas = document.createElement('canvas')
    canvas.width = pw
    canvas.height = ph
    canvas.getContext('2d')!.drawImage(img, 0, 0, pw, ph)
    return { src: canvas.toDataURL('image/png'), widthEx: w, heightEx: h, depthEx: depth }
  } catch {
    return null
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** Draw every equation in these texts once. Ones that fail stay as their code. */
export async function drawEquations(texts: Array<string | null | undefined>): Promise<MathImages> {
  const out: MathImages = new Map()
  for (const t of texts) {
    if (!t || !t.includes('$')) continue
    for (const p of splitMath(t)) {
      if (p.kind !== 'math') continue
      const key = mathKey(p.value, p.display)
      if (out.has(key)) continue
      const img = await draw(p.value, p.display).catch(() => null)
      if (img) out.set(key, img)
    }
  }
  return out
}
