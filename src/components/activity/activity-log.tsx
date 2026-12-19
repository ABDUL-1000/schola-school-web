import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { format, formatDistanceToNow } from 'date-fns'
import { AlertTriangle, ChevronDown, ChevronRight, Loader2, Search, ShieldCheck } from 'lucide-react'
import { api } from '@/lib/api'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'

import { tr } from '@/lib/i18n'

export type ActorType = 'SCHOOL' | 'STAFF' | 'STUDENT' | 'GUARDIAN' | 'ADMIN' | 'UNKNOWN'
export interface ActivityEntry {
  id: string
  at: string
  actorType: ActorType
  actorId: string | null
  actorName: string | null
  actorRole: string | null
  viaAdmin: string | null
  action: string
  category: string
  method: string
  path: string
  status: number
  success: boolean
  details: Partial<Record<string, string | number | boolean>> | null
  ip: string | null
  userAgent: string | null
}
interface ActivityPage {
  logs: Array<ActivityEntry>
  categories: Array<string>
  total: number
  page: number
  pages: number
  keepDays: number
}

const WHO: Array<{ value: '' | ActorType; label: string }> = [
  { value: '', label: 'Everyone' },
  { value: 'SCHOOL', label: 'School account' },
  { value: 'STAFF', label: 'Staff' },
  { value: 'STUDENT', label: 'Students' },
  { value: 'GUARDIAN', label: 'Parents' },
]
const ACTOR_BADGE: Record<ActorType, { label: string; className: string }> = {
  SCHOOL: { label: 'School', className: 'bg-primary/10 text-primary border-primary/30' },
  STAFF: { label: 'Staff', className: 'bg-sky-500/10 text-sky-700 border-sky-500/30 dark:text-sky-300' },
  STUDENT: { label: 'Student', className: 'bg-violet-500/10 text-violet-700 border-violet-500/30 dark:text-violet-300' },
  GUARDIAN: { label: 'Parent', className: 'bg-emerald-500/10 text-emerald-700 border-emerald-500/30 dark:text-emerald-300' },
  ADMIN: { label: 'Schola', className: 'bg-amber-500/10 text-amber-700 border-amber-500/30 dark:text-amber-300' },
  UNKNOWN: { label: 'Unknown', className: 'text-muted-foreground' },
}

/** "Chrome on Windows", "Schola app on Android", from the user agent. */
export function deviceOf(ua: string | null) {
  if (!ua) return null
  const app = ua.includes(' · ') ? ua.split(' · ')[0] : null
  const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : /okhttp|Expo|CFNetwork|Dalvik/i.test(ua) ? 'Schola app' : null
  const os = /Android/i.test(ua) ? 'Android' : /iPhone|iPad|iOS/i.test(ua) ? 'iPhone' : /Windows/i.test(ua) ? 'Windows' : /Mac OS X|Macintosh/i.test(ua) ? 'Mac' : /Linux/i.test(ua) ? 'Linux' : null
  if (app) return app
  if (browser && os) return `${browser} on ${os}`
  return browser ?? os ?? ua.slice(0, 40)
}

const pretty = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).replace(/-/g, ' ')

/**
 * The activity log: who did what, when. Used by the school (scoped to itself on the server)
 * and reusable for any endpoint returning the same shape.
 */
