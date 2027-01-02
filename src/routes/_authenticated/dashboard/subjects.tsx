import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { useState } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import {
  useSubjectsQuery,
  useSubjectByIdQuery,
  useCreateSubjectMutation,
  useEditSubjectMutation,
  useDeleteSubjectsMutation,
  useAssignTeacherToSubjectMutation,
  useRemoveTeacherFromSubjectMutation,
} from '@/hooks/queries/subject.queries'
import { useBranchesQuery } from '@/hooks/queries/branch.queries'
import { useStaffsQuery } from '@/hooks/queries/staff.queries'
import { useClassesQuery } from '@/hooks/queries/class.queries'
import type {
  SubjectItem,
  CreateSubjectDTO,
  SubjectTeacherAssignment,
} from '@/hooks/api/subject.api'
import type { ClassItem } from '@/hooks/api/class.api'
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
import { CustomSelect } from '@/components/ui/custom-select'
import { toast } from '@/lib/toast'
import { Pencil, Eye, BookOpen, Sparkles, Loader2, Users, Library, NotebookPen, BarChart3, FileText } from 'lucide-react'
import { EntityCard } from '@/components/entity-card'
import { LEVELS, LEVEL_LABEL, useAddDefaultSubjects, type LevelKey } from '@/hooks/queries/curriculum.queries'
import { BranchSelect } from '@/components/pickers'

import { tr } from '@/lib/i18n'
import { SharedSubjectsCard } from '@/components/curriculum/shared-subjects-card'
import { confirmDialog } from '@/components/ui/confirm-dialog'
import { askReplace, takenOf } from '@/lib/teacher-taken'

export const Route = createFileRoute('/_authenticated/dashboard/subjects')({
  component: SubjectsPage,
})

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']

const emptyForm: CreateSubjectDTO = {
  branchId: '',
  name: '',
}

