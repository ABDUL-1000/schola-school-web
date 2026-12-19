import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  Atom,
  FlaskConical,
  Keyboard,
  Leaf,
  Loader2,
  Shapes,
  Sigma,
  Sparkles,
  X,
} from 'lucide-react'
import katex from 'katex'
import 'katex/contrib/mhchem'
import 'katex/dist/katex.min.css'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { MathText, hasMath } from '@/components/math/math-text'
import { DiagramDialog } from '@/components/math/diagram-maker'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

import { tr } from '@/lib/i18n'

/**
 * "Equation" button for a question or option box. Maths, physics, biology and
 * everyday symbols are typed in a visual editor (MathLive: fractions, powers and roots
 * look like they will on paper, with an on-screen keyboard). Chemistry is typed plainly,
 * e.g. "2H2 + O2 -> 2H2O", and drawn properly. The equation goes into the text as
 * `$...$`, which every exam screen, print, PDF and Word download shows as an equation.
 * Shared by the school and staff portals (keep the copies the same).
 */

type Field = HTMLInputElement | HTMLTextAreaElement
type Key = { label: string; tex: string; title: string }
type Group = { name: string; keys: Array<Key> }
type Mode = 'math' | 'phys' | 'chem' | 'bio' | 'more'

const k = (label: string, src: string, title: string): Key => ({
  label,
  tex: src,
  title,
})
/** Text inside an equation (units, words) stays upright. */
const t = (s: string) => `\\text{${s}}`

const SUBJECTS: Record<
  Exclude<Mode, 'chem'>,
  { groups: Array<Group>; formulas: Array<Key> }
