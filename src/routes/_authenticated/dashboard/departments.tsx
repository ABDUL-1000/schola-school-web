import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { Plus, Building2, Pencil, Trash2 } from 'lucide-react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { toast } from '@/lib/toast'
import { api } from '@/lib/api'

import { tr } from '@/lib/i18n'

export const Route = createFileRoute('/_authenticated/dashboard/departments')({
  component: DepartmentsPage,
})

function DepartmentsPage() {
  const queryClient = useQueryClient()
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [editingDepartment, setEditingDepartment] = useState<any>(null)
  const [departmentName, setDepartmentName] = useState('')
  const [deleteDepartmentId, setDeleteDepartmentId] = useState<string | null>(null)

  const { data, isLoading } = useQuery({
    queryKey: ['departments'],
    queryFn: async () => {
      const res = await api.get('/school/department')
      return res.data
    },
  })

  const departments = data?.departments || []

  const createMutation = useMutation({
    mutationFn: async (name: string) => {
      const res = await api.post('/school/department', { name })
      return res.data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['departments'] })
      setIsDialogOpen(false)
      setDepartmentName('')
      toast.success(tr('Department created successfully'))
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.message || tr('Failed to create department'))
    },
  })

  const updateMutation = useMutation({
    mutationFn: async ({ id, name }: { id: string; name: string }) => {
      const res = await api.put(`/school/department/${id}`, { name })
      return res.data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['departments'] })
      setIsDialogOpen(false)
      setEditingDepartment(null)
      setDepartmentName('')
      toast.success(tr('Department updated successfully'))
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.message || tr('Failed to update department'))
    },
  })

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await api.delete(`/school/department/${id}`)
      return res.data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['departments'] })
      setDeleteDepartmentId(null)
      toast.success(tr('Department deleted successfully'))
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.message || tr('Failed to delete department'))
    },
  })

  const handleOpenDialog = (department?: any) => {
    if (department) {
      setEditingDepartment(department)
      setDepartmentName(department.name)
    } else {
      setEditingDepartment(null)
      setDepartmentName('')
    }
    setIsDialogOpen(true)
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!departmentName.trim()) return

    if (editingDepartment) {
      updateMutation.mutate({ id: editingDepartment.id, name: departmentName })
    } else {
      createMutation.mutate(departmentName)
    }
  }

  return (
    <div className="flex-1 space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">{tr('Departments')}</h2>
          <p className="text-muted-foreground">
            {tr('Manage student departments (e.g. Science, Art, Commercial)')}
          </p>
        </div>
        <Button onClick={() => handleOpenDialog()} className="gap-2 self-start sm:self-auto">
          <Plus className="size-4" />
          {tr('Add Department')}
        </Button>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{tr('Department Name')}</TableHead>
                <TableHead>{tr('Students')}</TableHead>
                <TableHead>{tr('Subjects')}</TableHead>
                <TableHead className="w-[100px]"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={4} className="h-24 text-center">
                    {tr('Loading departments...')}
                  </TableCell>
                </TableRow>
              ) : departments.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="h-24 text-center">
                    {tr('No departments found. Create one to get started.')}
                  </TableCell>
                </TableRow>
              ) : (
                departments.map((dept: any) => (
                  <TableRow key={dept.id}>
                    <TableCell className="font-medium">
                      <div className="flex items-center gap-2">
                        <Building2 className="size-4 text-muted-foreground" />
                        {dept.name}
                      </div>
                    </TableCell>
                    <TableCell>{dept._count?.students || 0}</TableCell>
                    <TableCell>{dept._count?.subjects || 0}</TableCell>
                    <TableCell>
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleOpenDialog(dept)}
                        >
                          <Pencil className="size-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setDeleteDepartmentId(dept.id)}
                          className="text-destructive hover:text-destructive hover:bg-destructive/10"
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingDepartment ? 'Edit Department' : 'Add Department'}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4 pt-4">
            <div className="space-y-2">
              <Label htmlFor="name">{tr('Department Name')}</Label>
              <Input
                id="name"
                placeholder={tr('e.g. Science')}
                value={departmentName}
                onChange={(e) => setDepartmentName(e.target.value)}
                autoFocus
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsDialogOpen(false)}
              >
                {tr('Cancel')}
              </Button>
              <Button
                type="submit"
                disabled={
                  !departmentName.trim() ||
                  createMutation.isPending ||
                  updateMutation.isPending
                }
              >
                {editingDepartment ? 'Save Changes' : 'Create Department'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={!!deleteDepartmentId}
        onOpenChange={(open) => !open && setDeleteDepartmentId(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tr('Are you sure?')}</AlertDialogTitle>
            <AlertDialogDescription>
              {tr('This will permanently delete the department. This action cannot be undone.')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tr('Cancel')}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive hover:bg-destructive/90"
              onClick={() => {
                if (deleteDepartmentId) {
                  deleteMutation.mutate(deleteDepartmentId)
                }
              }}
              disabled={deleteMutation.isPending}
            >
              {tr('Delete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