function SubjectsPage() {
  const navigateTo = useNavigate()
  const [search, setSearch] = useState('')
  const [filterBranchId, setFilterBranchId] = useState('')
  const [selectedIds, setSelectedIds] = useState<Array<string>>([])
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)

  // CRUD state
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [editingSubject, setEditingSubject] = useState<SubjectItem | null>(null)
  const [form, setForm] = useState<CreateSubjectDTO>(emptyForm)
  const { data: deptData } = useQuery({ queryKey: ['departments'], queryFn: async () => (await api.get('/school/department')).data })
  const departments = ((deptData?.departments ?? []) as Array<{ id: string; name: string }>)

  const [viewDrawerOpen, setViewDrawerOpen] = useState(false)
  const [viewingSubject, setViewingSubject] = useState<SubjectItem | null>(null)

  // Assignment state
  const [assignDrawerOpen, setAssignDrawerOpen] = useState(false)
  const [managingSubjectId, setManagingSubjectId] = useState('')
  const [managingSubjectName, setManagingSubjectName] = useState('')
  const [managingBranchId, setManagingBranchId] = useState('')
  const [assignStaffId, setAssignStaffId] = useState('')
  const [assignClassId, setAssignClassId] = useState('')
  const [assignDays, setAssignDays] = useState<Array<string>>([])

  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false)

  // Queries
  const { data: branches } = useBranchesQuery()
  const { data: paginatedSubjects, isLoading } = useSubjectsQuery(
    filterBranchId || undefined,
    page,
    pageSize,
  )

  const subjects = paginatedSubjects?.data || []
  const pagination = paginatedSubjects?.pagination
  const { data: subjectDetail } = useSubjectByIdQuery(
    managingSubjectId || undefined,
  )
  const { data: paginatedBranchStaffs } = useStaffsQuery(
    managingBranchId || undefined,
  )
  const branchStaffs = paginatedBranchStaffs?.data || []
  const { data: paginatedBranchClasses } = useClassesQuery(
    managingBranchId || undefined,
  )
  const branchClasses = paginatedBranchClasses?.data || []

  // Mutations
  const createMutation = useCreateSubjectMutation()
  const addDefaults = useAddDefaultSubjects()
  const editMutation = useEditSubjectMutation()
  const deleteMutation = useDeleteSubjectsMutation()
  const assignMutation = useAssignTeacherToSubjectMutation()
  const removeMutation = useRemoveTeacherFromSubjectMutation()

  const filteredSubjects = subjects.filter((s: SubjectItem) =>
    s.name.toLowerCase().includes(search.toLowerCase()),
  )

  const columns: Array<ColumnDef<SubjectItem>> = [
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
        <div className="font-medium">{row.getValue('name')}</div>
      ),
    },
    {
      id: 'branch',
      header: 'Branch',
      cell: ({ row }) => row.original.branch?.name || '—',
    },
    {
      id: 'levels',
      header: 'Levels',
      cell: ({ row }) => {
        const levels = ((row.original as any).levels || []) as Array<LevelKey>
        return levels.length ? (
          <div className="flex flex-wrap gap-1">
            {levels.map((l) => (
              <Badge key={l} variant="outline" className="text-[10px] font-normal">
                {LEVEL_LABEL[l] || l}
              </Badge>
            ))}
          </div>
        ) : (
          <span className="text-xs text-muted-foreground">{tr('Any level')}</span>
        )
      },
    },
    {
      id: 'assignedTeachers',
      header: () => <div className="text-center">{tr('Classes')}</div>,
      cell: ({ row }) => (
        <div className="text-center">
          <Badge variant="secondary">
            {row.original._count?.subjectAssignments ?? 0}
          </Badge>
        </div>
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
            title={tr('Edit subject')}
          >
            <Pencil className="size-4 text-muted-foreground hover:text-foreground" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="size-8"
            onClick={() => openAssignments(row.original)}
            title={tr('Assign Teachers')}
          >
            <BookOpen className="size-4 text-muted-foreground hover:text-foreground" />
          </Button>
        </div>
      ),
    },
  ]

  const openCreate = () => {
    setEditingSubject(null)
    setForm({ ...emptyForm, branchId: filterBranchId || '' })
    setDrawerOpen(true)
  }

  /** The subject as a book: its classes, teachers and teaching materials one tap away. */
  const subjectBook = (subject: SubjectItem) => {
    const sub = subject as any
    const words = String(sub.name || '').trim().split(/\s+/).filter(Boolean)
    const cover: string = sub.code || (words.length > 1 ? words.map((w: string) => w[0]).join('').slice(0, 4).toUpperCase() : String(sub.name || '').slice(0, 5))
    const classes = sub._count?.subjectAssignments ?? 0
    const levels = ((sub.levels || []) as Array<LevelKey>).map((l) => LEVEL_LABEL[l] || l)
    const go = (to: string) => () => navigateTo({ to } as never)
    return (
      <EntityCard
        kind="book"
        title={sub.name}
        label={cover}
        subtitle={[levels.length ? levels.join(', ') : tr('Any level'), ...((sub.departments || []) as Array<{ name: string }>).map((d) => d.name)].join(' · ')}
        meta={[{ icon: <Users />, label: tr('{{n}} classes', { n: classes }) }]}
        actions={[
          { label: tr('View details'), icon: <Eye />, onSelect: () => openView(subject) },
          { label: tr('Classes & teachers'), icon: <BookOpen />, onSelect: () => openAssignments(subject) },
          { label: tr('Question bank'), icon: <Library />, onSelect: go('/dashboard/question-bank'), separated: true },
          { label: tr('Lesson plans'), icon: <NotebookPen />, onSelect: go('/dashboard/lesson-plans') },
          { label: tr('Lesson notes'), icon: <FileText />, onSelect: go('/dashboard/lesson-notes') },
          { label: tr('Results'), icon: <BarChart3 />, onSelect: go('/dashboard/results') },
          { label: tr('Edit subject'), icon: <Pencil />, onSelect: () => openEdit(subject), separated: true },
        ]}
      />
    )
  }

  const openEdit = (subject: SubjectItem) => {
    setEditingSubject(subject)
    setForm({ branchId: subject.branchId, name: subject.name, levels: (subject as any).levels || [], departmentIds: ((subject as any).departments || []).map((d: { id: string }) => d.id) })
    setDrawerOpen(true)
  }

  const openAssignments = (subject: SubjectItem) => {
    setManagingSubjectId(subject.id)
    setManagingSubjectName(subject.name)
    setManagingBranchId(subject.branchId)
    setAssignStaffId('')
    setAssignClassId('')
    setAssignDays([])
    setAssignDrawerOpen(true)
  }

  const openView = (subject: SubjectItem) => {
    setViewingSubject(subject)
    setViewDrawerOpen(true)
  }

  const handleSave = () => {
    if (!form.name.trim() || !form.branchId) return

    if (editingSubject) {
      editMutation.mutate(
        { subjectId: editingSubject.id, data: form },
        {
          onSuccess: () => {
            toast.success(tr('Subject updated'))
            setDrawerOpen(false)
          },
          onError: (err: any) =>
            toast.error(err?.message || tr('Failed to update')),
        },
      )
    } else {
      createMutation.mutate(form, {
        onSuccess: () => {
          toast.success(tr('Subject created'))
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
        toast.success(tr('{{length}} subject(s) deleted', { length: selectedIds.length }))
        setSelectedIds([])
        setDeleteConfirmOpen(false)
      },
      onError: (err: any) => {
        toast.error(err?.message || tr('Failed to delete'))
        setDeleteConfirmOpen(false)
      },
    })
  }

  const handleDeleteSingle = (subjectId: string) => {
    deleteMutation.mutate([subjectId], {
      onSuccess: () => {
        toast.success(tr('Subject deleted'))
        setSelectedIds((prev) => prev.filter((id) => id !== subjectId))
        setViewDrawerOpen(false)
      },
      onError: (err: any) => toast.error(err?.message || tr('Failed to delete')),
    })
  }

  const handleAssignTeacher = (replace?: boolean) => {
    if (!assignStaffId || !assignClassId || assignDays.length === 0) return

    assignMutation.mutate(
      {
        subjectId: managingSubjectId,
        data: {
          staffId: assignStaffId,
          classId: assignClassId,
          days: assignDays.join(', '),
          replace,
        },
      },
      {
        onSuccess: () => {
          toast.success(tr('Teacher assigned'))
          setAssignStaffId('')
          setAssignClassId('')
          setAssignDays([])
        },
        onError: (err: any) => {
          // Another teacher has this subject in the class: ask before replacing them.
          const taken = takenOf(err)
          if (taken?.length && !replace) {
            void askReplace(taken).then((pick) => pick === 'replace' && handleAssignTeacher(true))
            return
          }
          toast.error(err?.message || tr('Failed to assign'))
        },
      },
    )
  }

  const handleRemoveAssignment = async (assignmentId: string) => {
    const ok = await confirmDialog({
      title: tr('Remove this class and teacher from the subject?'),
      description: tr('The teacher will no longer teach this subject in that class. Scores already entered are kept.'),
      confirmText: tr('Remove'),
      danger: true,
    })
    if (!ok) return
    removeMutation.mutate(
      { subjectId: managingSubjectId, assignmentId },
      {
        onSuccess: () => toast.success(tr('Assignment removed')),
        onError: (err: any) => toast.error(err?.message || tr('Failed to remove')),
      },
    )
  }

  const toggleDay = (day: string) => {
    setAssignDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day],
    )
  }

  // const toggleSelect = (id: string) => {
  //   setSelectedIds((prev) =>
  //     prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
  //   )
  // }

  // const toggleSelectAll = () => {
  //   if (!filteredSubjects) return
  //   if (selectedIds.length === filteredSubjects.length) {
  //     setSelectedIds([])
  //   } else {
  //     setSelectedIds(filteredSubjects.map((s: SubjectItem) => s.id))
  //   }
  // }

  const isPending = createMutation.isPending || editMutation.isPending

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{tr('Subjects')}</h1>
        <p className="text-muted-foreground text-sm">
          {tr('Manage subjects and assign teachers to classes')}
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
          <Input
            placeholder={tr('Search subjects...')}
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
                    {tr('This will permanently delete {{length}} subject(s) and remove associated data from our servers.', { length: selectedIds.length })}
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>{tr('Cancel')}</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={handleBatchDelete}
                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  >
                    {tr('Delete Subjects')}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
          <Button
            variant="outline"
            className="gap-2"
            disabled={addDefaults.isPending}
            onClick={() =>
              addDefaults.mutate(
                {},
                {
                  onSuccess: (res) => toast.success(res.message || tr('Default subjects added')),
                  onError: (e: any) => toast.error(e?.message || tr('Could not add the default subjects')),
                },
              )
            }
            title={tr('Add the standard Nigerian subjects for Nursery, Primary, JSS and SSS (only the ones you don\'t have)')}
          >
            {addDefaults.isPending ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4 text-amber-500" />}
            {tr('Add default subjects')}
          </Button>
          <Button onClick={openCreate}>{tr('+ Add Subject')}</Button>
        </div>
      </div>

      {/* Table */}
      <DataTable
        columns={columns}
        data={filteredSubjects}
        pagination={pagination}
        isLoading={isLoading}
        onPageChange={setPage}
        onPageSizeChange={setPageSize}
        selectedRowIds={selectedIds}
        onRowSelectionChange={setSelectedIds}
        grid={{ storageKey: 'school-subjects', render: subjectBook }}
      />

      {/* Create/Edit Drawer */}
      <AppDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        title={editingSubject ? tr('Edit Subject') : tr('New Subject')}
        description={
          editingSubject
            ? tr('Update subject details.')
            : tr('Create a new subject for a branch.')
        }
        footer={
          <>
            <Button
              onClick={handleSave}
              disabled={isPending || !form.name.trim() || !form.branchId}
            >
              {isPending
                ? 'Saving...'
                : editingSubject
                  ? 'Save Changes'
                  : 'Create Subject'}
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
            onChange={(value) =>
              setForm((prev) => ({ ...prev, branchId: value }))
            }
          />
        </div>

        <div className="space-y-2 mt-5">
          <Label>
            {tr('Name')}{' '}<span className="text-destructive">*</span>
          </Label>
          <Input
            placeholder={tr('e.g. Mathematics')}
            value={form.name}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, name: e.target.value }))
            }
          />
        </div>
        <div className="space-y-2">
          <Label>{tr('Taught at')}</Label>
          <div className="grid grid-cols-2 gap-2">
            {LEVELS.map((l) => {
              const on = (form.levels || []).includes(l.key)
              return (
                <label key={l.key} className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={on}
                    onCheckedChange={(v) =>
                      setForm((prev) => ({
                        ...prev,
                        levels: v === true ? [...(prev.levels || []), l.key] : (prev.levels || []).filter((x) => x !== l.key),
                      }))
                    }
                  />
                  {l.label}
                </label>
              )
            })}
          </div>
          <p className="text-xs text-muted-foreground">{tr('Used to show the right subjects when setting up a class. Leave empty for any level.')}</p>
        </div>
        {departments.length > 0 && (
          <div className="space-y-2">
            <Label>{tr('Departments (senior classes)')}</Label>
            <div className="grid grid-cols-2 gap-2">
              {departments.map((d) => {
                const on = (form.departmentIds || []).includes(d.id)
                return (
                  <label key={d.id} className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={on}
                      onCheckedChange={(v) =>
                        setForm((prev) => ({
                          ...prev,
                          departmentIds: v === true ? [...(prev.departmentIds || []), d.id] : (prev.departmentIds || []).filter((x) => x !== d.id),
                        }))
                      }
                    />
                    {d.name}
                  </label>
                )
              })}
            </div>
            <p className="text-xs text-muted-foreground">
              {tr('e.g. Physics → Science; Literature → Arts; Economics → Arts and Commercial. In senior classes only students in these departments take it. Leave empty for subjects everyone takes (English, Mathematics).')}
            </p>
          </div>
        )}
      </AppDrawer>

      {/* Teacher Assignment Drawer */}
      <AppDrawer
        open={assignDrawerOpen}
        onOpenChange={setAssignDrawerOpen}
        title={tr('Teacher Assignments')}
        description={tr('Manage teacher assignments for {{managingSubjectName}}', { managingSubjectName: managingSubjectName })}
        footer={
          <Button variant="outline" onClick={() => setAssignDrawerOpen(false)}>
            {tr('Close')}
          </Button>
        }
      >
        <div className="space-y-6">
          {/* Assign form */}
          <div className="space-y-4 rounded-md border p-4">
            <p className="text-sm font-medium">{tr('Assign a Teacher')}</p>

            <div className="space-y-2">
              <CustomSelect
                label={tr('Teacher')}
                value={assignStaffId}
                onValueChange={setAssignStaffId}
                items={[
                  { label: 'Select teacher', value: '' },
                  ...branchStaffs.map((s: Staff) => ({
                    label: s.fullname,
                    value: s.id,
                  })),
                ]}
              />
            </div>

            <div className="space-y-2">
              <CustomSelect
                label={tr('Class')}
                value={assignClassId}
                onValueChange={setAssignClassId}
                items={[
                  { label: 'Select class', value: '' },
                  ...branchClasses.map((c: ClassItem) => ({
                    label: c.name,
                    value: c.id,
                  })),
                ]}
              />
            </div>

            <div className="space-y-2">
              <Label>{tr('Days')}</Label>
              <div className="flex flex-wrap gap-2">
                {WEEKDAYS.map((day) => (
                  <button
                    key={day}
                    type="button"
                    onClick={() => toggleDay(day)}
                    className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                      assignDays.includes(day)
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'hover:bg-muted'
                    }`}
                  >
                    {day.slice(0, 3)}
                  </button>
                ))}
              </div>
            </div>

            <Button
              size="sm"
              className="w-full"
              onClick={() => handleAssignTeacher()}
              disabled={
                assignMutation.isPending ||
                !assignStaffId ||
                !assignClassId ||
                assignDays.length === 0
              }
            >
              {assignMutation.isPending ? 'Assigning...' : 'Assign Teacher'}
            </Button>
          </div>

          {/* Current assigned teachers */}
          <div className="space-y-2">
            <p className="text-sm font-medium">
              {tr('Current Assigned Teachers ({{value}})', { value: subjectDetail?.subjectAssignments.length ?? 0 })}
            </p>

            {subjectDetail?.subjectAssignments &&
            subjectDetail.subjectAssignments.length > 0 ? (
              <div className="space-y-2">
                {subjectDetail.subjectAssignments.map(
                  (assignment: SubjectTeacherAssignment) => (
                    <div
                      key={assignment.id}
                      className="flex items-start justify-between rounded-md border px-3 py-2"
                    >
                      <div className="space-y-0.5">
                        <div className="text-sm font-medium">
                          {assignment.teacher?.fullname ?? <span className="text-muted-foreground">{tr('No teacher yet')}</span>}
                        </div>
                        <div className="text-muted-foreground text-xs">
                          {assignment.class.name}
                          {assignment.class.level &&
                            ` · ${assignment.class.level}`}
                        </div>
                        <div className="flex flex-wrap gap-1 pt-1">
                          {assignment.days.split(',').filter((d) => d.trim()).map((day) => (
                            <Badge
                              key={day}
                              variant="outline"
                              className="text-[10px] px-1.5 py-0"
                            >
                              {day.trim().slice(0, 3)}
                            </Badge>
                          ))}
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 text-xs text-destructive hover:text-destructive"
                        onClick={() => handleRemoveAssignment(assignment.id)}
                        disabled={removeMutation.isPending}
                      >
                        {tr('Remove')}
                      </Button>
                    </div>
                  ),
                )}
              </div>
            ) : (
              <p className="text-muted-foreground rounded-md border border-dashed px-3 py-6 text-center text-sm">
                {tr('No teacher assignments yet.')}
              </p>
            )}
          </div>
        </div>
      </AppDrawer>

      {/* View Drawer */}
      <AppDrawer
        open={viewDrawerOpen}
        onOpenChange={setViewDrawerOpen}
        title={tr('Subject Details')}
        description={`Full information for ${viewingSubject?.name}`}
        footer={
          <div className="flex items-center gap-2 w-full">
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="destructive" className="flex-1">
                  {tr('Delete Subject')}
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>{tr('Are you absolutely sure?')}</AlertDialogTitle>
                  <AlertDialogDescription>
                    {tr('This action cannot be undone. This will permanently delete')}
                    {viewingSubject?.name}{' '}{tr('and remove their data from our servers.')}
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>{tr('Cancel')}</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={() =>
                      viewingSubject && handleDeleteSingle(viewingSubject.id)
                    }
                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  >
                    {tr('Delete Subject')}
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
        {viewingSubject && (
          <div className="space-y-6 pb-8">
            <div className="space-y-1">
              <p className="text-sm font-medium text-muted-foreground">
                {tr('Subject Name')}
              </p>
              <p className="text-base font-medium">{viewingSubject.name}</p>
            </div>
            <div className="space-y-1">
              <p className="text-sm font-medium text-muted-foreground">
                {tr('Branch')}
              </p>
              <p className="text-sm">{viewingSubject.branch?.name || '—'}</p>
            </div>
            <div className="space-y-1 rounded-lg border p-3">
              <p className="text-xs font-medium text-muted-foreground">
                {tr('Active Assigned Teachers')}
              </p>
              <p className="text-2xl font-bold">
                {viewingSubject._count?.subjectAssignments ?? 0}
              </p>
            </div>
          </div>
        )}
      </AppDrawer>
    </div>
  )
}