> = {
  math: {
    groups: [
      {
        name: 'Basics',
        keys: [
          k('a/b', '\\frac{#@}{#?}', 'Fraction'),
          k('x²', '#@^{2}', 'Squared'),
          k('xⁿ', '#@^{#?}', 'Power'),
          k('xₙ', '#@_{#?}', 'Subscript'),
          k('√', '\\sqrt{#0}', 'Square root'),
          k('∛', '\\sqrt[3]{#0}', 'Cube root'),
          k('ⁿ√', '\\sqrt[#?]{#0}', 'nth root'),
          k('×', '\\times', 'Times'),
          k('÷', '\\div', 'Divide'),
          k('±', '\\pm', 'Plus or minus'),
          k('( )', '\\left(#0\\right)', 'Brackets'),
          k('|x|', '\\left|#0\\right|', 'Absolute value'),
          k('a b/c', '#?\\frac{#?}{#?}', 'Mixed number'),
          k('%', '\\%', 'Percent'),
        ],
      },
      {
        name: 'Compare',
        keys: [
          k('=', '=', 'Equals'),
          k('≠', '\\ne', 'Not equal'),
          k('<', '<', 'Less than'),
          k('>', '>', 'Greater than'),
          k('≤', '\\le', 'Less than or equal'),
          k('≥', '\\ge', 'Greater than or equal'),
          k('≈', '\\approx', 'Approximately'),
          k('∝', '\\propto', 'Varies as'),
          k('≡', '\\equiv', 'Identical / congruent (mod)'),
        ],
      },
      {
        name: 'Geometry & trig',
        keys: [
          k('°', '^{\\circ}', 'Degrees'),
          k('∠', '\\angle', 'Angle'),
          k('△', '\\triangle', 'Triangle'),
          k('∥', '\\parallel', 'Parallel'),
          k('⊥', '\\perp', 'Perpendicular'),
          k('≅', '\\cong', 'Congruent'),
          k('π', '\\pi', 'Pi'),
          k('θ', '\\theta', 'Theta'),
          k('sin', '\\sin #0', 'Sine'),
          k('cos', '\\cos #0', 'Cosine'),
          k('tan', '\\tan #0', 'Tangent'),
          k('sin⁻¹', '\\sin^{-1}#0', 'Inverse sine'),
          k('AB̅', '\\overline{#@}', 'Line segment'),
          k('AB→', '\\overrightarrow{#@}', 'Vector AB'),
        ],
      },
      {
        name: 'Algebra & calculus',
        keys: [
          k('log', '\\log_{#?}#0', 'Logarithm'),
          k('ln', '\\ln #0', 'Natural log'),
          k('Σ', '\\sum_{#?}^{#?}#0', 'Sum'),
          k('∫', '\\int_{#?}^{#?}#0\\,dx', 'Integral'),
          k('dy/dx', '\\frac{dy}{dx}', 'Derivative'),
          k('lim', '\\lim_{#?\\to#?}#0', 'Limit'),
          k('f(x)', 'f\\left(#0\\right)', 'Function'),
          k('x̄', '\\bar{#@}', 'Mean (bar)'),
          k('v⃗', '\\vec{#@}', 'Vector'),
          k(
            '[ ]',
            '\\begin{pmatrix}#? & #?\\\\ #? & #?\\end{pmatrix}',
            '2×2 matrix',
          ),
          k(
            '|A|',
            '\\begin{vmatrix}#? & #?\\\\ #? & #?\\end{vmatrix}',
            'Determinant',
          ),
          k('ⁿCᵣ', '{}^{#?}C_{#?}', 'Combination'),
          k('ⁿPᵣ', '{}^{#?}P_{#?}', 'Permutation'),
          k('n!', '#@!', 'Factorial'),
          k('∞', '\\infty', 'Infinity'),
        ],
      },
      {
        name: 'Sets & logic',
        keys: [
          k('∈', '\\in', 'Element of'),
          k('∉', '\\notin', 'Not an element of'),
          k('⊂', '\\subset', 'Subset'),
          k('⊆', '\\subseteq', 'Subset or equal'),
          k('∪', '\\cup', 'Union'),
          k('∩', '\\cap', 'Intersection'),
          k("A'", "#@'", 'Complement'),
          k('∅', '\\emptyset', 'Empty set'),
          k('{ }', '\\left\\{#0\\right\\}', 'Set brackets'),
          k('ℝ', '\\mathbb{R}', 'Real numbers'),
          k('ℕ', '\\mathbb{N}', 'Natural numbers'),
          k('⇒', '\\Rightarrow', 'Implies'),
          k('⇔', '\\Leftrightarrow', 'If and only if'),
          k('∴', '\\therefore', 'Therefore'),
          k('∵', '\\because', 'Because'),
          k('¬', '\\neg', 'Not'),
          k('∧', '\\wedge', 'And'),
          k('∨', '\\vee', 'Or'),
        ],
      },
      {
        name: 'Greek',
        keys: [
          'alpha',
          'beta',
          'gamma',
          'delta',
          'epsilon',
          'theta',
          'lambda',
          'mu',
          'pi',
          'rho',
          'sigma',
          'phi',
          'omega',
          'Delta',
          'Sigma',
          'Omega',
        ].map((g) => {
          const ch: Record<string, string> = {
            alpha: 'α',
            beta: 'β',
            gamma: 'γ',
            delta: 'δ',
            epsilon: 'ε',
            theta: 'θ',
            lambda: 'λ',
            mu: 'μ',
            pi: 'π',
            rho: 'ρ',
            sigma: 'σ',
            phi: 'φ',
            omega: 'ω',
            Delta: 'Δ',
            Sigma: 'Σ',
            Omega: 'Ω',
          }
          return k(ch[g], `\\${g}`, g)
        }),
      },
    ],
    formulas: [
      k(
        'Quadratic formula',
        'x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}',
        'Quadratic formula',
      ),
      k('Pythagoras', 'a^2+b^2=c^2', "Pythagoras' theorem"),
      k('Area of circle', 'A=\\pi r^2', 'Area of a circle'),
      k('Gradient', 'm=\\frac{y_2-y_1}{x_2-x_1}', 'Gradient'),
      k('Simple interest', 'I=\\frac{PRT}{100}', 'Simple interest'),
      k(
        'Mean',
        '\\bar{x}=\\frac{\\sum fx}{\\sum f}',
        'Mean of a frequency table',
      ),
    ],
  },
  phys: {
    groups: [
      {
        name: 'Units',
        keys: [
          k('m s⁻¹', t('m s') + '^{-1}', 'Metres per second'),
          k('m s⁻²', t('m s') + '^{-2}', 'Metres per second squared'),
          k('N', t('N'), 'Newton'),
          k('J', t('J'), 'Joule'),
          k('W', t('W'), 'Watt'),
          k('Pa', t('Pa'), 'Pascal'),
          k('Hz', t('Hz'), 'Hertz'),
          k('V', t('V'), 'Volt'),
          k('A', t('A'), 'Ampere'),
          k('Ω', '\\Omega', 'Ohm'),
          k('C', t('C'), 'Coulomb'),
          k('°C', '^{\\circ}' + t('C'), 'Degrees Celsius'),
          k('K', t('K'), 'Kelvin'),
          k('kg m⁻³', t('kg m') + '^{-3}', 'Density unit'),
          k('×10ⁿ', '\\times10^{#?}', 'Standard form'),
        ],
      },
      {
        name: 'Quantities',
        keys: [
          k('Δ', '\\Delta', 'Change in'),
          k('λ', '\\lambda', 'Wavelength'),
          k('μ', '\\mu', 'Mu (micro / friction)'),
          k('ρ', '\\rho', 'Density / resistivity'),
          k('θ', '\\theta', 'Angle'),
          k('ω', '\\omega', 'Angular speed'),
          k('ε', '\\varepsilon', 'E.m.f.'),
          k('η', '\\eta', 'Efficiency'),
          k('φ', '\\phi', 'Phase / flux'),
          k('ν', '\\nu', 'Frequency (nu)'),
          k('v⃗', '\\vec{#@}', 'Vector'),
          k('∝', '\\propto', 'Proportional to'),
          k('½', '\\frac{1}{2}', 'Half'),
          k('a/b', '\\frac{#@}{#?}', 'Fraction'),
          k('x²', '#@^{2}', 'Squared'),
          k('xₙ', '#@_{#?}', 'Subscript'),
          k('√', '\\sqrt{#0}', 'Square root'),
          k('→', '\\rightarrow', 'Arrow'),
        ],
      },
    ],
    formulas: [
      k('v = u + at', 'v=u+at', 'Equation of motion'),
      k('s = ut + ½at²', 's=ut+\\frac{1}{2}at^2', 'Equation of motion'),
      k('v² = u² + 2as', 'v^2=u^2+2as', 'Equation of motion'),
      k('F = ma', 'F=ma', "Newton's second law"),
      k('V = IR', 'V=IR', "Ohm's law"),
      k('P = IV', 'P=IV', 'Electrical power'),
      k('E = mc²', 'E=mc^2', 'Mass–energy'),
      k('v = fλ', 'v=f\\lambda', 'Wave equation'),
      k(
        '1/f = 1/u + 1/v',
        '\\frac{1}{f}=\\frac{1}{u}+\\frac{1}{v}',
        'Lens formula',
      ),
      k(
        'P₁V₁/T₁ = P₂V₂/T₂',
        '\\frac{P_1V_1}{T_1}=\\frac{P_2V_2}{T_2}',
        'General gas law',
      ),
    ],
  },
  bio: {
    groups: [
      {
        name: 'Genetics',
        keys: [
          k('♂', t('♂'), 'Male'),
          k('♀', t('♀'), 'Female'),
          k('×', '\\times', 'Crossed with'),
          k('F₁', 'F_1', 'First generation'),
          k('F₂', 'F_2', 'Second generation'),
          k('Xᴬ', '#@^{#?}', 'Sex-linked allele, e.g. X^A'),
          k('a : b', '#?:#?', 'Ratio'),
          k('→', '\\rightarrow', 'Gives'),
        ],
      },
      {
        name: 'Science',
        keys: [
          k('→', '\\rightarrow', 'Arrow'),
          k('⇌', '\\rightleftharpoons', 'Reversible'),
          k('→ over', '\\xrightarrow{#?}', 'Arrow with words on top'),
          k('↑', '\\uparrow', 'Up / gas'),
          k('↓', '\\downarrow', 'Down / precipitate'),
          k('°C', '^{\\circ}' + t('C'), 'Degrees Celsius'),
          k('%', '\\%', 'Percent'),
          k('pH', t('pH'), 'pH'),
          k('μm', '\\mu' + t('m'), 'Micrometre'),
          k('cm³', t('cm') + '^3', 'Cubic centimetre'),
          k('dm³', t('dm') + '^3', 'Cubic decimetre'),
          k('×10ⁿ', '\\times10^{#?}', 'Standard form'),
          k('xₙ', '#@_{#?}', 'Subscript, e.g. CO₂'),
          k('xⁿ', '#@^{#?}', 'Power'),
          k('a/b', '\\frac{#@}{#?}', 'Fraction'),
          k('≈', '\\approx', 'Approximately'),
        ],
      },
    ],
    formulas: [
      k(
        'Photosynthesis (words)',
        t('carbon dioxide') +
          '+' +
          t('water') +
          '\\xrightarrow[\\text{chlorophyll}]{\\text{light}}' +
          t('glucose') +
          '+' +
          t('oxygen'),
        'Photosynthesis',
      ),
      k(
        'Photosynthesis',
        '6CO_2+6H_2O\\xrightarrow{\\text{light}}C_6H_{12}O_6+6O_2',
        'Photosynthesis',
      ),
      k(
        'Respiration',
        'C_6H_{12}O_6+6O_2\\rightarrow6CO_2+6H_2O+' + t('energy'),
        'Aerobic respiration',
      ),
      k('Tt × Tt', 'Tt\\times Tt', 'Monohybrid cross'),
      k('1 : 2 : 1', '1\\,TT:2\\,Tt:1\\,tt', 'Genotype ratio'),
      k(
        'Magnification',
        t('magnification') +
          '=\\frac{' +
          t('image size') +
          '}{' +
          t('actual size') +
          '}',
        'Magnification',
      ),
    ],
  },
  more: {
    groups: [
      {
        name: 'Money & everyday',
        keys: [
          k('₦', t('₦'), 'Naira'),
          k('k', t('k'), 'Kobo'),
          k('%', '\\%', 'Percent'),
          k('a : b', '#?:#?', 'Ratio'),
          k('×', '\\times', 'Times'),
          k('÷', '\\div', 'Divide'),
          k('±', '\\pm', 'Plus or minus'),
          k('≈', '\\approx', 'Approximately'),
          k('✓', '\\checkmark', 'Tick'),
          k('a/b', '\\frac{#@}{#?}', 'Fraction'),
          k('x̄', '\\bar{#@}', 'Mean'),
          k('Σ', '\\sum', 'Sum'),
        ],
      },
      {
        name: 'Geography & time',
        keys: [
          k('°', '^{\\circ}', 'Degrees'),
          k('′', '^{\\prime}', 'Minutes (angle)'),
          k('″', '^{\\prime\\prime}', 'Seconds (angle)'),
          k('°N', '^{\\circ}' + t('N'), 'Degrees north'),
          k('°S', '^{\\circ}' + t('S'), 'Degrees south'),
          k('°E', '^{\\circ}' + t('E'), 'Degrees east'),
          k('°W', '^{\\circ}' + t('W'), 'Degrees west'),
          k('km²', t('km') + '^2', 'Square kilometres'),
          k('mm', t('mm'), 'Millimetres (rainfall)'),
          k('1 : n', '1:#?', 'Map scale'),
        ],
      },
    ],
    formulas: [
      k(
        'Profit %',
        '\\frac{' + t('Profit') + '}{' + t('Cost price') + '}\\times100\\%',
        'Profit percentage',
      ),
      k('Simple interest', 'I=\\frac{PRT}{100}', 'Simple interest'),
      k(
        'Compound amount',
        'A=P\\left(1+\\frac{r}{100}\\right)^n',
        'Compound interest',
      ),
      k(
        'Population density',
        t('Density') + '=\\frac{' + t('Population') + '}{' + t('Area') + '}',
        'Population density',
      ),
      k('Scale 1 : 50 000', '1:50\\,000', 'Map scale'),
    ],
  },
}

