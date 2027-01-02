import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2, Save } from 'lucide-react'
import { api } from '@/lib/api'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { CustomSelect } from '@/components/ui/custom-select'
import { tr } from '@/lib/i18n'

/**
 * Senior classes: make the whole class one department (e.g. SSS 2 Science), or
 * put each student in their own (Science, Arts, Commercial…). Departments decide
 * which subjects a student takes and which department fees they pay.
 * `base` is the API root ('/school' or '/staff/admin'). Shared by the school and
 * staff portals (keep the copies in step).
 */

interface Data {
  class: { id: string; name: string; senior: boolean; departmentId: string | null }
  departments: Array<{ id: string; name: string }>
  students: Array<{ id: string; fullname: string; regNumber: string | null; profileImage: string | null; departmentId: string | null }>
}

const pathOf = (base: string, classId: string) => (base === '/school' ? `/school/class/${classId}/departments` : `${base}/classes/${classId}/departments`)

export function ClassDepartmentsPanel({ base, classId }: { base: string; classId: string }) {
  const qc = useQueryClient()
  const { data, isLoading } = useQuery({
    queryKey: ['class-departments', base, classId],
    queryFn: async () => (await api.get(pathOf(base, classId))).data.data as Data,
  })
  const [classDept, setClassDept] = useState<string>('')
  const [draft, setDraft] = useState<Record<string, string>>({})
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [bulk, setBulk] = useState('')

  useEffect(() => {
    if (!data) return
    setClassDept(data.class.departmentId ?? '')
    setDraft(Object.fromEntries(data.students.map((s) => [s.id, s.departmentId ?? ''])))
    setPicked(new Set())
  }, [data])

  const changed = useMemo(() => (data ? data.students.filter((s) => (draft[s.id] ?? '') !== (s.departmentId ?? '')) : []), [data, draft])
  const classChanged = !!data && classDept !== (data.class.departmentId ?? '')

  const save = useMutation({
    mutationFn: async () =>
      (
        await api.put(pathOf(base, classId), {
          ...(classChanged ? { classDepartmentId: classDept || null } : {}),
          students: changed.map((s) => ({ studentId: s.id, departmentId: draft[s.id] || null })),
        })
      ).data as { message: string },
    onSuccess: (r) => {
      toast.success(r.message)
      void qc.invalidateQueries({ queryKey: ['class-departments'] })
      void qc.invalidateQueries({ queryKey: ['students'] })
    },
    onError: (e: { message?: string }) => toast.error(e.message || tr('Could not save')),
  })

  if (isLoading || !data) return <Loader2 className="mx-auto mt-8 size-5 animate-spin text-primary" />
  if (!data.class.senior) return <p className="text-sm text-muted-foreground">{tr('Departments (Science, Arts, Commercial…) are for senior classes only.')}</p>
  if (!data.departments.length)
    return (
      <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100">
        {tr('Add your departments first (for example Science, Arts, Commercial) on the Departments page, then come back here.')}
      </p>
    )

  const deptItems = [{ label: tr('No department yet'), value: '' }, ...data.departments.map((d) => ({ label: d.name, value: d.id }))]
  const whole = !!classDept
  const name = (id: string) => data.departments.find((d) => d.id === id)?.name ?? ''
  const counts = data.departments.map((d) => ({ ...d, n: data.students.filter((s) => (whole ? classDept : draft[s.id]) === d.id).length }))
  const none = whole ? 0 : data.students.filter((s) => !draft[s.id]).length

  return (
    <div className="space-y-4">
      <div className="space-y-2 rounded-lg border p-3">
        <div className="text-sm font-medium">{tr('Whole class')}</div>
        <CustomSelect
          fieldClassName="w-full sm:w-80"
          value={classDept}
          onValueChange={(v) => setClassDept(v)}
          items={[{ label: tr('Mixed: each student has their own department'), value: '' }, ...data.departments.map((d) => ({ label: tr('Everyone is {{dept}}', { dept: d.name }), value: d.id }))]}
        />
        <p className="text-xs text-muted-foreground">
          {whole
            ? tr('Every student in {{class}} counts as {{dept}}, whatever is set for them below.', { class: data.class.name, dept: name(classDept) })
            : tr('Students in the same class can be in different departments. Set each one below.')}
        </p>
      </div>

      <div className="flex flex-wrap gap-2 text-xs">
        {counts.map((d) => (
          <span key={d.id} className="rounded-full bg-muted px-2.5 py-1">
            {d.name}: <b>{d.n}</b>
          </span>
        ))}
        {none > 0 && <span className="rounded-full bg-amber-100 px-2.5 py-1 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">{tr('No department: {{n}}', { n: none })}</span>}
      </div>

      {!whole && (
        <>
          {picked.size > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-md border bg-muted/30 p-2 text-sm">
              <span>{tr('{{n}} selected', { n: picked.size })}</span>
              <CustomSelect fieldClassName="w-48" value={bulk} onValueChange={setBulk} placeholder={tr('Move to…')} items={deptItems} />
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setDraft((cur) => ({ ...cur, ...Object.fromEntries([...picked].map((id) => [id, bulk])) }))
                  setPicked(new Set())
                }}
              >
                {tr('Apply')}
              </Button>
            </div>
          )}
          <div className="overflow-hidden rounded-lg border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-xs text-muted-foreground">
                <tr>
                  <th className="w-10 px-3 py-2">
                    <Checkbox
                      checked={picked.size === data.students.length && data.students.length > 0}
                      onCheckedChange={(v) => setPicked(v ? new Set(data.students.map((s) => s.id)) : new Set())}
                      aria-label={tr('Select all')}
                    />
                  </th>
                  <th className="px-3 py-2 text-start font-medium">{tr('Student')}</th>
                  <th className="px-3 py-2 text-start font-medium">{tr('Department')}</th>
                </tr>
              </thead>
              <tbody>
                {data.students.map((s) => (
                  <tr key={s.id} className={cn('border-t', (draft[s.id] ?? '') !== (s.departmentId ?? '') && 'bg-sky-50/60 dark:bg-sky-500/5')}>
                    <td className="px-3 py-2">
                      <Checkbox
                        checked={picked.has(s.id)}
                        onCheckedChange={() =>
                          setPicked((cur) => {
                            const next = new Set(cur)
                            if (next.has(s.id)) next.delete(s.id)
                            else next.add(s.id)
                            return next
                          })
                        }
                        aria-label={s.fullname}
                      />
                    </td>
                    <td className="px-3 py-2">
                      <div className="font-medium">{s.fullname}</div>
                      {s.regNumber && <div className="text-xs text-muted-foreground">{s.regNumber}</div>}
                    </td>
                    <td className="px-3 py-1.5">
                      <CustomSelect fieldClassName="w-48" value={draft[s.id] ?? ''} onValueChange={(v) => setDraft((cur) => ({ ...cur, [s.id]: v }))} items={deptItems} />
                    </td>
                  </tr>
                ))}
                {!data.students.length && (
                  <tr>
                    <td colSpan={3} className="px-3 py-6 text-center text-muted-foreground">
                      {tr('No students in this class yet.')}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      <div className="flex items-center gap-3">
        <Button onClick={() => save.mutate()} disabled={save.isPending || (!changed.length && !classChanged)}>
          {save.isPending ? <Loader2 className="me-1.5 size-4 animate-spin" /> : <Save className="me-1.5 size-4" />}
          {tr('Save departments')}
        </Button>
        {(changed.length > 0 || classChanged) && <span className="text-xs text-muted-foreground">{tr('Unsaved changes')}</span>}
      </div>
      <p className="text-xs text-muted-foreground">
        {tr('A student’s department decides which subjects they take (subjects linked to other departments are left out) and which department fees they pay. Parents and students see it on their portal.')}
      </p>
    </div>
  )
}
