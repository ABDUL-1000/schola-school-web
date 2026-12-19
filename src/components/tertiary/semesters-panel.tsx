import { CalendarDays, CheckCircle2, Loader2, Lock, LockOpen, Plus, Trash2 } from 'lucide-react'
import { Link } from '@tanstack/react-router'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { confirmDialog } from '@/components/ui/confirm-dialog'
import { cn } from '@/lib/utils'
import { useSemesters, useTertiaryAction } from './api'
import type { Semester, SessionWithSemesters } from './api'

import { tr } from '@/lib/i18n'

const day = (d: string | null) => (d ? d.slice(0, 10) : '')

/** Semesters inside each academic session: dates, the current one, and whether course registration is open. */
export function SemestersPanel() {
  const { data, isLoading } = useSemesters()
  if (isLoading || !data)
    return (
      <div className="flex justify-center p-16">
        <Loader2 className="size-7 animate-spin text-primary" />
      </div>
    )
  if (!data.sessions.length)
    return (
      <div className="rounded-2xl border border-dashed p-10 text-center text-sm text-muted-foreground">
        {tr('Create an academic session first (e.g. 2026/2027) on the')}
        <Link to="/dashboard/sessions" className="font-medium text-primary underline-offset-2 hover:underline">
          {tr('Sessions')}
        </Link>{' '}{tr('page, then add its semesters here.')}
      </div>
    )
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        {tr('A session has a first and second semester, and optionally a summer semester. The current semester moves on by its start date (like terms), and fees are set per semester in Finance. Students register courses for the current semester while registration is open; carry-overs are added for them automatically.')}
      </p>
      {data.sessions.map((s) => (
        <SessionCard key={s.id} session={s} />
      ))}
    </div>
  )
}

function SessionCard({ session }: { session: SessionWithSemesters }) {
  const add = useTertiaryAction<{ orders: Array<number> }>('post', () => `/sessions/${session.id}/semesters`, { success: 'Semesters added' })
  const has = (o: number) => session.semesters.some((x) => x.order === o)
  const missing = [1, 2].filter((o) => !has(o))

  return (
    <div className="overflow-hidden rounded-2xl border bg-card">
      <div className="flex flex-wrap items-center gap-2 border-b bg-muted/30 px-4 py-3">
        <CalendarDays className="size-4 text-primary" />
        <span className="font-semibold">{session.name}</span>
        {session.isCurrent && <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">{tr('Current session')}</span>}
        <div className="ms-auto flex gap-2">
          {missing.length > 0 && (
            <Button size="sm" variant="outline" className="gap-1" disabled={add.isPending} onClick={() => add.mutate({ orders: missing })}>
              <Plus className="size-3.5" /> {missing.length === 2 ? 'Add first & second semester' : `Add ${missing[0] === 1 ? 'first' : 'second'} semester`}
            </Button>
          )}
          {!has(3) && (
            <Button size="sm" variant="ghost" className="gap-1" disabled={add.isPending} onClick={() => add.mutate({ orders: [3] })}>
              <Plus className="size-3.5" />{' '}{tr('Summer')}
            </Button>
          )}
        </div>
      </div>
      {session.semesters.length ? (
        <div className="divide-y">
          {session.semesters.map((sem) => (
            <SemesterRow key={sem.id} sem={sem} />
          ))}
        </div>
      ) : (
        <p className="p-6 text-center text-sm text-muted-foreground">{tr('No semesters yet.')}</p>
      )}
    </div>
  )
}

function SemesterRow({ sem }: { sem: Semester }) {
  const update = useTertiaryAction<Partial<Semester> & { id: string }>('patch', (b) => `/semesters/${b.id}`)
  const del = useTertiaryAction<{ id: string }>('delete', (b) => `/semesters/${b.id}`, { success: 'Semester removed' })
  return (
    <div className="flex flex-wrap items-center gap-3 px-4 py-3">
      <div className="min-w-[140px] flex-1">
        <div className="flex items-center gap-2 text-sm font-medium">
          {sem.name}
          {sem.isCurrent && (
            <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
              <CheckCircle2 className="size-3" />{' '}{tr('Current')}
            </span>
          )}
          {sem.resultsReleased && <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">{tr('Results released')}</span>}
        </div>
      </div>
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Input type="date" className="h-8 w-[140px]" defaultValue={day(sem.startDate)} onBlur={(e) => e.target.value !== day(sem.startDate) && update.mutate({ id: sem.id, startDate: e.target.value || null })} aria-label={tr('Start date')} />
        to
        <Input type="date" className="h-8 w-[140px]" defaultValue={day(sem.endDate)} onBlur={(e) => e.target.value !== day(sem.endDate) && update.mutate({ id: sem.id, endDate: e.target.value || null })} aria-label={tr('End date')} />
      </div>
      <div className="flex items-center gap-1.5">
        {!sem.isCurrent && (
          <Button size="sm" variant="outline" onClick={() => update.mutate({ id: sem.id, isCurrent: true })} disabled={update.isPending}>
            {tr('Make current')}
          </Button>
        )}
        <button
          type="button"
          onClick={() => update.mutate({ id: sem.id, registrationOpen: !sem.registrationOpen })}
          className={cn(
            'inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors',
            sem.registrationOpen ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : 'text-muted-foreground hover:bg-muted',
          )}
        >
          {sem.registrationOpen ? <LockOpen className="size-3.5" /> : <Lock className="size-3.5" />}
          {tr('Registration {{value}}', { value: sem.registrationOpen ? 'open' : 'closed' })}
        </button>
        <button
          type="button"
          onClick={() =>
            void confirmDialog({ title: `Remove ${sem.name.toLowerCase()}?`, confirmText: 'Remove', danger: true }).then((ok) => {
              if (ok) del.mutate({ id: sem.id })
            })
          }
          className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-destructive"
          aria-label={tr('Remove {{name}}', { name: sem.name })}
        >
          <Trash2 className="size-4" />
        </button>
      </div>
    </div>
  )
}
