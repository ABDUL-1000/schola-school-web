import { useState } from 'react'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import {
  useClassesQuery,
  useCreateClassMutation,
  useEditClassMutation,
  useDeleteClassesMutation,
  useClassLeadsQuery,
  useAssignClassTeacherMutation,
  useRemoveClassTeacherMutation,
} from '@/hooks/queries/class.queries'
import { useBranchesQuery } from '@/hooks/queries/branch.queries'
import { useStaffsQuery } from '@/hooks/queries/staff.queries'
import type {
  ClassItem,
  CreateClassDTO,
  ClassTeacher,
} from '@/hooks/api/class.api'
import type { Branch, Staff } from '@/types'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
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
import {
  BarChart3,
  BookOpen,
  CalendarCheck,
  CalendarClock,
  ClipboardCheck,
  Eye,
  FileSpreadsheet,
  FolderOpen,
  GraduationCap,
  MonitorPlay,
  Pencil,
  Shapes,
  UserCog,
  Wallet,
  Users,
} from 'lucide-react'
import { EntityCard, type EntityNote } from '@/components/entity-card'
import { ClassSubjectsSheet } from '@/components/curriculum/class-subjects-sheet'
import { CustomSelect } from '@/components/ui/custom-select'
import { levelOfName, parseClassName, STAGE_LABEL } from '@/lib/class-names'
import { BranchSelect } from '@/components/pickers'

import { tr } from '@/lib/i18n'
import { confirmDialog } from '@/components/ui/confirm-dialog'
import { SharedSubjectsCard } from '@/components/curriculum/shared-subjects-card'

export const Route = createFileRoute('/_authenticated/dashboard/classes/')({
  component: ClassesPage,
})

const LEVELS = ['Creche', 'Nursery', 'Primary', 'Junior Secondary', 'Senior Secondary']

const emptyForm: CreateClassDTO = {
  branchId: '',
  name: '',
  level: '',
}

