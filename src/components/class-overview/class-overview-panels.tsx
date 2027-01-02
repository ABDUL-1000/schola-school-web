import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, CalendarClock, CheckCircle2, Loader2, Wallet } from 'lucide-react'
import { api } from '@/lib/api'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { DateField } from '@/components/ui/date-field'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { tr } from '@/lib/i18n'

/**
 * One class at a glance for a term: whether each subject's exam and test
 * questions are in (and approved), practice quizzes set, and school fees.
 * `base` is the API root ('/school' for the school, '/staff/admin' for staff admins).
 * Shared by the school and staff portals (keep the copies in step).
 */

type PaperState = 'draft' | 'submitted' | 'approved' | 'returned'
interface PaperInfo {
  id: string
  source: 'PAPER' | 'CBT'
  state: PaperState
  title: string
  by: string | null
  updatedAt: string
}
export interface ClassOverview {
  term: { id: string; name: string; session: string | null } | null
  deadline: { examDue: string | null; testDue: string | null } | null
  subjects: Array<{
    subjectId: string
    name: string
    teacher: { id: string; fullname: string } | null
    exam: PaperInfo | null
    test: PaperInfo | null
    practice: { count: number; last: string | null; by: Array<string> }
  }>
  fees: {
    feesSet: boolean
    students: Array<{ studentId: string; fullname: string; regNumber: string | null; billed: number; paid: number; owing: number; status: string }>
    totals: { billed: number; paid: number; owing: number; paidCount: number; owingCount: number }
  } | null
}

const overviewPath = (base: string, classId: string) => (base === '/school' ? `/school/class/${classId}/overview` : `${base}/classes/${classId}/overview`)
const deadlinePath = (base: string) => (base === '/school' ? '/school/class/paper-deadline' : `${base}/paper-deadline`)

export function useClassOverview(base: string, classId: string, termId?: string) {
  return useQuery({
    queryKey: ['class-overview', base, classId, termId],
    queryFn: async () => (await api.get(overviewPath(base, classId), { params: termId ? { termId } : {} })).data.data as ClassOverview,
    enabled: !!classId,
  })
}

const STATE: Record<PaperState | 'none', { label: string; cls: string }> = {
  approved: { label: 'Approved', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200' },
  submitted: { label: 'Handed in', cls: 'bg-sky-100 text-sky-800 dark:bg-sky-950/50 dark:text-sky-200' },
  returned: { label: 'Sent back', cls: 'bg-orange-100 text-orange-800 dark:bg-orange-950/50 dark:text-orange-200' },
  draft: { label: 'Still a draft', cls: 'bg-muted text-muted-foreground' },
  none: { label: 'Not started', cls: 'bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300' },
}
const fmtDate = (d: string | null | undefined) => (d ? new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '')
const naira = (n: number) => `₦${Math.round(n).toLocaleString()}`

function StateChip({ p }: { p: PaperInfo | null }) {
  const s = STATE[p?.state ?? 'none']
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium', s.cls)} title={p ? `${p.title}${p.by ? ` · ${p.by}` : ''}` : undefined}>
      {tr(s.label)}
      {p && <span className="opacity-70">· {p.source === 'CBT' ? 'CBT' : tr('paper')}</span>}
    </span>
  )
}

