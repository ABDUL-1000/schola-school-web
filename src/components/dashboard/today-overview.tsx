import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { format } from 'date-fns'
import {
  AlertCircle,
  ArrowRight,
  BookOpenCheck,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  GraduationCap,
  Library,
  Megaphone,
  MonitorPlay,
  NotebookPen,
  Sparkles,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useDashboardTodayQuery } from '@/hooks/queries/main.queries'
import { useAuthStore } from '@/api/store'
import { tr } from '@/lib/i18n'
import { cn } from '@/lib/utils'

/**
 * Top of the school dashboard: who is in today (staff and students), fees
 * received today, AI uses, everything waiting for approval, and shortcuts.
 */

type Tone = 'ok' | 'warn' | 'bad' | 'muted'

const toneClass: Record<Tone, string> = {
  ok: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  warn: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
  bad: 'bg-red-500/10 text-red-600 dark:text-red-400',
  muted: 'bg-muted text-muted-foreground',
}

const naira = (v: number) => `₦${Number(v || 0).toLocaleString('en-NG', { maximumFractionDigits: 0 })}`

function TodayTile({ to, icon, label, value, note, tone, search }: { to: string; icon: ReactNode; label: string; value: string; note?: string; tone: Tone; search?: Record<string, unknown> }) {
  return (
    <Link to={to} search={search} className="group rounded-xl border bg-card p-4 transition-colors hover:border-primary/40 hover:bg-accent/40">
      <div className="flex items-center gap-3">
        <div className={cn('flex size-10 shrink-0 items-center justify-center rounded-lg', toneClass[tone])}>{icon}</div>
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted-foreground">{label}</p>
          <p className="truncate text-lg font-bold leading-tight">{value}</p>
        </div>
      </div>
      {note ? <p className="mt-2 text-xs text-muted-foreground">{note}</p> : null}
    </Link>
  )
}

const QUICK_ACTIONS: Array<{ label: string; to: string; icon: ReactNode }> = [
  { label: 'Add student', to: '/dashboard/students/new', icon: <GraduationCap className="size-5" /> },
  { label: 'Add staff', to: '/dashboard/staff/new', icon: <UserPlus className="size-5" /> },
  { label: 'Fee payments', to: '/dashboard/finance/payments', icon: <Wallet className="size-5" /> },
  { label: 'Announcement', to: '/dashboard/announcements', icon: <Megaphone className="size-5" /> },
  { label: 'Staff attendance', to: '/dashboard/attendance/staff', icon: <UserCheck className="size-5" /> },
  { label: 'Student attendance', to: '/dashboard/attendance/students', icon: <CalendarDays className="size-5" /> },
  { label: 'Exams & tests', to: '/dashboard/exams', icon: <MonitorPlay className="size-5" /> },
  { label: 'Question bank', to: '/dashboard/question-bank', icon: <Library className="size-5" /> },
  { label: 'Results', to: '/dashboard/results', icon: <BookOpenCheck className="size-5" /> },
  { label: 'Lesson plans', to: '/dashboard/lesson-plans', icon: <NotebookPen className="size-5" /> },
  { label: 'Timetable', to: '/dashboard/timetable', icon: <CalendarClock className="size-5" /> },
  { label: 'AI for Teachers', to: '/dashboard/ai-teachers', icon: <Sparkles className="size-5" /> },
]

