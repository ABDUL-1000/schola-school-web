import { useState } from 'react'
import { Crown, Loader2, Search, X } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { CustomSelect } from '@/components/ui/custom-select'
import { cn } from '@/lib/utils'
import { useStructure } from './api'
import { levelLabel, useKitAction, useKitQuery } from './kit/shared'
import { SemesterPicker } from './kit/results-board'

import { tr } from '@/lib/i18n'
import { confirmDialog } from '@/components/ui/confirm-dialog'

const B = '/school/tertiary' as const

interface Advisers {
  programmes: Array<{ id: string; name: string; department: string; levelNames: Record<string, string> | null; levels: Array<{ level: number; staffId: string | null; staffName: string | null }> }>
}
interface Allocations {
  semester: { id: string; name: string } | null
  courses: Array<{ id: string; code: string; title: string; creditUnits: number; level: number; department: string; students: number; lecturers: Array<{ id: string; staffId: string; name: string; isCoordinator: boolean }> }>
}

/** Level advisers and the lecturers who teach each course this semester. */
export function StaffingPanel() {
  const [view, setView] = useState<'lecturers' | 'advisers'>('lecturers')
  return (
    <div className="space-y-4">
      <div className="inline-flex rounded-xl border bg-muted/40 p-1 text-sm">
        {(
          [
            ['lecturers', 'Course lecturers'],
            ['advisers', 'Level advisers'],
          ] as const
        ).map(([v, l]) => (
          <button key={v} type="button" onClick={() => setView(v)} className={cn('rounded-lg px-3 py-1.5 transition-colors', view === v ? 'bg-background font-medium shadow-sm' : 'text-muted-foreground hover:text-foreground')}>
            {l}
          </button>
        ))}
      </div>
      {view === 'lecturers' ? <Lecturers /> : <AdvisersView />}
    </div>
  )
}

function AdvisersView() {
  const { data, isLoading } = useKitQuery<Advisers>(B, '/advisers')
  const { data: structure } = useStructure()
  const staff = [{ label: 'No adviser', value: '' }, ...(structure?.staff ?? []).map((s) => ({ label: s.name, value: s.id }))]
  const save = useKitAction<{ programmeId: string; level: number; staffId: string | null }>(B, 'put', () => '/advisers', { success: 'Adviser saved' })
  if (isLoading || !data)
    return (
      <div className="flex justify-center p-16">
        <Loader2 className="size-7 animate-spin text-primary" />
      </div>
    )
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">{tr('A level adviser approves course registrations for their programme and level, in the staff portal. The school and exam officers can approve any.')}</p>
      {data.programmes.map((p) => (
        <div key={p.id} className="rounded-2xl border bg-card">
          <div className="border-b px-4 py-2.5">
            <span className="font-medium">{p.name}</span> <span className="text-xs text-muted-foreground">{p.department}</span>
          </div>
          <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
            {p.levels.map((l) => (
              <CustomSelect
                key={l.level}
                label={levelLabel(l.level, p.levelNames)}
                value={l.staffId ?? ''}
                onValueChange={(v) => save.mutate({ programmeId: p.id, level: l.level, staffId: v || null })}
                items={staff}
              />
            ))}
          </div>
        </div>
      ))}
      {!data.programmes.length && <p className="rounded-2xl border border-dashed p-10 text-center text-sm text-muted-foreground">{tr('Add programmes first.')}</p>}
    </div>
  )
}

function Lecturers() {
  const [semesterId, setSemesterId] = useState('')
  const [search, setSearch] = useState('')
  const { data, isLoading } = useKitQuery<Allocations>(B, '/allocations', { semesterId: semesterId || undefined })
  const { data: structure } = useStructure()
  const add = useKitAction<{ courseId: string; semesterId: string; staffId: string }>(B, 'post', () => '/allocations', { success: 'Lecturer added' })
  const remove = useKitAction<{ id: string }>(B, 'delete', (b) => `/allocations/${b.id}`)
  const coord = useKitAction<{ id: string; isCoordinator: boolean }>(B, 'patch', (b) => `/allocations/${b.id}`, { success: 'Coordinator changed' })
  const courses = (data?.courses ?? []).filter((c) => !search.trim() || `${c.code} ${c.title}`.toLowerCase().includes(search.trim().toLowerCase()))

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <SemesterPicker base={B} value={semesterId} onChange={setSemesterId} />
        <div className="relative w-full sm:w-56">
          <Search className="pointer-events-none absolute start-2.5 top-2.5 size-4 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={tr('Course…')} className="ps-8" />
        </div>
      </div>
      <p className="text-sm text-muted-foreground">
        {tr('Lecturers enter scores for their courses in the staff portal. The coordinator (')}<Crown className="inline size-3.5" />{tr(') submits them to the exam officer.')}
      </p>
      {isLoading ? (
        <div className="flex justify-center p-16">
          <Loader2 className="size-7 animate-spin text-primary" />
        </div>
      ) : !data?.semester ? (
        <p className="rounded-2xl border border-dashed p-10 text-center text-sm text-muted-foreground">{tr('There’s no current semester. Set one on the Semesters tab.')}</p>
      ) : !courses.length ? (
        <p className="rounded-2xl border border-dashed p-10 text-center text-sm text-muted-foreground">{tr('No courses are offered in this semester yet. Add them to a programme’s curriculum.')}</p>
      ) : (
        <div className="divide-y overflow-hidden rounded-2xl border bg-card">
          {courses.map((c) => (
            <div key={c.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-[200px] flex-1">
                <div>
                  <span className="font-mono text-sm font-semibold">{c.code}</span> <span className="text-sm">{c.title}</span>
                </div>
                <div className="text-xs text-muted-foreground">
                  {tr('{{department}} · {{level}} Level · {{creditUnits}} units · {{students}} student{{value}}', { department: c.department, level: c.level, creditUnits: c.creditUnits, students: c.students, value: c.students === 1 ? '' : 's' })}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {c.lecturers.map((l) => (
                  <span key={l.id} className={cn('inline-flex items-center gap-1 rounded-full border py-0.5 ps-1.5 pe-1 text-xs', l.isCoordinator && 'border-primary/40 bg-primary/5')}>
                    <button type="button" title={l.isCoordinator ? tr('Coordinator') : tr('Make coordinator')} onClick={() => !l.isCoordinator && coord.mutate({ id: l.id, isCoordinator: true })} className={cn('rounded-full p-0.5', l.isCoordinator ? 'text-primary' : 'text-muted-foreground/50 hover:text-primary')}>
                      <Crown className="size-3" />
                    </button>
                    {l.name}
                    <button type="button" onClick={async () => { if (await confirmDialog({ title: tr('Remove {{name}} from this course?', { name: l.name }), confirmText: tr('Remove'), danger: true })) remove.mutate({ id: l.id }) }} className="rounded-full p-0.5 text-muted-foreground hover:bg-muted hover:text-destructive" aria-label={tr('Remove {{name}}', { name: l.name })}>
                      <X className="size-3" />
                    </button>
                  </span>
                ))}
                <CustomSelect
                  fieldClassName="w-40"
                  className="h-7 text-xs"
                  value=""
                  placeholder={tr('Add lecturer')}
                  onValueChange={(v) => v && add.mutate({ courseId: c.id, semesterId: data.semester!.id, staffId: v })}
                  items={[{ label: '+ Add lecturer', value: '' }, ...(structure?.staff ?? []).filter((s) => !c.lecturers.some((l) => l.staffId === s.id)).map((s) => ({ label: s.name, value: s.id }))]}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
