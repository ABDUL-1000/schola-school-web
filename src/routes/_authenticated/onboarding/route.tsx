import { Navigate, Outlet, createFileRoute } from '@tanstack/react-router'
import { Loader2 } from 'lucide-react'
import { AuthLayout } from '@/components/auth/auth-layout'
import { useOnboardingStore } from '@/hooks/stores/onboarding.store'
import { useOnboardingStatusQuery } from '@/hooks/queries/onboarding.queries'

export const Route = createFileRoute('/_authenticated/onboarding')({
  component: OnboardingLayout,
})

const SCHOOL_STEPS = [
  { id: 1, title: 'School Profile', description: 'Set up category and slug' },
  { id: 2, title: 'Branches', description: 'Configure school branches' },
  { id: 3, title: 'Academic Foundation', description: 'Set up session & terms' },
]
const TERTIARY_STEPS = [
  { id: 1, title: 'Institution Profile', description: 'Type, name and portal link' },
  { id: 2, title: 'Campuses', description: 'Your campuses' },
  { id: 3, title: 'Academic Session', description: 'Session and semesters' },
]

function OnboardingLayout() {
  const step = useOnboardingStore((s) => s.step)
  const kind = useOnboardingStore((s) => s.formData.institutionType)
  const tertiary = !!kind && kind !== 'BASIC_SECONDARY'
  const STEPS = tertiary ? TERTIARY_STEPS : SCHOOL_STEPS
  // Setup opens only after Schola approves the application.
  const { data: status, isLoading } = useOnboardingStatusQuery()
  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="size-6 animate-spin text-primary" />
      </div>
    )
  }
  if (status && !status.approved) return <Navigate to="/pending-approval" replace />

  return (
    <AuthLayout
      title={
        step === 1
          ? 'Tell us about your institution'
          : step === 2
            ? tertiary ? 'Campuses' : 'Branch Configuration'
            : tertiary ? 'Academic Session' : 'Academic Foundation'
      }
      description={
        step === 1
          ? 'Let’s get your institution set up'
          : step === 2
            ? 'Set up your school branches'
            : 'Configure your first academic session'
      }
      stepperSteps={STEPS}
      currentStep={step}
    >
      <Outlet />
    </AuthLayout>
  )
}
