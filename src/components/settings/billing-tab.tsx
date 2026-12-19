import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { AlertTriangle, BadgeCheck, Banknote, CheckCircle2, CreditCard, KeyRound, Landmark, Loader2, Lock, Mail, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { BankPicker } from '@/components/ui/bank-picker'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { alertDialog } from '@/components/ui/confirm-dialog'
import { api } from '@/lib/api'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'

import { tr } from '@/lib/i18n'

/**
 * Settings → Billing: the school's Schola subscription, and the bank account its
 * online fee payments settle into (Paystack pays the school directly).
 */

type Bearer = 'PARENT' | 'SCHOOL'
interface Payouts {
  account: { bankName: string; bankCode: string; accountNumber: string; accountName: string; chargeBearer: Bearer; active: boolean; needsResave?: boolean; verifiedAt: string | null; locked: boolean } | null
  hasPin: boolean
  platformFee: { flat: number; percent: number }
  examples: Record<Bearer, { fee: number; parentPays: number; schoolReceives: number }>
  onlineReceived: { amount: number; payments: number }
  events: Array<{ action: string; detail: string | null; at: string }>
}
interface Subscription {
  plan: { state: 'TRIAL' | 'PAID' | 'FREE' | string; label: string; endsAt: string | null; current: { name: string } | null }
  status: string
  expiresAt: string | null
  bill: { activeStudents: number; billedStudents: number; rate: number; total: number; capped: boolean; cap: number; floorApplied: boolean; flatFee: boolean } | null
  history: Array<{ id: string; reference: string; amount: number; term: string; session: string | null; method: string; status: string; date: string }>
}

const naira = (n: number) => `₦${n.toLocaleString('en-NG', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`
const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '')
const errorText = (e: unknown, fallback: string) => {
  const err = e as { response?: { data?: { message?: string } }; message?: string } | null
  return err?.response?.data?.message || err?.message || fallback
}
const get = async <T,>(url: string) => (await api.get(url)).data.data as T
const B = '/school/billing'

export function BillingTab() {
  const qc = useQueryClient()
  const checked = useRef(false)
  // Back from Paystack: confirm the subscription payment.
  useEffect(() => {
    if (checked.current) return
    checked.current = true
    const ref = new URLSearchParams(window.location.search).get('reference')
    if (!ref?.startsWith('SUB-')) return
    api
      .get(`${B}/subscription/verify/${encodeURIComponent(ref)}`)
      .then((r) => {
        const d = r.data.data as { status: string; message: string }
        if (d.status === 'SUCCESSFUL') toast.success(d.message)
        else toast.error(d.message)
      })
      .catch((e) => toast.error(errorText(e, 'Could not confirm the payment')))
      .finally(() => {
        void qc.invalidateQueries({ queryKey: ['billing'] })
        window.history.replaceState(null, '', `${window.location.pathname}?tab=billing`)
      })
  }, [qc])

  return (
    <div className="space-y-6">
      <SubscriptionCard />
      <PayoutsCard />
    </div>
  )
}

