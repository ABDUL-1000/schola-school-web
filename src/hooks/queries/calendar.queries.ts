import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'
import type { CalendarItem } from '@/components/calendar/school-calendar'
import type { EventPayload } from '@/components/calendar/event-dialog'

/** The school calendar: term dates, holidays and the school's events. */
export const calendarKeys = { all: ['calendar'] as const, range: (from: string, to: string) => ['calendar', from, to] as const }

export function useCalendarQuery(from: string, to: string) {
  return useQuery({
    queryKey: calendarKeys.range(from, to),
    queryFn: async () => (await api.get('/school/calendar', { params: { from, to } })).data.data as { from: string; to: string; items: Array<CalendarItem> },
    placeholderData: (prev) => prev,
  })
}

export function useCalendarMutations() {
  const qc = useQueryClient()
  const done = () => qc.invalidateQueries({ queryKey: calendarKeys.all })
  const saveEvent = useMutation({
    mutationFn: ({ id, body }: { id: string | null; body: EventPayload }) =>
      (id ? api.patch(`/school/calendar/events/${id}`, body) : api.post('/school/calendar/events', body)).then((r) => r.data.data),
    onSuccess: done,
  })
  const removeEvent = useMutation({ mutationFn: (id: string) => api.delete(`/school/calendar/events/${id}`).then((r) => r.data.data), onSuccess: done })
  // Holidays share the attendance holiday list (closed days are left out of attendance).
  const saveHoliday = useMutation({
    mutationFn: ({ id, body }: { id: string | null; body: { name: string; startDate: string; endDate: string; kind: string } }) =>
      (id ? api.patch(`/school/attendance/holidays/${id}`, body) : api.post('/school/attendance/holidays', body)).then((r) => r.data.data),
    onSuccess: () => {
      void done()
      void qc.invalidateQueries({ queryKey: ['attendance-analysis'] })
    },
  })
  const removeHoliday = useMutation({ mutationFn: (id: string) => api.delete(`/school/attendance/holidays/${id}`).then((r) => r.data.data), onSuccess: done })
  return { saveEvent, removeEvent, saveHoliday, removeHoliday }
}
