import { useMemo, useState } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import { AlertTriangle, ArrowLeft, CalendarDays, ChevronRight, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { BucketsTable, ClassAnalysisView, ClosedDays, GroupTabs, SexCards, TermEndedNotice, fmtDay, fmtPct, pctTone } from '@/components/attendance/analysis/analysis-view'
import { PrintRegisterButton } from '@/components/attendance/analysis/register-sheet'
import type { Group } from '@/components/attendance/analysis/types'
import { fetchRegisterSheet, useClassAnalysisQuery, useSchoolAnalysisQuery } from '@/hooks/queries/attendance-analysis.queries'
import { useSessionsQuery } from '@/hooks/queries/academic.queries'
import { currentTermOf } from '@/lib/current-term'
import { cn } from '@/lib/utils'
import { tr } from '@/lib/i18n'

export const Route = createFileRoute('/_authenticated/dashboard/attendance/analysis')({
  component: AttendanceAnalysisPage,
})

/** The whole school's student attendance by week, month or term — boys, girls and total — and each class. */
function AttendanceAnalysisPage() {
  const { data: sessions } = useSessionsQuery()
  const terms = useMemo(
    () => (sessions || []).flatMap((s: any) => (s.terms || []).map((t: any) => ({ id: t.id as string, label: `${t.name} · ${s.name}` }))),
    [sessions],
  )
  const current = currentTermOf(sessions)
  const [termId, setTermId] = useState<string>('')
  const term = termId || current?.id || ''
  const [group, setGroup] = useState<Group>('week')
  const [classId, setClassId] = useState<string | null>(null)

  const school = useSchoolAnalysisQuery({ termId: term || undefined, group })
  const cls = useClassAnalysisQuery(classId ?? undefined, { termId: term || undefined, group })
  const data = school.data

  return (
    <div className="w-full space-y-6 pb-10">
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
        <div>
          <h1 className="text-2xl font-black tracking-tight">{tr('Attendance analysis')}</h1>
          <p className="text-sm text-muted-foreground">
            {tr('Weekly, monthly and term attendance for boys, girls and the whole school. Weekends and holidays are left out automatically.')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={term} onValueChange={setTermId}>
            <SelectTrigger className="w-[240px] bg-background">
              <SelectValue placeholder={tr('Choose term')} />
            </SelectTrigger>
            <SelectContent>
              {terms.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="outline" asChild>
            <Link to="/dashboard/attendance/calendar">
              <CalendarDays className="me-1.5 size-4" />
              {tr('Holidays & settings')}
            </Link>
          </Button>
        </div>
      </div>

      {classId ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="icon" onClick={() => setClassId(null)} aria-label={tr('Back')}>
                <ArrowLeft className="size-5 rtl:rotate-180" />
              </Button>
              <div>
                <h2 className="text-xl font-bold">{cls.data?.class.name ?? '…'}</h2>
                {cls.data?.class.formMaster ? <p className="text-sm text-muted-foreground">{tr('Form master: {{name}}', { name: cls.data.class.formMaster })}</p> : null}
              </div>
            </div>
            <PrintRegisterButton load={(r) => fetchRegisterSheet(classId, r)} />
          </div>
          {cls.isLoading || !cls.data ? <Loader2 className="mx-auto mt-10 size-6 animate-spin text-primary" /> : <ClassAnalysisView data={cls.data} group={group} onGroup={setGroup} />}
        </div>
      ) : school.isLoading || !data ? (
        <Loader2 className="mx-auto mt-10 size-6 animate-spin text-primary" />
      ) : (
        <div className="space-y-6">
          {data.termEnded ? <TermEndedNotice term={data.term} /> : null}
          <SexCards roll={data.roll} total={data.total} sessionsPerDay={data.sessionsPerDay} daysOpen={data.daysOpen} />
          <ClosedDays closed={data.closed} />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">{tr('Whole school by period')}</h2>
            <GroupTabs value={group} onChange={setGroup} />
          </div>
          <BucketsTable buckets={data.buckets} group={group} />

          <Card className="shadow-sm">
            <CardHeader>
              <CardTitle className="text-base">{tr('Classes')}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto rounded-lg border">
                <table className="w-full text-sm">
                  <thead className="bg-muted/50 text-xs text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 text-start font-medium">{tr('Class')}</th>
                      <th className="px-3 py-2 text-end font-medium">{tr('On roll')}</th>
                      <th className="px-3 py-2 text-end font-medium">{tr('Boys')}</th>
                      <th className="px-3 py-2 text-end font-medium">{tr('Girls')}</th>
                      <th className="px-3 py-2 text-end font-medium">{tr('Total')}</th>
                      <th className="px-3 py-2 text-end font-medium">{tr('Registers not taken')}</th>
                      <th className="px-3 py-2 text-end font-medium">{tr('Last taken')}</th>
                      <th className="w-6" />
                    </tr>
                  </thead>
                  <tbody>
                    {data.classes.map((c) => (
                      <tr key={c.classId} className="cursor-pointer border-t hover:bg-muted/40" onClick={() => setClassId(c.classId)}>
                        <td className="px-3 py-2">
                          <div className="font-medium">{c.className}</div>
                          {c.formMaster ? <div className="text-xs text-muted-foreground">{c.formMaster}</div> : <div className="text-xs text-amber-600">{tr('No form master')}</div>}
                        </td>
                        <td className="px-3 py-2 text-end tabular-nums">
                          {c.roll.total}
                          <span className="ms-1 text-xs text-muted-foreground">
                            ({tr('{{b}}M {{g}}F', { b: c.roll.boys, g: c.roll.girls })})
                          </span>
                        </td>
                        <td className={cn('px-3 py-2 text-end tabular-nums', pctTone(c.boys.percent))}>{fmtPct(c.boys.percent)}</td>
                        <td className={cn('px-3 py-2 text-end tabular-nums', pctTone(c.girls.percent))}>{fmtPct(c.girls.percent)}</td>
                        <td className={cn('px-3 py-2 text-end font-semibold tabular-nums', pctTone(c.all.percent))}>{fmtPct(c.all.percent)}</td>
                        <td className="px-3 py-2 text-end tabular-nums">
                          {c.registersMissing ? (
                            <span className="inline-flex items-center gap-1 text-amber-600">
                              <AlertTriangle className="size-3.5" />
                              {c.registersMissing}
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="px-3 py-2 text-end text-xs text-muted-foreground">{c.lastTaken ? fmtDay(c.lastTaken) : tr('Never')}</td>
                        <td className="px-2">
                          <ChevronRight className="size-4 text-muted-foreground rtl:rotate-180" />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  )
}
