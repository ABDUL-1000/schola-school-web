import { useEffect, useRef, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, CreditCard, Gift, Loader2, Mail, MessageCircle, Minus } from 'lucide-react'
import { cn } from '@/lib/utils'
import { api } from '@/lib/api'
import { toast } from '@/lib/toast'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { planKeys, usePlanQuery } from '@/hooks/queries/plan.queries'
import type { PlanChoice, PlanResource, SchoolPlan } from '@/hooks/queries/plan.queries'

import { tr } from '@/lib/i18n'

export const Route = createFileRoute('/_authenticated/dashboard/plan')({
  component: PlanRoute,
})

const RESOURCES: Array<{ key: PlanResource; label: string }> = [
  { key: 'students', label: 'Students' },
  { key: 'staff', label: 'Staff' },
  { key: 'branches', label: 'Branches' },
  { key: 'cbtExams', label: 'CBT exams' },
]

const naira = (n: number) => `₦${n.toLocaleString('en-NG', { maximumFractionDigits: 0 })}`
const fmt = (d: string | null) => (d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '')
const errorText = (e: unknown, fallback: string) => {
  const err = e as { response?: { data?: { message?: string } }; message?: string } | null
  return err?.response?.data?.message || err?.message || fallback
}
const limitLine = (n: number | null, one: string, many: string) => (n === null ? `Unlimited ${many}` : n === 0 ? `No ${many}` : `Up to ${n} ${n === 1 ? one : many}`)

function PlanRoute() {
  const { data: plan, isLoading } = usePlanQuery()
  const qc = useQueryClient()
  const [choosing, setChoosing] = useState<PlanChoice | null>(null)

  // Back from Paystack: confirm the payment, then show the new plan.
  const checked = useRef(false)
  useEffect(() => {
    if (checked.current) return
    checked.current = true
    const ref = new URLSearchParams(window.location.search).get('reference')
    if (!ref?.startsWith('SUB-')) return
    api
      .get(`/school/billing/subscription/verify/${encodeURIComponent(ref)}`)
      .then((r) => {
        const d = r.data.data as { status: string; message: string }
        if (d.status === 'SUCCESSFUL') toast.success(d.message)
        else toast.error(d.message)
      })
      .catch((e) => toast.error(errorText(e, 'Could not confirm the payment')))
      .finally(() => {
        void qc.invalidateQueries({ queryKey: planKeys.all })
        void qc.invalidateQueries({ queryKey: ['billing'] })
        window.history.replaceState(null, '', window.location.pathname)
      })
  }, [qc])

  if (isLoading || !plan) {
    return (
      <div className="flex justify-center p-16">
        <Loader2 className="size-8 animate-spin text-primary" />
      </div>
    )
  }

  const whatsapp = plan.contact.whatsapp
    ? `https://wa.me/${plan.contact.whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent('Hello Schola, I have a question about our school plan.')}`
    : null
  const label = (k: string) => plan.catalog.find((m) => m.key === k)?.label ?? k

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 pb-16 animate-in fade-in duration-500">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{tr('Plan & Upgrade')}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{tr('Pick the plan that fits your school. You only pay for what you use, per student, per term.')}</p>
      </div>

      <CurrentPlan plan={plan} label={label} />

      <div>
        <h2 className="mb-1 text-lg font-semibold">{tr('Choose a plan')}</h2>
        <p className="mb-4 text-sm text-muted-foreground">
          {tr('Every plan includes students, staff, classes, attendance, score entry, fees and the parent app. Prices below are for your {{students}} active students.', { students: plan.usage.students })}
        </p>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {plan.plans.map((p) => (
            <PlanCard key={p.id} p={p} plan={plan} label={label} onChoose={() => setChoosing(p)} />
          ))}
        </div>
      </div>

      <Card>
        <CardContent className="flex flex-col items-start gap-4 pt-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="font-semibold">{tr('Prefer bank transfer, or need something different?')}</div>
            <p className="text-sm text-muted-foreground">{tr('Talk to the Schola team. We can set up your plan the same day.')}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {whatsapp && (
              <Button asChild className="gap-1.5">
                <a href={whatsapp} target="_blank" rel="noreferrer">
                  <MessageCircle className="size-4" />{' '}{tr('Chat on WhatsApp')}
                </a>
              </Button>
            )}
            <Button asChild variant={whatsapp ? 'outline' : 'default'} className="gap-1.5">
              <a href={`mailto:${plan.contact.email}?subject=${encodeURIComponent('Our Schola plan')}`}>
                <Mail className="size-4" /> {plan.contact.email}
              </a>
            </Button>
          </div>
        </CardContent>
      </Card>

      {choosing && <PayDialog choice={choosing} onClose={() => setChoosing(null)} />}
    </div>
  )
}

