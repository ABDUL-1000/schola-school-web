import { useState } from 'react'
import { GraduationCap, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { CustomSelect } from '@/components/ui/custom-select'
import { confirmDialog } from '@/components/ui/confirm-dialog'
import { cn } from '@/lib/utils'
import { useStructure } from './api'
import { gpa, useKitAction, useKitQuery } from './kit/shared'

import { tr } from '@/lib/i18n'

const B = '/school/tertiary' as const

interface GradList {
  students: Array<{ id: string; name: string; matricNumber: string; programme: string; cgpa: number | null; className: string | null; eligible: boolean; reason: string | null }>
}

/** Final-year students: class of degree and graduating those who've cleared everything. */
export function GraduationPanel() {
  const { data: structure } = useStructure()
  const programmes = (structure?.faculties ?? []).flatMap((f) => f.departments.flatMap((d) => d.programmes.map((p) => ({ label: `${p.award} ${p.name}`, value: p.id }))))
  const [programmeId, setProgrammeId] = useState('')
  const { data, isLoading } = useKitQuery<GradList>(B, '/graduation', { programmeId: programmeId || undefined })
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const graduate = useKitAction<{ ids: Array<string> }, { graduated: number }>(B, 'post', () => '/graduation', { success: (r) => `${r.graduated} students graduated`, onDone: () => setPicked(new Set()) })
  const eligible = (data?.students ?? []).filter((s) => s.eligible)
  const toggle = (id: string, on: boolean) =>
    setPicked((p) => {
      const n = new Set(p)
      if (on) n.add(id)
      else n.delete(id)
      return n
    })

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        {tr('Final-year students with their final CGPA and class, from approved results (released or not). A student can graduate once every carry-over and compulsory course is passed.')}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <CustomSelect fieldClassName="w-full sm:w-72" value={programmeId} onValueChange={setProgrammeId} items={[{ label: 'All programmes', value: '' }, ...programmes]} />
        <div className="ms-auto flex gap-2">
          {eligible.length > 0 && (
            <Button variant="outline" size="sm" onClick={() => setPicked(new Set(eligible.map((s) => s.id)))}>
              {tr('Select all eligible ({{length}})', { length: eligible.length })}
            </Button>
          )}
          <Button
            size="sm"
            className="gap-1.5"
            disabled={!picked.size || graduate.isPending}
            onClick={() =>
              void confirmDialog({ title: `Graduate ${picked.size} student${picked.size === 1 ? '' : 's'}?`, description: 'Their final CGPA and class are recorded and they move to alumni. They can still sign in to see their results.', confirmText: 'Graduate' }).then((ok) => {
                if (ok) graduate.mutate({ ids: [...picked] })
              })
            }
          >
            <GraduationCap className="size-4" />{' '}{tr('Graduate {{value}}', { value: picked.size || '' })}
          </Button>
        </div>
      </div>
      {isLoading ? (
        <div className="flex justify-center p-16">
          <Loader2 className="size-7 animate-spin text-primary" />
        </div>
      ) : !data?.students.length ? (
        <p className="rounded-2xl border border-dashed p-10 text-center text-sm text-muted-foreground">{tr('No active final-year students.')}</p>
      ) : (
        <div className="overflow-hidden rounded-2xl border bg-card">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="bg-muted/50 text-start text-xs text-muted-foreground">
                <tr>
                  <th className="w-10 p-3" />
                  <th className="p-3 font-medium">{tr('Student')}</th>
                  <th className="p-3 font-medium">{tr('Programme')}</th>
                  <th className="p-3 text-center font-medium">CGPA</th>
                  <th className="p-3 font-medium">{tr('Class')}</th>
                </tr>
              </thead>
              <tbody>
                {data.students.map((s) => (
                  <tr key={s.id} className={cn('border-t', !s.eligible && 'bg-muted/20')}>
                    <td className="p-3">
                      <Checkbox checked={picked.has(s.id)} disabled={!s.eligible} onCheckedChange={(v) => toggle(s.id, !!v)} aria-label={tr('Select {{name}}', { name: s.name })} />
                    </td>
                    <td className="p-3">
                      <div className="font-medium">{s.name}</div>
                      <div className="font-mono text-xs text-muted-foreground">{s.matricNumber}</div>
                    </td>
                    <td className="p-3 text-xs">{s.programme}</td>
                    <td className="p-3 text-center font-semibold tabular-nums">{gpa(s.cgpa)}</td>
                    <td className="p-3">
                      {s.eligible ? <span className="font-medium">{s.className}</span> : <span className="text-xs text-amber-700 dark:text-amber-300">{s.reason}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