const MODES: Array<[Mode, string, typeof Sigma]> = [
  ['math', 'Maths', Sigma],
  ['phys', 'Physics', Atom],
  ['chem', 'Chemistry', FlaskConical],
  ['bio', 'Biology & science', Leaf],
  ['more', 'Other subjects', Sparkles],
]

const CHEM_KEYS: Array<{ label: string; ins: string; title: string }> = [
  { label: '→', ins: ' -> ', title: 'Reaction arrow' },
  { label: '⇌', ins: ' <=> ', title: 'Reversible reaction' },
  { label: '→ heat', ins: ' ->[\\Delta] ', title: 'Arrow with heat (Δ)' },
  {
    label: '→ text',
    ins: ' ->[catalyst] ',
    title: 'Arrow with words on top (edit "catalyst")',
  },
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
  {
    label: '¹⁴₆C',
    ins: '^{14}_{6}C',
    title: 'Isotope (mass and atomic number)',
  },
]
const CHEM_EXAMPLES = [
  '2H2 + O2 -> 2H2O',
  'CaCO3 ->[\\Delta] CaO + CO2 ^',
  'N2 + 3H2 <=> 2NH3',
  'Ag+ + Cl- -> AgCl v',
  'CuSO4*5H2O',
]

function tex(src: string, display = false) {
  try {
    return katex.renderToString(src, {
      throwOnError: false,
      displayMode: display,
      strict: 'ignore',
    })
  } catch {
    return ''
  }
}

