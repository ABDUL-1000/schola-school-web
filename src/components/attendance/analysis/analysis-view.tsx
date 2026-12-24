import { useState } from 'react'
import { AlertTriangle, CalendarOff } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'
import { tr } from '@/lib/i18n'
import type { Bucket, ClassAnalysis, Group, Roll, StudentRow, Tally, TermInfo } from './types'

/** Shared pieces for the student attendance analysis (school and staff portals use the same copy). */

export const fmtPct = (p: number | null | undefined) => (p == null ? '—' : `${p}%`)
export const fmtDay = (k: string) => new Date(`${k}T00:00:00Z`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' })
export const fmtRange = (a: string, b: string) => (a === b ? fmtDay(a) : `${fmtDay(a)} – ${fmtDay(b)}`)

/** Green 90%+, amber 75–90%, red below. */
export function pctTone(p: number | null | undefined) {
  if (p == null) return 'text-muted-foreground'
  if (p >= 90) return 'text-emerald-600 dark:text-emerald-400'
  if (p >= 75) return 'text-amber-600 dark:text-amber-400'
  return 'text-red-600 dark:text-red-400'
}

export function GroupTabs({ value, onChange }: { value: Group; onChange: (g: Group) => void }) {
  return (
    <Tabs value={value} onValueChange={(v) => onChange(v as Group)}>
      <TabsList>
        <TabsTrigger value="week">{tr('Weekly')}</TabsTrigger>
        <TabsTrigger value="month">{tr('Monthly')}</TabsTrigger>
        <TabsTrigger value="term">{tr('Whole term')}</TabsTrigger>
      </TabsList>
    </Tabs>
  )
}

/** Boys / girls / whole class cards: number on roll and attendance %. */
export function SexCards({ roll, total, sessionsPerDay, daysOpen }: { roll: Roll; total: Bucket | null; sessionsPerDay: number; daysOpen?: number }) {
  const cards: Array<{ label: string; count: number; t: Tally | undefined }> = [
    { label: tr('Boys'), count: roll.boys, t: total?.boys },
    { label: tr('Girls'), count: roll.girls, t: total?.girls },
    { label: tr('All students'), count: roll.total, t: total?.all },
  ]
  const opened = daysOpen ?? total?.daysOpen ?? 0
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {cards.map((c) => (
        <Card key={c.label} className="shadow-sm">
          <CardContent className="space-y-1 p-4">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{c.label}</p>
            <p className={cn('text-2xl font-bold tabular-nums', pctTone(c.t?.percent))}>{fmtPct(c.t?.percent)}</p>
            <p className="text-xs text-muted-foreground">
              {tr('{{n}} on roll', { n: c.count })}
              {c.t?.marks ? ` · ${tr('{{present}} of {{marks}} present', { present: c.t.present, marks: c.t.marks })}` : ''}
            </p>
          </CardContent>
        </Card>
      ))}
      <Card className="shadow-sm">
        <CardContent className="space-y-1 p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{tr('Times school opened')}</p>
          <p className="text-2xl font-bold tabular-nums">{opened * sessionsPerDay}</p>
          <p className="text-xs text-muted-foreground">
            {sessionsPerDay === 2 ? tr('{{days}} days × morning and afternoon', { days: opened }) : tr('{{days}} school days', { days: opened })}
            {total?.registersMissing ? ` · ${tr('{{n}} not taken', { n: total.registersMissing })}` : ''}
          </p>
        </CardContent>
      </Card>
    </div>
  )
}

