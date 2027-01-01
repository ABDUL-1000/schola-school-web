import { useMemo, useState } from 'react'
import { AlertTriangle, BookOpen, Library, Loader2, Pencil, Plus, Search, Trash2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Checkbox } from '@/components/ui/checkbox'
import { CustomSelect } from '@/components/ui/custom-select'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { confirmDialog } from '@/components/ui/confirm-dialog'
import { cn } from '@/lib/utils'
import { levelName, semesterName, useCourses, useCurriculum, useStructure, useTertiaryAction } from './api'
import type { Course, CourseType, CurriculumSemester, Structure } from './api'

import { tr } from '@/lib/i18n'

const LEVEL_ITEMS = [100, 200, 300, 400, 500, 600, 700].map((l) => ({ label: `${l} Level`, value: String(l) }))
const SEM_ITEMS = [
  { label: 'First semester', value: '1' },
  { label: 'Second semester', value: '2' },
  { label: 'Summer semester', value: '3' },
]
const TYPE_STYLE: Record<CourseType, string> = {
  CORE: 'bg-primary/10 text-primary',
  REQUIRED: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  ELECTIVE: 'bg-muted text-muted-foreground',
}

/** The course catalogue, and each programme's curriculum. */
export function CoursesPanel() {
  const [view, setView] = useState<'catalogue' | 'curriculum'>('catalogue')
  const { data: structure } = useStructure()
  return (
    <div className="space-y-4">
      <div className="inline-flex rounded-xl border bg-muted/40 p-1 text-sm">
        {(
          [
            ['catalogue', 'Course catalogue'],
            ['curriculum', 'Programme curriculum'],
          ] as const
        ).map(([v, l]) => (
          <button key={v} type="button" onClick={() => setView(v)} className={cn('rounded-lg px-3 py-1.5 transition-colors', view === v ? 'bg-background font-medium shadow-sm' : 'text-muted-foreground hover:text-foreground')}>
            {l}
          </button>
        ))}
      </div>
      {!structure ? (
        <div className="flex justify-center p-16">
          <Loader2 className="size-7 animate-spin text-primary" />
        </div>
      ) : !structure.faculties.some((f) => f.departments.length) ? (
        <p className="rounded-2xl border border-dashed p-10 text-center text-sm text-muted-foreground">{tr('Add your faculties and departments on the Structure tab first.')}</p>
      ) : view === 'catalogue' ? (
        <Catalogue structure={structure} />
      ) : (
        <CurriculumView structure={structure} />
      )}
    </div>
  )
}

const departmentItems = (s: Structure) => s.faculties.flatMap((f) => f.departments.map((d) => ({ label: d.name, value: d.id })))

