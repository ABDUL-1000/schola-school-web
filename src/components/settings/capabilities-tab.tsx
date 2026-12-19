import { Link } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { Check, Gift, Loader2, Lock, RefreshCw, Sparkles, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { planKeys, usePlanQuery, type ModuleKey, type PlanFeature, type PlanResource, type SchoolPlan } from '@/hooks/queries/plan.queries'

import { tr } from '@/lib/i18n'

const RESOURCES: Array<{ key: PlanResource; label: string }> = [
  { key: 'students', label: 'Students' },
  { key: 'staff', label: 'Staff' },
  { key: 'branches', label: 'Branches' },
  { key: 'cbtExams', label: 'CBT exams' },
]

/** Plan switches that aren't whole modules. */
const FEATURES: Array<{ key: PlanFeature; label: string }> = [
  { key: 'cleanReportCards', label: 'Report cards without the Schola watermark' },
  { key: 'publishResults', label: 'Publish results to students and parents' },
  { key: 'printAllReportCards', label: 'Print every report card in a class at once' },
  { key: 'reportCardDesign', label: 'Design your own report card' },
  { key: 'multiBranch', label: 'More than one branch' },
  { key: 'aiTools', label: 'AI tools (lesson notes, question generator, AI tutor)' },
  { key: 'unlimitedCbt', label: 'Unlimited CBT exams' },
]

const fmt = (d: string | null) => (d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '')

/**
 * What the school can and can't do on its current plan. Reads the live plan,
 * so it changes as soon as the school upgrades or Schola changes its plan.
 */
export function CapabilitiesTab() {
  const { data: plan, isLoading, isFetching, dataUpdatedAt } = usePlanQuery({ refetchInterval: 60_000 })
  const qc = useQueryClient()

  if (isLoading) {
    return (
      <div className="flex justify-center p-16">
        <Loader2 className="size-8 animate-spin text-primary" />
      </div>
    )
  }
  if (!plan) return <p className="p-8 text-center text-sm text-muted-foreground">{tr('Couldn\'t load your plan.')}</p>

  const label = (k: string) => plan.catalog.find((m) => m.key === k)?.label ?? k
  const cheapestWith = (m: ModuleKey) =>
    plan.plans.filter((p) => !p.free && p.modules.includes(m)).sort((a, b) => a.pricePerStudent - b.pricePerStudent).at(0)
  const removed = plan.removed ?? []
  const on = plan.catalog.filter((m) => plan.modules.includes(m.key))
  const off = plan.catalog.filter((m) => !plan.modules.includes(m.key))

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <Summary plan={plan} />

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">{tr('Limits')}</CardTitle>
          <CardDescription>{tr('How much you can add on this plan, and how much you\'ve used.')}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {RESOURCES.map(({ key, label: name }) => {
              const used = plan.usage[key]
              const limit = plan.limits[key]
              const over = limit !== null && used > limit
              return (
                <div key={key} className="rounded-lg border p-3">
                  <div className="text-xs text-muted-foreground">{name}</div>
                  <div className="mt-1 text-lg font-semibold tabular-nums">
                    {used}
                    <span className="text-sm font-normal text-muted-foreground"> / {limit === null ? 'unlimited' : limit}</span>
                  </div>
                  {over && <p className="mt-1 text-[11px] text-destructive">{tr('Over the limit: you can\'t add more.')}</p>}
                  {!over && limit !== null && used >= limit && <p className="mt-1 text-[11px] text-amber-600">{tr('Limit reached.')}</p>}
                </div>
              )
            })}
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Check className="size-4 text-green-600" />{' '}{tr('What you can use ({{length}})', { length: on.length })}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2.5">
              {on.map((m) => (
                <li key={m.key} className="flex items-start gap-2.5">
                  <Check className="mt-0.5 size-4 shrink-0 text-green-600" />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 text-sm font-medium">
                      {m.label}
                      {plan.extras.includes(m.key) && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                          <Gift className="size-3" />{' '}{tr('Added by Schola')}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">{m.description}</p>
                  </div>
                </li>
              ))}
              {on.length === 0 && <li className="text-sm text-muted-foreground">{tr('Nothing yet.')}</li>}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Lock className="size-4 text-muted-foreground" />{' '}{tr('Not on your plan ({{length}})', { length: off.length })}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {off.length === 0 ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Sparkles className="size-4 text-primary" />{' '}{tr('You have every part of Schola.')}
              </p>
            ) : (
              <ul className="space-y-2.5">
                {off.map((m) => {
                  const needed = cheapestWith(m.key)
                  return (
                    <li key={m.key} className="flex items-start gap-2.5">
                      <Lock className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-muted-foreground">{m.label}</div>
                        <p className="text-xs text-muted-foreground">
                          {removed.includes(m.key)
                            ? 'Switched off for your school by Schola. Contact Schola to switch it back on.'
                            : needed
                              ? `Comes with the ${needed.name} plan.`
                              : 'Contact Schola to add it.'}
                        </p>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">{tr('Plan features')}</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="grid gap-2 sm:grid-cols-2">
            {FEATURES.map((f) => {
              const yes = plan.features[f.key]
              return (
                <li key={f.key} className="flex items-start gap-2 text-sm">
                  {yes ? <Check className="mt-0.5 size-4 shrink-0 text-green-600" /> : <X className="mt-0.5 size-4 shrink-0 text-muted-foreground" />}
                  <span className={cn(!yes && 'text-muted-foreground')}>{f.label}</span>
                </li>
              )
            })}
          </ul>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>
          {tr('Updated {{toLocaleTimeString}}. This page changes by itself when your plan does.', { toLocaleTimeString: new Date(dataUpdatedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) })}
          {removed.length > 0 && tr('Switched off by Schola: {{join}}.', { join: removed.map(label).join(', ') })}
        </span>
        <Button variant="ghost" size="sm" className="gap-1.5" disabled={isFetching} onClick={() => void qc.invalidateQueries({ queryKey: planKeys.all })}>
          <RefreshCw className={cn('size-3.5', isFetching && 'animate-spin')} />{' '}{tr('Refresh')}
        </Button>
      </div>
    </div>
  )
}

function Summary({ plan }: { plan: SchoolPlan }) {
  return (
    <Card>
      <CardHeader className="pb-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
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
                {plan.state === 'TRIAL' ? 'Free trial' : plan.state === 'PAID' ? 'Active' : 'Free'}
              </span>
            </CardTitle>
            <CardDescription className="mt-1">
              {plan.state === 'TRIAL' && `Everything is unlocked until ${fmt(plan.endsAt)} (${plan.daysLeft} day${plan.daysLeft === 1 ? '' : 's'} left).`}
              {plan.state === 'PAID' &&
                (plan.endsAt ? `Active until ${fmt(plan.endsAt)} (${plan.daysLeft} day${plan.daysLeft === 1 ? '' : 's'} left). After that you move to the Free plan.` : tr('Active.'))}
              {plan.state === 'FREE' && tr('You are on the Free plan. Choose a plan to unlock more.')}
            </CardDescription>
          </div>
          <Button asChild size="sm">
            <Link to="/dashboard/plan">{plan.state === 'PAID' ? 'Change or renew plan' : 'See plans'}</Link>
          </Button>
        </div>
      </CardHeader>
    </Card>
  )
}
