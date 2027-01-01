import { useEffect, useState } from 'react'
import { Loader2, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { CustomSelect } from '@/components/ui/custom-select'
import { DateField } from '@/components/ui/date-field'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { AUDIENCE_LABEL, KIND_LABEL } from '@/components/calendar/school-calendar'
import type { CalendarItem } from '@/components/calendar/school-calendar'
import { toast } from '@/lib/toast'
import { tr } from '@/lib/i18n'
import { confirmDialog } from '@/components/ui/confirm-dialog'

/**
 * Add or change a calendar entry. Events (PTA, sports, exams week...) can be
 * for everyone, staff, students & parents, or parents only, and for some
 * classes. When holiday handlers are given (school side), "Holiday" and
 * "Mid-term break" close the school on those days instead.
 */

export type EventPayload = {
  title: string
  description: string
  kind: string
  startDate: string
  endDate: string
  allDay: boolean
  startTime: string
  endTime: string
  audience: string
  classIds: Array<string>
  /** Tell the people it's for (bell, push and the apps). */
  notify: boolean
}

export type CalendarApi = {
  saveEvent: (id: string | null, body: EventPayload) => Promise<unknown>
  removeEvent: (id: string) => Promise<unknown>
  /** School side only: holidays close the school (left out of attendance). */
  saveHoliday?: (id: string | null, body: { name: string; startDate: string; endDate: string; kind: string }) => Promise<unknown>
  removeHoliday?: (id: string) => Promise<unknown>
}

const EVENT_KINDS = ['EVENT', 'EXAM', 'MEETING', 'PTA', 'SPORTS', 'CULTURAL', 'RESUMPTION', 'OTHER']
const HOLIDAY_KINDS = ['CLOSURE', 'MIDTERM', 'PUBLIC']

export function EventDialog({
  open,
  onOpenChange,
  item,
  day,
  classes,
  api,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  /** The entry being changed; null to add one. */
  item: CalendarItem | null
  /** The day picked on the calendar (new entries start there). */
  day: string
  classes: Array<{ id: string; name: string }>
  api: CalendarApi
}) {
  const [form, setForm] = useState<EventPayload>(() => blank(day))
  const [busy, setBusy] = useState<'save' | 'delete' | null>(null)
  const holidaysAllowed = !!api.saveHoliday
  const isHoliday = HOLIDAY_KINDS.includes(form.kind)

  useEffect(() => {
    if (!open) return
    if (!item) {
      setForm(blank(day))
      return
    }
    setForm({
      title: item.title,
      description: item.description ?? '',
      kind: item.kind,
      startDate: item.startDate,
      endDate: item.endDate,
      allDay: !item.startTime,
      startTime: item.startTime ?? '',
      endTime: item.endTime ?? '',
      audience: item.audience ?? 'ALL',
      classIds: item.classIds,
      notify: true,
    })
  }, [open, item, day])

  const set = <TKey extends keyof EventPayload>(k: TKey, v: EventPayload[TKey]) => setForm((f) => ({ ...f, [k]: v }))

  const editingHoliday = item?.source === 'HOLIDAY'
  const kinds = editingHoliday ? HOLIDAY_KINDS : item ? EVENT_KINDS : holidaysAllowed ? [...EVENT_KINDS, 'CLOSURE', 'MIDTERM'] : EVENT_KINDS

  const save = async () => {
    if (!form.title.trim()) return toast.error(tr('Give it a title'))
    if (!form.startDate) return toast.error(tr('Pick the date'))
    const endDate = form.endDate && form.endDate >= form.startDate ? form.endDate : form.startDate
    setBusy('save')
    try {
      if (isHoliday && api.saveHoliday) {
        await api.saveHoliday(item?.holidayId ?? null, { name: form.title.trim(), startDate: form.startDate, endDate, kind: form.kind })
      } else {
        await api.saveEvent(item?.source === 'EVENT' ? item.id : null, { ...form, title: form.title.trim(), endDate })
      }
      toast.success(item ? tr('Saved') : tr('Added to the calendar'))
      onOpenChange(false)
    } catch (e: any) {
      toast.error(e?.response?.data?.message || e?.message || tr('Could not save'))
    } finally {
      setBusy(null)
    }
  }

  const remove = async () => {
    if (!item) return
    const upcoming = item.endDate >= new Date().toISOString().slice(0, 10)
    const note = item.source === 'EVENT' && upcoming ? ` ${tr('The people it was for will be told it’s cancelled.')}` : ''
    if (!(await confirmDialog({ title: tr('Remove "{{title}}" from the calendar?', { title: item.title }), description: note.trim() || undefined, confirmText: tr('Remove'), danger: true }))) return
    setBusy('delete')
    try {
      if (item.source === 'HOLIDAY' && item.holidayId && api.removeHoliday) await api.removeHoliday(item.holidayId)
      else await api.removeEvent(item.id)
      toast.success(tr('Removed'))
      onOpenChange(false)
    } catch (e: any) {
      toast.error(e?.response?.data?.message || e?.message || tr('Could not remove'))
    } finally {
      setBusy(null)
    }
  }

  const toggleClass = (id: string, on: boolean) => set('classIds', on ? [...form.classIds, id] : form.classIds.filter((c) => c !== id))

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{item ? tr('Edit calendar entry') : tr('Add to the calendar')}</DialogTitle>
          <DialogDescription>
            {isHoliday ? tr('The school is closed on these days: they are left out of attendance and registers can’t be taken.') : tr('Students, parents and staff see it on their calendar, depending on who it’s for.')}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4">
          <div className="space-y-1.5">
            <Label>{tr('Title')}</Label>
            <Input value={form.title} onChange={(e) => set('title', e.target.value)} placeholder={tr('e.g. PTA meeting, Inter-house sports')} maxLength={160} />
          </div>

          <div className="space-y-1.5">
            <Label>{tr('Type')}</Label>
            <CustomSelect value={form.kind} onValueChange={(v) => set('kind', v)} items={kinds.map((k) => ({ label: tr(k === 'CLOSURE' ? 'Holiday – school closed' : KIND_LABEL[k] ?? k), value: k }))} />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>{tr('Starts')}</Label>
              <DateField value={form.startDate} onChange={(v) => setForm((f) => ({ ...f, startDate: v, endDate: f.endDate && f.endDate < v ? v : f.endDate }))} />
            </div>
            <div className="space-y-1.5">
              <Label>{tr('Ends')}</Label>
              <DateField value={form.endDate} min={form.startDate} onChange={(v) => set('endDate', v)} placeholder={tr('Same day')} />
            </div>
          </div>

          {!isHoliday ? (
            <>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={form.allDay} onCheckedChange={(v) => set('allDay', v === true)} />
                {tr('All day')}
              </label>
              {!form.allDay ? (
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label>{tr('From')}</Label>
                    <Input type="time" value={form.startTime} onChange={(e) => set('startTime', e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>{tr('To')}</Label>
                    <Input type="time" value={form.endTime} onChange={(e) => set('endTime', e.target.value)} />
                  </div>
                </div>
              ) : null}

              <div className="space-y-1.5">
                <Label>{tr('Who is it for?')}</Label>
                <CustomSelect value={form.audience} onValueChange={(v) => set('audience', v)} items={Object.keys(AUDIENCE_LABEL).map((a) => ({ label: tr(AUDIENCE_LABEL[a]), value: a }))} />
              </div>

              {form.audience !== 'STAFF' && classes.length ? (
                <div className="space-y-1.5">
                  <Label>{tr('Only some classes?')}</Label>
                  <p className="text-xs text-muted-foreground">{tr('Leave all unticked for the whole school.')}</p>
                  <div className="grid max-h-40 grid-cols-2 gap-1.5 overflow-y-auto rounded-md border p-2 sm:grid-cols-3">
                    {classes.map((c) => (
                      <label key={c.id} className="flex items-center gap-2 text-xs">
                        <Checkbox checked={form.classIds.includes(c.id)} onCheckedChange={(v) => toggleClass(c.id, v === true)} />
                        <span className="truncate">{c.name}</span>
                      </label>
                    ))}
                  </div>
                </div>
              ) : null}

              <label className="flex items-start gap-2 rounded-md border bg-muted/30 p-2.5 text-sm">
                <Checkbox className="mt-0.5" checked={form.notify} onCheckedChange={(v) => set('notify', v === true)} />
                <span>
                  {item ? tr('Let people know if the date or time changes') : tr('Let people know')}
                  <span className="block text-xs text-muted-foreground">{tr('Sends a notification to everyone it’s for: on the web and in the apps.')}</span>
                </span>
              </label>

              <div className="space-y-1.5">
                <Label>{tr('Details (optional)')}</Label>
                <Textarea value={form.description} onChange={(e) => set('description', e.target.value)} rows={3} maxLength={2000} placeholder={tr('Venue, what to bring, dress code...')} />
              </div>
            </>
          ) : null}
        </div>

        <DialogFooter className="gap-2 sm:justify-between">
          {item ? (
            <Button variant="ghost" className="text-destructive hover:text-destructive" onClick={remove} disabled={!!busy}>
              {busy === 'delete' ? <Loader2 className="me-1 size-4 animate-spin" /> : <Trash2 className="me-1 size-4" />}
              {tr('Remove')}
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>{tr('Cancel')}</Button>
            <Button onClick={save} disabled={!!busy}>
              {busy === 'save' ? <Loader2 className="me-1 size-4 animate-spin" /> : null}
              {tr('Save')}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function blank(day: string): EventPayload {
  return { title: '', description: '', kind: 'EVENT', startDate: day, endDate: '', allDay: true, startTime: '', endTime: '', audience: 'ALL', classIds: [], notify: true }
}
