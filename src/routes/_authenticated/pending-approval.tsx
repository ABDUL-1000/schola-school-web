import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useEffect } from 'react'
import {
  CheckCircle2,
  Circle,
  Clock,
  Loader2,
  LogOut,
  Mail,
  PartyPopper,
  RefreshCw,
  XCircle,
} from 'lucide-react'
import { AuthLayout } from '@/components/auth/auth-layout'
import { Button } from '@/components/ui/button'
import { useAuthStore } from '@/api'
import { useOnboardingStatusQuery } from '@/hooks/queries/onboarding.queries'

import { tr } from '@/lib/i18n'

export const Route = createFileRoute('/_authenticated/pending-approval')({
  component: PendingApprovalPage,
})

const SUPPORT_EMAIL = 'schola.com.ng@gmail.com'

/**
 * Shown right after a school verifies its email. Sign-up stops here until the
 * Schola team approves the application; then the school continues to setup
 * (profile, branches, academic session). The page checks by itself every 30s.
 */
function PendingApprovalPage() {
  const navigate = useNavigate()
  const logout = useAuthStore((s) => s.logout)
  const { data: status, isLoading, isFetching, refetch, error } = useOnboardingStatusQuery({ poll: true })

  // Approved → continue to setup (or the dashboard if setup is already done).
  useEffect(() => {
    if (!status?.approved) return
    navigate({ to: status.nextStep ? `/onboarding/${status.nextStep}` : '/dashboard', replace: true })
  }, [status, navigate])

  const signOut = () => {
    logout()
    window.location.href = '/login?logged_out=1'
  }

  const suspended = !!status?.suspended
  const rejected = !suspended && status?.onboardingStatus === 'REJECTED'

  return (
    <AuthLayout
      title={suspended ? tr('Account suspended') : rejected ? tr('Application not approved') : tr('Application submitted')}
      description={
        suspended
          ? tr('Access to your school on Schola is paused.')
          : rejected
            ? tr('The Schola team has reviewed your school registration.')
            : tr('You\'re all set for now. We\'ll take it from here.')
      }
    >
      {isLoading || !status ? (
        error ? (
          <div className="space-y-4 text-center">
            <p className="text-sm text-muted-foreground">{(error as any)?.message || tr('Could not load your status.')}</p>
            <Button variant="outline" onClick={() => refetch()}>{tr('Try again')}</Button>
          </div>
        ) : (
          <Loader2 className="mx-auto size-6 animate-spin text-primary" />
        )
      ) : suspended ? (
        <div className="space-y-6">
          <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4">
            <div className="flex items-center gap-2 font-semibold text-destructive">
              <XCircle className="size-5" />{' '}{tr('{{schoolName}} is suspended', { schoolName: status.schoolName })}
            </div>
            {status.lockReason && <p className="mt-2 text-sm">{status.lockReason}</p>}
            <p className="mt-2 text-sm text-muted-foreground">
              {tr('Your staff, students and parents can\'t sign in until the account is reactivated. Your data is kept safe. To resolve this, write to')}
              <a className="font-medium text-foreground underline" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button variant="outline" className="flex-1" onClick={() => refetch()} disabled={isFetching}>
              <RefreshCw className={`me-2 size-4 ${isFetching ? 'animate-spin' : ''}`} />{' '}{tr('Check again')}
            </Button>
            <Button variant="ghost" className="flex-1" onClick={signOut}>
              <LogOut className="me-2 size-4" />{' '}{tr('Sign out')}
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {rejected ? (
            <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4">
              <div className="flex items-center gap-2 font-semibold text-destructive">
                <XCircle className="size-5" />{' '}{tr('Not approved')}
              </div>
              <p className="mt-2 text-sm">{status.rejectionReason || 'Your registration details could not be verified.'}</p>
              <p className="mt-2 text-sm text-muted-foreground">
                {tr('If you think this is a mistake, reply to the email we sent you or write to')}
                <a className="font-medium text-foreground underline" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
              </p>
            </div>
          ) : (
            <>
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4">
                <div className="flex items-center gap-2 font-semibold text-emerald-700 dark:text-emerald-400">
                  <PartyPopper className="size-5" />{' '}{tr('Congratulations, your application is in!')}
                </div>
                <p className="mt-2 text-sm text-muted-foreground">
                  <span className="font-medium text-foreground">{status.schoolName}</span>{' '}{tr('has been submitted to Schola for review. We usually review applications within one working day.')}
                </p>
              </div>

              <div className="flex gap-3 rounded-xl border bg-muted/40 p-4">
                <Mail className="mt-0.5 size-5 shrink-0 text-primary" />
                <p className="text-sm text-muted-foreground">
                  {tr('We\'ve emailed')}{' '}<span className="font-medium text-foreground">{status.email}</span>{' '}{tr('a confirmation. Once you\'re approved, we\'ll email you a link to sign in and finish setting up your school: branches, academic session and classes. You can also leave this page open, as it updates by itself.')}
                </p>
              </div>
            </>
          )}

          <ul className="space-y-2 text-sm">
            <Step done label={tr('School account created')} />
            <Step done={status.isVerified} label={tr('Email verified')} />
            <Step done={status.approved} pending={!rejected} failed={rejected} label={tr('Approved by Schola')} />
            <Step done={false} label={tr('Set up branches, session and classes (after approval)')} />
          </ul>

          <div className="flex flex-col gap-2 sm:flex-row">
            <Button variant="outline" className="flex-1" onClick={() => refetch()} disabled={isFetching}>
              <RefreshCw className={`me-2 size-4 ${isFetching ? 'animate-spin' : ''}`} />{' '}{tr('Check status')}
            </Button>
            <Button variant="ghost" className="flex-1" onClick={signOut}>
              <LogOut className="me-2 size-4" />{' '}{tr('Sign out')}
            </Button>
          </div>
        </div>
      )}
    </AuthLayout>
  )
}

function Step({ done, pending, failed, label }: { done: boolean; pending?: boolean; failed?: boolean; label: string }) {
  return (
    <li className="flex items-center gap-2">
      {done ? (
        <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
      ) : failed ? (
        <XCircle className="size-4 shrink-0 text-destructive" />
      ) : pending ? (
        <Clock className="size-4 shrink-0 text-amber-500" />
      ) : (
        <Circle className="size-4 shrink-0 text-muted-foreground" />
      )}
      <span className={done ? '' : 'text-muted-foreground'}>{label}</span>
    </li>
  )
}
