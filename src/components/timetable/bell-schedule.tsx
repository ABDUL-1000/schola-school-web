import { useEffect, useMemo, useState } from 'react'
import { Clock, RotateCcw } from 'lucide-react'
import { DEFAULT_BELL_SCHEDULE, type BellScheduleDTO, type WeekDay } from '@/hooks/api/timetable.api'
import {
  useApplyBellScheduleMutation,
  useResetDayScheduleMutation,
  useScheduleQuery,
} from '@/hooks/queries/timetable.queries'
import { Button } from '@/components/ui/button'
import { AppDrawer } from '@/components/ui/app-drawer'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { toast } from '@/lib/toast'

import { tr } from '@/lib/i18n'

type Options = Omit<BellScheduleDTO, 'branchId' | 'days'>

const WEEK: Array<WeekDay> = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY']
const dayName = (d: string) => d.charAt(0) + d.slice(1).toLowerCase()
const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
const toTime = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

/** Same layout the server builds: whole periods back to back, the break after the last one that fits. */
function preview(o: Options): { rows: Array<{ label: string; start: string; end: string; isBreak: boolean }>; error?: string } {
  if (!/^\d\d:\d\d$/.test(o.startTime) || !/^\d\d:\d\d$/.test(o.endTime)) return { rows: [], error: 'Enter start and end times' }
  if (o.periodMinutes < 15 || o.periodMinutes > 120) return { rows: [], error: 'A period should be 15–120 minutes' }
  const s = toMin(o.startTime)
  const e = toMin(o.endTime)
  if (e <= s) return { rows: [], error: 'The day must end after it starts' }
  if (e - s < o.periodMinutes) return { rows: [], error: 'The day is shorter than one period' }
  const fill = (from: number, to: number, no: number) => {
    const n = Math.floor((to - from) / o.periodMinutes)
    return Array.from({ length: n }, (_, i) => ({
      label: `Period ${no + i}`,
      start: toTime(from + i * o.periodMinutes),
      end: toTime(from + (i + 1) * o.periodMinutes),
      isBreak: false,
    }))
  }
  if (!o.breakAt || !o.breakMinutes) return { rows: fill(s, e, 1) }
  const b = toMin(o.breakAt)
  const be = b + o.breakMinutes
  if (b <= s || be >= e) return { rows: [], error: 'The break must fall inside the school day' }
  const before = fill(s, b, 1)
  const breakStart = before.length ? toMin(before[before.length - 1].end) : s
  const after = fill(be, e, before.length + 1)
  if (!before.length && !after.length) return { rows: [], error: 'No whole period fits in this day' }
  return { rows: [...before, { label: 'Break', start: toTime(breakStart), end: toTime(be), isBreak: true }, ...after] }
}

/**
 * Lay out the school day. Every school starts on 8:00–14:00 with 40-minute
 * periods; the school can shorten periods, and give some days their own times
 * (a Friday that ends at 12:00 with 30-minute periods, say).
 */