export function TodayOverview() {
  const user = useAuthStore((s) => s.user)
  const { data, isLoading, isError } = useDashboardTodayQuery()

  const attention: Array<{ to?: string; search?: Record<string, unknown>; text: string; tone: Tone }> = []
  if (data) {
    const a = data.approvals
    if (a.admissions) attention.push({ to: '/dashboard/enrolment-queue', text: tr('{{n}} admission(s) waiting', { n: a.admissions }), tone: 'warn' })
    if (a.staffApplications) attention.push({ to: '/dashboard/staff-queue', text: tr('{{n}} staff application(s) waiting', { n: a.staffApplications }), tone: 'warn' })
    if (a.leave) attention.push({ to: '/dashboard/hr/leaves', text: tr('{{n}} leave request(s) waiting', { n: a.leave }), tone: 'warn' })
    if (a.devices) attention.push({ to: '/dashboard/attendance/staff', search: { devices: 1 }, text: tr('{{n}} clock-in device(s) waiting for approval', { n: a.devices }), tone: 'warn' })
    if (a.lessonPlans) attention.push({ to: '/dashboard/lesson-plans', text: tr('{{n}} lesson plan(s) waiting for review', { n: a.lessonPlans }), tone: 'warn' })
    if (a.cbt) attention.push({ to: '/dashboard/exams', text: tr('{{n}} CBT exam(s) waiting for approval', { n: a.cbt }), tone: 'warn' })
    if (a.papers) attention.push({ text: tr('{{n}} question paper(s) waiting for the exam officer', { n: a.papers }), tone: 'muted' })
    if (data.ai && !data.ai.free && data.ai.left === 0)
      attention.push({ to: '/dashboard/ai-teachers', text: tr('Your teachers have no AI uses left'), tone: 'muted' })
  }

  const s = data?.staff
  const st = data?.students

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{user?.fullname || tr('Overview')}</h1>
          <p className="mt-1 text-muted-foreground">{format(new Date(), 'EEEE, d MMMM yyyy')}</p>
        </div>
        {data?.term ? (
          <div className="rounded-full border bg-card px-4 py-1.5 text-sm">
            <span className="font-semibold">{data.term.name}</span>
            <span className="text-muted-foreground"> · {data.term.session} · </span>
            <span className={cn('font-medium', data.term.daysLeft <= 14 && 'text-amber-600 dark:text-amber-400')}>
              {tr('{{n}} days left', { n: data.term.daysLeft })}
            </span>
          </div>
        ) : null}
      </div>

      {isError ? null : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {isLoading || !data || !s || !st ? (
            [1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-[88px] rounded-xl" />)
          ) : (
            <>
              <TodayTile
                to="/dashboard/attendance/staff"
                icon={<UserCheck className="size-5" />}
                label={tr('Staff in today')}
                value={tr('{{n}} / {{total}}', { n: s.clockedIn, total: s.total })}
                note={tr('{{late}} late · {{out}} not in', { late: s.late, out: s.notIn })}
                tone={s.total === 0 ? 'muted' : s.clockedIn / s.total >= 0.8 ? 'ok' : 'warn'}
              />
              <TodayTile
                to="/dashboard/attendance/students"
                icon={<Users className="size-5" />}
                label={tr('Registers taken')}
                value={tr('{{n}} / {{total}} classes', { n: st.classesMarked, total: st.classes })}
                note={tr('{{p}} present · {{a}} absent · {{l}} late', { p: st.present, a: st.absent, l: st.late })}
                tone={st.classes === 0 ? 'muted' : st.classesMarked >= st.classes ? 'ok' : 'warn'}
              />
              <TodayTile
                to="/dashboard/finance/payments"
                icon={<Wallet className="size-5" />}
                label={tr('Fees received today')}
                value={naira(data.feesToday.amount)}
                note={tr('{{n}} payment(s)', { n: data.feesToday.payments })}
                tone={data.feesToday.payments > 0 ? 'ok' : 'muted'}
              />
              <TodayTile
                to="/dashboard/ai-teachers"
                icon={<Sparkles className="size-5" />}
                label={tr('AI for Teachers')}
                value={data.ai ? tr('{{n}} uses left', { n: data.ai.left }) : '—'}
                note={
                  data.ai?.endsAt
                    ? tr('Pack ends {{date}}', { date: format(new Date(data.ai.endsAt), 'd MMM') })
                    : data.ai?.free
                      ? tr('Free AI included in your plan')
                      : tr('No AI pack yet')
                }
                tone={!data.ai ? 'muted' : data.ai.left > 0 || data.ai.free ? 'ok' : 'muted'}
              />
            </>
          )}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-lg">
              <AlertCircle className="size-5 text-primary" />
              {tr('Waiting for you')}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {isLoading ? (
              [1, 2, 3].map((i) => <Skeleton key={i} className="h-11 w-full" />)
            ) : attention.length === 0 ? (
              <div className="flex items-center gap-3 rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
                <CheckCircle2 className="size-5 text-emerald-500" />
                {tr('Nothing waiting for approval.')}
              </div>
            ) : (
              attention.map((a, i) => {
                const body = (
                  <>
                    <span className={cn('size-2 shrink-0 rounded-full', a.tone === 'bad' ? 'bg-red-500' : a.tone === 'warn' ? 'bg-amber-500' : 'bg-muted-foreground/40')} />
                    <span className="flex-1">{a.text}</span>
                    {a.to ? <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 rtl:rotate-180" /> : null}
                  </>
                )
                return a.to ? (
                  <Link key={i} to={a.to} search={a.search} className="group flex items-center gap-3 rounded-lg border p-3 text-sm transition-colors hover:bg-accent/50">
                    {body}
                  </Link>
                ) : (
                  <div key={i} className="flex items-center gap-3 rounded-lg border p-3 text-sm text-muted-foreground">
                    {body}
                  </div>
                )
              })
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-lg">
              <ClipboardCheck className="size-5 text-primary" />
              {tr('Quick actions')}
            </CardTitle>
            <CardDescription>{tr('Shortcuts to the everyday jobs')}</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
              {QUICK_ACTIONS.map((a) => (
                <Link
                  key={a.label}
                  to={a.to}
                  className="flex flex-col items-center gap-2 rounded-lg border p-3 text-center text-xs font-medium transition-colors hover:border-primary/40 hover:bg-primary/5"
                >
                  <span className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">{a.icon}</span>
                  {tr(a.label)}
                </Link>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
