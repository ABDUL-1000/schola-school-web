import { useEffect, useState } from 'react'
import { CustomSelect } from '@/components/ui/custom-select'
import { useSessionsQuery } from '@/hooks/queries/academic.queries'
import { currentTermOf } from '@/lib/current-term'

import { tr } from '@/lib/i18n'

/**
 * Session + term filter for lists of exams, tests and question papers (same as the
 * staff portal's). Starts on the current term; "All sessions" / "All terms" look back.
 * `ready` stays false until the current term is known, so a list can wait for it.
 */
export interface Period {
  sessionId: string
  termId: string
}

type Session = { id: string; name: string; isCurrent?: boolean; terms?: Array<{ id: string; name: string; isCurrent?: boolean; startDate?: string; endDate?: string }> }

export function usePeriodFilter() {
  const { data, isFetched } = useSessionsQuery()
  const [period, setPeriod] = useState<Period | null>(null)
  useEffect(() => {
    if (period || !isFetched) return
    const sessions = (data ?? []) as Array<Session>
    const term = currentTermOf(sessions)
    const session = sessions.find((s) => s.terms?.some((t) => t.id === term?.id)) ?? sessions.find((s) => s.isCurrent)
    setPeriod({ sessionId: session?.id ?? '', termId: term?.id ?? '' })
  }, [isFetched, data, period])
  const value = period ?? { sessionId: '', termId: '' }
  return {
    period: value,
    setPeriod: (p: Period) => setPeriod(p),
    ready: period !== null,
    /** For the API: the term wins; a session alone covers all its terms. */
    params: value.termId ? { termId: value.termId } : value.sessionId ? { sessionId: value.sessionId } : {},
  }
}

export function PeriodFilter({ value, onChange, className }: { value: Period; onChange: (p: Period) => void; className?: string }) {
  const { data } = useSessionsQuery()
  const sessions = (data ?? []) as Array<Session>
  const current = currentTermOf(sessions)
  const terms = sessions.find((s) => s.id === value.sessionId)?.terms ?? []
  return (
    <div className={className ?? 'flex flex-wrap gap-2'}>
      <CustomSelect
        fieldClassName="w-[200px] h-9"
        value={value.sessionId}
        onValueChange={(sessionId) => onChange({ sessionId, termId: '' })}
        items={[{ label: tr('All sessions'), value: '' }, ...sessions.map((s) => ({ label: `${s.name}${s.isCurrent ? ' (current)' : ''}`, value: s.id }))]}
      />
      <CustomSelect
        fieldClassName="w-[180px] h-9"
        value={value.termId}
        disabled={!value.sessionId}
        placeholder={value.sessionId ? tr('All terms') : tr('Pick a session first')}
        onValueChange={(termId) => onChange({ ...value, termId })}
        items={[{ label: tr('All terms'), value: '' }, ...terms.map((t) => ({ label: `${t.name}${t.id === current?.id ? ' (current)' : ''}`, value: t.id }))]}
      />
    </div>
  )
}
