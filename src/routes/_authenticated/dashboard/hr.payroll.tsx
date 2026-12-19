import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { Banknote, History, Landmark, Wallet } from 'lucide-react'
import { cn } from '@/lib/utils'
import { SalariesPanel } from '@/components/payroll/salaries-panel'
import { WalletPanel } from '@/components/payroll/wallet-panel'
import { AccountsPanel } from '@/components/payroll/accounts-panel'
import { HistoryPanel } from '@/components/payroll/history-panel'
import { useAccounts } from '@/components/payroll/api'

import { tr } from '@/lib/i18n'

const TABS = [
  { key: 'salaries', label: 'Salaries', icon: Banknote },
  { key: 'wallet', label: 'Payroll wallet', icon: Wallet },
  { key: 'accounts', label: 'Staff accounts', icon: Landmark },
  { key: 'history', label: 'History', icon: History },
] as const
type Tab = (typeof TABS)[number]['key']

interface Search {
  tab?: Tab
  month?: number
  year?: number
}

export const Route = createFileRoute('/_authenticated/dashboard/hr/payroll')({
  validateSearch: (s: Record<string, unknown>): Search => {
    const month = Number(s.month)
    const year = Number(s.year)
    return {
      tab: TABS.some((t) => t.key === s.tab) ? (s.tab as Tab) : undefined,
      month: Number.isInteger(month) && month >= 1 && month <= 12 ? month : undefined,
      year: Number.isInteger(year) && year >= 2000 && year <= 2100 ? year : undefined,
    }
  },
  component: PayrollPage,
})

function PayrollPage() {
  const now = new Date()
  const { tab = 'salaries', month = now.getMonth() + 1, year = now.getFullYear() } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const accounts = useAccounts()
  const waiting = accounts.data?.requests.length ?? 0
  const go = (s: Search) => void navigate({ search: (prev: Search) => ({ ...prev, ...s }), replace: true })

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{tr('Payroll')}</h1>
        <p className="text-sm text-muted-foreground">{tr('Pay staff salaries each month, from the payroll wallet or through your own bank.')}</p>
      </div>
      <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
        <div className="inline-flex min-w-max gap-1 border-b">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => go({ tab: t.key })}
              className={cn(
                '-mb-px inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm transition-colors',
                tab === t.key ? 'border-primary font-medium text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              <t.icon className="size-4" /> {t.label}
              {t.key === 'accounts' && waiting > 0 && <span className="rounded-full bg-primary px-1.5 text-[10px] font-semibold text-primary-foreground">{waiting}</span>}
            </button>
          ))}
        </div>
      </div>
      {tab === 'salaries' && <SalariesPanel month={month} year={year} onPeriod={(m, y) => go({ month: m, year: y })} />}
      {tab === 'wallet' && <WalletPanel />}
      {tab === 'accounts' && <AccountsPanel />}
      {tab === 'history' && <HistoryPanel onOpen={(m, y) => go({ tab: 'salaries', month: m, year: y })} />}
    </div>
  )
}
