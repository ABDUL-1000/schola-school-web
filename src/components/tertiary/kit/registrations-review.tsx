import { useState } from 'react'
import { AlertTriangle, CheckCheck, CheckCircle2, Loader2, RotateCcw, Search, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { alertDialog, confirmDialog, promptDialog } from '@/components/ui/confirm-dialog'
import { cn } from '@/lib/utils'
import { SemesterPicker } from './results-board'
import { REG_STYLE, fmtDate, levelLabel, useKitAction, useKitQuery } from './shared'
import type { Base, RegStatus, RegistrationDetail, RegistrationList } from './shared'

import { tr } from '@/lib/i18n'

/** Level advisers (their levels) and the school / exam officer (everyone): approve course registrations. */
export function RegistrationsReview({ base }: { base: Base }) {
  const [semesterId, setSemesterId] = useState('')
  const [status, setStatus] = useState<RegStatus | ''>('SUBMITTED')
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const { data, isLoading } = useKitQuery<RegistrationList>(base, '/registrations', { semesterId: semesterId || undefined, status: status || undefined, search: search.trim() || undefined })
  const approveAll = useKitAction<object, { approved: number; skipped: Array<string> }>(base, 'post', () => '/registrations/approve-all', {
    onDone: (r) =>
      void alertDialog({
        title: `${r.approved} registration${r.approved === 1 ? '' : 's'} approved`,
        description: r.skipped.length ? `Not approved (need attention): ${r.skipped.slice(0, 5).join('; ')}${r.skipped.length > 5 ? '…' : ''}` : undefined,
      }),
  })

  return (
    <div className="space-y-4">
      {data && data.advises.length > 0 && <p className="text-sm text-muted-foreground">{tr('You advise {{join}}.', { join: data.advises.join('; ') })}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <SemesterPicker base={base} value={semesterId} onChange={setSemesterId} />
        <div className="relative w-full sm:w-60">
          <Search className="pointer-events-none absolute start-2.5 top-2.5 size-4 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={tr('Name or matric no.')} className="ps-8" />
        </div>
        {(data?.counts.SUBMITTED ?? 0) > 0 && (
          <Button
            className="ms-auto gap-1.5"
            disabled={approveAll.isPending}
            onClick={() =>
              void confirmDialog({ title: 'Approve all submitted registrations?', description: 'Registrations with a problem (missing carry-over, too many units, prerequisite not passed) are left for you to check.', confirmText: 'Approve' }).then((ok) => {
                if (ok) approveAll.mutate({ semesterId: semesterId || undefined })
              })
            }
          >
            {approveAll.isPending ? <Loader2 className="size-4 animate-spin" /> : <CheckCheck className="size-4" />}{' '}{tr('Approve all that are fine')}
          </Button>
        )}
      </div>
      {data?.semester && (
        <div className="flex flex-wrap gap-2">
          {(['SUBMITTED', 'APPROVED', 'REJECTED', 'DRAFT'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatus(status === s ? '' : s)}
              className={cn('rounded-full border px-3 py-1 text-xs transition-colors', status === s ? 'border-primary bg-primary/10 font-medium text-primary' : 'text-muted-foreground hover:bg-muted')}
            >
              {REG_STYLE[s].label} · {data.counts[s] ?? 0}
            </button>
          ))}
          {!data.semester.registrationOpen && <span className="self-center text-xs text-muted-foreground">{tr('Registration is closed for this semester.')}</span>}
        </div>
      )}

      {isLoading ? (
        <div className="flex justify-center p-16">
          <Loader2 className="size-7 animate-spin text-primary" />
        </div>
      ) : !data?.semester ? (
        <p className="rounded-2xl border border-dashed p-10 text-center text-sm text-muted-foreground">{tr('There’s no current semester yet.')}</p>
      ) : !data.registrations.length ? (
        <p className="rounded-2xl border border-dashed p-10 text-center text-sm text-muted-foreground">{tr('No registrations here.')}</p>
      ) : (
        <div className="overflow-hidden rounded-2xl border bg-card">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-sm">
              <thead className="bg-muted/50 text-start text-xs text-muted-foreground">
                <tr>
                  <th className="p-3 font-medium">{tr('Student')}</th>
                  <th className="p-3 font-medium">{tr('Programme')}</th>
                  <th className="p-3 text-center font-medium">{tr('Courses')}</th>
                  <th className="p-3 text-center font-medium">{tr('Units')}</th>
                  <th className="p-3 font-medium">{tr('Status')}</th>
                </tr>
              </thead>
              <tbody>
                {data.registrations.map((r) => (
                  <tr key={r.id} className="cursor-pointer border-t hover:bg-muted/30" onClick={() => setOpen(r.id)}>
                    <td className="p-3">
                      <div className="font-medium">{r.name}</div>
                      <div className="font-mono text-xs text-muted-foreground">{r.matricNumber}</div>
                    </td>
                    <td className="p-3 text-xs">
                      {r.programme}
                      <div className="text-muted-foreground">{levelLabel(r.level)}</div>
                    </td>
                    <td className="p-3 text-center">
                      {r.courses}
                      {r.carryovers > 0 && <div className="text-[10px] font-medium text-amber-700 dark:text-amber-300">{tr('{{carryovers}} carry-over', { carryovers: r.carryovers })}</div>}
                    </td>
                    <td className="p-3 text-center tabular-nums">{r.totalUnits}</td>
                    <td className="p-3">
                      <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-semibold', REG_STYLE[r.status].cls)}>{REG_STYLE[r.status].label}</span>
                      {r.submittedAt && <div className="mt-0.5 text-[11px] text-muted-foreground">{fmtDate(r.submittedAt)}</div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {open && <RegistrationDialog base={base} id={open} onClose={() => setOpen(null)} />}
    </div>
  )
}

function RegistrationDialog({ base, id, onClose }: { base: Base; id: string; onClose: () => void }) {
  const { data, isLoading } = useKitQuery<RegistrationDetail>(base, `/registrations/${id}`)
  const review = useKitAction<{ action: string; note?: string }>(base, 'post', () => `/registrations/${id}/review`, { success: 'Done', onDone: onClose })
  const r = data?.registration
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        {isLoading || !data || !r ? (
          <div className="flex justify-center p-10">
            <Loader2 className="size-6 animate-spin text-primary" />
          </div>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>{data.student.name}</DialogTitle>
              <DialogDescription>
                {data.student.matricNumber} · {data.student.programme}, {levelLabel(data.student.level)} · {data.semester}
              </DialogDescription>
            </DialogHeader>
            <div className="flex items-center justify-between text-xs">
              <span className={cn('rounded-full px-2 py-0.5 font-semibold', REG_STYLE[r.status].cls)}>{REG_STYLE[r.status].label}</span>
              <span className="text-muted-foreground">
                {tr('{{totalUnits}} units (allowed {{minPerSemester}}–{{maxPerSemester}})', { totalUnits: r.totalUnits, minPerSemester: data.limits.minPerSemester, maxPerSemester: data.limits.maxPerSemester })}
              </span>
            </div>
            <div className="max-h-72 divide-y overflow-y-auto rounded-xl border">
              {r.courses.map((c) => (
                <div key={c.courseId} className="flex items-center gap-2 px-3 py-2 text-sm">
                  <span className="w-20 shrink-0 font-mono text-xs font-semibold">{c.code}</span>
                  <span className="min-w-0 flex-1 truncate">{c.title}</span>
                  {c.isCarryover && <span className="rounded bg-amber-500/15 px-1 text-[10px] font-medium text-amber-700 dark:text-amber-300">carry-over</span>}
                  <span className="text-xs tabular-nums text-muted-foreground">{c.creditUnits}u</span>
                </div>
              ))}
            </div>
            {data.problems.length > 0 && (
              <div className="space-y-1 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">
                {data.problems.map((p) => (
                  <p key={p} className="flex gap-1.5">
                    <AlertTriangle className="mt-px size-3.5 shrink-0" /> {p}
                  </p>
                ))}
              </div>
            )}
            {r.reviewNote && (
              <p className="text-xs text-muted-foreground">
                {tr('Note{{value}}: {{reviewNote}}', { value: r.reviewedBy ? tr('from {{reviewedBy}}', { reviewedBy: r.reviewedBy }) : '', reviewNote: r.reviewNote })}
              </p>
            )}
            <DialogFooter className="gap-2">
              {r.status === 'SUBMITTED' && (
                <>
                  <Button
                    variant="outline"
                    className="gap-1.5"
                    onClick={() =>
                      void promptDialog({ title: 'Send back to the student', description: 'Tell them what to change.', fields: [{ label: 'Note' }], confirmText: 'Send back' }).then((v) => {
                        if (v?.[0]?.trim()) review.mutate({ action: 'reject', note: v[0].trim() })
                      })
                    }
                  >
                    <Undo2 className="size-4" />{' '}{tr('Send back')}
                  </Button>
                  <Button className="gap-1.5" disabled={review.isPending} onClick={() => review.mutate({ action: 'approve' })}>
                    <CheckCircle2 className="size-4" />{' '}{tr('Approve')}
                  </Button>
                </>
              )}
              {r.status === 'APPROVED' && (
                <Button
                  variant="outline"
                  className="gap-1.5"
                  onClick={() =>
                    void confirmDialog({ title: 'Reopen this registration?', description: 'The student can change their courses and submit again.', confirmText: 'Reopen' }).then((ok) => {
                      if (ok) review.mutate({ action: 'reopen' })
                    })
                  }
                >
                  <RotateCcw className="size-4" />{' '}{tr('Reopen for changes')}
                </Button>
              )}
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
