import { useState } from 'react'
import { BookOpen, Building2, GraduationCap, Landmark, Loader2, Pencil, Plus, Trash2, UserRound } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { CustomSelect } from '@/components/ui/custom-select'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { confirmDialog } from '@/components/ui/confirm-dialog'
import { cn } from '@/lib/utils'
import { levelName, useStructure, useTertiaryAction } from './api'
import type { Department, Faculty, Programme, Structure } from './api'

import { tr } from '@/lib/i18n'

type Editing =
  | { kind: 'faculty'; item: Faculty | null }
  | { kind: 'department'; item: Department | null; facultyId: string }
  | { kind: 'programme'; item: Programme | null; departmentId: string }
  | null

/** Faculties → departments → programmes. */
export function StructurePanel() {
  const { data, isLoading } = useStructure()
  const [editing, setEditing] = useState<Editing>(null)
  const del = useTertiaryAction<{ path: string }>('delete', (b) => b.path, { success: 'Deleted', error: 'Could not delete' })
  const remove = async (path: string, title: string) => {
    if (await confirmDialog({ title, confirmText: 'Delete', danger: true })) del.mutate({ path })
  }

  if (isLoading || !data) {
    return (
      <div className="flex justify-center p-16">
        <Loader2 className="size-7 animate-spin text-primary" />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">{tr('Set up your faculties, the departments in each, and the programmes each department runs.')}</p>
        <Button className="gap-1.5" onClick={() => setEditing({ kind: 'faculty', item: null })}>
          <Plus className="size-4" />{' '}{tr('Add faculty')}
        </Button>
      </div>

      {!data.faculties.length ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed p-12 text-center">
          <Landmark className="size-10 text-muted-foreground" />
          <h3 className="font-semibold">{tr('No faculties yet')}</h3>
          <p className="max-w-sm text-sm text-muted-foreground">{tr('Start with a faculty (or school), e.g. “Faculty of Science” or “School of Engineering”, then add its departments and programmes.')}</p>
          <Button className="gap-1.5" onClick={() => setEditing({ kind: 'faculty', item: null })}>
            <Plus className="size-4" />{' '}{tr('Add faculty')}
          </Button>
        </div>
      ) : (
        data.faculties.map((f) => (
          <section key={f.id} className="overflow-hidden rounded-2xl border bg-card">
            <header className="flex flex-wrap items-center gap-3 border-b bg-muted/30 px-4 py-3">
              <div className="flex size-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Landmark className="size-4" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="truncate font-semibold">
                  {f.name} {f.code && <span className="text-xs font-normal text-muted-foreground">· {f.code}</span>}
                </h3>
                <p className="flex items-center gap-1 text-xs text-muted-foreground">
                  <UserRound className="size-3" />{' '}{tr('Dean: {{value}}', { value: f.dean ?? tr('not set') })}
                </p>
              </div>
              <Button size="sm" variant="outline" className="h-8 gap-1.5" onClick={() => setEditing({ kind: 'department', item: null, facultyId: f.id })}>
                <Plus className="size-3.5" />{' '}{tr('Department')}
              </Button>
              <IconBtn label={tr('Edit faculty')} icon={Pencil} onClick={() => setEditing({ kind: 'faculty', item: f })} />
              <IconBtn label={tr('Delete faculty')} icon={Trash2} danger onClick={() => void remove(`/faculties/${f.id}`, `Delete ${f.name}?`)} />
            </header>
            {!f.departments.length ? (
              <p className="p-4 text-sm text-muted-foreground">{tr('No departments yet.')}</p>
            ) : (
              <div className="divide-y">
                {f.departments.map((d) => (
                  <div key={d.id} className="p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <Building2 className="size-4 text-muted-foreground" />
                      <span className="font-medium">{d.name}</span>
                      {d.code && <span className="text-xs text-muted-foreground">{d.code}</span>}
                      <span className="text-xs text-muted-foreground">
                        {tr('· HOD: {{value}} · {{courses}} course{{value2}}', { value: d.hod ?? tr('not set'), courses: d.courses, value2: d.courses === 1 ? '' : 's' })}
                      </span>
                      <div className="ms-auto flex items-center gap-1">
                        <Button size="sm" variant="ghost" className="h-8 gap-1.5" onClick={() => setEditing({ kind: 'programme', item: null, departmentId: d.id })}>
                          <Plus className="size-3.5" />{' '}{tr('Programme')}
                        </Button>
                        <IconBtn label={tr('Edit department')} icon={Pencil} onClick={() => setEditing({ kind: 'department', item: d, facultyId: f.id })} />
                        <IconBtn label={tr('Delete department')} icon={Trash2} danger onClick={() => void remove(`/departments/${d.id}`, `Delete ${d.name}?`)} />
                      </div>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2 ps-6">
                      {d.programmes.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setEditing({ kind: 'programme', item: p, departmentId: d.id })}
                          className={cn('group inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-start text-sm transition-colors hover:border-primary/50 hover:bg-primary/5', !p.active && 'opacity-60')}
                        >
                          <GraduationCap className="size-4 text-primary" />
                          <span>
                            <span className="font-medium">
                              {p.award} {p.name}
                            </span>
                            <span className="block text-[11px] text-muted-foreground">
                              {levelName(p.levels[0], p.levelNames)} – {levelName(p.levels[p.levels.length - 1], p.levelNames)} · <BookOpen className="inline size-3" />{' '}{tr('{{curriculumCourses}} courses', { curriculumCourses: p.curriculumCourses })}
                            </span>
                          </span>
                        </button>
                      ))}
                      {!d.programmes.length && <span className="text-xs text-muted-foreground">{tr('No programmes yet.')}</span>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        ))
      )}

      {editing && <EditDialog editing={editing} structure={data} onClose={() => setEditing(null)} onDelete={remove} />}
    </div>
  )
}

function IconBtn({ label, icon: Icon, onClick, danger }: { label: string; icon: typeof Pencil; onClick: () => void; danger?: boolean }) {
  return (
    <button type="button" onClick={onClick} title={label} aria-label={label} className={cn('rounded-md p-1.5 text-muted-foreground hover:bg-muted', danger ? 'hover:text-destructive' : 'hover:text-foreground')}>
      <Icon className="size-4" />
    </button>
  )
}

const LEVELS = [100, 200, 300, 400, 500, 600, 700]

function EditDialog({ editing, structure, onClose, onDelete }: { editing: NonNullable<Editing>; structure: Structure; onClose: () => void; onDelete: (path: string, title: string) => Promise<void> }) {
  const item = editing.item
  const [name, setName] = useState(item?.name ?? '')
  const [code, setCode] = useState(item?.code ?? '')
  const [person, setPerson] = useState(
    editing.kind === 'faculty' ? ((item as Faculty | null)?.deanStaffId ?? '') : editing.kind === 'department' ? ((item as Department | null)?.hodStaffId ?? '') : '',
  )
  const [facultyId, setFacultyId] = useState(editing.kind === 'department' ? editing.facultyId : '')
  const [departmentId, setDepartmentId] = useState(editing.kind === 'programme' ? editing.departmentId : '')
  const p = editing.kind === 'programme' ? (item as Programme | null) : null
  const [award, setAward] = useState(p?.award ?? '')
  const [levels, setLevels] = useState<Array<number>>(p?.levels ?? [100, 200, 300, 400])
  const [levelNames, setLevelNames] = useState<Record<string, string>>(p?.levelNames ?? {})
  const [active, setActive] = useState(p?.active ?? true)

  const path = editing.kind === 'faculty' ? 'faculties' : editing.kind === 'department' ? 'departments' : 'programmes'
  const save = useTertiaryAction<object>(item ? 'patch' : 'post', () => `/${path}${item ? `/${item.id}` : ''}`, {
    success: 'Saved',
    error: 'Could not save',
    onDone: onClose,
  })
  const departments = structure.faculties.flatMap((f) => f.departments.map((d) => ({ label: `${d.name} (${f.name})`, value: d.id })))
  const staffItems = [{ label: 'Not set', value: '' }, ...structure.staff.map((s) => ({ label: s.name, value: s.id }))]
  const title = `${item ? 'Edit' : 'Add'} ${editing.kind}`

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="capitalize">{title}</DialogTitle>
          <DialogDescription>
            {editing.kind === 'faculty' && tr('e.g. Faculty of Science, School of Engineering.')}
            {editing.kind === 'department' && tr('e.g. Computer Science, Accountancy.')}
            {editing.kind === 'programme' && tr('A course of study a student is admitted into, e.g. B.Sc Computer Science or ND Accountancy.')}
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (editing.kind === 'faculty') save.mutate({ name, code, deanStaffId: person || null })
            else if (editing.kind === 'department') save.mutate({ name, code, facultyId, hodStaffId: person || null })
            else save.mutate({ name, code, award, departmentId, levels, levelNames, active })
          }}
        >
          {editing.kind === 'programme' && (
            <div className="grid grid-cols-[110px_1fr] gap-3">
              <div className="space-y-1.5">
                <Label>{tr('Award')}</Label>
                <Input value={award} onChange={(e) => setAward(e.target.value)} placeholder={tr('B.Sc')} maxLength={40} list="tertiary-awards" />
                <datalist id="tertiary-awards">
                  {['B.Sc', 'B.A', 'B.Ed', 'B.Eng', 'B.Tech', 'LL.B', 'MBBS', 'ND', 'HND', 'NCE', 'PGD', 'M.Sc', 'Ph.D'].map((a) => (
                    <option key={a} value={a} />
                  ))}
                </datalist>
              </div>
              <div className="space-y-1.5">
                <Label>{tr('Programme name')}</Label>
                <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={tr('Computer Science')} maxLength={160} autoFocus />
              </div>
            </div>
          )}
          {editing.kind !== 'programme' && (
            <div className="space-y-1.5">
              <Label>{tr('Name')}</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={160} autoFocus />
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>{tr('Code (optional)')}</Label>
              <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder={editing.kind === 'faculty' ? tr('SCI') : tr('CSC')} maxLength={20} />
            </div>
            {editing.kind === 'faculty' && <CustomSelect label={tr('Dean')} value={person} onValueChange={setPerson} items={staffItems} />}
            {editing.kind === 'department' && <CustomSelect label={tr('Head of department')} value={person} onValueChange={setPerson} items={staffItems} />}
          </div>
          {editing.kind === 'department' && (
            <CustomSelect label={tr('Faculty')} value={facultyId} onValueChange={setFacultyId} items={structure.faculties.map((f) => ({ label: f.name, value: f.id }))} />
          )}
          {editing.kind === 'programme' && (
            <>
              <CustomSelect label={tr('Department')} value={departmentId} onValueChange={setDepartmentId} items={departments} />
              <div className="space-y-1.5">
                <Label>{tr('Levels')}</Label>
                <div className="flex flex-wrap gap-1.5">
                  {LEVELS.map((l) => {
                    const on = levels.includes(l)
                    return (
                      <button
                        key={l}
                        type="button"
                        onClick={() => setLevels(on ? levels.filter((x) => x !== l) : [...levels, l].sort((a, b) => a - b))}
                        className={cn('rounded-lg border px-3 py-1.5 text-sm transition-colors', on ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-muted')}
                      >
                        {l}
                      </button>
                    )
                  })}
                </div>
                <p className="text-[11px] text-muted-foreground">{tr('Polytechnic levels like ND 1 / ND 2 are stored as 100 / 200; name them below.')}</p>
              </div>
              {levels.length > 0 && (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {levels.map((l) => (
                    <Input
                      key={l}
                      value={levelNames[String(l)] ?? ''}
                      onChange={(e) => setLevelNames({ ...levelNames, [String(l)]: e.target.value })}
                      placeholder={tr('{{l}} Level', { l: l })}
                      maxLength={30}
                      aria-label={tr('Name for level {{l}}', { l: l })}
                      className="h-8 text-xs"
                    />
                  ))}
                </div>
              )}
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" className="accent-primary" checked={active} onChange={(e) => setActive(e.target.checked)} />{' '}{tr('Taking students')}
              </label>
            </>
          )}
          <DialogFooter className="gap-2">
            {item && (
              <Button
                type="button"
                variant="ghost"
                className="me-auto text-destructive hover:text-destructive"
                onClick={() => {
                  onClose()
                  void onDelete(`/${path}/${item.id}`, `Delete ${'award' in item ? `${item.award} ` : ''}${item.name}?`)
                }}
              >
                {tr('Delete')}
              </Button>
            )}
            <Button type="button" variant="outline" onClick={onClose}>
              {tr('Cancel')}
            </Button>
            <Button type="submit" disabled={save.isPending} className="gap-1.5">
              {save.isPending && <Loader2 className="size-4 animate-spin" />}{' '}{tr('Save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