function CurrentPlan({ plan, label }: { plan: SchoolPlan; label: (k: string) => string }) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex flex-wrap items-center gap-2 text-lg">
          {plan.label}
          <span
            className={cn(
              'rounded-full px-2 py-0.5 text-xs font-medium',
              plan.state === 'TRIAL' && 'bg-primary/10 text-primary',
              plan.state === 'PAID' && 'bg-green-500/15 text-green-700 dark:text-green-400',
              plan.state === 'FREE' && 'bg-amber-500/15 text-amber-700 dark:text-amber-400',
            )}
          >
            {plan.state === 'TRIAL' ? 'Everything unlocked' : plan.state === 'PAID' ? 'Paid' : 'Limited'}
          </span>
        </CardTitle>
        <CardDescription>
          {plan.state === 'TRIAL' &&
            `Your free trial ends on ${fmt(plan.endsAt)} (${plan.daysLeft} day${plan.daysLeft === 1 ? '' : 's'} left). Choose a plan before then, or you'll move to Free. Nothing you've added is removed.`}
          {plan.state === 'PAID' &&
            (plan.endsAt ? tr('Paid until {{value}}.', { value: fmt(plan.endsAt) }) : tr('Thank you for using Schola.')) +
              (plan.bill ? tr('Your term bill: {{value}}.', { value: naira(plan.bill.total) }) : '')}
          {plan.state === 'FREE' &&
            tr('Everyone you\'ve added keeps working, and what you made before stays readable. Choose a plan to unlock more.')}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {RESOURCES.map(({ key, label: name }) => {
            const used = plan.usage[key]
            const limit = plan.limits[key]
            const pct = limit ? Math.min(100, Math.round((used / limit) * 100)) : 0
            const over = limit !== null && used > limit
            return (
              <div key={key} className="rounded-lg border p-3">
                <div className="text-xs text-muted-foreground">{name}</div>
                <div className="mt-1 text-xl font-semibold tabular-nums">
                  {used}
                  <span className="text-sm font-normal text-muted-foreground"> / {limit === null ? 'unlimited' : limit}</span>
                </div>
                {limit !== null && limit > 0 && (
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
                    <div className={cn('h-full rounded-full', over ? 'bg-destructive' : pct >= 80 ? 'bg-amber-500' : 'bg-primary')} style={{ width: `${over ? 100 : pct}%` }} />
                  </div>
                )}
                {over && <p className="mt-1.5 text-[11px] text-destructive">{tr('Over the limit: you can\'t add more until you upgrade.')}</p>}
              </div>
            )
          })}
        </div>
        {!!plan.removed?.length && (
          <p className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">
            {tr('Switched off for your school by Schola: {{join}}. Contact Schola to switch them back on.', { join: plan.removed.map(label).join(', ') })}
          </p>
        )}
        {plan.extras.length > 0 && (
          <p className="flex items-center gap-2 rounded-lg bg-primary/5 px-3 py-2 text-sm">
            <Gift className="size-4 text-primary" />{' '}{tr('Also switched on for your school by Schola: {{join}}.', { join: plan.extras.map(label).join(', ') })}
          </p>
        )}
      </CardContent>
    </Card>
  )
}

