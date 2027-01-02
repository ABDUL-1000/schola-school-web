import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Check } from 'lucide-react'
import { api } from '@/lib/api'
import { cn } from '@/lib/utils'
import { Label } from '@/components/ui/label'
import { useClassesQuery } from '@/hooks/queries/class.queries'
import { STAGE_LABEL, STAGE_ORDER, parseClassName, type Stage } from '@/lib/class-names'
import { tr } from '@/lib/i18n'

/**
 * Who a fee schedule bills: whole sections (all JSS, all SSS…) and/or single
 * classes, optionally only students in some departments (Science, Arts…).
 * Nothing picked = the whole school.
 */
export interface FeeTarget {
  sections: Array<string>
  classIds: Array<string>
  departmentIds: Array<string>
}

export const EMPTY_TARGET: FeeTarget = { sections: [], classIds: [], departmentIds: [] }

interface ClassRow {
  id: string
  name: string
  level: string | null
  stage: Stage | null
}

export function useFeeTargetData() {
  const { data: classData } = useClassesQuery(undefined, undefined, 1, 500)
  const { data: deptData } = useQuery({
    queryKey: ['departments'],
    queryFn: async () => (await api.get('/school/department')).data,
  })
  const classes: Array<ClassRow> = useMemo(
    () =>
      (((classData as any)?.data ?? []) as Array<{ id: string; name: string; level: string | null }>).map((c) => ({
        id: c.id,
        name: c.name,
        level: c.level,
        stage: parseClassName(c.name, c.level)?.stage ?? null,
      })),
    [classData],
  )
  const departments = ((deptData?.departments ?? []) as Array<{ id: string; name: string }>).map((d) => ({ id: d.id, name: d.name }))
  return { classes, departments }
}

/** "All JSS, SSS 1A · Science" — for the schedule list. */
export function targetText(
  x: { classLevel?: string; classIds?: Array<string>; sections?: Array<string>; departmentIds?: Array<string> },
  classes: Array<{ id: string; name: string }>,
  departments: Array<{ id: string; name: string }>,
) {
  const sections = x.sections ?? []
  const classIds = x.classIds ?? []
  let who: string
  if (sections.length || classIds.length) {
    who = [
      ...sections.map((s) => tr('All {{section}}', { section: (STAGE_LABEL as Partial<Record<string, string>>)[s] ?? s })),
      ...classIds.map((id) => classes.find((c) => c.id === id)?.name ?? tr('a class')),
    ].join(', ')
  } else who = !x.classLevel || x.classLevel === 'ALL' ? tr('Whole school') : x.classLevel
  const depts = (x.departmentIds ?? []).map((id) => departments.find((d) => d.id === id)?.name ?? '').filter(Boolean)
  return depts.length ? `${who} · ${depts.join(', ')}` : who
}

const Chip = ({ on, onClick, children, title }: { on: boolean; onClick: () => void; children: React.ReactNode; title?: string }) => (
  <button
    type="button"
    title={title}
    onClick={onClick}
    className={cn(
      'inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium transition-colors',
      on ? 'border-primary bg-primary text-primary-foreground' : 'bg-background hover:border-primary/50',
    )}
  >
    {on && <Check className="size-3" />}
    {children}
  </button>
)

export function FeeTargetPicker({ value, onChange }: { value: FeeTarget; onChange: (v: FeeTarget) => void }) {
  const { classes, departments } = useFeeTargetData()
  const stages = useMemo(
    () => [...new Set(classes.map((c) => c.stage).filter((s): s is Stage => !!s))].sort((a, b) => STAGE_ORDER[a] - STAGE_ORDER[b]),
    [classes],
  )
  const byStage = (s: Stage | null) => classes.filter((c) => c.stage === s)
  const others = byStage(null)
  const whole = !value.sections.length && !value.classIds.length

  const toggle = (list: Array<string>, id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id])
  const toggleSection = (s: Stage) => {
    const on = !value.sections.includes(s)
    // A whole section covers its classes: drop them from the single picks.
    const inSection = new Set(byStage(s).map((c) => c.id))
    onChange({ ...value, sections: toggle(value.sections, s), classIds: on ? value.classIds.filter((id) => !inSection.has(id)) : value.classIds })
  }
  // Departments only make sense when senior classes are included.
  const seniorIncluded = whole || value.sections.includes('SSS') || value.classIds.some((id) => classes.find((c) => c.id === id)?.stage === 'SSS')

  return (
    <div className="space-y-3 rounded-lg border bg-muted/20 p-3">
      <div className="space-y-1.5">
        <Label className="text-xs">{tr('Who pays this fee *')}</Label>
        <div className="flex flex-wrap gap-1.5">
          <Chip on={whole} onClick={() => onChange({ ...value, sections: [], classIds: [] })}>
            {tr('Whole school')}
          </Chip>
          {stages.map((s) => (
            <Chip key={s} on={value.sections.includes(s)} onClick={() => toggleSection(s)} title={tr('Every {{section}} class, including ones added later', { section: STAGE_LABEL[s] })}>
              {tr('All {{section}}', { section: STAGE_LABEL[s] })}
            </Chip>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <Label className="text-xs text-muted-foreground">{tr('Or pick classes (as many as you like)')}</Label>
        <div className="max-h-44 space-y-2 overflow-y-auto">
          {[...stages, ...(others.length ? [null] : [])].map((s) => {
            const list = byStage(s)
            const sectionOn = !!s && value.sections.includes(s)
            return (
              <div key={s ?? 'other'} className="flex flex-wrap items-center gap-1.5">
                <span className="w-16 shrink-0 text-[11px] font-medium text-muted-foreground">{s ? STAGE_LABEL[s] : tr('Other')}</span>
                {list.map((c) => (
                  <Chip key={c.id} on={sectionOn || value.classIds.includes(c.id)} onClick={() => !sectionOn && onChange({ ...value, classIds: toggle(value.classIds, c.id) })}>
                    {c.name}
                  </Chip>
                ))}
              </div>
            )
          })}
        </div>
      </div>

      {departments.length > 0 && seniorIncluded && (
        <div className="space-y-1.5 border-t pt-3">
          <Label className="text-xs">{tr('Only for these departments (optional)')}</Label>
          <div className="flex flex-wrap gap-1.5">
            <Chip on={!value.departmentIds.length} onClick={() => onChange({ ...value, departmentIds: [] })}>
              {tr('All departments')}
            </Chip>
            {departments.map((d) => (
              <Chip key={d.id} on={value.departmentIds.includes(d.id)} onClick={() => onChange({ ...value, departmentIds: toggle(value.departmentIds, d.id) })}>
                {d.name}
              </Chip>
            ))}
          </div>
          {value.departmentIds.length > 0 && (
            <p className="text-[11px] text-muted-foreground">
              {tr('Only students in these departments are billed (by their class’s department, or their own). Students without a department, and junior classes, are not billed.')}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
