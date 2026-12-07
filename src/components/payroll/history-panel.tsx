import { useState } from 'react'
import { ChevronRight, Loader2 } from 'lucide-react'
import { CustomSelect } from '@/components/ui/custom-select'
import { naira, useHistory } from './api'

/** The school's salary history: each month's total, paid and unpaid. */
export function HistoryPanel({ onOpen }: { onOpen: (month: number, year: number) => void }) {
  const [year, setYear] = useState(new Date().getFullYear())
  const { data, isLoading } = useHistory(year)
  const years = [0, 1, 2, 3].map((d) => String(new Date().getFullYear() - d))
  return (
    <div className="space-y-3">
      <div className="flex items-end justify-between gap-3">
        <div className="w-28">
          <CustomSelect label="Year" value={String(year)} onValueChange={(v) => setYear(Number(v))} items={years.map((y) => ({ label: y, value: y }))} />
        </div>
        {data && <p className="text-sm">Paid in {year}: <span className="font-semibold">{naira(data.total)}</span></p>}
      </div>
      {isLoading ? (
        <div className="flex justify-center p-10"><Loader2 className="size-6 animate-spin text-primary" /></div>
      ) : !data?.months.length ? (
        <p className="rounded-xl border border-dashed bg-card p-8 text-center text-sm text-muted-foreground">No payroll in {year}.</p>
      ) : (
        <div className="overflow-hidden rounded-2xl border bg-card">
          {data.months.map((m) => (
            <button key={m.month} type="button" onClick={() => onOpen(m.month, year)} className="flex w-full items-center gap-3 border-b px-4 py-3 text-left last:border-0 hover:bg-muted/50">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{m.name} {year}</p>
                <p className="text-xs text-muted-foreground">
                  {m.staff} staff · paid {naira(m.paid)}
                  {m.unpaid > 0 && ` · unpaid ${naira(m.unpaid)}`}
                  {m.held > 0 && ` · delayed ${naira(m.held)}`}
                  {m.processing > 0 && ` · sending ${naira(m.processing)}`}
                </p>
              </div>
              <p className="text-sm font-semibold">{naira(m.total)}</p>
              <ChevronRight className="size-4 text-muted-foreground" />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
