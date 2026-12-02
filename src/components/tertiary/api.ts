import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { toast } from '@/lib/toast'

/** Tertiary institutions: types and API hooks for /school/tertiary (see TERTIARY.md in the backend). */

export type InstitutionType = 'BASIC_SECONDARY' | 'UNIVERSITY' | 'POLYTECHNIC' | 'COLLEGE_OF_EDUCATION'
export const INSTITUTION_LABEL: Record<InstitutionType, string> = {
  BASIC_SECONDARY: 'School',
  UNIVERSITY: 'University',
  POLYTECHNIC: 'Polytechnic',
  COLLEGE_OF_EDUCATION: 'College of Education',
}

export interface Programme {
  id: string
  name: string
  award: string
  code: string | null
  levels: Array<number>
  levelNames: Record<string, string> | null
  active: boolean
  curriculumCourses: number
}
export interface Department {
  id: string
  name: string
  code: string | null
  hodStaffId: string | null
  hod: string | null
  courses: number
  programmes: Array<Programme>
}
export interface Faculty {
  id: string
  name: string
  code: string | null
  deanStaffId: string | null
  dean: string | null
  departments: Array<Department>
}
export interface Structure {
  institutionType: InstitutionType
  faculties: Array<Faculty>
  staff: Array<{ id: string; name: string }>
}

export interface Course {
  id: string
  code: string
  title: string
  creditUnits: number
  level: number
  semester: number
  description: string | null
  departmentId: string
  departmentName: string
  prerequisiteIds: Array<string>
  prerequisites: Array<string>
  active: boolean
  programmes: number
}

export type CourseType = 'CORE' | 'ELECTIVE' | 'REQUIRED'
export interface CurriculumSemester {
  level: number
  semester: number
  creditUnits: number
  coreUnits: number
  warning: string | null
  courses: Array<{ id: string; courseId: string; code: string; title: string; creditUnits: number; type: CourseType; departmentName: string }>
}
export interface Curriculum {
  programme: { id: string; name: string; award: string; levels: Array<number>; levelNames: Record<string, string> | null; departmentName: string }
  limits: { min: number; max: number }
  semesters: Array<CurriculumSemester>
}

export interface Semester {
  id: string
  name: string
  order: number
  startDate: string | null
  endDate: string | null
  isCurrent: boolean
  registrationOpen: boolean
  resultsReleased: boolean
}
export interface SessionWithSemesters {
  id: string
  name: string
  startDate: string
  endDate: string
  isCurrent: boolean
  semesters: Array<Semester>
}

export interface GradeBand {
  grade: string
  min: number
  max: number
  point: number
}
export interface TertiaryRules {
  preset: 'NUC' | 'NBTE' | 'NCE' | 'CUSTOM'
  scale: number
  bands: Array<GradeBand>
  classes: Array<{ name: string; minCgpa: number }>
  carryover: { policy: 'ALL_ATTEMPTS' | 'LATEST_ONLY' | 'BEST_ONLY'; retakeMaxPoint: number | null }
  probation: { cgpaBelow: number; withdrawAfter: number }
  creditUnits: { minPerSemester: number; maxPerSemester: number }
  decimals: 'TRUNCATE' | 'ROUND'
}
export interface RulesExample {
  semesters: Array<{
    label: string
    courses: Array<{ code: string; creditUnits: number; score: number | null; grade: string | null; point: number | null; retake: boolean; capped: boolean; countsInCgpa: boolean }>
    gpa: number | null
    cgpa: number | null
    cgpaCreditUnits: number
    outstanding: Array<string>
  }>
  standing: Array<{ sessionId: string; cgpa: number | null; standing: 'GOOD' | 'PROBATION' | 'WITHDRAWAL' }>
  degree: { cgpa: number | null; className: string | null; eligible: boolean; reason: string | null }
}
export interface RulesResponse {
  institutionType: InstitutionType
  saved: boolean
  rules: TertiaryRules
  presets: Array<{ key: string; label: string; for: InstitutionType; rules: TertiaryRules }>
  example: RulesExample
}

export const errorText = (e: unknown, fallback: string) => {
  const err = e as { response?: { data?: { message?: string } }; message?: string } | null
  return err?.response?.data?.message || err?.message || fallback
}
export const semesterName = (n: number) => (n === 1 ? 'First semester' : n === 2 ? 'Second semester' : 'Summer semester')
export const levelName = (level: number, names: Record<string, string> | null | undefined) => names?.[String(level)] || `${level} Level`

const BASE = '/school/tertiary'
const data = <T,>(r: { data: { data: T } }) => r.data.data

/** Which academic engine the school uses; false while loading. */
export function useInstitution() {
  return useQuery({
    queryKey: ['tertiary', 'status'],
    queryFn: async () => data<{ institutionType: InstitutionType; tertiary: boolean }>(await api.get(`${BASE}/status`)),
    staleTime: 5 * 60 * 1000,
  })
}

export const useStructure = (enabled = true) => useQuery({ queryKey: ['tertiary', 'structure'], queryFn: async () => data<Structure>(await api.get(`${BASE}/structure`)), enabled })

export const useCourses = (q: { departmentId?: string; level?: string; semester?: string; search?: string }) =>
  useQuery({
    queryKey: ['tertiary', 'courses', q],
    queryFn: async () => data<{ courses: Array<Course> }>(await api.get(`${BASE}/courses`, { params: q })),
  })

export const useCurriculum = (programmeId: string | null) =>
  useQuery({
    queryKey: ['tertiary', 'curriculum', programmeId],
    queryFn: async () => data<Curriculum>(await api.get(`${BASE}/programmes/${programmeId}/curriculum`)),
    enabled: !!programmeId,
  })

export const useSemesters = () => useQuery({ queryKey: ['tertiary', 'semesters'], queryFn: async () => data<{ sessions: Array<SessionWithSemesters> }>(await api.get(`${BASE}/semesters`)) })

export const useRules = () => useQuery({ queryKey: ['tertiary', 'rules'], queryFn: async () => data<RulesResponse>(await api.get(`${BASE}/rules`)) })

/** POST/PATCH/PUT/DELETE under /school/tertiary, then refresh everything tertiary. */
export function useTertiaryAction<TBody = unknown, TResult = unknown>(
  method: 'post' | 'patch' | 'put' | 'delete',
  path: (body: TBody) => string,
  opts: { success?: string | ((r: TResult) => string); error?: string; onDone?: (r: TResult) => void } = {},
) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: TBody) => {
      const url = `${BASE}${path(body)}`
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
