import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, ChevronDown, ChevronUp, Loader2 } from 'lucide-react'
import { api } from '@/lib/api'
import { toast } from '@/lib/toast'
import { Button } from '@/components/ui/button'
import { tr } from '@/lib/i18n'

interface SharedSubject {
  classId: string
  className: string
  branch: string | null
  subjectId: string
  subject: string
  teachers: Array<{ id: string; fullname: string; lessons: number }>
}

const KEY = ['curriculum', 'shared-subjects']

/**
 * Class subjects that more than one teacher has (from before the one-teacher
 * rule). The school picks who keeps each one; the others' lessons pass over.
 * Shows nothing when there are none.
 */
export function SharedSubjectsCard() {
  const qc = useQueryClient()
  const [open, setOpen] = useState(false)
  const { data } = useQuery({
    queryKey: KEY,
    queryFn: async () => (await api.get('/school/class/shared-subjects')).data.data as { items: Array<SharedSubject> },
    staleTime: 60_000,
  })
  const resolve = useMutation({
    mutationFn: async (body: { classId: string; subjectId: string; keepStaffId: string }) =>
      (await api.post('/school/class/shared-subjects/resolve', body)).data as { message: string },
    onSuccess: (res) => {
      toast.success(res.message)
      for (const k of [KEY, ['class-subjects'], ['staff-teaching'], ['subjects'], ['timetable'], ['teaching-slots']]) {
        void qc.invalidateQueries({ queryKey: k })
      }
    },
    onError: (e: any) => toast.error(e?.message || tr('Could not save')),
  })

  const items = data?.items ?? []
  if (!items.length) return null
  const manyBranches = new Set(items.map((i) => i.branch)).size > 1

  return (
    <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100">
      <button type="button" className="flex w-full items-start gap-2 text-start" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <AlertTriangle className="mt-0.5 size-4 shrink-0" />
        <span className="flex-1 text-sm">
          <span className="font-semibold">
            {items.length === 1 ? tr('1 class subject has more than one teacher') : tr('{{n}} class subjects have more than one teacher', { n: items.length })}
          </span>
          <span className="block text-xs opacity-80">{tr('A subject now has one teacher per class. Pick who keeps each one; the others’ lessons move to them.')}</span>
        </span>
        {open ? <ChevronUp className="size-4 shrink-0" /> : <ChevronDown className="size-4 shrink-0" />}
      </button>

      {open && (
        <ul className="mt-3 divide-y divide-amber-200 rounded-lg border border-amber-200 bg-white dark:divide-amber-900 dark:border-amber-900 dark:bg-background">
          {items.map((it) => {
            const busy = resolve.isPending && resolve.variables.classId === it.classId && resolve.variables.subjectId === it.subjectId
            return (
              <li key={`${it.classId}|${it.subjectId}`} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1 text-sm text-foreground">
                  <span className="font-medium">{it.subject}</span> <span className="text-muted-foreground">· {it.className}{manyBranches && it.branch ? ` (${it.branch})` : ''}</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs text-muted-foreground">{tr('Keep')}:</span>
                  {it.teachers.map((t) => (
                    <Button
                      key={t.id}
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs"
                      disabled={resolve.isPending}
                      onClick={() => resolve.mutate({ classId: it.classId, subjectId: it.subjectId, keepStaffId: t.id })}
                    >
                      {busy && resolve.variables.keepStaffId === t.id && <Loader2 className="size-3 animate-spin" />}
                      {t.fullname}
                      {t.lessons ? <span className="text-muted-foreground"> · {tr('{{n}} lessons', { n: t.lessons })}</span> : null}
                    </Button>
                  ))}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
