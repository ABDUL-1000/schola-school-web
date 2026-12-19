import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, Search } from 'lucide-react'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { cn } from '@/lib/utils'

import { tr } from '@/lib/i18n'

export interface BankOption {
  name: string
  code: string
}

/** Names people type that the bank's full name doesn't contain. */
const ALIASES: Record<string, string> = {
  uba: 'united bank for africa',
  gtb: 'guaranty trust',
  gtbank: 'guaranty trust',
  fbn: 'first bank',
  fcmb: 'first city monument',
  fidelity: 'fidelity',
  stanbic: 'stanbic',
  polaris: 'polaris',
}

const clean = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()
const initials = (s: string) =>
  clean(s)
    .split(' ')
    .filter((w) => w && !['of', 'and', 'the'].includes(w))
    .map((w) => w[0])
    .join('')

function matches(bank: BankOption, query: string) {
  const q = clean(query)
  if (!q) return true
  const name = clean(bank.name)
  if (name.includes(q) || name.replace(/ /g, '').includes(q.replace(/ /g, ''))) return true
  if (q.length >= 2 && initials(bank.name).startsWith(q.replace(/ /g, ''))) return true
  const alias = ALIASES[q.replace(/ /g, '')]
  return !!alias && name.includes(alias)
}

/**
 * Choose a bank with a search box. The list opens under the field (not floating),
 * so it works the same inside dialogs and on phones with the keyboard open.
 */
export function BankPicker({
  banks,
  value,
  onChange,
  label = 'Bank',
  placeholder = 'Choose the bank',
  error,
  disabled,
}: {
  banks: Array<BankOption> | undefined
  value: string
  onChange: (code: string) => void
  label?: string
  placeholder?: string
  error?: string
  disabled?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const search = useRef<HTMLInputElement>(null)
  const selected = banks?.find((b) => b.code === value)
  const list = useMemo(() => (banks ?? []).filter((b) => matches(b, query)), [banks, query])

  useEffect(() => {
    if (open) search.current?.focus()
  }, [open])

  const pick = (code: string) => {
    onChange(code)
    setOpen(false)
    setQuery('')
  }

  return (
    <Field data-invalid={!!error}>
      {label ? <FieldLabel>{label}</FieldLabel> : null}
      <button
        type="button"
        disabled={disabled || !banks}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          'flex h-10 w-full items-center justify-between rounded-md border border-input bg-transparent px-3 text-start text-sm shadow-xs outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50',
          !selected && 'text-muted-foreground',
        )}
      >
        <span className="truncate">{selected?.name ?? (banks ? placeholder : 'Loading banks…')}</span>
        <ChevronDown className={cn('size-4 shrink-0 opacity-60 transition-transform', open && 'rotate-180')} />
      </button>

      {open ? (
        <div className="rounded-md border bg-popover shadow-sm">
          <div className="flex items-center gap-2 border-b px-3">
            <Search className="size-4 shrink-0 text-muted-foreground" />
            <input
              ref={search}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setOpen(false)
                if (e.key === 'Enter') {
                  e.preventDefault()
                  if (list.length) pick(list[0].code)
                }
              }}
              placeholder={tr('Search banks, e.g. GTB, Opay, Moniepoint')}
              inputMode="search"
              autoComplete="off"
              className="h-10 w-full bg-transparent text-base outline-none placeholder:text-muted-foreground sm:text-sm"
            />
          </div>
          <ul role="listbox" className="max-h-60 overflow-y-auto overscroll-contain py-1">
            {list.map((b) => (
              <li key={b.code}>
                <button
                  type="button"
                  role="option"
                  aria-selected={b.code === value}
                  onClick={() => pick(b.code)}
                  className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-start text-sm hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
                >
                  <span>{b.name}</span>
                  {b.code === value ? <Check className="size-4 shrink-0 text-primary" /> : null}
                </button>
              </li>
            ))}
            {!list.length ? <li className="px-3 py-3 text-sm text-muted-foreground">{tr('No bank matches "{{query}}".', { query: query })}</li> : null}
          </ul>
        </div>
      ) : null}
      {error ? <FieldError errors={[{ message: error }]} /> : null}
    </Field>
  )
}
