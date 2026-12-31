import { useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { Settings2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { SchoolCalendar, gridRange } from '@/components/calendar/school-calendar'
import type { CalendarItem } from '@/components/calendar/school-calendar'
import { EventDialog } from '@/components/calendar/event-dialog'
import { useCalendarMutations, useCalendarQuery } from '@/hooks/queries/calendar.queries'
import { useClassesQuery } from '@/hooks/queries/class.queries'
import { tr } from '@/lib/i18n'

export const Route = createFileRoute('/_authenticated/dashboard/calendar')({
  component: CalendarPage,
})

/** The school calendar: set events and holidays; students, parents and staff see them. */
function CalendarPage() {
  const [month, setMonth] = useState(() => new Date())
  const { from, to } = gridRange(month)
  const { data, isLoading } = useCalendarQuery(from, to)
  const { data: classData } = useClassesQuery(undefined, undefined, 1, 500)
  const classes: Array<{ id: string; name: string }> = ((classData as any)?.data ?? []).map((c: any) => ({ id: c.id, name: c.name }))
  const classNames = Object.fromEntries(classes.map((c) => [c.id, c.name]))
  const m = useCalendarMutations()

  const [dialog, setDialog] = useState<{ item: CalendarItem | null; day: string } | null>(null)

  return (
    <div className="w-full space-y-6 pb-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black tracking-tight">{tr('School calendar')}</h1>
          <p className="text-sm text-muted-foreground">
            {tr('Term dates, holidays and school events. Students, parents and staff see this calendar on the web and in the apps.')}
          </p>
        </div>
        <Button variant="outline" size="sm" asChild>
          <Link to="/dashboard/attendance/calendar">
            <Settings2 className="me-1.5 size-4" />
            {tr('Public holidays & register settings')}
          </Link>
        </Button>
      </div>

      <SchoolCalendar
        month={month}
        onMonthChange={setMonth}
        items={data?.items ?? []}
        isLoading={isLoading}
        canEdit
        isEditable={(i) => i.source === 'EVENT' || (i.source === 'HOLIDAY' && !!i.holidayId && !i.builtinKey)}
        onAdd={(day) => setDialog({ item: null, day })}
        onEdit={(item) => setDialog({ item, day: item.startDate })}
        classNames={classNames}
      />

      <EventDialog
        open={!!dialog}
        onOpenChange={(o) => !o && setDialog(null)}
        item={dialog?.item ?? null}
        day={dialog?.day ?? from}
        classes={classes}
        api={{
          saveEvent: (id, body) => m.saveEvent.mutateAsync({ id, body }),
          removeEvent: (id) => m.removeEvent.mutateAsync(id),
          saveHoliday: (id, body) => m.saveHoliday.mutateAsync({ id, body }),
          removeHoliday: (id) => m.removeHoliday.mutateAsync(id),
        }}
      />
    </div>
  )
}
