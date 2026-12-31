import { api } from '@/lib/api'

export interface SchoolToday {
  term: { id: string; name: string; session: string; endsAt: string; daysLeft: number } | null
  staff: { total: number; clockedIn: number; late: number; notIn: number }
  students: { present: number; absent: number; late: number; classesMarked: number; classes: number }
  approvals: {
    papers: number
    cbt: number
    lessonPlans: number
    leave: number
    devices: number
    staffApplications: number
    admissions: number
  }
  feesToday: { amount: number; payments: number }
  ai: { left: number; free: boolean; endsAt: string | null } | null
}

export const mainApi = {
  getDashboardMetrics: async () => {
    const response = await api.get('/school/dashboard')
    return response.data.data
  },
  getDashboardToday: async (): Promise<SchoolToday> => {
    const response = await api.get('/school/dashboard/today')
    return response.data.data
  },
}