function PlanCard({ p, plan, label, onChoose }: { p: PlanChoice; plan: SchoolPlan; label: (k: string) => string; onChoose: () => void }) {
  const paidUp = plan.state === 'PAID' && !!plan.endsAt && new Date(plan.endsAt) > new Date()
  const currentBill = plan.bill?.total ?? 0
  const cheaper = paidUp && !p.current && p.bill && p.bill.total < currentBill
  const note = p.bill
    ? p.bill.flatFee
      ? 'Your agreed flat fee.'
      : p.bill.capped
        ? `You pay for ${p.bill.cap} of your ${p.bill.activeStudents} students.`
        : p.bill.floorApplied
          ? `Minimum of ${p.bill.billedStudents} students.`
          : `${p.bill.billedStudents} students × ${naira(p.bill.rate)}${p.bill.agreed ? ' (your agreed price)' : ''}`
    : null

  return (
    <Card className={cn('flex flex-col', p.current && 'border-primary ring-1 ring-primary')}>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center justify-between gap-2 text-lg">
          {p.name}
          {p.current && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">{tr('Current')}</span>}
        </CardTitle>
        {p.tagline && <CardDescription>{p.tagline}</CardDescription>}
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-4">
        <div>
          <div className="text-2xl font-bold tabular-nums">
            {p.free ? 'Free' : naira(p.pricePerStudent)}
            {!p.free && <span className="text-sm font-normal text-muted-foreground">{' '}{tr('/ student / term')}</span>}
          </div>
          {p.bill && (
            <div className="mt-1 text-sm">
              <span className="font-semibold">{naira(p.bill.total)}</span>{' '}{tr('a term for your school')}
              <span className="block text-xs text-muted-foreground">{note}</span>
            </div>
          )}
          {!p.free && p.billedStudentCap > 0 && (
            <div className="mt-1 text-xs text-muted-foreground">{tr('Never more than {{value}} a term, however many students you have.', { value: naira(p.billedStudentCap * p.pricePerStudent) })}</div>
          )}
        </div>
        <ul className="space-y-1 text-sm text-muted-foreground">
          <li>{limitLine(p.limits.students, 'student', 'students')}</li>
          <li>{limitLine(p.limits.staff, 'staff member', 'staff')}</li>
          <li>{limitLine(p.limits.branches, 'branch', 'branches')}</li>
        </ul>
        <ul className="flex-1 space-y-1.5 text-sm">
          {plan.catalog.map((m) => {
            const on = p.modules.includes(m.key)
            return (
              <li key={m.key} className={cn('flex items-start gap-2', !on && 'text-muted-foreground/60')} title={m.description}>
                {on ? <Check className="mt-0.5 size-4 shrink-0 text-green-600" /> : <Minus className="mt-0.5 size-4 shrink-0" />}
                {label(m.key)}
              </li>
            )
          })}
        </ul>
        {!p.free && (
          <div>
            <Button className="w-full gap-1.5" variant={p.current ? 'outline' : 'default'} onClick={onChoose} disabled={!!cheaper}>
              <CreditCard className="size-4" /> {p.current ? 'Renew' : `Choose ${p.name}`}
            </Button>
            {cheaper && <p className="mt-1.5 text-center text-xs text-muted-foreground">{tr('Available when your current plan ends on {{value}}.', { value: fmt(plan.endsAt) })}</p>}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

interface Quote {
  plan: { id: string; name: string }
  amount: number
  credit: number
  startsNow: boolean
  startsOn: string
  endsOn: string
  coversTerm: { name: string; session: string } | null
  bill: { billedStudents: number; activeStudents: number; rate: number; total: number; capped: boolean }
}

function PayDialog({ choice, onClose }: { choice: PlanChoice; onClose: () => void }) {
  const { data: q, isLoading, error } = useQuery({
    queryKey: ['plan-quote', choice.id],
    queryFn: async () => (await api.get('/school/billing/subscription/quote', { params: { planId: choice.id } })).data.data as Quote,
    retry: false,
  })
  const pay = useMutation({
    mutationFn: async () =>
      (await api.post('/school/billing/subscription/pay', { planId: choice.id, callbackUrl: `${window.location.origin}/dashboard/plan` })).data.data as { authorizationUrl: string },
    onSuccess: (r) => {
      window.location.href = r.authorizationUrl
    },
    onError: (e) => toast.error(errorText(e, 'Could not start the payment')),
  })

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{choice.current ? `Renew ${choice.name}` : `Switch to ${choice.name}`}</DialogTitle>
          <DialogDescription>{tr('One term, paid online with Paystack. Your plan switches as soon as the payment is confirmed.')}</DialogDescription>
        </DialogHeader>
        {isLoading ? (
          <div className="flex justify-center py-6">
            <Loader2 className="size-6 animate-spin text-muted-foreground" />
          </div>
        ) : error || !q ? (
          <p className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{errorText(error, "Couldn't price this plan")}</p>
        ) : (
          <div className="space-y-2 rounded-lg bg-muted/40 p-4 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">
                {tr('{{billedStudents}} students × {{value}}', { billedStudents: q.bill.billedStudents, value: naira(q.bill.rate) })}
              </span>
              <span className="tabular-nums">{naira(q.bill.total)}</span>
            </div>
            {q.credit > 0 && (
              <div className="flex justify-between text-green-700 dark:text-green-400">
                <span>{tr('Unused days of your current plan')}</span>
                <span className="tabular-nums">−{naira(q.credit)}</span>
              </div>
            )}
            <div className="flex justify-between border-t pt-2 text-base font-semibold">
              <span>{tr('To pay now')}</span>
              <span className="tabular-nums">{naira(q.amount)}</span>
            </div>
            <p className="text-xs text-muted-foreground">
              {q.startsNow ? `${q.plan.name} starts as soon as you pay` : `This starts when your current plan ends (${fmt(q.startsOn)})`}
              {q.coversTerm
                ? ` and covers ${q.coversTerm.name}, ${q.coversTerm.session}, until ${fmt(q.endsOn)}.`
                : ` and runs until ${fmt(q.endsOn)}. Add your term dates under Sessions so payments follow your terms.`}
            </p>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {tr('Cancel')}
          </Button>
          <Button onClick={() => pay.mutate()} disabled={!q || pay.isPending} className="gap-1.5">
            {pay.isPending ? <Loader2 className="size-4 animate-spin" /> : <CreditCard className="size-4" />}
            {tr('Pay {{value}}', { value: q ? naira(q.amount) : '' })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
