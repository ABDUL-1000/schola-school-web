import { useMemo, useState } from 'react'
import { AlertTriangle, Ban, CheckCircle2, Download, Loader2, Pencil, Play, Plus, RefreshCw, Send, Trash2, Wallet as WalletIcon } from 'lucide-react'
import { Link } from '@tanstack/react-router'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { Textarea } from '@/components/ui/textarea'
import { CustomSelect } from '@/components/ui/custom-select'
import { ResponsiveDialog } from '@/components/ui/responsive-dialog'
import { confirmDialog, promptDialog } from '@/components/ui/confirm-dialog'
import { PinInput } from '@/components/settings/billing-tab'
import { api } from '@/lib/api'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'
import { MONTHS, P, day, errorText, naira, usePayoutPin, usePayrollAction, usePayrollMonth } from './api'
import type { LineType, PayLine, PayRecord, PayStatus, PayrollMonth } from './api'
import { LateFeeChoiceDialog, LateFeesCard } from './late-fees'

import { tr } from '@/lib/i18n'

const STATUS: Record<PayStatus, { label: string; cls: string }> = {
  PENDING: { label: 'Unpaid', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300' },
  HELD: { label: 'Delayed', cls: 'bg-slate-200 text-slate-700 dark:bg-slate-500/20 dark:text-slate-300' },
  PROCESSING: { label: 'Sending…', cls: 'bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300' },
  PAID: { label: 'Paid', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300' },
  FAILED: { label: 'Failed', cls: 'bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300' },
}

export function StatusPill({ status }: { status: PayStatus }) {
  return <span className={cn('inline-flex rounded-full px-2 py-0.5 text-xs font-medium', STATUS[status].cls)}>{STATUS[status].label}</span>
}

export function SalariesPanel({ month, year, onPeriod }: { month: number; year: number; onPeriod: (m: number, y: number) => void }) {
  const { data, isLoading } = usePayrollMonth(month, year)
  const pin = usePayoutPin()
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [editing, setEditing] = useState<PayRecord | null>(null)
  const [paying, setPaying] = useState<Array<string> | 'ALL' | null>(null)
  // The late-fee question, and what to do after it's answered (pay, mark paid, download).
  const [lateChoice, setLateChoice] = useState<{ then?: (fresh: PayrollMonth) => void } | null>(null)
  /** Run `next` now, or after the school decides on this month's late fees (with the new amounts). */
  const afterLateFees = (next: (fresh?: PayrollMonth) => void) => {
    if (data?.lateFees?.needsDecision) setLateChoice({ then: next })
    else next()
  }

  const generate = usePayrollAction<PayrollMonth>('post', '/generate', (r) => (r.records.length ? `Payroll for ${MONTHS[month - 1]} is ready (${r.records.length} staff)` : 'No staff have a salary set yet. Set salaries on each staff member’s Contract tab.'))
  const hold = usePayrollAction('post', '/hold')
  const release = usePayrollAction('post', '/release')
  const markPaid = usePayrollAction('post', '/mark-paid')
  const sync = usePayrollAction('post', '/sync', 'Updated from Paystack')

  const records = data?.records ?? []
  const chosen = records.filter((r) => selected.has(r.id))
  const toggle = (id: string) => setSelected((s) => {
    const n = new Set(s)
    if (n.has(id)) n.delete(id)
    else n.add(id)
    return n
  })
  const clear = () => setSelected(new Set())

  const doHold = async (ids: Array<string>) => {
    const r = await promptDialog({ title: 'Delay salary', description: 'The staff member will see that their salary is delayed, with your reason (optional).', fields: [{ label: 'Reason (optional)' }], confirmText: 'Delay' })
    if (r === null) return
    hold.mutate({ ids, reason: r[0] }, { onSuccess: clear })
  }
  const doMarkPaid = async (ids: Array<string>, total: number) => {
    const ok = await confirmDialog({
      title: `Mark ${ids.length} salar${ids.length === 1 ? 'y' : 'ies'} as paid?`,
      description: `Only do this if you've already paid ${naira(total)} through your own bank. No money is sent by Schola. Staff will be told their salary was paid.`,
      confirmText: 'Mark as paid',
    })
    if (ok) markPaid.mutate({ ids }, { onSuccess: clear })
  }
  const askMarkPaid = (ids: Array<string>, total: number) =>
    afterLateFees((fresh) => {
      // Late fees may have just changed the amounts.
      const sum = fresh ? fresh.records.filter((r) => ids.includes(r.id)).reduce((t, r) => t + r.netPay, 0) : total
      void doMarkPaid(ids, sum)
    })
  const exportCsv = async () => {
    try {
      const res = await api.get(`${P}/export`, { params: { month, year }, responseType: 'blob' })
      const url = URL.createObjectURL(res.data as Blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `salaries-${year}-${String(month).padStart(2, '0')}.csv`
      a.click()
      URL.revokeObjectURL(url)
    } catch (e) {
      toast.error(errorText(e, 'Could not download the file'))
    }
  }

  const years = useMemo(() => [-1, 0, 1].map((d) => String(new Date().getFullYear() + d)), [])
  const t = data?.totals
  const processing = records.some((r) => r.status === 'PROCESSING')
  const unpaid = records.filter((r) => r.status === 'PENDING' || r.status === 'FAILED')

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-2">
        <div className="w-36">
          <CustomSelect label={tr('Month')} value={String(month)} onValueChange={(v) => onPeriod(Number(v), year)} items={MONTHS.map((m, i) => ({ label: m, value: String(i + 1) }))} />
        </div>
        <div className="w-24">
          <CustomSelect label={tr('Year')} value={String(year)} onValueChange={(v) => onPeriod(month, Number(v))} items={years.map((y) => ({ label: y, value: y }))} />
        </div>
        <div className="ms-auto flex flex-wrap gap-2">
          {processing && (
            <Button variant="outline" size="sm" className="gap-1.5" disabled={sync.isPending} onClick={() => sync.mutate({ month, year })}>
              <RefreshCw className={cn('size-4', sync.isPending && 'animate-spin')} />{' '}{tr('Check status')}
            </Button>
          )}
          {!!records.length && (
            <Button variant="outline" size="sm" className="gap-1.5" onClick={() => afterLateFees(() => void exportCsv())}>
              <Download className="size-4" />{' '}{tr('Bank file (CSV)')}
            </Button>
          )}
          <Button variant={records.length ? 'outline' : 'default'} size="sm" className="gap-1.5" disabled={generate.isPending} onClick={() => generate.mutate({ month, year })}>
            {generate.isPending ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-4" />} {records.length ? 'Add new staff' : `Run ${MONTHS[month - 1]} payroll`}
          </Button>
          {!!unpaid.length && (
            <Button size="sm" className="gap-1.5" onClick={() => afterLateFees(() => setPaying('ALL'))}>
              <Send className="size-4" />{' '}{tr('Pay salaries')}
            </Button>
          )}
        </div>
      </div>

      {t && records.length > 0 && (
        <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
          <Stat label={tr('Total this month')} value={naira(t.net)} sub={`${t.staff} staff`} />
          <Stat label={tr('Paid')} value={naira(t.paid)} tone="emerald" />
          <Stat label={tr('Unpaid')} value={naira(t.unpaid)} tone="amber" />
          <Stat label={tr('Delayed')} value={naira(t.held)} />
          <Stat label={tr('Payroll wallet')} value={naira(data.walletPay.balance)} sub={<Link to="/dashboard/hr/payroll" search={{ tab: 'wallet' }} className="text-primary hover:underline">{tr('Top up')}</Link>} />
        </div>
      )}

      {data && records.length > 0 && <LateFeesCard data={data} onChoose={() => setLateChoice({})} />}

      {chosen.length > 0 && (
        <div className="sticky top-2 z-10 flex flex-wrap items-center gap-2 rounded-xl border bg-card p-2 shadow-sm">
          <span className="px-2 text-sm font-medium">{tr('{{length}} selected', { length: chosen.length })}</span>
          <Button size="sm" variant="outline" onClick={clear}>{tr('Clear')}</Button>
          <div className="ms-auto flex flex-wrap gap-2">
            {chosen.some((r) => r.status === 'HELD') && <Button size="sm" variant="outline" onClick={() => release.mutate({ ids: chosen.filter((r) => r.status === 'HELD').map((r) => r.id) }, { onSuccess: clear })}>{tr('Release')}</Button>}
            {chosen.some((r) => r.status === 'PENDING' || r.status === 'FAILED') && (
              <>
                <Button size="sm" variant="outline" onClick={() => void doHold(chosen.filter((r) => r.status === 'PENDING' || r.status === 'FAILED').map((r) => r.id))}>{tr('Delay')}</Button>
                <Button size="sm" variant="outline" onClick={() => { const c = chosen.filter((r) => r.status !== 'PAID' && r.status !== 'PROCESSING'); askMarkPaid(c.map((r) => r.id), c.reduce((s, r) => s + r.netPay, 0)) }}>{tr('Mark as paid')}</Button>
                <Button size="sm" onClick={() => { const ids = chosen.filter((r) => r.status === 'PENDING' || r.status === 'FAILED').map((r) => r.id); afterLateFees(() => setPaying(ids)) }}>{tr('Pay selected')}</Button>
              </>
            )}
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="flex justify-center p-10"><Loader2 className="size-6 animate-spin text-primary" /></div>
      ) : !records.length ? (
        <div className="rounded-xl border border-dashed bg-card p-8 text-center">
          <p className="font-medium">{tr('No payroll for {{value}} {{year}} yet', { value: MONTHS[month - 1], year: year })}</p>
          <p className="mt-1 text-sm text-muted-foreground">{tr('“Run payroll” creates each staff member’s pay for the month from the salary on their contract. You can then change, delay or pay each one.')}</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border bg-card">
          <div className="hidden grid-cols-[28px_minmax(0,2fr)_minmax(0,2fr)_110px_100px_120px] gap-3 border-b px-3 py-2 text-xs font-medium text-muted-foreground md:grid">
            <Checkbox checked={chosen.length === records.length ? true : chosen.length ? 'indeterminate' : false} onCheckedChange={(c) => setSelected(c ? new Set(records.map((r) => r.id)) : new Set())} aria-label={tr('Select all')} />
            <span>{tr('Staff')}</span>
            <span>{tr('Salary account')}</span>
            <span className="text-end">{tr('Net pay')}</span>
            <span>{tr('Status')}</span>
            <span />
          </div>
          {records.map((r) => (
            <div key={r.id} className="grid grid-cols-[28px_minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1 border-b px-3 py-2.5 last:border-0 md:grid-cols-[28px_minmax(0,2fr)_minmax(0,2fr)_110px_100px_120px] md:items-center">
              <Checkbox className="mt-0.5 md:mt-0" checked={selected.has(r.id)} onCheckedChange={() => toggle(r.id)} aria-label={tr('Select {{fullname}}', { fullname: r.staff.fullname })} />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{r.staff.fullname}</p>
                {r.note && <p className="truncate text-xs text-muted-foreground">{r.note}</p>}
                {!!r.lateFee?.deducted && <p className="truncate text-xs text-muted-foreground">{tr('Late fees taken: {{value}}', { value: naira(r.lateFee.deducted) })}</p>}
                {r.status === 'HELD' && r.holdReason && <p className="truncate text-xs text-muted-foreground">{tr('Delayed: {{holdReason}}', { holdReason: r.holdReason })}</p>}
                {r.status === 'FAILED' && r.failureReason && <p className="text-xs text-destructive">{r.failureReason}</p>}
                {r.status === 'PROCESSING' && r.failureReason && <p className="text-xs text-muted-foreground">{r.failureReason}</p>}
                {r.status === 'PAID' && <p className="text-xs text-muted-foreground">{r.paidVia === 'WALLET' ? 'Sent from wallet' : 'Paid by the school'} · {day(r.paymentDate)}</p>}
              </div>
              <div className="text-end md:order-none md:text-start">
                <p className="text-sm font-semibold md:hidden">{naira(r.netPay)}</p>
                <span className="md:hidden"><StatusPill status={r.status} /></span>
              </div>
              <div className="col-start-2 col-end-4 min-w-0 text-xs md:col-auto">
                {r.bank ? (
                  <span className="text-muted-foreground">{r.bank.bankName} {r.bank.accountNumber} · {r.bank.accountName}</span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300"><AlertTriangle className="size-3.5" /> {r.bankPending ? 'Account waiting for your approval' : 'No salary account yet'}</span>
                )}
              </div>
              <p className="hidden text-end text-sm font-semibold md:block">{naira(r.netPay)}</p>
              <span className="hidden md:block"><StatusPill status={r.status} /></span>
              <div className="col-start-2 col-end-4 flex justify-end gap-1 md:col-auto">
                {(r.status === 'PENDING' || r.status === 'HELD' || r.status === 'FAILED') && (
                  <Button size="icon" variant="ghost" className="size-8" title={tr('Change this month\'s pay')} onClick={() => setEditing(r)}><Pencil className="size-4" /></Button>
                )}
                {(r.status === 'PENDING' || r.status === 'FAILED') && (
                  <Button size="icon" variant="ghost" className="size-8" title={tr('Delay')} onClick={() => void doHold([r.id])}><Ban className="size-4" /></Button>
                )}
                {r.status === 'HELD' && <Button size="sm" variant="ghost" onClick={() => release.mutate({ ids: [r.id] })}>{tr('Release')}</Button>}
                {(r.status === 'PENDING' || r.status === 'FAILED') && (
                  <Button size="icon" variant="ghost" className="size-8" title={tr('Mark as paid')} onClick={() => askMarkPaid([r.id], r.netPay)}><CheckCircle2 className="size-4" /></Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {lateChoice && data && <LateFeeChoiceDialog data={data} onClose={() => setLateChoice(null)} onDone={lateChoice.then} />}
      {editing && <EditPayDialog record={editing} onClose={() => setEditing(null)} />}
      {paying && data && <PayDialog data={data} ids={paying === 'ALL' ? null : paying} hasPin={!!pin.data?.hasPin} onClose={() => setPaying(null)} onPaid={clear} />}
    </div>
  )
}

function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: React.ReactNode; tone?: 'emerald' | 'amber' }) {
  return (
    <div className="rounded-xl border bg-card p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={cn('mt-0.5 text-base font-semibold', tone === 'emerald' && 'text-emerald-700 dark:text-emerald-300', tone === 'amber' && 'text-amber-700 dark:text-amber-300')}>{value}</p>
      {sub && <div className="text-xs text-muted-foreground">{sub}</div>}
    </div>
  )
}

// --- Pay from the wallet ---

function PayDialog({ data, ids, hasPin, onClose, onPaid }: { data: PayrollMonth; ids: Array<string> | null; hasPin: boolean; onClose: () => void; onPaid: () => void }) {
  const [pin, setPin] = useState('')
  const pay = usePayrollAction<{ started: number }>('post', '/pay')
  const rows = data.records.filter((r) => (r.status === 'PENDING' || r.status === 'FAILED') && (!ids || ids.includes(r.id)))
  const payable = rows.filter((r) => r.bank && r.netPay > 0)
  const fee = (n: number) => (n <= 5000 ? 10 : n <= 50000 ? 25 : 50)
  const salaries = payable.reduce((s, r) => s + r.netPay, 0)
  const fees = payable.reduce((s, r) => s + fee(r.netPay), 0)
  const total = salaries + fees
  const short = total > data.walletPay.balance

  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && !pay.isPending && onClose()}
      title={tr('Pay {{value}} salaries', { value: MONTHS[data.month - 1] })}
      description={tr('Each salary is sent straight to the staff member\'s approved bank account.')}
      footer={
        <div className="flex w-full justify-end gap-2">
          <Button variant="outline" onClick={onClose} disabled={pay.isPending}>{tr('Cancel')}</Button>
          <Button
            disabled={!hasPin || !payable.length || short || pin.length !== 6 || pay.isPending}
            className="gap-1.5"
            onClick={() => pay.mutate({ month: data.month, year: data.year, ids: payable.map((r) => r.id), pin }, { onSuccess: () => { onPaid(); onClose() } })}
          >
            {pay.isPending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}{' '}{tr('Pay {{value}}', { value: naira(total) })}
          </Button>
        </div>
      }
    >
      <div className="space-y-3 text-sm">
        <div className="space-y-1 rounded-xl bg-muted/60 p-3">
          <Row label={tr('Salaries ({{length}} staff)', { length: payable.length })} value={naira(salaries)} />
          <Row label={tr('Bank transfer fees (₦10–₦50 each)')} value={naira(fees)} />
          <Row label={tr('Total from the payroll wallet')} value={naira(total)} strong />
          <Row label={tr('Wallet balance')} value={naira(data.walletPay.balance)} />
        </div>
        {rows.length > payable.length && (
          <p className="flex gap-1.5 text-xs text-amber-700 dark:text-amber-300"><AlertTriangle className="size-3.5 shrink-0" />{' '}{tr('{{value}} staff will be skipped: no approved salary account yet.', { value: rows.length - payable.length })}</p>
        )}
        {short && (
          <p className="flex gap-1.5 text-xs text-destructive"><WalletIcon className="size-3.5 shrink-0" />{' '}{tr('The wallet is {{value}} short.', { value: naira(total - data.walletPay.balance) })}{' '}<Link to="/dashboard/hr/payroll" search={{ tab: 'wallet' }} className="underline" onClick={onClose}>{tr('Top up the wallet')}</Link>{' '}{tr('or pay through your bank and mark as paid.')}</p>
        )}
        {hasPin ? (
          <PinInput label={tr('Payout PIN')} value={pin} onChange={setPin} autoFocus />
        ) : (
          <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs dark:border-amber-500/30 dark:bg-amber-500/10">
            {tr('Paying salaries needs your school’s payout PIN. Set it up in')}{' '}<Link to="/dashboard/settings" search={{ tab: 'billing' }} className="font-medium underline">{tr('Settings → Billing')}</Link>.
          </p>
        )}
      </div>
    </ResponsiveDialog>
  )
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={cn('flex justify-between gap-3', strong && 'border-t pt-1 font-semibold')}>
      <span className={cn(!strong && 'text-muted-foreground')}>{label}</span>
      <span>{value}</span>
    </div>
  )
}

// --- Change one month's pay ---

const lineAmount = (l: PayLine, base: number) => {
  const v = Number(String(l.value).replace(/,/g, '')) || 0
  if (l.type === 'percentage') return (base * v) / 100
  if (l.type === 'per_day') return v * (Number(l.days) || 0)
  return v
}

function EditPayDialog({ record, onClose }: { record: PayRecord; onClose: () => void }) {
  const [base, setBase] = useState(String(record.baseAmount))
  const [allowances, setAllowances] = useState<Array<PayLine>>(record.allowances ?? [])
  const [deductions, setDeductions] = useState<Array<PayLine>>(record.deductions ?? [])
  const [bonuses, setBonuses] = useState<Array<PayLine>>(record.bonuses ?? [])
  const [note, setNote] = useState(record.note ?? '')
  const save = usePayrollAction('patch', (b: { id: string }) => `/${b.id}`, 'Salary updated')

  const b = Number(base.replace(/,/g, '')) || 0
  const sum = (ls: Array<PayLine>) => ls.reduce((s, l) => s + lineAmount(l, b), 0)
  const gross = b + sum(allowances)
  const net = gross - sum(deductions) + sum(bonuses)

  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      className="sm:max-w-2xl"
      title={`${record.staff.fullname}: ${MONTHS[record.month - 1]} ${record.year}`}
      description={tr('Changes apply to this month only. To change the salary for every month, edit the staff member’s contract.')}
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          <p className="text-sm">{tr('Net pay')}{' '}<span className={cn('font-semibold', net < 0 ? 'text-destructive' : 'text-primary')}>{naira(Math.round(net * 100) / 100)}</span></p>
          <div className="flex gap-2">
            <Button variant="outline" onClick={onClose}>{tr('Cancel')}</Button>
            <Button disabled={save.isPending || net < 0} onClick={() => save.mutate({ id: record.id, baseAmount: b, allowances, deductions, bonuses, note }, { onSuccess: onClose })}>{tr('Save')}</Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label>{tr('Base salary (₦)')}</Label>
            <Input inputMode="decimal" value={base} onChange={(e) => /^[\d,]*\.?\d*$/.test(e.target.value) && setBase(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>{tr('Gross pay')}</Label>
            <p className="pt-2 text-sm font-medium">{naira(Math.round(gross * 100) / 100)}</p>
          </div>
        </div>
        <LinesEditor title={tr('Allowances')} lines={allowances} onChange={setAllowances} base={b} />
        <LinesEditor title={tr('Deductions (reduce)')} lines={deductions} onChange={setDeductions} base={b} />
        <LinesEditor title={tr('Bonuses this month (add)')} lines={bonuses} onChange={setBonuses} base={b} />
        <div className="space-y-1.5">
          <Label>{tr('Note to the staff member (optional)')}</Label>
          <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder={tr('e.g. 2 days unpaid leave deducted')} />
        </div>
      </div>
    </ResponsiveDialog>
  )
}

function LinesEditor({ title, lines, onChange, base }: { title: string; lines: Array<PayLine>; onChange: (l: Array<PayLine>) => void; base: number }) {
  const set = (i: number, patch: Partial<PayLine>) => onChange(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)))
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <h4 className="text-sm font-semibold">{title}</h4>
        <Button type="button" variant="ghost" size="sm" className="gap-1" onClick={() => onChange([...lines, { name: '', type: 'fixed', value: '' }])}><Plus className="size-4" />{' '}{tr('Add')}</Button>
      </div>
      {!lines.length && <p className="text-xs text-muted-foreground">{tr('None')}</p>}
      <div className="space-y-2">
        {lines.map((l, i) => (
          <div key={i} className="grid grid-cols-[minmax(0,1fr)_110px_90px_auto] items-end gap-2">
            <Input placeholder={tr('Description')} value={l.name} onChange={(e) => set(i, { name: e.target.value })} />
            <CustomSelect value={l.type} onValueChange={(v) => set(i, { type: v as LineType })} items={[{ label: 'Fixed ₦', value: 'fixed' }, { label: '% of base', value: 'percentage' }, { label: '₦ per day', value: 'per_day' }]} />
            <div className="flex gap-1">
              <Input inputMode="decimal" placeholder="0" value={String(l.value)} onChange={(e) => /^[\d,]*\.?\d*$/.test(e.target.value) && set(i, { value: e.target.value })} />
              {l.type === 'per_day' && <Input className="w-14" inputMode="numeric" placeholder="days" value={String(l.days ?? '')} onChange={(e) => /^\d{0,2}$/.test(e.target.value) && set(i, { days: e.target.value })} />}
            </div>
            <div className="flex items-center gap-1">
              <span className="w-20 text-end text-xs text-muted-foreground">{naira(Math.round(lineAmount(l, base) * 100) / 100)}</span>
              <Button type="button" size="icon" variant="ghost" className="size-8 text-destructive" onClick={() => onChange(lines.filter((_, j) => j !== i))}><Trash2 className="size-4" /></Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