/** One row per week / month: days open, registers, boys %, girls %, total %, average attendance. */
export function BucketsTable({ buckets, group }: { buckets: Array<Bucket>; group: Group }) {
  if (!buckets.length) return <p className="py-6 text-center text-sm text-muted-foreground">{tr('No school days in this range yet.')}</p>
  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full text-sm">
        <thead className="bg-muted/50 text-xs text-muted-foreground">
          <tr>
            <th className="px-3 py-2 text-start font-medium">{group === 'month' ? tr('Month') : group === 'week' ? tr('Week') : tr('Period')}</th>
            <th className="px-3 py-2 text-end font-medium">{tr('Days open')}</th>
            <th className="px-3 py-2 text-end font-medium">{tr('Registers')}</th>
            <th className="px-3 py-2 text-end font-medium">{tr('Boys')}</th>
            <th className="px-3 py-2 text-end font-medium">{tr('Girls')}</th>
            <th className="px-3 py-2 text-end font-medium">{tr('Total')}</th>
            <th className="px-3 py-2 text-end font-medium">{tr('Average attendance')}</th>
          </tr>
        </thead>
        <tbody>
          {buckets.map((b) => (
            <tr key={b.key} className="border-t">
              <td className="px-3 py-2">
                <div className="font-medium">{tr(b.label.replace(/\d+/g, '{{n}}'), { n: b.label.match(/\d+/)?.[0] }) || b.label}</div>
                <div className="text-xs text-muted-foreground">{fmtRange(b.from, b.to)}</div>
              </td>
              <td className="px-3 py-2 text-end tabular-nums">{b.daysOpen}</td>
              <td className="px-3 py-2 text-end tabular-nums">
                {b.registersTaken}/{b.timesOpened}
                {b.registersMissing ? <AlertTriangle className="ms-1 inline size-3.5 text-amber-500" aria-label={tr('Some registers not taken')} /> : null}
              </td>
              <td className={cn('px-3 py-2 text-end tabular-nums', pctTone(b.boys.percent))}>{fmtPct(b.boys.percent)}</td>
              <td className={cn('px-3 py-2 text-end tabular-nums', pctTone(b.girls.percent))}>{fmtPct(b.girls.percent)}</td>
              <td className={cn('px-3 py-2 text-end font-semibold tabular-nums', pctTone(b.all.percent))}>{fmtPct(b.all.percent)}</td>
              <td className="px-3 py-2 text-end tabular-nums">{b.averageAttendance ?? '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

type Sort = 'name' | 'low' | 'high'

/** Every student: times present / marked, late, absent, excused, % and absent days in a row. */
export function StudentsTable({ students, alertBelow }: { students: Array<StudentRow>; alertBelow: number | null }) {
  const [sort, setSort] = useState<Sort>('name')
  const rows = [...students].sort((a, b) =>
    sort === 'name' ? a.fullname.localeCompare(b.fullname) : sort === 'low' ? (a.percent ?? 101) - (b.percent ?? 101) : (b.percent ?? -1) - (a.percent ?? -1),
  )
  return (
    <Card className="shadow-sm">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
        <CardTitle className="text-base">{tr('Students ({{n}})', { n: students.length })}</CardTitle>
        <Tabs value={sort} onValueChange={(v) => setSort(v as Sort)}>
          <TabsList>
            <TabsTrigger value="name">{tr('A–Z')}</TabsTrigger>
            <TabsTrigger value="low">{tr('Lowest first')}</TabsTrigger>
            <TabsTrigger value="high">{tr('Highest first')}</TabsTrigger>
          </TabsList>
        </Tabs>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-start font-medium">{tr('Student')}</th>
                <th className="px-3 py-2 text-end font-medium">{tr('Present')}</th>
                <th className="px-3 py-2 text-end font-medium">{tr('Late')}</th>
                <th className="px-3 py-2 text-end font-medium">{tr('Absent')}</th>
                <th className="px-3 py-2 text-end font-medium">{tr('Excused')}</th>
                <th className="px-3 py-2 text-end font-medium">%</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => {
                const low = alertBelow != null && s.percent != null && s.percent < alertBelow
                return (
                  <tr key={s.id} className={cn('border-t', low && 'bg-red-50/60 dark:bg-red-500/5')}>
                    <td className="px-3 py-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">{s.fullname}</span>
                        <span className="text-xs text-muted-foreground">{s.gender === 'boys' ? tr('M') : s.gender === 'girls' ? tr('F') : ''}</span>
                        {s.absentStreak >= 2 ? (
                          <Badge variant="outline" className="border-red-300 text-red-600">
                            {tr('Absent {{n}} days running', { n: s.absentStreak })}
                          </Badge>
                        ) : null}
                      </div>
                      {s.regNumber ? <div className="text-xs text-muted-foreground">{s.regNumber}</div> : null}
                    </td>
                    <td className="px-3 py-2 text-end tabular-nums">
                      {s.present}/{s.marks}
                    </td>
                    <td className="px-3 py-2 text-end tabular-nums">{s.late || '—'}</td>
                    <td className="px-3 py-2 text-end tabular-nums">{s.absent || '—'}</td>
                    <td className="px-3 py-2 text-end tabular-nums">{s.excused || '—'}</td>
                    <td className={cn('px-3 py-2 text-end font-semibold tabular-nums', pctTone(s.percent))}>{fmtPct(s.percent)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">{tr('Late counts as present. Excused counts as absent. Weekends, holidays and registers not taken are left out.')}</p>
      </CardContent>
    </Card>
  )
}

/** Holidays and other closed weekdays in the range. */
export function ClosedDays({ closed }: { closed: Array<{ date: string; reason: string }> }) {
  const real = closed.filter((c) => c.reason !== 'Outside term')
  if (!real.length) return null
  // Group consecutive days with the same reason.
  const groups: Array<{ from: string; to: string; reason: string }> = []
  for (const c of real) {
    const last = groups.at(-1)
    if (last && last.reason === c.reason) last.to = c.date
    else groups.push({ from: c.date, to: c.date, reason: c.reason })
  }
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
      <CalendarOff className="size-4" />
      <span>{tr('Closed (not counted):')}</span>
      {groups.map((g) => (
        <Badge key={g.from} variant="secondary" className="font-normal">
          {g.reason} · {fmtRange(g.from, g.to)}
        </Badge>
      ))}
    </div>
  )
}

/** A whole class's analysis: cards, the week/month table and the students. */
/** Shown when the current term has ended and the next one isn't set up, so today's registers can't be taken or counted. */
export function TermEndedNotice({ term }: { term: TermInfo | null }) {
  if (!term) return null
  return (
    <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
      <AlertTriangle className="mt-0.5 size-4 shrink-0" />
      <p>
        {tr('{{term}} ended on {{date}}, and the next term isn’t set up in Schola yet. Registers can’t be taken until the school adds the new session and its terms under Sessions. This page shows {{term}}.', {
          term: term.name,
          date: fmtDay(term.endDate),
        })}
      </p>
    </div>
  )
}

export function ClassAnalysisView({ data, group, onGroup }: { data: ClassAnalysis; group: Group; onGroup: (g: Group) => void }) {
  return (
    <div className="space-y-5">
      {data.termEnded ? <TermEndedNotice term={data.term} /> : null}
      <SexCards roll={data.roll} total={data.total} sessionsPerDay={data.sessionsPerDay} />
      <ClosedDays closed={data.closed} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{tr('Attendance by period')}</h2>
        <GroupTabs value={group} onChange={onGroup} />
      </div>
      <BucketsTable buckets={data.buckets} group={group} />
      <StudentsTable students={data.students} alertBelow={data.alertBelowPercent} />
    </div>
  )
}
