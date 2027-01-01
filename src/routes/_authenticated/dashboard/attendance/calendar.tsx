import { useEffect, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { CalendarPlus, Loader2, Pencil, RotateCcw, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { fmtRange } from '@/components/attendance/analysis/analysis-view'
import {
  type HolidayItem,
  useAddHoliday,
  useHolidaysQuery,
  useRegisterSettingsQuery,
  useRemoveHoliday,
  useSaveRegisterSettings,
  useSetBuiltinHoliday,
  useUpdateHoliday,
} from '@/hooks/queries/attendance-analysis.queries'
import { toast } from '@/lib/toast'
import { tr } from '@/lib/i18n'
import { confirmDialog } from '@/components/ui/confirm-dialog'

export const Route = createFileRoute('/_authenticated/dashboard/attendance/calendar')({
  component: AttendanceCalendarPage,
})

const KIND_LABEL: Record<string, string> = { PUBLIC: 'Public holiday', MIDTERM: 'Mid-term break', CLOSURE: 'School closed' }

/** How the register is marked, absence alerts, and the days the school is closed. */
function AttendanceCalendarPage() {
  const [year, setYear] = useState(new Date().getFullYear())
  return (
    <div className="w-full space-y-6 pb-10">
      <div>
        <h1 className="text-2xl font-black tracking-tight">{tr('Holidays & register settings')}</h1>
        <p className="text-sm text-muted-foreground">
          {tr('Weekends are always closed. Nigerian public holidays are filled in for you; add your own (mid-term break, closures). Closed days are left out of attendance, and form masters can’t take a register on them.')}
        </p>
      </div>
      <RegisterSettingsCard />
      <HolidaysCard year={year} setYear={setYear} />
    </div>
  )
}

function RegisterSettingsCard() {
  const { data } = useRegisterSettingsQuery()
  const save = useSaveRegisterSettings()
  const [sessions, setSessions] = useState('1')
  const [days, setDays] = useState('3')
  const [percent, setPercent] = useState('75')
  useEffect(() => {
    if (!data) return
    setSessions(String(data.registerSessions))
    setDays(String(data.absenceAlertDays))
    setPercent(String(data.absenceAlertPercent))
  }, [data])
  const submit = async () => {
    try {
      await save.mutateAsync({ registerSessions: Number(sessions), absenceAlertDays: Number(days) || 0, absenceAlertPercent: Number(percent) || 0 })
      toast.success(tr('Register settings saved'))
    } catch (e: any) {
      toast.error(e?.message || tr('Could not save'))
    }
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{tr('Student register')}</CardTitle>
        <CardDescription>{tr('How often form masters mark the register, and when parents and the form master are alerted.')}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 md:grid-cols-3">
        <div className="space-y-2">
          <Label>{tr('Marked')}</Label>
          <Select value={sessions} onValueChange={setSessions}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="1">{tr('Once a day')}</SelectItem>
              <SelectItem value="2">{tr('Twice a day (morning and afternoon)')}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label>{tr('Alert after absent days in a row')}</Label>
          <Input type="number" min={0} max={30} value={days} onChange={(e) => setDays(e.target.value)} />
          <p className="text-xs text-muted-foreground">{tr('0 turns it off.')}</p>
        </div>
        <div className="space-y-2">
          <Label>{tr('Alert when term attendance falls below (%)')}</Label>
          <Input type="number" min={0} max={100} value={percent} onChange={(e) => setPercent(e.target.value)} />
          <p className="text-xs text-muted-foreground">{tr('0 turns it off. Checked after 10 registers.')}</p>
        </div>
        <div className="md:col-span-3">
          <Button onClick={() => void submit()} disabled={save.isPending}>
            {save.isPending ? <Loader2 className="me-1.5 size-4 animate-spin" /> : null}
            {tr('Save settings')}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

type Editing = { mode: 'new' } | { mode: 'school'; h: HolidayItem } | { mode: 'builtin'; h: HolidayItem }

function HolidaysCard({ year, setYear }: { year: number; setYear: (y: number) => void }) {
  const { data, isLoading } = useHolidaysQuery(year)
  const remove = useRemoveHoliday()
  const builtin = useSetBuiltinHoliday()
  const [editing, setEditing] = useState<Editing | null>(null)
  const run = async (fn: () => Promise<any>) => {
    try {
      const r = await fn()
      if (r?.message) toast.success(r.message)
    } catch (e: any) {
      toast.error(e?.message || tr('Something went wrong'))
    }
  }
  const thisYear = new Date().getFullYear()
  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0">
        <div>
          <CardTitle className="text-base">{tr('Holidays')}</CardTitle>
          <CardDescription>{tr('Sallah dates are estimates. Confirm or move them when the government announces them.')}</CardDescription>
        </div>
        <div className="flex items-center gap-2">
          <Select value={String(year)} onValueChange={(v) => setYear(Number(v))}>
            <SelectTrigger className="w-[110px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[thisYear - 1, thisYear, thisYear + 1, thisYear + 2].map((y) => (
                <SelectItem key={y} value={String(y)}>
                  {y}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button onClick={() => setEditing({ mode: 'new' })}>
            <CalendarPlus className="me-1.5 size-4" />
            {tr('Add holiday')}
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <Loader2 className="mx-auto size-6 animate-spin text-primary" />
        ) : !data?.length ? (
          <p className="py-6 text-center text-sm text-muted-foreground">{tr('No holidays this year.')}</p>
        ) : (
          <div className="divide-y rounded-lg border">
            {data.map((h) => (
              <div key={`${h.key ?? h.id}`} className={`flex flex-wrap items-center gap-3 px-4 py-3 ${h.removed ? 'opacity-60' : ''}`}>
                <div className="min-w-[140px] text-sm font-medium tabular-nums">{fmtRange(h.startDate, h.endDate)}</div>
                <div className="flex-1">
                  <div className={`font-medium ${h.removed ? 'line-through' : ''}`}>{h.name}</div>
                  <div className="mt-0.5 flex flex-wrap gap-1.5">
                    <Badge variant="secondary" className="font-normal">
                      {tr(KIND_LABEL[h.kind] ?? h.kind)}
                    </Badge>
                    {h.source === 'BUILTIN' ? (
                      <Badge variant="outline" className="font-normal">
                        {tr('National')}
                      </Badge>
                    ) : null}
                    {h.estimated ? (
                      <Badge variant="outline" className="border-amber-300 font-normal text-amber-700">
                        {tr('Estimated date')}
                      </Badge>
                    ) : null}
                    {h.removed ? (
                      <Badge variant="outline" className="font-normal">
                        {tr('School open')}
                      </Badge>
                    ) : null}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  {h.source === 'SCHOOL' ? (
                    <>
                      <Button variant="ghost" size="icon" onClick={() => setEditing({ mode: 'school', h })} aria-label={tr('Edit')}>
                        <Pencil className="size-4" />
                      </Button>
                      <Button variant="ghost" size="icon" onClick={async () => { if (await confirmDialog({ title: tr('Remove {{name}}?', { name: h.name }), description: tr('The school will be open on these days again, and registers can be taken.'), confirmText: tr('Remove'), danger: true })) void run(() => remove.mutateAsync(h.id!)) }} aria-label={tr('Remove')}>
                        <Trash2 className="size-4 text-red-600" />
                      </Button>
                    </>
                  ) : h.removed ? (
                    <Button variant="ghost" size="sm" onClick={() => void run(() => builtin.mutateAsync({ key: h.key!, open: false }))}>
                      <RotateCcw className="me-1 size-4" />
                      {tr('Close on this day')}
                    </Button>
                  ) : (
                    <>
                      <Button variant="ghost" size="sm" onClick={() => setEditing({ mode: 'builtin', h })}>
                        <Pencil className="me-1 size-4" />
                        {h.estimated ? tr('Confirm date') : tr('Move')}
                      </Button>
                      {h.id ? (
                        <Button variant="ghost" size="icon" onClick={async () => { if (await confirmDialog({ title: tr('Go back to the national date for {{name}}?', { name: h.name }), confirmText: tr('Go back') })) void run(() => remove.mutateAsync(h.id!)) }} aria-label={tr('Back to the national date')}>
                          <RotateCcw className="size-4" />
                        </Button>
                      ) : null}
                      <Button variant="ghost" size="sm" onClick={() => void run(() => builtin.mutateAsync({ key: h.key!, open: true }))}>
                        {tr('We open')}
                      </Button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
      {editing ? <HolidayDialog editing={editing} onClose={() => setEditing(null)} /> : null}
    </Card>
  )
}

function HolidayDialog({ editing, onClose }: { editing: Editing; onClose: () => void }) {
  const h = editing.mode === 'new' ? null : editing.h
  const [name, setName] = useState(h?.name ?? '')
  const [start, setStart] = useState(h?.startDate ?? '')
  const [end, setEnd] = useState(h?.endDate ?? '')
  const [kind, setKind] = useState(h?.kind ?? 'MIDTERM')
  const add = useAddHoliday()
  const update = useUpdateHoliday()
  const builtin = useSetBuiltinHoliday()
  const busy = add.isPending || update.isPending || builtin.isPending
  const submit = async () => {
    if (!name.trim() || !start) return toast.error(tr('Enter a name and a date'))
    const body = { name: name.trim(), startDate: start, endDate: end || start }
    try {
      if (editing.mode === 'new') await add.mutateAsync({ ...body, kind })
      else if (editing.mode === 'school') await update.mutateAsync({ id: editing.h.id!, ...body, kind })
      else await builtin.mutateAsync({ key: editing.h.key!, ...body })
      toast.success(tr('Holiday saved'))
      onClose()
    } catch (e: any) {
      toast.error(e?.message || tr('Could not save'))
    }
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editing.mode === 'new' ? tr('Add holiday') : editing.mode === 'builtin' ? tr('Confirm or move this holiday') : tr('Edit holiday')}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label>{tr('Name')}</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={tr('e.g. Mid-term break')} maxLength={160} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>{tr('From')}</Label>
              <Input type="date" value={start} onChange={(e) => setStart(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>{tr('To (last day closed)')}</Label>
              <Input type="date" value={end} min={start} onChange={(e) => setEnd(e.target.value)} />
            </div>
          </div>
          {editing.mode !== 'builtin' ? (
            <div className="space-y-2">
              <Label>{tr('Type')}</Label>
              <Select value={kind} onValueChange={setKind}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(KIND_LABEL).map(([k, v]) => (
                    <SelectItem key={k} value={k}>
                      {tr(v)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {tr('Cancel')}
          </Button>
          <Button onClick={() => void submit()} disabled={busy}>
            {busy ? <Loader2 className="me-1.5 size-4 animate-spin" /> : null}
            {tr('Save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
