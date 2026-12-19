import { useState } from 'react'
import { Eye, EyeOff, Loader2, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { CustomSelect } from '@/components/ui/custom-select'
import { confirmDialog } from '@/components/ui/confirm-dialog'
import { cn } from '@/lib/utils'
import { ScoreSheet } from './score-sheet'
import { SHEET_STYLE, fmtDate, useKitAction, useKitQuery } from './shared'
import type { Base, SemesterList, SheetStatus, SheetsBoard } from './shared'

import { tr } from '@/lib/i18n'

/** Pick a semester (current by default). */
export function SemesterPicker({ base, value, onChange }: { base: Base; value: string; onChange: (id: string) => void }) {
  const { data } = useKitQuery<SemesterList>(base, '/semesters')
  const items = (data?.sessions ?? []).flatMap((s) => s.semesters.map((m) => ({ label: `${s.name} ${m.name}${m.isCurrent ? ' (current)' : ''}`, value: m.id })))
  return <CustomSelect fieldClassName="w-full sm:w-72" value={value} onValueChange={onChange} items={[{ label: 'Current semester', value: '' }, ...items]} />
}

/** Exam officer: every course's score sheet this semester, approval, and releasing results. */
export function ResultsBoard({ base }: { base: Base }) {
  const [semesterId, setSemesterId] = useState('')
  const [status, setStatus] = useState<SheetStatus | ''>('SUBMITTED')
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState<{ courseId: string; semesterId: string } | null>(null)
  const { data, isLoading } = useKitQuery<SheetsBoard>(base, '/sheets', { semesterId: semesterId || undefined })
  const release = useKitAction<{ id: string; released: boolean }>(base, 'post', (b) => `/semesters/${b.id}/release`, { success: 'Updated' })

  if (open) return <ScoreSheet base={base} courseId={open.courseId} semesterId={open.semesterId} onBack={() => setOpen(null)} />

  const sheets = (data?.sheets ?? []).filter((s) => (!status || s.status === status) && (!search.trim() || `${s.code} ${s.title}`.toLowerCase().includes(search.trim().toLowerCase())))
  const total = data?.sheets.length ?? 0
  const approved = data?.counts.APPROVED ?? 0

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <SemesterPicker base={base} value={semesterId} onChange={setSemesterId} />
        {data?.semester && (
          <Button
            variant={data.semester.resultsReleased ? 'outline' : 'default'}
            className="ms-auto gap-1.5"
            disabled={release.isPending}
            onClick={() => {
              const sem = data.semester!
              void confirmDialog(
                sem.resultsReleased
                  ? { title: 'Hide results from students?', description: 'Students will stop seeing this semester’s results until you release them again.', confirmText: 'Hide results' }
                  : {
                      title: `Release ${sem.name} results?`,
                      description: `${approved} of ${total} courses are approved. Students will see their approved results, GPA and CGPA. Courses approved later show up as they’re approved.`,
                      confirmText: 'Release',
                    },
              ).then((ok) => {
                if (ok) release.mutate({ id: sem.id, released: !sem.resultsReleased })
              })
            }}
          >
            {data.semester.resultsReleased ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            {data.semester.resultsReleased ? 'Hide results' : 'Release results to students'}
          </Button>
        )}
      </div>

      {data?.semester && (
        <div className="flex flex-wrap items-center gap-2">
          {(['SUBMITTED', 'DRAFT', 'APPROVED'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatus(status === s ? '' : s)}
              className={cn('rounded-full border px-3 py-1 text-xs transition-colors', status === s ? 'border-primary bg-primary/10 font-medium text-primary' : 'text-muted-foreground hover:bg-muted')}
            >
              {SHEET_STYLE[s].label} · {data.counts[s] ?? 0}
            </button>
          ))}
          <span className={cn('rounded-full px-2.5 py-1 text-[11px] font-medium', data.semester.resultsReleased ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-muted text-muted-foreground')}>
            {data.semester.resultsReleased ? 'Released to students' : 'Not released yet'}
          </span>
          <div className="relative ms-auto w-full sm:w-56">
            <Search className="pointer-events-none absolute start-2.5 top-2.5 size-4 text-muted-foreground" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={tr('Course…')} className="ps-8" />
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="flex justify-center p-16">
          <Loader2 className="size-7 animate-spin text-primary" />
        </div>
      ) : !data?.semester ? (
        <p className="rounded-2xl border border-dashed p-10 text-center text-sm text-muted-foreground">{tr('There’s no current semester. Set one under Academic setup → Semesters.')}</p>
      ) : !sheets.length ? (
        <p className="rounded-2xl border border-dashed p-10 text-center text-sm text-muted-foreground">{total ? 'Nothing here.' : 'No courses have students or lecturers this semester yet.'}</p>
      ) : (
        <div className="overflow-hidden rounded-2xl border bg-card">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="bg-muted/50 text-start text-xs text-muted-foreground">
                <tr>
                  <th className="p-3 font-medium">{tr('Course')}</th>
                  <th className="p-3 font-medium">{tr('Lecturers')}</th>
                  <th className="p-3 text-center font-medium">{tr('Students')}</th>
                  <th className="p-3 font-medium">{tr('Status')}</th>
                  <th className="p-3" />
                </tr>
              </thead>
              <tbody>
                {sheets.map((s) => (
                  <tr key={s.courseId} className="border-t hover:bg-muted/30">
                    <td className="p-3">
                      <div className="font-mono text-xs font-semibold">{s.code}</div>
                      <div className="text-xs text-muted-foreground">{s.title}</div>
                    </td>
                    <td className="p-3 text-xs">{s.lecturers.join(', ') || <span className="text-muted-foreground">{tr('None allocated')}</span>}</td>
                    <td className="p-3 text-center tabular-nums">{s.students}</td>
                    <td className="p-3">
                      <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-semibold', SHEET_STYLE[s.status].cls)}>{SHEET_STYLE[s.status].label}</span>
                      {s.submittedAt && s.status !== 'DRAFT' && (
                        <div className="mt-0.5 text-[11px] text-muted-foreground">
                          {s.status === 'APPROVED' ? `by ${s.approvedBy ?? ''}` : `${s.submittedBy ?? ''}, ${fmtDate(s.submittedAt)}`}
                        </div>
                      )}
                    </td>
                    <td className="p-3 text-end">
                      <Button size="sm" variant={s.status === 'SUBMITTED' ? 'default' : 'outline'} onClick={() => setOpen({ courseId: s.courseId, semesterId: data.semester!.id })}>
                        {s.status === 'SUBMITTED' ? 'Review' : 'Open'}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
