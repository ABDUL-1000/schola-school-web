import { useEffect, useRef, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, CreditCard, Loader2, Sparkles } from 'lucide-react'
import { cn } from '@/lib/utils'
import { api } from '@/lib/api'
import { toast } from '@/lib/toast'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { tr } from '@/lib/i18n'

export const Route = createFileRoute('/_authenticated/dashboard/ai-teachers')({
  component: AiTeachersRoute,
})

/** The school's AI for Teachers: monthly AI packs its teachers share. */

interface Pack {
  key: string
  name: string
  price: number
  uses: number
}

interface Purchase {
  id: string
  reference: string
  forTeacher: boolean
  pack: string
  uses: number
  usesLeft: number
  amount: number
  method: string
  status: 'PENDING' | 'SUCCESSFUL' | 'REJECTED'
  startsAt: string | null
  endsAt: string | null
  active: boolean
  by: string | null
  date: string
}

interface Summary {
  packs: Array<Pack>
  teacherPack: Pack | null
  days: number
  scanUses: number
  free: { included: boolean; planLabel: string; perDay: number; perTeacherPerDay: number }
  paused: boolean
  left: number
  endsAt: string | null
  total: number
  dailyCap: number | null
  active: Array<Purchase>
  teachers: Array<{ staffId: string; name: string; free: number; school: number; own: number; calls: number }>
  byKind: Record<string, number>
  history: Array<Purchase>
}

const naira = (n: number) => `₦${n.toLocaleString('en-NG', { maximumFractionDigits: 0 })}`
const fmt = (d: string | null) => (d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '')
const errorText = (e: unknown, fallback: string) => {
  const err = e as { response?: { data?: { message?: string } }; message?: string } | null
  return err?.response?.data?.message || err?.message || fallback
}
const METHOD: Record<string, string> = { PAYSTACK: 'Paystack', OFFLINE_BANK_TRANSFER: 'Bank transfer', MANUAL_CASH: 'Cash', MANUAL_WIRE: 'Transfer' }
const KIND: Record<string, string> = { QUESTIONS: 'Questions', SCAN: 'Scans', LESSON_NOTE: 'Lesson notes', SCHEME: 'Schemes of work' }