function ClassesPage() {
  const navigateTo = useNavigate()
  const [search, setSearch] = useState('')
  const [filterBranchId, setFilterBranchId] = useState('')
  const [filterLevel, setFilterLevel] = useState('')
  const [selectedIds, setSelectedIds] = useState<Array<string>>([])
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)

  // Class CRUD state
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [editingClass, setEditingClass] = useState<ClassItem | null>(null)
  const [form, setForm] = useState<CreateClassDTO>(emptyForm)

  const [viewDrawerOpen, setViewDrawerOpen] = useState(false)
  const [viewingClass, setViewingClass] = useState<ClassItem | null>(null)

  // Class whose subjects are being edited
  const [subjectsClassId, setSubjectsClassId] = useState<string | null>(null)

  // Teacher management state
  const [teacherDrawerOpen, setTeacherDrawerOpen] = useState(false)
  const [managingClassId, setManagingClassId] = useState('')
  const [managingClassName, setManagingClassName] = useState('')
  const [assignStaffId, setAssignStaffId] = useState('')
  const [removeTeacherConfirmOpen, setRemoveTeacherConfirmOpen] =
    useState(false)
  const [teacherToRemove, setTeacherToRemove] = useState<string | null>(null)

  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false)

  // Queries
  const { data: branches } = useBranchesQuery()
  const { data: paginatedClasses, isLoading } = useClassesQuery(
    filterBranchId || undefined,
    filterLevel || undefined,
    page,
    pageSize,
  )

  const classes = paginatedClasses?.data || []
  const pagination = paginatedClasses?.pagination

  const { data: classLeads } = useClassLeadsQuery(managingClassId || undefined)

  // Get the branch of the class being managed for staff filter
  const managingClass = classes.find((c: ClassItem) => c.id === managingClassId)
  const { data: paginatedBranchStaffs } = useStaffsQuery(
    managingClass?.branchId || filterBranchId || undefined,
  )
  const branchStaffs = paginatedBranchStaffs?.data || []

  // Mutations
  const createMutation = useCreateClassMutation()
  const editMutation = useEditClassMutation()
  const deleteMutation = useDeleteClassesMutation()
  const assignTeacherMutation = useAssignClassTeacherMutation()
  const removeTeacherMutation = useRemoveClassTeacherMutation()

  const filteredClasses = classes.filter((c: ClassItem) =>
    c.name.toLowerCase().includes(search.toLowerCase()),
  )

  const columns: Array<ColumnDef<ClassItem>> = [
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
      accessorKey: 'name',
      header: 'Name',
      cell: ({ row }) => (
        <Link to="/dashboard/classes/$classId" params={{ classId: row.original.id }} className="font-medium hover:text-primary hover:underline">
          {row.getValue('name')}
        </Link>
      ),
    },
    {
      accessorKey: 'level',
      header: 'Level',
      cell: ({ row }) => {
        const level = row.getValue('level') as string
        return level ? (
          <Badge variant="secondary">{level}</Badge>
        ) : (
          <span className="text-muted-foreground">—</span>
        )
      },
    },
    {
      id: 'branch',
      header: 'Branch',
      cell: ({ row }) => row.original.branch?.name || '—',
    },
    {
      id: 'students',
      header: () => <div className="text-center">{tr('Students')}</div>,
      cell: ({ row }) => (
        <div className="text-center">{row.original._count?.students ?? 0}</div>
      ),
    },
    {
      id: 'subjects',
      header: () => <div className="text-center">{tr('Subjects')}</div>,
      cell: ({ row }) => {
        const n = (row.original as any)._count?.subjectAssignments ?? 0
        return (
          <div className="text-center">
            <button
              type="button"
              className={n ? 'font-medium text-primary hover:underline' : 'text-muted-foreground hover:underline'}
              onClick={() => setSubjectsClassId(row.original.id)}
            >
              {n || tr('Add')}
            </button>
          </div>
        )
      },
    },
    {
      id: 'fees',
      header: () => <div className="text-center">{tr('School fees')}</div>,
      cell: ({ row }) => {
        const f = row.original.fees
        if (!f) return <div className="text-center text-muted-foreground">—</div>
        return (
          <div className="text-center">
            <button
              type="button"
              className="text-xs hover:underline"
              onClick={() => navigateTo({ to: '/dashboard/classes/$classId', params: { classId: row.original.id }, search: { tab: 'fees' } })}
            >
              {!f.feesSet ? (
                <span className="text-amber-700 dark:text-amber-400">{tr('Fees not set')}</span>
              ) : (
                <>
                  <span className="text-emerald-700 dark:text-emerald-400">{tr('{{n}} paid', { n: f.paidCount })}</span>
                  {' · '}
                  <span className={f.owingCount ? 'font-medium text-destructive' : 'text-muted-foreground'}>{tr('{{n}} owing', { n: f.owingCount })}</span>
                </>
              )}
            </button>
          </div>
        )
      },
    },
    {
      id: 'formMaster',
      header: 'Form master',
      cell: ({ row }) => {
        const lead = (row.original as any).classLeads?.[0]?.staff
        return lead ? <span>{lead.fullname}</span> : <span className="text-muted-foreground">—</span>
      },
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
            onClick={() => openView(row.original)}
            title={tr('View details')}
          >
            <Eye className="size-4 text-muted-foreground hover:text-foreground" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="size-8"
            onClick={() => openEdit(row.original)}
            title={tr('Edit class')}
          >
            <Pencil className="size-4 text-muted-foreground hover:text-foreground" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="size-8"
            onClick={() => setSubjectsClassId(row.original.id)}
            title={tr('Subjects and teachers')}
            aria-label={tr('Subjects and teachers')}
          >
            <BookOpen className="size-4 text-muted-foreground hover:text-foreground" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="size-8"
            onClick={() => openTeachers(row.original)}
            title={tr('Form master')}
            aria-label={tr('Form master')}
          >
            <Users className="size-4 text-muted-foreground hover:text-foreground" />
          </Button>
        </div>
      ),
    },
  ]

  /** The class as a folder: everything about the class is one tap away. */
  const feeLabel = (f: NonNullable<ClassItem['fees']>) =>
    f.feesSet ? tr('{{p}} paid · {{o}} owing', { p: f.paidCount, o: f.owingCount }) : tr('Fees not set')

  const staffNote = (cls: ClassItem): EntityNote | undefined => {
    const st = cls.staffing
    if (!st) return undefined
    if (!st.subjects) return { tone: 'warn', text: tr('No subjects yet'), detail: tr('Add subjects and teachers to this class.') }
    if (!st.noTeacher) return { tone: 'ok', text: tr('All subjects have teachers') }
    const names = st.noTeacherSubjects ?? []
    return {
      tone: 'warn',
      text: tr('{{n}} subjects need a teacher', { n: st.noTeacher }),
      detail: names.length ? tr('No teacher yet: {{list}}', { list: names.join(', ') }) : undefined,
    }
  }

  const classFolder = (cls: ClassItem) => {
    const id = cls.id
    const lead = (cls as any).classLeads?.[0]?.staff?.fullname as string | undefined
    const students = cls._count?.students ?? 0
    const subjects = (cls as any)._count?.subjectAssignments ?? 0
    const go = (to: string, q?: Record<string, unknown>) => navigateTo({ to, search: q } as never)
    return (
      <EntityCard
        kind="folder"
        title={cls.name}
        subtitle={lead ? tr('Form master: {{name}}', { name: lead }) : cls.branch?.name}
        meta={[
          { icon: <GraduationCap />, label: tr('{{n}} students', { n: students }) },
          { icon: <BookOpen />, label: tr('{{n}} subjects', { n: subjects }) },
          ...(cls.fees ? [{ icon: <Wallet />, label: feeLabel(cls.fees) }] : []),
        ]}
        note={staffNote(cls)}
        actions={[
          { label: tr('Open class'), icon: <FolderOpen />, onSelect: () => navigateTo({ to: '/dashboard/classes/$classId', params: { classId: id } }) },
          { label: tr('Students'), icon: <GraduationCap />, onSelect: () => go('/dashboard/students', { branchId: cls.branchId, classId: id }) },
          { label: tr('Subjects & teachers'), icon: <BookOpen />, onSelect: () => setSubjectsClassId(id) },
          { label: tr('Form master'), icon: <UserCog />, onSelect: () => openTeachers(cls) },
          { label: tr('Attendance'), icon: <CalendarCheck />, onSelect: () => go('/dashboard/attendance/students', { classId: id }), separated: true },
          { label: tr('Results'), icon: <BarChart3 />, onSelect: () => go('/dashboard/results', { classId: id }) },
          { label: tr('Class report sheet'), icon: <FileSpreadsheet />, onSelect: () => navigateTo({ to: '/dashboard/classes/$classId', params: { classId: id }, search: { tab: 'report' } }) },
          { label: tr('Exams, tests & quizzes'), icon: <MonitorPlay />, onSelect: () => go('/dashboard/exams', { classId: id }) },
          { label: tr('Question papers status'), icon: <ClipboardCheck />, onSelect: () => navigateTo({ to: '/dashboard/classes/$classId', params: { classId: id }, search: { tab: 'questions' } }) },
          { label: tr('School fees status'), icon: <Wallet />, onSelect: () => navigateTo({ to: '/dashboard/classes/$classId', params: { classId: id }, search: { tab: 'fees' } }) },
          ...(parseClassName(cls.name, cls.level)?.stage === 'SSS'
            ? [{ label: tr('Departments (Science, Arts…)'), icon: <Shapes />, onSelect: () => navigateTo({ to: '/dashboard/classes/$classId', params: { classId: id }, search: { tab: 'departments' } }) }]
            : []),
          { label: tr('Timetable'), icon: <CalendarClock />, onSelect: () => go('/dashboard/timetable', { classId: id }) },
          { label: tr('View details'), icon: <Eye />, onSelect: () => openView(cls), separated: true },
          { label: tr('Edit class'), icon: <Pencil />, onSelect: () => openEdit(cls) },
        ]}
      />
    )
  }

  const openCreate = () => {
    setEditingClass(null)
    setForm({ ...emptyForm, branchId: filterBranchId || '' })
    setDrawerOpen(true)
  }

  const openEdit = (cls: ClassItem) => {
    setEditingClass(cls)
    setForm({
      branchId: cls.branchId,
      name: cls.name,
      level: cls.level || '',
    })
    setDrawerOpen(true)
  }

  const openTeachers = (cls: ClassItem) => {
    setManagingClassId(cls.id)
    setManagingClassName(cls.name)
    setAssignStaffId('')
    setTeacherDrawerOpen(true)
  }

  // Everything about the class lives on its own page.
  const openView = (cls: ClassItem) => {
    void navigateTo({ to: '/dashboard/classes/$classId', params: { classId: cls.id } })
  }

  const handleSave = () => {
    if (!form.name.trim() || !form.branchId) return

    if (editingClass) {
      editMutation.mutate(
        { classId: editingClass.id, data: form },
        {
          onSuccess: () => {
            toast.success(tr('Class updated'))
            setDrawerOpen(false)
          },
          onError: (err: any) =>
            toast.error(err?.message || tr('Failed to update')),
        },
      )
    } else {
      createMutation.mutate(form, {
        onSuccess: () => {
          toast.success(tr('Class created'))
          setDrawerOpen(false)
        },
        onError: (err: any) => toast.error(err?.message || tr('Failed to create')),
      })
    }
  }

  const handleBatchDelete = () => {
    if (selectedIds.length === 0) return

    deleteMutation.mutate(selectedIds, {
      onSuccess: () => {
        toast.success(tr('{{length}} class(es) deleted', { length: selectedIds.length }))
        setSelectedIds([])
        setDeleteConfirmOpen(false)
      },
      onError: (err: any) => {
        toast.error(err?.message || tr('Failed to delete'))
        setDeleteConfirmOpen(false)
      },
    })
  }

  const handleDeleteSingle = (classId: string) => {
    deleteMutation.mutate([classId], {
      onSuccess: () => {
        toast.success(tr('Class deleted'))
        setSelectedIds((prev) => prev.filter((id) => id !== classId))
        setViewDrawerOpen(false)
      },
      onError: (err: any) => toast.error(err?.message || tr('Failed to delete')),
    })
  }

  const handleAssignTeacher = async () => {
    if (!assignStaffId || !managingClassId) return
    // Changing the form master: say who is replaced.
    const current = classLeads?.[0]?.staff
    const replace = !!current && classLeads[0].staffId !== assignStaffId
    if (replace) {
      const next = branchStaffs.find((s: Staff) => s.id === assignStaffId)?.fullname ?? tr('the new teacher')
      const ok = await confirmDialog({
        title: tr('Make {{next}} form master?', { next }),
        description: tr('{{current}} is the form master of {{cls}} now and will be replaced.', { current: current.fullname, cls: managingClassName }),
        confirmText: tr('Replace'),
      })
      if (!ok) return
    }

    assignTeacherMutation.mutate(
      { classId: managingClassId, staffId: assignStaffId, replace },
      {
        onSuccess: () => {
          toast.success(replace ? tr('Form master changed') : tr('Teacher assigned'))
          setAssignStaffId('')
        },
        onError: (err: any) => toast.error(err?.message || tr('Failed to assign')),
      },
    )
  }

  const handleRemoveTeacher = () => {
    if (!teacherToRemove) return

    removeTeacherMutation.mutate(
      { classId: managingClassId, staffId: teacherToRemove },
      {
        onSuccess: () => {
          toast.success(tr('Teacher removed'))
          setRemoveTeacherConfirmOpen(false)
          setTeacherToRemove(null)
        },
        onError: (err: any) => {
          toast.error(err?.message || tr('Failed to remove'))
          setRemoveTeacherConfirmOpen(false)
          setTeacherToRemove(null)
        },
      },
    )
  }

  // const toggleSelect = (id: string) => {
  //   setSelectedIds((prev) =>
  //     prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
  //   )
  // }

  // const toggleSelectAll = () => {
  //   if (!filteredClasses) return
  //   if (selectedIds.length === filteredClasses.length) {
  //     setSelectedIds([])
  //   } else {
  //     setSelectedIds(filteredClasses.map((c: ClassItem) => c.id))
  //   }
  // }

  const isPending = createMutation.isPending || editMutation.isPending

  const updateField = (field: keyof CreateClassDTO, value: string) =>
    setForm((prev) => {
      // Typing the name fills in the level while it's empty or was filled in from the name.
      if (field === 'name' && (!prev.level || prev.level === levelOfName(prev.name))) {
        return { ...prev, name: value, level: levelOfName(value) ?? prev.level }
      }
      return { ...prev, [field]: value }
    })
  const parsedName = parseClassName(form.name)

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{tr('Classes')}</h1>
        <p className="text-muted-foreground text-sm">
          {tr('Manage classes, levels, and class teacher assignments')}
        </p>
      </div>

      {/* Older data: class subjects with more than one teacher */}
      <SharedSubjectsCard />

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
          <CustomSelect
            fieldClassName="w-[180px]"
            value={filterLevel}
            onValueChange={(value) => setFilterLevel(value)}
            items={[
              { label: 'All levels', value: '' },
              ...LEVELS.map((l) => ({ label: l, value: l })),
            ]}
          />
          <Input
            placeholder={tr('Search classes...')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-9 w-[200px]"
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
                    {tr('This will permanently delete {{length}} class(es) and remove associated data from our servers.', { length: selectedIds.length })}
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>{tr('Cancel')}</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={handleBatchDelete}
                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  >
                    {tr('Delete Classes')}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
          <Button onClick={openCreate}>{tr('+ Add Class')}</Button>
        </div>
      </div>

      {/* Table */}
      <DataTable
        columns={columns}
        data={filteredClasses}
        pagination={pagination}
        isLoading={isLoading}
        onPageChange={setPage}
        onPageSizeChange={setPageSize}
        selectedRowIds={selectedIds}
        onRowSelectionChange={setSelectedIds}
        grid={{ storageKey: 'school-classes', render: classFolder }}
      />

      {/* Create/Edit Drawer */}
      <AppDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        title={editingClass ? tr('Edit Class') : tr('New Class')}
        description={
          editingClass
            ? tr('Update class details.')
            : tr('Fill in the details to create a new class.')
        }
        footer={
          <>
            <Button
              onClick={handleSave}
              disabled={isPending || !form.name.trim() || !form.branchId}
            >
              {isPending
                ? 'Saving...'
                : editingClass
                  ? 'Save Changes'
                  : 'Create Class'}
            </Button>
            <Button variant="outline" onClick={() => setDrawerOpen(false)}>
              {tr('Cancel')}
            </Button>
          </>
        }
      >
        <div className="space-y-2">
          <BranchSelect
            label={
              <>
                {tr('Branch')}{' '}<span className="text-destructive">*</span>
              </>
            }
            className="w-full"
            value={form.branchId}
            onChange={(value) => updateField('branchId', value)}
          />
        </div>

        <div className="space-y-2 mt-5">
          <Label>
            {tr('Name')}{' '}<span className="text-destructive">*</span>
          </Label>
          <Input
            placeholder={tr('e.g. JSS 1A, Basic 7 Gold, Middle Basic 2')}
            value={form.name}
            onChange={(e) => updateField('name', e.target.value)}
          />
          {form.name.trim() !== '' && (
            <p className="text-xs text-muted-foreground">
              {parsedName
                ? `Schola reads this as ${STAGE_LABEL[parsedName.stage]}${parsedName.num ? ` ${parsedName.num}` : ''}${parsedName.arm ? ` (arm ${parsedName.arm.toUpperCase()})` : ''}, for promotion order and imports. JSS 1 and Basic 7 are the same class, so use one name per class.`
                : "Schola can't tell which year this is, so set where it moves to on the Promotion page."}
            </p>
          )}
        </div>

        <div className="space-y-2 mt-5">
          <CustomSelect
            label={tr('Level')}
            value={form.level}
            onValueChange={(value) => updateField('level', value)}
            items={[
              { label: 'Select level (optional)', value: '' },
              ...LEVELS.map((l) => ({ label: l, value: l })),
            ]}
          />
        </div>
      </AppDrawer>

      {/* Teacher Management Drawer */}
      <AppDrawer
        open={teacherDrawerOpen}
        onOpenChange={setTeacherDrawerOpen}
        title={tr('Form master')}
        description={tr('A class has one form master, and a teacher can be form master of only one class.')}
        footer={
          <Button variant="outline" onClick={() => setTeacherDrawerOpen(false)}>
            {tr('Close')}
          </Button>
        }
      >
        {/* Assign a form master, or change the current one */}
        {(
        <div className="space-y-2">
          <CustomSelect
            label={classLeads && classLeads.length > 0 ? tr('Change form master') : tr('Form master of {{managingClassName}}', { managingClassName: managingClassName })}
            value={assignStaffId}
            onValueChange={setAssignStaffId}
            items={[
              { label: 'Select staff', value: '' },
              ...branchStaffs
                // Teachers who already lead another class can't be chosen.
                .filter((s: Staff) => (!(s as any).teaching?.formClass || (s as any).teaching.formClass.id === managingClassId) && s.id !== classLeads?.[0]?.staffId)
                .map((s: Staff) => ({
                  label: s.fullname,
                  value: s.id,
                })),
            ]}
          />
          {branchStaffs.some((s: Staff) => (s as any).teaching?.formClass && (s as any).teaching.formClass.id !== managingClassId) && (
            <p className="text-xs text-muted-foreground">{tr('Teachers who are already form master of another class aren\'t listed.')}</p>
          )}
          <div className="flex gap-2 justify-end">
            <Button
              size="sm"
              className="h-10"
              onClick={() => void handleAssignTeacher()}
              disabled={!assignStaffId || assignTeacherMutation.isPending}
            >
              {assignTeacherMutation.isPending ? '...' : classLeads && classLeads.length > 0 ? tr('Change') : tr('Assign')}
            </Button>
          </div>
        </div>
        )}

        {/* Current teachers list */}
        <div className="space-y-2 mt-8">
          <Label>{tr('Current form master')}</Label>
          {classLeads && classLeads.length > 0 ? (
            <div className="space-y-2">
              {classLeads.map((teacher: ClassTeacher) => (
                <div
                  key={teacher.id}
                  className="flex items-center justify-between rounded-md border px-3 py-2"
                >
                  <div>
                    <div className="text-sm font-medium">
                      {teacher.staff.fullname}
                    </div>
                    <div className="text-muted-foreground text-xs">
                      {teacher.staff.email || teacher.staff.phone}
                    </div>
                  </div>
                  <AlertDialog
                    open={
                      removeTeacherConfirmOpen &&
                      teacherToRemove === teacher.staffId
                    }
                    onOpenChange={(isOpen) => {
                      if (!isOpen) {
                        setRemoveTeacherConfirmOpen(false)
                        setTimeout(() => setTeacherToRemove(null), 150)
                      } else {
                        setTeacherToRemove(teacher.staffId)
                        setRemoveTeacherConfirmOpen(true)
                      }
                    }}
                  >
                    <AlertDialogTrigger asChild>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 text-xs text-destructive hover:text-destructive"
                        disabled={removeTeacherMutation.isPending}
                      >
                        {tr('Remove')}
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>{tr('Remove Teacher?')}</AlertDialogTitle>
                        <AlertDialogDescription>
                          {tr('Are you sure you want to remove {{fullname}} from {{managingClassName}}?', { fullname: teacher.staff.fullname, managingClassName: managingClassName })}
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>{tr('Cancel')}</AlertDialogCancel>
                        <AlertDialogAction
                          onClick={handleRemoveTeacher}
                          className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        >
                          {tr('Remove Teacher')}
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-muted-foreground rounded-md border border-dashed px-3 py-6 text-center text-sm">
              {tr('No class teachers assigned yet.')}
            </p>
          )}
        </div>
      </AppDrawer>

      {/* View Drawer */}
      <AppDrawer
        open={viewDrawerOpen}
        onOpenChange={setViewDrawerOpen}
        title={tr('Class Details')}
        description={`Full information for ${viewingClass?.name}`}
        footer={
          <div className="flex items-center gap-2 w-full">
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="destructive" className="flex-1">
                  {tr('Delete Class')}
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>{tr('Are you absolutely sure?')}</AlertDialogTitle>
                  <AlertDialogDescription>
                    {tr('This action cannot be undone. This will permanently delete')}
                    {viewingClass?.name}{' '}{tr('and remove their data from our servers.')}
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>{tr('Cancel')}</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={() =>
                      viewingClass && handleDeleteSingle(viewingClass.id)
                    }
                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  >
                    {tr('Delete Class')}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => setViewDrawerOpen(false)}
            >
              {tr('Close')}
            </Button>
          </div>
        }
      >
        {viewingClass && (
          <div className="space-y-6 pb-8">
            <div className="space-y-1">
              <p className="text-sm font-medium text-muted-foreground">
                {tr('Class Name')}
              </p>
              <p className="text-base font-medium">{viewingClass.name}</p>
            </div>
            <div className="space-y-1">
              <p className="text-sm font-medium text-muted-foreground">{tr('Level')}</p>
              {viewingClass.level ? (
                <Badge variant="secondary">{viewingClass.level}</Badge>
              ) : (
                <p className="text-sm text-muted-foreground">—</p>
              )}
            </div>
            <div className="space-y-1">
              <p className="text-sm font-medium text-muted-foreground">
                {tr('Branch')}
              </p>
              <p className="text-sm">{viewingClass.branch?.name || '—'}</p>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1 rounded-lg border p-3">
                <p className="text-xs font-medium text-muted-foreground">
                  {tr('Students')}
                </p>
                <p className="text-2xl font-bold">
                  {viewingClass._count?.students ?? 0}
                </p>
              </div>
              <div className="space-y-1 rounded-lg border p-3">
                <p className="text-xs font-medium text-muted-foreground">
                  {tr('Teachers')}
                </p>
                <p className="text-2xl font-bold">
                  {viewingClass._count?.classLeads ?? 0}
                </p>
              </div>
            </div>
          </div>
        )}
      </AppDrawer>

      <ClassSubjectsSheet classId={subjectsClassId} onClose={() => setSubjectsClassId(null)} />
    </div>
  )
}