/** Exam and test questions per subject, the deadline, and practice quizzes. */
export function QuestionsPanel({ base, classId, termId }: { base: string; classId: string; termId?: string }) {
  const { data, isLoading } = useClassOverview(base, classId, termId)
  const [deadlineOpen, setDeadlineOpen] = useState(false)
  if (isLoading || !data) return <Loader2 className="mx-auto mt-8 size-5 animate-spin text-primary" />
  if (!data.term) return <p className="text-sm text-muted-foreground">{tr('Create an academic session and term first.')}</p>

  const handedIn = (k: 'exam' | 'test') => data.subjects.filter((s) => s[k] && (s[k].state === 'submitted' || s[k].state === 'approved')).length
  const approved = (k: 'exam' | 'test') => data.subjects.filter((s) => s[k]?.state === 'approved').length
  const n = data.subjects.length
  const overdue = (due: string | null | undefined, k: 'exam' | 'test') => !!due && new Date(due) < new Date() && handedIn(k) < n

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <CalendarClock className="mt-0.5 size-5 shrink-0 text-primary" />
          <div className="text-sm">
            <div className="font-semibold">{tr('Question deadline · {{term}}', { term: data.term.name })}</div>
            {data.deadline?.examDue || data.deadline?.testDue ? (
              <div className="text-muted-foreground">
                {data.deadline.testDue && (
                  <span className={cn(overdue(data.deadline.testDue, 'test') && 'font-medium text-destructive')}>{tr('Tests by {{d}}', { d: fmtDate(data.deadline.testDue) })}</span>
                )}
                {data.deadline.testDue && data.deadline.examDue && ' · '}
                {data.deadline.examDue && (
                  <span className={cn(overdue(data.deadline.examDue, 'exam') && 'font-medium text-destructive')}>{tr('Exams by {{d}}', { d: fmtDate(data.deadline.examDue) })}</span>
                )}
              </div>
            ) : (
              <div className="text-muted-foreground">{tr('No deadline set. Set one so teachers know when to hand in.')}</div>
            )}
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={() => setDeadlineOpen(true)}>
          {data.deadline?.examDue || data.deadline?.testDue ? tr('Change deadline') : tr('Set deadline')}
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Mini label={tr('Exam questions in')} value={`${handedIn('exam')}/${n}`} hint={tr('{{n}} approved', { n: approved('exam') })} good={handedIn('exam') === n && n > 0} />
        <Mini label={tr('Test questions in')} value={`${handedIn('test')}/${n}`} hint={tr('{{n}} approved', { n: approved('test') })} good={handedIn('test') === n && n > 0} />
        <Mini label={tr('Subjects with practice quizzes')} value={`${data.subjects.filter((s) => s.practice.count).length}/${n}`} />
        <Mini label={tr('Practice quizzes set')} value={String(data.subjects.reduce((a, s) => a + s.practice.count, 0))} />
      </div>

      {n === 0 ? (
        <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">{tr('No subjects on this class yet.')}</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-start font-medium">{tr('Subject')}</th>
                <th className="px-3 py-2 text-start font-medium">{tr('Teacher')}</th>
                <th className="px-3 py-2 text-start font-medium">{tr('Test questions')}</th>
                <th className="px-3 py-2 text-start font-medium">{tr('Exam questions')}</th>
                <th className="px-3 py-2 text-start font-medium">{tr('Practice quizzes')}</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {data.subjects.map((s) => (
                <tr key={s.subjectId}>
                  <td className="px-3 py-2 font-medium">{s.name}</td>
                  <td className={cn('px-3 py-2', !s.teacher && 'text-amber-700 dark:text-amber-300')}>{s.teacher?.fullname ?? tr('No teacher yet')}</td>
                  <td className="px-3 py-2"><StateChip p={s.test} /></td>
                  <td className="px-3 py-2"><StateChip p={s.exam} /></td>
                  <td className="px-3 py-2 text-xs">
                    {s.practice.count ? (
                      <span title={s.practice.by.join(', ')}>
                        {tr('{{n}} set', { n: s.practice.count })}
                        {s.practice.last && <span className="text-muted-foreground"> · {tr('last {{d}}', { d: fmtDate(s.practice.last) })}</span>}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">{tr('None yet')}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-xs text-muted-foreground">{tr('Counts question papers and CBT made for this term. Practice quizzes are the quizzes teachers set for students to practise after lessons.')}</p>

      <DeadlineDialog base={base} open={deadlineOpen} onClose={() => setDeadlineOpen(false)} termId={data.term.id} current={data.deadline} />
    </div>
  )
}

function Mini({ label, value, hint, good }: { label: string; value: string; hint?: string; good?: boolean }) {
  return (
    <div className="rounded-xl border p-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className={cn('mt-0.5 flex items-center gap-1.5 text-lg font-semibold', good && 'text-emerald-600 dark:text-emerald-400')}>
        {value}
        {good && <CheckCircle2 className="size-4" />}
      </div>
      {hint && <div className="text-xs text-muted-foreground">{hint}</div>}
    </div>
  )
}

/** When the term's exam and test questions are due (the whole school). */
export function DeadlineDialog({ base, open, onClose, termId, current }: { base: string; open: boolean; onClose: () => void; termId: string; current: { examDue: string | null; testDue: string | null } | null }) {
  const qc = useQueryClient()
  const [testDue, setTestDue] = useState('')
  const [examDue, setExamDue] = useState('')
  const [notify, setNotify] = useState(true)
  useEffect(() => {
    if (!open) return
    setTestDue(current?.testDue?.slice(0, 10) ?? '')
    setExamDue(current?.examDue?.slice(0, 10) ?? '')
  }, [open, current])
  const save = useMutation({
    mutationFn: async () => (await api.put(deadlinePath(base), { termId, testDue: testDue || null, examDue: examDue || null, notify })).data as { message: string },
    onSuccess: (r) => {
      toast.success(r.message)
      void qc.invalidateQueries({ queryKey: ['class-overview'] })
      onClose()
    },
    onError: (e: any) => toast.error(e?.message || tr('Could not save')),
  })
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{tr('Question deadline')}</DialogTitle>
          <DialogDescription>{tr('When teachers should hand in this term’s questions (papers or CBT) to the exam officer. It applies to the whole school.')}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>{tr('Test questions due')}</Label>
            <DateField value={testDue} onChange={setTestDue} placeholder={tr('No deadline')} />
          </div>
          <div className="space-y-1.5">
            <Label>{tr('Exam questions due')}</Label>
            <DateField value={examDue} onChange={setExamDue} placeholder={tr('No deadline')} />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="size-4" checked={notify} onChange={(e) => setNotify(e.target.checked)} />
            {tr('Remind teachers who haven’t handed in yet')}
          </label>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose}>{tr('Cancel')}</Button>
          <Button onClick={() => save.mutate()} disabled={save.isPending}>
            {save.isPending && <Loader2 className="size-4 animate-spin" />}
            {tr('Save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

const FEE_STATUS: Record<string, { label: string; cls: string }> = {
  PAID: { label: 'Paid', cls: 'text-emerald-700 dark:text-emerald-300' },
  PARTIAL: { label: 'Part paid', cls: 'text-amber-700 dark:text-amber-300' },
  UNPAID: { label: 'Not paid', cls: 'text-red-700 dark:text-red-300' },
  OVERDUE: { label: 'Overdue', cls: 'font-semibold text-destructive' },
  NOT_BILLED: { label: 'No bill', cls: 'text-muted-foreground' },
}

/** Who has paid this term's school fees and who is owing; a nudge to set fees if there are none. */
export function FeesPanel({ base, classId, termId, onSetFees }: { base: string; classId: string; termId?: string; onSetFees?: () => void }) {
  const { data, isLoading } = useClassOverview(base, classId, termId)
  const [filter, setFilter] = useState<'all' | 'owing' | 'paid'>('all')
  if (isLoading || !data) return <Loader2 className="mx-auto mt-8 size-5 animate-spin text-primary" />
  const fees = data.fees
  if (!data.term || !fees) return <p className="text-sm text-muted-foreground">{tr('Create an academic session and term first.')}</p>
  if (!fees.feesSet) {
    return (
      <div className="flex flex-col items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100">
        <div className="flex items-start gap-2">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <div>
            <div className="font-semibold">{tr('School fees aren’t set for {{term}}', { term: data.term.name })}</div>
            <div className="opacity-80">{tr('Set the fees for this class’s level, then you’ll see who has paid and who is owing here.')}</div>
          </div>
        </div>
        {onSetFees && (
          <Button size="sm" onClick={onSetFees}>
            <Wallet className="size-4" />{' '}{tr('Set school fees')}
          </Button>
        )}
      </div>
    )
  }
  const list = fees.students.filter((s) => (filter === 'all' ? true : filter === 'owing' ? s.owing > 0 : s.status === 'PAID'))
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Mini label={tr('Paid in full')} value={`${fees.totals.paidCount}/${fees.students.length}`} good={fees.totals.paidCount === fees.students.length && fees.students.length > 0} />
        <Mini label={tr('Owing')} value={String(fees.totals.owingCount)} />
        <Mini label={tr('Received')} value={naira(fees.totals.paid)} hint={tr('of {{b}}', { b: naira(fees.totals.billed) })} />
        <Mini label={tr('Outstanding')} value={naira(fees.totals.owing)} />
      </div>
      <div className="flex gap-1">
        {(['all', 'owing', 'paid'] as const).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={cn('rounded-full border px-3 py-1 text-xs', filter === f ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-muted')}
          >
            {f === 'all' ? tr('Everyone') : f === 'owing' ? tr('Owing') : tr('Paid')}
          </button>
        ))}
      </div>
      <div className="overflow-x-auto rounded-xl border">
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-xs text-muted-foreground">
            <tr>
              <th className="px-3 py-2 text-start font-medium">{tr('Student')}</th>
              <th className="px-3 py-2 text-end font-medium">{tr('Billed')}</th>
              <th className="px-3 py-2 text-end font-medium">{tr('Paid')}</th>
              <th className="px-3 py-2 text-end font-medium">{tr('Owing')}</th>
              <th className="px-3 py-2 text-start font-medium">{tr('Status')}</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {list.map((s) => (
              <tr key={s.studentId}>
                <td className="px-3 py-2">
                  <div className="font-medium">{s.fullname}</div>
                  {s.regNumber && <div className="text-xs text-muted-foreground">{s.regNumber}</div>}
                </td>
                <td className="px-3 py-2 text-end tabular-nums">{naira(s.billed)}</td>
                <td className="px-3 py-2 text-end tabular-nums">{naira(s.paid)}</td>
                <td className="px-3 py-2 text-end tabular-nums">{s.owing ? naira(s.owing) : '—'}</td>
                <td className={cn('px-3 py-2 text-xs', FEE_STATUS[s.status].cls)}>{tr(FEE_STATUS[s.status].label)}</td>
              </tr>
            ))}
            {!list.length && (
              <tr>
                <td colSpan={5} className="px-3 py-6 text-center text-muted-foreground">{tr('No students here.')}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
