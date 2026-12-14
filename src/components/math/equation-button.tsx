import { useEffect, useRef, useState } from 'react'
import { FlaskConical, Keyboard, Loader2, Sigma } from 'lucide-react'
import katex from 'katex'
import 'katex/contrib/mhchem'
import 'katex/dist/katex.min.css'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { MathText, hasMath } from '@/components/math/math-text'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

/**
 * "Equation" button for a question or option box. Maths is typed in a visual editor
 * (MathLive: fractions, powers and roots look like they will on paper, with an on-screen
 * maths keyboard). Chemistry is typed plainly, e.g. "2H2 + O2 -> 2H2O", and drawn properly.
 * The equation goes into the text as `$...$`, which every exam screen shows as an equation.
 */

type Field = HTMLInputElement | HTMLTextAreaElement

const MATH_KEYS: Array<{ label: string; tex: string; title: string }> = [
  { label: 'a/b', tex: '\\frac{#@}{#?}', title: 'Fraction' },
  { label: 'x²', tex: '#@^{2}', title: 'Squared' },
  { label: 'xⁿ', tex: '#@^{#?}', title: 'Power' },
  { label: 'xₙ', tex: '#@_{#?}', title: 'Subscript' },
  { label: '√', tex: '\\sqrt{#0}', title: 'Square root' },
  { label: '∛', tex: '\\sqrt[3]{#0}', title: 'Cube root' },
  { label: 'ⁿ√', tex: '\\sqrt[#?]{#0}', title: 'nth root' },
  { label: '×', tex: '\\times', title: 'Times' },
  { label: '÷', tex: '\\div', title: 'Divide' },
  { label: '±', tex: '\\pm', title: 'Plus or minus' },
  { label: '≤', tex: '\\le', title: 'Less than or equal' },
  { label: '≥', tex: '\\ge', title: 'Greater than or equal' },
  { label: '≠', tex: '\\ne', title: 'Not equal' },
  { label: '≈', tex: '\\approx', title: 'Approximately' },
  { label: 'π', tex: '\\pi', title: 'Pi' },
  { label: 'θ', tex: '\\theta', title: 'Theta' },
  { label: 'α', tex: '\\alpha', title: 'Alpha' },
  { label: 'β', tex: '\\beta', title: 'Beta' },
  { label: '°', tex: '^{\\circ}', title: 'Degrees' },
  { label: '∞', tex: '\\infty', title: 'Infinity' },
  { label: '|x|', tex: '\\left|#0\\right|', title: 'Absolute value' },
  { label: '( )', tex: '\\left(#0\\right)', title: 'Brackets' },
  { label: 'log', tex: '\\log_{#?}#0', title: 'Logarithm' },
  { label: 'sin', tex: '\\sin #0', title: 'Sine' },
  { label: 'cos', tex: '\\cos #0', title: 'Cosine' },
  { label: 'tan', tex: '\\tan #0', title: 'Tangent' },
  { label: 'Σ', tex: '\\sum_{#?}^{#?}#0', title: 'Sum' },
  { label: '∫', tex: '\\int_{#?}^{#?}#0\\,dx', title: 'Integral' },
  { label: 'lim', tex: '\\lim_{#?\\to#?}#0', title: 'Limit' },
  { label: 'x̄', tex: '\\bar{#@}', title: 'Mean (bar)' },
  { label: 'v⃗', tex: '\\vec{#@}', title: 'Vector' },
  { label: '[ ]', tex: '\\begin{pmatrix}#? & #?\\\\ #? & #?\\end{pmatrix}', title: '2×2 matrix' },
  { label: '∠', tex: '\\angle', title: 'Angle' },
  { label: '△', tex: '\\triangle', title: 'Triangle' },
  { label: '∴', tex: '\\therefore', title: 'Therefore' },
  { label: '→', tex: '\\rightarrow', title: 'Arrow' },
]