function Section({ icon: Icon, title, hint, children, aside }: { icon: typeof Landmark; title: string; hint?: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section className="rounded-2xl border bg-card">
      <div className="flex flex-wrap items-start gap-3 border-b p-5">
        <div className="flex size-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Icon className="size-4" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold">{title}</h2>
          {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
        </div>
        {aside}
      </div>
      <div className="p-5">{children}</div>
    </section>
  )
}

// ---------- Subscription ----------

function SubscriptionCard() {
  const { data, isLoading } = useQuery({ queryKey: ['billing', 'subscription'], queryFn: () => get<Subscription>(`${B}/subscription`) })
  if (isLoading || !data) return <Loading />
  const active = data.status === 'ACTIVE' && data.expiresAt && new Date(data.expiresAt) > new Date()
  return (
    <Section
      icon={CreditCard}
      title={tr('Schola subscription')}
      hint={tr('Your plan for each term, paid to Schola.')}
      aside={
        <span className={cn('rounded-full px-2.5 py-1 text-xs font-semibold', active ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-amber-500/15 text-amber-700 dark:text-amber-300')}>
          {data.plan.label}
          {data.expiresAt && active ? ` · until ${day(data.expiresAt)}` : ''}
        </span>
      }
    >
      {data.bill ? (
        <div className="flex flex-wrap items-center gap-4 rounded-xl bg-muted/40 p-4">
          <div className="min-w-0 flex-1">
            <div className="text-sm text-muted-foreground">{tr('This term{{value}}', { value: data.plan.current ? tr('on {{name}}', { name: data.plan.current.name }) : '' })}</div>
            <div className="text-3xl font-bold">{naira(data.bill.total)}</div>
            <div className="text-xs text-muted-foreground">
              {data.bill.flatFee
                ? 'Agreed flat fee for the term'
                : `${data.bill.billedStudents} students × ${naira(data.bill.rate)}${data.bill.floorApplied ? ' (minimum students applies)' : ''}${data.bill.capped ? ` (you pay for ${data.bill.cap} at most)` : ''}`}
            </div>
          </div>
          <Button asChild className="gap-1.5">
            <Link to="/dashboard/plan">
              <CreditCard className="size-4" />{' '}{tr('Renew or change plan')}
            </Link>
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-muted/40 p-4">
          <p className="text-sm text-muted-foreground">{tr('Choose Basic, Pro or Elite to pay for your school\'s plan.')}</p>
          <Button asChild className="gap-1.5">
            <Link to="/dashboard/plan">
              <CreditCard className="size-4" />{' '}{tr('See plans')}
            </Link>
          </Button>
        </div>
      )}
      {data.history.length > 0 && (
        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[520px] text-sm">
            <thead className="text-start text-xs text-muted-foreground">
              <tr>
                <th className="pb-2 font-medium">{tr('Date')}</th>
                <th className="pb-2 font-medium">{tr('Term')}</th>
                <th className="pb-2 font-medium">{tr('Amount')}</th>
                <th className="pb-2 font-medium">{tr('Method')}</th>
                <th className="pb-2 font-medium">{tr('Status')}</th>
              </tr>
            </thead>
            <tbody>
              {data.history.map((h) => (
                <tr key={h.id} className="border-t">
                  <td className="py-2">{day(h.date)}</td>
                  <td className="py-2">{[h.session, h.term].filter(Boolean).join(' ')}</td>
                  <td className="py-2 font-medium">{naira(h.amount)}</td>
                  <td className="py-2 text-xs">{h.method === 'PAYSTACK' ? 'Paystack' : h.method.replace(/_/g, ' ').toLowerCase()}</td>
                  <td className="py-2">
                    <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-semibold', h.status === 'SUCCESSFUL' ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : h.status === 'PENDING' ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300' : 'bg-muted text-muted-foreground')}>
                      {h.status === 'SUCCESSFUL' ? 'Paid' : h.status === 'PENDING' ? 'Pending' : 'Not paid'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  )
}

// ---------- Online fee payments ----------

function PayoutsCard() {
  const { data, isLoading } = useQuery({ queryKey: ['billing', 'payouts'], queryFn: () => get<Payouts>(`${B}/payouts`) })
  const [dialog, setDialog] = useState<'account' | 'pin' | 'reset' | 'bearer' | null>(null)
  if (isLoading || !data) return <Loading />
  const a = data.account
  const fee = data.platformFee.flat || data.platformFee.percent ? `Schola’s fee is ${[data.platformFee.flat ? naira(data.platformFee.flat) : '', data.platformFee.percent ? `${data.platformFee.percent}%` : ''].filter(Boolean).join(' + ')} per payment. ` : ''

  return (
    <Section
      icon={Landmark}
      title={tr('Online fee payments')}
      hint={tr('Parents and students pay school fees online; Paystack pays the money straight into your bank account, usually the next working day. Schola never holds your money.')}
      aside={a?.active ? <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300"><BadgeCheck className="size-3.5" />{' '}{tr('Receiving payments')}</span> : null}
    >
      {!a ? (
        <div className="space-y-4">
          <ul className="space-y-2 text-sm">
            {[
              'Add the bank account fees should go into. We check the account name with your bank.',
              'Confirm with a code sent to your school email, and create a 6-digit payout PIN.',
              'Every online payment then settles straight into that account. Only your students’ payments can ever reach it.',
            ].map((t) => (
              <li key={t} className="flex gap-2">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" /> {t}
              </li>
            ))}
          </ul>
          <Button className="gap-1.5" onClick={() => setDialog('account')}>
            <Banknote className="size-4" />{' '}{tr('Set up online payments')}
          </Button>
        </div>
      ) : (
        <div className="space-y-5">
          {!a.active && (
            <p className="flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-200">
              <AlertTriangle className="size-4 shrink-0" />{' '}
              {a.needsResave
                ? 'Online payments are paused: Paystack no longer has your payout account. Choose “Change bank account” below and save your bank account again to turn them back on.'
                : 'Online payments are switched off for your school. Contact Schola support.'}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-4 rounded-xl bg-muted/40 p-4">
            <div className="min-w-0 flex-1">
              <div className="text-xs text-muted-foreground">{tr('Payments settle into')}</div>
              <div className="font-semibold">{a.accountName}</div>
              <div className="text-sm text-muted-foreground">
                {a.bankName} · {a.accountNumber}
              </div>
            </div>
            <div className="text-end">
              <div className="text-xs text-muted-foreground">{tr('Received online')}</div>
              <div className="text-xl font-bold">{naira(data.onlineReceived.amount)}</div>
              <div className="text-xs text-muted-foreground">{tr('{{payments}} payments', { payments: data.onlineReceived.payments })}</div>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold">{tr('Who pays the payment charge?')}</h3>
            <p className="text-xs text-muted-foreground">
              {tr('Paystack charges about 1.5% + ₦100 per payment (at most ₦2,000). {{fee}}Example on a {{value}} fee:', { fee: fee, value: naira(data.examples.PARENT.fee) })}
            </p>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {(['PARENT', 'SCHOOL'] as const).map((b) => (
                <div key={b} className={cn('rounded-xl border p-3 text-sm', a.chargeBearer === b && 'border-primary bg-primary/5')}>
                  <div className="font-medium">{b === 'PARENT' ? 'Parents pay it' : 'The school pays it'}</div>
                  <div className="text-xs text-muted-foreground">
                    {tr('Parent pays {{value}}, you receive {{value2}}', { value: naira(data.examples[b].parentPays), value2: naira(data.examples[b].schoolReceives) })}
                  </div>
                  {a.chargeBearer === b && <div className="mt-1 text-[11px] font-semibold text-primary">{tr('Current setting')}</div>}
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setDialog('bearer')}>
              {tr('Change who pays the charge')}
            </Button>
            <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setDialog('account')}>
              <Landmark className="size-4" />{' '}{tr('Change bank account')}
            </Button>
            <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setDialog('pin')}>
              <KeyRound className="size-4" />{' '}{tr('Change PIN')}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setDialog('reset')}>
              {tr('Forgot PIN?')}
            </Button>
          </div>
          {a.locked && (
            <p className="flex items-center gap-2 text-sm text-destructive">
              <Lock className="size-4" />{' '}{tr('Too many wrong PINs; payout changes are locked for a while.')}
            </p>
          )}
          <Settlements />
          {data.events.length > 0 && (
            <details className="text-sm">
              <summary className="cursor-pointer text-muted-foreground">{tr('Recent activity')}</summary>
              <ul className="mt-2 space-y-1 text-xs">
                {data.events.map((e, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="w-28 shrink-0 text-muted-foreground">{day(e.at)}</span>
                    <span>
                      {EVENT[e.action] ?? e.action}
                      {e.detail ? `: ${e.detail}` : ''}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
      {dialog === 'account' && <AccountDialog first={!data.hasPin} onClose={() => setDialog(null)} />}
      {dialog === 'pin' && <PinDialog onClose={() => setDialog(null)} />}
      {dialog === 'reset' && <ResetPinDialog onClose={() => setDialog(null)} />}
      {dialog === 'bearer' && a && <BearerDialog current={a.chargeBearer} onClose={() => setDialog(null)} />}
    </Section>
  )
}

const EVENT: Record<string, string> = {
  ACCOUNT_SET: 'Payout account set up',
  ACCOUNT_CHANGED: 'Bank account changed',
  BEARER_CHANGED: 'Payment charge setting changed',
  PIN_CHANGED: 'PIN changed',
  PIN_RESET: 'PIN reset',
  PIN_WRONG: 'Wrong PIN entered',
  PIN_LOCKED: 'Locked after wrong PINs',
  CODE_SENT: 'Email code sent',
  ENABLED_BY_SCHOLA: 'Switched on by Schola',
  DISABLED_BY_SCHOLA: 'Switched off by Schola',
  SUBACCOUNT_MISSING: 'Paused: payout account missing on Paystack',
  SUBACCOUNT_REPLACED: 'New payout account created on Paystack',
  SUBACCOUNT_CLEARED: 'Payout account reset by Schola',
}

function Settlements() {
  const { data } = useQuery({ queryKey: ['billing', 'settlements'], queryFn: () => get<{ settlements: Array<{ id: number; status: string; amount: number; date: string }>; error?: string }>(`${B}/payouts/settlements`) })
  if (!data) return null
  return (
    <div>
      <h3 className="text-sm font-semibold">{tr('Paid into your bank')}</h3>
      {data.error ? (
        <p className="text-xs text-muted-foreground">{data.error}</p>
      ) : !data.settlements.length ? (
        <p className="text-xs text-muted-foreground">{tr('No payouts yet. They appear here after your first online payments.')}</p>
      ) : (
        <ul className="mt-2 divide-y rounded-xl border text-sm">
          {data.settlements.map((s) => (
            <li key={s.id} className="flex items-center justify-between px-3 py-2">
              <span>{day(s.date)}</span>
              <span className="font-medium">{naira(s.amount)}</span>
              <span className="text-xs capitalize text-muted-foreground">{s.status}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function Loading() {
  return (
    <div className="flex justify-center rounded-2xl border bg-card p-10">
      <Loader2 className="size-6 animate-spin text-primary" />
    </div>
  )
}

// ---------- Dialogs ----------

/** Shown under a field: an error in red, otherwise a muted hint. */
function FieldNote({ error, hint }: { error?: string; hint?: string }) {
  if (error) return <p className="text-xs font-medium text-destructive">{error}</p>
  if (hint) return <p className="text-xs text-muted-foreground">{hint}</p>
  return null
}

/** "4 of 6 digits" while typing, so it's clear a PIN or code needs all 6. */
const digitsHint = (value: string, of = 6) => (value.length > 0 && value.length < of ? `${value.length} of ${of} digits` : undefined)

export function PinInput({ label, value, onChange, autoFocus, error }: { label: string; value: string; onChange: (v: string) => void; autoFocus?: boolean; error?: string }) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <Input type="password" inputMode="numeric" autoComplete="off" maxLength={6} value={value} onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder={tr('6 digits')} aria-invalid={!!error} className={cn('font-mono tracking-[0.4em]', error && 'border-destructive')} autoFocus={autoFocus} />
      <FieldNote error={error} hint={digitsHint(value)} />
    </div>
  )
}

/** Error text for a 6-digit PIN field, or undefined when it's fine. */
const pinError = (v: string) => (v.length === 0 ? 'Enter a 6-digit PIN' : v.length < 6 ? `The PIN must be 6 digits (you entered ${v.length})` : undefined)

function EmailCode({ purpose, value, onChange, error }: { purpose: 'PAYOUT_SETUP' | 'PAYOUT_CHANGE' | 'PIN_RESET'; value: string; onChange: (v: string) => void; error?: string }) {
  const [sent, setSent] = useState<string | null>(null)
  const send = useMutation({
    mutationFn: async () => (await api.post(`${B}/payouts/code`, { purpose })).data.data as { sentTo: string },
    onSuccess: (r) => setSent(r.sentTo),
    onError: (e) => toast.error(errorText(e, 'Could not send the code')),
  })
  return (
    <div className="space-y-1.5">
      <Label>{tr('Code from your school email')}</Label>
      <div className="flex gap-2">
        <Input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={value} onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder={tr('6-digit code')} aria-invalid={!!error} className={cn('font-mono tracking-widest', error && 'border-destructive')} />
        <Button type="button" variant="outline" className="shrink-0 gap-1.5" disabled={send.isPending} onClick={() => send.mutate()}>
          {send.isPending ? <Loader2 className="size-4 animate-spin" /> : <Mail className="size-4" />} {sent ? 'Resend' : 'Send code'}
        </Button>
      </div>
      {sent && <p className="text-xs text-muted-foreground">{tr('Sent to {{sent}}. It expires in 10 minutes.', { sent: sent })}</p>}
      <FieldNote error={error} hint={sent ? digitsHint(value) : tr('Click “Send code” and we’ll email you a 6-digit code.')} />
    </div>
  )
}

function useSave<T>(path: string, method: 'put' | 'post', onDone: () => void, success: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: T) => (method === 'put' ? await api.put(`${B}${path}`, body) : await api.post(`${B}${path}`, body)).data.data,
    onSuccess: () => {
      toast.success(success)
      void qc.invalidateQueries({ queryKey: ['billing'] })
      onDone()
    },
    onError: (e) => toast.error(errorText(e, 'Could not save')),
  })
}

function AccountDialog({ first, onClose }: { first: boolean; onClose: () => void }) {
  const { data: banks } = useQuery({ queryKey: ['billing', 'banks'], queryFn: () => get<{ banks: Array<{ name: string; code: string }> }>(`${B}/payouts/banks`), staleTime: 60 * 60 * 1000 })
  const [bankCode, setBankCode] = useState('')
  const [accountNumber, setAccountNumber] = useState('')
  const [resolved, setResolved] = useState<{ accountName: string } | null>(null)
  const [resolveError, setResolveError] = useState('')
  const [code, setCode] = useState('')
  const [pin, setPin] = useState('')
  const [pin2, setPin2] = useState('')
  const save = useSave<object>('/payouts', 'put', onClose, first ? 'Online payments are set up' : 'Bank account changed')

  // Look up the account name as soon as the number is complete.
  useEffect(() => {
    setResolved(null)
    setResolveError('')
    if (!bankCode || accountNumber.length !== 10) return
    let live = true
    api
      .post(`${B}/payouts/resolve`, { bankCode, accountNumber })
      .then((r) => live && setResolved(r.data.data as { accountName: string }))
      .catch((e) => live && setResolveError(errorText(e, 'Could not find this account')))
    return () => {
      live = false
    }
  }, [bankCode, accountNumber])

  // Clicking the button with something missing shows what's wrong under each field.
  const [tried, setTried] = useState(false)
  const errors = {
    bank: !bankCode ? 'Choose the bank' : undefined,
    account:
      accountNumber.length === 0
        ? 'Enter the 10-digit account number'
        : accountNumber.length < 10
          ? `Account numbers have 10 digits (you entered ${accountNumber.length})`
          : bankCode && !resolved && !resolveError
            ? 'Wait a moment while we check the account with the bank'
            : resolveError
              ? 'Check the bank and account number'
              : undefined,
    code: code.length === 0 ? 'Enter the 6-digit code from your email (click “Send code” first)' : code.length < 6 ? `The code has 6 digits (you entered ${code.length})` : undefined,
    pin: pinError(pin),
    pin2: first ? (pin2.length === 0 ? 'Type the same PIN again' : pin !== pin2 ? 'The PINs don’t match' : undefined) : undefined,
  }
  const problems = Object.values(errors).filter(Boolean).length
  const show = (e: string | undefined) => (tried ? e : undefined)
  const submit = () => {
    setTried(true)
    if (problems) return
    save.mutate(first ? { bankCode, accountNumber, code, newPin: pin } : { bankCode, accountNumber, code, pin })
  }
  return (
    <Dialog open onOpenChange={(o) => !o && !save.isPending && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{first ? 'Set up online payments' : 'Change bank account'}</DialogTitle>
          <DialogDescription>{tr('Fees paid online will settle into this account. The account name comes from your bank.')}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <BankPicker banks={banks?.banks} value={bankCode} onChange={setBankCode} />
            <FieldNote error={show(errors.bank)} />
          </div>
          <div className="space-y-1.5">
            <Label>{tr('Account number')}</Label>
            <Input inputMode="numeric" maxLength={10} value={accountNumber} onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, '').slice(0, 10))} placeholder={tr('10 digits')} aria-invalid={!!show(errors.account)} className={cn('font-mono', show(errors.account) && !resolveError && 'border-destructive')} />
            {resolved && (
              <p className="flex items-center gap-1.5 text-sm font-medium text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="size-4" /> {resolved.accountName}
              </p>
            )}
            {resolveError && <p className="text-sm text-destructive">{resolveError}</p>}
            {bankCode && accountNumber.length === 10 && !resolved && !resolveError && (
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Loader2 className="size-3 animate-spin" />{' '}{tr('Checking with the bank…')}
              </p>
            )}
            {!resolveError && !(bankCode && accountNumber.length === 10) && (
              <FieldNote
                error={show(errors.account)}
                hint={accountNumber.length > 0 && accountNumber.length < 10 ? tr('{{length}} of 10 digits', { length: accountNumber.length }) : !bankCode && accountNumber.length === 10 ? tr('Choose the bank so we can check the account name') : undefined}
              />
            )}
          </div>
          <EmailCode purpose={first ? 'PAYOUT_SETUP' : 'PAYOUT_CHANGE'} value={code} onChange={setCode} error={show(errors.code)} />
          {first ? (
            <div className="grid grid-cols-2 items-start gap-3">
              <PinInput label={tr('New payout PIN')} value={pin} onChange={setPin} error={show(errors.pin)} />
              <PinInput label={tr('Repeat PIN')} value={pin2} onChange={setPin2} error={show(errors.pin2) ?? (pin2.length === 6 && pin.length === 6 && pin !== pin2 ? 'The PINs don’t match' : undefined)} />
            </div>
          ) : (
            <PinInput label={tr('Payout PIN')} value={pin} onChange={setPin} error={show(errors.pin)} />
          )}
          <p className="flex gap-1.5 text-xs text-muted-foreground">
            <ShieldCheck className="size-3.5 shrink-0" />{' '}{tr('{{value}}The PIN is needed to change this account later. Keep it private; Schola will never ask for it.', { value: first ? tr('Choose a 6-digit PIN.') : '' })}
          </p>
          {tried && problems > 0 && (
            <p className="rounded-lg bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive">
              {tr('{{value}}. See the red notes above.', { value: problems === 1 ? tr('One thing still needs fixing') : tr('{{problems}} things still need fixing', { problems: problems }) })}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={save.isPending}>
            {tr('Cancel')}
          </Button>
          <Button disabled={save.isPending} onClick={submit} className="gap-1.5">
            {save.isPending && <Loader2 className="size-4 animate-spin" />} {first ? 'Set up' : 'Change account'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function BearerDialog({ current, onClose }: { current: Bearer; onClose: () => void }) {
  const [bearer, setBearer] = useState<Bearer>(current === 'PARENT' ? 'SCHOOL' : 'PARENT')
  const [pin, setPin] = useState('')
  const save = useSave<object>('/payouts/bearer', 'put', onClose, 'Saved')
  const [tried, setTried] = useState(false)
  const submit = () => {
    setTried(true)
    if (!pinError(pin)) save.mutate({ chargeBearer: bearer, pin })
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{tr('Who pays the payment charge?')}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          {(['PARENT', 'SCHOOL'] as const).map((b) => (
            <label key={b} className={cn('flex cursor-pointer items-center gap-2 rounded-xl border p-3 text-sm', bearer === b && 'border-primary bg-primary/5')}>
              <input type="radio" className="accent-primary" checked={bearer === b} onChange={() => setBearer(b)} />
              {b === 'PARENT' ? 'Parents pay it (added at checkout)' : 'The school pays it (taken from the fee)'}
            </label>
          ))}
          <PinInput label={tr('Payout PIN')} value={pin} onChange={setPin} autoFocus error={tried ? pinError(pin) : undefined} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {tr('Cancel')}
          </Button>
          <Button disabled={save.isPending} onClick={submit}>
            {tr('Save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function PinDialog({ onClose }: { onClose: () => void }) {
  const [pin, setPin] = useState('')
  const [next, setNext] = useState('')
  const [next2, setNext2] = useState('')
  const save = useSave<object>('/payouts/pin', 'put', onClose, 'PIN changed')
  const [tried, setTried] = useState(false)
  const errs = { pin: pinError(pin), next: pinError(next), next2: next2.length === 0 ? 'Type the new PIN again' : next !== next2 ? 'The PINs don’t match' : undefined }
  const submit = () => {
    setTried(true)
    if (!errs.pin && !errs.next && !errs.next2) save.mutate({ pin, newPin: next })
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{tr('Change payout PIN')}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <PinInput label={tr('Current PIN')} value={pin} onChange={setPin} autoFocus error={tried ? errs.pin : undefined} />
          <PinInput label={tr('New PIN')} value={next} onChange={setNext} error={tried ? errs.next : undefined} />
          <PinInput label={tr('Repeat new PIN')} value={next2} onChange={setNext2} error={tried || (next2.length === 6 && next.length === 6) ? errs.next2 : undefined} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {tr('Cancel')}
          </Button>
          <Button disabled={save.isPending} onClick={submit}>
            {tr('Change PIN')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function ResetPinDialog({ onClose }: { onClose: () => void }) {
  const [code, setCode] = useState('')
  const [next, setNext] = useState('')
  const [next2, setNext2] = useState('')
  const save = useSave<object>('/payouts/pin/reset', 'post', () => {
    onClose()
    void alertDialog({ title: 'PIN reset', description: 'Your new payout PIN is ready to use.' })
  }, 'PIN reset')
  const [tried, setTried] = useState(false)
  const errs = {
    code: code.length === 0 ? 'Enter the 6-digit code from your email' : code.length < 6 ? `The code has 6 digits (you entered ${code.length})` : undefined,
    next: pinError(next),
    next2: next2.length === 0 ? 'Type the new PIN again' : next !== next2 ? 'The PINs don’t match' : undefined,
  }
  const submit = () => {
    setTried(true)
    if (!errs.code && !errs.next && !errs.next2) save.mutate({ code, newPin: next })
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{tr('Reset payout PIN')}</DialogTitle>
          <DialogDescription>{tr('We’ll send a code to your school email.')}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <EmailCode purpose="PIN_RESET" value={code} onChange={setCode} error={tried ? errs.code : undefined} />
          <PinInput label={tr('New PIN')} value={next} onChange={setNext} error={tried ? errs.next : undefined} />
          <PinInput label={tr('Repeat new PIN')} value={next2} onChange={setNext2} error={tried || (next2.length === 6 && next.length === 6) ? errs.next2 : undefined} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {tr('Cancel')}
          </Button>
          <Button disabled={save.isPending} onClick={submit}>
            {tr('Reset PIN')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
