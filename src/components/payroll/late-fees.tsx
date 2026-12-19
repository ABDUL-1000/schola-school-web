import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { AlarmClock, ChevronDown, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ResponsiveDialog } from '@/components/ui/responsive-dialog'
import { cn } from '@/lib/utils'
import { MONTHS, naira, usePayrollAction } from './api'
import type { PayrollMonth } from './api'

import { tr } from '@/lib/i18n'

/**
 * Staff late-arrival fees for the month. The school chooses each month whether
 * they're taken from salaries; salaries can't be paid until it has chosen.
 */
export function LateFeesCard({ data, onChoose }: { data: PayrollMonth; onChoose: () => void }) {
  const lf = data.lateFees
  const [open, setOpen] = useState(false)
  const update = useLateFeeChoice()
  if (!lf || (lf.total === 0 && lf.decision === null)) return null
  const late = data.records.filter((r) => (r.lateFee?.amount ?? 0) > 0)
  const month = MONTHS[data.month - 1]

  return (
    <div className={cn('rounded-xl border p-3 text-sm', lf.needsDecision ? 'border-amber-500/40 bg-amber-50 dark:bg-amber-500/10' : 'bg-card')}>
      <div className="flex flex-wrap items-start gap-3">
        <AlarmClock className={cn('mt-0.5 size-4 shrink-0', lf.needsDecision ? 'text-amber-600' : 'text-muted-foreground')} />
        <div className="min-w-0 flex-1 space-y-0.5">
          <p className="font-medium">
            {lf.total > 0 ? `Late fees for ${month}: ${naira(lf.total)} (${lf.staff} staff)` : `No late fees for ${month}`}
          </p>
          <p className="text-xs text-muted-foreground">
            {lf.needsDecision
              ? 'Choose whether to take these from salaries. You can’t pay this month’s salaries until you do.'
              : lf.decision === 'DEDUCT'
                ? `Taken from salaries: ${naira(lf.deducted)}. Staff see it on their payslip as “Lateness”.`
                : 'Not taken from salaries this month.'}
          </p>
          {lf.outOfDate && <p className="text-xs text-amber-700 dark:text-amber-300">{tr('Staff have been late again since. Update to take the new total.')}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {lf.outOfDate && (
            <Button size="sm" variant="outline" disabled={update.isPending} onClick={() => update.mutate({ month: data.month, year: data.year, deduct: true })}>
              {update.isPending && <Loader2 className="size-4 animate-spin" />}{' '}{tr('Update amounts')}
            </Button>
          )}
          <Button size="sm" variant={lf.needsDecision ? 'default' : 'outline'} onClick={onChoose}>
            {lf.needsDecision ? 'Choose' : 'Change'}
          </Button>
        </div>
      </div>
      {late.length > 0 && (
        <div className="mt-2 ps-7">
          <button type="button" className="inline-flex items-center gap-1 text-xs text-primary hover:underline" onClick={() => setOpen((o) => !o)}>
            <ChevronDown className={cn('size-3.5 transition-transform', open && 'rotate-180')} />{' '}{tr('{{value}} who was late', { value: open ? tr('Hide') : tr('See') })}
          </button>
          {open && (
            <ul className="mt-2 divide-y rounded-lg border bg-card text-xs">
              {late.map((r) => (
                <li key={r.id} className="flex items-center gap-3 px-3 py-1.5">
                  <span className="min-w-0 flex-1 truncate">{r.staff.fullname}</span>
                  <span className="text-muted-foreground">{tr('{{days}} late day{{value}}', { days: r.lateFee!.days, value: r.lateFee!.days === 1 ? '' : 's' })}</span>
                  <span className="w-20 text-end font-medium">{naira(r.lateFee!.amount)}</span>
                  <span className="w-24 text-end text-muted-foreground">{r.lateFee!.deducted > 0 ? `${naira(r.lateFee!.deducted)} taken` : r.status === 'PAID' || r.status === 'PROCESSING' ? 'Already paid' : '—'}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}

export function useLateFeeChoice() {
  const qc = useQueryClient()
  const action = usePayrollAction<PayrollMonth>('post', '/late-fees')
  return {
    ...action,
    // Show the new amounts straight away (the reply is the month's payroll).
    mutate: (body: { month: number; year: number; deduct: boolean }, opts?: { onSuccess?: (fresh: PayrollMonth) => void }) =>
      action.mutate(body, {
        onSuccess: (r) => {
          qc.setQueryData(['payroll', 'month', body.month, body.year], r.data)
          opts?.onSuccess?.(r.data)
        },
      }),
  }
}

/** Ask the school: take this month's late fees from salaries, or not. Then carry on (e.g. to paying). */
export function LateFeeChoiceDialog({ data, onClose, onDone }: { data: PayrollMonth; onClose: () => void; onDone?: (fresh: PayrollMonth) => void }) {
  const choose = useLateFeeChoice()
  const lf = data.lateFees
  const [pick, setPick] = useState<boolean | null>(null)
  if (!lf) return null
  const month = `${MONTHS[data.month - 1]} ${data.year}`
  const unpaidLate = data.records.filter((r) => (r.lateFee?.amount ?? 0) > 0 && r.status !== 'PAID' && r.status !== 'PROCESSING')
  const decide = (deduct: boolean) => {
    setPick(deduct)
    choose.mutate({ month: data.month, year: data.year, deduct }, { onSuccess: (fresh) => { onClose(); onDone?.(fresh) } })
  }

  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && !choose.isPending && onClose()}
      title={tr('Take late fees from salaries?')}
      description={tr('For {{month}}. This applies to every staff member’s unpaid salary this month.', { month: month })}
      footer={
        <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" disabled={choose.isPending} onClick={() => decide(false)}>
            {choose.isPending && pick === false && <Loader2 className="size-4 animate-spin" />}{' '}{tr('Don’t deduct')}
          </Button>
          <Button disabled={choose.isPending} onClick={() => decide(true)}>
            {choose.isPending && pick === true && <Loader2 className="size-4 animate-spin" />}{' '}{tr('Deduct {{value}}', { value: naira(lf.total) })}
          </Button>
        </div>
      }
    >
      <div className="space-y-3 text-sm">
        <p>
          {tr('{{staff}} staff were late this month, with', { staff: lf.staff })}{' '}<strong>{naira(lf.total)}</strong>{' '}{tr('in late fees in total{{value}}.', { value: unpaidLate.length < lf.staff ? tr('({{value}} of them are already paid, so they won’t change)', { value: lf.staff - unpaidLate.length }) : '' })}
        </p>
        <ul className="space-y-1 text-muted-foreground">
          <li><strong className="text-foreground">{tr('Deduct:')}</strong>{' '}{tr('each staff member’s late fees are taken from their pay, shown on their payslip as “Lateness”. It never takes more than their pay.')}</li>
          <li><strong className="text-foreground">{tr('Don’t deduct:')}</strong>{' '}{tr('salaries are paid in full. The late days stay on their attendance record.')}</li>
        </ul>
        <p className="text-xs text-muted-foreground">{tr('You can change this until the salaries are paid.')}</p>
      </div>
    </ResponsiveDialog>
  )
}