const CHEM_KEYS: Array<{ label: string; ins: string; title: string }> = [
  { label: '→', ins: ' -> ', title: 'Reaction arrow' },
  { label: '⇌', ins: ' <=> ', title: 'Reversible reaction' },
  { label: '→ heat', ins: ' ->[\\Delta] ', title: 'Arrow with heat (Δ)' },
  { label: '→ text', ins: ' ->[catalyst] ', title: 'Arrow with words on top (edit "catalyst")' },
  { label: '↑ gas', ins: ' ^', title: 'Gas given off' },
  { label: '↓ ppt', ins: ' v', title: 'Precipitate' },
  { label: '(aq)', ins: '(aq)', title: 'Aqueous' },
  { label: '(s)', ins: '(s)', title: 'Solid' },
  { label: '(l)', ins: '(l)', title: 'Liquid' },
  { label: '(g)', ins: '(g)', title: 'Gas' },
  { label: 'ion²⁺', ins: '^2+', title: 'Charge, e.g. Cu^2+' },
  { label: 'ion⁻', ins: '^-', title: 'Negative charge, e.g. Cl^-' },
  { label: 'e⁻', ins: 'e-', title: 'Electron' },
  { label: '·5H₂O', ins: '*5H2O', title: 'Water of crystallisation' },
  { label: '¹⁴₆C', ins: '^{14}_{6}C', title: 'Isotope (mass and atomic number)' },
]

const CHEM_EXAMPLES = ['2H2 + O2 -> 2H2O', 'CaCO3 ->[\\Delta] CaO + CO2 ^', 'N2 + 3H2 <=> 2NH3', 'Ag+ + Cl- -> AgCl v', 'CuSO4*5H2O']

function tex(src: string, display = false) {
  try {
    return katex.renderToString(src, { throwOnError: false, displayMode: display, strict: 'ignore' })
  } catch {
    return ''
  }
}

/** Put text into an input/textarea at the cursor (or over the selection) and tell React. */
function insertInto(el: Field | null, value: string, snippet: string, range: [number, number] | null, onChange: (v: string) => void) {
  const [a, b] = range ?? (el ? [el.selectionStart ?? value.length, el.selectionEnd ?? value.length] : [value.length, value.length])
  const before = value.slice(0, a)
  const after = value.slice(b)
  const pad = (s: string, side: 'l' | 'r') => (side === 'l' ? (s && !/\s$/.test(s) ? ' ' : '') : s && !/^\s/.test(s) ? ' ' : '')
  const next = before + pad(before, 'l') + snippet + pad(after, 'r') + after
  onChange(next)
  requestAnimationFrame(() => {
    if (!el) return
    el.focus()
    const pos = (before + pad(before, 'l') + snippet).length
    el.setSelectionRange(pos, pos)
  })
}

