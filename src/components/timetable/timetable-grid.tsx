import { useState } from 'react'
import { isFreePeriod, type TimetableEntry, type TimetablePeriod, type WeekDay } from '@/hooks/api/timetable.api'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { ArrowLeftRight, Loader2 } from 'lucide-react'
import { TimetableEntryDrawer } from './timetable-cell-editor'
import { Button } from '@/components/ui/button'
import { useSwapSlotsMutation } from '@/hooks/queries/timetable.queries'
import { toast } from '@/lib/toast'

import { tr } from '@/lib/i18n'

type Slot = { day: WeekDay; periodId: string }

const DAYS: Array<WeekDay> = [
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
]

const DAY_LABELS: Record<string, string> = {
  MONDAY: 'Mon',
  TUESDAY: 'Tue',
  WEDNESDAY: 'Wed',
  THURSDAY: 'Thu',
  FRIDAY: 'Fri',
  SATURDAY: 'Sat',
  SUNDAY: 'Sun',
}

interface TimetableGridProps {
  periods: Array<TimetablePeriod>
  /** Each day's own periods (from the timetable response); days not listed use `periods`. */
  dayPeriods?: Partial<Record<WeekDay, Array<TimetablePeriod>>>
  days?: Array<WeekDay>
  timetable: Record<WeekDay, Array<TimetableEntry | null>> | undefined
  subjects: Array<{ id: string; name: string }>
  staffs: Array<{ id: string; fullname: string }>
  classId: string
  isFetching: boolean
  onEntrySaved: () => void
  readOnly?: boolean
  viewType?: 'CLASS' | 'TEACHER'
}

