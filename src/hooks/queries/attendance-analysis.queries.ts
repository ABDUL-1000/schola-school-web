import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'
import type { ClassAnalysis, Group, RegisterSheet, SchoolAnalysis } from '@/components/attendance/analysis/types'

/** Student attendance analysis, holidays and register settings (school side). */

const BASE = '/school/attendance'
const keys = { all: ['attendance-analysis'] as const }

export interface RangeQuery {
  termId?: string
  from?: string
  to?: string
  group?: Group
}
const clean = (q: RangeQuery) => Object.fromEntries(Object.entries(q).filter(([, v]) => v))

export function useSchoolAnalysisQuery(q: RangeQuery) {
  return useQuery({
    queryKey: [...keys.all, 'school', q],
    queryFn: async () => (await api.get(`${BASE}/analysis`, { params: clean(q) })).data.data as SchoolAnalysis,
  })
}

export function useClassAnalysisQuery(classId: string | undefined, q: RangeQuery) {
  return useQuery({
    queryKey: [...keys.all, 'class', classId, q],
    queryFn: async () => (await api.get(`${BASE}/class/${classId}/analysis`, { params: clean(q) })).data.data as ClassAnalysis,
    enabled: !!classId,
  })
}

export async function fetchRegisterSheet(classId: string, q: RangeQuery) {
  return (await api.get(`${BASE}/class/${classId}/register-sheet`, { params: clean(q) })).data.data as RegisterSheet
}

export interface HolidayItem {
  key: string | null
  id: string | null
  name: string
  startDate: string
  endDate: string
  kind: string
  source: 'BUILTIN' | 'SCHOOL'
  estimated: boolean
  removed?: boolean
}

export function useHolidaysQuery(year: number) {
  return useQuery({
    queryKey: [...keys.all, 'holidays', year],
    queryFn: async () => (await api.get(`${BASE}/holidays`, { params: { year } })).data.data as Array<HolidayItem>,
  })
}

export interface RegisterSettings {
  registerSessions: number
  absenceAlertDays: number
  absenceAlertPercent: number
}
export function useRegisterSettingsQuery() {
  return useQuery({
    queryKey: [...keys.all, 'settings'],
    queryFn: async () => (await api.get(`${BASE}/register-settings`)).data.data as RegisterSettings,
  })
}

function useAnalysisMutation<T>(fn: (v: T) => Promise<any>) {
  const qc = useQueryClient()
  return useMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries({ queryKey: keys.all }) })
}

export const useSaveRegisterSettings = () => useAnalysisMutation((b: Partial<RegisterSettings>) => api.patch(`${BASE}/register-settings`, b).then((r) => r.data.data))
export const useAddHoliday = () =>
  useAnalysisMutation((b: { name: string; startDate: string; endDate: string; kind: string }) => api.post(`${BASE}/holidays`, b).then((r) => r.data.data))
export const useUpdateHoliday = () =>
  useAnalysisMutation(({ id, ...b }: { id: string; name?: string; startDate?: string; endDate?: string; kind?: string }) => api.patch(`${BASE}/holidays/${id}`, b).then((r) => r.data.data))
export const useRemoveHoliday = () => useAnalysisMutation((id: string) => api.delete(`${BASE}/holidays/${id}`).then((r) => r.data.data))
export const useSetBuiltinHoliday = () =>
  useAnalysisMutation(({ key, ...b }: { key: string; startDate?: string; endDate?: string; name?: string; open?: boolean }) =>
    api.patch(`${BASE}/holidays/builtin/${key}`, b).then((r) => r.data.data),
  )