export function EquationButton({
  target,
  value,
  onChange,
  size = 'sm',
  className,
}: {
  /** The box the equation goes into. */
  target: React.RefObject<Field | null>
  value: string
  onChange: (v: string) => void
  size?: 'sm' | 'icon'
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<'math' | 'chem'>('math')
  const [initial, setInitial] = useState('')
  const [range, setRange] = useState<[number, number] | null>(null)

  const start = () => {
    // Editing: if an equation is selected (or the cursor is inside one), open it.
    const el = target.current
    let r: [number, number] | null = el ? [el.selectionStart ?? value.length, el.selectionEnd ?? value.length] : null
    let init = ''
    let m: 'math' | 'chem' = mode
    if (r) {
      const re = /\$([^$\n]+)\$/g
      let hit: RegExpExecArray | null
      while ((hit = re.exec(value))) {
        const s = hit.index
        const e = s + hit[0].length
        if (r[0] >= s && r[1] <= e && (r[0] > s || r[1] < e || r[0] !== r[1])) {
          r = [s, e]
          const ce = hit[1].match(/^\\ce\{([\s\S]*)\}$/)
          init = ce ? ce[1] : hit[1]
          m = ce ? 'chem' : 'math'
          break
        }
      }
      if (!init) r = el ? [el.selectionStart ?? value.length, el.selectionEnd ?? value.length] : null
    }
    setRange(r)
    setInitial(init)
    setMode(m)
    setOpen(true)
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size={size === 'icon' ? 'icon' : 'sm'}
        className={cn(size === 'icon' ? 'h-8 w-8 shrink-0' : 'h-7 gap-1 px-2 text-xs', className)}
        onMouseDown={(e) => e.preventDefault()}
        onClick={start}
        title="Add an equation (maths or chemistry)"
      >
        <Sigma className="h-3.5 w-3.5" />
        {size !== 'icon' && 'Equation'}
      </Button>
      {open && (
        <EquationDialog
          mode={mode}
          setMode={setMode}
          initial={initial}
          onClose={() => setOpen(false)}
          onInsert={(snippet) => {
            insertInto(target.current, value, snippet, range, onChange)
            setOpen(false)
          }}
        />
      )}
    </>
  )
}

function EquationDialog({
  mode,
  setMode,
  initial,
  onClose,
  onInsert,
}: {
  mode: 'math' | 'chem'
  setMode: (m: 'math' | 'chem') => void
  initial: string
  onClose: () => void
  onInsert: (snippet: string) => void
}) {
  const host = useRef<HTMLDivElement>(null)
  const field = useRef<any>(null)
  const [loading, setLoading] = useState(true)
  const [mathValue, setMathValue] = useState(mode === 'math' ? initial : '')
  const [chem, setChem] = useState(mode === 'chem' ? initial : '')
  const chemRef = useRef<HTMLInputElement>(null)

  // The visual maths editor loads only when needed (it's big).
  useEffect(() => {
    if (mode !== 'math') return
    let cancelled = false
    void import('mathlive').then(({ MathfieldElement }) => {
      if (cancelled || !host.current) return
      // Fonts come from KaTeX (already loaded); no sounds.
      MathfieldElement.fontsDirectory = null
      MathfieldElement.soundsDirectory = null
      const mf = new MathfieldElement()
      mf.value = mathValue
      mf.smartFence = true
      mf.mathVirtualKeyboardPolicy = 'manual'
      mf.style.cssText = 'display:block;width:100%;font-size:1.5rem;padding:10px 12px;border:1px solid hsl(var(--border, 214 32% 91%));border-radius:10px;min-height:64px'
      mf.addEventListener('input', () => setMathValue(mf.value))
      host.current.innerHTML = ''
      host.current.appendChild(mf)
      field.current = mf
      setLoading(false)
      setTimeout(() => mf.focus(), 50)
    })
    return () => {
      cancelled = true
      ;(window as any).mathVirtualKeyboard?.hide?.()
    }
  }, [mode])

  const insertMath = (t: string) => {
    const mf = field.current
    if (!mf) return
    mf.insert(t, { selectionMode: 'placeholder', format: 'latex' })
    mf.focus()
    setMathValue(mf.value)
  }
  const insertChem = (t: string) => {
    const el = chemRef.current
    const a = el?.selectionStart ?? chem.length
    const b = el?.selectionEnd ?? chem.length
    const next = chem.slice(0, a) + t + chem.slice(b)
    setChem(next)
    requestAnimationFrame(() => {
      el?.focus()
      el?.setSelectionRange(a + t.length, a + t.length)
    })
  }

  const ready = mode === 'math' ? mathValue.trim() : chem.trim()
  const done = () => {
    if (!ready) return
    onInsert(mode === 'math' ? `$${mathValue.trim()}$` : `$\\ce{${chem.trim()}}$`)
  }

  return (
    // Not modal: the on-screen maths keyboard sits outside the window and must stay clickable.
    <Dialog open modal={false} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        className="max-h-[92vh] overflow-y-auto shadow-2xl sm:max-w-2xl"
        onInteractOutside={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>Add an equation</DialogTitle>
          <DialogDescription>Students see it exactly like this, online and at the Exam Centre.</DialogDescription>
        </DialogHeader>

        <div className="inline-flex w-fit rounded-lg border bg-muted/40 p-1 text-sm">
          {(
            [
              ['math', 'Maths', Sigma],
              ['chem', 'Chemistry', FlaskConical],
            ] as const
          ).map(([m, label, Icon]) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={cn('inline-flex items-center gap-1.5 rounded-md px-3 py-1.5', mode === m ? 'bg-background font-medium shadow-sm' : 'text-muted-foreground')}
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          ))}
        </div>

        {mode === 'math' ? (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-1">
              {MATH_KEYS.map((k) => (
                <button
                  key={k.title}
                  type="button"
                  title={k.title}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => insertMath(k.tex)}
                  className="h-9 min-w-9 rounded-md border bg-background px-2 text-sm hover:bg-muted"
                >
                  {k.label}
                </button>
              ))}
            </div>
            <div ref={host} />
            {loading && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading the equation editor...
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>Type normally: / makes a fraction, ^ a power, _ a subscript. Arrow keys move between boxes.</span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 gap-1 text-xs"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  field.current?.focus()
                  ;(window as any).mathVirtualKeyboard?.show?.()
                }}
              >
                <Keyboard className="h-3.5 w-3.5" /> Maths keyboard
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-1">
              {CHEM_KEYS.map((k) => (
                <button
                  key={k.title}
                  type="button"
                  title={k.title}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => insertChem(k.ins)}
                  className="h-9 rounded-md border bg-background px-2 text-sm hover:bg-muted"
                >
                  {k.label}
                </button>
              ))}
            </div>
            <Input
              ref={chemRef}
              autoFocus
              value={chem}
              onChange={(e) => setChem(e.target.value)}
              placeholder="e.g. 2H2 + O2 -> 2H2O"
              className="h-11 font-mono text-base"
              onKeyDown={(e) => e.key === 'Enter' && done()}
            />
            <div className="min-h-14 rounded-lg border bg-muted/30 p-3 text-xl" dangerouslySetInnerHTML={{ __html: chem.trim() ? tex(`\\ce{${chem}}`, true) : '' }} />
            <div className="text-xs text-muted-foreground">
              Type formulas as normal: numbers become small by themselves (H2O → H₂O). Charges: Fe^3+, SO4^2-. Try:{' '}
              {CHEM_EXAMPLES.map((x) => (
                <button key={x} type="button" className="mr-2 font-mono text-primary hover:underline" onClick={() => setChem(x)}>
                  {x}
                </button>
              ))}
            </div>
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="button" onClick={done} disabled={!ready}>
            {initial ? 'Update equation' : 'Insert equation'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/**
 * A question/option box with an "Equation" button and, when it has equations or a
 * table, a preview of how students will see it.
 */
export function MathField({
  multiline = false,
  value,
  onChange,
  readOnly,
  className,
  placeholder,
  maxLength,
  rows,
  compact = false,
}: {
  multiline?: boolean
  value: string
  onChange: (v: string) => void
  readOnly?: boolean
  className?: string
  placeholder?: string
  maxLength?: number
  rows?: number
  /** Icon-only button (for option rows). */
  compact?: boolean
}) {
  const ref = useRef<HTMLInputElement & HTMLTextAreaElement>(null)
  return (
    <div className="min-w-0 flex-1 space-y-1">
      <div className={cn('flex gap-1.5', multiline ? 'items-start' : 'items-center')}>
        {multiline ? (
          <Textarea ref={ref} rows={rows} value={value} onChange={(e) => onChange(e.target.value)} readOnly={readOnly} className={className} placeholder={placeholder} maxLength={maxLength} />
        ) : (
          <Input ref={ref} value={value} onChange={(e) => onChange(e.target.value)} readOnly={readOnly} className={className} placeholder={placeholder} maxLength={maxLength} />
        )}
        {!readOnly && <EquationButton target={ref} value={value} onChange={onChange} size={compact ? 'icon' : 'sm'} className={multiline && !compact ? 'mt-1' : undefined} />}
      </div>
      {hasMath(value) && (
        <div className="rounded-md border border-dashed bg-muted/20 px-3 py-2 text-sm">
          <span className="mb-1 block text-[10px] font-medium uppercase tracking-wide text-muted-foreground">Students see</span>
          <MathText text={value} />
        </div>
      )}
    </div>
  )
}