function AiTeachersRoute() {
  const qc = useQueryClient()
  const { data, isLoading } = useQuery({
    queryKey: ['billing', 'ai'],
    queryFn: async () => (await api.get('/school/billing/ai')).data.data as Summary,
  })
  const [picked, setPicked] = useState<string | null>(null)
  const pay = useMutation({
    mutationFn: async (packKey: string) =>
      (await api.post('/school/billing/ai/pay', { packKey, callbackUrl: window.location.href.split('?')[0] })).data.data as { authorizationUrl: string },
    onSuccess: (r) => {
      window.location.href = r.authorizationUrl
    },
    onError: (e) => toast.error(errorText(e, 'Could not start the payment')),
  })

  // Back from Paystack: confirm the payment.
  const checked = useRef(false)
  useEffect(() => {
    if (checked.current) return
    checked.current = true
    const ref = new URLSearchParams(window.location.search).get('reference')
    if (!ref?.startsWith('AIP-')) return
    api
      .get(`/school/billing/ai/verify/${encodeURIComponent(ref)}`)
      .then((r) => {
        const d = r.data.data as { status: string; message: string }
        if (d.status === 'SUCCESSFUL') toast.success(d.message)
        else if (d.status === 'PENDING') toast.info(d.message)
        else toast.error(d.message)
      })
      .catch((e) => toast.error(errorText(e, 'Could not confirm the payment')))
      .finally(() => {
        void qc.invalidateQueries({ queryKey: ['billing', 'ai'] })
        window.history.replaceState(null, '', window.location.pathname)
      })
  }, [qc])

  if (isLoading || !data) {
    return (
      <div className="flex justify-center p-16">
        <Loader2 className="size-8 animate-spin text-primary" />
      </div>
    )
  }

  const used = Math.max(0, data.total - data.left)
  const choice = picked ?? (data.packs.at(1) ?? data.packs.at(0))?.key
  const kinds = Object.entries(data.byKind)
  const kindTotal = kinds.reduce((n, [, v]) => n + v, 0)

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 pb-16 animate-in fade-in duration-500">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
          <Sparkles className="size-6 text-primary" /> {tr('AI for Teachers')}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {tr('Teachers generate exam questions, scan old papers into editable questions and draft lesson notes with AI. Buy a monthly pack of AI uses that all your teachers share.')}
        </p>
      </div>

      {data.free.included && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
          {tr('Your plan ({{plan}}) includes free AI: {{perDay}} uses a day for the school, {{perTeacher}} per teacher. A pack adds more on top.', {
            plan: data.free.planLabel,
            perDay: data.free.perDay,
            perTeacher: data.free.perTeacherPerDay,
          })}
        </div>
      )}
      {data.paused && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">{tr('AI is paused for your school right now. Please contact the Schola team.')}</div>
      )}

      {data.active.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex flex-wrap items-center gap-2 text-base">
              <span className="size-2 rounded-full bg-emerald-500" /> {tr('Active')} · {data.active.map((p) => p.pack).join(', ')}
            </CardTitle>
            <CardDescription>{tr('Last pack ends {{date}}. Buying again adds a new pack; nothing left over is lost.', { date: fmt(data.endsAt) })}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            <div className="flex justify-between text-sm">
              <span>{tr('Used')}</span>
              <span className="font-medium">
                {used.toLocaleString()} / {data.total.toLocaleString()} {tr('uses')} · {data.left.toLocaleString()} {tr('left')}
              </span>
            </div>
            <Progress value={data.total ? (used / data.total) * 100 : 0} />
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{data.active.length ? tr('Buy more or renew') : tr('Choose a pack')}</CardTitle>
          <CardDescription>
            {tr('Each pack lasts {{days}} days. One use = one set of generated questions or one lesson note; a scanned page takes {{scan}} uses.', { days: data.days, scan: data.scanUses })}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            {data.packs.map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => setPicked(p.key)}
                className={cn('rounded-xl border p-4 text-start transition', choice === p.key ? 'border-primary ring-2 ring-primary/30' : 'hover:border-primary/40')}
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{p.name}</span>
                  {choice === p.key && <Check className="size-4 text-primary" />}
                </div>
                <p className="mt-2 text-2xl font-bold">{naira(p.price)}</p>
                <p className="text-xs text-muted-foreground">{tr('per {{days}} days', { days: data.days })}</p>
                <p className="mt-2 text-sm">{tr('{{uses}} AI uses', { uses: p.uses.toLocaleString() })}</p>
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">{tr('Paying by bank transfer? Contact the Schola team and they will add the pack for you.')}</p>
            <Button className="gap-1.5" disabled={!choice || pay.isPending} onClick={() => choice && pay.mutate(choice)}>
              {pay.isPending ? <Loader2 className="size-4 animate-spin" /> : <CreditCard className="size-4" />}
              {tr('Pay with Paystack')}
            </Button>
          </div>
          {data.teacherPack && (
            <p className="text-xs text-muted-foreground">
              {tr('When the school’s uses run out, a teacher can also top up for themselves ({{price}} for {{uses}} uses). You don’t pay for those.', {
                price: naira(data.teacherPack.price),
                uses: data.teacherPack.uses,
              })}
            </p>
          )}
        </CardContent>
      </Card>

      <DailyCap current={data.dailyCap} />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{tr('This month, by teacher')}</CardTitle>
          {kindTotal > 0 && (
            <CardDescription>
              {kinds.map(([k, v]) => `${KIND[k] ?? k} ${Math.round((v / kindTotal) * 100)}%`).join(' · ')}
            </CardDescription>
          )}
        </CardHeader>
        <CardContent>
          {data.teachers.length === 0 ? (
            <p className="text-sm text-muted-foreground">{tr('No AI used yet this month.')}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-start text-xs text-muted-foreground">
                  <tr>
                    <th className="py-2 text-start font-medium">{tr('Teacher')}</th>
                    <th className="py-2 text-end font-medium">{tr('School pack')}</th>
                    {data.free.included && <th className="py-2 text-end font-medium">{tr('Free')}</th>}
                    <th className="py-2 text-end font-medium">{tr('Own top-up')}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.teachers.map((t) => (
                    <tr key={t.staffId} className="border-t">
                      <td className="py-2">{t.name}</td>
                      <td className="py-2 text-end">{t.school}</td>
                      {data.free.included && <td className="py-2 text-end">{t.free}</td>}
                      <td className="py-2 text-end">{t.own}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{tr('Payment history')}</CardTitle>
        </CardHeader>
        <CardContent>
          {data.history.length === 0 ? (
            <p className="text-sm text-muted-foreground">{tr('No AI packs yet.')}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <tbody>
                  {data.history.map((p) => (
                    <tr key={p.id} className="border-t first:border-t-0">
                      <td className="py-2 pe-3 whitespace-nowrap">{fmt(p.date)}</td>
                      <td className="py-2 pe-3">
                        {p.pack}
                        {p.forTeacher && <span className="text-muted-foreground"> · {p.by}</span>}
                      </td>
                      <td className="py-2 pe-3 text-end">{p.amount ? naira(p.amount) : tr('Free')}</td>
                      <td className="py-2 pe-3">{METHOD[p.method] ?? p.method}</td>
                      <td className="py-2 text-end">
                        <span
                          className={cn(
                            'rounded-full px-2 py-0.5 text-xs',
                            p.active ? 'bg-emerald-100 text-emerald-800' : p.status === 'SUCCESSFUL' ? 'bg-muted text-muted-foreground' : p.status === 'PENDING' ? 'bg-amber-100 text-amber-800' : 'bg-red-100 text-red-800',
                          )}
                        >
                          {p.active ? tr('{{n}} left', { n: p.usesLeft }) : p.status === 'SUCCESSFUL' ? tr('Ended') : p.status === 'PENDING' ? tr('Not paid') : tr('Failed')}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function DailyCap({ current }: { current: number | null }) {
  const qc = useQueryClient()
  const [value, setValue] = useState(current === null ? '' : String(current))
  useEffect(() => setValue(current === null ? '' : String(current)), [current])
  const save = useMutation({
    mutationFn: async () => (await api.put('/school/billing/ai/daily-cap', { dailyCap: value.trim() === '' ? null : Number(value) })).data,
    onSuccess: () => {
      toast.success(tr('Saved'))
      void qc.invalidateQueries({ queryKey: ['billing', 'ai'] })
    },
    onError: (e) => toast.error(errorText(e, 'Could not save')),
  })
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">{tr('Limit per teacher')}</CardTitle>
        <CardDescription>{tr('The most school pack uses one teacher can take in a day, so one person can’t use up the pack. Leave empty for no limit.')}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap items-center gap-2">
        <Input className="w-32" inputMode="numeric" placeholder={tr('No limit')} value={value} onChange={(e) => setValue(e.target.value.replace(/\D/g, ''))} />
        <span className="text-sm text-muted-foreground">{tr('uses per teacher per day')}</span>
        <Button variant="outline" disabled={save.isPending} onClick={() => save.mutate()}>
          {save.isPending && <Loader2 className="size-4 animate-spin" />}
          {tr('Save')}
        </Button>
      </CardContent>
    </Card>
  )
}
