import type { ReactNode } from 'react'
import { MoreHorizontal } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'

/**
 * A grid card for a list item: a folder (classes), a book (subjects) or a
 * person (staff, students). Tapping it opens its actions. Phones get a tiny
 * tile (several to a row); bigger screens get a full card with details.
 */

export type EntityAction = {
  label: string
  icon?: ReactNode
  onSelect: () => void
  destructive?: boolean
  /** Draws a line above this action. */
  separated?: boolean
}

export type EntityMeta = { icon?: ReactNode; label: string }
/** A short status line under the card, e.g. "2 subjects need a teacher". */
export type EntityNote = { tone: 'ok' | 'warn'; text: string; detail?: string }

const COLORS = ['#2563eb', '#16a34a', '#d97706', '#dc2626', '#7c3aed', '#0891b2', '#db2777', '#4f46e5', '#059669', '#ea580c']

export function colorFor(seed: string) {
  let h = 0
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0
  return COLORS[h % COLORS.length]
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? (parts.at(-1)?.[0] ?? '') : '')).toUpperCase()
}

function FolderArt({ color, label }: { color: string; label: string }) {
  return (
    <svg viewBox="0 0 64 50" className="w-full drop-shadow-sm" aria-hidden>
      <path d="M2 8a4 4 0 0 1 4-4h16l6 6h30a4 4 0 0 1 4 4v6H2z" fill={color} opacity="0.55" />
      <rect x="8" y="9" width="48" height="14" rx="2" fill="#fff" opacity="0.9" />
      <rect x="12" y="7" width="40" height="10" rx="2" fill="#fff" opacity="0.6" />
      <rect x="2" y="15" width="60" height="33" rx="4" fill={color} />
      <text x="32" y="36" textAnchor="middle" fontSize={label.length > 6 ? 8 : 10} fontWeight="700" fill="#fff" fontFamily="inherit">
        {label.length > 9 ? label.slice(0, 9) : label}
      </text>
    </svg>
  )
}

function BookArt({ color, label }: { color: string; label: string }) {
  return (
    <div className="relative mx-auto aspect-[3/4] w-[78%] drop-shadow-sm" aria-hidden>
      {/* pages */}
      <div className="absolute inset-y-[4%] end-0 w-[94%] rounded-e-sm border border-black/10 bg-[repeating-linear-gradient(180deg,#fff_0_2px,#e5e7eb_2px_3px)]" />
      {/* cover */}
      <div className="absolute inset-y-0 start-0 w-[92%] overflow-hidden rounded-e-md rounded-s-sm" style={{ background: color }}>
        <div className="absolute inset-y-0 start-0 w-[14%] bg-black/25" />
        <div className="absolute inset-x-[22%] top-[18%] h-px bg-white/60" />
        <div className="absolute inset-x-[22%] bottom-[18%] h-px bg-white/60" />
        <div className="absolute inset-0 flex items-center justify-center ps-[14%]">
          <span className="px-0.5 text-center text-[9px] font-bold leading-tight text-white sm:text-sm">{label}</span>
        </div>
      </div>
    </div>
  )
}

function PersonArt({ color, name, photo, status }: { color: string; name: string; photo?: string | null; status?: 'ok' | 'warn' | 'off' }) {
  return (
    <div className="relative mx-auto aspect-square w-[86%]" aria-hidden>
      {photo ? (
        <img src={photo} alt="" className="size-full rounded-full object-cover ring-2 ring-background" loading="lazy" />
      ) : (
        <div className="flex size-full items-center justify-center rounded-full text-[11px] font-bold text-white sm:text-xl" style={{ background: color }}>
          {initials(name)}
        </div>
      )}
      {status ? (
        <span
          className={cn(
            'absolute bottom-[4%] end-[4%] size-[22%] rounded-full ring-2 ring-background',
            status === 'ok' ? 'bg-emerald-500' : status === 'warn' ? 'bg-amber-500' : 'bg-muted-foreground/50',
          )}
        />
      ) : null}
    </div>
  )
}

export function EntityCard({
  kind,
  title,
  subtitle,
  label,
  photo,
  status,
  meta = [],
  note,
  actions,
  color,
}: {
  kind: 'folder' | 'book' | 'person'
  title: string
  subtitle?: string
  /** Text on the folder or book cover (defaults to the title). */
  label?: string
  photo?: string | null
  status?: 'ok' | 'warn' | 'off'
  meta?: Array<EntityMeta>
  note?: EntityNote
  actions: Array<EntityAction>
  color?: string
}) {
  const c = color ?? colorFor(title)
  const art =
    kind === 'folder' ? (
      <FolderArt color={c} label={label ?? title} />
    ) : kind === 'book' ? (
      <BookArt color={c} label={label ?? title} />
    ) : (
      <PersonArt color={c} name={title} photo={photo} status={status} />
    )

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          title={title}
          className="group relative flex min-w-0 flex-col items-center gap-1 rounded-lg p-1 text-center outline-none transition-colors hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring sm:gap-2 sm:rounded-xl sm:border sm:bg-card sm:p-4 sm:hover:border-primary/40 sm:hover:shadow-sm"
        >
          <MoreHorizontal className="absolute end-2 top-2 hidden size-4 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 sm:block" />
          <div className="w-full max-w-[48px] sm:max-w-[88px]">{art}</div>
          <p className="line-clamp-2 w-full break-words text-[10px] font-medium leading-tight sm:text-sm sm:font-semibold">{title}</p>
          {subtitle ? <p className="hidden w-full truncate text-xs text-muted-foreground sm:block">{subtitle}</p> : null}
          {meta.length ? (
            <div className="hidden flex-wrap justify-center gap-1 sm:flex">
              {meta.map((m, i) => (
                <span key={i} className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground [&_svg]:size-3">
                  {m.icon}
                  {m.label}
                </span>
              ))}
            </div>
          ) : null}
          {note ? (
            <span
              title={note.detail}
              className={cn(
                'inline-flex max-w-full items-center gap-1 truncate rounded-full px-1.5 text-[9px] font-medium sm:px-2 sm:py-0.5 sm:text-[11px]',
                note.tone === 'ok' ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' : 'bg-amber-500/15 text-amber-700 dark:text-amber-400',
              )}
            >
              <span className={cn('size-1.5 shrink-0 rounded-full', note.tone === 'ok' ? 'bg-emerald-500' : 'bg-amber-500')} />
              <span className="truncate">{note.text}</span>
            </span>
          ) : null}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="center" className="w-56">
        <DropdownMenuLabel className="flex flex-col">
          <span className="truncate">{title}</span>
          {subtitle ? <span className="truncate text-xs font-normal text-muted-foreground">{subtitle}</span> : null}
          {note?.detail ? (
            <span className={cn('whitespace-normal text-xs font-normal', note.tone === 'ok' ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400')}>
              {note.detail}
            </span>
          ) : null}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {actions.map((a, i) => (
          <div key={a.label}>
            {a.separated && i > 0 ? <DropdownMenuSeparator /> : null}
            <DropdownMenuItem onSelect={a.onSelect} variant={a.destructive ? 'destructive' : 'default'}>
              {a.icon}
              {a.label}
            </DropdownMenuItem>
          </div>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
