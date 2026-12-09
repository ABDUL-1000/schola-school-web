import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { toast } from '@/lib/toast'

/** School payroll: monthly salaries, the payroll wallet and staff salary accounts (/school/payroll). */

export const P = '/school/payroll'

export type PayStatus = 'PENDING' | 'HELD' | 'PROCESSING' | 'PAID' | 'FAILED'
export type LineType = 'fixed' | 'percentage' | 'per_day'
export interface PayLine {
  name: string
  type: LineType
  value: number | string
  days?: number | string
}
export interface BankView {
  bankName: string
  accountNumber: string
  accountName: string
}
export interface PayRecord {
  id: string
  staff: { id: string; fullname: string; profileImage: string | null }
  month: number
  year: number
  baseAmount: number
  grossPay: number
  netPay: number
  allowances: Array<PayLine> | null
  deductions: Array<PayLine> | null
  bonuses: Array<PayLine> | null
  note: string | null
  holdReason: string | null
  status: PayStatus
  paidVia: 'WALLET' | 'MANUAL' | null
  paymentDate: string | null
  transferFee: number | null
  failureReason: string | null
  bank: BankView | null
  bankPending: boolean
  /** This month's late-arrival fees for the staff member, and how much is taken from this pay. */
  lateFee?: { amount: number; days: number; deducted: number }
}
export interface PayrollMonth {
  month: number
  year: number
  records: Array<PayRecord>
  totals: { staff: number; net: number; paid: number; unpaid: number; held: number; processing: number }
  walletPay: { balance: number; count: number; salaries: number; fees: number; total: number; missingAccounts: number }
  /** Staff late fees for the month and the school's choice (deduct from salaries or not). */
  lateFees?: LateFees
}
export interface LateFees {
  total: number
  staff: number
  decision: 'DEDUCT' | 'WAIVE' | null
  deducted: number
  /** Late fees exist and no choice yet: salaries can't be paid. */
  needsDecision: boolean
  /** Deducting, but new late days have come in since. */
  outOfDate: boolean
}
export interface WalletEntry {
  id: string
  type: 'TOPUP' | 'SALARY' | 'REFUND'
  amount: number
  fee: number
  amountCharged: number | null
  balanceAfter: number | null
  status: 'PENDING' | 'SUCCESSFUL' | 'REJECTED'
  reference: string
  description: string
  date: string
}
export interface Wallet {
  balance: number
  limits: { min: number; max: number }
  topupExample: { amount: number; youPay: number }
  entries: Array<WalletEntry>
}
export interface AccountRow {
  id: string
  bankName: string
  bankCode: string
  accountNumber: string
  accountName: string
  status: string
  addedBySchool: boolean
  remark: string | null
  reviewedAt: string | null
  createdAt: string
}
export interface Accounts {
  requests: Array<AccountRow & { staff: { id: string; fullname: string; profileImage: string | null }; current: AccountRow | null }>
  staff: Array<{ staff: { id: string; fullname: string; profileImage: string | null }; account: AccountRow | null; pending: boolean }>
}
export interface HistoryMonth {
  month: number
  name: string
  staff: number
  total: number
  paid: number
  unpaid: number
  held: number
  processing: number
}

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
export const naira = (n: number) => `₦${n.toLocaleString('en-NG', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`
export const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '')
export const errorText = (e: unknown, fallback: string) => {
  const err = e as { response?: { data?: { message?: string } }; message?: string } | null
  return err?.response?.data?.message || err?.message || fallback
}
const get = async <T,>(url: string, params?: object) => (await api.get(url, { params })).data.data as T

export const usePayrollMonth = (month: number, year: number) =>
  useQuery({
    queryKey: ['payroll', 'month', month, year],
    queryFn: () => get<PayrollMonth>(P, { month, year }),
    // While transfers are being sent, refresh so results appear.
    refetchInterval: (q) => (q.state.data?.records.some((r) => r.status === 'PROCESSING') ? 8000 : false),
  })
export const useWallet = () => useQuery({ queryKey: ['payroll', 'wallet'], queryFn: () => get<Wallet>(`${P}/wallet`) })
export const useAccounts = () => useQuery({ queryKey: ['payroll', 'accounts'], queryFn: () => get<Accounts>(`${P}/accounts`) })
export const useHistory = (year: number) => useQuery({ queryKey: ['payroll', 'history', year], queryFn: () => get<{ year: number; months: Array<HistoryMonth>; total: number }>(`${P}/history`, { year }) })
export const useBanks = () => useQuery({ queryKey: ['payroll', 'banks'], queryFn: () => get<{ banks: Array<{ name: string; code: string }> }>(`${P}/accounts/banks`), staleTime: 60 * 60 * 1000 })
/** Whether the school has a payout PIN (needed to pay and approve accounts). */
export const usePayoutPin = () => useQuery({ queryKey: ['billing', 'payouts'], queryFn: () => get<{ hasPin: boolean }>('/school/billing/payouts') })

/** POST/PATCH/PUT to /school/payroll, then refresh payroll data. */
export function usePayrollAction<T = unknown>(method: 'post' | 'patch' | 'put', path: string | ((body: any) => string), success?: string | ((r: T) => string)) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: any) => {
      const url = `${P}${typeof path === 'function' ? path(body) : path}`
      const res = method === 'post' ? await api.post(url, body) : method === 'patch' ? await api.patch(url, body) : await api.put(url, body)
      return { data: res.data.data as T, message: res.data.message as string }
    },
    onSuccess: (r) => {
      const msg = typeof success === 'function' ? success(r.data) : success ?? r.message
      if (msg) toast.success(msg)
      void qc.invalidateQueries({ queryKey: ['payroll'] })
    },
    onError: (e) => toast.error(errorText(e, 'Something went wrong')),
  })
}