export function ActivityLog({ endpoint, extraParams, hideWho }: { endpoint: string; extraParams?: Record<string, string>; hideWho?: Array<ActorType> }) {
  const [who, setWho] = useState<'' | ActorType>('')
  const [category, setCategory] = useState('')
  const [q, setQ] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [failed, setFailed] = useState(false)
  const [page, setPage] = useState(1)
  const [open, setOpen] = useState<string | null>(null)
  const term = q.trim()

  const params = { ...extraParams, actorType: who || undefined, category: category || undefined, q: term.length >= 2 ? term : undefined, from: from || undefined, to: to || undefined, failed: failed ? '1' : undefined, page, limit: 50 }
  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['activity', endpoint, params],
    queryFn: async () => (await api.get(endpoint, { params })).data.data as ActivityPage,
    placeholderData: (prev) => prev,
  })
  const reset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v)
    setPage(1)
  }
  const logs = data?.logs ?? []

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-2">
        <div className="relative min-w-52 flex-1">
          <Search className="absolute start-2.5 top-2.5 size-4 text-muted-foreground" />
          <Input className="ps-8" placeholder={tr('Search a name, action or IP')} value={q} onChange={(e) => reset(setQ)(e.target.value)} />
        </div>
        <select className="h-9 rounded-md border border-input bg-background px-2 text-sm" value={who} onChange={(e) => reset(setWho)(e.target.value as '' | ActorType)}>
          {WHO.filter((w) => !w.value || !hideWho?.includes(w.value)).map((w) => (
            <option key={w.value} value={w.value}>
              {w.label}
            </option>
          ))}
        </select>
        <select className="h-9 rounded-md border border-input bg-background px-2 text-sm" value={category} onChange={(e) => reset(setCategory)(e.target.value)}>
          <option value="">{tr('All areas')}</option>
          {(data?.categories ?? []).map((c) => (
            <option key={c} value={c}>
              {pretty(c)}
            </option>
          ))}
        </select>
        <label className="flex flex-col text-xs text-muted-foreground">
          {tr('From')}
          <Input type="date" className="h-9 w-36" value={from} onChange={(e) => reset(setFrom)(e.target.value)} />
        </label>
        <label className="flex flex-col text-xs text-muted-foreground">
          {tr('To')}
          <Input type="date" className="h-9 w-36" value={to} onChange={(e) => reset(setTo)(e.target.value)} />
        </label>
        <Button variant={failed ? 'default' : 'outline'} className="gap-1.5" onClick={() => reset(setFailed)(!failed)}>
          <AlertTriangle className="size-4" />{' '}{tr('Failed only')}
        </Button>
      </div>

      {isLoading ? (
        <div className="flex justify-center p-12">
          <Loader2 className="size-6 animate-spin text-primary" />
        </div>
      ) : !logs.length ? (
        <div className="rounded-xl border border-dashed p-12 text-center text-sm text-muted-foreground">{tr('Nothing recorded for these filters yet.')}</div>
      ) : (
        <div className={cn('divide-y rounded-xl border bg-card transition-opacity', isFetching && 'opacity-70')}>
          {logs.map((l) => {
            const expanded = open === l.id
            const device = deviceOf(l.userAgent)
            return (
              <div key={l.id}>
                <button type="button" className="flex w-full items-start gap-3 p-3 text-start hover:bg-muted/40 sm:items-center" onClick={() => setOpen(expanded ? null : l.id)}>
                  {expanded ? <ChevronDown className="mt-0.5 size-4 shrink-0 text-muted-foreground sm:mt-0" /> : <ChevronRight className="mt-0.5 size-4 shrink-0 text-muted-foreground sm:mt-0" />}
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{l.actorName ?? 'Unknown'}</span>
                      <Badge variant="outline" className={ACTOR_BADGE[l.actorType].className}>
                        {ACTOR_BADGE[l.actorType].label}
                      </Badge>
                      {l.viaAdmin ? (
                        <Badge variant="outline" className="gap-1 bg-amber-500/10 text-amber-700 border-amber-500/30 dark:text-amber-300">
                          <ShieldCheck className="size-3" />{' '}{tr('Schola support')}
                        </Badge>
                      ) : null}
                      {!l.success ? (
                        <Badge variant="outline" className="bg-rose-500/10 text-rose-700 border-rose-500/30 dark:text-rose-300">
                          {tr('Failed')}
                        </Badge>
                      ) : null}
                    </div>
                    <p className="text-sm">
                      {l.action}
                      {l.details?.title || l.details?.name ? <span className="text-muted-foreground"> · “{String(l.details.title ?? l.details.name)}”</span> : null}
                    </p>
                  </div>
                  <div className="shrink-0 text-end text-xs text-muted-foreground">
                    <p title={format(new Date(l.at), 'PPpp')}>{formatDistanceToNow(new Date(l.at), { addSuffix: true })}</p>
                    {device ? <p className="hidden sm:block">{device}</p> : null}
                  </div>
                </button>
                {expanded ? (
                  <dl className="grid gap-x-6 gap-y-1 border-t bg-muted/20 px-10 py-3 text-xs sm:grid-cols-2">
                    <Row label={tr('When')} value={format(new Date(l.at), 'EEE d MMM yyyy, h:mm:ss a')} />
                    <Row label={tr('Area')} value={pretty(l.category)} />
                    {l.actorRole ? <Row label={tr('Role')} value={l.actorRole} /> : null}
                    {l.viaAdmin ? <Row label={tr('Done by Schola support')} value={l.viaAdmin} /> : null}
                    <Row label={tr('Result')} value={l.success ? `OK (${l.status})` : `Failed (${l.status})`} />
                    {device ? <Row label={tr('Device')} value={device} /> : null}
                    {l.ip ? <Row label={tr('IP address')} value={l.ip} /> : null}
                    {l.details ? <Row label={tr('Details')} value={Object.entries(l.details).map(([k, v]) => `${k}: ${String(v)}`).join(' · ')} /> : null}
                    <Row label={tr('Request')} value={`${l.method} ${l.path}`} mono />
                  </dl>
                ) : null}
              </div>
            )
          })}
        </div>
      )}

      {data ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>
            {tr('{{toLocaleString}} entries · kept for {{keepDays}} days', { toLocaleString: data.total.toLocaleString(), keepDays: data.keepDays })}
          </span>
          {data.pages > 1 ? (
            <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                {tr('Previous')}
              </Button>
              <span>
                {tr('Page {{page}} of {{pages}}', { page: data.page, pages: data.pages })}
              </span>
              <Button size="sm" variant="outline" disabled={page >= data.pages} onClick={() => setPage((p) => p + 1)}>
                {tr('Next')}
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex gap-2">
      <dt className="shrink-0 text-muted-foreground">{label}:</dt>
      <dd className={cn('min-w-0 break-words', mono && 'font-mono')}>{value}</dd>
    </div>
  )
}
