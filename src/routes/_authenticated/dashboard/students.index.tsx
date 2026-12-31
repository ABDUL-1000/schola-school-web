import { useState } from 'react'
import { createFileRoute, useNavigate, Link } from '@tanstack/react-router'
import {
  useStudentsQuery,
  useReassignStudentMutation,
  useDeleteStudentsMutation,
  useBulkImportStudentsMutation,
} from '@/hooks/queries/student.queries'
import { BulkImportModal } from '@/components/bulk-import/BulkImportModal'
import { useBranchesQuery } from '@/hooks/queries/branch.queries'
import { useClassesQuery } from '@/hooks/queries/class.queries'
import type { StudentItem } from '@/hooks/api/student.api'
import type { ClassItem } from '@/hooks/api/class.api'
import type { Branch } from '@/types'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import { DataTable } from '@/components/ui/data-table'
import type { ColumnDef } from '@tanstack/react-table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ApplicationLinkPill, EnrolmentQueue, PendingTabLabel, useApplicationsOverview } from '@/components/applications/applications-manager'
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
import { Pencil, Eye, ArrowRightLeft, FileSpreadsheet, Users, HeartPulse, FolderOpen, Wallet } from 'lucide-react'
import { EntityCard } from '@/components/entity-card'
import { CustomSelect } from '@/components/ui/custom-select'
import { useRequireProfileCompletion } from '@/components/profile-completion-alert'
import { useAuth } from '@/auth'
import { BranchSelect, ClassSelect } from '@/components/pickers'

import { tr } from '@/lib/i18n'

export const Route = createFileRoute('/_authenticated/dashboard/students/')({
  /** ?tab=pending opens the queue; ?branchId=&classId= open the list on a class (from the class folder). */
  validateSearch: (s: Record<string, unknown>): { tab?: 'pending'; branchId?: string; classId?: string } => ({
    ...(s.tab === 'pending' ? { tab: 'pending' as const } : {}),
    ...(typeof s.branchId === 'string' && s.branchId ? { branchId: s.branchId } : {}),
    ...(typeof s.classId === 'string' && s.classId ? { classId: s.classId } : {}),
  }),
  component: StudentsPage,
})

function StudentsPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { tab, branchId: branchFromLink, classId: classFromLink } = Route.useSearch()
  const applications = useApplicationsOverview('school')
  const [search, setSearch] = useState('')
  const [filterBranchId, setFilterBranchId] = useState(branchFromLink ?? '')
  const [filterClassId, setFilterClassId] = useState(classFromLink ?? '')
  const [selectedIds, setSelectedIds] = useState<Array<string>>([])
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)

  // CRUD state
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false)
  const [bulkModalOpen, setBulkModalOpen] = useState(false)

  // Reassign state
  const [reassignDrawerOpen, setReassignDrawerOpen] = useState(false)
  const [reassignStudentId, setReassignStudentId] = useState('')
  const [reassignStudentName, setReassignStudentName] = useState('')
  const [reassignBranchId, setReassignBranchId] = useState('')
  const [reassignClassId, setReassignClassId] = useState('')



  // Queries
  const { data: branches } = useBranchesQuery()
  const { data: paginatedStudents, isLoading } = useStudentsQuery(
    filterBranchId || undefined,
    filterClassId || undefined,
    page,
    pageSize,
  )

  const students = paginatedStudents?.data || []
  const pagination = paginatedStudents?.pagination
  const { data: paginatedFilterClasses } = useClassesQuery(
    filterBranchId || undefined,
  )
  const filterClasses = paginatedFilterClasses?.data || []


  // Classes for the reassign drawer
  const { data: paginatedReassignClasses } = useClassesQuery(
    reassignBranchId || undefined,
  )
  const reassignClasses = paginatedReassignClasses?.data || []

  // Mutations
  const reassignMutation = useReassignStudentMutation()
  const deleteMutation = useDeleteStudentsMutation()
  const bulkImportMutation = useBulkImportStudentsMutation()
  const requireCompleteProfile = useRequireProfileCompletion()

  const filteredStudents = students.filter(
    (s: StudentItem) =>
      s.fullname.toLowerCase().includes(search.toLowerCase()) ||
      s.regNumber.toLowerCase().includes(search.toLowerCase()) ||
      s.email?.toLowerCase().includes(search.toLowerCase()),
  )

  const columns: Array<ColumnDef<StudentItem>> = [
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
      cell: ({ row }) => {
        const parts = String(row.getValue('fullname') || '').trim().split(/\s+/)
        const displayName = parts.length > 2 ? `${parts[0]} ${parts[parts.length - 1]}` : parts.join(' ')
        return <div className="font-medium">{displayName}</div>
      },
    },
    {
      accessorKey: 'regNumber',
      header: 'Reg Number',
      cell: ({ row }) => (
        <div className="font-mono text-xs">
          {row.getValue('regNumber') || '—'}
        </div>
      ),
    },
    {
      id: 'class',
      header: 'Class',
      cell: ({ row }) => (
        <Badge variant="secondary">{row.original.class?.name || "—"}</Badge>
      ),
    },
    {
      id: 'branch',
      header: 'Branch',
      cell: ({ row }) => row.original.branch?.name || '—',
    },
    {
      id: 'department',
      header: 'Department',
      cell: ({ row }) => row.original.department?.name || '—',
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ row }) => (
        <Badge
          variant={
            row.getValue('status') === 'ACTIVE' ? 'default' : 'destructive'
          }
        >
          {row.getValue('status')}
        </Badge>
      ),
    },
    {
      id: 'actions',
      header: () => <div className="text-end">{tr('Actions')}</div>,
      cell: ({ row }) => (
        <div className="flex items-center justify-end gap-1">
          <Button
            variant="ghost"
            size="icon"
            className="size-8"
            onClick={() => navigate({ to: `/dashboard/students/${row.original.id}` })}
            title={tr('View details')}
          >
            <Eye className="size-4 text-muted-foreground hover:text-foreground" />
          </Button>
          <Link to={`/dashboard/students/${row.original.id}/edit`}>
            <Button
              variant="ghost"
              size="icon"
              className="size-8"
              title={tr('Edit student')}
            >
              <Pencil className="size-4 text-muted-foreground hover:text-foreground" />
            </Button>
          </Link>
          <Button
            variant="ghost"
            size="icon"
            className="size-8"
            onClick={() => openReassign(row.original)}
            title={tr('Reassign student')}
          >
            <ArrowRightLeft className="size-4 text-muted-foreground hover:text-foreground" />
          </Button>
        </div>
      ),
    },
  ]

  // Adding one student shouldn't wait for the school's address/logo
  // (those matter for printed documents); bulk upload still asks for them.
  const openCreate = () => {
    navigate({ to: '/dashboard/students/new' })
  }

  /** The student as a person card, with everything you can do for them. */
  const studentCard = (student: StudentItem) => {
    const st = student as any
    const openTab = (name: 'bio-data' | 'guardians' | 'health' | 'documents' | 'payments') => () =>
      navigate({ to: '/dashboard/students/$studentId', params: { studentId: student.id }, search: { tab: name } })
    const parts = String(student.fullname || '').trim().split(/\s+/)
    const shortName = parts.length > 2 ? `${parts[0]} ${parts.at(-1)}` : parts.join(' ')
    return (
      <EntityCard
        kind="person"
        title={shortName}
        subtitle={[st.class?.name, st.regNumber].filter(Boolean).join(' · ')}
        photo={st.profileImage ?? st.passport ?? null}
        status={st.status === 'ACTIVE' ? 'ok' : 'off'}
        actions={[
          { label: tr('View profile'), icon: <Eye />, onSelect: openTab('bio-data') },
          { label: tr('Guardians'), icon: <Users />, onSelect: openTab('guardians') },
          { label: tr('Payments'), icon: <Wallet />, onSelect: openTab('payments') },
          { label: tr('Health'), icon: <HeartPulse />, onSelect: openTab('health') },
          { label: tr('Documents'), icon: <FolderOpen />, onSelect: openTab('documents') },
          { label: tr('Move to another class'), icon: <ArrowRightLeft />, onSelect: () => openReassign(student), separated: true },
          { label: tr('Edit student'), icon: <Pencil />, onSelect: () => navigate({ to: `/dashboard/students/${student.id}/edit` }) },
        ]}
      />
    )
  }

  const openReassign = (student: StudentItem) => {
    setReassignStudentId(student.id)
    setReassignStudentName(student.fullname)
    setReassignBranchId(student.branchId)
    setReassignClassId('')
    setReassignDrawerOpen(true)
  }



  const handleReassign = () => {
    if (!reassignClassId) return

    reassignMutation.mutate(
      {
        studentId: reassignStudentId,
        data: {
          classId: reassignClassId,
          branchId: reassignBranchId,
        },
      },
      {
        onSuccess: () => {
          toast.success(tr('Student reassigned'))
          setReassignDrawerOpen(false)
        },
        onError: (err: any) =>
          toast.error(err?.message || tr('Failed to reassign')),
      },
    )
  }

  const handleBatchDelete = () => {
    if (selectedIds.length === 0) return

    deleteMutation.mutate(selectedIds, {
      onSuccess: () => {
        toast.success(tr('{{length}} student(s) deleted', { length: selectedIds.length }))
        setSelectedIds([])
        setDeleteConfirmOpen(false)
      },
      onError: (err: any) => {
        toast.error(err?.message || tr('Failed to delete'))
        setDeleteConfirmOpen(false)
      },
    })
  }

  const handleDeleteSingle = (studentId: string) => {
    deleteMutation.mutate([studentId], {
      onSuccess: () => {
        toast.success(tr('Student deleted'))
        setSelectedIds((prev) => prev.filter((id) => id !== studentId))
      },
      onError: (err: any) => toast.error(err?.message || tr('Failed to delete')),
    })
  }

  // const toggleSelect = (id: string) => {
  //   setSelectedIds((prev) =>
  //     prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
  //   )
  // }

  // const toggleSelectAll = () => {
  //   if (!filteredStudents) return
  //   if (selectedIds.length === filteredStudents.length) {
  //     setSelectedIds([])
  //   } else {
  //     setSelectedIds(filteredStudents.map((s: StudentItem) => s.id))
  //   }
  // }


  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{tr('Students')}</h1>
        <p className="text-muted-foreground text-sm">
          {tr('Manage student enrolment, class assignments, and transfers')}
        </p>
      </div>

      {/* Controls */}
      <Tabs
        value={tab === 'pending' ? 'pending' : 'enrolled'}
        onValueChange={(v) => navigate({ to: '/dashboard/students', search: v === 'pending' ? { tab: 'pending' } : {}, replace: true })}
        className="w-full space-y-6"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 flex-wrap">
          <TabsList>
            <TabsTrigger value="enrolled">{tr('Enrolled Students')}</TabsTrigger>
            <TabsTrigger value="pending">
              <PendingTabLabel label={tr('Pending applications')} count={applications.pendingStudents} />
            </TabsTrigger>
          </TabsList>
          
          <div className="flex flex-wrap items-center gap-2">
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
                      {tr('This action cannot be undone. This will permanently delete {{length}} student(s) and remove their data from our servers.', { length: selectedIds.length })}
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>{tr('Cancel')}</AlertDialogCancel>
                    <AlertDialogAction
                      onClick={handleBatchDelete}
                      className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    >
                      {tr('Delete Students')}
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
            <ApplicationLinkPill link={applications.studentLink} label={tr('Enrolment link')} />
            <Button
              variant="outline"
              className="gap-2"
              onClick={() => requireCompleteProfile(() => setBulkModalOpen(true))}
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
              {tr('Bulk Upload')}
            </Button>
            <Button onClick={openCreate}>{tr('+ Add Student')}</Button>
          </div>
        </div>

        <TabsContent value="enrolled" className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <BranchSelect
              allowAll
              className="w-[260px]"
              value={filterBranchId}
              onChange={(value) => {
                setFilterBranchId(value)
                setFilterClassId('')
                setSelectedIds([])
              }}
            />
            <ClassSelect
              allowAll
              className="w-[220px]"
              branchId={filterBranchId || undefined}
              value={filterClassId}
              onChange={(value) => {
                setFilterClassId(value)
                setSelectedIds([])
              }}
            />
            <Input
              placeholder={tr('Search students...')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-9 w-[200px]"
            />
          </div>

          <DataTable
            columns={columns}
            data={filteredStudents}
            pagination={pagination}
            isLoading={isLoading}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
            selectedRowIds={selectedIds}
            onRowSelectionChange={setSelectedIds}
            grid={{ storageKey: 'school-students', render: studentCard }}
          />
        </TabsContent>

        <TabsContent value="pending" className="mt-0">
          <EnrolmentQueue mode="school" />
        </TabsContent>
      </Tabs>



      {/* Reassign Drawer */}
      <AppDrawer
        open={reassignDrawerOpen}
        onOpenChange={setReassignDrawerOpen}
        title={tr('Reassign Student')}
        description={tr('Move {{reassignStudentName}} to a different class', { reassignStudentName: reassignStudentName })}
        footer={
          <>
            <Button
              onClick={handleReassign}
              disabled={reassignMutation.isPending || !reassignClassId}
            >
              {reassignMutation.isPending ? 'Reassigning...' : 'Reassign'}
            </Button>
            <Button
              variant="outline"
              onClick={() => setReassignDrawerOpen(false)}
            >
              {tr('Cancel')}
            </Button>
          </>
        }
      >
        <div className="space-y-2">
          <CustomSelect
            label={tr('Target Branch')}
            value={reassignBranchId}
            onValueChange={(value) => {
              setReassignBranchId(value)
              setReassignClassId('')
            }}
            items={[
              { label: 'Select branch', value: '' },
              ...(branches || []).map((b: Branch) => ({
                label: b.name,
                value: b.id,
              })),
            ]}
          />
        </div>

        <div className="space-y-2 mt-5">
          <CustomSelect
            label={
              <>
                {tr('New Class')}{' '}<span className="text-destructive">*</span>
              </>
            }
            value={reassignClassId}
            onValueChange={setReassignClassId}
            disabled={!reassignBranchId}
            items={[
              {
                label: reassignBranchId
                  ? 'Select new class'
                  : 'Select branch first',
                value: '',
              },
              ...reassignClasses.map((c: ClassItem) => ({
                label: c.name,
                value: c.id,
              })),
            ]}
          />
        </div>
      </AppDrawer>

      {/* Bulk Import Modal */}
      <BulkImportModal
        open={bulkModalOpen}
        onOpenChange={setBulkModalOpen}
        type="student"
        branches={branches || []}
        availableClasses={filterClasses || []}
        schoolName={(user as any)?.schoolName || (user as any)?.fullname || 'School'}
        defaultBranchId={filterBranchId || undefined}
        onImportStudents={async ({ branchId, students }) => {
          return bulkImportMutation.mutateAsync({ branchId, students })
        }}
      />
    </div>
  )
}


