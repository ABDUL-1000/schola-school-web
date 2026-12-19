import { useState } from 'react'
import { formatDistanceToNow } from 'date-fns'
import { Check, Globe, Loader2, Smartphone, Trash2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { confirmDialog } from '@/components/ui/confirm-dialog'
import { toast } from '@/lib/toast'
import { useDecideStaffDeviceMutation, useStaffDevicesQuery } from '@/hooks/queries/attendance.queries'
import { attendanceApi } from '@/hooks/api/attendance.api'
import type { StaffDevice } from '@/hooks/api/attendance.api'

import { tr } from '@/lib/i18n'

const initials = (name: string) =>
  name
    .split(' ')
    .map((n) => n[0])
    .slice(0, 2)
    .join('')

const STATUS: Record<StaffDevice['status'], { label: string; className: string }> = {
  PENDING: { label: 'Waiting', className: 'bg-amber-500/10 text-amber-700 border-amber-500/30' },
  APPROVED: { label: 'Approved', className: 'bg-emerald-500/10 text-emerald-700 border-emerald-500/30' },
  REJECTED: { label: 'Declined', className: 'bg-rose-500/10 text-rose-700 border-rose-500/30' },
  REVOKED: { label: 'Removed', className: 'text-muted-foreground' },
}

/**
 * The phones (and browsers) staff clock in from. Each person's first one is
 * approved automatically; a new one waits here for the school.
 */
export function StaffDevicesDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { data, isLoading } = useStaffDevicesQuery(open)
  const decide = useDecideStaffDeviceMutation()
  const [busy, setBusy] = useState<string | null>(null)
  const devices = data ?? []
  const waiting = devices.filter((d) => d.status === 'PENDING')
  const active = devices.filter((d) => d.status === 'APPROVED')
  const past = devices.filter((d) => d.status === 'REJECTED' || d.status === 'REVOKED').slice(0, 30)

  const act = async (d: StaffDevice, action: 'APPROVE' | 'REJECT' | 'REVOKE') => {
    const kind = d.kind === 'WEB' ? 'browser' : 'phone'
    if (action === 'APPROVE') {
      const ok = await confirmDialog({
        title: `Approve ${d.staff.fullname}'s new ${kind}?`,
        description: `Only approve it if "${d.label}" is their own ${kind}. Their old ${kind} will stop working for clock-in.`,
        confirmText: 'Approve',
      })
      if (!ok) return
    }
    if (action === 'REVOKE') {
      const ok = await confirmDialog({
        title: `Remove this ${kind}?`,
        description: `${d.staff.fullname} won't be able to clock in from "${d.label}". If they have no other ${kind}, the next one they clock in with is registered automatically.`,
        confirmText: 'Remove',
      })
      if (!ok) return
    }
    setBusy(d.id)
    decide.mutate(
      { id: d.id, action },
      {
        onSuccess: (res) => toast.success(res.message),
        onError: (err: any) => toast.error(err?.response?.data?.message || tr('Something went wrong')),
        onSettled: () => setBusy(null),
      },
    )
  }

  const row = (d: StaffDevice) => (
    <li key={d.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <Avatar className="h-9 w-9 shrink-0">
          <AvatarImage src={d.staff.profileImage ?? undefined} />
          <AvatarFallback className="bg-primary/10 text-[10px] font-bold text-primary">{initials(d.staff.fullname)}</AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold">{d.staff.fullname}</div>
          <div className="flex items-center gap-1 truncate text-[11px] text-muted-foreground">
            {d.kind === 'WEB' ? <Globe className="h-3 w-3 shrink-0" /> : <Smartphone className="h-3 w-3 shrink-0" />}
            <span className="truncate">{d.label}</span>
            <span>·</span>
            <span className="shrink-0">
              {d.status === 'PENDING'
                ? `asked ${formatDistanceToNow(new Date(d.requestedAt), { addSuffix: true })}`
                : d.lastUsedAt
                  ? `last used ${formatDistanceToNow(new Date(d.lastUsedAt), { addSuffix: true })}`
                  : 'not used yet'}
            </span>
          </div>
        </div>
        <Badge variant="outline" className={`ms-auto shrink-0 text-[10px] ${STATUS[d.status].className}`}>
          {STATUS[d.status].label}
        </Badge>
      </div>
      {(d.status === 'PENDING' || d.status === 'APPROVED') && (
        <div className="flex shrink-0 gap-2">
          {d.status === 'PENDING' ? (
            <>
              <Button size="sm" className="h-8 flex-1 gap-1 text-xs sm:flex-none" disabled={busy === d.id} onClick={() => void act(d, 'APPROVE')}>
                {busy === d.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}{' '}{tr('Approve')}
              </Button>
              <Button size="sm" variant="outline" className="h-8 flex-1 gap-1 text-xs sm:flex-none" disabled={busy === d.id} onClick={() => void act(d, 'REJECT')}>
                <X className="h-3 w-3" />{' '}{tr('Decline')}
              </Button>
            </>
          ) : (
            <Button size="sm" variant="ghost" className="h-8 gap-1 text-xs text-muted-foreground" disabled={busy === d.id} onClick={() => void act(d, 'REVOKE')}>
              <Trash2 className="h-3 w-3" />{' '}{tr('Remove')}
            </Button>
          )}
        </div>
      )}
    </li>
  )

  const section = (title: string, list: Array<StaffDevice>, empty?: string) =>
    list.length || empty ? (
      <section className="space-y-1">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {title} {list.length ? `(${list.length})` : ''}
        </h3>
        {list.length ? <ul className="divide-y">{list.map(row)}</ul> : <p className="py-2 text-xs text-muted-foreground">{empty}</p>}
      </section>
    ) : null

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{tr('Staff clock-in phones')}</DialogTitle>
          <DialogDescription>
            {tr('Each staff member clocks in from their own phone, so nobody can clock in for a colleague. A phone can clock in only one person a day. When someone changes phone, they ask here and you approve it.')}
          </DialogDescription>
        </DialogHeader>
        {isLoading ? (
          <div className="flex justify-center py-10">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="space-y-5">
            {section('Waiting for approval', waiting, 'No requests right now.')}
            {section('Approved', active, 'No staff have clocked in from the app or website yet.')}
            {section('Declined or removed', past)}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

/** The selfie a staff member took when clocking in (link works for 10 minutes). */
export function ClockInSelfieDialog({ attendanceId, name, onClose }: { attendanceId: string | null; name: string; onClose: () => void }) {
  const [state, setState] = useState<{ id: string; url?: string; error?: string } | null>(null)
  if (attendanceId && state?.id !== attendanceId) {
    setState({ id: attendanceId })
    attendanceApi
      .getClockInSelfie(attendanceId)
      .then((r) => setState({ id: attendanceId, url: r.url }))
      .catch((err: any) => setState({ id: attendanceId, error: err?.response?.data?.message || "Couldn't load the selfie" }))
  }
  return (
    <Dialog open={!!attendanceId} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{tr('{{name}}\'s clock-in selfie', { name: name })}</DialogTitle>
          <DialogDescription>{tr('Selfies are deleted 60 days after the day they were taken.')}</DialogDescription>
        </DialogHeader>
        <div className="flex aspect-[3/4] items-center justify-center overflow-hidden rounded-lg bg-muted">
          {state?.url ? (
            <img src={state.url} alt={tr('{{name}} clocking in', { name: name })} className="h-full w-full object-cover" />
          ) : state?.error ? (
            <p className="p-6 text-center text-sm text-muted-foreground">{state.error}</p>
          ) : (
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
