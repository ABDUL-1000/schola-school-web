import { useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  ArrowLeft,
  CalendarRange,
  CheckCircle2,
  ChevronDown,
  Loader2,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Send,
  Shuffle,
  Trash2,
  Undo2,
  X,
} from 'lucide-react'
import { api } from '@/lib/api'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'
import { printA4 } from '@/lib/print-a4'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { DateField, DateRangeField } from '@/components/ui/date-field'
import { CustomSelect } from '@/components/ui/custom-select'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { confirmDialog } from '@/components/ui/confirm-dialog'
import { tr } from '@/lib/i18n'

/**
 * Exam (or test) timetable for a term, built from the approved exam and test
 * papers and CBTs (practice quizzes are left out). Generate options, save one,
 * edit dates, rooms and invigilators, then publish to students, parents and staff.
 * `base` is the API root: '/school/exam-timetable' or '/staff/admin/exam-timetable'.
 * Shared by the school and staff portals (keep the copies in step).
 */

type Kind = 'EXAM' | 'TEST'
type Scope = 'SCHOOL' | 'LEVEL' | 'NONE'
interface Session {
  start: string
  end: string
}
interface Paper {
  id?: string
  classId: string
  subjectId: string
  className: string
  subject: string
  source: string
  title: string
  date: string
  startTime: string
  endTime: string
  durationMinutes: number
  room: string | null
  invigilatorIds: Array<string>
  invigilators: Array<{ id: string; fullname: string }>
}
interface Preview {
  seed: number
  days: Array<string>
  papers: Array<Paper>
  unplaced: Array<{ subject: string; classes: Array<string>; reason: string }>
  warnings: Array<string>
}
interface Sources {
  term: { id: string; name: string } | null
  ready: Array<{ classId: string; className: string; subject: string; source: string; title: string; durationMinutes: number }>
  missing: Array<{ classId: string; className: string; subject: string; teacher: string | null; state: string }>
}
interface SavedRow {
  id: string
  title: string
  kind: Kind
  branchId: string | null
  startDate: string
  endDate: string
  status: 'DRAFT' | 'PUBLISHED'
  publishedAt: string | null
  _count: { papers: number }
}
interface Detail {
  timetable: SavedRow & { sessions: Array<Session>; sameTimeScope: Scope; invigilatorsPerRoom: number; maxPapersPerDay: number }
  papers: Array<Paper & { id: string }>
  staff: Array<{ id: string; fullname: string }>
}

const errText = (e: unknown) => (e as { message?: string } | null)?.message || tr('Something went wrong')
const dayLabel = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' })
const shortDay = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
const todayKey = () => new Date().toISOString().slice(0, 10)
const addDays = (d: string, n: number) => {
  const x = new Date(`${d}T12:00:00`)
  x.setDate(x.getDate() + n)
  return x.toISOString().slice(0, 10)
}
const MISSING: Partial<Record<string, { label: string; cls: string }>> = {
  none: { label: 'Not started', cls: 'bg-muted text-muted-foreground' },
  draft: { label: 'Draft', cls: 'bg-muted text-foreground' },
  submitted: { label: 'Waiting for approval', cls: 'bg-sky-100 text-sky-800 dark:bg-sky-950/50 dark:text-sky-200' },
  returned: { label: 'Sent back', cls: 'bg-rose-100 text-rose-800 dark:bg-rose-950/50 dark:text-rose-200' },
}

