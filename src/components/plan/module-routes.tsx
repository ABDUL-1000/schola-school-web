import type React from 'react'
import { Link, useLocation } from '@tanstack/react-router'
import { Lock } from 'lucide-react'
import { usePlanQuery, type ModuleKey } from '@/hooks/queries/plan.queries'

import { tr } from '@/lib/i18n'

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

/**
 * On a page whose module isn't in the plan, show an upgrade screen instead of the
 * page: viewing, printing and downloading need the plan too, not only changes.
 */
export function ModuleLockGate({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation()
  const { data } = usePlanQuery()
  const module = moduleForPath(pathname)
  if (!data || !module || data.modules.includes(module)) return <>{children}</>
  const info = data.catalog.find((m) => m.key === module)
  const switchedOff = data.removed?.includes(module)
  const needed = data.plans
    .filter((p) => !p.free && p.modules.includes(module))
    .sort((a, b) => a.pricePerStudent - b.pricePerStudent)
    .at(0)
  return (
    <div className="mx-auto flex w-full max-w-lg flex-col items-center rounded-xl border border-amber-300 bg-amber-50 px-6 py-10 text-center text-amber-950 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-100">
      <span className="mb-4 flex size-12 items-center justify-center rounded-full bg-amber-100 text-amber-700 dark:bg-amber-900/60 dark:text-amber-300">
        <Lock className="size-6" />
      </span>
      <h2 className="text-lg font-semibold">{tr('{{value}} is locked', { value: info?.label ?? tr('This page') })}</h2>
      <p className="mt-2 text-sm text-amber-900/80 dark:text-amber-200/80">
        {tr('{{value}} Anything you made here before is kept and comes back when you upgrade. Staff, students and parents don\'t see it either.', { value: switchedOff
          ? tr('It is switched off for your school. Contact Schola to switch it back on.')
          : needed
            ? tr('It comes with the {{name}} plan. Upgrade to use it.', { name: needed.name })
            : tr('It isn\'t in your plan. Upgrade to use it.') })}
      </p>
      {info?.description && <p className="mt-3 text-xs text-amber-900/70 dark:text-amber-200/70">{info.description}</p>}
      {!switchedOff && (
        <Link to="/dashboard/plan" className="mt-6 rounded-md bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700">
          {tr('See plans')}
        </Link>
      )}
    </div>
  )
}
