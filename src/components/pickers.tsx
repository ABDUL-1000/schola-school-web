import { useEffect, useMemo, useRef } from 'react'
import { CustomSelect } from '@/components/ui/custom-select'
import { useSessionsQuery } from '@/hooks/queries/academic.queries'
import { useBranchesQuery } from '@/hooks/queries/branch.queries'
import { useClassesQuery } from '@/hooks/queries/class.queries'
import { currentSessionOf, currentTermOf } from '@/lib/current-term'
import { parseClassName } from '@/lib/class-names'
import { } from '@/components/pickers'

import { tr } from '@/lib/i18n'

/**
 * The same pickers on every page, each opening on a sensible choice:
 *  - SessionSelect: the current session.
 *  - TermSelect: the current term (in the chosen session).
 *  - BranchSelect: "All branches" when allowed, else the main branch.
 *  - ClassSelect: "All classes" when allowed, else the first class (Nursery → SSS order).
 * The default is chosen once, when the list first loads and nothing is chosen yet;
 * after that an empty value means "All" (where allowed).
 */

interface PickerProps {
  value: string
  onChange: (value: string) => void
  /** Adds an "All …" choice with the value "". */
  allowAll?: boolean
  /** Text for the "All" choice. */
  allLabel?: string
  className?: string
  label?: React.ReactNode
  disabled?: boolean
}

/**
 * Fill in the default. With an "All" choice: once, when the options first load
 * (afterwards "" means All). Without one: whenever the value is empty, e.g. after
 * a form is reset, so a required picker is never left blank.
 */
function useDefault(ready: boolean, value: string, pick: () => string | undefined, onChange: (v: string) => void, allowAll?: boolean) {
  const done = useRef(false)
  useEffect(() => {
    if (!ready || value) {
      if (ready) done.current = true
      return
    }
    if (allowAll && done.current) return
    done.current = true
    const v = pick()
    if (v) onChange(v)
  }, [ready, value])
}

type Session = { id: string; name: string; isCurrent?: boolean; terms?: Array<Term> }
type Term = { id: string; name: string; isCurrent?: boolean; startDate?: string; endDate?: string }

export function SessionSelect({ value, onChange, allowAll, allLabel = 'All sessions', className, label, disabled }: PickerProps) {
  const { data } = useSessionsQuery()
  const sessions = (data ?? []) as Array<Session>
  useDefault(!!data, value, () => currentSessionOf(sessions)?.id, onChange, allowAll)
  return (
    <CustomSelect
      label={label}
      fieldClassName={className ?? 'w-48'}
      value={value}
      onValueChange={onChange}
      disabled={disabled}
      placeholder={tr('Select session')}
      items={[
        ...(allowAll ? [{ label: allLabel, value: '' }] : []),
        ...sessions.map((s) => ({ label: `${s.name}${s.isCurrent ? ' (current)' : ''}`, value: s.id })),
      ]}
    />
  )
}

/**
 * Terms of one session (sessionId), or of every session with the session name
 * shown. Opens on the current term; picking another session moves to its current
 * (or first) term unless "All terms" is allowed.
 */
export function TermSelect({ value, onChange, allowAll, allLabel = 'All terms', className, label, disabled, sessionId }: PickerProps & { sessionId?: string }) {
  const { data } = useSessionsQuery()
  const sessions = (data ?? []) as Array<Session>
  const inSession = sessionId ? sessions.find((s) => s.id === sessionId) : undefined
  const terms = useMemo(
    () => (sessionId ? (inSession?.terms ?? []).map((t) => ({ ...t, session: '' })) : sessions.flatMap((s) => (s.terms ?? []).map((t) => ({ ...t, session: s.name })))),
    [sessions, sessionId, inSession],
  )
  const current = currentTermOf(sessions)
  useDefault(!!data && (!sessionId || !!inSession), value, () => (terms.some((t) => t.id === current?.id) ? current?.id : terms[0]?.id), onChange, allowAll)

  // A term from another session no longer fits: move to this session's current or first term.
  useEffect(() => {
    if (!sessionId || !value || !inSession || terms.some((t) => t.id === value)) return
    const next: Term | undefined = terms.find((t) => t.id === current?.id) ?? terms.find((t) => t.isCurrent) ?? terms.at(0)
    onChange(allowAll ? '' : (next?.id ?? ''))
  }, [sessionId, value, inSession])

  return (
    <CustomSelect
      label={label}
      fieldClassName={className ?? 'w-48'}
      value={value}
      onValueChange={onChange}
      disabled={disabled}
      placeholder={tr('Select term')}
      items={[
        ...(allowAll ? [{ label: allLabel, value: '' }] : []),
        ...terms.map((t) => ({ label: `${t.name}${t.session ? ` · ${t.session}` : ''}${t.id === current?.id ? ' (current)' : ''}`, value: t.id })),
      ]}
    />
  )
}

export function BranchSelect({ value, onChange, allowAll, allLabel = 'All branches', className, label, disabled }: PickerProps) {
  const { data } = useBranchesQuery()
  const branches = (data ?? []) as Array<{ id: string; name: string; isHQ?: boolean }>
  const main = branches.find((b) => b.isHQ) ?? branches.at(0)
  useDefault(!!data, value, () => (allowAll ? undefined : main?.id), onChange, allowAll)
  return (
    <CustomSelect
      label={label}
      fieldClassName={className ?? 'w-48'}
      value={value}
      onValueChange={onChange}
      disabled={disabled}
      placeholder={tr('Select branch')}
      items={[...(allowAll ? [{ label: allLabel, value: '' }] : []), ...branches.map((b) => ({ label: b.name, value: b.id }))]}
    />
  )
}

/** Classes in Nursery → SSS order (in one branch when branchId is given). */
/** noDefault: leave it empty until someone chooses (e.g. approving an applicant, where a guess could enrol them in the wrong class). */
export function ClassSelect({ value, onChange, allowAll, allLabel = 'All classes', className, label, disabled, branchId, noDefault }: PickerProps & { branchId?: string; noDefault?: boolean }) {
  const { data } = useClassesQuery(branchId || undefined, undefined, 1, 1000)
  const classes = useMemo(
    () =>
      [...((data?.data ?? []) as Array<{ id: string; name: string; level?: string | null; branch?: { name: string } }>)].sort(
        (a, b) =>
          (parseClassName(a.name, a.level)?.rank ?? 999) - (parseClassName(b.name, b.level)?.rank ?? 999) ||
          a.name.localeCompare(b.name, undefined, { numeric: true }),
      ),
    [data],
  )
  const manyBranches = !branchId && new Set(classes.map((c) => c.branch?.name)).size > 1
  useDefault(!!data, value, () => (allowAll || noDefault ? undefined : classes[0]?.id), onChange, allowAll)

  // A class from another branch no longer fits.
  useEffect(() => {
    if (!data || !value || classes.some((c) => c.id === value)) return
    onChange(allowAll || noDefault ? '' : (classes[0]?.id ?? ''))
  }, [branchId, data])

  return (
    <CustomSelect
      label={label}
      fieldClassName={className ?? 'w-48'}
      value={value}
      onValueChange={onChange}
      disabled={disabled}
      placeholder={data && !classes.length ? tr('No classes yet') : tr('Select class')}
      items={[
        ...(allowAll ? [{ label: allLabel, value: '' }] : []),
        // Several branches listed together: say which branch each class is in.
        ...classes.map((c) => ({ label: manyBranches && c.branch ? `${c.name} · ${c.branch.name}` : c.name, value: c.id })),
      ]}
    />
  )
}
