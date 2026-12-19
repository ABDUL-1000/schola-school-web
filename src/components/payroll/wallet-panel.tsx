import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowDownLeft, ArrowUpRight, CreditCard, Info, Loader2, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ResponsiveDialog } from '@/components/ui/responsive-dialog'
import { api } from '@/lib/api'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'
import { P, day, errorText, naira, useWallet } from './api'

import { tr } from '@/lib/i18n'

/**
 * The payroll wallet: the school tops it up with Paystack, and salaries are
 * sent from it. Every movement is listed.
 */
export function WalletPanel() {
  const { data, isLoading } = useWallet()
  const qc = useQueryClient()
  const [topup, setTopup] = useState(false)
  const checked = useRef(false)

  // Back from Paystack: confirm the top-up.
  useEffect(() => {
    if (checked.current) return
    checked.current = true
    const ref = new URLSearchParams(window.location.search).get('reference')
    if (!ref?.startsWith('PAY-')) return
    api
      .get(`${P}/wallet/verify/${encodeURIComponent(ref)}`)
      .then((r) => {
        const d = r.data.data as { status: string; message: string }
        if (d.status === 'SUCCESSFUL') toast.success(d.message)
        else if (d.status === 'PENDING') toast.info(d.message)
        else toast.error(d.message)
      })
      .catch((e) => toast.error(errorText(e, 'Could not confirm the top-up')))
      .finally(() => {
        void qc.invalidateQueries({ queryKey: ['payroll'] })
        const url = new URL(window.location.href)
        url.searchParams.delete('reference')
        url.searchParams.delete('trxref')
        window.history.replaceState(null, '', url.toString())
      })
  }, [qc])

  if (isLoading || !data) return <div className="flex justify-center p-10"><Loader2 className="size-6 animate-spin text-primary" /></div>

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
      <div className="space-y-3">
        <div className="rounded-2xl border bg-card p-4">
          <p className="text-xs text-muted-foreground">{tr('Payroll wallet balance')}</p>
          <p className="mt-1 text-2xl font-bold">{naira(data.balance)}</p>
          <Button className="mt-3 w-full gap-1.5" onClick={() => setTopup(true)}>
            <CreditCard className="size-4" />{' '}{tr('Top up')}
          </Button>
        </div>
        <div className="space-y-2 rounded-2xl border bg-card p-4 text-xs text-muted-foreground">
          <p className="flex gap-1.5 font-medium text-foreground"><Info className="size-4 shrink-0" />{' '}{tr('How it works')}</p>
          <p>{tr('Top up by card or bank transfer. Paystack’s charge is added at checkout, so the full amount lands in the wallet (₦{{toLocaleString}} costs {{value}}).', { toLocaleString: data.topupExample.amount.toLocaleString('en-NG'), value: naira(data.topupExample.youPay) })}</p>
          <p>{tr('When you pay salaries, each one is sent from the wallet to the staff member’s bank. Paystack charges ₦10 (up to ₦5,000), ₦25 (up to ₦50,000) or ₦50 per transfer.')}</p>
          <p>{tr('If a transfer fails, the money comes straight back to the wallet.')}</p>
          <p>{tr('Prefer your own bank? Download the bank file on the Salaries tab, pay through your bank, then mark the salaries as paid.')}</p>
        </div>
      </div>

      <div className="rounded-2xl border bg-card">
        <p className="border-b px-4 py-3 text-sm font-semibold">{tr('Wallet statement')}</p>
        {!data.entries.length ? (
          <p className="p-6 text-center text-sm text-muted-foreground">{tr('Nothing yet. Top up to start paying salaries from Schola.')}</p>
        ) : (
          data.entries.map((e) => (
            <div key={e.id} className="flex items-center gap-3 border-b px-4 py-2.5 last:border-0">
              <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-full', e.amount >= 0 ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' : 'bg-muted text-muted-foreground')}>
                {e.type === 'TOPUP' ? <ArrowDownLeft className="size-4" /> : e.type === 'REFUND' ? <RotateCcw className="size-4" /> : <ArrowUpRight className="size-4" />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm">{e.description}</p>
                <p className="text-xs text-muted-foreground">
                  {day(e.date)}
                  {e.fee > 0 && tr('· includes {{value}} transfer fee', { value: naira(e.fee) })}
                  {e.status === 'PENDING' && tr('· waiting for payment')}
                </p>
              </div>
              <div className="text-end">
                <p className={cn('text-sm font-semibold', e.amount >= 0 ? 'text-emerald-700 dark:text-emerald-300' : '', e.status === 'PENDING' && 'text-muted-foreground')}>
                  {e.amount >= 0 ? '+' : '−'}
                  {naira(Math.abs(e.amount))}
                </p>
                {e.balanceAfter !== null && e.status === 'SUCCESSFUL' && <p className="text-xs text-muted-foreground">{naira(e.balanceAfter)}</p>}
              </div>
            </div>
          ))
        )}
      </div>
      {topup && <TopupDialog min={data.limits.min} max={data.limits.max} onClose={() => setTopup(false)} />}
    </div>
  )
}

