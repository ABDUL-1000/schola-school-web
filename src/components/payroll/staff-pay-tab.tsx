import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Landmark, Loader2 } from 'lucide-react'
import { api } from '@/lib/api'
import { MONTHS, P, day, naira, useAccounts } from './api'
import type { PayStatus } from './api'
import { StatusPill } from './salaries-panel'

import { tr } from '@/lib/i18n'

interface MyPay {
  id: string
  month: number
  year: number
  netPay: number
  status: PayStatus
  paidVia: 'WALLET' | 'MANUAL' | null
  paymentDate: string | null
  note: string | null
}

/** Staff profile → Payroll: their salary account and pay history. */
export function StaffPayTab({ staffId }: { staffId: string }) {
  const accounts = useAccounts()
  const history = useQuery({ queryKey: ['payroll', 'staff', staffId], queryFn: async () => (await api.get(`${P}/staff/${staffId}`)).data.data as Array<MyPay> })
  const row = accounts.data?.staff.find((s) => s.staff.id === staffId)

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 rounded-xl border p-3">
        <Landmark className="size-5 shrink-0 text-muted-foreground" />
        <div className="min-w-0 flex-1 text-sm">
          <p className="font-medium">{tr('Salary account')}</p>
          {row?.account ? (
            <p className="text-muted-foreground">{row.account.bankName} {row.account.accountNumber} · {row.account.accountName}</p>
          ) : (
            <p className="text-amber-700 dark:text-amber-300">{row?.pending ? 'Waiting for your approval' : 'Not added yet'}</p>
          )}
        </div>
        <Link to="/dashboard/hr/payroll" search={{ tab: 'accounts' }} className="text-sm text-primary hover:underline">{tr('Manage')}</Link>
      </div>
      <div>
        <p className="mb-2 text-sm font-semibold">{tr('Pay history')}</p>
        {history.isLoading ? (
          <Loader2 className="size-5 animate-spin text-primary" />
        ) : !history.data?.length ? (
          <p className="text-sm text-muted-foreground">{tr('No salaries yet. Set the salary on the Contract tab, then run payroll.')}</p>
        ) : (
          <div className="overflow-hidden rounded-xl border">
            {history.data.map((r) => (
              <Link key={r.id} to="/dashboard/hr/payroll" search={{ tab: 'salaries', month: r.month, year: r.year }} className="flex items-center gap-3 border-b px-3 py-2 last:border-0 hover:bg-muted/50">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{MONTHS[r.month - 1]} {r.year}</p>
                  <p className="truncate text-xs text-muted-foreground">{r.paymentDate ? `Paid ${day(r.paymentDate)}${r.paidVia === 'WALLET' ? ' from the wallet' : ''}` : r.note ?? ''}</p>
                </div>
                <p className="text-sm font-semibold">{naira(r.netPay)}</p>
                <StatusPill status={r.status} />
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