export function BellScheduleButton({ branchId }: { branchId: string }) {
  const [open, setOpen] = useState(false)
  const [o, setO] = useState<Options>(DEFAULT_BELL_SCHEDULE)
  // Empty = the normal school day; otherwise only these days get these times.
  const [days, setDays] = useState<Array<WeekDay>>([])
  const apply = useApplyBellScheduleMutation()
  const reset = useResetDayScheduleMutation()
  const schedule = useScheduleQuery(branchId, open)
  const data = schedule.data

  // Start from what the school has now (normal day, or the first chosen day's own times).
  useEffect(() => {
    if (!open || !data) return
    const own = days.length ? data.days.find((d) => d.day === days[0] && d.custom) : null
    const settings = own?.settings ?? data.normal.settings
    if (settings) setO({ ...settings })
  }, [open, data, days.join(',')])
  useEffect(() => {
    if (open) setDays([])
  }, [open])

  const { rows, error } = useMemo(() => preview(o), [o])
  const set = (k: keyof Options, v: string | number | null) => setO((prev) => ({ ...prev, [k]: v }))
  const toggleDay = (d: WeekDay) => setDays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]))
  const teaching = rows.filter((r) => !r.isBreak).length

  const save = () =>
    apply.mutate(
      { branchId, ...o, ...(days.length ? { days } : {}) },
      {
        onSuccess: (r) => toast.success(r.message),
        onError: (e: any) => toast.error(e?.response?.data?.message || e?.message || tr('Could not set the bell schedule')),
      },
    )
  const backToNormal = (day: WeekDay) =>
    reset.mutate(
      { branchId, day },
      {
        onSuccess: (r) => toast.success(r.message),
        onError: (e: any) => toast.error(e?.response?.data?.message || e?.message || tr('Could not change this day')),
      },
    )

  return (
    <>
      <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setOpen(true)}>
        <Clock className="size-4" />{' '}{tr('Set up school day')}
      </Button>
      <AppDrawer
        open={open}
        onOpenChange={setOpen}
        title={tr('Set up the school day')}
        description={tr('Every period is the same length. Lessons already placed stay in their period; a lesson only comes off if its period no longer exists.')}
        footer={
          <>
            <Button onClick={save} disabled={!!error || apply.isPending}>
              {apply.isPending ? 'Saving...' : days.length ? `Use for ${days.map(dayName).join(', ')}` : 'Use for normal days'}
            </Button>
            <Button variant="outline" onClick={() => setO(DEFAULT_BELL_SCHEDULE)}>
              {tr('Default (8:00–14:00, 40 min)')}
            </Button>
          </>
        }
      >
        {/* This week at a glance */}
        {data && (
          <div className="mb-5 rounded-lg border">
            <div className="border-b bg-muted/40 px-3 py-2 text-xs font-medium">{tr('This week')}</div>
            <ul className="divide-y text-sm">
              {data.days.map((d) => (
                <li key={d.day} className="flex items-center justify-between gap-2 px-3 py-1.5">
                  <span className="font-medium">{dayName(d.day)}</span>
                  <span className="flex-1 text-xs text-muted-foreground tabular-nums">
                    {d.settings ? `${d.settings.startTime}–${d.settings.endTime} · ${d.teachingPeriods} × ${d.settings.periodMinutes} min` : 'No periods'}
                    {d.custom ? ' · own times' : ''}
                  </span>
                  {d.custom && (
                    <Button size="sm" variant="ghost" className="h-7 gap-1 text-xs" disabled={reset.isPending} onClick={() => backToNormal(d.day)}>
                      <RotateCcw className="size-3" />{' '}{tr('Normal times')}
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="mb-4 space-y-2">
          <Label>{tr('Which days?')}</Label>
          <div className="flex flex-wrap gap-1.5">
            <Button size="sm" variant={days.length ? 'outline' : 'default'} className="h-8" onClick={() => setDays([])}>
              {tr('Normal school days')}
            </Button>
            {WEEK.map((d) => (
              <Button key={d} size="sm" variant={days.includes(d) ? 'default' : 'outline'} className="h-8" onClick={() => toggleDay(d)}>
                {dayName(d).slice(0, 3)}
              </Button>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            {days.length
              ? `${days.map(dayName).join(', ')} will have their own times; other days stay as they are.`
              : 'Every day without its own times. To give Friday shorter periods, pick Fri.'}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <Field label={tr('School starts')}>
            <Input type="time" value={o.startTime} onChange={(e) => set('startTime', e.target.value)} />
          </Field>
          <Field label={tr('School ends')}>
            <Input type="time" value={o.endTime} onChange={(e) => set('endTime', e.target.value)} />
          </Field>
          <Field label={tr('Break starts')}>
            <Input type="time" value={o.breakAt || ''} onChange={(e) => set('breakAt', e.target.value || null)} />
          </Field>
          <Field label={tr('Break length (minutes)')}>
            <Input type="number" min={0} max={120} value={o.breakMinutes} onChange={(e) => set('breakMinutes', Number(e.target.value) || 0)} />
          </Field>
          <Field label={tr('Period length (minutes)')}>
            <Input type="number" min={15} max={120} value={o.periodMinutes} onChange={(e) => set('periodMinutes', Number(e.target.value) || 0)} />
          </Field>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">{tr('Leave “Break starts” empty for no break. Add assembly, sports or clubs afterwards with “Add period”.')}</p>

        <div className="mt-5 rounded-lg border">
          <div className="flex justify-between border-b bg-muted/40 px-3 py-2 text-xs font-medium">
            <span>{tr('Preview')}</span>
            {!error && rows.length > 0 && (
              <span className="text-muted-foreground">
                {tr('{{teaching}} periods · ends {{end}}', { teaching: teaching, end: rows[rows.length - 1].end })}
              </span>
            )}
          </div>
          {error ? (
            <p className="p-3 text-sm text-destructive">{error}</p>
          ) : (
            <ul className="divide-y text-sm">
              {rows.map((r) => (
                <li key={r.label + r.start} className={`flex justify-between px-3 py-1.5 ${r.isBreak ? 'bg-amber-50 font-medium text-amber-800 dark:bg-amber-950/40 dark:text-amber-200' : ''}`}>
                  <span>{r.label}</span>
                  <span className="tabular-nums text-muted-foreground">
                    {tr('{{start}} – {{end}} · {{value}} min', { start: r.start, end: r.end, value: toMin(r.end) - toMin(r.start) })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </AppDrawer>
    </>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      {children}
    </div>
  )
}
