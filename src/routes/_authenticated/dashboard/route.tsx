import { Navigate, Outlet, createFileRoute } from '@tanstack/react-router'
import { NotificationBell } from '@/components/notifications/notification-bell'
import { Loader2 } from 'lucide-react'
import { AppSidebar } from '@/components/app-sidebar'
import { UserNav } from '@/components/user-nav'
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from '@/components/ui/sidebar'
import { Separator } from '@/components/ui/separator'
import { ProfileCompletionAlert } from '@/components/profile-completion-alert'
import { useOnboardingStatusQuery } from '@/hooks/queries/onboarding.queries'
import { PlanBanner } from '@/components/plan/plan-banner'
import { ModuleLockGate } from '@/components/plan/module-routes'
import { UpgradeDialog } from '@/components/plan/upgrade-dialog'
import { useTranslation } from 'react-i18next'
import { useLanguage } from '@/lib/i18n'
import { usePlanLiveUpdates } from '@/hooks/queries/plan.queries'

export const Route = createFileRoute('/_authenticated/dashboard')({
  component: RouteComponent,
})

function RouteComponent() {
  // The language the school or the owner picked (Arabic puts the menu on the right).
  useLanguage('/school')
  const { i18n } = useTranslation()
  // Not approved yet → the "application under review" page. Approved but setup not
  // finished (profile, branches, academic session) → the next setup step.
  const { data: status, isLoading } = useOnboardingStatusQuery()
  // Plan changes (an upgrade, or Schola changing it) show at once everywhere.
  usePlanLiveUpdates()
  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="size-6 animate-spin text-primary" />
      </div>
    )
  }
  if (status && !status.approved) return <Navigate to="/pending-approval" replace />
  if (status?.nextStep) return <Navigate to={`/onboarding/${status.nextStep}`} replace />

  return (
    <SidebarProvider>
      <AppSidebar side={i18n.language === 'ar' ? 'right' : 'left'} />
      <SidebarInset>
        <header className="sticky top-0 z-10 flex h-16 shrink-0 items-center justify-between gap-2 border-b bg-background/95 px-4 transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-12 backdrop-blur">
          <div className="flex items-center gap-2">
            <SidebarTrigger className="-ms-1" />
            <Separator orientation="vertical" className="me-2 h-4" />
          </div>
          <div className="flex items-center gap-4">
            <NotificationBell base="/school" />
            <UserNav />
          </div>
        </header>
        <div className="flex flex-1 flex-col gap-6 px-4 pt-6 pb-6 md:px-8 md:pt-8 md:pb-8">
          <PlanBanner />
          <ModuleLockGate>
            <Outlet />
          </ModuleLockGate>
        </div>
        <ProfileCompletionAlert />
        <UpgradeDialog plansHref="/dashboard/plan" />
      </SidebarInset>
    </SidebarProvider>
  )
}
