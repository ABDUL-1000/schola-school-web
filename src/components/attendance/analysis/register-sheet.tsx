import { forwardRef, useEffect, useRef, useState } from 'react'
import { Loader2, Printer } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { printA4 } from '@/lib/print-a4'
import { toast } from '@/lib/toast'
import { tr } from '@/lib/i18n'
import type { RegisterSheet } from './types'
import { fmtPct, fmtRange } from './analysis-view'

/**
 * The register as it looks on paper: a row per student, a column per school day (two when the
 * school marks morning and afternoon), "/" present, "O" absent, "L" late, "E" excused, closed
 * days shaded. Totals per student, and the boys / girls / total summary at the bottom.
 * Print it with printA4(ref, { landscape: true }).
 */
const MARK: Partial<Record<string, string>> = { PRESENT: '/', LATE: 'L', ABSENT: 'O', EXCUSED: 'E' }
const WD = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

export const RegisterSheetView = forwardRef<HTMLDivElement, { data: RegisterSheet }>(function RegisterSheetView({ data }, ref) {
  const periods = data.sessionsPerDay === 2 ? [1, 2] : [1]
  const students = [...data.students].sort((a, b) => (a.gender === b.gender ? a.fullname.localeCompare(b.fullname) : a.gender === 'boys' ? -1 : b.gender === 'boys' ? 1 : a.gender === 'girls' ? -1 : 1))
  const cell = 'border border-black/60 px-0.5 text-center'
  return (
    <div ref={ref} className="bg-white p-4 text-[10px] leading-tight text-black">
      <div className="mb-2 text-center">
        <div className="text-base font-bold uppercase">{data.school?.schoolName}</div>
        <div className="text-sm font-semibold">{tr('Attendance Register')}</div>
        <div>
          {data.class.name}
          {data.term ? ` · ${data.term.name}${data.term.session ? ` ${data.term.session}` : ''}` : ''} · {fmtRange(data.from, data.to)}
          {data.class.formMaster ? ` · ${tr('Form master: {{name}}', { name: data.class.formMaster })}` : ''}
        </div>
      </div>
      <table className="w-full border-collapse">
        <thead>
          <tr>
            <th className={`${cell} w-5`} rowSpan={periods.length === 2 ? 3 : 2}>
              #
            </th>
            <th className={`${cell} min-w-[120px] text-start`} rowSpan={periods.length === 2 ? 3 : 2}>
              {tr('Name')}
            </th>
            <th className={`${cell} w-5`} rowSpan={periods.length === 2 ? 3 : 2}>
              {tr('Sex')}
            </th>
            {data.days.map((d) => (
              <th key={d.date} className={cell} colSpan={periods.length}>
                {Number(d.date.slice(8, 10))}
              </th>
            ))}
            <th className={cell} rowSpan={periods.length === 2 ? 3 : 2}>
              {tr('Present')}
            </th>
            <th className={cell} rowSpan={periods.length === 2 ? 3 : 2}>
              {tr('Absent')}
            </th>
            <th className={cell} rowSpan={periods.length === 2 ? 3 : 2}>
              %
            </th>
          </tr>
          <tr>
            {data.days.map((d) => (
              <th key={d.date} className={cell} colSpan={periods.length}>
                {WD[d.weekday]}
              </th>
            ))}
          </tr>
          {periods.length === 2 ? (
            <tr>
              {data.days.flatMap((d) =>
                periods.map((p) => (
                  <th key={`${d.date}${p}`} className={`${cell} font-normal`}>
                    {p === 1 ? tr('AM') : tr('PM')}
                  </th>
                )),
              )}
            </tr>
          ) : null}
        </thead>
        <tbody>
          {students.map((s, i) => (
            <tr key={s.id}>
              <td className={cell}>{i + 1}</td>
              <td className={`${cell} text-start`}>{s.fullname}</td>
              <td className={cell}>{s.gender === 'boys' ? tr('M') : s.gender === 'girls' ? tr('F') : ''}</td>
              {data.days.flatMap((d) =>
                periods.map((p) => (
                  <td key={`${d.date}${p}`} className={cell} style={!d.open ? { background: '#d4d4d4' } : undefined}>
                    {d.open ? (MARK[data.marks[s.id]?.[`${d.date}:${p}`] ?? ''] ?? '') : ''}
                  </td>
                )),
              )}
              <td className={cell}>{s.present}</td>
              <td className={cell}>{s.absent + s.excused}</td>
              <td className={cell}>{fmtPct(s.percent)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <table className="border-collapse">
          <thead>
            <tr>
              <th className={`${cell} px-2`} />
              <th className={`${cell} px-2`}>{tr('No. on roll')}</th>
              <th className={`${cell} px-2`}>{tr('Times present')}</th>
              <th className={`${cell} px-2`}>{tr('Times marked')}</th>
              <th className={`${cell} px-2`}>{tr('% attendance')}</th>
            </tr>
          </thead>
          <tbody>
            {(
              [
                [tr('Boys'), data.roll.boys, data.total?.boys],
                [tr('Girls'), data.roll.girls, data.total?.girls],
                [tr('Total'), data.roll.total, data.total?.all],
              ] as const
            ).map(([label, n, t]) => (
              <tr key={label}>
                <td className={`${cell} px-2 text-start font-semibold`}>{label}</td>
                <td className={`${cell} px-2`}>{n}</td>
                <td className={`${cell} px-2`}>{t?.present ?? 0}</td>
                <td className={`${cell} px-2`}>{t?.marks ?? 0}</td>
                <td className={`${cell} px-2 font-semibold`}>{fmtPct(t?.percent)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="space-y-1">
          <div>
            {tr('Times school opened')}: <b>{(data.total?.daysOpen ?? 0) * data.sessionsPerDay}</b>
            {data.total?.averageAttendance != null ? (
              <>
                {' · '}
                {tr('Average attendance')}: <b>{data.total.averageAttendance}</b>
              </>
            ) : null}
          </div>
          <div>{tr('Key: / present · L late · O absent · E excused · shaded: school closed')}</div>
          <div className="pt-4">{tr('Form master’s signature: ____________________')}</div>
        </div>
      </div>
    </div>
  )
})

// ── Print button ─────────────────────────────────────────────

const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
function weekOf(offset: number) {
  const d = new Date()
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + offset * 7)
  const end = new Date(d)
  end.setDate(d.getDate() + 4)
  return { from: dayKey(d), to: dayKey(end) }
}
function monthOf(offset: number) {
  const d = new Date()
  const start = new Date(d.getFullYear(), d.getMonth() + offset, 1)
  const end = new Date(d.getFullYear(), d.getMonth() + offset + 1, 0)
  return { from: dayKey(start), to: dayKey(end) }
}

/** "Print register" with a choice of week or month; fetches the sheet and prints it landscape. */
export function PrintRegisterButton({ load }: { load: (range: { from: string; to: string }) => Promise<RegisterSheet> }) {
  const [sheet, setSheet] = useState<RegisterSheet | null>(null)
  const [busy, setBusy] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!sheet || !ref.current) return
    printA4(ref.current, { landscape: true, title: `${sheet.class.name} register` })
  }, [sheet])
  const go = async (range: { from: string; to: string }) => {
    setBusy(true)
    try {
      setSheet(await load(range))
    } catch (e: any) {
      toast.error(e?.message || tr('Could not load the register'))
    } finally {
      setBusy(false)
    }
  }
  const choices: Array<[string, () => { from: string; to: string }]> = [
    [tr('This week'), () => weekOf(0)],
    [tr('Last week'), () => weekOf(-1)],
    [tr('This month'), () => monthOf(0)],
    [tr('Last month'), () => monthOf(-1)],
  ]
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" disabled={busy}>
            {busy ? <Loader2 className="me-1.5 size-4 animate-spin" /> : <Printer className="me-1.5 size-4" />}
            {tr('Print register')}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {choices.map(([label, range]) => (
            <DropdownMenuItem key={label} onSelect={() => void go(range())}>
              {label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {sheet ? (
        <div className="pointer-events-none fixed -start-[10000px] top-0 w-[1400px]" aria-hidden>
          <RegisterSheetView ref={ref} data={sheet} />
        </div>
      ) : null}
    </>
  )
}
