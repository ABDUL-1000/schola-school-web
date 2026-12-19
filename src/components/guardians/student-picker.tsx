import { useState } from 'react'
import { Check, Loader2, Search } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { useStudentSearch } from './guardians-api'
import type { StudentPick } from './guardians-api'

import { tr } from '@/lib/i18n'

/** Search active students by name or reg number and pick one. */
export function StudentPicker({ value, onChange, initialQuery = '' }: { value: StudentPick | null; onChange: (s: StudentPick) => void; initialQuery?: string }) {
  const [q, setQ] = useState(initialQuery)
  const term = q.trim()
  const { data, isFetching } = useStudentSearch(term, term.length >= 2)
  const students = term.length >= 2 ? (data?.students ?? []) : []

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="absolute start-2.5 top-2.5 size-4 text-muted-foreground" />
        <Input className="ps-8" placeholder={tr('Type the student\'s name or reg number')} value={q} onChange={(e) => setQ(e.target.value)} />
        {isFetching ? <Loader2 className="absolute end-2.5 top-2.5 size-4 animate-spin text-muted-foreground" /> : null}
      </div>
      {value ? (
        <p className="text-xs text-muted-foreground">
          {tr('Selected:')}{' '}<span className="font-medium text-foreground">{value.name}</span>
          {value.className ? ` · ${value.className}` : ''}
        </p>
      ) : null}
      {term.length >= 2 ? (
        <div className="max-h-56 overflow-y-auto rounded-md border">
          {students.length ? (
            students.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => onChange(s)}
                className={cn('flex w-full items-center justify-between gap-2 px-3 py-2 text-start text-sm hover:bg-muted', value?.id === s.id && 'bg-primary/10')}
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">{s.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">{[s.regNumber, s.className].filter(Boolean).join(' · ')}</span>
                </span>
                {value?.id === s.id ? <Check className="size-4 shrink-0 text-primary" /> : null}
              </button>
            ))
          ) : (
            <p className="p-3 text-sm text-muted-foreground">{isFetching ? 'Searching…' : 'No active student matches that.'}</p>
          )}
        </div>
      ) : null}
    </div>
  )
}