function Catalogue({ structure }: { structure: Structure }) {
  const [departmentId, setDepartmentId] = useState('')
  const [level, setLevel] = useState('')
  const [semester, setSemester] = useState('')
  const [search, setSearch] = useState('')
  const { data, isLoading } = useCourses({ departmentId: departmentId || undefined, level: level || undefined, semester: semester || undefined, search: search.trim() || undefined })
  const [editing, setEditing] = useState<Course | 'new' | null>(null)
  const del = useTertiaryAction<{ id: string }>('delete', (b) => `/courses/${b.id}`, { success: 'Course deleted' })
  const courses = data?.courses ?? []
  const units = courses.reduce((s, c) => s + c.creditUnits, 0)

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-2">
        <div className="relative w-full sm:w-56">
          <Search className="pointer-events-none absolute start-2.5 top-2.5 size-4 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={tr('Code or title…')} className="ps-8" />
        </div>
        <CustomSelect fieldClassName="w-full sm:w-52" value={departmentId} onValueChange={setDepartmentId} items={[{ label: 'All departments', value: '' }, ...departmentItems(structure)]} />
        <CustomSelect fieldClassName="w-[48%] sm:w-36" value={level} onValueChange={setLevel} items={[{ label: 'All levels', value: '' }, ...LEVEL_ITEMS]} />
        <CustomSelect fieldClassName="w-[48%] sm:w-44" value={semester} onValueChange={setSemester} items={[{ label: 'Both semesters', value: '' }, ...SEM_ITEMS]} />
        <Button className="ms-auto gap-1.5" onClick={() => setEditing('new')}>
          <Plus className="size-4" />{' '}{tr('Add course')}
        </Button>
      </div>

      <div className="overflow-hidden rounded-2xl border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full min-w-160 text-sm">
            <thead className="bg-muted/50 text-start text-xs text-muted-foreground">
              <tr>
                <th className="p-3 font-medium">{tr('Code')}</th>
                <th className="p-3 font-medium">{tr('Title')}</th>
                <th className="p-3 text-center font-medium">{tr('Units')}</th>
                <th className="p-3 font-medium">{tr('Level · Semester')}</th>
                <th className="p-3 font-medium">{tr('Department')}</th>
                <th className="p-3 font-medium">{tr('Prerequisites')}</th>
                <th className="w-20 p-3" />
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="p-10 text-center">
                    <Loader2 className="mx-auto size-6 animate-spin text-primary" />
                  </td>
                </tr>
              ) : !courses.length ? (
                <tr>
                  <td colSpan={7} className="p-10 text-center text-sm text-muted-foreground">
                    {tr('No courses here yet.')}
                  </td>
                </tr>
              ) : (
                courses.map((c) => (
                  <tr key={c.id} className={cn('border-t hover:bg-muted/30', !c.active && 'opacity-60')}>
                    <td className="whitespace-nowrap p-3 font-mono font-semibold">{c.code}</td>
                    <td className="p-3">{c.title}</td>
                    <td className="p-3 text-center tabular-nums">{c.creditUnits}</td>
                    <td className="p-3 text-xs text-muted-foreground">
                      {c.level} · {semesterName(c.semester)}
                    </td>
                    <td className="p-3 text-xs text-muted-foreground">{c.departmentName}</td>
                    <td className="p-3 font-mono text-xs">{c.prerequisites.join(', ') || '—'}</td>
                    <td className="p-3">
                      <div className="flex justify-end gap-1">
                        <button type="button" onClick={() => setEditing(c)} className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label={tr('Edit {{code}}', { code: c.code })}>
                          <Pencil className="size-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void confirmDialog({ title: `Delete ${c.code}?`, description: 'It is removed from every programme’s curriculum too.', confirmText: 'Delete', danger: true }).then((ok) => {
                              if (ok) del.mutate({ id: c.id })
                            })
                          }
                          className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-destructive"
                          aria-label={tr('Delete {{code}}', { code: c.code })}
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {courses.length > 0 && (
          <div className="border-t bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
            {tr('{{length}} course{{value}} · {{units}} credit units', { length: courses.length, value: courses.length === 1 ? '' : 's', units: units })}
          </div>
        )}
      </div>

      {editing && <CourseDialog course={editing === 'new' ? null : editing} structure={structure} onClose={() => setEditing(null)} />}
    </div>
  )
}

