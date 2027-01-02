import { useEffect, useMemo, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, CalendarClock, Loader2, Search } from 'lucide-react'
import { api } from '@/lib/api'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { SlotPicker, keyToSlot } from './slot-picker'
import { askReplace, takenOf } from '@/lib/teacher-taken'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import {
  LEVEL_LABEL,
  levelKey,
  sortClasses,
  useAllClasses,
  useAllStaff,
  useAllSubjects,
  useClassSubjects,
  useSetClassSubjects,
  clashInfo,
  type ClassSubjectsResponse,
  type LevelKey,
} from '@/hooks/queries/curriculum.queries'

import { tr } from '@/lib/i18n'

const fieldSelect =
  'h-9 w-full min-w-0 rounded-md border border-input bg-background px-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-50'

/**
 * Pick a class's subjects in one go: tick all / some, choose each subject's
 * teacher, and optionally give the same subjects to other classes.
 */
export function ClassSubjectsSheet({ classId, onClose }: { classId: string | null; onClose: () => void }) {
  const { data, isLoading } = useClassSubjects(classId)
  const { data: allSubjects = [] } = useAllSubjects()
  const { data: allClasses = [] } = useAllClasses()
  const { data: staff = [] } = useAllStaff()
  const save = useSetClassSubjects()
  const qc = useQueryClient()

  const cls = data?.class
  const classLevel: LevelKey | null = cls ? cls.levelKey || levelKey(cls.level, cls.name) : null

  // subjectId → teacher id ('' = no teacher yet)
  const [picked, setPicked] = useState<Map<string, string>>(new Map())
  const [onlyLevel, setOnlyLevel] = useState(true)
  const [search, setSearch] = useState('')
  const [also, setAlso] = useState<Set<string>>(new Set())
  const [copyTeachers, setCopyTeachers] = useState(true)
  // Periods picked here (optional): subjectId → slot keys, saved after the subjects.
  const [slots, setSlots] = useState<Map<string, Set<string>>>(new Map())
  const [periodsFor, setPeriodsFor] = useState<{ subjectId: string; name: string; staffId: string } | null>(null)
  const [savingPeriods, setSavingPeriods] = useState(false)

  // Load the class's current subjects.
  useEffect(() => {
    if (!data) return
    setPicked(new Map(data.subjects.map((s) => [s.subjectId, s.teacher?.id || ''])))
    setSearch('')
    setAlso(new Set())
    setCopyTeachers(true)
    setSlots(new Map())
  }, [data])

  /** Periods already picked (not saved yet) for the class's other subjects: slot key → subject name. */
  const reservedFor = (subjectId?: string) => {
    const held = new Map<string, string>()
    for (const [sid, keys] of slots) {
      if (sid === subjectId || !picked.has(sid)) continue
      const name = allSubjects.find((s) => s.id === sid)?.name ?? tr('another subject')
      for (const k of keys) held.set(k, name)
    }
    return held
  }
  const periodsNow = (subjectId: string) => data?.subjects.find((x) => x.subjectId === subjectId)?.periods ?? 0
  const setTeacher = (subjectId: string, staffId: string) => {
    setPicked((cur) => new Map(cur).set(subjectId, staffId))
    // Periods were picked for the old teacher's free time: pick again for the new one.
    setSlots((cur) => {
      if (!cur.has(subjectId)) return cur
      const next = new Map(cur)
      next.delete(subjectId)
      return next
    })
  }

  const branchSubjects = useMemo(
    () => allSubjects.filter((s) => s.branchId === cls?.branchId).sort((a, b) => a.name.localeCompare(b.name)),
    [allSubjects, cls?.branchId],
  )
  const hasLevelTags = branchSubjects.some((s) => s.levels?.length)
  const levelFilterOn = onlyLevel && !!classLevel && hasLevelTags
  const q = search.trim().toLowerCase()
  const visible = branchSubjects.filter(
    (s) =>
      (!levelFilterOn || !s.levels?.length || s.levels.includes(classLevel) || picked.has(s.id)) &&
      (!q || s.name.toLowerCase().includes(q)),
  )
  const allVisiblePicked = visible.length > 0 && visible.every((s) => picked.has(s.id))
  const removed = (data?.subjects || []).filter((s) => !picked.has(s.subjectId))

  const toggle = (id: string, on: boolean) =>
    setPicked((cur) => {
      const next = new Map(cur)
      if (on) next.set(id, cur.get(id) ?? '')
      else next.delete(id)
      return next
    })
  const toggleAllVisible = (on: boolean) =>
    setPicked((cur) => {
      const next = new Map(cur)
      for (const s of visible) on ? next.set(s.id, cur.get(s.id) ?? '') : next.delete(s.id)
      return next
    })

  const otherClasses = sortClasses(allClasses.filter((c) => c.id !== classId))
  const sameLevel = otherClasses.filter((c) => classLevel && levelKey(c.level, c.name) === classLevel)

  /** After the subjects are saved: put the picked periods on the timetable, subject by subject. */
  const savePeriods = async (id: string) => {
    const wanted = [...slots].filter(([subjectId]) => picked.get(subjectId))
    if (!wanted.length) return { saved: 0, failed: [] as Array<string> }
    setSavingPeriods(true)
    const fresh = (await api.get(`/school/class/${id}/subjects`)).data?.data as ClassSubjectsResponse
    const failed: Array<string> = []
    const stillPending = new Map<string, Set<string>>()
    let saved = 0
    for (const [subjectId, keys] of wanted) {
      const staffId = picked.get(subjectId)!
      const row = fresh.subjects.find((x) => x.subjectId === subjectId && x.teacher?.id === staffId)
      const name = branchSubjects.find((x) => x.id === subjectId)?.name ?? tr('A subject')
      try {
        if (!row) throw new Error(tr('not found'))
        await api.put(`/school/staff/${staffId}/teaching/${row.assignmentId}/slots`, { slots: [...keys].map(keyToSlot) })
        saved++
      } catch (e) {
        const clashes = clashInfo(e)?.clashes?.length
        failed.push(clashes ? tr('{{name}} ({{n}} period(s) no longer free)', { name, n: clashes }) : name)
        stillPending.set(subjectId, keys)
      }
    }
    setSlots(stillPending)
    setSavingPeriods(false)
    for (const k of [['timetable'], ['teaching-slots'], ['class-subjects'], ['staff-teaching']]) void qc.invalidateQueries({ queryKey: k })
    return { saved, failed }
  }

  const submit = async (replace?: boolean) => {
    if (!classId) return
    try {
      const res = await save.mutateAsync({
        classId,
        subjects: [...picked].map(([subjectId, staffId]) => ({ subjectId, staffId: staffId || null })),
        alsoClassIds: [...also],
        copyTeachers,
        replace,
      })
      const periods = await savePeriods(classId).catch(() => ({ saved: 0, failed: [tr('the periods')] }))
      if (periods.failed.length) {
        // The subjects are saved; keep the sheet open so the periods can be picked again.
        toast.error(tr('Subjects saved, but the periods for {{names}} couldn’t be set. Pick them again and save.', { names: periods.failed.join(', ') }))
        return
      }
      toast.success(periods.saved ? tr('{{message}} Periods set for {{n}} subject(s).', { message: res.message || tr('Subjects saved.'), n: periods.saved }) : res.message || tr('Subjects saved'))
      onClose()
    } catch (e: any) {
      setSavingPeriods(false)
      // Some subjects already have another teacher: ask before replacing them.
      const taken = takenOf(e)
      if (taken?.length && !replace) {
        if ((await askReplace(taken)) === 'replace') await submit(true)
        return
      }
      toast.error(e?.message || tr('Could not save the subjects'))
    }
  }

  return (
    <Sheet open={!!classId} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-xl">
        <SheetHeader className="border-b px-4 py-4">
          <SheetTitle>{cls ? `${cls.name} subjects` : 'Class subjects'}</SheetTitle>
          <SheetDescription>{tr('Tick the subjects this class offers and choose who teaches each one.')}</SheetDescription>
        </SheetHeader>

        {isLoading || !cls ? (
          <Loader2 className="mx-auto mt-10 size-5 animate-spin text-primary" />
        ) : (
          <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4">
            {/* Filters */}
            <div className="space-y-2">
              <div className="relative">
                <Search className="pointer-events-none absolute start-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input className="ps-8" placeholder={tr('Search subjects')} value={search} onChange={(e) => setSearch(e.target.value)} />
              </div>
              {classLevel && hasLevelTags && (
                <div className="flex flex-wrap gap-1.5 text-xs">
                  {[true, false].map((only) => (
                    <button
                      key={String(only)}
                      type="button"
                      onClick={() => setOnlyLevel(only)}
                      className={cn(
                        'rounded-full border px-3 py-1',
                        onlyLevel === only ? 'border-primary bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-muted',
                      )}
                    >
                      {only ? `${LEVEL_LABEL[classLevel]} subjects` : 'All subjects'}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Subject list */}
            <section className="rounded-lg border">
              <label className="flex items-center gap-3 border-b bg-muted/40 px-3 py-2.5 text-sm font-medium">
                <Checkbox checked={allVisiblePicked} onCheckedChange={(v) => toggleAllVisible(v === true)} />
                <span className="flex-1">{tr('Select all{{value}}', { value: q || levelFilterOn ? tr('shown') : '' })}</span>
                <span className="text-xs font-normal text-muted-foreground">
                  {tr('{{size}} selected', { size: picked.size })}
                </span>
              </label>
              {branchSubjects.length === 0 ? (
                <p className="px-3 py-6 text-center text-sm text-muted-foreground">
                  {tr('No subjects yet. Add subjects (or the default Nigerian subjects) on the Subjects page first.')}
                </p>
              ) : visible.length === 0 ? (
                <p className="px-3 py-6 text-center text-sm text-muted-foreground">{tr('No subjects match.')}</p>
              ) : (
                <ul className="divide-y">
                  {visible.map((s) => {
                    const on = picked.has(s.id)
                    return (
                      <li key={s.id} className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center">
                        <label className="flex min-w-0 flex-1 items-center gap-3 text-sm">
                          <Checkbox checked={on} onCheckedChange={(v) => toggle(s.id, v === true)} />
                          <span className={cn('truncate', !on && 'text-muted-foreground')}>{s.name}</span>
                        </label>
                        {on && (
                          <div className="flex items-center gap-2">
                          <select
                            aria-label={tr('Teacher for {{name}}', { name: s.name })}
                            className={cn(fieldSelect, 'sm:w-52')}
                            value={picked.get(s.id) || ''}
                            onChange={(e) => setTeacher(s.id, e.target.value)}
                          >
                            <option value="">{tr('No teacher yet')}</option>
                            {staff.map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.fullname}
                              </option>
                            ))}
                          </select>
                          <PeriodsButton
                            teacherId={picked.get(s.id) || ''}
                            pending={slots.get(s.id)}
                            current={periodsNow(s.id)}
                            teacherChanged={(data.subjects.find((x) => x.subjectId === s.id)?.teacher?.id || '') !== (picked.get(s.id) || '')}
                            onOpen={() => setPeriodsFor({ subjectId: s.id, name: s.name, staffId: picked.get(s.id) || '' })}
                          />
                          </div>
                        )}
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>

            <p className="-mt-2 text-xs text-muted-foreground">
              {tr('Periods are optional: pick them now, or set the timetable up later.')}
            </p>

            {removed.length > 0 && (
              <div className="flex gap-2 rounded-md bg-amber-50 p-3 text-xs text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
                <AlertTriangle className="size-4 shrink-0" />
                <span>
                  {tr('Saving removes {{join}} from {{name}}. Scores already entered are kept.', { join: removed.map((r) => r.name).join(', '), name: cls.name })}
                </span>
              </div>
            )}

            {/* Copy to other classes */}
            {otherClasses.length > 0 && (
              <section className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-medium">{tr('Also give these subjects to')}</div>
                    <p className="text-xs text-muted-foreground">{tr('Their other subjects are kept.')}</p>
                  </div>
                  {sameLevel.length > 0 && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setAlso((cur) =>
                          sameLevel.every((c) => cur.has(c.id))
                            ? new Set([...cur].filter((id) => !sameLevel.some((c) => c.id === id)))
                            : new Set([...cur, ...sameLevel.map((c) => c.id)]),
                        )
                      }
                    >
                      {sameLevel.every((c) => also.has(c.id)) ? 'Clear' : `All ${classLevel ? LEVEL_LABEL[classLevel] : ''}`}
                    </Button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-x-3 gap-y-2 rounded-lg border p-3 sm:grid-cols-3">
                  {otherClasses.map((c) => (
                    <label key={c.id} className="flex min-w-0 items-center gap-2 text-sm">
                      <Checkbox
                        checked={also.has(c.id)}
                        onCheckedChange={(v) =>
                          setAlso((cur) => {
                            const next = new Set(cur)
                            v === true ? next.add(c.id) : next.delete(c.id)
                            return next
                          })
                        }
                      />
                      <span className="truncate">{c.name}</span>
                    </label>
                  ))}
                </div>
                {also.size > 0 && (
                  <label className="flex items-start gap-2.5 text-sm">
                    <Checkbox checked={copyTeachers} onCheckedChange={(v) => setCopyTeachers(v === true)} className="mt-0.5" />
                    <span>
                      {tr('Use the same teachers there')}
                      <span className="block text-xs text-muted-foreground">
                        {tr('Untick if those classes have different teachers (e.g. a separate senior-school maths teacher).')}
                      </span>
                    </span>
                  </label>
                )}
              </section>
            )}
          </div>
        )}

        <SheetFooter className="flex-row gap-2 border-t px-4 py-3">
          <Button variant="outline" className="flex-1" onClick={onClose}>
            {tr('Cancel')}
          </Button>
          <Button className="flex-1" onClick={() => void submit()} disabled={save.isPending || savingPeriods || !cls}>
            {(save.isPending || savingPeriods) && <Loader2 className="me-2 size-4 animate-spin" />}
            {tr('Save{{value}}', { value: also.size ? tr('for {{value}} classes', { value: also.size + 1 }) : '' })}
          </Button>
        </SheetFooter>
      </SheetContent>

      <PeriodsDialog
        target={periodsFor}
        classId={classId}
        className={cls?.name ?? ''}
        teacherName={staff.find((t) => t.id === periodsFor?.staffId)?.fullname ?? ''}
        initial={periodsFor ? slots.get(periodsFor.subjectId) : undefined}
        reserved={reservedFor(periodsFor?.subjectId)}
        onClose={() => setPeriodsFor(null)}
        onDone={(keys) => {
          if (!periodsFor) return
          setSlots((cur) => new Map(cur).set(periodsFor.subjectId, keys))
          setPeriodsFor(null)
        }}
      />
    </Sheet>
  )
}

/** "4/wk" (or "Add periods") next to a subject's teacher; needs a teacher first. */
function PeriodsButton({ teacherId, pending, current, teacherChanged, onOpen }: { teacherId: string; pending?: Set<string>; current: number; teacherChanged: boolean; onOpen: () => void }) {
  const n = pending ? pending.size : current
  return (
    <button
      type="button"
      onClick={onOpen}
      disabled={!teacherId}
      title={!teacherId ? tr('Pick a teacher first to set periods') : pending ? tr('Periods picked: saved when you save') : teacherChanged && current ? tr('The periods move to the new teacher when you save') : tr('Set periods (optional)')}
      className={cn(
        'inline-flex h-9 shrink-0 items-center gap-1 rounded-md border px-2 text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-40',
        pending ? 'border-primary bg-primary/10 text-primary' : n ? 'text-foreground hover:bg-muted' : 'border-dashed text-muted-foreground hover:bg-muted',
      )}
    >
      <CalendarClock className="size-3.5" />
      {n ? tr('{{n}}/wk', { n }) : tr('Periods')}
    </button>
  )
}

/** Pick a subject's periods for this class; kept until the sheet is saved. */
function PeriodsDialog({
  target,
  classId,
  className,
  teacherName,
  initial,
  reserved,
  onClose,
  onDone,
}: {
  target: { subjectId: string; name: string; staffId: string } | null
  classId: string | null
  className: string
  teacherName: string
  initial?: Set<string>
  reserved?: Map<string, string>
  onClose: () => void
  onDone: (keys: Set<string>) => void
}) {
  const [value, setValue] = useState<Set<string>>(new Set())
  // Periods already picked in this sheet win over the ones on the timetable.
  const skipSeed = useRef(false)
  useEffect(() => {
    skipSeed.current = !!initial
    setValue(initial ? new Set(initial) : new Set())
  }, [target, initial])

  return (
    <Dialog open={!!target} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{tr('{{subject}} in {{className}}', { subject: target?.name ?? '', className })}</DialogTitle>
          <DialogDescription>
            {tr('Pick the periods {{teacher}} teaches it (optional). Only periods free for both the class and the teacher can be picked. They go on the timetable when you save the subjects.', { teacher: teacherName || tr('the teacher') })}
          </DialogDescription>
        </DialogHeader>
        {target && classId ? (
          <SlotPicker
            staffId={target.staffId}
            classId={classId}
            subjectId={target.subjectId}
            value={value}
            reserved={reserved}
            onChange={(next) => {
              if (skipSeed.current) {
                skipSeed.current = false
                return
              }
              setValue(next)
            }}
          />
        ) : null}
        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" onClick={onClose}>{tr('Cancel')}</Button>
          <Button onClick={() => onDone(value)}>{tr('Use {{n}} period(s)', { n: value.size })}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