export function ExamTimetableAdmin({ base, branches }: { base: string; branches: Array<{ id: string; name: string }> }) {
  const [openId, setOpenId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const list = useQuery({
    queryKey: ['exam-timetables', base],
    queryFn: async () => (await api.get(base)).data.data as { term: { id: string; name: string } | null; timetables: Array<SavedRow> },
  })
  const rows = list.data?.timetables ?? []

  if (openId) return <SavedTimetable base={base} id={openId} onBack={() => setOpenId(null)} />

  return (
    <div className="w-full space-y-6 pb-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black tracking-tight">{tr('Exam timetable')}</h1>
          <p className="text-sm text-muted-foreground">
            {tr('Built from the approved exam and test papers and CBTs for the term (practice quizzes are left out). Generate options, pick one, edit it, then publish.')}
          </p>
        </div>
        {!creating && (
          <Button onClick={() => setCreating(true)}>
            <Plus className="me-1.5 size-4" />
            {tr('New timetable')}
          </Button>
        )}
      </div>

      {list.isLoading ? (
        <Loader2 className="size-5 animate-spin text-muted-foreground" />
      ) : rows.length ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setOpenId(t.id)}
              className="rounded-xl border bg-card p-4 text-start transition-colors hover:border-primary/40 hover:shadow-sm"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="font-semibold">{t.title}</p>
                <Badge variant={t.status === 'PUBLISHED' ? 'default' : 'secondary'}>{t.status === 'PUBLISHED' ? tr('Published') : tr('Draft')}</Badge>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                {t.kind === 'EXAM' ? tr('Exams') : tr('Tests')} · {shortDay(t.startDate.slice(0, 10))} – {shortDay(t.endDate.slice(0, 10))}
              </p>
              <p className="text-xs text-muted-foreground">
                {tr('{{n}} papers', { n: t._count.papers })}
                {t.branchId ? ` · ${branches.find((b) => b.id === t.branchId)?.name ?? ''}` : ''}
              </p>
            </button>
          ))}
        </div>
      ) : !creating ? (
        <div className="rounded-xl border border-dashed p-8 text-center">
          <CalendarRange className="mx-auto size-8 text-muted-foreground" />
          <p className="mt-2 font-medium">{tr('No exam timetable for {{term}} yet', { term: list.data?.term?.name ?? tr('this term') })}</p>
          <p className="text-sm text-muted-foreground">{tr('Once teachers hand in their papers and you approve them, generate the timetable here.')}</p>
        </div>
      ) : null}

      {creating && (
        <Generator
          base={base}
          branches={branches}
          onCancel={() => setCreating(false)}
          onSaved={(id) => {
            setCreating(false)
            setOpenId(id)
          }}
        />
      )}
    </div>
  )
}

// ── Setting up and generating ───────────────────────────────────────────────