function CourseDialog({ course, structure, onClose }: { course: Course | null; structure: Structure; onClose: () => void }) {
  const [form, setForm] = useState({
    code: course?.code ?? '',
    title: course?.title ?? '',
    creditUnits: String(course?.creditUnits ?? 3),
    level: String(course?.level ?? 100),
    semester: String(course?.semester ?? 1),
    departmentId: course?.departmentId ?? '',
    description: course?.description ?? '',
  })
  const [prereq, setPrereq] = useState<Array<string>>(course?.prerequisiteIds ?? [])
  const [find, setFind] = useState('')
  const { data: all } = useCourses({})
  const allCourses = all?.courses ?? []
  const matches = useMemo(() => {
    const t = find.trim().toLowerCase()
    return t ? allCourses.filter((c) => c.id !== course?.id && !prereq.includes(c.id) && `${c.code} ${c.title}`.toLowerCase().includes(t)).slice(0, 6) : []
  }, [find, allCourses, prereq, course?.id])
  const save = useTertiaryAction<object>(course ? 'patch' : 'post', () => `/courses${course ? `/${course.id}` : ''}`, { success: 'Course saved', error: 'Could not save the course', onDone: onClose })
  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }))

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{course ? `Edit ${course.code}` : 'Add a course'}</DialogTitle>
          <DialogDescription>{tr('The department that teaches it owns it; any programme can include it in its curriculum.')}</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            save.mutate({ ...form, creditUnits: Number(form.creditUnits), level: Number(form.level), semester: Number(form.semester), prerequisiteIds: prereq })
          }}
        >
          <div className="grid grid-cols-[120px_1fr] gap-3">
            <div className="space-y-1.5">
              <Label>{tr('Code')}</Label>
              <Input value={form.code} onChange={(e) => set('code', e.target.value)} placeholder={tr('CSC 101')} maxLength={20} autoFocus />
            </div>
            <div className="space-y-1.5">
              <Label>{tr('Title')}</Label>
              <Input value={form.title} onChange={(e) => set('title', e.target.value)} placeholder={tr('Introduction to Computer Science')} maxLength={200} />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label>{tr('Credit units')}</Label>
              <Input type="number" min={0} max={30} value={form.creditUnits} onChange={(e) => set('creditUnits', e.target.value)} />
            </div>
            <CustomSelect label={tr('Level')} value={form.level} onValueChange={(v) => set('level', v)} items={LEVEL_ITEMS} />
            <CustomSelect label={tr('Semester')} value={form.semester} onValueChange={(v) => set('semester', v)} items={SEM_ITEMS.map((s) => ({ ...s, label: s.label.replace(' semester', '') }))} />
          </div>
          <CustomSelect label={tr('Department')} value={form.departmentId} onValueChange={(v) => set('departmentId', v)} items={departmentItems(structure)} />
          <div className="space-y-1.5">
            <Label>{tr('Prerequisites (optional)')}</Label>
            <div className="flex flex-wrap gap-1.5">
              {prereq.map((id) => {
                const c = allCourses.find((x) => x.id === id)
                return (
                  <span key={id} className="inline-flex items-center gap-1 rounded-full bg-primary/10 py-0.5 ps-2.5 pe-1 font-mono text-xs text-primary">
                    {c?.code ?? '…'}
                    <button type="button" onClick={() => setPrereq(prereq.filter((x) => x !== id))} className="rounded-full p-0.5 hover:bg-primary/20" aria-label={tr('Remove')}>
                      <X className="size-3" />
                    </button>
                  </span>
                )
              })}
            </div>
            <div className="relative">
              <Input value={find} onChange={(e) => setFind(e.target.value)} placeholder={tr('Type a course code to add…')} />
              {matches.length > 0 && (
                <div className="absolute z-20 mt-1 w-full overflow-hidden rounded-lg border bg-popover shadow-lg">
                  {matches.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setPrereq([...prereq, c.id])
                        setFind('')
                      }}
                      className="block w-full px-3 py-2 text-start text-sm hover:bg-muted"
                    >
                      <span className="font-mono font-semibold">{c.code}</span> {c.title}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>{tr('Description (optional)')}</Label>
            <Textarea rows={2} value={form.description} onChange={(e) => set('description', e.target.value)} maxLength={4000} />
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              {tr('Cancel')}
            </Button>
            <Button type="submit" disabled={save.isPending} className="gap-1.5">
              {save.isPending && <Loader2 className="size-4 animate-spin" />}{' '}{tr('Save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function CurriculumView({ structure }: { structure: Structure }) {
  const programmes = structure.faculties.flatMap((f) => f.departments.flatMap((d) => d.programmes.map((p) => ({ label: `${p.award} ${p.name}`, value: p.id }))))
  const [programmeId, setProgrammeId] = useState<string>(programmes[0]?.value ?? '')
  const { data, isLoading } = useCurriculum(programmeId || null)
  const [adding, setAdding] = useState<CurriculumSemester | null>(null)
  const update = useTertiaryAction<{ id: string; type: CourseType }>('patch', (b) => `/curriculum/${b.id}`)
  const remove = useTertiaryAction<{ id: string }>('delete', (b) => `/curriculum/${b.id}`, { success: 'Removed from the curriculum' })

  if (!programmes.length) return <p className="rounded-2xl border border-dashed p-10 text-center text-sm text-muted-foreground">{tr('Add a programme on the Structure tab first.')}</p>

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <CustomSelect fieldClassName="w-full sm:w-80" value={programmeId} onValueChange={setProgrammeId} items={programmes} />
        {data && (
          <span className="text-xs text-muted-foreground">
            {tr('Each semester: {{min}}–{{max}} credit units (set in Grading rules)', { min: data.limits.min, max: data.limits.max })}
          </span>
        )}
      </div>
      {isLoading || !data ? (
        <div className="flex justify-center p-16">
          <Loader2 className="size-7 animate-spin text-primary" />
        </div>
      ) : (
        data.programme.levels.map((level) => (
          <section key={level} className="space-y-2">
            <h3 className="text-sm font-semibold">{levelName(level, data.programme.levelNames)}</h3>
            <div className="grid gap-3 md:grid-cols-2">
              {data.semesters
                .filter((s) => s.level === level)
                .map((s) => (
                  <div key={`${s.level}-${s.semester}`} className="flex flex-col rounded-2xl border bg-card">
                    <div className="flex items-center justify-between gap-2 border-b px-3 py-2">
                      <span className="text-sm font-medium">{semesterName(s.semester)}</span>
                      <span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums', s.warning ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300' : 'bg-muted text-muted-foreground')}>
                        {tr('{{creditUnits}} units', { creditUnits: s.creditUnits })}
                      </span>
                    </div>
                    <div className="flex-1 divide-y">
                      {s.courses.map((c) => (
                        <div key={c.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                          <span className="w-20 shrink-0 font-mono text-xs font-semibold">{c.code}</span>
                          <span className="min-w-0 flex-1 truncate" title={c.title}>
                            {c.title}
                          </span>
                          <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{c.creditUnits}u</span>
                          <select
                            value={c.type}
                            onChange={(e) => update.mutate({ id: c.id, type: e.target.value as CourseType })}
                            className={cn('h-6 shrink-0 cursor-pointer rounded-full border-0 px-2 text-[10px] font-semibold outline-none', TYPE_STYLE[c.type])}
                            aria-label={tr('{{code}} type', { code: c.code })}
                          >
                            <option value="CORE">{tr('Core')}</option>
                            <option value="REQUIRED">{tr('Required')}</option>
                            <option value="ELECTIVE">{tr('Elective')}</option>
                          </select>
                          <button type="button" onClick={async () => { if (await confirmDialog({ title: tr('Remove {{code}}?', { code: c.code }), confirmText: tr('Remove'), danger: true })) remove.mutate({ id: c.id }) }} className="shrink-0 rounded p-1 text-muted-foreground hover:bg-muted hover:text-destructive" aria-label={tr('Remove {{code}}', { code: c.code })}>
                            <X className="size-3.5" />
                          </button>
                        </div>
                      ))}
                      {!s.courses.length && <p className="px-3 py-4 text-center text-xs text-muted-foreground">{tr('No courses yet.')}</p>}
                    </div>
                    {s.warning && (
                      <p className="flex items-center gap-1.5 border-t bg-amber-500/5 px-3 py-1.5 text-[11px] text-amber-700 dark:text-amber-300">
                        <AlertTriangle className="size-3.5 shrink-0" /> {s.warning}
                      </p>
                    )}
                    <button type="button" onClick={() => setAdding(s)} className="flex items-center justify-center gap-1.5 border-t py-2 text-xs font-medium text-primary hover:bg-primary/5">
                      <Plus className="size-3.5" />{' '}{tr('Add courses')}
                    </button>
                  </div>
                ))}
            </div>
          </section>
        ))
      )}
      {adding && data && <AddCoursesDialog programmeId={programmeId} slot={adding} existing={data.semesters.flatMap((s) => s.courses.map((c) => c.courseId))} onClose={() => setAdding(null)} />}
    </div>
  )
}

