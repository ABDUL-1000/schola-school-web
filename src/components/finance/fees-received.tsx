import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Banknote, Globe, Wallet, X } from 'lucide-react'
import { api } from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { CustomSelect } from '@/components/ui/custom-select'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useSessionsQuery } from '@/hooks/queries/academic.queries'
import { useClassesQuery } from '@/hooks/queries/class.queries'
import { ClassSelect, SessionSelect, TermSelect } from '@/components/pickers'

import { tr } from '@/lib/i18n'

interface Received {
  online: { amount: number; count: number; toBank: number }
  offline: { amount: number; count: number }
  total: { amount: number; count: number }
  byMethod: Array<{ method: string; amount: number; count: number }>
}

const naira = (v: number) => `₦${Number(v || 0).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const METHOD: Record<string, string> = { ONLINE: 'Online', CASH: 'Cash', BANK_TRANSFER: 'Bank transfer', POS: 'POS', CHEQUE: 'Cheque' }
const methodName = (m: string) => METHOD[m] ?? m.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase())

/**
 * Fee money received: online (Paystack), offline (cash, transfer, POS recorded by the
 * bursar) and the total, filtered by session, term, class and dates. `base` is
 * /school/finance for the school account and /staff/finance for a bursar.
 */
export function FeesReceived({ base = '/school/finance', paymentsLink }: { base?: string; paymentsLink?: string }) {
  const [sessionId, setSessionId] = useState('')
  const [termId, setTermId] = useState('')
  const [classId, setClassId] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')


  const params = { sessionId: sessionId || undefined, termId: termId || undefined, classId: classId || undefined, from: from || undefined, to: to || undefined }
  const { data, isLoading, isError } = useQuery({
    queryKey: ['finance', 'received', base, params],
    queryFn: async () => (await api.get(`${base}/reports/received`, { params })).data.data as Received,
  })
  const filtered = !!(sessionId || termId || classId || from || to)
  const clear = () => {
    setSessionId('')
    setTermId('')
    setClassId('')
    setFrom('')
    setTo('')
  }

  const cards = [
    {
      title: 'Received online',
      icon: Globe,
      tone: 'text-sky-600 bg-sky-500/10',
      amount: data?.online.amount,
      note: data ? `${data.online.count} payment${data.online.count === 1 ? '' : 's'} by Paystack · ${naira(data.online.toBank)} to the school's bank` : '',
    },
    {
      title: 'Received offline',
      icon: Banknote,
      tone: 'text-amber-600 bg-amber-500/10',
      amount: data?.offline.amount,
      note: data ? `${data.offline.count} payment${data.offline.count === 1 ? '' : 's'} recorded (cash, transfer, POS)` : '',
    },
    {
      title: 'All money received',
      icon: Wallet,
      tone: 'text-emerald-600 bg-emerald-500/10',
      amount: data?.total.amount,
      note: data ? `${data.total.count} payment${data.total.count === 1 ? '' : 's'} in all` : '',
    },
  ]

  return (
    <Card>
      <CardHeader className="gap-3">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <CardTitle>{tr('Fees received')}</CardTitle>
            <CardDescription>{tr('Confirmed fee payments, online and offline.{{value}}', { value: filtered ? '' : tr('Showing everything so far.') })}</CardDescription>
          </div>
          {paymentsLink ? (
            <Link to={paymentsLink} className="text-sm font-medium text-primary hover:underline">
              {tr('See payments')}
            </Link>
          ) : null}
        </div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-6">
          <SessionSelect
            allowAll
            className="w-full"
            value={sessionId}
            onChange={(v) => {
              setSessionId(v)
              setTermId('')
            }}
          />
          <TermSelect allowAll className="w-full" sessionId={sessionId || undefined} disabled={!sessionId} value={termId} onChange={setTermId} />
          <ClassSelect allowAll className="w-full" value={classId} onChange={setClassId} />
          <Input type="date" aria-label={tr('From')} value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />
          <Input type="date" aria-label={tr('To')} value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
          <Button variant="ghost" onClick={clear} disabled={!filtered}>
            <X className="me-1 h-4 w-4" />{' '}{tr('Clear')}
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {isError ? <p className="text-sm text-destructive">{tr('Couldn\'t load the fees received. Try again shortly.')}</p> : null}
        <div className="grid gap-4 md:grid-cols-3">
          {cards.map((c) => (
            <div key={c.title} className="rounded-xl border p-4">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-muted-foreground">{c.title}</span>
                <span className={`rounded-full p-2 ${c.tone}`}>
                  <c.icon className="h-4 w-4" />
                </span>
              </div>
              {isLoading ? <Skeleton className="mt-2 h-8 w-32" /> : <div className="mt-1 text-2xl font-bold">{naira(c.amount ?? 0)}</div>}
              <p className="mt-1 text-xs text-muted-foreground">{c.note}</p>
            </div>
          ))}
        </div>
        {data && data.byMethod.length > 1 ? (
          <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
            {data.byMethod.map((m) => (
              <span key={m.method}>
                {methodName(m.method)}: <span className="font-medium text-foreground">{naira(m.amount)}</span> ({m.count})
              </span>
            ))}
          </div>
        ) : null}
      </CardContent>
    </Card>
  )
}
