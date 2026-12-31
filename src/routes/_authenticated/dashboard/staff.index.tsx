import { useState } from 'react'
import { createFileRoute, useNavigate, Link } from '@tanstack/react-router'
import {
  useStaffsQuery,
  useCreateStaffMutation,
  useEditStaffMutation,
  useDeleteStaffsMutation,
  useBulkCreateStaffMutation,
  useResendStaffInviteMutation,
} from '@/hooks/queries/staff.queries'
import { api } from '@/lib/api'
import { useQuery } from '@tanstack/react-query'
import { useAuth } from '@/auth'
import { useBranchesQuery } from '@/hooks/queries/branch.queries'
import type { Staff, CreateStaffDTO, Branch } from '@/types'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { designationLabel, initialDesignations } from '@/components/staff-designations-field'
import { Checkbox } from '@/components/ui/checkbox'
import { DataTable } from '@/components/ui/data-table'
import type { ColumnDef } from '@tanstack/react-table'
import { AppDrawer } from '@/components/ui/app-drawer'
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
import { toast } from '@/lib/toast'
import { Pencil, Eye, Mail, FileSpreadsheet, KeyRound, BookOpen, FileSignature, CalendarOff, Wallet } from 'lucide-react'
import { EntityCard } from '@/components/entity-card'
import { CustomSelect } from '@/components/ui/custom-select'
import { useRequireProfileCompletion } from '@/components/profile-completion-alert'
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { StaffContractTab } from '@/components/staff-contract-tab'
import { BulkImportModal } from '@/components/bulk-import/BulkImportModal'
import { StaffLoginDialog, type StaffLoginTarget } from '@/components/staff-login-dialog'
import { staffStatusLabel } from '@/components/staff-leaving-dialog'
import { ApplicationLinkPill, PendingTabLabel, StaffQueue, useApplicationsOverview } from '@/components/applications/applications-manager'
import { RecruitmentHome } from '@/components/recruitment/vacancy-list'
import { BranchSelect } from '@/components/pickers'

import { tr } from '@/lib/i18n'

export const Route = createFileRoute('/_authenticated/dashboard/staff/')({
  validateSearch: (s: Record<string, unknown>): { tab?: 'pending' | 'recruitment' } =>
    s.tab === 'pending' || s.tab === 'recruitment' ? { tab: s.tab } : {},
  component: StaffPage,
})

const emptyForm: CreateStaffDTO = {
  branchId: '',
  fullname: '',
  email: '',
  phone: '',
  roles: 'TEACHER',
  jobTitle: '',
  departmentId: '',
}

function StaffPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { tab } = Route.useSearch()
  const [loginFor, setLoginFor] = useState<StaffLoginTarget | null>(null)
  const applications = useApplicationsOverview('school')
  const [search, setSearch] = useState('')
  const [filterBranchId, setFilterBranchId] = useState('')
  const [selectedIds, setSelectedIds] = useState<Array<string>>([])
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false)
  const [bulkUploadOpen, setBulkUploadOpen] = useState(false)

  const { data: branches } = useBranchesQuery()
  const { data: deptData } = useQuery({
    queryKey: ['departments'],
    queryFn: async () => {
      const res = await api.get('/school/department')
      return res.data
    },
  })
  const departments = deptData?.departments || []

  const { data: paginatedStaffs, isLoading } = useStaffsQuery(
    filterBranchId || undefined,
    page,
    pageSize,
  )

  const staffs = paginatedStaffs?.data || []
  const pagination = paginatedStaffs?.pagination
  const createMutation = useCreateStaffMutation()
  const bulkCreateMutation = useBulkCreateStaffMutation()
  const editMutation = useEditStaffMutation()
  const deleteMutation = useDeleteStaffsMutation()
  const resendMutation = useResendStaffInviteMutation()
  const requireCompleteProfile = useRequireProfileCompletion()

  const filteredStaffs = staffs.filter(
    (s: Staff) =>
      s.fullname.toLowerCase().includes(search.toLowerCase()) ||
      s.email?.toLowerCase().includes(search.toLowerCase()),
  )

  const columns: Array<ColumnDef<Staff>> = [
    {
      id: 'select',
      header: ({ table }) => (
        <Checkbox
          checked={table.getIsAllPageRowsSelected()}
          onCheckedChange={(value) => table.toggleAllPageRowsSelected(!!value)}
          aria-label={tr('Select all')}
        />
      ),
      cell: ({ row }) => (
        <Checkbox
          checked={row.getIsSelected()}
          onCheckedChange={(value) => row.toggleSelected(!!value)}
          aria-label={tr('Select row')}
        />
      ),
      enableSorting: false,
      enableHiding: false,
    },
    {
      accessorKey: 'fullname',
      header: 'Name',
      cell: ({ row }) => (
        <div className="font-medium">{row.getValue("fullname")}</div>
      ),
    },
    {
      accessorKey: 'roles',
      header: 'Staff type',
      // Admin / Bursar / Exam officer (can hold several), form master, or plain staff.
      cell: ({ row }) => {
        const staff = row.original as any
        const roles = initialDesignations(staff)
        const formClass = staff.teaching?.formClass?.name as string | undefined
        return (
          <div className="flex flex-wrap gap-1">
            {roles.map((d) => (
              <Badge key={d} variant={d === 'ADMIN' ? 'default' : 'secondary'}>
                {designationLabel(d)}
              </Badge>
            ))}
            {formClass && <Badge variant="outline">{tr('Form master')}</Badge>}
            {!roles.length && !formClass && <span className="text-sm text-muted-foreground">{tr('Staff')}</span>}
          </div>
        )
      },
    },
    {
      id: 'branch',
      header: 'Branch',
      cell: ({ row }) => row.original.branch?.name || '—',
    },
    {
      id: 'teaching',
      header: 'Teaches',
      cell: ({ row }) => {
        const t = (row.original as any).teaching as
          | { subjects: number; classes: number; formClass: { name: string } | null }
          | undefined
        if (!t) return '—'
        return (
          <button
            type="button"
            className="text-start text-sm hover:underline"
            onClick={() => navigate({ to: `/dashboard/staff/${row.original.id}` })}
            title={tr('See subjects and classes')}
          >
            {t.subjects || t.classes ? (
              <span>
                {tr('{{subjects}} subject{{value}} · {{classes}} class{{value2}}', { subjects: t.subjects, value: t.subjects === 1 ? '' : 's', classes: t.classes, value2: t.classes === 1 ? '' : 'es' })}
              </span>
            ) : (
              <span className="text-muted-foreground">{tr('Nothing yet')}</span>
            )}
            {t.formClass && <span className="block text-xs text-muted-foreground">{tr('Form master: {{name}}', { name: t.formClass.name })}</span>}
          </button>
        )
      },
    },
    {
      id: 'employmentType',
      header: 'Type',
      cell: ({ row }) => {
        const staff = row.original as any;
        return (
          <span className="text-muted-foreground text-sm">
            {staff.contract?.employmentType ? staff.contract.employmentType.replace('_', ' ') : tr('Not Set')}
          </span>
        )
      },
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ row }) => {
        const staff = row.original as any;
        const status = row.getValue('status');
        const isIncomplete =
          status !== 'ACTIVE' && status !== 'INACTIVE' &&
          (staff.contract
            ? !staff.contract.baseSalary || !staff.contract.startDate
            : true);
        
        return (
          <div className="flex flex-col gap-1 items-start">
            <Badge
              variant={
                status === 'ACTIVE' ? 'default' : 'destructive'
              }
            >
              {staffStatusLabel(status as string)}
            </Badge>
            {isIncomplete && (
              <Badge variant="outline" className="text-amber-600 border-amber-600/30 bg-amber-50 whitespace-nowrap">
                {tr('Contract Incomplete')}
              </Badge>
            )}
          </div>
        )
      },
    },
    {
      id: 'actions',
      header: () => <div className="text-end">{tr('Actions')}</div>,
      cell: ({ row }) => {
        const staff = row.original as any;
        return (
          <div className="flex items-center justify-end gap-1">
            {!staff.isVerified && (
              <Button
                variant="ghost"
                size="icon"
                className="size-8"
                onClick={() => handleResendInvite(staff.id)}
                title={tr('Send Invitation')}
                disabled={resendMutation.isPending}
              >
                <Mail className="size-4 text-muted-foreground hover:text-foreground" />
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              className="size-8"
              onClick={() => openView(row.original)}
              title={tr('View details')}
            >
            <Eye className="size-4 text-muted-foreground hover:text-foreground" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="size-8"
            onClick={() => setLoginFor({ id: staff.id, fullname: staff.fullname, email: staff.email })}
            title={tr('Sign-in details (email / password)')}
            aria-label={tr('Sign-in details')}
          >
            <KeyRound className="size-4 text-muted-foreground hover:text-foreground" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="size-8"
            onClick={() => openEdit(row.original)}
            title={tr('Edit staff')}
          >
            <Pencil className="size-4 text-muted-foreground hover:text-foreground" />
          </Button>
        </div>
        )
      },
    },
  ]

  // Adding one staff member shouldn't wait for the school's address/logo
  // (those matter for printed documents); bulk upload still asks for them.
  const openCreate = () => {
    navigate({ to: '/dashboard/staff/new' })
  }

  const openEdit = (staff: Staff) => {
    navigate({ to: `/dashboard/staff/${staff.id}/edit` })
  }

  const openView = (staff: Staff) => {
    navigate({ to: `/dashboard/staff/${staff.id}` })
  }

  /** The staff member as a person card, with everything you can do for them. */
  const staffCard = (row: Staff) => {
    const staff = row as any
    const roles = initialDesignations(staff)
    const formClass = staff.teaching?.formClass?.name as string | undefined
    const t = staff.teaching as { subjects: number; classes: number } | undefined
    const openTab = (name: 'details' | 'contract' | 'leaves' | 'payroll') => () =>
      navigate({ to: '/dashboard/staff/$staffId', params: { staffId: staff.id }, search: { tab: name } })
    return (
      <EntityCard
        kind="person"
        title={staff.fullname}
        subtitle={roles.length ? roles.map((d) => designationLabel(d)).join(', ') : formClass ? tr('Form master: {{name}}', { name: formClass }) : tr('Staff')}
        photo={staff.profileImage}
        status={staff.status === 'ACTIVE' ? 'ok' : staff.isVerified === false ? 'warn' : 'off'}
        meta={t && (t.subjects || t.classes) ? [{ icon: <BookOpen />, label: tr('{{s}} subjects · {{c}} classes', { s: t.subjects, c: t.classes }) }] : []}
        actions={[
          { label: tr('View profile'), icon: <Eye />, onSelect: () => openView(row) },
          { label: tr('Contract'), icon: <FileSignature />, onSelect: openTab('contract') },
          { label: tr('Leave'), icon: <CalendarOff />, onSelect: openTab('leaves') },
          { label: tr('Payroll'), icon: <Wallet />, onSelect: openTab('payroll') },
          { label: tr('Sign-in details'), icon: <KeyRound />, onSelect: () => setLoginFor({ id: staff.id, fullname: staff.fullname, email: staff.email }), separated: true },
          ...(!staff.isVerified ? [{ label: tr('Send invitation'), icon: <Mail />, onSelect: () => handleResendInvite(staff.id) }] : []),
          { label: tr('Edit staff'), icon: <Pencil />, onSelect: () => openEdit(row) },
        ]}
      />
    )
  }

  const handleBatchDelete = () => {
    if (selectedIds.length === 0) return

    deleteMutation.mutate(selectedIds, {
      onSuccess: () => {
        toast.success(tr('{{length}} staff member(s) deleted', { length: selectedIds.length }))
        setSelectedIds([])
        setDeleteConfirmOpen(false)
      },
      onError: (err: any) => {
        toast.error(err?.message || tr('Failed to delete'))
        setDeleteConfirmOpen(false)
      },
    })
  }

  const handleResendInvite = (staffId: string) => {
    resendMutation.mutate(staffId, {
      onSuccess: () => {
        toast.success(tr('Invitation sent successfully'))
      },
      onError: (err: any) => {
        toast.error(err.response?.data?.message || tr('Failed to send invitation'))
      },
    })
  }

  const isPending = createMutation.isPending || editMutation.isPending

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{tr('Staff / Teachers')}</h1>
        <p className="text-muted-foreground text-sm">
          {tr('Manage staff members across your school branches')}
        </p>
      </div>

      <Tabs
        value={tab ?? 'staff'}
        onValueChange={(v) => navigate({ to: '/dashboard/staff', search: v === 'pending' || v === 'recruitment' ? { tab: v } : {}, replace: true })}
        className="w-full space-y-6"
      >
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <TabsList>
            <TabsTrigger value="staff">{tr('All staff')}</TabsTrigger>
            <TabsTrigger value="pending">
              <PendingTabLabel label={tr('Pending applications')} count={applications.pendingStaff} />
            </TabsTrigger>
            <TabsTrigger value="recruitment">{tr('Recruitment')}</TabsTrigger>
          </TabsList>
          {tab !== 'recruitment' && <ApplicationLinkPill link={applications.staffLink} label={tr('Staff registration link')} />}
        </div>

      <TabsContent value="staff" className="space-y-6">
      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <BranchSelect
            allowAll
            className="w-[260px]"
            value={filterBranchId}
            onChange={(value) => {
              setFilterBranchId(value)
              setSelectedIds([])
            }}
          />
          <Input
            placeholder={tr('Search staff...')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-9 w-[220px]"
          />
        </div>
        <div className="flex items-center gap-2">
          {selectedIds.length > 0 && (
            <AlertDialog
              open={deleteConfirmOpen}
              onOpenChange={setDeleteConfirmOpen}
            >
              <AlertDialogTrigger asChild>
                <Button
                  variant="destructive"
                  size="sm"
                  disabled={deleteMutation.isPending}
                >
                  {deleteMutation.isPending
                    ? 'Deleting...'
                    : `Delete selected (${selectedIds.length})`}
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>{tr('Are you absolutely sure?')}</AlertDialogTitle>
                  <AlertDialogDescription>
                    {tr('This action cannot be undone. This will permanently delete {{length}} staff member(s) and remove their data from our servers.', { length: selectedIds.length })}
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>{tr('Cancel')}</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={handleBatchDelete}
                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  >
                    {tr('Delete Staff')}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
          <Button
            variant="outline"
            className="gap-2"
            onClick={() => requireCompleteProfile(() => setBulkUploadOpen(true))}
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            {tr('Bulk Upload Staff')}
          </Button>
          <Button onClick={openCreate}>{tr('+ Add Staff')}</Button>
        </div>
      </div>

      {/* Table */}
      <DataTable
        columns={columns}
        data={filteredStaffs}
        pagination={pagination}
        isLoading={isLoading}
        onPageChange={setPage}
        onPageSizeChange={setPageSize}
        selectedRowIds={selectedIds}
        onRowSelectionChange={setSelectedIds}
        grid={{ storageKey: 'school-staff', render: staffCard }}
      />
      </TabsContent>

        <TabsContent value="pending" className="mt-0">
          <StaffQueue mode="school" />
        </TabsContent>
        <TabsContent value="recruitment" className="mt-0">
          <RecruitmentHome />
        </TabsContent>
      </Tabs>

      <StaffLoginDialog staff={loginFor} onClose={() => setLoginFor(null)} />

      {/* Bulk Import Modal */}
      <BulkImportModal
        open={bulkUploadOpen}
        onOpenChange={setBulkUploadOpen}
        type="staff"
        branches={branches || []}
        schoolName={(user as any)?.schoolName || (user as any)?.fullname || 'School'}
        defaultBranchId={filterBranchId || undefined}
        onImportStaff={async ({ branchId, staffMembers }) => {
          await bulkCreateMutation.mutateAsync({ branchId, staffs: staffMembers })
        }}
      />
    </div>
  )
}