function AddCoursesDialog({ programmeId, slot, existing, onClose }: { programmeId: string; slot: CurriculumSemester; existing: Array<string>; onClose: () => void }) {
  const [search, setSearch] = useState('')
  const [onlySlot, setOnlySlot] = useState(true)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [type, setType] = useState<CourseType>('CORE')
  const { data, isLoading } = useCourses(onlySlot ? { level: String(slot.level), semester: String(slot.semester) } : {})
  const list = (data?.courses ?? []).filter((c) => !existing.includes(c.id) && (!search.trim() || `${c.code} ${c.title}`.toLowerCase().includes(search.trim().toLowerCase())))
  const add = useTertiaryAction<object, { added: number }>('post', () => `/programmes/${programmeId}/curriculum`, { success: (r) => `${r.added} course${r.added === 1 ? '' : 's'} added`, onDone: onClose })
  const units = list.filter((c) => picked.has(c.id)).reduce((s, c) => s + c.creditUnits, 0)

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {tr('Add courses · {{level}} Level, {{toLowerCase}}', { level: slot.level, toLowerCase: semesterName(slot.semester).toLowerCase() })}
          </DialogTitle>
          <DialogDescription>{tr('Courses from any department can be added, e.g. GST or MTH courses.')}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute start-2.5 top-2.5 size-4 text-muted-foreground" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={tr('Search…')} className="ps-8" autoFocus />
          </div>
          <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Checkbox checked={onlySlot} onCheckedChange={(c) => setOnlySlot(!!c)} />{' '}{tr('Only {{level}} Level, this semester', { level: slot.level })}
          </label>
        </div>
        <div className="max-h-72 divide-y overflow-y-auto rounded-xl border">
          {isLoading ? (
            <div className="flex justify-center p-8">
              <Loader2 className="size-5 animate-spin text-primary" />
            </div>
          ) : !list.length ? (
            <p className="flex flex-col items-center gap-2 p-8 text-center text-sm text-muted-foreground">
              <Library className="size-6" />{' '}{tr('No courses to add. Add them in the Course catalogue first.')}
            </p>
          ) : (
            list.map((c) => (
              <label key={c.id} className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-muted/50">
                <Checkbox
                  checked={picked.has(c.id)}
                  onCheckedChange={(v) =>
                    setPicked((s) => {
                      const n = new Set(s)
                      if (v) n.add(c.id)
                      else n.delete(c.id)
                      return n
                    })
                  }
                />
                <span className="w-20 shrink-0 font-mono text-xs font-semibold">{c.code}</span>
                <span className="min-w-0 flex-1 truncate">{c.title}</span>
                <span className="shrink-0 text-xs text-muted-foreground">{c.creditUnits}u</span>
              </label>
            ))
          )}
        </div>
        <DialogFooter className="items-center gap-2 sm:justify-between">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <BookOpen className="size-3.5" />{' '}{tr('{{size}} picked · {{units}} units ·', { size: picked.size, units: units })}
            <select value={type} onChange={(e) => setType(e.target.value as CourseType)} className="h-7 rounded-md border bg-background px-2 text-xs">
              <option value="CORE">{tr('as Core')}</option>
              <option value="REQUIRED">{tr('as Required')}</option>
              <option value="ELECTIVE">{tr('as Elective')}</option>
            </select>
          </div>
          <Button disabled={!picked.size || add.isPending} onClick={() => add.mutate({ courseIds: [...picked], type, level: slot.level, semester: slot.semester })} className="gap-1.5">
            {add.isPending && <Loader2 className="size-4 animate-spin" />}{' '}{tr('Add {{value}}', { value: picked.size || '' })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
