/** Right-to-left writing (Arabic, plus Hebrew, Syriac and Thaana) and helpers for mixed text. */
export const RTL_CHARS = '\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF'
const RTL = new RegExp(`[${RTL_CHARS}]`)
const STRONG = new RegExp(`[A-Za-z\u00C0-\u024F\u0370-\u03FF\u0400-\u04FF${RTL_CHARS}]`)

export const hasRtl = (s: string | null | undefined) => !!s && RTL.test(s)

/** True when the first real letter is right-to-left (numbers and punctuation don't count). Equations ($…$) are skipped. */
export function startsRtl(s: string | null | undefined): boolean {
  if (!s) return false
  const m = s.replace(/\$\$[\s\S]*?\$\$|\$[^$\n]*\$/g, ' ').match(STRONG)
  return !!m && RTL.test(m[0])
}

/** Split text into right-to-left and other pieces, so each can be marked for Word and PDFs. */
export function splitRtl(s: string): Array<{ text: string; rtl: boolean }> {
  // A space just before Arabic belongs to it, so it stays between the two in a right-to-left line.
  const re = new RegExp(`\\s*[${RTL_CHARS}](?:[${RTL_CHARS}\\s\\u0660-\\u0669\\u06F0-\\u06F9.,،؛؟!:()\\-]*[${RTL_CHARS}])?`, 'g')
  const out: Array<{ text: string; rtl: boolean }> = []
  let last = 0
  for (const m of s.matchAll(re)) {
    if (m.index > last) out.push({ text: s.slice(last, m.index), rtl: false })
    out.push({ text: m[0], rtl: true })
    last = m.index + m[0].length
  }
  if (last < s.length) out.push({ text: s.slice(last), rtl: false })
  return out
}
