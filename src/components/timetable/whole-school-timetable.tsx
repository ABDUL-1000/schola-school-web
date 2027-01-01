import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useTimetableOverviewQuery } from '@/hooks/queries/timetable.queries'
import { SCHOOL_DAYS, isFreePeriod, periodsOfDay, type TimetableEntry, type WeekDay } from '@/hooks/api/timetable.api'
import { cn } from '@/lib/utils'
import { tr } from '@/lib/i18n'

/**
 * The whole school's timetable for one day: every class (or every teacher) as
 * a row, the day's periods as columns. Tap a row to open that timetable.
 */

const DAY_LABEL: Record<WeekDay, string> = {
  MONDAY: 'Monday',
  TUESDAY: 'Tuesday',
  WEDNESDAY: 'Wednesday',
  THURSDAY: 'Thursday',
  FRIDAY: 'Friday',
  SATURDAY: 'Saturday',
  SUNDAY: 'Sunday',
}
const JS_DAY: Array<WeekDay> = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY']

/** Same subject, same colour, so a subject's spread across the school is easy to see. */
const TINTS = [
  'bg-sky-100 text-sky-900 dark:bg-sky-950/60 dark:text-sky-100',
  'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-100',
  'bg-violet-100 text-violet-900 dark:bg-violet-950/60 dark:text-violet-100',
  'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-100',
  'bg-rose-100 text-rose-900 dark:bg-rose-950/60 dark:text-rose-100',
  'bg-teal-100 text-teal-900 dark:bg-teal-950/60 dark:text-teal-100',
  'bg-indigo-100 text-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-100',
  'bg-orange-100 text-orange-900 dark:bg-orange-950/60 dark:text-orange-100',
  'bg-lime-100 text-lime-900 dark:bg-lime-950/60 dark:text-lime-100',
  'bg-fuchsia-100 text-fuchsia-900 dark:bg-fuchsia-950/60 dark:text-fuchsia-100',
]
/** A row's lessons on a day (a day the branch doesn't run has none). */
const lessonsOn = (timetable: Partial<Record<WeekDay, Array<TimetableEntry | null>>>, day: WeekDay) => timetable[day] ?? []

const tintOf = (id: string) => {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0
  return TINTS[h % TINTS.length]
}

export function WholeSchoolTimetable({ branchId, by, onOpen }: { branchId: string; by: 'class' | 'teacher'; onOpen: (id: string) => void }) {
  const { data, isLoading, isFetching } = useTimetableOverviewQuery(branchId, by)
  const days = data?.days?.length ? data.days : SCHOOL_DAYS
  const todayKey = JS_DAY[new Date().getDay()]
  const [picked, setPicked] = useState<WeekDay | null>(null)
  const day = picked && days.includes(picked) ? picked : days.includes(todayKey) ? todayKey : days[0]

  if (isLoading || !data) {
    return (
      <div className="space-y-2">
        <Skeleton className="h-9 w-80" />
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-10 w-full" />
        ))}
      </div>
    )
  }
  const periods = periodsOfDay(data, day)
  if (!periods.length) {
    return (
      <Card>
        <CardContent className="py-12 text-center text-muted-foreground">{tr('No periods defined for this branch. Add periods first to build the timetable.')}</CardContent>
      </Card>
    )
  }
  if (!data.items.length) {
    return (
      <Card>
        <CardContent className="py-12 text-center text-muted-foreground">
          {by === 'class' ? tr('No classes in this branch yet.') : tr('No teacher is on the timetable yet.')}
        </CardContent>
      </Card>
    )
  }

  const filled = data.items.reduce((n, it) => n + lessonsOn(it.timetable, day).filter((e) => e && (e.subject || e.isSport)).length, 0)
  const teaching = periods.filter((p) => !p.isBreak).length * data.items.length

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex flex-wrap rounded-lg border bg-card p-0.5">
          {days.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setPicked(d)}
              className={cn(
                'rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                d === day ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <span className="sm:hidden">{tr(DAY_LABEL[d]).slice(0, 3)}</span>
              <span className="hidden sm:inline">{tr(DAY_LABEL[d])}</span>
              {d === todayKey ? <span className="ms-1 opacity-70">•</span> : null}
            </button>
          ))}
        </div>
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          {isFetching ? <Loader2 className="size-3 animate-spin" /> : null}
          {by === 'class'
            ? tr('{{filled}} of {{total}} lessons filled on {{day}}', { filled, total: teaching, day: tr(DAY_LABEL[day]) })
            : tr('{{n}} teachers on the timetable', { n: data.items.length })}
        </p>
      </div>

      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="bg-muted/50">
              <th className="sticky start-0 z-10 min-w-[120px] border-b border-e bg-muted px-3 py-2 text-start font-semibold">
                {by === 'class' ? tr('Class') : tr('Teacher')}
              </th>
              {periods.map((p) => (
                <th key={p.id} className={cn('border-b border-e px-2 py-1.5 text-center font-medium last:border-e-0', p.isBreak ? 'w-10 bg-amber-50 dark:bg-amber-950/30' : 'min-w-[104px]')}>
                  {p.isBreak ? (
                    <span className="text-[10px] text-amber-800 dark:text-amber-200">{(p.globalActivityName || p.label).slice(0, 6)}</span>
                  ) : (
                    <>
                      <div>{p.label}</div>
                      <div className="text-[10px] font-normal text-muted-foreground">
                        {p.startTime}–{p.endTime}
                      </div>
                    </>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.items.map((it) => {
              const row = lessonsOn(it.timetable, day)
              return (
                <tr key={it.id} className="group">
                  <th className="sticky start-0 z-10 border-b border-e bg-card p-0 text-start font-medium group-hover:bg-accent">
                    <button type="button" onClick={() => onOpen(it.id)} className="w-full truncate px-3 py-2 text-start hover:underline" title={tr('Open {{name}}’s timetable', { name: it.name })}>
                      {it.name}
                    </button>
                  </th>
                  {periods.map((p, i) => {
                    if (p.isBreak) return <td key={p.id} className="border-b border-e bg-amber-50/60 dark:bg-amber-950/20" />
                    const e: TimetableEntry | null | undefined = row[i]?.periodId === p.id ? row[i] : row.find((x) => x?.periodId === p.id)
                    return (
                      <td key={p.id} className="border-b border-e p-1 align-top last:border-e-0">
                        <Cell entry={e} by={by} />
                      </td>
                    )
                  })}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">
        {by === 'class' ? tr('Click a class to open its timetable and change it.') : tr('Click a teacher to see their whole week.')}
      </p>
    </div>
  )
}

function Cell({ entry, by }: { entry?: TimetableEntry | null; by: 'class' | 'teacher' }) {
  if (!entry) return <div className="h-9 rounded border border-dashed border-muted-foreground/20" />
  if (isFreePeriod(entry)) return <div className="flex h-9 items-center justify-center rounded bg-muted/50 text-[10px] text-muted-foreground">{tr('Free')}</div>
  const title = entry.subject?.name ?? (entry.isSport ? tr('Sports') : entry.note || tr('Activity'))
  const sub = by === 'class' ? entry.staff?.fullname : entry.class?.name
  return (
    <div className={cn('flex h-9 flex-col justify-center rounded px-1.5 leading-tight', entry.subject ? tintOf(entry.subject.id) : 'bg-muted text-muted-foreground')} title={[title, sub].filter(Boolean).join(' · ')}>
      <span className="truncate font-semibold">{title}</span>
      {sub ? <span className="truncate text-[10px] opacity-80">{sub}</span> : null}
    </div>
  )
}
