import { useEffect, useState } from 'react'
import { Loader2, RefreshCw, Sparkles } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { confirmDialog } from '@/components/ui/confirm-dialog'
import { useGenerateTimetableMutation } from '@/hooks/queries/timetable.queries'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'
import type { GenerateTimetableResponse, GeneratedDraft, WeekDay } from '@/hooks/api/timetable.api'

import { tr } from '@/lib/i18n'

interface AutoGeneratorDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  branchId: string
  currentClassId?: string
  currentClassName?: string
  classes: Array<{ id: string; name: string }>
  onGenerated: () => void
}

/**
 * Build the timetable from the subjects each teacher has been given. Each run is
 * a different option; look through them, then use the one you like. Periods
 * nothing fits in stay free. Locked lessons stay where they are.
 */
export function AutoGeneratorDialog({
  open,
  onOpenChange,
  branchId,
  currentClassId,
  currentClassName,
  classes,
  onGenerated,
}: AutoGeneratorDialogProps) {
  const [scope, setScope] = useState<'CURRENT' | 'ALL'>(currentClassId ? 'CURRENT' : 'ALL')
  const [preferMorningCore, setPreferMorningCore] = useState(true)
  const [spreadDays, setSpreadDays] = useState(true)
  const [allowDouble, setAllowDouble] = useState(true)
  const [option, setOption] = useState<GenerateTimetableResponse | null>(null)
  const [optionNo, setOptionNo] = useState(0)

  const generate = useGenerateTimetableMutation()

  // A new scope or rule means earlier options no longer apply.
  useEffect(() => {
    setOption(null)
    setOptionNo(0)
  }, [scope, preferMorningCore, spreadDays, allowDouble, branchId])
  useEffect(() => {
    if (open) setScope(currentClassId ? 'CURRENT' : 'ALL')
  }, [open, currentClassId])

  const targetClassIds = scope === 'CURRENT' && currentClassId ? [currentClassId] : classes.map((c) => c.id)
  const rules = {
    branchId,
    classIds: targetClassIds,
    preferMorningCoreSubjects: preferMorningCore,
    spreadSubjectsAcrossDays: spreadDays,
    respectDoublePeriods: allowDouble,
    clearExistingUnlocked: true,
  }

  const makeOption = () => {
    if (!branchId) return
    generate.mutate(
      { ...rules, commit: false },
      {
        onSuccess: (data) => {
          setOption(data)
          setOptionNo((n) => n + 1)
        },
        onError: (err: any) => toast.error(err?.message || tr('Could not generate the timetable')),
      },
    )
  }

  const applyOption = async () => {
    if (!option) return
    const ok = await confirmDialog({
      title: tr('Use this timetable?'),
      description:
        scope === 'CURRENT'
          ? tr('{{name}}’s current lessons are replaced by this option. Locked lessons stay.', { name: currentClassName ?? '' })
          : tr('The current lessons of all {{n}} classes are replaced by this option. Locked lessons stay.', { n: targetClassIds.length }),
      confirmText: tr('Use it'),
    })
    if (!ok) return
    generate.mutate(
      { ...rules, commit: true, seed: option.seed },
      {
        onSuccess: (data) => {
          toast.success(tr('Timetable saved: {{n}} lessons across {{c}} class(es).', { n: data.totalSlotsAllocated, c: data.statistics.totalClasses }))
          onGenerated()
          onOpenChange(false)
          setOption(null)
          setOptionNo(0)
        },
        onError: (err: any) => toast.error(err?.message || tr('Could not save the timetable')),
      },
    )
  }

  const previewing = generate.isPending && !generate.variables.commit
  const saving = generate.isPending && !!generate.variables.commit

  const rule = (checked: boolean, set: (v: boolean) => void, title: string, hint: string) => (
    <label className="flex cursor-pointer items-start gap-3 text-sm">
      <input type="checkbox" checked={checked} onChange={(e) => set(e.target.checked)} className="mt-0.5 size-4" />
      <div>
        <div className="font-medium">{title}</div>
        <div className="text-xs text-muted-foreground">{hint}</div>
      </div>
    </label>
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl">
            <Sparkles className="size-5 text-primary" />{' '}{tr('Generate the timetable')}
          </DialogTitle>
          <DialogDescription>
            {tr('Built from the subjects each teacher has been given in each class, with no teacher or class in two places at once. Each run gives a different option: look through them and use the one you like. Periods nothing fits in stay free.')}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5 py-1">
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              { key: 'CURRENT' as const, label: tr('This class'), hint: currentClassName || tr('Pick a class first'), disabled: !currentClassId },
              { key: 'ALL' as const, label: tr('All classes in the branch'), hint: tr('{{length}} classes', { length: classes.length }), disabled: false },
            ].map((s) => (
              <button
                key={s.key}
                type="button"
                onClick={() => setScope(s.key)}
                disabled={s.disabled}
                className={cn(
                  'flex flex-col items-start rounded-lg border p-3 text-start transition-all',
                  scope === s.key ? 'border-primary bg-primary/5 ring-2 ring-primary/20' : 'border-border hover:bg-muted/40',
                  s.disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer',
                )}
              >
                <span className="text-sm font-medium">{s.label}</span>
                <span className="text-xs text-muted-foreground">{s.hint}</span>
              </button>
            ))}
          </div>

          <details className="rounded-lg border bg-muted/20 p-3" open={!option}>
            <summary className="cursor-pointer text-sm font-semibold">{tr('Rules')}</summary>
            <div className="mt-3 space-y-2.5">
              {rule(preferMorningCore, setPreferMorningCore, tr('Core subjects in the morning'), tr('Maths, English and the sciences go in periods 1–4 where possible.'))}
              {rule(spreadDays, setSpreadDays, tr('Spread each subject across the week'), tr('Avoids the same subject twice in one day.'))}
              {rule(allowDouble, setAllowDouble, tr('Double periods for practicals'), tr('Subjects set to allow double periods get two periods together, never across a break.'))}
              <p className="text-xs text-muted-foreground">{tr('Locked lessons always stay where they are. Lessons per week come from each subject’s periods a week.')}</p>
            </div>
          </details>

          {option && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="rounded-full bg-primary/10 px-2.5 py-0.5 font-semibold text-primary">{tr('Option {{n}}', { n: optionNo })}</span>
                <span className="text-muted-foreground">
                  {tr('{{a}} of {{b}} lessons placed', { a: option.totalSlotsAllocated, b: option.totalSlotsNeeded })}
                </span>
                {option.conflictsCount > 0 && (
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-900 dark:bg-amber-950/50 dark:text-amber-100">
                    {tr('{{n}} couldn’t fit', { n: option.conflictsCount })}
                  </span>
                )}
              </div>
              {option.draft && <DraftView draft={option.draft} initialClassId={scope === 'CURRENT' ? currentClassId : undefined} />}
              {option.conflictsCount > 0 && (
                <details className="rounded-lg border border-amber-200 bg-amber-50/60 p-2 text-xs dark:border-amber-900 dark:bg-amber-950/20">
                  <summary className="cursor-pointer font-medium">{tr('Lessons that couldn’t fit ({{n}})', { n: option.conflictsCount })}</summary>
                  <ul className="mt-2 max-h-32 space-y-1 overflow-y-auto">
                    {option.conflicts.map((c, i) => (
                      <li key={i}>
                        {c.className} · {c.subjectName} ({c.staffName}){c.isDouble ? ` · ${tr('double')}` : ''}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 text-muted-foreground">{tr('Try another option, lower the periods a week, or free the teacher up.')}</p>
                </details>
              )}
            </div>
          )}
        </div>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button type="button" variant="outline" onClick={makeOption} disabled={generate.isPending || !targetClassIds.length}>
            {previewing ? <Loader2 className="size-4 animate-spin" /> : option ? <RefreshCw className="size-4" /> : <Sparkles className="size-4" />}
            {option ? tr('Generate another option') : tr('Generate an option')}
          </Button>
          {option && (
            <Button type="button" onClick={() => void applyOption()} disabled={generate.isPending}>
              {saving && <Loader2 className="size-4 animate-spin" />}
              {tr('Use this timetable')}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

const DAY_SHORT: Record<WeekDay, string> = { MONDAY: 'Mon', TUESDAY: 'Tue', WEDNESDAY: 'Wed', THURSDAY: 'Thu', FRIDAY: 'Fri', SATURDAY: 'Sat', SUNDAY: 'Sun' }

/** One class's week in a previewed option. */
function DraftView({ draft, initialClassId }: { draft: GeneratedDraft; initialClassId?: string }) {
  const [classId, setClassId] = useState(initialClassId && draft.classes.some((c) => c.id === initialClassId) ? initialClassId : draft.classes[0]?.id ?? '')
  const periodById = new Map(draft.periods.map((p) => [p.id, p]))
  const lessonAt = new Map(draft.lessons.filter((l) => l.classId === classId).map((l) => [`${l.day}_${l.periodId}`, l]))

  return (
    <div className="space-y-2">
      {draft.classes.length > 1 && (
        <div className="flex flex-wrap gap-1">
          {draft.classes.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setClassId(c.id)}
              className={cn('rounded-full border px-2.5 py-0.5 text-xs', c.id === classId ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-muted')}
            >
              {c.name}
            </button>
          ))}
        </div>
      )}
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full border-collapse text-xs">
          <tbody>
            {draft.days.map((day) => (
              <tr key={day} className="border-b last:border-b-0">
                <th className="sticky start-0 w-12 bg-muted/60 px-2 py-1.5 text-start font-semibold">{tr(DAY_SHORT[day])}</th>
                {(draft.dayPeriodIds[day] ?? []).map((pid) => {
                  const p = periodById.get(pid)
                  if (!p) return null
                  if (p.isBreak) {
                    return (
                      <td key={pid} className="w-6 bg-amber-50 px-0.5 text-center text-[9px] text-amber-800 dark:bg-amber-950/40 dark:text-amber-200" title={`${p.label} ${p.startTime}–${p.endTime}`}>
                        <span style={{ writingMode: 'vertical-rl' }}>{p.label.slice(0, 6)}</span>
                      </td>
                    )
                  }
                  const l = lessonAt.get(`${day}_${pid}`)
                  return (
                    <td key={pid} className="min-w-[6.5rem] border-s p-1 align-top" title={`${p.label} ${p.startTime}–${p.endTime}`}>
                      <div className="text-[10px] tabular-nums text-muted-foreground">{p.startTime}</div>
                      {l ? (
                        <div className={cn('rounded px-1 py-0.5', l.locked ? 'bg-muted' : 'bg-primary/10')}>
                          <div className="truncate font-medium">{l.subject}{l.locked ? ' 🔒' : ''}</div>
                          <div className="truncate text-[10px] text-muted-foreground">{l.teacher}</div>
                        </div>
                      ) : (
                        <div className="px-1 py-0.5 italic text-muted-foreground">{tr('Free')}</div>
                      )}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
