import { useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle2, Landmark, Loader2, Pencil } from 'lucide-react'
import { Link } from '@tanstack/react-router'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { BankPicker } from '@/components/ui/bank-picker'
import { ResponsiveDialog } from '@/components/ui/responsive-dialog'
import { promptDialog } from '@/components/ui/confirm-dialog'
import { PinInput } from '@/components/settings/billing-tab'
import { api } from '@/lib/api'
import { P, day, errorText, useAccounts, useBanks, usePayoutPin, usePayrollAction } from './api'
import type { Accounts } from './api'

import { tr } from '@/lib/i18n'

/**
 * Staff salary accounts. Staff add or change their own; the school approves
 * with its payout PIN before any salary goes there. The school can also set an
 * account for a staff member (PIN).
 */
export function AccountsPanel() {
  const { data, isLoading } = useAccounts()
  const pin = usePayoutPin()
  const [approving, setApproving] = useState<Accounts['requests'][number] | null>(null)
  const [setting, setSetting] = useState<{ id: string; fullname: string } | null>(null)
  const reject = usePayrollAction('post', (b: { id: string }) => `/accounts/${b.id}/reject`, 'Request declined')

  if (isLoading || !data) return <div className="flex justify-center p-10"><Loader2 className="size-6 animate-spin text-primary" /></div>
  const missing = data.staff.filter((s) => !s.account).length

  return (
    <div className="space-y-4">
      {!pin.data?.hasPin && (
        <p className="flex gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-500/30 dark:bg-amber-500/10">
          <AlertTriangle className="size-4 shrink-0" />{' '}{tr('Approving salary accounts needs your payout PIN. Set it up in')}
          <Link to="/dashboard/settings" search={{ tab: 'billing' }} className="font-medium underline">{tr('Settings → Billing')}</Link>.
        </p>
      )}

      {data.requests.length > 0 && (
        <div className="rounded-2xl border bg-card">
          <p className="border-b px-4 py-3 text-sm font-semibold">{tr('Waiting for your approval ({{length}})', { length: data.requests.length })}</p>
          {data.requests.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center gap-3 border-b px-4 py-3 last:border-0">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{r.staff.fullname}</p>
                <p className="text-sm">
                  {r.bankName} · <span className="font-mono">{r.accountNumber}</span> · <span className="font-medium">{r.accountName}</span>
                </p>
                <p className="text-xs text-muted-foreground">
                  {tr('{{value}} · asked {{value2}}', { value: r.current ? tr('Replaces {{bankName}} {{accountNumber}}', { bankName: r.current.bankName, accountNumber: r.current.accountNumber }) : tr('First salary account'), value2: day(r.createdAt) })}
                </p>
                {r.accountName && !namesMatch(r.accountName, r.staff.fullname) && (
                  <p className="mt-1 flex items-center gap-1 text-xs text-amber-700 dark:text-amber-300">
                    <AlertTriangle className="size-3.5" />{' '}{tr('The bank\'s name for this account doesn’t look like the staff member’s name. Check before approving.')}
                  </p>
                )}
              </div>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    const v = await promptDialog({ title: 'Decline this account?', description: 'The staff member will see your reason.', fields: [{ label: 'Reason (optional)' }], confirmText: 'Decline' })
                    if (v !== null) reject.mutate({ id: r.id, remark: v[0] })
                  }}
                >
                  {tr('Decline')}
                </Button>
                <Button size="sm" disabled={!pin.data?.hasPin} onClick={() => setApproving(r)}>{tr('Approve')}</Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="rounded-2xl border bg-card">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <p className="text-sm font-semibold">{tr('Salary accounts')}</p>
          {missing > 0 && <p className="text-xs text-amber-700 dark:text-amber-300">{tr('{{missing}} staff without an account', { missing: missing })}</p>}
        </div>
        {data.staff.map((s) => (
          <div key={s.staff.id} className="flex items-center gap-3 border-b px-4 py-2.5 last:border-0">
            <Landmark className="size-4 shrink-0 text-muted-foreground" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{s.staff.fullname}</p>
              {s.account ? (
                <p className="truncate text-xs text-muted-foreground">
                  {s.account.bankName} {s.account.accountNumber} · {s.account.accountName}
                  {s.account.addedBySchool && tr('· added by the school')}
                </p>
              ) : (
                <p className="text-xs text-amber-700 dark:text-amber-300">{s.pending ? 'Waiting for your approval' : 'No account yet. Staff add it under Payslips in their portal.'}</p>
              )}
            </div>
            <Button size="sm" variant="ghost" className="gap-1" disabled={!pin.data?.hasPin} onClick={() => setSetting({ id: s.staff.id, fullname: s.staff.fullname })}>
              <Pencil className="size-3.5" /> {s.account ? 'Change' : 'Add'}
            </Button>
          </div>
        ))}
      </div>

      {approving && <ApproveDialog request={approving} onClose={() => setApproving(null)} />}
      {setting && <SetAccountDialog staff={setting} onClose={() => setSetting(null)} />}
    </div>
  )
}

/** Loose check: does the bank's account name share a word with the staff name? */
function namesMatch(accountName: string, fullname: string) {
  const words = (s: string) => s.toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !['mrs', 'miss', 'dr'].includes(w))
  const a = new Set(words(accountName))
  return words(fullname).some((w) => a.has(w))
}

