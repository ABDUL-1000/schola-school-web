import { Link, useLocation } from '@tanstack/react-router'
import { Lock } from 'lucide-react'
import { usePlanQuery, type ModuleKey } from '@/hooks/queries/plan.queries'

/** Which plan module each dashboard page belongs to (pages not listed are in every plan). */
export const PAGE_MODULE: Array<[prefix: string, module: ModuleKey]> = [
  ['/dashboard/id-cards', 'documents'],
  ['/dashboard/certificates', 'documents'],
  ['/dashboard/letters', 'documents'],
  ['/dashboard/timetable', 'timetable'],
  ['/dashboard/lesson-notes', 'lessonPlans'],
  ['/dashboard/lesson-plans', 'lessonPlans'],
  ['/dashboard/exams', 'cbt'],
  ['/dashboard/question-bank', 'cbt'],
  ['/dashboard/exam-centres', 'examCentre'],
  ['/dashboard/academics/report-card-design', 'reportCardDesign'],
  ['/dashboard/hr/payroll', 'payroll'],
  ['/dashboard/attendance/staff', 'staffClockIn'],
]

export const moduleForPath = (url: string) => {
  const path = url.split('?')[0]
  return PAGE_MODULE.find(([p]) => path === p || path.startsWith(`${p}/`))?.[1] ?? null
}

/** The modules the school's plan leaves out (empty while loading, so nothing flickers). */
export function useLockedModules() {
  const { data } = usePlanQuery()
  if (!data) return new Set<ModuleKey>()
  return new Set(data.catalog.map((m) => m.key).filter((k) => !data.modules.includes(k)))
}

/** On a page whose module isn't in the plan: say so, and that what's here stays viewable. */
export function ModuleLockBanner() {
  const { pathname } = useLocation()
  const { data } = usePlanQuery()
  const module = moduleForPath(pathname)
  if (!data || !module || data.modules.includes(module)) return null
  const info = data.catalog.find((m) => m.key === module)
  const needed = data.plans.filter((p) => !p.free && p.modules.includes(module)).sort((a, b) => a.pricePerStudent - b.pricePerStudent)
    .at(0)
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200">
      <Lock className="size-4 shrink-0" />
      <span className="min-w-0 flex-1">
        <b>{info?.label ?? 'This page'}</b>{' '}
        {data.removed?.includes(module)
          ? 'is switched off for your school. Contact Schola to switch it back on'
          : needed
            ? `comes with the ${needed.name} plan`
            : "isn't in your plan"}
        . You can look at anything already
        here, but you can't make changes. Staff, students and parents don't see it.
      </span>
      <Link to="/dashboard/plan" className="rounded-md bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700">
        See plans
      </Link>
    </div>
  )
}