/** Put text into an input/textarea at the cursor (or over the selection) and tell React. */
function insertInto(
  el: Field | null,
  value: string,
  snippet: string,
  range: [number, number] | null,
  onChange: (v: string) => void,
) {
  const [a, b] =
    range ??
    (el
      ? [el.selectionStart ?? value.length, el.selectionEnd ?? value.length]
      : [value.length, value.length])
  const before = value.slice(0, a)
  const after = value.slice(b)
  const pad = (s: string, side: 'l' | 'r') =>
    side === 'l'
      ? s && !/\s$/.test(s)
        ? ' '
        : ''
      : s && !/^\s/.test(s)
        ? ' '
        : ''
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
  onDiagram,
}: {
  /** The box the equation goes into. */
  target: React.RefObject<Field | null>
  value: string
  onChange: (v: string) => void
  size?: 'sm' | 'icon'
  className?: string
  /** Offer "Add a diagram" in the editor's menu. */
  onDiagram?: () => void
}) {
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<Mode>('math')
  const [initial, setInitial] = useState('')
  const [range, setRange] = useState<[number, number] | null>(null)

  const start = () => {
    // Editing: if an equation is selected (or the cursor is inside one), open it.
    const el = target.current
    let r: [number, number] | null = el
      ? [el.selectionStart ?? value.length, el.selectionEnd ?? value.length]
      : null
    let init = ''
    let m: Mode = mode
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
          m = ce ? 'chem' : mode === 'chem' ? 'math' : mode
          break
        }
      }
      if (!init)
        r = el
          ? [el.selectionStart ?? value.length, el.selectionEnd ?? value.length]
          : null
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
        className={cn(
          size === 'icon' ? 'h-8 w-8 shrink-0' : 'h-7 gap-1 px-2 text-xs',
          className,
        )}
        onMouseDown={(e) => e.preventDefault()}
        onClick={start}
        title={tr('Add an equation or symbols (maths, physics, chemistry, biology…)')}
      >
        <Sigma className="h-3.5 w-3.5" />
        {size !== 'icon' && tr('Equation')}
      </Button>
      {open && (
        <EquationDialog
          mode={mode}
          setMode={setMode}
          initial={initial}
          onClose={() => setOpen(false)}
          onDiagram={
            onDiagram
              ? () => {
                  setOpen(false)
                  onDiagram()
                }
              : undefined
          }
          onInsert={(snippet) => {
            insertInto(target.current, value, snippet, range, onChange)
            setOpen(false)
          }}
        />
      )}
    </>
  )
}

