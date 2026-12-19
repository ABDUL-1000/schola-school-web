import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { BookOpen, CalendarRange, ClipboardCheck, ClipboardList, GraduationCap, Landmark, Loader2, Scale, UserCog, Users } from 'lucide-react'
import { cn } from '@/lib/utils'
import { INSTITUTION_LABEL, useInstitution } from '@/components/tertiary/api'
import { StructurePanel } from '@/components/tertiary/structure-panel'
import { CoursesPanel } from '@/components/tertiary/courses-panel'
import { SemestersPanel } from '@/components/tertiary/semesters-panel'
import { RulesPanel } from '@/components/tertiary/rules-panel'
import { SetupChecklist } from '@/components/tertiary/setup-checklist'
import { StudentsPanel } from '@/components/tertiary/students-panel'
import { StaffingPanel } from '@/components/tertiary/staffing-panel'
import { GraduationPanel } from '@/components/tertiary/graduation-panel'
import { RegistrationsReview } from '@/components/tertiary/kit/registrations-review'
import { ResultsBoard } from '@/components/tertiary/kit/results-board'

import { tr } from '@/lib/i18n'

const TABS = [
  { key: 'structure', label: 'Faculties & programmes', icon: Landmark },
  { key: 'courses', label: 'Courses & curriculum', icon: BookOpen },
  { key: 'semesters', label: 'Semesters', icon: CalendarRange },
  { key: 'rules', label: 'Grading rules', icon: Scale },
  { key: 'students', label: 'Students', icon: Users },
  { key: 'staffing', label: 'Lecturers & advisers', icon: UserCog },
  { key: 'registration', label: 'Course registration', icon: ClipboardList },
  { key: 'results', label: 'Results', icon: ClipboardCheck },
  { key: 'graduation', label: 'Graduation', icon: GraduationCap },
] as const
type Tab = (typeof TABS)[number]['key']

export const Route = createFileRoute('/_authenticated/dashboard/tertiary')({
  validateSearch: (s: Record<string, unknown>): { tab?: Tab } => ({ tab: TABS.some((t) => t.key === s.tab) ? (s.tab as Tab) : undefined }),
  component: TertiaryPage,
})

function TertiaryPage() {
  const { tab = 'structure' } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const { data, isLoading } = useInstitution()

  if (isLoading)
    return (
      <div className="flex justify-center p-20">
        <Loader2 className="size-8 animate-spin text-primary" />
      </div>
    )
  if (!data?.tertiary)
    return (
      <div className="mx-auto max-w-lg p-10 text-center">
        <Landmark className="mx-auto size-10 text-muted-foreground" />
        <h1 className="mt-3 text-lg font-semibold">{tr('For universities, polytechnics and colleges')}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{tr('Faculties, courses, credit units and GPA/CGPA are for tertiary institutions. Contact Schola support to set your school up as one.')}</p>
      </div>
    )

  return (
    <div className="space-y-5 p-4 md:p-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{TABS.find((t) => t.key === tab)?.label}</h1>
        <p className="text-sm text-muted-foreground">
          {INSTITUTION_LABEL[data.institutionType]}
        </p>
      </div>
      <SetupChecklist />
      <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
        <div className="inline-flex min-w-max gap-1 border-b">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => void navigate({ search: { tab: t.key }, replace: true })}
              className={cn(
                '-mb-px inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm transition-colors',
                tab === t.key ? 'border-primary font-medium text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              <t.icon className="size-4" /> {t.label}
            </button>
          ))}
        </div>
      </div>
      {tab === 'structure' && <StructurePanel />}
      {tab === 'courses' && <CoursesPanel />}
      {tab === 'semesters' && <SemestersPanel />}
      {tab === 'rules' && <RulesPanel />}
      {tab === 'students' && <StudentsPanel />}
      {tab === 'staffing' && <StaffingPanel />}
      {tab === 'registration' && <RegistrationsReview base="/school/tertiary" />}
      {tab === 'results' && <ResultsBoard base="/school/tertiary" />}
      {tab === 'graduation' && <GraduationPanel />}
    </div>
  )
}