function TopupDialog({ min, max, onClose }: { min: number; max: number; onClose: () => void }) {
  const [amount, setAmount] = useState('')
  const [quote, setQuote] = useState<{ charge: number; total: number } | null>(null)
  const [busy, setBusy] = useState(false)
  const n = Number(amount.replace(/,/g, '')) || 0
  const valid = n >= min && n <= max

  useEffect(() => {
    setQuote(null)
    if (!valid) return
    const t = setTimeout(() => {
      api.get(`${P}/wallet/quote`, { params: { amount: n } }).then((r) => setQuote(r.data.data as { charge: number; total: number })).catch(() => setQuote(null))
    }, 300)
    return () => clearTimeout(t)
  }, [n, valid])

  const start = async () => {
    setBusy(true)
    try {
      const callbackUrl = `${window.location.origin}/dashboard/hr/payroll?tab=wallet`
      const r = await api.post(`${P}/wallet/topup`, { amount: n, callbackUrl })
      window.location.href = (r.data.data as { authorizationUrl: string }).authorizationUrl
    } catch (e) {
      toast.error(errorText(e, 'Could not start the payment'))
      setBusy(false)
    }
  }

  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && !busy && onClose()}
      title={tr('Top up the payroll wallet')}
      description={tr('Pay with card or bank transfer through Paystack.')}
      footer={
        <div className="flex w-full justify-end gap-2">
          <Button variant="outline" onClick={onClose} disabled={busy}>{tr('Cancel')}</Button>
          <Button disabled={!valid || !quote || busy} className="gap-1.5" onClick={() => void start()}>
            {busy && <Loader2 className="size-4 animate-spin" />} {quote ? `Pay ${naira(quote.total)}` : 'Continue'}
          </Button>
        </div>
      }
    >
      <div className="space-y-3">
        <div className="space-y-1.5">
          <Label>{tr('Amount to add (₦)')}</Label>
          <Input
            inputMode="numeric"
            autoFocus
            value={amount}
            onChange={(e) => {
              const raw = e.target.value.replace(/,/g, '')
              if (/^\d*$/.test(raw)) setAmount(raw ? Number(raw).toLocaleString('en-NG') : '')
            }}
            placeholder="e.g. 1,500,000"
          />
          {n > 0 && !valid && <p className="text-xs text-destructive">{tr('Between {{value}} and {{value2}}.', { value: naira(min), value2: naira(max) })}</p>}
        </div>
        {quote && (
          <div className="space-y-1 rounded-xl bg-muted/60 p-3 text-sm">
            <div className="flex justify-between"><span className="text-muted-foreground">{tr('Added to the wallet')}</span><span>{naira(n)}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">{tr('Paystack charge')}</span><span>{naira(quote.charge)}</span></div>
            <div className="flex justify-between border-t pt-1 font-semibold"><span>{tr('You pay')}</span><span>{naira(quote.total)}</span></div>
          </div>
        )}
      </div>
    </ResponsiveDialog>
  )
}
