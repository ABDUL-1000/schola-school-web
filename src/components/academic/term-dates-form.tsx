import { DateRangeField } from '@/components/ui/date-field'
import { addDays, differenceInCalendarDays, format, parseISO } from 'date-fns'
import { Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'

import { tr } from '@/lib/i18n'

/**
 * Dates for First, Second and Third Term, fully by hand: changing one term never moves
 * the others. Any dates are allowed as long as the terms run in order, so a term can be a
 * single day and a whole session can fit in one week. "Suggest from First Term" fills the
 * other two only when asked.
 */

export interface TermDates {
  id?: string
  name: string
  startDate: string // yyyy-MM-dd
  endDate: string
}

export const TERM_NAMES = ['First Term', 'Second Term', 'Third Term']
const iso = (d: Date) => format(d, 'yyyy-MM-dd')

/** Second and Third Term after First: same length, 2-week break (1 day for short test terms). */
export function suggestFromFirst(first: TermDates, rest: Array<TermDates>): Array<TermDates> {
  if (!first.startDate || !first.endDate) return rest
  const start = parseISO(first.startDate)
  const end = parseISO(first.endDate)
  const len = Math.max(0, differenceInCalendarDays(end, start))
  const gap = len >= 28 ? 14 : 1
  let prevEnd = end
  return rest.map((t) => {
    const s = addDays(prevEnd, gap)
    const e = addDays(s, len)
    prevEnd = e
    return { ...t, startDate: iso(s), endDate: iso(e) }
  })
}

/** A fresh session: First Term starts on `from` and lasts about three months. */
export function defaultTerms(from = new Date()): Array<TermDates> {
  const first = { name: TERM_NAMES[0], startDate: iso(from), endDate: iso(addDays(from, 89)) }
  return [first, ...suggestFromFirst(first, TERM_NAMES.slice(1).map((name) => ({ name, startDate: '', endDate: '' })))]
}

/** Same rules as the server: each term ends after it starts, and starts after the previous ends. */
export function termProblem(terms: Array<TermDates>): string | null {
  for (const t of terms) {
    if (!t.startDate || !t.endDate) return `Enter both dates for ${t.name}.`
    if (t.endDate < t.startDate) return `${t.name} can't end before it starts.`
  }
  for (let i = 1; i < terms.length; i++) {
    if (terms[i].startDate <= terms[i - 1].endDate) {
      return `${terms[i].name} must start after ${terms[i - 1].name} ends (${format(parseISO(terms[i - 1].endDate), 'd MMM yyyy')}).`
    }
  }
  return null
}

export function TermDatesForm({
  terms,
  onChange,
  touched,
  onTouched,
}: {
  terms: Array<TermDates>
  onChange: (next: Array<TermDates>) => void
  /** Later terms the user has edited by hand (not auto-suggested any more). */
  touched: boolean
  onTouched: (v: boolean) => void
}) {
  // One range picker per term: both dates arrive together.
  const setRange = (i: number, startDate: string, endDate: string) => {
    // Empty later terms are filled from First Term the first time; after that, nothing moves by itself.
    let next = terms.map((t, j) => (j === i ? { ...t, startDate, endDate } : t))
    if (i === 0 && !touched && next.slice(1).every((t) => !t.startDate && !t.endDate)) next = [next[0], ...suggestFromFirst(next[0], next.slice(1))]
    onTouched(true)
    onChange(next)
  }
  const problem = termProblem(terms)
  const days = (t: TermDates) =>
    t.startDate && t.endDate && t.endDate >= t.startDate ? differenceInCalendarDays(parseISO(t.endDate), parseISO(t.startDate)) + 1 : null

  return (
    <div className="space-y-3">
      <div className="space-y-2">
        {terms.map((t, i) => (
          <div key={t.id || t.name} className="grid grid-cols-[1fr] gap-2 rounded-lg border p-3 sm:grid-cols-[120px_1fr] sm:items-end">
            <div className="text-sm font-medium sm:pb-2">
              {t.name}
              {days(t) !== null && <span className="block text-xs font-normal text-muted-foreground">{days(t)}{' '}{tr('day{{value}}', { value: days(t) === 1 ? '' : 's' })}</span>}
            </div>
            <div className="space-y-1 text-xs text-muted-foreground">
              {tr('Starts – ends')}
              <DateRangeField start={t.startDate} end={t.endDate} onChange={(s, e) => setRange(i, s, e)} aria-label={tr('{{name}} dates', { name: t.name })} />
            </div>
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-muted-foreground">{tr('Set each term\'s dates exactly. A term can be as short as one day; terms just can\'t overlap.')}</p>
        {terms[0]?.startDate && terms[0]?.endDate && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="gap-1.5 self-start"
            onClick={() => {
              onTouched(false)
              onChange([terms[0], ...suggestFromFirst(terms[0], terms.slice(1))])
            }}
          >
            <Sparkles className="size-4 text-amber-500" />{' '}{tr('Suggest from First Term')}
          </Button>
        )}
      </div>
      {problem && <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{problem}</p>}
    </div>
  )
}
