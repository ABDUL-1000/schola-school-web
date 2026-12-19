import { useRef } from 'react'
import { AlertTriangle, Award, BookOpen, Printer, TrendingUp } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { printA4 } from '@/lib/print-a4'
import { cn } from '@/lib/utils'
import { fmtDate, gpa, levelLabel } from './shared'
import type { Results } from './shared'

import { tr } from '@/lib/i18n'

const STANDING: Record<string, { label: string; cls: string }> = {
  GOOD: { label: 'Good standing', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' },
  PROBATION: { label: 'On probation', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300' },
  WITHDRAWAL: { label: 'Advised to withdraw', cls: 'bg-destructive/10 text-destructive' },
}

/** GPA/CGPA by semester with carry-overs, standing and class of degree, plus a printable transcript. */
export function ResultsView({ data, emptyText = 'No results yet.' }: { data: Results; emptyText?: string }) {
  const pagesRef = useRef<HTMLDivElement>(null)
  const latest = [...data.semesters].reverse().find((s) => s.cgpa !== null)
  const standing = data.standing.at(-1)
  const hasResults = data.semesters.some((s) => s.courses.some((c) => c.grade))

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={TrendingUp} label="CGPA" value={gpa(latest?.cgpa)} hint={tr('out of {{toFixed}}', { toFixed: data.scale.toFixed(2) })} />
        <Stat icon={BookOpen} label={tr('Credit units earned')} value={String(latest?.cumulativeUnits ?? 0)} hint={tr('counted in the CGPA')} />
        <Stat
          icon={Award}
          label={data.student.classOfDegree ? tr('Graduated') : tr('Class (if you finished now)')}
          value={data.student.classOfDegree ?? data.degree.className ?? '—'}
          hint={data.student.classOfDegree ? fmtDate(data.student.graduatedAt) : data.degree.reason ?? ''}
          small
        />
        <Stat icon={AlertTriangle} label={tr('Carry-overs')} value={String(data.outstanding.length)} hint={data.outstanding.join(', ') || tr('None outstanding')} warn={data.outstanding.length > 0} small={data.outstanding.length > 0} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {standing && <span className={cn('rounded-full px-2.5 py-1 text-xs font-medium', STANDING[standing.standing].cls)}>{STANDING[standing.standing].label}</span>}
        <span className="text-xs text-muted-foreground">
          {data.student.programme} · {levelLabel(data.student.level)} · {data.student.matricNumber}
        </span>
        {hasResults && (
          <Button variant="outline" size="sm" className="ms-auto gap-1.5" onClick={() => printA4(Array.from(pagesRef.current?.children ?? []) as Array<HTMLElement>, { title: `Transcript ${data.student.matricNumber}` })}>
            <Printer className="size-4" />{' '}{tr('Print transcript')}
          </Button>
        )}
      </div>

      {!data.semesters.length ? (
        <p className="rounded-2xl border border-dashed p-10 text-center text-sm text-muted-foreground">{emptyText}</p>
      ) : (
        [...data.semesters].reverse().map((s) => (
          <div key={s.label} className="overflow-hidden rounded-2xl border bg-card">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b bg-muted/30 px-4 py-2.5">
              <span className="font-medium">{s.label}</span>
              <span className="ms-auto text-sm tabular-nums text-muted-foreground">
                {tr('GPA')}{' '}<b className="text-foreground">{gpa(s.gpa)}</b>{' '}{tr('· CGPA')}{' '}<b className="text-foreground">{gpa(s.cgpa)}</b>
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[340px] text-sm">
                <thead className="text-start text-xs text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 font-medium sm:px-4">{tr('Course')}</th>
                    <th className="px-1.5 py-2 text-center font-medium sm:px-2">{tr('Units')}</th>
                    <th className="px-1.5 py-2 text-center font-medium sm:px-2">{tr('Score')}</th>
                    <th className="px-1.5 py-2 text-center font-medium sm:px-2">{tr('Grade')}</th>
                    <th className="px-3 py-2 text-center font-medium sm:px-4">{tr('Point')}</th>
                  </tr>
                </thead>
                <tbody>
                  {s.courses.map((c, i) => (
                    <tr key={`${c.code}-${i}`} className={cn('border-t', !c.countsInCgpa && c.grade && 'text-muted-foreground')}>
                      <td className="px-3 py-2 sm:px-4">
                        <span className="font-mono text-xs font-semibold">{c.code}</span> <span className="text-xs">{c.title}</span>
                        {c.retake && <span className="ms-1.5 rounded bg-amber-500/15 px-1 text-[10px] text-amber-700 dark:text-amber-300">{tr('retake{{value}}', { value: c.capped ? tr(', capped') : '' })}</span>}
                      </td>
                      <td className="px-2 py-2 text-center tabular-nums">{c.creditUnits}</td>
                      <td className="px-2 py-2 text-center tabular-nums">{c.score ?? '—'}</td>
                      <td className={cn('px-2 py-2 text-center font-semibold', c.point === 0 && 'text-destructive')}>{c.grade ?? <span className="text-xs font-normal text-muted-foreground">pending</span>}</td>
                      <td className="px-3 py-2 text-center tabular-nums sm:px-4">{c.point ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {s.outstanding.length > 0 && <p className="border-t px-4 py-2 text-xs text-destructive">{tr('Carry-over after this semester: {{join}}', { join: s.outstanding.join(', ') })}</p>}
          </div>
        ))
      )}

      {/* Printable transcript (off screen; printA4 copies each page). */}
      <div aria-hidden className="pointer-events-none fixed -start-[10000px] top-0 w-[794px]">
        <div ref={pagesRef}>
          {chunk(data.semesters, 3).map((group, pi, all) => (
            <div key={pi} className="bg-white p-6 text-[11px] leading-snug text-black">
              <div className="border-b-2 border-black pb-2 text-center">
                <div className="text-base font-bold uppercase">{data.school.name}</div>
                <div className="font-semibold uppercase tracking-wide">{tr('Academic transcript')}</div>
              </div>
              {pi === 0 && (
                <table className="mt-3 w-full border border-black text-[10.5px]">
                  <tbody>
                    <tr>
                      <Cell k="Name" v={data.student.name} />
                      <Cell k="Matric no." v={data.student.matricNumber} />
                    </tr>
                    <tr>
                      <Cell k="Programme" v={data.student.programme} />
                      <Cell k="Department" v={data.student.department} />
                    </tr>
                    <tr>
                      <Cell k="Faculty / School" v={data.student.faculty} />
                      <Cell k="Year of entry" v={data.student.entrySession ?? '—'} />
                    </tr>
                  </tbody>
                </table>
              )}
              {group.map((s) => (
                <div key={s.label} className="mt-3">
                  <div className="font-bold uppercase">{s.label}</div>
                  <table className="mt-1 w-full border-collapse text-[10px]">
                    <thead>
                      <tr className="border-y border-black text-start">
                        <th className="py-0.5">{tr('Code')}</th>
                        <th className="py-0.5">{tr('Title')}</th>
                        <th className="py-0.5 text-center">{tr('Units')}</th>
                        <th className="py-0.5 text-center">{tr('Score')}</th>
                        <th className="py-0.5 text-center">{tr('Grade')}</th>
                        <th className="py-0.5 text-center">{tr('Point')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {s.courses.map((c, i) => (
                        <tr key={`${c.code}-${i}`}>
                          <td className="py-0.5 font-mono">{c.code}</td>
                          <td className="py-0.5">{c.title}</td>
                          <td className="py-0.5 text-center">{c.creditUnits}</td>
                          <td className="py-0.5 text-center">{c.score ?? ''}</td>
                          <td className="py-0.5 text-center">{c.grade ?? ''}</td>
                          <td className="py-0.5 text-center">{c.point ?? ''}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <div className="mt-0.5 flex justify-end gap-4 border-t border-black pt-0.5 font-semibold">
                    <span>{tr('GPA {{value}}', { value: gpa(s.gpa) })}</span>
                    <span>{tr('CGPA {{value}}', { value: gpa(s.cgpa) })}</span>
                  </div>
                </div>
              ))}
              {pi === all.length - 1 && (
                <div className="mt-4 border-t-2 border-black pt-2">
                  <div>
                    <b>{tr('Final CGPA:')}</b>{' '}{tr('{{value}} (out of {{toFixed}}) ·', { value: gpa(latest?.cgpa), toFixed: data.scale.toFixed(2) })}{' '}<b>{tr('Credit units:')}</b> {latest?.cumulativeUnits ?? 0}
                  </div>
                  <div>
                    <b>{tr('Class:')}</b> {data.student.classOfDegree ?? data.degree.className ?? '—'}
                    {data.outstanding.length > 0 && tr('· Outstanding: {{join}}', { join: data.outstanding.join(', ') })}
                  </div>
                  <div className="mt-8 flex justify-between">
                    <span className="border-t border-black px-6 pt-0.5">{tr('Registrar')}</span>
                    <span>{tr('Printed {{value}}', { value: fmtDate(new Date().toISOString()) })}</span>
                  </div>
                </div>
              )}
              <div className="mt-2 text-end text-[9px]">
                {tr('Page {{value}} of {{length}}', { value: pi + 1, length: all.length })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

const chunk = <T,>(xs: Array<T>, n: number): Array<Array<T>> => (xs.length ? Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n)) : [[]])

function Cell({ k, v }: { k: string; v: string }) {
  return (
    <td className="w-1/2 border border-black px-2 py-1">
      <b>{k}:</b> {v}
    </td>
  )
}

function Stat({ icon: Icon, label, value, hint, warn, small }: { icon: typeof Award; label: string; value: string; hint?: string; warn?: boolean; small?: boolean }) {
  return (
    <div className={cn('rounded-2xl border bg-card p-4', warn && 'border-amber-500/40')}>
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icon className="size-3.5" /> {label}
      </div>
      <div className={cn('mt-1 font-bold tabular-nums', small ? 'text-base leading-tight' : 'text-2xl')}>{value}</div>
      {hint && <div className="mt-0.5 line-clamp-2 text-[11px] text-muted-foreground">{hint}</div>}
    </div>
  )
}