export function TimetableGrid({
  periods,
  dayPeriods,
  days,
  timetable,
  subjects,
  staffs,
  classId,
  isFetching,
  onEntrySaved,
  readOnly = false,
  viewType = 'CLASS',
}: TimetableGridProps) {
  // Moving lessons: drag one onto another slot (desktop), or turn on "Swap lessons"
  // and tap two slots (phones). Only in an editable class timetable.
  const canSwap = !readOnly && viewType === 'CLASS' && !!classId
  const dayList = days?.length ? days : DAYS
  const periodsFor = (day: WeekDay) => dayPeriods?.[day] ?? periods
  const ownTimes = (day: WeekDay) => periodsFor(day).some((p) => !!p.day)
  const colCount = Math.max(periods.length, ...dayList.map((d) => periodsFor(d).length))
  const columns = Array.from({ length: colCount }, (_, i) => i)
  const swap = useSwapSlotsMutation()
  const [swapMode, setSwapMode] = useState(false)
  const [picked, setPicked] = useState<Slot | null>(null)
  const [dragFrom, setDragFrom] = useState<Slot | null>(null)
  const [dropOver, setDropOver] = useState<string | null>(null)
  const key = (s: Slot) => `${s.day}_${s.periodId}`

  const doSwap = (from: Slot, to: Slot) => {
    if (key(from) === key(to)) return
    swap.mutate([{ classId, from, to }], {
      onSuccess: (r) => {
        toast.success(r.message)
        onEntrySaved()
      },
      onError: (e: any) => toast.error(e?.response?.data?.message || e?.message || tr('Could not swap these lessons')),
    })
  }
  const tapSlot = (slot: Slot, hasEntry: boolean) => {
    if (!picked) {
      if (!hasEntry) return toast.error(tr('Tap a slot with a lesson first'))
      return setPicked(slot)
    }
    if (key(picked) === key(slot)) return setPicked(null)
    doSwap(picked, slot)
    setPicked(null)
  }
  const [drawerState, setDrawerState] = useState<{
    open: boolean
    day: WeekDay
    periodId: string
    periodLabel: string
    entry: TimetableEntry | null
  }>({
    open: false,
    day: 'MONDAY',
    periodId: '',
    periodLabel: '',
    entry: null,
  })

  const isNonAcademic = (period: TimetablePeriod) => {
    return (
      period.isBreak ||
      (period.periodType && period.periodType !== 'ACADEMIC')
    )
  }

  const openDrawer = (
    day: WeekDay,
    period: TimetablePeriod,
    entry: TimetableEntry | null,
  ) => {
    if (isNonAcademic(period) || readOnly) return
    setDrawerState({
      open: true,
      day,
      periodId: period.id,
      periodLabel: period.label,
      entry,
    })
  }

  const getPeriodHeaderStyle = (period: TimetablePeriod) => {
    const pType = period.periodType || (period.isBreak ? 'BREAK' : 'ACADEMIC')
    switch (pType) {
      case 'ASSEMBLY':
        return 'bg-purple-50/60 dark:bg-purple-950/30 border-purple-200/50 dark:border-purple-800/40 text-purple-900 dark:text-purple-200'
      case 'BREAK':
        return 'bg-amber-50/60 dark:bg-amber-950/30 border-amber-200/50 dark:border-amber-800/40 text-amber-900 dark:text-amber-200'
      case 'SPORTS':
        return 'bg-emerald-50/60 dark:bg-emerald-950/30 border-emerald-200/50 dark:border-emerald-800/40 text-emerald-900 dark:text-emerald-200'
      case 'PREP':
        return 'bg-blue-50/60 dark:bg-blue-950/30 border-blue-200/50 dark:border-blue-800/40 text-blue-900 dark:text-blue-200'
      case 'CLUB':
        return 'bg-indigo-50/60 dark:bg-indigo-950/30 border-indigo-200/50 dark:border-indigo-800/40 text-indigo-900 dark:text-indigo-200'
      default:
        return ''
    }
  }

  const renderNonAcademicCell = (period: TimetablePeriod) => {
    const pType = period.periodType || (period.isBreak ? 'BREAK' : 'ACADEMIC')
    switch (pType) {
      case 'ASSEMBLY':
        return (
          <div className="flex h-full min-h-[3.5rem] flex-col items-center justify-center rounded bg-purple-50/80 p-1 text-center dark:bg-purple-950/40">
            <span className="text-sm">📢</span>
            <span className="text-[11px] font-semibold text-purple-800 dark:text-purple-300">
              {period.globalActivityName || period.label || 'Assembly'}
            </span>
          </div>
        )
      case 'BREAK':
        return (
          <div className="flex h-full min-h-[3.5rem] flex-col items-center justify-center rounded bg-amber-50/80 p-1 text-center dark:bg-amber-950/40">
            <span className="text-sm">☕</span>
            <span className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">
              {period.globalActivityName || period.label || 'Break'}
            </span>
          </div>
        )
      case 'SPORTS':
        return (
          <div className="flex h-full min-h-[3.5rem] flex-col items-center justify-center rounded bg-emerald-50/80 p-1 text-center dark:bg-emerald-950/40">
            <span className="text-sm">⚽</span>
            <span className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
              {period.globalActivityName || period.label || 'Sports & Games'}
            </span>
          </div>
        )
      case 'PREP':
        return (
          <div className="flex h-full min-h-[3.5rem] flex-col items-center justify-center rounded bg-blue-50/80 p-1 text-center dark:bg-blue-950/40">
            <span className="text-sm">📖</span>
            <span className="text-[11px] font-semibold text-blue-800 dark:text-blue-300">
              {period.globalActivityName || period.label || 'Prep'}
            </span>
          </div>
        )
      case 'CLUB':
        return (
          <div className="flex h-full min-h-[3.5rem] flex-col items-center justify-center rounded bg-indigo-50/80 p-1 text-center dark:bg-indigo-950/40">
            <span className="text-sm">🎨</span>
            <span className="text-[11px] font-semibold text-indigo-800 dark:text-indigo-300">
              {period.globalActivityName || period.label || 'Clubs'}
            </span>
          </div>
        )
      default:
        return (
          <div className="flex h-full min-h-[3.5rem] items-center justify-center text-xs text-muted-foreground italic">
            {tr('Break')}
          </div>
        )
    }
  }

  return (
    <>
      {canSwap && (
        <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <Button
            size="sm"
            variant={swapMode ? 'default' : 'outline'}
            className="gap-1.5"
            onClick={() => {
              setSwapMode((m) => !m)
              setPicked(null)
            }}
          >
            <ArrowLeftRight className="size-4" /> {swapMode ? 'Done swapping' : 'Swap lessons'}
          </Button>
          {swap.isPending && <Loader2 className="size-4 animate-spin text-primary" />}
          <span>
            {swapMode
              ? picked
                ? 'Now tap the slot to swap it with.'
                : 'Tap a lesson, then tap where it should go. The two swap places.'
              : 'Tip: drag a lesson onto another slot to swap them.'}
          </span>
        </div>
      )}
      <div className="rounded-lg border bg-card overflow-hidden">
        <div className="relative w-full overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="bg-muted/50 sticky start-0 z-10 w-[80px] border-e font-semibold">
                  {tr('Day')}
                </TableHead>
                {columns.map((i) => {
                  const period = periods.at(i)
                  if (!period) return <TableHead key={`extra-${i}`} className="min-w-[140px]" />
                  return (
                    <TableHead
                      key={period.id}
                      className={`min-w-[140px] text-center ${getPeriodHeaderStyle(period)}`}
                    >
                      <div className="font-semibold text-sm">{period.label}</div>
                      <div className="text-muted-foreground text-[10px] font-normal">
                        {period.startTime} – {period.endTime}
                      </div>
                    </TableHead>
                  )
                })}
              </TableRow>
            </TableHeader>
            <TableBody>
              {dayList.map((day) => {
                let skipPeriods = 0
                const dp = periodsFor(day)
                const own = ownTimes(day)
                const timeTag = (period: TimetablePeriod) =>
                  own ? (
                    <div className="mb-1 text-center text-[10px] tabular-nums text-muted-foreground">
                      {period.startTime}–{period.endTime}
                    </div>
                  ) : null
                return (
                  <TableRow key={day}>
                    <TableCell className="bg-muted/50 sticky start-0 z-10 border-e font-semibold text-center">
                      {DAY_LABELS[day]}
                      {own && <div className="text-[10px] font-normal text-muted-foreground">{tr('own times')}</div>}
                    </TableCell>
                    {columns.map((periodIdx) => {
                      if (skipPeriods > 0) {
                        skipPeriods--
                        return null
                      }
                      const period = dp.at(periodIdx)
                      if (!period) {
                        return <TableCell key={`none-${periodIdx}`} className="bg-muted/30" title={tr('School has closed')} />
                      }

                      // Check non-academic global slot
                      if (isNonAcademic(period)) {
                        return (
                          <TableCell
                            key={period.id}
                            className="p-1.5 text-center select-none"
                          >
                            {timeTag(period)}
                            {renderNonAcademicCell(period)}
                          </TableCell>
                        )
                      }

                      const entry = timetable?.[day][periodIdx] || null

                      // Consecutive double period spanning
                      let colSpan = 1
                      if (entry?.subject && !canSwap) {
                        for (let j = periodIdx + 1; j < dp.length; j++) {
                          if (isNonAcademic(dp[j])) break
                          const nextEntry = timetable?.[day][j]
                          if (
                            nextEntry?.subject?.id === entry.subject.id &&
                            nextEntry.staff?.id === entry.staff?.id &&
                            nextEntry.isLocked === entry.isLocked
                          ) {
                            colSpan++
                            skipPeriods++
                          } else {
                            break
                          }
                        }
                      }
                      const isSport = entry?.isSport
                      const slot: Slot = { day, periodId: period.id }
                      const isPicked = !!picked && key(picked) === key(slot)
                      const isDrop = dropOver === key(slot)

                      return (
                        <TableCell
                          key={period.id}
                          colSpan={colSpan}
                          className={`cursor-pointer transition-colors p-2 hover:bg-muted/50 ${
                            colSpan > 1
                              ? 'border-x-2 border-primary/30 bg-primary/5 dark:bg-primary/10'
                              : ''
                          } ${isPicked ? 'bg-primary/15 ring-2 ring-inset ring-primary' : ''} ${
                            isDrop ? 'bg-primary/10 ring-2 ring-inset ring-primary/60' : ''
                          } ${swapMode && !isPicked ? 'hover:ring-1 hover:ring-inset hover:ring-primary/40' : ''}`}
                          onClick={() => (swapMode ? tapSlot(slot, !!entry) : openDrawer(day, period, entry))}
                          draggable={canSwap && !!entry && !swap.isPending}
                          onDragStart={(e) => {
                            setDragFrom(slot)
                            e.dataTransfer.effectAllowed = 'move'
                          }}
                          onDragEnd={() => {
                            setDragFrom(null)
                            setDropOver(null)
                          }}
                          onDragOver={(e) => {
                            if (!canSwap || !dragFrom) return
                            e.preventDefault()
                            if (dropOver !== key(slot)) setDropOver(key(slot))
                          }}
                          onDragLeave={() => setDropOver((k) => (k === key(slot) ? null : k))}
                          onDrop={(e) => {
                            e.preventDefault()
                            setDropOver(null)
                            if (dragFrom) doSwap(dragFrom, slot)
                            setDragFrom(null)
                          }}
                        >
                          {timeTag(period)}
                          {entry?.subject ? (
                            <div className="relative space-y-0.5 text-center rounded border bg-background/80 p-2 shadow-xs">
                              {entry.isLocked && (
                                <span
                                  className="absolute top-1 end-1 text-[10px] select-none"
                                  title={tr('Locked: Protected from auto-generator')}
                                >
                                  🔒
                                </span>
                              )}
                              <div className="text-sm font-semibold flex items-center justify-center gap-1">
                                {isSport && <span>⚽</span>}
                                <span>{entry.subject.name}</span>
                              </div>
                              {viewType === 'CLASS' && entry.staff && (
                                <div className="text-muted-foreground text-[11px]">
                                  {entry.staff.fullname}
                                </div>
                              )}
                              {viewType === 'TEACHER' && entry.class && (
                                <div className="text-muted-foreground text-[11px]">
                                  {entry.class.name}
                                </div>
                              )}
                              {entry.note && (
                                <div className="text-[10px] text-primary/80 font-medium">
                                  {entry.note}
                                </div>
                              )}
                            </div>
                          ) : isFreePeriod(entry) ? (
                            <div className="flex h-full min-h-[3rem] items-center justify-center rounded-md border border-dashed border-sky-300 bg-sky-50/70 text-xs font-medium text-sky-800 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-200">
                              {tr('Free period')}
                            </div>
                          ) : isSport ? (
                            <div className="text-muted-foreground bg-primary/5 flex h-full min-h-[3rem] items-center justify-center gap-1 rounded-md border border-dashed border-primary/20 text-xs italic">
                              <span>⚽</span>{' '}{tr('Sport')}
                            </div>
                          ) : (
                            <div className="text-muted-foreground/60 bg-muted/20 hover:bg-muted/40 transition-colors flex h-full min-h-[3rem] items-center justify-center rounded-md border border-dashed text-xs italic">
                              {readOnly ? '' : '+ Add lesson'}
                            </div>
                          )}
                        </TableCell>
                      )
                    })}
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
        {isFetching && (
          <div className="bg-muted/50 border-t px-4 py-2 text-center">
            <span className="text-muted-foreground text-xs">{tr('Refreshing timetable...')}</span>
          </div>
        )}
      </div>

      {/* Entry editing drawer */}
      <TimetableEntryDrawer
        open={drawerState.open}
        onOpenChange={(open) => setDrawerState({ ...drawerState, open })}
        classId={classId}
        periodId={drawerState.periodId}
        periodLabel={drawerState.periodLabel}
        day={drawerState.day}
        existingEntryId={drawerState.entry?.id}
        existingSubjectId={drawerState.entry?.subject?.id}
        existingStaffId={drawerState.entry?.staff?.id}
        existingIsSport={drawerState.entry?.isSport}
        existingIsLocked={drawerState.entry?.isLocked}
        existingNote={drawerState.entry?.note}
        subjects={subjects}
        staffs={staffs}
        onSaved={onEntrySaved}
      />
    </>
  )
}
