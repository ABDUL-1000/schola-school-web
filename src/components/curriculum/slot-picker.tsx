import { useEffect, useRef } from 'react'
import { Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useTeachingSlots, type SlotOption, type WeekDayKey } from '@/hooks/queries/curriculum.queries'

import { tr } from '@/lib/i18n'

export const slotKey = (s: { day: WeekDayKey; periodId: string }) => `${s.day}_${s.periodId}`
export const keyToSlot = (k: string) => {
  const [day, periodId] = k.split('_') as [WeekDayKey, string]
  return { day, periodId }
}
const dayShort = (d: string) => d.charAt(0) + d.slice(1, 3).toLowerCase()

const WHY: Record<SlotOption['kind'], string> = {
  break: 'Break',
  free: 'Free',
  mine: 'This subject',
  class: 'Class has',
  teacher: 'Teacher is in',
  blocked: 'Teacher unavailable',
}

/**
 * The class's week, period by period. Free periods (free for the class and for
 * this teacher) can be picked; taken ones show who has them. `value` holds the
 * chosen slot keys; it starts from where the subject already is.
 */
export function SlotPicker({
  staffId,
  classId,
  subjectId,
  value,
  onChange,
  clashKeys,
  reserved,
}: {
  staffId: string
  classId: string
  subjectId?: string
  value: Set<string>
  onChange: (next: Set<string>) => void
  /** Slots the server just refused, shown in red. */
  clashKeys?: Set<string>
  /** Slots already picked for another subject (not saved yet): slot key → subject name. */
  reserved?: Map<string, string>
}) {
  const { data, isLoading, isFetching } = useTeachingSlots(staffId, classId, subjectId)
  const seeded = useRef('')

  // Start with the periods the subject already has in this class.
  useEffect(() => {
    if (!data) return
    const id = `${classId}|${subjectId}`
    if (seeded.current === id) return
    seeded.current = id
    onChange(new Set(data.days.flatMap((d) => d.periods.filter((p) => p.kind === 'mine' && !reserved?.has(slotKey(p))).map(slotKey))))
  }, [data, classId, subjectId])

  if (isLoading || !data) {
    return (
      <div className="flex items-center justify-center gap-2 py-6 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" />{' '}{tr('Loading the timetable…')}
      </div>
    )
  }

  const toggle = (p: SlotOption) => {
    if ((p.kind !== 'free' && p.kind !== 'mine') || reserved?.has(slotKey(p))) return
    const next = new Set(value)
    const k = slotKey(p)
    next.has(k) ? next.delete(k) : next.add(k)
    onChange(next)
  }
  const free = data.days.reduce((a, d) => a + d.periods.filter((p) => (p.kind === 'free' || p.kind === 'mine') && !reserved?.has(slotKey(p))).length, 0)

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <span className="size-3 rounded border border-primary bg-primary" />{' '}{tr('Chosen')}
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="size-3 rounded border border-emerald-400 bg-emerald-50 dark:bg-emerald-950/40" />{' '}{tr('Free')}
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="size-3 rounded border bg-muted" />{' '}{tr('Taken')}
        </span>
        {reserved?.size ? (
          <span className="inline-flex items-center gap-1">
            <span className="size-3 rounded border border-dashed border-amber-500 bg-amber-50 dark:bg-amber-950/40" />{' '}{tr('Picked for another subject')}
          </span>
        ) : null}
        <span className="ms-auto">
          {tr('{{size}} chosen · {{free}} free', { size: value.size, free: free })}{' '}{isFetching && <Loader2 className="inline size-3 animate-spin" />}
        </span>
      </div>
      <div className="space-y-1.5 overflow-x-auto">
        {data.days.map((d) => (
          <div key={d.day} className="flex min-w-max items-stretch gap-1">
            <div className="flex w-10 shrink-0 items-center text-xs font-semibold">{dayShort(d.day)}</div>
            {d.periods.map((p) => {
              const k = slotKey(p)
              const chosen = value.has(k)
              const heldBy = reserved?.get(k)
              const pickable = (p.kind === 'free' || p.kind === 'mine') && !heldBy
              const clash = clashKeys?.has(k)
              if (p.kind === 'break') {
                return (
                  <div
                    key={k}
                    title={`${p.detail || 'Break'} ${p.startTime}–${p.endTime}`}
                    className="flex w-5 items-center justify-center rounded bg-amber-100 text-[9px] font-medium text-amber-800 dark:bg-amber-950/50 dark:text-amber-200"
                  >
                    <span style={{ writingMode: 'vertical-rl' }}>{(p.detail || 'Break').slice(0, 5)}</span>
                  </div>
                )
              }
              return (
                <button
                  key={k}
                  type="button"
                  disabled={!pickable}
                  onClick={() => toggle(p)}
                  title={`${p.label} ${p.startTime}–${p.endTime}${heldBy ? ` · Picked for ${heldBy} (not saved yet)` : pickable ? '' : ` · ${WHY[p.kind]} ${p.detail || ''}`}`}
                  className={cn(
                    'flex w-[4.75rem] flex-col items-start rounded border px-1.5 py-1 text-start text-[10px] leading-tight transition-colors',
                    chosen && 'border-primary bg-primary text-primary-foreground',
                    !chosen && pickable && 'border-emerald-300 bg-emerald-50 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40',
                    !pickable && !heldBy && 'cursor-not-allowed bg-muted text-muted-foreground',
                    heldBy && 'cursor-not-allowed border-dashed border-amber-500 bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:text-amber-100',
                    clash && 'border-destructive ring-1 ring-destructive',
                  )}
                >
                  <span className="font-semibold tabular-nums">{p.startTime}</span>
                  <span className="w-full truncate">{heldBy ?? (pickable ? p.label : p.detail || WHY[p.kind])}</span>
                </button>
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}
