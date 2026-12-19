import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { formatDistanceToNow } from 'date-fns'
import { Check, Copy, Link2, Loader2, Mail, RotateCw, Search, Unlink, UserPlus, Users, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { confirmDialog, promptDialog } from '@/components/ui/confirm-dialog'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'
import { ApproveRequestDialog, InviteGuardianDialog } from '@/components/guardians/guardian-dialogs'
import {
  useCancelInvite,
  useDecideRequest,
  useGuardianInvites,
  useGuardianOverview,
  useJoinRequests,
  useLinkedGuardians,
  useResendInvite,
  useUnlinkGuardian,
} from '@/components/guardians/guardians-api'
import type { InviteStatus, JoinRequest, RequestStatus } from '@/components/guardians/guardians-api'

import { tr } from '@/lib/i18n'

type Tab = 'requests' | 'invites' | 'parents'

export const Route = createFileRoute('/_authenticated/dashboard/guardians')({
  validateSearch: (s: Record<string, unknown>): { tab?: Tab } => (s.tab === 'requests' || s.tab === 'invites' || s.tab === 'parents' ? { tab: s.tab } : {}),
  component: GuardiansPage,
})

const ago = (iso: string) => formatDistanceToNow(new Date(iso), { addSuffix: true })

function Empty({ icon: Icon, title, text }: { icon: typeof Users; title: string; text: string }) {
  return (
    <div className="rounded-xl border border-dashed p-10 text-center">
      <Icon className="mx-auto size-8 text-muted-foreground" />
      <p className="mt-2 font-medium">{title}</p>
      <p className="mx-auto max-w-md text-sm text-muted-foreground">{text}</p>
    </div>
  )
}

function Spinner() {
  return (
    <div className="flex justify-center p-10">
      <Loader2 className="size-6 animate-spin text-primary" />
    </div>
  )
}

/** Parents on the parent portal: join requests to approve, email invites, and everyone linked. */
function GuardiansPage() {
  const search = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const { data: overview } = useGuardianOverview()
  const [inviting, setInviting] = useState(false)
  const tab: Tab = search.tab ?? (overview?.pendingRequests ? 'requests' : 'parents')

  const copyLink = async () => {
    if (!overview) return
    await navigator.clipboard.writeText(overview.joinLink)
    toast.success(tr('Join link copied'))
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{tr('Guardians')}</h1>
          <p className="text-sm text-muted-foreground">{tr('Parents who can see their children on the Schola parent portal.')}</p>
        </div>
        <Button className="gap-1.5" onClick={() => setInviting(true)}>
          <UserPlus className="size-4" />{' '}{tr('Invite a parent')}
        </Button>
      </div>

      <div className="rounded-xl border bg-card p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Link2 className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-medium">{tr('Your join link')}</p>
            <p className="text-sm text-muted-foreground">{tr('Share it with parents (WhatsApp, SMS, a letter). They sign up, ask for their child, and you approve them here.')}</p>
            <p className="mt-1 truncate font-mono text-xs text-muted-foreground">{overview?.joinLink ?? '…'}</p>
          </div>
          <Button variant="outline" className="gap-1.5" disabled={!overview} onClick={() => void copyLink()}>
            <Copy className="size-4" />{' '}{tr('Copy link')}
          </Button>
        </div>
      </div>

      <Tabs value={tab} onValueChange={(v) => void navigate({ search: { tab: v as Tab }, replace: true })}>
        <TabsList>
          <TabsTrigger value="requests" className="gap-1.5">
            {tr('Requests')}
            {overview?.pendingRequests ? <Badge className="h-5 min-w-5 px-1.5">{overview.pendingRequests}</Badge> : null}
          </TabsTrigger>
          <TabsTrigger value="invites" className="gap-1.5">
            {tr('Invites')}
            {overview?.pendingInvites ? (
              <Badge variant="secondary" className="h-5 min-w-5 px-1.5">
                {overview.pendingInvites}
              </Badge>
            ) : null}
          </TabsTrigger>
          <TabsTrigger value="parents">{tr('Parents{{value}}', { value: overview ? ` (${overview.linked})` : '' })}</TabsTrigger>
        </TabsList>
        <TabsContent value="requests" className="mt-4">
          <RequestsTab />
        </TabsContent>
        <TabsContent value="invites" className="mt-4">
          <InvitesTab enabled={tab === 'invites'} />
        </TabsContent>
        <TabsContent value="parents" className="mt-4">
          <ParentsTab />
        </TabsContent>
      </Tabs>

      <InviteGuardianDialog open={inviting} onOpenChange={setInviting} />
    </div>
  )
}

const REQUEST_BADGE: Record<RequestStatus, { label: string; className: string }> = {
  PENDING: { label: 'Waiting', className: 'bg-amber-500/10 text-amber-700 border-amber-500/30' },
  APPROVED: { label: 'Approved', className: 'bg-emerald-500/10 text-emerald-700 border-emerald-500/30' },
  REJECTED: { label: 'Declined', className: 'bg-rose-500/10 text-rose-700 border-rose-500/30' },
}

function RequestsTab() {
  const [status, setStatus] = useState<RequestStatus | 'ALL'>('PENDING')
  const { data, isLoading } = useJoinRequests(status)
  const decide = useDecideRequest()
  const [approving, setApproving] = useState<JoinRequest | null>(null)
  const requests = data?.requests ?? []

  const decline = async (r: JoinRequest) => {
    const v = await promptDialog({
      title: `Decline ${r.parent.name}'s request?`,
      description: `They asked to follow ${r.childName}. They'll get an email saying it wasn't approved.`,
      fields: [{ label: 'Reason for the parent (optional)' }],
      confirmText: 'Decline',
    })
    if (v === null) return
    decide.mutate({ id: r.id, action: 'REJECT', note: v[0]?.trim() || undefined })
  }

  return (
    <div className="space-y-3">
      <div className="flex gap-1.5">
        {(['PENDING', 'APPROVED', 'REJECTED', 'ALL'] as const).map((s) => (
          <Button key={s} size="sm" variant={status === s ? 'default' : 'outline'} onClick={() => setStatus(s)}>
            {s === 'ALL' ? 'All' : REQUEST_BADGE[s].label}
          </Button>
        ))}
      </div>
      {isLoading ? (
        <Spinner />
      ) : !requests.length ? (
        <Empty
          icon={Users}
          title={status === 'PENDING' ? tr('No requests waiting') : tr('Nothing here')}
          text={tr('When a parent uses your join link to ask for their child, the request shows up here for you to check and approve.')}
        />
      ) : (
        <div className="divide-y rounded-xl border bg-card">
          {requests.map((r) => (
            <div key={r.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium">{r.parent.name}</p>
                  <Badge variant="outline" className={REQUEST_BADGE[r.status].className}>
                    {REQUEST_BADGE[r.status].label}
                  </Badge>
                </div>
                <p className="truncate text-sm text-muted-foreground">
                  {r.relationship} · {r.parent.email}
                  {r.parent.phone ? ` · ${r.parent.phone}` : ''}
                </p>
                <p className="text-sm">
                  {tr('Asked for')}{' '}<span className="font-medium">{r.childName}</span>
                  {r.childClass ? `, ${r.childClass}` : ''}
                  {r.childRegNumber ? `, reg ${r.childRegNumber}` : ''} <span className="text-muted-foreground">· {ago(r.createdAt)}</span>
                </p>
                {r.status === 'PENDING' ? (
                  <p className={cn('text-xs', r.match ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400')}>
                    {r.match ? `Likely match: ${r.match.name}${r.match.className ? `, ${r.match.className}` : ''}` : 'No exact match found. You can search for the student when approving.'}
                  </p>
                ) : r.match ? (
                  <p className="text-xs text-muted-foreground">{tr('Student: {{name}}', { name: r.match.name })}</p>
                ) : null}
                {r.note ? <p className="text-xs italic text-muted-foreground">“{r.note}”</p> : null}
                {r.decisionNote ? <p className="text-xs text-muted-foreground">{tr('Your note: {{decisionNote}}', { decisionNote: r.decisionNote })}</p> : null}
              </div>
              {r.status === 'PENDING' ? (
                <div className="flex shrink-0 gap-2">
                  <Button size="sm" variant="outline" className="gap-1" disabled={decide.isPending} onClick={() => void decline(r)}>
                    <X className="size-4" />{' '}{tr('Decline')}
                  </Button>
                  <Button size="sm" className="gap-1" onClick={() => setApproving(r)}>
                    <Check className="size-4" />{' '}{tr('Approve')}
                  </Button>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      )}
      <ApproveRequestDialog request={approving} onClose={() => setApproving(null)} />
    </div>
  )
}

const INVITE_BADGE: Record<InviteStatus, { label: string; className: string }> = {
  PENDING: { label: 'Not accepted yet', className: 'bg-amber-500/10 text-amber-700 border-amber-500/30' },
  ACCEPTED: { label: 'Accepted', className: 'bg-emerald-500/10 text-emerald-700 border-emerald-500/30' },
  EXPIRED: { label: 'Expired', className: 'bg-rose-500/10 text-rose-700 border-rose-500/30' },
  CANCELLED: { label: 'Cancelled', className: 'text-muted-foreground' },
}

function InvitesTab({ enabled }: { enabled: boolean }) {
  const { data, isLoading } = useGuardianInvites(enabled)
  const resend = useResendInvite()
  const cancel = useCancelInvite()
  const invites = data?.invites ?? []

  if (isLoading) return <Spinner />
  if (!invites.length)
    return <Empty icon={Mail} title={tr('No invites yet')} text={tr('Use “Invite a parent” to email a parent a link. They set their own password and can see their child straight away.')} />

  return (
    <div className="divide-y rounded-xl border bg-card">
      {invites.map((i) => (
        <div key={i.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-medium">{i.name}</p>
              <Badge variant="outline" className={INVITE_BADGE[i.status].className}>
                {INVITE_BADGE[i.status].label}
              </Badge>
            </div>
            <p className="truncate text-sm text-muted-foreground">
              {tr('{{relationship}} of {{name}}{{value}} · {{email}}', { relationship: i.relationship, name: i.student.name, value: i.student.className ? ` (${i.student.className})` : '', email: i.email })}
            </p>
            <p className="text-xs text-muted-foreground">{i.acceptedAt ? `Accepted ${ago(i.acceptedAt)}` : `Sent ${ago(i.sentAt)}`}</p>
          </div>
          {i.status === 'PENDING' || i.status === 'EXPIRED' ? (
            <div className="flex shrink-0 gap-2">
              <Button size="sm" variant="outline" className="gap-1" disabled={resend.isPending} onClick={() => resend.mutate(i.id)}>
                <RotateCw className="size-4" />{' '}{tr('Send again')}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={cancel.isPending}
                onClick={() =>
                  void confirmDialog({ title: 'Cancel this invite?', description: `The link sent to ${i.email} will stop working.`, confirmText: 'Cancel invite', danger: true }).then(
                    (ok) => ok && cancel.mutate(i.id),
                  )
                }
              >
                {tr('Cancel')}
              </Button>
            </div>
          ) : null}
        </div>
      ))}
    </div>
  )
}

function ParentsTab() {
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const term = q.trim()
  const { data, isLoading } = useLinkedGuardians(term.length >= 2 ? term : '', page)
  const unlink = useUnlinkGuardian()
  const guardians = data?.guardians ?? []

  return (
    <div className="space-y-3">
      <div className="relative sm:max-w-sm">
        <Search className="absolute start-2.5 top-2.5 size-4 text-muted-foreground" />
        <Input
          className="ps-8"
          placeholder={tr('Search parent, email or child')}
          value={q}
          onChange={(e) => {
            setQ(e.target.value)
            setPage(1)
          }}
        />
      </div>
      {isLoading ? (
        <Spinner />
      ) : !guardians.length ? (
        <Empty icon={Users} title={term ? tr('No parent matches that') : tr('No parents linked yet')} text={tr('Invite parents by email, or share your join link.')} />
      ) : (
        <div className="divide-y rounded-xl border bg-card">
          {guardians.map((g) => (
            <div key={g.id} className="space-y-2 p-4">
              <div>
                <p className="font-medium">
                  {g.name}
                  {!g.verified ? <span className="ms-2 text-xs font-normal text-amber-700">{tr('email not confirmed')}</span> : null}
                </p>
                <p className="truncate text-sm text-muted-foreground">
                  {g.email}
                  {g.phone ? ` · ${g.phone}` : ''}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {g.children.map((c) => (
                  <span key={c.linkId} className="inline-flex items-center gap-1.5 rounded-full border bg-muted/40 py-1 ps-3 pe-1 text-xs">
                    <span>
                      {c.name}
                      {c.className ? ` · ${c.className}` : ''}
                      {c.relationship ? ` · ${c.relationship}` : ''}
                    </span>
                    <button
                      type="button"
                      title={tr('Remove access')}
                      className="rounded-full p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      onClick={() =>
                        void confirmDialog({
                          title: `Remove ${g.name}'s access to ${c.name}?`,
                          description: 'They will no longer see this child on the parent portal. They get a notification.',
                          confirmText: 'Remove',
                          danger: true,
                        }).then((ok) => ok && unlink.mutate(c.linkId))
                      }
                    >
                      <Unlink className="size-3.5" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
      {data && data.pages > 1 ? (
        <div className="flex items-center justify-end gap-2 text-sm">
          <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            {tr('Previous')}
          </Button>
          <span className="text-muted-foreground">
            {tr('Page {{page}} of {{pages}}', { page: data.page, pages: data.pages })}
          </span>
          <Button size="sm" variant="outline" disabled={page >= data.pages} onClick={() => setPage((p) => p + 1)}>
            {tr('Next')}
          </Button>
        </div>
      ) : null}
    </div>
  )
}