/** Whether MathLive's on-screen keyboard is up, and how tall it is (once MathLive has loaded). */
function useMathKeyboard(ready: boolean) {
  const [state, setState] = useState<{ visible: boolean; height: number }>({
    visible: false,
    height: 0,
  })
  useEffect(() => {
    const kb = (window as any).mathVirtualKeyboard
    if (!ready || !kb) return
    const update = () => {
      const visible = !!kb.visible
      const height = kb.boundingRect?.height || (visible ? 300 : 0)
      setState((s) =>
        s.visible === visible && s.height === height ? s : { visible, height },
      )
    }
    kb.addEventListener('geometrychange', update)
    kb.addEventListener('virtual-keyboard-toggle', update)
    update()
    return () => {
      kb.removeEventListener('geometrychange', update)
      kb.removeEventListener('virtual-keyboard-toggle', update)
    }
  }, [ready])
  return state
}

/** A floating "Close keyboard" button while the on-screen maths keyboard is up. */
function KeyboardCloser({
  visible,
  height,
}: {
  visible: boolean
  height: number
}) {
  if (!visible) return null
  return createPortal(
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => (window as any).mathVirtualKeyboard?.hide?.()}
      style={{
        position: 'fixed',
        right: 12,
        bottom: height + 8,
        zIndex: 2147483647,
        pointerEvents: 'auto',
      }}
      className="inline-flex items-center gap-1.5 rounded-full border bg-background px-3 py-1.5 text-sm font-medium shadow-lg"
    >
      <X className="h-4 w-4" />{' '}{tr('Close keyboard')}
    </button>,
    document.body,
  )
}

