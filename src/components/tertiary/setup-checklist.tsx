import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { CheckCircle2, ChevronRight, Circle, Loader2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useCourses, useRules, useStructure } from './api'
import { useKitAction, useKitQuery } from './kit/shared'

import { tr } from '@/lib/i18n'

const B = '/school/tertiary' as const
const HIDE_KEY = 'tertiary-checklist-hidden'
type Tab = 'structure' | 'courses' | 'rules' | 'students'

const readHidden = () => {
  try {
    return localStorage.getItem(HIDE_KEY) === '1'
  } catch {
    return false
  }
}

/** First steps for a new university, polytechnic or college. Ticks itself off from real data. */
export function SetupChecklist() {
  const navigate = useNavigate()
  const [hidden, setHidden] = useState(readHidden)
  const { data: structure } = useStructure()
  const { data: courses } = useCourses({})
  const { data: rules } = useRules()
  const { data: settings } = useKitQuery<{ matricFormat: string; example: string; saved: boolean }>(B, '/students/settings')
  const { data: students } = useKitQuery<{ total: number }>(B, '/students', { status: '' })
  const keepRules = useKitAction<object>(B, 'put', () => '/rules', { success: 'Grading rules saved' })
  const keepFormat = useKitAction<object>(B, 'put', () => '/students/settings', { success: 'Matric number format saved' })

  if (!structure || !courses || !rules || !settings || !students) return null
  const programmes = structure.faculties.flatMap((f) => f.departments.flatMap((d) => d.programmes))
  const steps: Array<{ done: boolean; title: string; hint: string; tab: Tab; action?: { label: string; run: () => void; busy: boolean } }> = [
    { done: programmes.length > 0, title: 'Add faculties and programmes', hint: 'Faculties or schools, their departments, and the programmes each one runs (B.Sc., ND, HND, NCE…).', tab: 'structure' },
    { done: courses.courses.length > 0 && programmes.some((p) => p.curriculumCourses > 0), title: 'Add courses', hint: 'Your course catalogue with credit units, then each programme’s courses per level and semester.', tab: 'courses' },
    {
      done: rules.saved,
      title: 'Check the grading rules',
      hint: `Starting on the ${rules.rules.preset} preset (${rules.rules.scale}-point scale). Confirm it or adjust grades, classes and carry-over rules.`,
      tab: 'rules',
      action: { label: 'Keep the preset', run: () => keepRules.mutate(rules.rules), busy: keepRules.isPending },
    },
    {
      done: settings.saved,
      title: 'Set the matric number format',
      hint: `For students who don’t have a matric number yet, e.g. ${settings.example}. Existing matric numbers are kept as they are.`,
      tab: 'students',
      action: { label: "Keep this format", run: () => keepFormat.mutate({ matricFormat: settings.matricFormat }), busy: keepFormat.isPending },
    },
    { done: students.total > 0, title: 'Add or import students', hint: 'One at a time or from a spreadsheet, with their programme, level and matric number.', tab: 'students' },
  ]
  const done = steps.filter((s) => s.done).length
  if (hidden || done === steps.length) return null
  const next = steps.findIndex((s) => !s.done)

  return (
    <div className="rounded-2xl border border-primary/20 bg-primary/[0.03] p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">{tr('Get your institution ready')}</h2>
          <p className="text-xs text-muted-foreground">
            {tr('{{done}} of {{length}} done', { done: done, length: steps.length })}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            try {
              localStorage.setItem(HIDE_KEY, '1')
            } catch {
              /* private mode: hide for this visit only */
            }
            setHidden(true)
          }}
          className="rounded-md p-1 text-muted-foreground hover:bg-muted"
          aria-label={tr('Hide checklist')}
        >
          <X className="size-4" />
        </button>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${(done / steps.length) * 100}%` }} />
      </div>
      <ol className="mt-3 space-y-1">
        {steps.map((s, i) => (
          <li key={s.title} className={cn('flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl px-2 py-2', i === next && 'bg-background shadow-sm')}>
            {s.done ? <CheckCircle2 className="size-5 shrink-0 text-emerald-600" /> : <Circle className={cn('size-5 shrink-0', i === next ? 'text-primary' : 'text-muted-foreground/40')} />}
            <div className="min-w-0 flex-1 basis-48">
              <div className={cn('text-sm font-medium', s.done && 'text-muted-foreground line-through')}>{s.title}</div>
              {!s.done && <div className="text-xs text-muted-foreground">{s.hint}</div>}
            </div>
            {!s.done && (
              <div className="ms-8 flex gap-2 sm:ms-0">
                {s.action && (
                  <Button size="sm" variant="outline" disabled={s.action.busy} onClick={s.action.run}>
                    {s.action.busy && <Loader2 className="size-3.5 animate-spin" />} {s.action.label}
                  </Button>
                )}
                <Button size="sm" variant={i === next ? 'default' : 'ghost'} className="gap-1" onClick={() => void navigate({ to: '/dashboard/tertiary', search: { tab: s.tab } })}>
                  {i === next ? 'Start' : 'Open'} <ChevronRight className="size-3.5" />
                </Button>
              </div>
            )}
          </li>
        ))}
      </ol>
    </div>
  )
}
