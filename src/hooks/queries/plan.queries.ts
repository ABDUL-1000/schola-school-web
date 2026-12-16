import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { useRealtime } from '@/lib/realtime'

export type PlanState = 'TRIAL' | 'PAID' | 'FREE'
export type PlanResource = 'students' | 'staff' | 'branches' | 'cbtExams'
export type PlanFeature =
  | 'cleanReportCards'
  | 'publishResults'
  | 'printAllReportCards'
  | 'reportCardDesign'
  | 'multiBranch'
  | 'aiTools'
  | 'unlimitedCbt'
export type PlanTier = 'STANDARD' | 'CBT_PRO' | 'AI_ELITE'
/** Parts of Schola a plan switches on (the server's utils/modules.ts). */
export type ModuleKey =
  | 'results'
  | 'timetable'
  | 'lessonPlans'
  | 'documents'
  | 'cbt'
  | 'practice'
  | 'examReview'
  | 'examCentre'
  | 'payroll'
  | 'staffClockIn'
  | 'recruitment'
  | 'ai'
  | 'reportCardDesign'

export interface PlanBill {
  activeStudents: number
  billedStudents: number
  rate: number
  total: number
  capped: boolean
  cap: number
  floorApplied: boolean
  flatFee: boolean
  agreed: boolean
}

/** A plan the school can choose, priced for this school. */
export interface PlanChoice {
  id: string
  key: string
  name: string
  tagline: string | null
  free: boolean
  pricePerStudent: number
  billedStudentCap: number
  minimumStudents: number
  limits: Record<PlanResource, number | null>
  modules: Array<ModuleKey>
  current: boolean
  bill: PlanBill | null
}

/** The school's plan (from the API): trial, a paid tier, or the free plan. */
export interface SchoolPlan {
  state: PlanState
  tier: PlanTier
  /** The plan in force (null on trial or for schools that paid before plans). */
  plan: { id: string | null; key: string; name: string } | null
  label: string
  endsAt: string | null
  daysLeft: number | null
  limits: Record<PlanResource, number | null>
  features: Record<PlanFeature, boolean>
  /** Modules the school can use now (plan + extras from the Schola team). */
  modules: Array<ModuleKey>
  extras: Array<ModuleKey>
  /** Plan features Schola switched off for this school. */
  removed?: Array<ModuleKey>
  usage: Record<PlanResource, number>
  overLimit: Array<PlanResource>
  plans: Array<PlanChoice>
  catalog: Array<{ key: ModuleKey; label: string; description: string }>
  freeLimits: Record<PlanResource, number | null>
  contact: { email: string; whatsapp: string | null }
  /** The current paid plan's price for this school (null on trial / free). */
  price: { perStudentPerTerm: number; agreed: boolean; minimumStudents: number; maximumStudents: number } | null
  /** What the school pays per term on its current plan. */
  bill: PlanBill | null
}

export const planKeys = { all: ['plan'] as const }

export function usePlanQuery(options?: { refetchInterval?: number }) {
  return useQuery({
    queryKey: planKeys.all,
    queryFn: async () => (await api.get('/school/plan')).data?.data as SchoolPlan | null,
    staleTime: 60_000,
    refetchOnWindowFocus: true,
    refetchInterval: options?.refetchInterval,
  })
}

/** Reload the plan the moment Schola changes it or a payment goes through (server sends "plan-changed"). */
export function usePlanLiveUpdates() {
  const qc = useQueryClient()
  useRealtime('plan-changed', () => {
    void qc.invalidateQueries({ queryKey: planKeys.all })
    void qc.invalidateQueries({ queryKey: ['billing'] })
  })
}

/** True unless the school's plan is known and leaves the module out (so nothing flickers while loading). */
export function useModuleAllowed(module: ModuleKey) {
  const { data } = usePlanQuery()
  return !data || data.modules.includes(module)
}

/** True unless the school's plan is known and leaves the feature out (so nothing flickers while loading). */
export function usePlanAllows(feature: PlanFeature) {
  const { data } = usePlanQuery()
  return !data || data.features[feature]
}