function EquationDialog({
  mode,
  setMode,
  initial,
  onClose,
  onInsert,
  onDiagram,
}: {
  mode: Mode
  setMode: (m: Mode) => void
  initial: string
  onClose: () => void
  onInsert: (snippet: string) => void
  onDiagram?: () => void
}) {
  const host = useRef<HTMLDivElement>(null)
  const field = useRef<any>(null)
  const [loading, setLoading] = useState(true)
  const [mathValue, setMathValue] = useState(mode !== 'chem' ? initial : '')
  const [chem, setChem] = useState(mode === 'chem' ? initial : '')
  const chemRef = useRef<HTMLInputElement>(null)
  const [group, setGroup] = useState(0)
  const visual = mode !== 'chem'
  const subject = mode === 'chem' ? null : SUBJECTS[mode]
  const groups = subject?.groups ?? []
  const keys = groups[Math.min(group, groups.length - 1)]?.keys ?? []
  const diagramRef = useRef(onDiagram)
  diagramRef.current = onDiagram
  const kbd = useMathKeyboard(visual && !loading)

  // The visual editor loads only when needed (it's big).
  useEffect(() => {
    if (!visual) return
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
      mf.style.cssText =
        'display:block;width:100%;font-size:1.4rem;padding:10px 12px;border:1px solid hsl(var(--border, 214 32% 91%));border-radius:10px;min-height:60px'
      mf.addEventListener('input', () => setMathValue(mf.value))
      // A shorter right-click menu (once it's on the page): what teachers use, a diagram, and a way out.
      mf.addEventListener(
        'mount',
        () => {
          try {
            const keep = new Set([
              'insert-matrix',
              'insert',
              'mode',
              'cut',
              'copy',
              'paste',
              'select-all',
            ])
            const base = mf.menuItems.filter((i: any) => keep.has(i.id))
            mf.menuItems = [
              ...(diagramRef.current
                ? [
                    {
                      id: 'schola-diagram',
                      label: 'Add a diagram…',
                      onMenuSelect: () => diagramRef.current?.(),
                    },
                    { type: 'divider' as const },
                  ]
                : []),
              ...base,
              { type: 'divider' as const },
              {
                id: 'schola-close',
                label: 'Close menu',
                onMenuSelect: () => undefined,
              },
            ]
          } catch {
            // Keep MathLive's own menu.
          }
        },
        { once: true },
      )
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
  }, [visual])

  const insertMath = (s: string) => {
    const mf = field.current
    if (!mf) return
    mf.insert(s, { selectionMode: 'placeholder', format: 'latex' })
    mf.focus()
    setMathValue(mf.value)
  }
  const insertChem = (s: string) => {
    const el = chemRef.current
    const a = el?.selectionStart ?? chem.length
    const b = el?.selectionEnd ?? chem.length
    const next = chem.slice(0, a) + s + chem.slice(b)
    setChem(next)
    requestAnimationFrame(() => {
      el?.focus()
      el?.setSelectionRange(a + s.length, a + s.length)
    })
  }

  const ready = visual ? mathValue.trim() : chem.trim()
  const done = () => {
    if (!ready) return
    onInsert(visual ? `$${mathValue.trim()}$` : `$\\ce{${chem.trim()}}$`)
  }
  const keyClass =
    'h-9 min-w-0 rounded-md border bg-background px-1.5 text-sm hover:bg-muted active:bg-muted'

  return (
    // Not modal: the on-screen keyboard sits outside the window and must stay clickable.
    <Dialog open modal={false} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        className={cn(
          'max-w-[min(42rem,calc(100vw-1rem))] gap-3 p-3 shadow-2xl sm:max-w-2xl sm:p-6',
          kbd.visible && 'top-2 translate-y-0',
        )}
        // With the keyboard up, sit above it (and scroll) so Insert stays in reach.
        style={
          kbd.visible
            ? { maxHeight: `calc(100dvh - ${kbd.height + 16}px)` }
            : undefined
        }
        onInteractOutside={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>{tr('Add an equation or symbols')}</DialogTitle>
          <DialogDescription className="hidden sm:block">
            {tr('Students see it exactly like this, online, at the Exam Centre and on printed papers.')}
          </DialogDescription>
        </DialogHeader>

        {/* Subjects */}
        <div className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
          {MODES.map(([m, label, Icon]) => (
            <button
              key={m}
              type="button"
              onClick={() => {
                setMode(m)
                setGroup(0)
              }}
              className={cn(
                'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs sm:text-sm',
                mode === m
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'bg-background text-muted-foreground hover:bg-muted',
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>

        {visual ? (
          <div className="space-y-2.5">
            <div ref={host} />
            {loading && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />{' '}{tr('Loading the equation editor...')}
              </div>
            )}

            {/* One small set of symbols at a time (tidy on phones). */}
            <div className="-mx-1 flex gap-1 overflow-x-auto px-1">
              {groups.map((g, i) => (
                <button
                  key={g.name}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setGroup(i)}
                  className={cn(
                    'shrink-0 rounded-md px-2.5 py-1 text-xs',
                    i === group
                      ? 'bg-primary/10 font-semibold text-primary'
                      : 'text-muted-foreground hover:bg-muted',
                  )}
                >
                  {g.name}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-6 gap-1 sm:grid-cols-9">
              {keys.map((key) => (
                <button
                  key={key.title + key.label}
                  type="button"
                  title={key.title}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => insertMath(key.tex)}
                  className={keyClass}
                >
                  <span className="block truncate">{key.label}</span>
                </button>
              ))}
            </div>

            {subject && subject.formulas.length > 0 && (
              <div className="space-y-1">
                <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  {tr('Ready-made')}
                </div>
                <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
                  {subject.formulas.map((f) => (
                    <button
                      key={f.label}
                      type="button"
                      title={f.title}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => insertMath(f.tex)}
                      className="shrink-0 rounded-md border bg-background px-2 py-1 text-sm hover:bg-muted"
                      dangerouslySetInnerHTML={{ __html: tex(f.tex) }}
                    />
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <span className="hidden sm:inline">
                {tr('Type normally: / makes a fraction, ^ a power, _ a subscript. Arrow keys move between boxes.')}
              </span>
              <div className="flex gap-1">
                {onDiagram && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 gap-1 text-xs"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={onDiagram}
                  >
                    <Shapes className="h-3.5 w-3.5" />{' '}{tr('Diagram')}
                  </Button>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 gap-1 text-xs"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    const kb = (window as any).mathVirtualKeyboard
                    if (kb?.visible) kb.hide()
                    else {
                      field.current?.focus()
                      kb?.show?.()
                    }
                  }}
                >
                  <Keyboard className="h-3.5 w-3.5" />{' '}{tr('Keyboard')}
                </Button>
              </div>
            </div>
            <KeyboardCloser visible={kbd.visible} height={kbd.height} />
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-5 gap-1 sm:grid-cols-8">
              {CHEM_KEYS.map((key) => (
                <button
                  key={key.title}
                  type="button"
                  title={key.title}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => insertChem(key.ins)}
                  className={keyClass}
                >
                  <span className="block truncate">{key.label}</span>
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
            <div
              className="min-h-14 overflow-x-auto rounded-lg border bg-muted/30 p-3 text-xl"
              dangerouslySetInnerHTML={{
                __html: chem.trim() ? tex(`\\ce{${chem}}`, true) : '',
              }}
            />
            <div className="text-xs text-muted-foreground">
              {tr('Type formulas as normal: numbers become small by themselves (H2O → H₂O). Charges: Fe^3+, SO4^2-. Try:')}
              {CHEM_EXAMPLES.map((x) => (
                <button
                  key={x}
                  type="button"
                  className="me-2 font-mono text-primary hover:underline"
                  onClick={() => setChem(x)}
                >
                  {x}
                </button>
              ))}
            </div>
          </div>
        )}

        <DialogFooter className="flex-row justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            {tr('Cancel')}
          </Button>
          <Button type="button" onClick={done} disabled={!ready}>
            {initial ? 'Update' : 'Insert'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/**
 * A question/option box with an "Equation" button and, when it has equations or a
 * table, a preview of how students will see it. With `onAddDiagram`, a "Diagram"
 * button adds a drawn diagram to the question as a picture.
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
  onAddDiagram,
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
  /** Save a drawn diagram (a PNG) on the question. */
  onAddDiagram?: (file: File) => Promise<void>
}) {
  const ref = useRef<HTMLInputElement & HTMLTextAreaElement>(null)
  const [diagram, setDiagram] = useState(false)
  const showDiagram = !readOnly && !!onAddDiagram
  return (
    <div className="min-w-0 flex-1 space-y-1">
      <div
        className={cn(
          'flex gap-1.5',
          multiline ? 'items-start' : 'items-center',
        )}
      >
        {multiline ? (
          <Textarea
            ref={ref}
            rows={rows}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            readOnly={readOnly}
            className={className}
            placeholder={placeholder}
            maxLength={maxLength}
          />
        ) : (
          <Input
            ref={ref}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            readOnly={readOnly}
            className={className}
            placeholder={placeholder}
            maxLength={maxLength}
          />
        )}
        {!readOnly && (
          <div
            className={cn(
              'flex shrink-0 gap-1',
              multiline && !compact ? 'mt-1 flex-col' : '',
            )}
          >
            <EquationButton
              target={ref}
              value={value}
              onChange={onChange}
              size={compact ? 'icon' : 'sm'}
              onDiagram={showDiagram ? () => setDiagram(true) : undefined}
            />
            {showDiagram && (
              <Button
                type="button"
                variant="outline"
                size={compact ? 'icon' : 'sm'}
                className={compact ? 'h-8 w-8' : 'h-7 gap-1 px-2 text-xs'}
                onClick={() => setDiagram(true)}
                title={tr('Add a diagram (shapes, graphs, circuits, apparatus…)')}
              >
                <Shapes className="h-3.5 w-3.5" />
                {!compact && tr('Diagram')}
              </Button>
            )}
          </div>
        )}
      </div>
      {hasMath(value) && (
        <div className="rounded-md border border-dashed bg-muted/20 px-3 py-2 text-sm">
          <span className="mb-1 block text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
            {tr('Students see')}
          </span>
          <MathText text={value} />
        </div>
      )}
      {diagram && onAddDiagram && (
        <DiagramDialog onClose={() => setDiagram(false)} onAdd={onAddDiagram} />
      )}
    </div>
  )
}