function Generator({ base, branches, onCancel, onSaved }: { base: string; branches: Array<{ id: string; name: string }>; onCancel: () => void; onSaved: (id: string) => void }) {
  const qc = useQueryClient()
  const [kind, setKind] = useState<Kind>('EXAM')
  const [branchId, setBranchId] = useState('')
  const [title, setTitle] = useState('')
  const [startDate, setStartDate] = useState(() => addDays(todayKey(), 7))
  const [endDate, setEndDate] = useState(() => addDays(todayKey(), 18))
  const [sessions, setSessions] = useState<Array<Session>>([
    { start: '09:00', end: '11:00' },
    { start: '12:00', end: '14:00' },
  ])
  const [scope, setScope] = useState<Scope>('SCHOOL')
  const [invigilators, setInvigilators] = useState('1')
  const [perDay, setPerDay] = useState('2')
  const [option, setOption] = useState<Preview | null>(null)
  const [showMissing, setShowMissing] = useState(false)

  const sources = useQuery({
    queryKey: ['exam-timetable-sources', base, kind, branchId],
    queryFn: async () => (await api.get(`${base}/sources`, { params: { kind, ...(branchId ? { branchId } : {}) } })).data.data as Sources,
  })

  const body = () => ({
    kind,
    branchId: branchId || undefined,
    title: title.trim() || undefined,
    startDate,
    endDate,
    sessions,
    sameTimeScope: scope,
    invigilatorsPerRoom: Number(invigilators),
    maxPapersPerDay: Number(perDay),
  })
  const generate = useMutation({
    mutationFn: async () => (await api.post(`${base}/preview`, body())).data.data as Preview,
    onSuccess: (d) => setOption(d),
    onError: (e) => toast.error(errText(e)),
  })
  const save = useMutation({
    mutationFn: async (seed: number) => (await api.post(base, { ...body(), seed })).data.data as { id: string; message: string },
    onSuccess: (d) => {
      toast.success(d.message)
      void qc.invalidateQueries({ queryKey: ['exam-timetables'] })
    void qc.invalidateQueries({ queryKey: ['calendar'] })
      onSaved(d.id)
    },
    onError: (e) => toast.error(errText(e)),
  })
  // Changing a setting makes the shown option stale.
  const touch = <T,>(set: (v: T) => void) => (v: T) => {
    set(v)
    setOption(null)
  }

  const ready = sources.data?.ready.length ?? 0
  const missing = sources.data?.missing ?? []

  return (
    <div className="space-y-5 rounded-xl border bg-card p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-bold">{tr('New timetable')}</h2>
        <Button variant="ghost" size="icon" onClick={onCancel} aria-label={tr('Close')}>
          <X className="size-4" />
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <CustomSelect
          label={tr('For')}
          value={kind}
          onValueChange={(v) => touch(setKind)((v || 'EXAM') as Kind)}
          items={[
            { label: tr('End of term exams'), value: 'EXAM' },
            { label: tr('Tests (CA)'), value: 'TEST' },
          ]}
        />
        <CustomSelect
          label={tr('Branch')}
          value={branchId}
          onValueChange={(v) => touch(setBranchId)(v)}
          items={[{ label: tr('All branches'), value: '' }, ...branches.map((b) => ({ label: b.name, value: b.id }))]}
        />
        <div className="space-y-1.5">
          <Label>{tr('Title (optional)')}</Label>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={tr('e.g. First term examinations')} />
        </div>
        <div className="space-y-1.5 sm:col-span-2 lg:col-span-1">
          <Label>{tr('Exam days (weekends and holidays are skipped)')}</Label>
          <DateRangeField
            start={startDate}
            end={endDate}
            onChange={(s, e) => {
              setStartDate(s)
              setEndDate(e)
              setOption(null)
            }}
          />
        </div>
        <CustomSelect
          label={tr('Same subject, same time')}
          value={scope}
          onValueChange={(v) => touch(setScope)((v || 'SCHOOL') as Scope)}
          items={[
            { label: tr('Whole school (e.g. all classes sit English together)'), value: 'SCHOOL' },
            { label: tr('Same level only (e.g. JSS 1A and JSS 1B)'), value: 'LEVEL' },
            { label: tr('Each class on its own'), value: 'NONE' },
          ]}
        />
        <div className="grid grid-cols-2 gap-3">
          <CustomSelect
            label={tr('Invigilators per room')}
            value={invigilators}
            onValueChange={(v) => touch(setInvigilators)(v || '1')}
            items={['0', '1', '2', '3', '4'].map((n) => ({ label: n === '0' ? tr('None') : n, value: n }))}
          />
          <CustomSelect
            label={tr('Papers a day (max)')}
            value={perDay}
            onValueChange={(v) => touch(setPerDay)(v || '2')}
            items={['1', '2', '3', '4'].map((n) => ({ label: n, value: n }))}
          />
        </div>
      </div>

      <div className="space-y-2">
        <Label>{tr('Sessions each day')}</Label>
        <div className="flex flex-wrap gap-2">
          {sessions.map((s, i) => (
            <div key={i} className="flex items-center gap-1 rounded-lg border bg-background p-1.5">
              <Input
                type="time"
                className="h-8 w-[6.5rem]"
                value={s.start}
                onChange={(e) => touch(setSessions)(sessions.map((x, j) => (j === i ? { ...x, start: e.target.value } : x)))}
              />
              <span className="text-muted-foreground">–</span>
              <Input
                type="time"
                className="h-8 w-[6.5rem]"
                value={s.end}
                onChange={(e) => touch(setSessions)(sessions.map((x, j) => (j === i ? { ...x, end: e.target.value } : x)))}
              />
              {sessions.length > 1 && (
                <Button variant="ghost" size="icon" className="size-7" onClick={() => touch(setSessions)(sessions.filter((_, j) => j !== i))} aria-label={tr('Remove session')}>
                  <X className="size-3.5" />
                </Button>
              )}
            </div>
          ))}
          {sessions.length < 4 && (
            <Button
              variant="outline"
              size="sm"
              className="h-11"
              onClick={() => {
                const last = sessions.at(-1)?.end ?? '08:00'
                const h = Math.min(Number(last.slice(0, 2)) + 1, 20)
                touch(setSessions)([...sessions, { start: `${String(h).padStart(2, '0')}:00`, end: `${String(h + 2).padStart(2, '0')}:00` }])
              }}
            >
              <Plus className="me-1 size-4" />
              {tr('Add session')}
            </Button>
          )}
        </div>
      </div>

      {/* What the timetable will be built from */}
      <div className="rounded-lg border bg-muted/30 p-3 text-sm">
        {sources.isLoading ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <>
            <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="size-4" />
                {tr('{{n}} approved papers ready', { n: ready })}
              </span>
              {missing.length > 0 && (
                <button type="button" className="inline-flex items-center gap-1.5 text-amber-700 hover:underline dark:text-amber-400" onClick={() => setShowMissing((v) => !v)}>
                  <AlertTriangle className="size-4" />
                  {tr('{{n}} class subjects have no approved paper yet', { n: missing.length })}
                  <ChevronDown className={cn('size-4 transition-transform', showMissing && 'rotate-180')} />
                </button>
              )}
            </p>
            {showMissing && missing.length > 0 && (
              <div className="mt-2 max-h-64 overflow-auto rounded-md border bg-background">
                <table className="w-full text-xs">
                  <tbody>
                    {missing.map((m, i) => (
                      <tr key={i} className="border-b last:border-0">
                        <td className="px-2 py-1.5 font-medium">{m.className}</td>
                        <td className="px-2 py-1.5">{m.subject}</td>
                        <td className="px-2 py-1.5 text-muted-foreground">{m.teacher ?? tr('No teacher')}</td>
                        <td className="px-2 py-1.5 text-end">
                          <span className={cn('rounded-full px-2 py-0.5', MISSING[m.state]?.cls ?? MISSING.none?.cls)}>{tr(MISSING[m.state]?.label ?? m.state)}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="px-2 py-1.5 text-muted-foreground">{tr('These are left off the timetable until their paper is approved. You can generate again later.')}</p>
              </div>
            )}
          </>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <Button onClick={() => generate.mutate()} disabled={generate.isPending || !ready}>
          {generate.isPending ? <Loader2 className="me-1.5 size-4 animate-spin" /> : option ? <Shuffle className="me-1.5 size-4" /> : <RefreshCw className="me-1.5 size-4" />}
          {option ? tr('Generate another option') : tr('Generate an option')}
        </Button>
        {option && (
          <Button
            variant="default"
            className="bg-emerald-600 hover:bg-emerald-700"
            disabled={save.isPending || !option.papers.length}
            onClick={() => {
              void confirmDialog({
                title: tr('Use this timetable?'),
                description: tr('It is saved as a draft. You can still edit it before you publish. An earlier timetable of the same kind for this term is replaced.'),
                confirmText: tr('Save'),
              }).then((ok) => ok && save.mutate(option.seed))
            }}
          >
            {save.isPending ? <Loader2 className="me-1.5 size-4 animate-spin" /> : <Save className="me-1.5 size-4" />}
            {tr('Use this timetable')}
          </Button>
        )}
      </div>

      {option && (
        <div className="space-y-3">
          {option.warnings.map((w) => (
            <p key={w} className="flex items-start gap-1.5 text-sm text-amber-700 dark:text-amber-400">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              {w}
            </p>
          ))}
          {option.unplaced.length > 0 && (
            <div className="rounded-lg border border-rose-300 bg-rose-50 p-3 text-sm dark:border-rose-900 dark:bg-rose-950/30">
              <p className="font-medium">{tr("{{n}} couldn't fit in these days", { n: option.unplaced.length })}</p>
              <ul className="mt-1 list-disc ps-5 text-xs">
                {option.unplaced.map((u, i) => (
                  <li key={i}>
                    {u.subject} ({u.classes.join(', ')})
                  </li>
                ))}
              </ul>
              <p className="mt-1 text-xs text-muted-foreground">{tr('Add days or sessions, or allow more papers a day, then generate again.')}</p>
            </div>
          )}
          <PaperSchedule papers={option.papers} />
        </div>
      )}
    </div>
  )
}

// ── Showing a timetable ─────────────────────────────────────────────────────

/** Papers by day, then session; classes sitting the same subject together are one row. */
function PaperSchedule<TPaper extends Paper>({ papers, onEdit, onRemove }: { papers: Array<TPaper>; onEdit?: (p: TPaper) => void; onRemove?: (p: TPaper) => void }) {
  const days = useMemo(() => {
    const m = new Map<string, Array<TPaper>>()
    for (const p of [...papers].sort((a, b) => a.startTime.localeCompare(b.startTime) || a.subject.localeCompare(b.subject) || a.className.localeCompare(b.className, undefined, { numeric: true }))) {
      m.set(p.date, [...(m.get(p.date) ?? []), p])
    }
    return [...m.entries()].sort(([a], [b]) => a.localeCompare(b))
  }, [papers])

  if (!papers.length) return <p className="text-sm text-muted-foreground">{tr('No papers on this timetable.')}</p>
  return (
    <div className="space-y-4">
      {days.map(([day, list]) => (
        <div key={day} className="overflow-hidden rounded-lg border">
          <p className="border-b bg-muted/50 px-3 py-2 text-sm font-semibold">{dayLabel(day)}</p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="text-xs text-muted-foreground">
                <tr className="border-b">
                  <th className="px-3 py-1.5 text-start font-medium">{tr('Time')}</th>
                  <th className="px-3 py-1.5 text-start font-medium">{tr('Subject')}</th>
                  <th className="px-3 py-1.5 text-start font-medium">{tr('Class')}</th>
                  <th className="px-3 py-1.5 text-start font-medium">{tr('Room')}</th>
                  <th className="px-3 py-1.5 text-start font-medium">{tr('Invigilators')}</th>
                  {onEdit ? <th className="w-20" /> : null}
                </tr>
              </thead>
              <tbody>
                {list.map((p, i) => (
                  <tr key={p.id ?? i} className="border-b last:border-0">
                    <td className="whitespace-nowrap px-3 py-1.5 tabular-nums">
                      {p.startTime}–{p.endTime}
                    </td>
                    <td className="px-3 py-1.5">
                      <span className="font-medium">{p.subject}</span>
                      {p.source !== 'PAPER' && <span className="ms-1.5 rounded bg-primary/10 px-1.5 text-[10px] font-medium text-primary">{p.source === 'BOTH' ? tr('Written + CBT') : 'CBT'}</span>}
                    </td>
                    <td className="px-3 py-1.5">{p.className}</td>
                    <td className="px-3 py-1.5 text-muted-foreground">{p.room ?? '—'}</td>
                    <td className="px-3 py-1.5 text-muted-foreground">{p.invigilators.length ? p.invigilators.map((x) => x.fullname).join(', ') : '—'}</td>
                    {onEdit ? (
                      <td className="whitespace-nowrap px-2 py-1 text-end print:hidden">
                        <Button variant="ghost" size="icon" className="size-7" onClick={() => onEdit(p)} aria-label={tr('Edit')}>
                          <Pencil className="size-3.5" />
                        </Button>
                        {onRemove ? (
                          <Button variant="ghost" size="icon" className="size-7 text-destructive" onClick={() => onRemove(p)} aria-label={tr('Remove')}>
                            <Trash2 className="size-3.5" />
                          </Button>
                        ) : null}
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  )
}

// ── A saved timetable ───────────────────────────────────────────────────────

function SavedTimetable({ base, id, onBack }: { base: string; id: string; onBack: () => void }) {
  const qc = useQueryClient()
  const printRef = useRef<HTMLDivElement>(null)
  const [editing, setEditing] = useState<(Paper & { id: string }) | null>(null)
  const detail = useQuery({
    queryKey: ['exam-timetable', base, id],
    queryFn: async () => (await api.get(`${base}/${id}`)).data.data as Detail,
  })
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['exam-timetable', base, id] })
    void qc.invalidateQueries({ queryKey: ['exam-timetables'] })
    void qc.invalidateQueries({ queryKey: ['calendar'] })
  }
  const publish = useMutation({
    mutationFn: async (published: boolean) => (await api.post(`${base}/${id}/publish`, { published })).data.data as { message: string },
    onSuccess: (d) => {
      toast.success(d.message)
      refresh()
    },
    onError: (e) => toast.error(errText(e)),
  })
  const removePaper = useMutation({
    mutationFn: async (paperId: string) => (await api.delete(`${base}/${id}/papers/${paperId}`)).data.data as { message: string },
    onSuccess: (d) => {
      toast.success(d.message)
      refresh()
    },
    onError: (e) => toast.error(errText(e)),
  })
  const remove = useMutation({
    mutationFn: async () => (await api.delete(`${base}/${id}`)).data.data as { message: string },
    onSuccess: (d) => {
      toast.success(d.message)
      void qc.invalidateQueries({ queryKey: ['exam-timetables'] })
    void qc.invalidateQueries({ queryKey: ['calendar'] })
      onBack()
    },
    onError: (e) => toast.error(errText(e)),
  })

  const t = detail.data?.timetable
  const papers = detail.data?.papers ?? []
  const staff = detail.data?.staff ?? []
  const published = t?.status === 'PUBLISHED'
  return (
    <div className="w-full space-y-5 pb-10">
      <Button variant="ghost" size="sm" onClick={onBack} className="-ms-2">
        <ArrowLeft className="me-1.5 size-4" />
        {tr('All exam timetables')}
      </Button>
      {detail.isLoading || !t ? (
        <Loader2 className="size-5 animate-spin text-muted-foreground" />
      ) : (
        <>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="flex flex-wrap items-center gap-2 text-2xl font-black tracking-tight">
                {t.title}
                <Badge variant={published ? 'default' : 'secondary'}>{published ? tr('Published') : tr('Draft')}</Badge>
              </h1>
              <p className="text-sm text-muted-foreground">
                {t.kind === 'EXAM' ? tr('Exams') : tr('Tests')} · {shortDay(t.startDate)} – {shortDay(t.endDate)} · {tr('{{n}} papers', { n: papers.length })}
              </p>
              {!published && <p className="text-xs text-muted-foreground">{tr('Students, parents and staff see it once you publish.')}</p>}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => printA4(printRef.current, { title: t.title })}>
                <Printer className="me-1.5 size-4" />
                {tr('Print')}
              </Button>
              {published ? (
                <Button variant="outline" size="sm" disabled={publish.isPending} onClick={() => publish.mutate(false)}>
                  <Undo2 className="me-1.5 size-4" />
                  {tr('Back to draft')}
                </Button>
              ) : (
                <Button
                  size="sm"
                  disabled={publish.isPending || !papers.length}
                  onClick={() => {
                    void confirmDialog({
                      title: tr('Publish this timetable?'),
                      description: tr("Students, parents and staff are told and can see their papers, rooms and invigilation duties."),
                      confirmText: tr('Publish'),
                    }).then((ok) => ok && publish.mutate(true))
                  }}
                >
                  <Send className="me-1.5 size-4" />
                  {tr('Publish')}
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                className="text-destructive"
                disabled={remove.isPending}
                onClick={() => {
                  void confirmDialog({
                    title: tr('Delete this timetable?'),
                    description: tr('All its papers, rooms and invigilators are removed. This cannot be undone.'),
                    confirmText: tr('Delete'),
                    danger: true,
                  }).then((ok) => ok && remove.mutate())
                }}
              >
                <Trash2 className="me-1.5 size-4" />
                {tr('Delete')}
              </Button>
            </div>
          </div>

          <div ref={printRef} className="space-y-3">
            <h2 className="hidden text-lg font-bold print:block">{t.title}</h2>
            <PaperSchedule
              papers={papers}
              onEdit={setEditing}
              onRemove={(p) => {
                void confirmDialog({
                  title: tr('Remove {{subject}} for {{class}}?', { subject: p.subject, class: p.className }),
                  description: tr('It comes off this timetable. Generate a new timetable to add it back.'),
                  confirmText: tr('Remove'),
                  danger: true,
                }).then((ok) => ok && removePaper.mutate(p.id))
              }}
            />
          </div>

          <EditPaperDialog
            base={base}
            timetableId={id}
            paper={editing}
            all={papers}
            staff={staff}
            onClose={() => setEditing(null)}
            onSaved={refresh}
          />
        </>
      )}
    </div>
  )
}

function EditPaperDialog({
  base,
  timetableId,
  paper,
  all,
  staff,
  onClose,
  onSaved,
}: {
  base: string
  timetableId: string
  paper: (Paper & { id: string }) | null
  all: Array<Paper & { id: string }>
  staff: Array<{ id: string; fullname: string }>
  onClose: () => void
  onSaved: () => void
}) {
  return (
    <Dialog open={!!paper} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        {paper ? <EditPaperForm key={paper.id} base={base} timetableId={timetableId} paper={paper} all={all} staff={staff} onClose={onClose} onSaved={onSaved} /> : null}
      </DialogContent>
    </Dialog>
  )
}

function EditPaperForm({
  base,
  timetableId,
  paper,
  all,
  staff,
  onClose,
  onSaved,
}: {
  base: string
  timetableId: string
  paper: Paper & { id: string }
  all: Array<Paper & { id: string }>
  staff: Array<{ id: string; fullname: string }>
  onClose: () => void
  onSaved: () => void
}) {
  const [date, setDate] = useState(paper.date)
  const [startTime, setStart] = useState(paper.startTime)
  const [endTime, setEnd] = useState(paper.endTime)
  const [room, setRoom] = useState(paper.room ?? '')
  const [picked, setPicked] = useState<Array<string>>(paper.invigilatorIds)
  const [search, setSearch] = useState('')
  const group = all.filter((p) => p.id !== paper.id && p.subject.toLowerCase() === paper.subject.toLowerCase() && p.date === paper.date && p.startTime === paper.startTime)
  const [withGroup, setWithGroup] = useState(group.length > 0)
  const moved = date !== paper.date || startTime !== paper.startTime

  // Who is already invigilating at this time (in another room).
  const busy = useMemo(() => {
    const m = new Map<string, string>()
    for (const p of all) {
      if (p.id === paper.id || p.date !== date || !(p.startTime < endTime && startTime < p.endTime)) continue
      for (const x of p.invigilatorIds) m.set(x, p.className)
    }
    return m
  }, [all, paper.id, date, startTime, endTime])

  const save = useMutation({
    mutationFn: async () =>
      (await api.patch(`${base}/${timetableId}/papers/${paper.id}`, { date, startTime, endTime, room, invigilatorIds: picked, withGroup: withGroup && moved })).data.data as { message: string },
    onSuccess: (d) => {
      toast.success(d.message)
      onSaved()
      onClose()
    },
    onError: (e) => toast.error(errText(e)),
  })

  const shown = staff.filter((s) => !search || s.fullname.toLowerCase().includes(search.toLowerCase()))
  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {paper.subject} · {paper.className}
        </DialogTitle>
        <DialogDescription>{paper.title}</DialogDescription>
      </DialogHeader>
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1.5 sm:col-span-3">
            <Label>{tr('Date')}</Label>
            <DateField value={date} onChange={setDate} />
          </div>
          <div className="space-y-1.5">
            <Label>{tr('Starts')}</Label>
            <Input
              type="time"
              value={startTime}
              onChange={(e) => {
                const v = e.target.value
                // Keep the length when the start moves.
                const len = toMin(endTime) - toMin(startTime)
                setStart(v)
                if (v) setEnd(fromMin(toMin(v) + len))
              }}
            />
          </div>
          <div className="space-y-1.5">
            <Label>{tr('Ends')}</Label>
            <Input type="time" value={endTime} onChange={(e) => setEnd(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>{tr('Room')}</Label>
            <Input value={room} onChange={(e) => setRoom(e.target.value)} placeholder={paper.className} />
          </div>
        </div>
        {group.length > 0 && moved && (
          <label className="flex items-start gap-2 rounded-md border bg-muted/30 p-2 text-sm">
            <input type="checkbox" className="mt-0.5" checked={withGroup} onChange={(e) => setWithGroup(e.target.checked)} />
            <span>
              {tr('Move the other classes sitting {{subject}} at the same time too', { subject: paper.subject })}
              <span className="block text-xs text-muted-foreground">{group.map((g) => g.className).join(', ')}</span>
            </span>
          </label>
        )}
        <div className="space-y-1.5">
          <Label>
            {tr('Invigilators')} {picked.length ? <span className="text-muted-foreground">({picked.length})</span> : null}
          </Label>
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={tr('Search staff')} className="h-8" />
          <div className="max-h-56 overflow-y-auto rounded-md border">
            {shown.map((s) => {
              const on = picked.includes(s.id)
              const elsewhere = busy.get(s.id)
              return (
                <label key={s.id} className={cn('flex cursor-pointer items-center gap-2 border-b px-2 py-1.5 text-sm last:border-0 hover:bg-accent/50', elsewhere && !on && 'opacity-60')}>
                  <input type="checkbox" checked={on} onChange={() => setPicked(on ? picked.filter((x) => x !== s.id) : [...picked, s.id])} />
                  <span className="flex-1">{s.fullname}</span>
                  {elsewhere ? <span className="text-xs text-amber-700 dark:text-amber-400">{tr('In {{class}} then', { class: elsewhere })}</span> : null}
                </label>
              )
            })}
            {!shown.length && <p className="p-2 text-sm text-muted-foreground">{tr('No staff found')}</p>}
          </div>
        </div>
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          {tr('Cancel')}
        </Button>
        <Button onClick={() => save.mutate()} disabled={save.isPending || !date || !startTime || !endTime}>
          {save.isPending ? <Loader2 className="me-1.5 size-4 animate-spin" /> : null}
          {tr('Save')}
        </Button>
      </DialogFooter>
    </>
  )
}

const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
const fromMin = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
