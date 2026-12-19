import { useEffect, useState } from 'react'
import { AlertTriangle, Loader2, Plus, RotateCcw, Save, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { confirmDialog } from '@/components/ui/confirm-dialog'
import { api } from '@/lib/api'
import { cn } from '@/lib/utils'
import { useRules, useTertiaryAction } from './api'
import type { RulesExample, RulesResponse, TertiaryRules } from './api'

import { tr } from '@/lib/i18n'

const POLICIES: Array<{ value: TertiaryRules['carryover']['policy']; label: string; help: string }> = [
  { value: 'ALL_ATTEMPTS', label: 'Count every attempt', help: 'The failed F stays in the CGPA and the retake is added on top, so a carry-over pulls the CGPA down even after it is passed. This is the usual NUC / NBTE practice.' },
  { value: 'LATEST_ONLY', label: 'Latest attempt replaces', help: 'Once the course is retaken, only the newest result counts; the F drops out of the CGPA.' },
  { value: 'BEST_ONLY', label: 'Best attempt counts', help: 'Only the best result for each course counts in the CGPA.' },
]

/** Grading scale, carry-over policy, probation and credit-unit limits, with a live worked example. */
export function RulesPanel() {
  const { data, isLoading } = useRules()
  if (isLoading || !data)
    return (
      <div className="flex justify-center p-16">
        <Loader2 className="size-7 animate-spin text-primary" />
      </div>
    )
  return <RulesEditor key={JSON.stringify(data.rules)} data={data} />
}

function RulesEditor({ data }: { data: RulesResponse }) {
  const [rules, setRules] = useState<TertiaryRules>(data.rules)
  const [example, setExample] = useState<RulesExample | null>(data.example)
  const [problems, setProblems] = useState<Array<string>>([])
  const [checking, setChecking] = useState(false)
  const dirty = JSON.stringify(rules) !== JSON.stringify(data.rules)
  const save = useTertiaryAction<TertiaryRules>('put', () => '/rules', { success: 'Grading rules saved', error: 'Could not save the rules' })

  // Re-run the example student whenever the rules change (debounced).
  useEffect(() => {
    if (!dirty) {
      setExample(data.example)
      setProblems([])
      return
    }
    setChecking(true)
    const t = setTimeout(() => {
      api
        .post('/school/tertiary/rules/preview', rules)
        .then((r) => {
          const d = (r.data as { data: { problems: Array<{ message: string }>; example: RulesExample | null } }).data
          setProblems(d.problems.map((p) => p.message))
          setExample(d.example)
        })
        .catch(() => setProblems(['Could not check these rules']))
        .finally(() => setChecking(false))
    }, 400)
    return () => clearTimeout(t)
  }, [rules, dirty, data.example])

  const patch = (p: Partial<TertiaryRules>) => setRules((r) => ({ ...r, ...p, preset: 'CUSTOM' }))
  const num = (v: string) => (v === '' ? 0 : Number(v))

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="min-w-0 space-y-4">
        <Section title={tr('Start from a preset')} hint={tr('Pick the regulator\'s standard scale, then adjust anything your senate or academic board does differently.')}>
          <div className="flex flex-wrap gap-2">
            {data.presets.map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() =>
                  void (dirty ? confirmDialog({ title: `Use the ${p.key} preset?`, description: 'Your unsaved changes will be replaced.', confirmText: 'Use preset' }) : Promise.resolve(true)).then((ok) => {
                    if (ok) setRules(p.rules)
                  })
                }
                className={cn('rounded-xl border px-3 py-2 text-start text-sm transition-colors hover:bg-muted', rules.preset === p.key && 'border-primary bg-primary/5')}
              >
                <div className="font-semibold">{p.key}</div>
                <div className="text-xs text-muted-foreground">{p.label}</div>
              </button>
            ))}
            {rules.preset === 'CUSTOM' && <span className="self-center rounded-full bg-amber-500/15 px-2.5 py-1 text-xs font-medium text-amber-700 dark:text-amber-300">{tr('Custom')}</span>}
          </div>
        </Section>

        <Section title={tr('Grade bands')} hint={tr('Scores are out of 100. Points are on a {{scale}}-point scale. The lowest band must be a fail (0 points).', { scale: rules.scale })}>
          <div className="flex items-center gap-2 pb-2">
            <Label className="text-xs">{tr('Scale')}</Label>
            <Input type="number" step="0.5" min={1} max={10} className="h-8 w-20" value={rules.scale} onChange={(e) => patch({ scale: num(e.target.value) })} />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-75 text-sm">
              <thead className="text-start text-xs text-muted-foreground">
                <tr>
                  <th className="pb-1.5 font-medium">{tr('Grade')}</th>
                  <th className="pb-1.5 font-medium">{tr('From')}</th>
                  <th className="pb-1.5 font-medium">{tr('To')}</th>
                  <th className="pb-1.5 font-medium">{tr('Point')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rules.bands.map((b, i) => {
                  const set = (k: keyof typeof b, v: string) => patch({ bands: rules.bands.map((x, j) => (j === i ? { ...x, [k]: k === 'grade' ? v.toUpperCase() : num(v) } : x)) })
                  return (
                    <tr key={i}>
                      <td className="py-1 pe-2">
                        <Input className="h-8 w-14 font-semibold" value={b.grade} maxLength={3} onChange={(e) => set('grade', e.target.value)} />
                      </td>
                      <td className="py-1 pe-2">
                        <Input type="number" className="h-8 w-full min-w-14 max-w-28" value={b.min} onChange={(e) => set('min', e.target.value)} />
                      </td>
                      <td className="py-1 pe-2">
                        <Input type="number" className="h-8 w-full min-w-14 max-w-28" value={b.max} onChange={(e) => set('max', e.target.value)} />
                      </td>
                      <td className="py-1 pe-2">
                        <Input type="number" step="0.05" className="h-8 w-full min-w-14 max-w-28" value={b.point} onChange={(e) => set('point', e.target.value)} />
                      </td>
                      <td className="py-1">
                        <button type="button" onClick={() => patch({ bands: rules.bands.filter((_, j) => j !== i) })} className="rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-destructive" aria-label={tr('Remove band')}>
                          <Trash2 className="size-4" />
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <Button size="sm" variant="ghost" className="mt-1 gap-1" onClick={() => patch({ bands: [...rules.bands, { grade: '', min: 0, max: 0, point: 0 }] })}>
            <Plus className="size-3.5" />{' '}{tr('Add band')}
          </Button>
        </Section>

        <Section title={tr('Carry-overs')} hint={tr('A failed course must be registered again the next time it is offered, before any new course, until it is passed.')}>
          <div className="grid gap-2">
            {POLICIES.map((p) => (
              <label key={p.value} className={cn('flex cursor-pointer gap-3 rounded-xl border p-3 transition-colors hover:bg-muted/40', rules.carryover.policy === p.value && 'border-primary bg-primary/5')}>
                <input type="radio" name="policy" className="mt-1 accent-primary" checked={rules.carryover.policy === p.value} onChange={() => patch({ carryover: { ...rules.carryover, policy: p.value } })} />
                <span>
                  <span className="block text-sm font-medium">{p.label}</span>
                  <span className="block text-xs text-muted-foreground">{p.help}</span>
                </span>
              </label>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                className="accent-primary"
                checked={rules.carryover.retakeMaxPoint !== null}
                onChange={(e) => patch({ carryover: { ...rules.carryover, retakeMaxPoint: e.target.checked ? Math.min(2, rules.scale) : null } })}
              />
              {tr('Cap the grade point of a retaken course at')}
            </label>
            <Input
              type="number"
              step="0.25"
              className="h-8 w-20"
              disabled={rules.carryover.retakeMaxPoint === null}
              value={rules.carryover.retakeMaxPoint ?? ''}
              onChange={(e) => patch({ carryover: { ...rules.carryover, retakeMaxPoint: num(e.target.value) } })}
            />
            <span className="text-xs text-muted-foreground">{tr('(e.g. a retake can earn at most a C)')}</span>
          </div>
        </Section>

        <Section title={tr('Class of degree / diploma')} hint={tr('The minimum final CGPA for each class, highest first. Students with outstanding carry-overs are not classified.')}>
          <div className="space-y-1.5">
            {rules.classes.map((c, i) => (
              <div key={i} className="flex items-center gap-2">
                <Input className="h-8 min-w-0 flex-1" value={c.name} onChange={(e) => patch({ classes: rules.classes.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })} />
                <span className="text-xs text-muted-foreground">from</span>
                <Input type="number" step="0.01" className="h-8 w-16 shrink-0" value={c.minCgpa} onChange={(e) => patch({ classes: rules.classes.map((x, j) => (j === i ? { ...x, minCgpa: num(e.target.value) } : x)) })} />
                <button type="button" onClick={() => patch({ classes: rules.classes.filter((_, j) => j !== i) })} className="rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-destructive" aria-label={tr('Remove class')}>
                  <Trash2 className="size-4" />
                </button>
              </div>
            ))}
          </div>
          <Button size="sm" variant="ghost" className="mt-1 gap-1" onClick={() => patch({ classes: [...rules.classes, { name: '', minCgpa: 0 }] })}>
            <Plus className="size-3.5" />{' '}{tr('Add class')}
          </Button>
        </Section>

        <Section title={tr('Probation, load and rounding')}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={tr('Probation when session CGPA is below')}>
              <Input type="number" step="0.01" value={rules.probation.cgpaBelow} onChange={(e) => patch({ probation: { ...rules.probation, cgpaBelow: num(e.target.value) } })} />
            </Field>
            <Field label={tr('Advise withdrawal after sessions on probation')}>
              <Input type="number" min={1} max={5} value={rules.probation.withdrawAfter} onChange={(e) => patch({ probation: { ...rules.probation, withdrawAfter: num(e.target.value) } })} />
            </Field>
            <Field label={tr('Minimum credit units per semester')}>
              <Input type="number" value={rules.creditUnits.minPerSemester} onChange={(e) => patch({ creditUnits: { ...rules.creditUnits, minPerSemester: num(e.target.value) } })} />
            </Field>
            <Field label={tr('Maximum credit units per semester (carry-overs included)')}>
              <Input type="number" value={rules.creditUnits.maxPerSemester} onChange={(e) => patch({ creditUnits: { ...rules.creditUnits, maxPerSemester: num(e.target.value) } })} />
            </Field>
          </div>
          <div className="mt-3 flex flex-wrap gap-2 text-sm">
            {(
              [
                ['TRUNCATE', 'Cut to 2 decimals (3.496 → 3.49)'],
                ['ROUND', 'Round to 2 decimals (3.496 → 3.50)'],
              ] as const
            ).map(([v, l]) => (
              <button key={v} type="button" onClick={() => patch({ decimals: v })} className={cn('rounded-lg border px-3 py-1.5 text-xs', rules.decimals === v ? 'border-primary bg-primary/5 font-medium' : 'text-muted-foreground hover:bg-muted')}>
                {l}
              </button>
            ))}
          </div>
        </Section>
      </div>

      <aside className="min-w-0 space-y-3 lg:sticky lg:top-4 lg:self-start">
        <div className="flex gap-2">
          <Button className="flex-1 gap-1.5" disabled={!dirty || problems.length > 0 || save.isPending} onClick={() => save.mutate(rules)}>
            {save.isPending ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />} {dirty ? 'Save rules' : data.saved ? 'Saved' : 'Using the preset'}
          </Button>
          {dirty && (
            <Button variant="outline" size="icon" onClick={() => setRules(data.rules)} aria-label={tr('Undo changes')}>
              <RotateCcw className="size-4" />
            </Button>
          )}
        </div>
        {problems.length > 0 && (
          <div className="space-y-1 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">
            {problems.map((p) => (
              <p key={p} className="flex gap-1.5">
                <AlertTriangle className="mt-px size-3.5 shrink-0" /> {p}
              </p>
            ))}
          </div>
        )}
        <ExampleCard example={example} checking={checking} />
      </aside>
    </div>
  )
}

function ExampleCard({ example, checking }: { example: RulesExample | null; checking: boolean }) {
  return (
    <div className={cn('rounded-2xl border bg-card p-4 transition-opacity', checking && 'opacity-60')}>
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">{tr('Worked example')}</h3>
        {checking && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
      </div>
      <p className="mt-0.5 text-xs text-muted-foreground">{tr('A sample student who fails MTH 101, carries it over and passes it the next year.')}</p>
      {!example ? (
        <p className="py-6 text-center text-xs text-muted-foreground">{tr('Fix the problems above to see the example.')}</p>
      ) : (
        <div className="mt-3 space-y-3">
          {example.semesters.map((s) => (
            <div key={s.label} className="rounded-xl border">
              <div className="flex flex-wrap items-center justify-between gap-x-2 border-b bg-muted/30 px-3 py-1.5 text-xs">
                <span className="font-medium">{s.label}</span>
                <span className="tabular-nums text-muted-foreground">
                  {tr('GPA')}{' '}<b className="text-foreground">{s.gpa?.toFixed(2) ?? '—'}</b>{' '}{tr('· CGPA')}{' '}<b className="text-foreground">{s.cgpa?.toFixed(2) ?? '—'}</b>
                </span>
              </div>
              <div className="divide-y text-xs">
                {s.courses.map((c) => (
                  <div key={c.code} className={cn('flex items-center gap-2 px-3 py-1', !c.countsInCgpa && 'text-muted-foreground line-through decoration-muted-foreground/50')}>
                    <span className="w-16 font-mono">{c.code}</span>
                    <span className="w-6 text-muted-foreground">{c.creditUnits}u</span>
                    <span className="w-8 tabular-nums">{c.score ?? '—'}</span>
                    <span className={cn('w-6 font-semibold', c.grade === 'F' && 'text-destructive')}>{c.grade}</span>
                    <span className="flex-1 text-end">
                      {c.retake && <span className="rounded bg-amber-500/15 px-1 text-[10px] text-amber-700 no-underline dark:text-amber-300">{tr('retake{{value}}', { value: c.capped ? tr(', capped') : '' })}</span>}
                    </span>
                  </div>
                ))}
              </div>
              {s.outstanding.length > 0 && <p className="border-t px-3 py-1 text-[11px] text-destructive">{tr('Carry-over: {{join}}', { join: s.outstanding.join(', ') })}</p>}
            </div>
          ))}
          <div className="rounded-xl bg-primary/5 p-3 text-sm">
            {tr('Final CGPA')}{' '}<b>{example.degree.cgpa?.toFixed(2) ?? '—'}</b>
            {example.degree.className ? (
              <>
                {' '}
                · <b>{example.degree.className}</b>
              </>
            ) : (
              example.degree.reason && <span className="block text-xs text-muted-foreground">{example.degree.reason}</span>
            )}
          </div>
          <p className="text-[11px] text-muted-foreground">{tr('Struck-through results don\'t count in the CGPA under this carry-over policy.')}</p>
        </div>
      )}
    </div>
  )
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border bg-card p-4">
      <h3 className="text-sm font-semibold">{title}</h3>
      {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
      <div className="mt-3">{children}</div>
    </section>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs">{label}</Label>
      {children}
    </div>
  )
}
