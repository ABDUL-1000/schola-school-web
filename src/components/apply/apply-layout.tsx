import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { CheckCircle2, Loader2, XCircle } from 'lucide-react'
import { api } from '@/lib/api'
import { getSubdomain } from '@/lib/subdomain'
import { cn } from '@/lib/utils'

import { tr } from '@/lib/i18n'

export interface ApplySchoolInfo {
  school: {
    schoolName: string
    slug: string
    logo?: string | null
    address?: string | null
    city?: string | null
    state?: string | null
    email?: string | null
    phone?: string | null
  }
  branches: Array<{ id: string; name: string }>
  classes: Array<{ id: string; name: string; branchId: string }>
  acceptingStaff: boolean
  acceptingStudents: boolean
}

/** School slug: from the route (/:slug/enroll), else the subdomain, else ?school=. */
export function resolveApplySlug(routeSlug?: string, searchSlug?: string) {
  return routeSlug || getSubdomain() || searchSlug || null
}

export function useApplySchool(slug: string | null) {
  return useQuery({
    queryKey: ['public-apply', slug],
    queryFn: async (): Promise<ApplySchoolInfo> => (await api.get(`/public/apply/${slug}`)).data?.data,
    enabled: !!slug,
    retry: false,
    staleTime: 5 * 60 * 1000,
  })
}

/**
 * Tenant-branded public shell: school badge + "School Management Portal" bar,
 * warm grey page, footer. Handles loading / not-found / closed states.
 */
export function PublicShell({
  info,
  isLoading,
  notFound,
  closed,
  children,
}: {
  info?: ApplySchoolInfo
  isLoading: boolean
  notFound: boolean
  closed?: boolean
  children: ReactNode
}) {
  const school = info?.school
  return (
    <div className="flex min-h-screen flex-col bg-[#f5f4f1] text-[#111827]">
      <header className="border-b border-black/5 bg-white">
        <div className="flex items-center gap-2.5 px-4 py-3">
          <SchoolBadge name={school?.schoolName} logo={school?.logo} />
          <div className="min-w-0 leading-tight">
            <div className="truncate text-sm font-bold">{school?.schoolName || 'School portal'}</div>
            <div className="truncate text-[11px] text-gray-500">{tr('School Management Portal')}</div>
          </div>
        </div>
      </header>

      <main className="flex-1 px-4 py-10">
        {isLoading ? (
          <Loader2 className="mx-auto mt-16 size-6 animate-spin text-[#1a56ff]" />
        ) : notFound || !info ? (
          <StatusCard tone="error" title={tr('School not found')} text={tr('This link is not valid. Please check the link the school shared with you.')} />
        ) : closed ? (
          <StatusCard
            tone="error"
            title={tr('Applications are closed')}
            text={tr('{{schoolName}} is not accepting applications through this link right now.{{value}}', { schoolName: info.school.schoolName, value: info.school.email ? tr('Contact {{email}} for help.', { email: info.school.email }) : '' })}
          />
        ) : (
          children
        )}
      </main>

      <footer className="border-t border-black/5 py-5 text-center text-[11px] text-gray-500">
        {tr('Copyright © {{getFullYear}} {{value}}. Powered by Schola.', { getFullYear: new Date().getFullYear(), value: school?.schoolName || tr('Schola') })}
      </footer>
    </div>
  )
}

export function SchoolBadge({ name, logo, size = 'sm' }: { name?: string; logo?: string | null; size?: 'sm' | 'lg' | 'xl' }) {
  const box = size === 'xl' ? 'size-20 rounded-2xl text-3xl' : size === 'lg' ? 'size-11 rounded-xl text-lg' : 'size-8 rounded-lg text-sm'
  if (logo) return <img src={logo} alt={name ? tr('{{name}} logo', { name: name }) : ''} className={cn(box, 'shrink-0 bg-white object-contain', size === 'xl' && 'p-1.5 shadow-sm ring-1 ring-black/5')} />
  return (
    <div className={cn(box, 'flex shrink-0 items-center justify-center bg-[#1a56ff] font-bold text-white')}>
      {(name || 'S').trim().charAt(0).toUpperCase()}
    </div>
  )
}

/** The school's logo and name above a public form (enrolment, staff registration). */
export function SchoolHero({ school, title, children }: { school?: ApplySchoolInfo['school']; title: string; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col items-center text-center">
      <SchoolBadge name={school?.schoolName} logo={school?.logo} size="xl" />
      <div className="mt-3 text-sm font-semibold text-gray-700">{school?.schoolName}</div>
      <h1 className="mt-1 text-xl font-bold">{title}</h1>
      {children}
    </div>
  )
}

export function StatusCard({
  tone,
  title,
  text,
  children,
}: {
  tone: 'success' | 'error'
  title: string
  text: string
  children?: ReactNode
}) {
  return (
    <div className="mx-auto max-w-lg rounded-2xl border border-black/5 bg-white p-8 text-center shadow-sm">
      {tone === 'success' ? (
        <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-emerald-50">
          <CheckCircle2 className="size-8 text-emerald-600" />
        </div>
      ) : (
        <XCircle className="mx-auto size-10 text-gray-400" />
      )}
      <h2 className="mt-4 text-lg font-bold">{title}</h2>
      <p className="mt-2 text-sm text-gray-600">{text}</p>
      {children}
    </div>
  )
}

/** Shared input styling for the public forms (light filled fields, as in the design). */
export const fieldClass =
  'h-10 w-full rounded-lg border border-black/[0.08] bg-[#f3f2ef] px-3 text-sm text-gray-900 outline-none placeholder:text-gray-400 focus:border-[#1a56ff] focus:bg-white focus:ring-2 focus:ring-[#1a56ff]/15'

export function FieldLabel({ children, required, hint, htmlFor }: { children: ReactNode; required?: boolean; hint?: string; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 block text-xs font-medium text-gray-700">
      {children}
      {required && <span className="ms-0.5 text-red-500">*</span>}
      {hint && <span className="ms-1 text-[10px] font-normal text-gray-400">({hint})</span>}
    </label>
  )
}

export function FieldError({ message }: { message?: string }) {
  if (!message) return null
  return <p className="mt-1 text-[11px] text-red-600">{message}</p>
}
