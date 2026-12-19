import { createFileRoute, useNavigate, Link } from '@tanstack/react-router'
import { designationLabel, initialDesignations } from '@/components/staff-designations-field'
import { useState } from 'react'
import { useStaffByIdQuery, useDeleteStaffsMutation } from '@/hooks/queries/staff.queries'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Loader2, ArrowLeft, Mail, Phone, Building2, User, FileText, CalendarDays, KeyRound, Pencil, Banknote, Users, BookOpen, LogOut, Undo2 } from 'lucide-react'
import { format } from 'date-fns'
import { toast } from '@/lib/toast'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { z } from 'zod'
import { cn } from '@/lib/utils'
import { StaffContractTab } from '@/components/staff-contract-tab'
import { StaffPayTab } from '@/components/payroll/staff-pay-tab'
import { StaffTeachingPanel } from '@/components/curriculum/staff-teaching-panel'
import { StaffLoginDialog } from '@/components/staff-login-dialog'
import { StaffLeavingDialog, staffStatusLabel, useReinstateStaff } from '@/components/staff-leaving-dialog'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'

import { tr } from '@/lib/i18n'

const tabsSchema = z.object({
  tab: z.enum(['details', 'contract', 'leaves', 'payroll']).catch('details')
})

export const Route = createFileRoute('/_authenticated/dashboard/staff/$staffId/')({
  validateSearch: tabsSchema,
  component: StaffDetailsPage,
})

const STAFF_TABS = [
  { id: 'details', label: 'Details', icon: User },
  { id: 'contract', label: 'Contract', icon: FileText },
  { id: 'leaves', label: 'Leave History', icon: CalendarDays },
  { id: 'payroll', label: 'Payroll', icon: Banknote },
] as const

function DetailRow({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ElementType
  label: string
  value: React.ReactNode
}) {
  return (
    <div className="flex items-start gap-3 py-3">
      <div className="text-muted-foreground mt-0.5 shrink-0">
        <Icon className="size-4" />
      </div>
      <div className="flex flex-col gap-0.5">
        <span className="text-muted-foreground text-xs font-medium uppercase tracking-wider">
          {label}
        </span>
        <span className="text-sm font-medium">{value || '—'}</span>
      </div>
    </div>
  )
}

