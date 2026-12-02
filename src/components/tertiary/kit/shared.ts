import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { toast } from '@/lib/toast'

/**
 * Tertiary kit shared by the school, staff and student portals (copied
 * identically into each). Every hook takes the API base: '/school/tertiary',
 * '/staff/tertiary' or '/student/tertiary'.
 */

export type Base = '/school/tertiary' | '/staff/tertiary' | '/student/tertiary'

export const errorText = (e: unknown, fallback: string) => {
  const err = e as { response?: { data?: { message?: string } }; message?: string } | null
  return err?.response?.data?.message || err?.message || fallback
}
export const levelLabel = (level: number, names?: Record<string, string> | null) => names?.[String(level)] || `${level} Level`
export const fmtDate = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '')
export const gpa = (n: number | null | undefined) => (n === null || n === undefined ? '—' : n.toFixed(2))

const data = <T,>(r: { data: { data: T } }) => r.data.data

export function useKitQuery<T>(base: Base, path: string, params?: Record<string, string | undefined>, enabled = true) {
  return useQuery({
    queryKey: ['tertiary', base, path, params ?? {}],
    queryFn: async () => data<T>(await api.get(`${base}${path}`, { params })),
    enabled,
  })
}

export function useKitAction<TBody = unknown, TResult = unknown>(
  base: Base,
  method: 'post' | 'put' | 'patch' | 'delete',
  path: (b: TBody) => string,
  opts: { success?: string | ((r: TResult) => string); error?: string; onDone?: (r: TResult) => void } = {},
) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: TBody) => {
      const url = `${base}${path(body)}`
      const res = method === 'delete' ? await api.delete(url) : await api[method](url, body)
      return (res.data as { data: TResult }).data
    },
    onSuccess: (r) => {
      const msg = typeof opts.success === 'function' ? opts.success(r) : opts.success
      if (msg) toast.success(msg)
      void qc.invalidateQueries({ queryKey: ['tertiary'] })
      opts.onDone?.(r)
    },
    onError: (e) => toast.error(errorText(e, opts.error ?? 'Something went wrong')),
  })
}

// ---------- Types ----------

export type SheetStatus = 'DRAFT' | 'SUBMITTED' | 'APPROVED'
export type RegStatus = 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REJECTED'

export interface SheetRow {
  studentId: string
  name: string
  matricNumber: string
  programme: string
  level: number
  isCarryover: boolean
  ca: number | null
  exam: number | null
  absent: boolean
  total: number | null
  grade: string | null
  point: number | null
}
export interface Sheet {
  sheet: { id: string; status: SheetStatus; caMax: number; examMax: number; submittedAt: string | null; submittedBy: string | null; approvedAt: string | null; approvedBy: string | null; returnNote: string | null }
  course: { id: string; code: string; title: string; creditUnits: number }
  semester: { id: string; name: string; resultsReleased: boolean }
  lecturers: Array<{ name: string; isCoordinator: boolean }>
  bands: Array<{ grade: string; min: number; max: number; point: number }>
  canEdit: boolean
  canSubmit: boolean
  canApprove: boolean
  canReopen: boolean
  rows: Array<SheetRow>
  summary: { students: number; entered: number; passed: number; distribution: Record<string, number> }
}
export interface SheetsBoard {
  semester: { id: string; name: string; resultsReleased: boolean } | null
  counts: Partial<Record<SheetStatus, number>>
  sheets: Array<{ courseId: string; code: string; title: string; department: string; students: number; lecturers: Array<string>; status: SheetStatus; submittedAt: string | null; submittedBy: string | null; approvedBy: string | null }>
}
export interface RegistrationList {
  semester: { id: string; name: string; registrationOpen: boolean } | null
  counts: Partial<Record<RegStatus, number>>
  advises: Array<string>
  registrations: Array<{ id: string; name: string; matricNumber: string; programme: string; level: number; status: RegStatus; totalUnits: number; courses: number; carryovers: number; submittedAt: string | null }>
}
export interface RegistrationView {
  id: string
  status: RegStatus
  level: number
  totalUnits: number
  submittedAt: string | null
  reviewedAt: string | null
  reviewedBy: string | null
  reviewNote: string | null
  courses: Array<{ courseId: string; code: string; title: string; creditUnits: number; isCarryover: boolean }>
}
export interface RegistrationDetail {
  student: { name: string; email: string | null; photo: string | null; matricNumber: string; programme: string; level: number }
  semester: string
  limits: { minPerSemester: number; maxPerSemester: number }
  registration: RegistrationView
  carryoversDue: Array<string>
  problems: Array<string>
}
export interface SemesterList {
  sessions: Array<{ id: string; name: string; isCurrent: boolean; semesters: Array<{ id: string; name: string; order: number; isCurrent: boolean; registrationOpen: boolean; resultsReleased: boolean }> }>
}
export interface Results {
  school: { name: string; kind: string }
  student: { name: string; gender: string | null; photo: string | null; matricNumber: string; programme: string; award: string; department: string; faculty: string; level: number; entryMode: string; entrySession: string | null; status: string; graduatedAt: string | null; classOfDegree: string | null }
  scale: number
  semesters: Array<{
    label: string
    session: string
    semester: string
    courses: Array<{ code: string; title: string; creditUnits: number; score: number | null; grade: string | null; point: number | null; retake: boolean; capped: boolean; countsInCgpa: boolean }>
    creditUnits: number
    gradePoints: number
    gpa: number | null
    cumulativeUnits: number
    cumulativePoints: number
    cgpa: number | null
    outstanding: Array<string>
  }>
  standing: Array<{ sessionId: string; session: string; cgpa: number | null; standing: 'GOOD' | 'PROBATION' | 'WITHDRAWAL' }>
  degree: { cgpa: number | null; className: string | null; eligible: boolean; reason: string | null }
  outstanding: Array<string>
}

export const SHEET_STYLE: Record<SheetStatus, { label: string; cls: string }> = {
  DRAFT: { label: 'Being entered', cls: 'bg-muted text-muted-foreground' },
  SUBMITTED: { label: 'Awaiting approval', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300' },
  APPROVED: { label: 'Approved', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' },
}
export const REG_STYLE: Record<RegStatus, { label: string; cls: string }> = {
  DRAFT: { label: 'Not submitted', cls: 'bg-muted text-muted-foreground' },
  SUBMITTED: { label: 'Awaiting approval', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300' },
  APPROVED: { label: 'Approved', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' },
  REJECTED: { label: 'Sent back', cls: 'bg-destructive/10 text-destructive' },
}
