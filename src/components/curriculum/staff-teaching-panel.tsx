import { useMemo, useState } from 'react'
import { BookOpen, CalendarClock, Loader2, Plus, Search, X } from 'lucide-react'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  LEVELS,
  levelKey,
  sortClasses,
  useAllClasses,
  useAllSubjects,
  clashInfo,
  useAssignTeaching,
  useSetFormClass,
  useSetTeachingSlots,
  useStaffTeaching,
  useUnassignTeaching,
  type LessonSlot,
  type LevelKey,
} from '@/hooks/queries/curriculum.queries'
import { confirmDialog } from '@/components/ui/confirm-dialog'
import { SlotPicker, keyToSlot, slotKey } from './slot-picker'
import { askReplace, takenOf } from '@/lib/teacher-taken'

import { tr } from '@/lib/i18n'

const dayShort = (d: string) => d.charAt(0) + d.slice(1, 3).toLowerCase()
const lessonText = (l: LessonSlot) => `${dayShort(l.day)} ${l.startTime}`
const errorText = (e: any, fallback: string) => e?.response?.data?.message || e?.message || fallback

const fieldSelect =
  'h-9 w-full rounded-md border border-input bg-background px-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-50'

/** What a teacher teaches (subjects × classes) and the class they're form master of. */
export function StaffTeachingPanel({ staffId, staffName }: { staffId: string; staffName: string }) {
  const { data, isLoading } = useStaffTeaching(staffId)
  const { data: classes = [] } = useAllClasses()
  const unassign = useUnassignTeaching(staffId)
  const setForm = useSetFormClass(staffId)
  const [assignOpen, setAssignOpen] = useState(false)
  const [periodsFor, setPeriodsFor] = useState<PeriodsTarget | null>(null)

  const bySubject = useMemo(() => {
    const m = new Map<string, Array<PeriodsTarget & { lessons: Array<LessonSlot> }>>()
    for (const a of data?.assignments || []) {
      const list = m.get(a.subject.name) || []
      list.push({ id: a.id, className: a.class.name, classId: a.class.id, subjectId: a.subject.id, subjectName: a.subject.name, lessons: a.lessons || [] })
      m.set(a.subject.name, list)
    }
    return [...m.entries()]
  }, [data])
  const weekly = (data?.assignments || []).reduce((n, a) => n + (a.lessons?.length || 0), 0)

  const changeFormClass = async (classId: string) => {
    const target = classes.find((c) => c.id === classId)
    const current = target?.classLeads?.[0]?.staff
    let replace = false
    if (current && current.id !== staffId) {
      if (!(await confirmDialog({ title: `Make ${staffName} form master of ${target.name}?`, description: `${current.fullname} is the form master now and will be replaced.`, confirmText: 'Replace' }))) return
      replace = true
    }
    try {
      const res = await setForm.mutateAsync({ classId: classId || null, replace })
      toast.success(res.message)
    } catch (e: any) {
      toast.error(e?.message || tr('Could not change the form class'))
    }
  }

  return (
    <section className="space-y-4 rounded-xl border p-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h3 className="flex items-center gap-2 font-semibold">
            <BookOpen className="size-4 text-primary" />{' '}{tr('Subjects & classes')}
          </h3>
          <p className="text-xs text-muted-foreground">
            {data
              ? `${data.counts.subjects} subject${data.counts.subjects === 1 ? '' : 's'} in ${data.counts.classes} class${data.counts.classes === 1 ? '' : 'es'} · ${weekly} lesson${weekly === 1 ? '' : 's'} a week on the timetable`
              : ' '}
          </p>
        </div>
        <Button size="sm" onClick={() => setAssignOpen(true)}>
          <Plus className="me-1.5 size-4" />{' '}{tr('Assign subjects')}
        </Button>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={`form-class-${staffId}`}>{tr('Form master of')}</Label>
        <select
          id={`form-class-${staffId}`}
          className={fieldSelect}
          value={data?.formClass?.id || ''}
          disabled={!data || setForm.isPending}
          onChange={(e) => changeFormClass(e.target.value)}
        >
          <option value="">{tr('Not a form master')}</option>
          {sortClasses(classes).map((c) => {
            const lead = c.classLeads?.[0]?.staff
            return (
              <option key={c.id} value={c.id}>
                {c.name}
                {lead && lead.id !== staffId ? ` (now: ${lead.fullname})` : ''}
              </option>
            )
          })}
        </select>
        <p className="text-xs text-muted-foreground">{tr('A teacher can be form master of only one class.')}</p>
      </div>

      {isLoading ? (
        <Loader2 className="mx-auto size-5 animate-spin text-primary" />
      ) : bySubject.length === 0 ? (
        <p className="rounded-lg bg-muted/40 px-3 py-4 text-center text-sm text-muted-foreground">{tr('No subjects assigned yet.')}</p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {bySubject.map(([subject, list]) => (
            <li key={subject} className="flex flex-col gap-1.5 px-3 py-2.5 sm:flex-row sm:items-center sm:gap-3">
              <span className="text-sm font-medium sm:w-48 sm:shrink-0">{subject}</span>
              <div className="flex flex-wrap gap-1.5">
                {list.map((a) => (
                  <span
                    key={a.id}
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full py-0.5 ps-2.5 pe-1 text-xs',
                      a.lessons.length ? 'bg-primary/10 text-primary' : 'bg-amber-100 text-amber-900 dark:bg-amber-950/50 dark:text-amber-200',
                    )}
                  >
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 hover:underline"
                      title={a.lessons.length ? a.lessons.map(lessonText).join(', ') : tr('Not on the timetable yet')}
                      onClick={() => setPeriodsFor(a)}
                    >
                      {a.className}
                      <span className="inline-flex items-center gap-0.5 opacity-80">
                        <CalendarClock className="size-3" />
                        {a.lessons.length ? `${a.lessons.length}/wk` : 'no periods'}
                      </span>
                    </button>
                    <button
                      type="button"
                      className="rounded-full p-0.5 hover:bg-primary/20"
                      aria-label={tr('Remove {{subject}} in {{className}}', { subject: subject, className: a.className })}
                      disabled={unassign.isPending}
                      onClick={async () => {
                        const ok = await confirmDialog({
                          title: tr('Remove {{subject}} in {{className}} from {{staffName}}?', { subject: subject, className: a.className, staffName: staffName }),
                          description: tr('They will no longer teach it there, and its periods on the timetable are cleared. Scores already entered are kept.'),
                          confirmText: tr('Remove'),
                          danger: true,
                        })
                        if (!ok) return
                        unassign.mutate(a.id, {
                          onSuccess: () => toast.success(tr('{{subject}} in {{className}} removed from {{staffName}}', { subject: subject, className: a.className, staffName: staffName })),
                          onError: (e: any) => toast.error(e?.message || tr('Could not remove')),
                        })
                      }}
                    >
                      <X className="size-3" />
                    </button>
                  </span>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}

      {bySubject.length > 0 && (
        <p className="text-xs text-muted-foreground">{tr('Click a class to see or change the periods it has with {{staffName}}.', { staffName: staffName })}</p>
      )}

      <AssignTeachingDialog open={assignOpen} onClose={() => setAssignOpen(false)} staffId={staffId} staffName={staffName} />
      <PeriodsDialog target={periodsFor} onClose={() => setPeriodsFor(null)} staffId={staffId} staffName={staffName} />
    </section>
  )
}

type PeriodsTarget = { id: string; className: string; classId: string; subjectId: string; subjectName: string }

/** See and change which periods a teacher has for one subject in one class. */
function PeriodsDialog({ target, onClose, staffId, staffName }: { target: PeriodsTarget | null; onClose: () => void; staffId: string; staffName: string }) {
  const save = useSetTeachingSlots(staffId)
  const [value, setValue] = useState<Set<string>>(new Set())
  const [clashes, setClashes] = useState<Set<string>>(new Set())
  const close = () => {
    setValue(new Set())
    setClashes(new Set())
    onClose()
  }
  const submit = async () => {
    if (!target) return
    try {
      const res = await save.mutateAsync({ assignmentId: target.id, slots: [...value].map(keyToSlot) })
      toast.success(res.message)
      close()
    } catch (e) {
      const info = clashInfo(e)
      if (info?.clashes) setClashes(new Set(info.clashes.map(slotKey)))
      toast.error(errorText(e, 'Could not save the periods'))
    }
  }
  return (
    <Dialog open={!!target} onOpenChange={(o) => !o && close()}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>
            {target?.subjectName} in {target?.className}
          </DialogTitle>
          <DialogDescription>
            {tr('Pick the periods {{staffName}} teaches it. Only periods free for both the class and {{staffName2}} can be picked; the timetable updates when you save.', { staffName: staffName, staffName2: staffName })}
          </DialogDescription>
        </DialogHeader>
        {target && (
          <SlotPicker staffId={staffId} classId={target.classId} subjectId={target.subjectId} value={value} onChange={setValue} clashKeys={clashes} />
        )}
        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" onClick={close}>
            {tr('Cancel')}
          </Button>
          <Button onClick={submit} disabled={save.isPending}>
            {save.isPending && <Loader2 className="me-2 size-4 animate-spin" />}
            {tr('Save {{size}} period{{value}}', { size: value.size, value: value.size === 1 ? '' : 's' })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Pick several subjects and several classes; the teacher teaches every pair. */
function AssignTeachingDialog({ open, onClose, staffId, staffName }: { open: boolean; onClose: () => void; staffId: string; staffName: string }) {
  const { data: subjects = [] } = useAllSubjects()
  const { data: classes = [] } = useAllClasses()
  const assign = useAssignTeaching(staffId)
  const [subjectIds, setSubjectIds] = useState<Set<string>>(new Set())
  const [classIds, setClassIds] = useState<Set<string>>(new Set())
  const [search, setSearch] = useState('')
  const [level, setLevel] = useState<LevelKey | ''>('')
  const [perWeek, setPerWeek] = useState(3)
  const [pickMyself, setPickMyself] = useState(false)
  const [slots, setSlots] = useState<Set<string>>(new Set())
  const [clashes, setClashes] = useState<Set<string>>(new Set())

  // One entry per subject name (multi-branch schools list a name per branch).
  const uniqueSubjects = useMemo(() => {
    const m = new Map<string, (typeof subjects)[number]>()
    for (const s of subjects) if (!m.has(s.name.toLowerCase())) m.set(s.name.toLowerCase(), s)
    return [...m.values()].sort((a, b) => a.name.localeCompare(b.name))
  }, [subjects])
  const q = search.trim().toLowerCase()
  const shownSubjects = uniqueSubjects.filter(
    (s) => (!q || s.name.toLowerCase().includes(q)) && (!level || !s.levels?.length || s.levels.includes(level) || subjectIds.has(s.id)),
  )
  const groups = useMemo(() => {
    const out: Array<{ key: string; label: string; items: typeof classes }> = []
    for (const l of [...LEVELS, { key: 'OTHER' as const, label: 'Other classes' }]) {
      const items = sortClasses(classes.filter((c) => (levelKey(c.level, c.name) || 'OTHER') === l.key))
      if (items.length) out.push({ key: l.key, label: l.label, items })
    }
    return out
  }, [classes])

  const toggleIn = (set: Set<string>, id: string, on: boolean) => {
    const next = new Set(set)
    on ? next.add(id) : next.delete(id)
    return next
  }
  const pairs = subjectIds.size * classIds.size
  // Choosing exact periods works for one subject in one class.
  const single = subjectIds.size === 1 && classIds.size === 1
  const choosing = single && pickMyself
  const onlySubject = [...subjectIds].at(0)
  const onlyClass = [...classIds].at(0)

  const close = () => {
    setSubjectIds(new Set())
    setClassIds(new Set())
    setSearch('')
    setPickMyself(false)
    setSlots(new Set())
    setClashes(new Set())
    onClose()
  }

  const submit = async (answer?: { replace?: boolean; skipTaken?: boolean }) => {
    try {
      const res = await assign.mutateAsync({
        subjectIds: [...subjectIds],
        classIds: [...classIds],
        ...(choosing ? { slots: [...slots].map(keyToSlot) } : { periodsPerWeek: perWeek, placeLessons: perWeek > 0 }),
        ...answer,
      })
      const replaced = res.data.replaced
      const short = (res.data.placements || []).filter((p) => p.short > 0)
      const notes = [
        res.data.skipped?.length ? `Left out (already taught): ${res.data.skipped.map((x) => `${x.subject} in ${x.class} (${x.teacher})`).join('; ')}` : '',
        replaced.length ? `Took over from: ${replaced.map((r) => `${r.previousTeacher} (${r.subject}, ${r.class})`).join('; ')}` : '',
        short.length ? 'Some lessons could not be placed: no period is free for both the class and the teacher. Click the class to pick periods, or free some up on the timetable.' : '',
      ].filter(Boolean)
      ;(short.length ? toast.warning : toast.success)(res.message, notes.length ? notes.join(' ') : undefined)
      close()
    } catch (e) {
      // Another teacher has some of these: ask to replace them, or skip those.
      const taken = takenOf(e)
      if (taken?.length && !answer) {
        const pick = await askReplace(taken, { newTeacher: staffName, canSkip: pairs > taken.length })
        if (pick) await submit(pick === 'replace' ? { replace: true } : { skipTaken: true })
        return
      }
      const info = clashInfo(e)
      if (info?.clashes) setClashes(new Set(info.clashes.map(slotKey)))
      toast.error(errorText(e, 'Could not assign'))
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent className="flex max-h-[92vh] flex-col sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{tr('Assign subjects to {{staffName}}', { staffName: staffName })}</DialogTitle>
          <DialogDescription>{tr('Choose subjects and classes. {{staffName}} will teach each subject in each class.', { staffName: staffName })}</DialogDescription>
        </DialogHeader>

        <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto sm:grid-cols-2">
          {/* Subjects */}
          <section className="flex min-h-0 flex-col rounded-lg border">
            <div className="space-y-2 border-b p-2">
              <div className="relative">
                <Search className="pointer-events-none absolute start-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input className="ps-8" placeholder={tr('Search subjects')} value={search} onChange={(e) => setSearch(e.target.value)} />
              </div>
              <div className="flex flex-wrap gap-1">
                {[{ key: '' as const, label: 'All' }, ...LEVELS].map((l) => (
                  <button
                    key={l.key || 'all'}
                    type="button"
                    onClick={() => setLevel(l.key)}
                    className={cn(
                      'rounded-full border px-2 py-0.5 text-[11px]',
                      level === l.key ? 'border-primary bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-muted',
                    )}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="text-xs font-medium text-muted-foreground px-3 pt-2">{tr('Subjects · {{size}} selected', { size: subjectIds.size })}</div>
            <ul className="max-h-72 overflow-y-auto p-1 sm:max-h-none">
              {shownSubjects.map((s) => (
                <li key={s.id}>
                  <label className="flex items-center gap-2.5 rounded px-2 py-1.5 text-sm hover:bg-muted/50">
                    <Checkbox checked={subjectIds.has(s.id)} onCheckedChange={(v) => setSubjectIds((cur) => toggleIn(cur, s.id, v === true))} />
                    {s.name}
                  </label>
                </li>
              ))}
              {shownSubjects.length === 0 && <li className="px-2 py-4 text-center text-sm text-muted-foreground">{tr('No subjects match.')}</li>}
            </ul>
          </section>

          {/* Classes */}
          <section className="flex min-h-0 flex-col rounded-lg border">
            <div className="border-b px-3 py-2.5 text-xs font-medium text-muted-foreground">{tr('Classes · {{size}} selected', { size: classIds.size })}</div>
            <div className="max-h-72 space-y-3 overflow-y-auto p-2 sm:max-h-none">
              {groups.map((g) => {
                const all = g.items.every((c) => classIds.has(c.id))
                return (
                  <div key={g.key}>
                    <label className="flex items-center gap-2.5 px-1 py-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      <Checkbox
                        checked={all}
                        onCheckedChange={(v) =>
                          setClassIds((cur) => {
                            const next = new Set(cur)
                            for (const c of g.items) v === true ? next.add(c.id) : next.delete(c.id)
                            return next
                          })
                        }
                      />
                      {g.label}
                    </label>
                    <div className="grid grid-cols-2 gap-x-2">
                      {g.items.map((c) => (
                        <label key={c.id} className="flex min-w-0 items-center gap-2.5 rounded px-2 py-1.5 text-sm hover:bg-muted/50">
                          <Checkbox checked={classIds.has(c.id)} onCheckedChange={(v) => setClassIds((cur) => toggleIn(cur, c.id, v === true))} />
                          <span className="truncate">{c.name}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
          </section>
        </div>

        <p className="text-xs text-muted-foreground">
          {pairs
            ? `${subjectIds.size} subject${subjectIds.size === 1 ? '' : 's'} × ${classIds.size} class${classIds.size === 1 ? '' : 'es'}. Subjects a class doesn't have yet are added to it. Where another teacher teaches it, ${staffName} takes over.`
            : 'Pick at least one subject and one class.'}
        </p>

        {/* Timetable */}
        {pairs > 0 && (
          <section className="space-y-3 rounded-lg border p-3">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <span className="flex items-center gap-1.5 text-sm font-medium">
                <CalendarClock className="size-4 text-primary" />{' '}{tr('Timetable')}
              </span>
              {!choosing && (
                <label className="flex items-center gap-2 text-sm">
                  {tr('Lessons a week{{value}}', { value: pairs > 1 ? tr('(each)') : '' })}
                  <Input
                    type="number"
                    min={0}
                    max={10}
                    value={perWeek}
                    onChange={(e) => setPerWeek(Math.max(0, Math.min(10, Number(e.target.value) || 0)))}
                    className="h-8 w-16"
                  />
                </label>
              )}
              {single && (
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox checked={pickMyself} onCheckedChange={(v) => setPickMyself(v === true)} />
                  {tr('Choose the periods myself')}
                </label>
              )}
            </div>
            {choosing && onlyClass && onlySubject ? (
              <SlotPicker staffId={staffId} classId={onlyClass} subjectId={onlySubject} value={slots} onChange={setSlots} clashKeys={clashes} />
            ) : (
              <p className="text-xs text-muted-foreground">
                {perWeek > 0
                  ? `Lessons go into periods that are free for both the class and ${staffName}, spread over the week. You can move them later on the timetable${single ? ' or tick “Choose the periods myself”' : ''}.`
                  : 'No lessons will be put on the timetable now.'}
              </p>
            )}
          </section>
        )}
        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" onClick={close}>
            {tr('Cancel')}
          </Button>
          <Button onClick={() => void submit()} disabled={!pairs || assign.isPending || (choosing && slots.size === 0)}>
            {assign.isPending && <Loader2 className="me-2 size-4 animate-spin" />}
            {choosing ? `Assign with ${slots.size} period${slots.size === 1 ? '' : 's'}` : 'Assign'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
