import { createFileRoute } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { format, formatDistanceToNow } from 'date-fns'
import { AlertTriangle, Loader2, Monitor, ServerOff, Wifi, WifiOff } from 'lucide-react'
import { api } from '@/lib/api'
import { toast } from '@/lib/toast'
import { Button } from '@/components/ui/button'
import { confirmDialog } from '@/components/ui/confirm-dialog'

import { tr } from '@/lib/i18n'

export const Route = createFileRoute('/_authenticated/dashboard/exam-centres')({
  component: ExamCentresPage,
})

export interface CentreStatus {
  state?: 'ready' | 'locked'
  exams?: number
  openExams?: number
  students?: number
  writing?: number
  submitted?: number
  unsynced?: number
  labPcs?: number
  kioskPcs?: number
  kioskOnly?: boolean
  reportedAt?: string
}
interface Centre {
  id: string
  name: string
  createdAt: string
  lastSeenAt: string | null
  lastSyncAt: string | null
  appVersion: string | null
  hostName: string | null
  status: CentreStatus | null
}

/** A centre reports every 2 minutes while it has internet. */
const ONLINE_MS = 5 * 60_000
const ago = (d: string | null) => (d ? formatDistanceToNow(new Date(d), { addSuffix: true }) : 'never')

/** The school's Schola Exam Centre computers (offline CBT on the school network). */
function ExamCentresPage() {
  const qc = useQueryClient()
  const { data, isLoading } = useQuery({
    queryKey: ['exam-centres'],
    queryFn: async () => (await api.get('/school/exam-centres')).data?.data as { centres: Array<Centre>; disabled: boolean },
    refetchInterval: 60_000,
  })
  const revoke = useMutation({
    mutationFn: async (id: string) => (await api.post(`/school/exam-centres/${id}/revoke`)).data as { data: { message: string } },
    onSuccess: (r) => {
      toast.success(r.data.message)
      void qc.invalidateQueries({ queryKey: ['exam-centres'] })
    },
    onError: (e: Error) => toast.error(e.message || tr('Could not remove it')),
  })

  const remove = async (c: Centre) => {
    const pending = c.status?.unsynced ?? 0
    const ok = await confirmDialog({
      title: `Remove ${c.name}?`,
      description:
        (pending ? `It last reported ${pending} exam attempt${pending === 1 ? '' : 's'} not yet uploaded to Schola; those won't reach Schola after removal. ` : '') +
        "It won't be able to download exams or upload results any more. To use that computer again, set it up afresh.",
      confirmText: 'Remove',
      danger: true,
    })
    if (ok) revoke.mutate(c.id)
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{tr('Offline Exam Centres')}</h1>
        <p className="text-sm text-muted-foreground">
          {tr('Computers running the Schola Exam Centre app: CBT exams on your school network without internet. Results upload to Schola when the centre is back online.')}
        </p>
      </div>

      {data?.disabled && (
        <div className="flex gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
          <ServerOff className="mt-0.5 size-4 shrink-0" />
          {tr('Schola has turned off the Exam Centre for your school, so these computers can\'t download exams or upload results. Contact Schola support.')}
        </div>
      )}

      {isLoading ? (
        <Loader2 className="mx-auto size-5 animate-spin text-primary" />
      ) : !data?.centres.length ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed px-6 py-14 text-center text-sm text-muted-foreground">
          <Monitor className="size-8 text-muted-foreground/40" />
          <p>{tr('No exam centres yet.')}</p>
          <p className="max-w-lg">
            {tr('Install the Schola Exam Centre app on one school computer and sign in with the school\'s email and password. It appears here. Lab PCs then use the Schola Exam Kiosk app or a browser to write exams through it.')}
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {data.centres.map((c) => (
            <CentreCard key={c.id} c={c} onRemove={() => void remove(c)} removing={revoke.isPending && revoke.variables === c.id} />
          ))}
        </div>
      )}
    </div>
  )
}

export function CentreFacts({ c }: { c: Pick<Centre, 'lastSeenAt' | 'lastSyncAt' | 'appVersion' | 'hostName' | 'status' | 'createdAt'> }) {
  const s = c.status
  const fact = (label: string, value: React.ReactNode) => (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  )
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
      {fact('Last seen', <span title={c.lastSeenAt ? format(new Date(c.lastSeenAt), 'PPpp') : undefined}>{ago(c.lastSeenAt)}</span>)}
      {fact('Last upload', ago(c.lastSyncAt))}
      {fact('Computer', c.hostName || '—')}
      {fact('Exams loaded', s ? `${s.exams ?? 0}${s.openExams ? ` (${s.openExams} open)` : ''}` : '—')}
      {fact('Lab PCs connected', s ? `${s.labPcs ?? 0}${s.labPcs ? ` (${s.kioskPcs ?? 0} kiosk)` : ''}` : '—')}
      {fact('Writing now', s ? (s.writing ?? 0) : '—')}
      {fact('Submitted', s ? (s.submitted ?? 0) : '—')}
      {fact('App version', c.appVersion || '—')}
      {fact('Lab PCs allowed', s ? (s.kioskOnly ? 'Kiosk app only' : 'Kiosk app or browser') : '—')}
      {fact('Set up', format(new Date(c.createdAt), 'd MMM yyyy'))}
    </dl>
  )
}

export function OnlineBadge({ lastSeenAt }: { lastSeenAt: string | null }) {
  const online = !!lastSeenAt && Date.now() - new Date(lastSeenAt).getTime() < ONLINE_MS
  return online ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
      <Wifi className="size-3" />{' '}{tr('Online')}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
      <WifiOff className="size-3" />{' '}{tr('Offline')}
    </span>
  )
}

function CentreCard({ c, onRemove, removing }: { c: Centre; onRemove: () => void; removing: boolean }) {
  const unsynced = c.status?.unsynced ?? 0
  return (
    <div className="space-y-4 rounded-xl border bg-card p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="font-semibold">{c.name}</h2>
            <OnlineBadge lastSeenAt={c.lastSeenAt} />
          </div>
          <p className="text-xs text-muted-foreground">{tr('Status as last reported {{value}}', { value: ago(c.status?.reportedAt ?? null) })}</p>
        </div>
        <Button variant="outline" size="sm" className="text-red-600" onClick={onRemove} disabled={removing}>
          {removing ? <Loader2 className="size-4 animate-spin" /> : tr('Remove')}
        </Button>
      </div>
      {unsynced > 0 && (
        <div className="flex items-center gap-2 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          <AlertTriangle className="size-4 shrink-0" />
          {tr('{{unsynced}} submitted attempt{{value}} waiting to upload. Connect the centre to the internet.', { unsynced: unsynced, value: unsynced === 1 ? '' : 's' })}
        </div>
      )}
      <CentreFacts c={c} />
    </div>
  )
}