function StaffDetailsPage() {
  const { staffId } = Route.useParams()
  const { tab } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  
  const handleTabChange = (newTab: string) => {
    navigate({ search: { tab: newTab as any } })
  }
  
  const { data: response, isLoading } = useStaffByIdQuery(staffId)
  const [loginOpen, setLoginOpen] = useState(false)
  const [leavingOpen, setLeavingOpen] = useState(false)
  const deleteMutation = useDeleteStaffsMutation()
  const reinstate = useReinstateStaff(staffId)

  if (isLoading) return <div className="p-8 flex items-center justify-center"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>
  
  const staff = (response as any)?.data || (response as any)?.staff || response
  if (!staff) return <div className="p-8 text-red-500">{tr('Staff not found')}</div>

  const handleDelete = () => {
    deleteMutation.mutate([staff.id], {
      onSuccess: () => {
        toast.success(tr('Staff member deleted'))
        navigate({ to: '/dashboard/staff' })
      },
      onError: (err: any) => {
        toast.error(err.response?.data?.message || tr('Failed to delete staff'))
      },
    })
  }

  const profileImageUrl = staff.profileImage

  return (
    <div className="flex flex-col gap-6 w-full max-w-5xl pb-12">
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Link to="/dashboard/staff">
              <Button variant="ghost" size="icon"><ArrowLeft className="w-5 h-5" /></Button>
            </Link>
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-foreground">
              {tr('Staff Details')}
            </h1>
          </div>
        </div>

        {/* Scrollable Tabs Container with Edge Fade */}
        <div className="relative border-b w-full mt-4">
          <div
            className="overflow-x-auto scrollbar-hide"
            style={{
              maskImage: 'linear-gradient(to right, black 85%, transparent 100%)',
              WebkitMaskImage: 'linear-gradient(to right, black 85%, transparent 100%)',
            }}
          >
            <nav className="flex items-center min-w-max pb-px" aria-label={tr('Staff Tabs')}>
              {STAFF_TABS.map((t) => {
                const isActive = tab === t.id
                return (
                  <button
                    key={t.id}
                    onClick={() => handleTabChange(t.id)}
                    className={cn(
                      'relative px-4 py-2.5 flex items-center gap-2 text-sm font-medium transition-colors whitespace-nowrap outline-none cursor-pointer',
                      isActive
                        ? 'text-foreground bg-accent/50 rounded-t-md'
                        : 'text-muted-foreground hover:text-foreground hover:bg-accent/25 rounded-t-md',
                    )}
                  >
                    <t.icon className="size-4" />
                    <span className="hidden sm:inline-block">{t.label}</span>
                    {isActive && (
                      <span className="absolute -bottom-px start-0 end-0 h-0.5 bg-primary" />
                    )}
                  </button>
                )
              })}
            </nav>
          </div>
        </div>
      </div>

      <div className="py-2 md:py-4 transition-all duration-300">
        <div className="max-w-4xl">
          {/* Avatar + Name Header + Actions */}
          <div className="mb-6 md:mb-8 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
            <div className="flex items-center gap-4 md:gap-5">
              <div className="size-16 md:size-24 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-2xl md:text-4xl shrink-0 overflow-hidden">
                {profileImageUrl ? (
                  <img src={profileImageUrl} alt={staff.fullname} className="w-full h-full object-cover" />
                ) : (
                  staff.fullname.charAt(0).toUpperCase()
                )}
              </div>
              <div className="flex flex-col gap-0.5 md:gap-1 min-w-0">
                <h2 className="text-lg md:text-2xl font-bold truncate">
                  {staff.fullname}
                </h2>
                <div className="flex flex-wrap items-center gap-2 mt-1">
                  <Badge variant={staff.status === 'ACTIVE' ? 'default' : 'destructive'}>
                    {staffStatusLabel(staff.status)}
                  </Badge>
                  <Badge variant="secondary">{tr('Teacher')}</Badge>
                  {initialDesignations(staff).map((d) => (
                    <Badge key={d} variant="default">{designationLabel(d)}</Badge>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 self-start sm:self-auto">
              <Button variant="outline" size="sm" onClick={() => setLoginOpen(true)}>
                <KeyRound className="w-4 h-4 me-2" />{' '}{tr('Sign-in details')}
              </Button>
              <Link to={`/dashboard/staff/${staff.id}/edit`} search={{ tab: tab }}>
                <Button variant="outline" size="sm">
                  <Pencil className="w-4 h-4 me-2" />{' '}{tr('Edit Staff')}
                </Button>
              </Link>
              {staff.status === 'INACTIVE' ? (
                <Button variant="outline" size="sm" onClick={() => reinstate.mutate()} disabled={reinstate.isPending}>
                  <Undo2 className="w-4 h-4 me-2" />{' '}{tr('Bring back')}
                </Button>
              ) : (
                <Button variant="outline" size="sm" className="text-destructive" onClick={() => setLeavingOpen(true)}>
                  <LogOut className="w-4 h-4 me-2" />{' '}{tr('Staff is leaving')}
                </Button>
              )}
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="ghost" size="sm" className="text-muted-foreground">
                    {tr('Delete')}
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>{tr('Delete')}{' '}{staff.fullname}?</AlertDialogTitle>
                    <AlertDialogDescription>
                      {tr('Only for someone added by mistake. Deleting removes everything linked to them, so it\'s refused once they have scores, attendance, exams or payslips. If they\'re leaving the school, use "Staff is leaving" instead.')}
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>{tr('Cancel')}</AlertDialogCancel>
                    <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                      {tr('Delete')}
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          </div>

          {staff.status === 'INACTIVE' && (
            <div className="mb-6 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
              {staff.fullname}{' '}{tr('left the school{{value}}{{value2}}. They can\'t sign in. Their records are kept below.', { value: staff.leftAt ? tr('on {{value}}', { value: format(new Date(staff.leftAt), 'd MMM yyyy') }) : '', value2: staff.leftReason ? ` (${staff.leftReason})` : '' })}
            </div>
          )}

          {/* Details Tab */}
          {tab === 'details' && (
            <div className="flex flex-col gap-8">
              <div className="divide-border grid grid-cols-1 divide-y md:grid-cols-2 md:divide-y-0">
                <div className="divide-border divide-y">
                  <DetailRow icon={Mail} label={tr('Email Address')} value={staff.email} />
                  <DetailRow icon={Phone} label={tr('Phone Number')} value={staff.phone} />
                </div>
                <div className="divide-border divide-y md:ps-8">
                  <DetailRow icon={Building2} label={tr('Branch')} value={staff.branch?.name} />
                  <DetailRow icon={User} label={tr('Department')} value={staff.department?.name} />
                  <DetailRow icon={FileText} label={tr('Job Title')} value={staff.contract?.jobTitle || staff.jobTitle} />
                </div>
              </div>

              {/* Roles & Assignments Section */}
              <div className="pt-6 border-t">
                <StaffTeachingPanel staffId={staff.id} staffName={staff.fullname} />
              </div>
            </div>
          )}

          {/* Contract Tab */}
          {tab === 'contract' && (
            <div className="space-y-4">
              <StaffContractTab staffId={staff.id} />
            </div>
          )}

          {/* Leaves Tab */}
          {tab === 'leaves' && (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">{tr('Leave history will go here.')}</p>
            </div>
          )}

          {/* Payroll Tab */}
          {tab === 'payroll' && (
            <div className="space-y-4">
              <StaffPayTab staffId={staff.id} />
            </div>
          )}
        </div>
      </div>

      <StaffLeavingDialog staffId={staff.id} open={leavingOpen} onClose={() => setLeavingOpen(false)} />
      <StaffLoginDialog
        staff={loginOpen ? { id: staff.id, fullname: staff.fullname, email: staff.email } : null}
        onClose={() => setLoginOpen(false)}
      />
    </div>
  )
}
