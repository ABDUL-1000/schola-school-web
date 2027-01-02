import { useMemo, useState } from 'react'
import {
  addDays,
  addMonths,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  startOfMonth,
  startOfWeek,
} from 'date-fns'
import { CalendarDays, ChevronLeft, ChevronRight, Clock, Pencil, Plus, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { tr } from '@/lib/i18n'
import { cn } from '@/lib/utils'

/**
 * The school calendar: a month grid (dots on phones, labels on bigger screens)
 * and the chosen day's agenda. Term dates, holidays and the school's events.
 * The same file is used on the school, staff, student and guardian webs.
 */

export type CalendarItem = {
  id: string
  source: 'TERM' | 'HOLIDAY' | 'EVENT' | 'EXAM_TIMETABLE'
  kind: string
  title: string
  description: string | null
  startDate: string
  endDate: string
  startTime: string | null
  endTime: string | null
  audience: string | null
  classIds: Array<string>
  estimated?: boolean
  removed?: boolean
  builtinKey?: string | null
  holidayId?: string | null
}

export const KIND_LABEL: Record<string, string> = {
  TERM_START: 'Term begins',
  TERM_END: 'Term ends',
  PUBLIC: 'Public holiday',
  MIDTERM: 'Mid-term break',
  CLOSURE: 'School closed',
  EVENT: 'Event',
  EXAM: 'Exams',
  TEST: 'Tests',
  MEETING: 'Meeting',
  PTA: 'PTA meeting',
  SPORTS: 'Sports',
  CULTURAL: 'Cultural day',
  RESUMPTION: 'Resumption',
  OTHER: 'Other',
}

export const AUDIENCE_LABEL: Record<string, string> = {
  ALL: 'Everyone',
  STAFF: 'Staff only',
  STUDENTS: 'Students & parents',
  PARENTS: 'Parents only',
}

/** Dot / chip colour for each kind. */
const KIND_COLOR: Record<string, string> = {
  TERM_START: 'bg-emerald-500',
  TERM_END: 'bg-emerald-700',
  PUBLIC: 'bg-red-500',
  MIDTERM: 'bg-rose-400',
  CLOSURE: 'bg-red-700',
  EXAM: 'bg-violet-500',
  TEST: 'bg-purple-400',
  MEETING: 'bg-blue-500',
  PTA: 'bg-amber-500',
  SPORTS: 'bg-orange-500',
  CULTURAL: 'bg-pink-500',
  RESUMPTION: 'bg-teal-500',
  EVENT: 'bg-sky-500',
  OTHER: 'bg-slate-500',
}

export const colorOf = (item: CalendarItem) => (item.removed ? 'bg-muted-foreground/40' : KIND_COLOR[item.kind] ?? 'bg-sky-500')

const key = (d: Date) => format(d, 'yyyy-MM-dd')

/** The days shown for a month: Monday of the first week to Sunday of the last. */
export function gridRange(month: Date) {
  const start = startOfWeek(startOfMonth(month), { weekStartsOn: 1 })
  const end = endOfWeek(endOfMonth(month), { weekStartsOn: 1 })
  return { start, end, from: key(start), to: key(end) }
}

function timeLabel(item: CalendarItem) {
  if (!item.startTime) return null
  return item.endTime ? `${item.startTime} – ${item.endTime}` : item.startTime
}

function dateLabel(item: CalendarItem) {
  const s = new Date(`${item.startDate}T00:00:00`)
  if (item.endDate === item.startDate) return format(s, 'EEE d MMM yyyy')
  const e = new Date(`${item.endDate}T00:00:00`)
  return `${format(s, 'd MMM')} – ${format(e, 'd MMM yyyy')}`
}

export function SchoolCalendar({
  month,
  onMonthChange,
  items,
  isLoading,
  canEdit,
  isEditable,
  onAdd,
  onEdit,
  classNames,
}: {
  month: Date
  onMonthChange: (m: Date) => void
  items: Array<CalendarItem>
  isLoading?: boolean
  canEdit?: boolean
  /** Which items the edit button shows on (default: the school's own events). */
  isEditable?: (item: CalendarItem) => boolean
  onAdd?: (day: string) => void
  onEdit?: (item: CalendarItem) => void
  /** Class names by id, to show which classes an event is for. */
  classNames?: Record<string, string>
}) {
  const today = key(new Date())
  const [picked, setPicked] = useState<string | null>(null)
  const { start, end, from: gridFrom, to: gridTo } = gridRange(month)
  const selected = picked && isSameMonth(new Date(`${picked}T00:00:00`), month) ? picked : isSameMonth(new Date(), month) ? today : key(startOfMonth(month))

  // Items on each day of the grid (multi-day items on every day they cover).
  const byDay = useMemo(() => {
    const map = new Map<string, Array<CalendarItem>>()
    for (const it of items) {
      let d = new Date(`${it.startDate < gridFrom ? gridFrom : it.startDate}T00:00:00`)
      const last = it.endDate > gridTo ? gridTo : it.endDate
      while (key(d) <= last) {
        const k = key(d)
        map.set(k, [...(map.get(k) ?? []), it])
        d = addDays(d, 1)
      }
    }
    return map
  }, [items, gridFrom, gridTo])

  const days: Array<Date> = []
  for (let d = start; d <= end; d = addDays(d, 1)) days.push(d)
  const weekdays = days.slice(0, 7).map((d) => format(d, 'EEE'))

  const monthItems = items.filter((i) => i.endDate >= key(startOfMonth(month)) && i.startDate <= key(endOfMonth(month)) && !i.removed)
  const dayItems = byDay.get(selected) ?? []
  const editable = isEditable ?? ((i: CalendarItem) => i.source === 'EVENT')

  const legend = Array.from(new Set(monthItems.map((i) => i.kind)))

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-3 lg:col-span-2">
        {/* Month bar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon" className="size-8" onClick={() => onMonthChange(addMonths(month, -1))} aria-label={tr('Previous month')}>
              <ChevronLeft className="size-4 rtl:rotate-180" />
            </Button>
            <Button variant="outline" size="icon" className="size-8" onClick={() => onMonthChange(addMonths(month, 1))} aria-label={tr('Next month')}>
              <ChevronRight className="size-4 rtl:rotate-180" />
            </Button>
            <h2 className="ms-2 text-lg font-bold">{format(month, 'MMMM yyyy')}</h2>
          </div>
          <div className="flex items-center gap-2">
            {!isSameMonth(month, new Date()) ? (
              <Button variant="ghost" size="sm" onClick={() => { onMonthChange(new Date()); setPicked(today) }}>
                {tr('Today')}
              </Button>
            ) : null}
            {canEdit && onAdd ? (
              <Button size="sm" onClick={() => onAdd(selected)}>
                <Plus className="me-1 size-4" />
                {tr('Add event')}
              </Button>
            ) : null}
          </div>
        </div>

        {/* Grid */}
        <div className="overflow-hidden rounded-xl border bg-card">
          <div className="grid grid-cols-7 border-b bg-muted/40 text-center text-[11px] font-semibold text-muted-foreground">
            {weekdays.map((w) => (
              <div key={w} className="py-2">{w}</div>
            ))}
          </div>
          {isLoading ? (
            <Skeleton className="m-2 h-72" />
          ) : (
            <div className="grid grid-cols-7">
              {days.map((d) => {
                const k = key(d)
                const list = (byDay.get(k) ?? []).filter((i) => !i.removed)
                const inMonth = isSameMonth(d, month)
                const weekend = d.getDay() === 0 || d.getDay() === 6
                const closed = list.some((i) => i.source === 'HOLIDAY')
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setPicked(k)}
                    className={cn(
                      'relative flex min-h-[52px] flex-col items-stretch gap-0.5 border-b border-e p-1 text-start transition-colors hover:bg-accent/50 sm:min-h-[92px] sm:p-1.5 [&:nth-child(7n)]:border-e-0',
                      !inMonth && 'bg-muted/30 text-muted-foreground/60',
                      (weekend || closed) && inMonth && 'bg-red-500/[0.04]',
                      selected === k && 'ring-2 ring-inset ring-primary',
                    )}
                  >
                    <span
                      className={cn(
                        'flex size-6 items-center justify-center self-center rounded-full text-xs font-medium sm:self-start',
                        k === today && 'bg-primary text-primary-foreground',
                      )}
                    >
                      {format(d, 'd')}
                    </span>
                    {/* phones: dots */}
                    <span className="flex flex-wrap justify-center gap-0.5 sm:hidden">
                      {list.slice(0, 4).map((i) => (
                        <span key={i.id} className={cn('size-1.5 rounded-full', colorOf(i))} />
                      ))}
                    </span>
                    {/* bigger screens: labels */}
                    <span className="hidden flex-col gap-0.5 sm:flex">
                      {list.slice(0, 3).map((i) => (
                        <span key={i.id} className={cn('truncate rounded px-1 py-0.5 text-[10px] font-medium leading-tight text-white', colorOf(i))} title={i.title}>
                          {i.startTime && i.startDate === k ? `${i.startTime} ` : ''}
                          {i.title}
                        </span>
                      ))}
                      {list.length > 3 ? <span className="px-1 text-[10px] text-muted-foreground">{tr('+{{n}} more', { n: list.length - 3 })}</span> : null}
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {legend.length ? (
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
            {legend.map((k) => (
              <span key={k} className="inline-flex items-center gap-1.5">
                <span className={cn('size-2 rounded-full', KIND_COLOR[k] ?? 'bg-sky-500')} />
                {tr(KIND_LABEL[k] ?? k)}
              </span>
            ))}
          </div>
        ) : null}
      </div>

      {/* Agenda */}
      <div className="space-y-4">
        <div className="rounded-xl border bg-card p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="font-semibold">{format(new Date(`${selected}T00:00:00`), 'EEEE d MMMM')}</h3>
            {canEdit && onAdd ? (
              <Button variant="ghost" size="icon" className="size-8" onClick={() => onAdd(selected)} aria-label={tr('Add event on this day')}>
                <Plus className="size-4" />
              </Button>
            ) : null}
          </div>
          {dayItems.length === 0 ? (
            <p className="text-sm text-muted-foreground">{tr('Nothing on this day.')}</p>
          ) : (
            <div className="space-y-2">
              {dayItems.map((i) => (
                <AgendaRow key={i.id} item={i} canEdit={!!canEdit && editable(i)} onEdit={onEdit} classNames={classNames} />
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border bg-card p-4">
          <h3 className="mb-3 flex items-center gap-2 font-semibold">
            <CalendarDays className="size-4 text-primary" />
            {tr('This month')}
          </h3>
          {isLoading ? (
            <Skeleton className="h-24" />
          ) : monthItems.length === 0 ? (
            <p className="text-sm text-muted-foreground">{tr('Nothing on the calendar this month.')}</p>
          ) : (
            <div className="max-h-[420px] space-y-2 overflow-y-auto pe-1">
              {monthItems.map((i) => (
                <AgendaRow key={i.id} item={i} canEdit={!!canEdit && editable(i)} onEdit={onEdit} classNames={classNames} compact />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function AgendaRow({
  item,
  canEdit,
  onEdit,
  classNames,
  compact,
}: {
  item: CalendarItem
  canEdit: boolean
  onEdit?: (item: CalendarItem) => void
  classNames?: Record<string, string>
  compact?: boolean
}) {
  const time = timeLabel(item)
  const classes = item.classIds.map((c) => classNames?.[c]).filter(Boolean)
  return (
    <div className={cn('flex gap-3 rounded-lg border p-2.5', item.removed && 'opacity-60')}>
      <span className={cn('mt-1 w-1 shrink-0 self-stretch rounded-full', colorOf(item))} />
      <div className="min-w-0 flex-1 space-y-0.5">
        <p className={cn('text-sm font-medium leading-snug', item.removed && 'line-through')}>{item.title}</p>
        <p className="text-xs text-muted-foreground">
          {tr(KIND_LABEL[item.kind] ?? item.kind)}
          {compact || item.endDate !== item.startDate ? ` · ${dateLabel(item)}` : ''}
          {item.estimated ? ` · ${tr('date to be confirmed')}` : ''}
        </p>
        {time ? (
          <p className="flex items-center gap-1 text-xs text-muted-foreground">
            <Clock className="size-3" />
            {time}
          </p>
        ) : null}
        {item.audience && item.audience !== 'ALL' ? (
          <p className="flex items-center gap-1 text-xs text-muted-foreground">
            <Users className="size-3" />
            {tr(AUDIENCE_LABEL[item.audience] ?? item.audience)}
            {classes.length ? ` · ${classes.join(', ')}` : ''}
          </p>
        ) : classes.length ? (
          <p className="flex items-center gap-1 text-xs text-muted-foreground">
            <Users className="size-3" />
            {classes.join(', ')}
          </p>
        ) : null}
        {!compact && item.description ? <p className="whitespace-pre-line pt-1 text-xs text-foreground/80">{item.description}</p> : null}
      </div>
      {canEdit && onEdit ? (
        <Button variant="ghost" size="icon" className="size-7 shrink-0" onClick={() => onEdit(item)} aria-label={tr('Edit')}>
          <Pencil className="size-3.5" />
        </Button>
      ) : null}
    </div>
  )
}
