import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { toast } from '@/lib/toast'

/** Parent accounts, email invites and join requests (/school/guardians). */

export interface GuardianOverview {
  pendingRequests: number
  pendingInvites: number
  linked: number
  joinLink: string
}
export interface StudentPick {
  id: string
  name: string
  regNumber: string | null
  className: string | null
}
export interface LinkedGuardian {
  id: string
  name: string
  email: string
  phone: string | null
  verified: boolean
  children: Array<{ linkId: string; relationship: string | null; linkedAt: string; studentId: string; name: string; regNumber: string | null; className: string | null }>
}
export type InviteStatus = 'PENDING' | 'ACCEPTED' | 'CANCELLED' | 'EXPIRED'
export interface GuardianInvite {
  id: string
  email: string
  name: string
  phone: string | null
  relationship: string
  status: InviteStatus
  sentAt: string
  expiresAt: string
  acceptedAt: string | null
  student: StudentPick
}
export type RequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED'
export interface JoinRequest {
  id: string
  status: RequestStatus
  childName: string
  childRegNumber: string | null
  childClass: string | null
  relationship: string
  note: string | null
  createdAt: string
  decidedAt: string | null
  decisionNote: string | null
  parent: { id: string; name: string; email: string; phone: string | null }
  match: StudentPick | null
}
export interface InviteInput {
  studentId: string
  firstName: string
  lastName: string
  email: string
  phone?: string
  relationship: string
}

const data = async <T,>(p: Promise<{ data: { data: T } }>) => (await p).data.data
const errMsg = (e: any) => e?.response?.data?.message || 'Something went wrong'

export const useGuardianOverview = () =>
  useQuery({ queryKey: ['guardians', 'overview'], queryFn: () => data<GuardianOverview>(api.get('/school/guardians/overview')) })

export const useLinkedGuardians = (q: string, page: number) =>
  useQuery({
    queryKey: ['guardians', 'linked', q, page],
    queryFn: () => data<{ guardians: Array<LinkedGuardian>; total: number; page: number; pages: number }>(api.get('/school/guardians', { params: { q: q || undefined, page } })),
  })

export const useGuardianInvites = (enabled: boolean) =>
  useQuery({ queryKey: ['guardians', 'invites'], queryFn: () => data<{ invites: Array<GuardianInvite> }>(api.get('/school/guardians/invites')), enabled })

export const useJoinRequests = (status: RequestStatus | 'ALL') =>
  useQuery({
    queryKey: ['guardians', 'requests', status],
    queryFn: () => data<{ requests: Array<JoinRequest> }>(api.get('/school/guardians/requests', { params: { status } })),
  })

export const useStudentSearch = (q: string, enabled: boolean) =>
  useQuery({
    queryKey: ['guardians', 'students', q],
    queryFn: () => data<{ students: Array<StudentPick> }>(api.get('/school/guardians/students', { params: { q: q || undefined } })),
    enabled,
  })

/** A guardians mutation: toast the server's message and refresh everything on the page. */
function useGuardianAction<TVars>(fn: (v: TVars) => Promise<{ message?: string }>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: (r) => {
      if (r.message) toast.success(r.message)
      void qc.invalidateQueries({ queryKey: ['guardians'] })
    },
    onError: (e) => toast.error(errMsg(e)),
  })
}

export const useInviteGuardian = () => useGuardianAction((v: InviteInput) => data<{ message: string }>(api.post('/school/guardians/invites', v)))
export const useResendInvite = () => useGuardianAction((id: string) => data<{ message: string }>(api.post(`/school/guardians/invites/${id}/resend`)))
export const useCancelInvite = () => useGuardianAction((id: string) => data<{ message: string }>(api.post(`/school/guardians/invites/${id}/cancel`)))
export const useUnlinkGuardian = () => useGuardianAction((linkId: string) => data<{ message: string }>(api.delete(`/school/guardians/links/${linkId}`)))
export const useDecideRequest = () =>
  useGuardianAction((v: { id: string; action: 'APPROVE' | 'REJECT'; studentId?: string; note?: string }) =>
    data<{ message: string }>(api.post(`/school/guardians/requests/${v.id}/decide`, { action: v.action, studentId: v.studentId, note: v.note })),
  )