function ApproveDialog({ request, onClose }: { request: Accounts['requests'][number]; onClose: () => void }) {
  const [pin, setPin] = useState('')
  const approve = usePayrollAction('post', (b: { id: string }) => `/accounts/${b.id}/approve`, 'Account approved')
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={tr('Approve salary account')}
      description={tr('{{fullname}}\'s salary will be paid into this account.', { fullname: request.staff.fullname })}
      footer={
        <div className="flex w-full justify-end gap-2">
          <Button variant="outline" onClick={onClose}>{tr('Cancel')}</Button>
          <Button disabled={pin.length !== 6 || approve.isPending} onClick={() => approve.mutate({ id: request.id, pin }, { onSuccess: onClose })}>
            {approve.isPending && <Loader2 className="size-4 animate-spin" />}{' '}{tr('Approve')}
          </Button>
        </div>
      }
    >
      <div className="space-y-3">
        <div className="rounded-xl bg-muted/60 p-3 text-sm">
          <p className="font-medium">{request.accountName}</p>
          <p className="text-muted-foreground">{request.bankName} · <span className="font-mono">{request.accountNumber}</span></p>
        </div>
        <PinInput label={tr('Payout PIN')} value={pin} onChange={setPin} autoFocus />
      </div>
    </ResponsiveDialog>
  )
}

function SetAccountDialog({ staff, onClose }: { staff: { id: string; fullname: string }; onClose: () => void }) {
  const { data: banks } = useBanks()
  const [bankCode, setBankCode] = useState('')
  const [accountNumber, setAccountNumber] = useState('')
  const [resolved, setResolved] = useState<{ accountName: string } | null>(null)
  const [resolveError, setResolveError] = useState('')
  const [pin, setPin] = useState('')
  const save = usePayrollAction('put', (b: { staffId: string }) => `/accounts/staff/${b.staffId}`, 'Salary account saved')

  useEffect(() => {
    setResolved(null)
    setResolveError('')
    if (!bankCode || accountNumber.length !== 10) return
    let live = true
    api
      .post(`${P}/accounts/resolve`, { bankCode, accountNumber })
      .then((r) => live && setResolved(r.data.data as { accountName: string }))
      .catch((e) => live && setResolveError(errorText(e, 'Could not find this account')))
    return () => {
      live = false
    }
  }, [bankCode, accountNumber])

  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={tr('Salary account for {{fullname}}', { fullname: staff.fullname })}
      description={tr('The account name comes from the bank. The staff member is emailed about the change.')}
      footer={
        <div className="flex w-full justify-end gap-2">
          <Button variant="outline" onClick={onClose}>{tr('Cancel')}</Button>
          <Button disabled={!resolved || pin.length !== 6 || save.isPending} onClick={() => save.mutate({ staffId: staff.id, bankCode, accountNumber, pin }, { onSuccess: onClose })}>
            {save.isPending && <Loader2 className="size-4 animate-spin" />}{' '}{tr('Save')}
          </Button>
        </div>
      }
    >
      <div className="space-y-3">
        <BankPicker banks={banks?.banks} value={bankCode} onChange={setBankCode} />
        <div className="space-y-1.5">
          <Label>{tr('Account number')}</Label>
          <Input inputMode="numeric" maxLength={10} value={accountNumber} onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, '').slice(0, 10))} placeholder={tr('10 digits')} className="font-mono" />
          {resolved && <p className="flex items-center gap-1.5 text-sm font-medium text-emerald-700 dark:text-emerald-300"><CheckCircle2 className="size-4" /> {resolved.accountName}</p>}
          {resolveError && <p className="text-sm text-destructive">{resolveError}</p>}
          {bankCode && accountNumber.length === 10 && !resolved && !resolveError && <p className="text-xs text-muted-foreground">{tr('Checking with the bank…')}</p>}
        </div>
        <PinInput label={tr('Payout PIN')} value={pin} onChange={setPin} />
      </div>
    </ResponsiveDialog>
  )
}
