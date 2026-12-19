import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, Archive, Loader2 } from 'lucide-react'
import { api } from '@/lib/api'
import { toast } from '@/lib/toast'
import { staffKeys } from '@/hooks/queries/staff.queries'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { CustomSelect } from '@/components/ui/custom-select'
import { DateField } from '@/components/ui/date-field'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'

import { tr } from '@/lib/i18n'

interface Handover {
  staff: { id: string; fullname: string; status: string | null }
  moves: Array<{ key: string; label: string; count: number }>
  keeps: Array<{ label: string; count: number }>
  others: Array<{ id: string; fullname: string; title: string | null }>
}

const errorText = (e: unknown, fallback: string) => {
  const err = e as { response?: { data?: { message?: string } }; message?: string } | null
  return err?.response?.data?.message || err?.message || fallback
}

const today = () => new Date().toISOString().slice(0, 10)

/**
 * "Staff is leaving": hand their current work to a colleague and mark them as
 * left. Their scores, attendance and payslips stay under their name.
 */
export function StaffLeavingDialog({ staffId, open, onClose }: { staffId: string; open: boolean; onClose: () => void }) {
  const qc = useQueryClient()
  const [toStaffId, setToStaffId] = useState<string | null>(null)
  const [leftAt, setLeftAt] = useState(today())
  const [reason, setReason] = useState('')

  const { data, isLoading } = useQuery({
    queryKey: ['staff-handover', staffId],
    queryFn: async () => (await api.get(`/school/staff/${staffId}/handover`)).data.data as Handover,
    enabled: open,
  })

  const leave = useMutation({
    mutationFn: async () =>
      (await api.post(`/school/staff/${staffId}/leave`, { toStaffId, leftAt, reason })).data as { message: string; data: { notes: Array<string> } },
    onSuccess: (res) => {
      toast.success(res.message)
      for (const n of res.data.notes) toast.warning(n)
      void qc.invalidateQueries({ queryKey: staffKeys.all })
      void qc.invalidateQueries({ queryKey: ['staff-handover', staffId] })
      onClose()
    },
    onError: (e) => toast.error(errorText(e, "Couldn't save")),
  })

  const name = data?.staff.fullname ?? 'This staff member'
  const toName = data?.others.find((o) => o.id === toStaffId)?.fullname
  const work = (data?.moves ?? []).filter((m) => m.count > 0)

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{tr('{{name}} is leaving', { name: name })}</DialogTitle>
          <DialogDescription>
            {tr('Hand their current work to a colleague. They\'ll be signed out and can\'t sign in again. Their records stay, and you can bring them back later.')}
          </DialogDescription>
        </DialogHeader>

        {isLoading || !data ? (
          <div className="flex justify-center py-8">
            <Loader2 className="size-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="space-y-5">
            <div className="space-y-1.5">
              <Label>{tr('Who takes over their work?')}</Label>
              <CustomSelect
                value={toStaffId}
                onValueChange={(v) => setToStaffId(v === '_none_' || !v ? null : v)}
                placeholder={tr('Choose a staff member')}
                items={[
                  { label: 'Nobody yet (I will assign teachers later)', value: null },
                  ...data.others.map((o) => ({ label: o.title ? `${o.title} ${o.fullname}` : o.fullname, value: o.id })),
                ]}
              />
            </div>

            <div className="rounded-lg border p-3">
              <p className="mb-2 text-sm font-medium">
                {toStaffId ? (
                  <>
                    Moves to <span className="text-primary">{toName}</span>
                  </>
                ) : (
                  tr('Current work')
                )}
              </p>
              {work.length ? (
                <ul className="space-y-1 text-sm">
                  {work.map((m) => (
                    <li key={m.key} className="flex items-center justify-between gap-3">
                      <span className="flex items-center gap-1.5 text-muted-foreground">
                        <ArrowRight className="size-3.5" /> {m.label}
                      </span>
                      <span className="font-medium tabular-nums">{m.count}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">{tr('Nothing to hand over.')}</p>
              )}
              {!toStaffId && work.length > 0 && (
                <p className="mt-2 text-xs text-amber-700">
                  {tr('Without someone to take over, their subjects, form class and timetable periods are left without a teacher. Exams and papers stay under {{value}}\'s name for you to manage.', { value: name.split(' ')[0] })}
                </p>
              )}
            </div>

            {data.keeps.length > 0 && (
              <div className="rounded-lg bg-muted/40 p-3">
                <p className="mb-2 flex items-center gap-1.5 text-sm font-medium">
                  <Archive className="size-4" />{' '}{tr('Kept under their name')}
                </p>
                <p className="text-sm text-muted-foreground">{data.keeps.map((k) => `${k.count} ${k.label.toLowerCase()}`).join(' · ')}</p>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>{tr('Last day')}</Label>
                <DateField value={leftAt} onChange={setLeftAt} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="leave-reason">{tr('Reason (optional)')}</Label>
              <Textarea id="leave-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} rows={2} placeholder={tr('e.g. Resigned, relocated, contract ended')} />
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {tr('Cancel')}
          </Button>
          <Button variant="destructive" onClick={() => leave.mutate()} disabled={!data || leave.isPending}>
            {leave.isPending && <Loader2 className="me-1.5 size-4 animate-spin" />}
            {tr('Mark as left{{value}}', { value: toStaffId ? tr('and hand over') : '' })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Bring back a staff member who was marked as left. */
export function useReinstateStaff(staffId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async () => (await api.post(`/school/staff/${staffId}/reinstate`)).data as { message: string },
    onSuccess: (res) => {
      toast.success(res.message)
      void qc.invalidateQueries({ queryKey: staffKeys.all })
    },
    onError: (e) => toast.error(errorText(e, "Couldn't reinstate")),
  })
}

/** "ACTIVE" → "Active", "INACTIVE" → "Left". */
export const staffStatusLabel = (status?: string | null) =>
  status === 'INACTIVE' ? 'Left' : status === 'SUSPENDED' ? 'Suspended' : status === 'ACTIVE' ? 'Active' : status || '—'
