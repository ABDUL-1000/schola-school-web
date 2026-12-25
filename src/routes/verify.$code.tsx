import { createFileRoute } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Award, BadgeCheck, Building2, IdCard, Loader2, Mail, MapPin, Phone, ShieldAlert, ShieldCheck } from 'lucide-react'
import { api } from '@/lib/api'
import { cn } from '@/lib/utils'

import { tr } from '@/lib/i18n'

/** Public page a scanned ID card or certificate QR code opens: <school>.<domain>/verify/<code> */
export const Route = createFileRoute('/verify/$code')({
  component: VerifyPage,
})

interface School {
  name: string
  logo: string | null
  address: string | null
  phone: string | null
  email: string | null
  motto: string | null
}
type Result =
  | {
      type: 'student' | 'staff'
      valid: boolean
      status: string
      school: School
      person: { name: string; photo: string | null; idNumber: string; className?: string | null; role?: string | null; gender: string | null; department: string | null; branch: string | null }
      session: string | null
      validUntil: string | null
    }
  | {
      type: 'certificate'
      valid: boolean
      status: string
      school: School
      certificate: { title: string; serial: string; recipientName: string; regNumber: string | null; photo: string | null; className: string | null; sessionName: string | null; issuedAt: string }
    }

const fmt = (d: string) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })

function VerifyPage() {
  const { code } = Route.useParams()
  const { data, isLoading, error } = useQuery({
    queryKey: ['verify', code],
    queryFn: async () => (await api.get(`/public/verify/${encodeURIComponent(code)}`)).data.data as Result,
    retry: false,
  })

  return (
    <div className="min-h-screen bg-gradient-to-b from-muted/50 to-background px-4 py-10">
      <div className="mx-auto max-w-md space-y-4">
        {isLoading ? (
          <div className="flex justify-center p-16">
            <Loader2 className="size-8 animate-spin text-primary" />
          </div>
        ) : error || !data ? (
          <div className="rounded-2xl border border-destructive/30 bg-background p-6 text-center shadow-sm">
            <ShieldAlert className="mx-auto size-12 text-destructive" />
            <h1 className="mt-3 text-xl font-bold">{tr('Not verified')}</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {(error as { message?: string } | null)?.message ||
                tr("This code isn't valid. The card or certificate may be fake, or was removed by the school.")}
            </p>
          </div>
        ) : (
          <Verified data={data} />
        )}
        <p className="text-center text-xs text-muted-foreground">{tr('Verified by Schola for the school named above.')}</p>
      </div>
    </div>
  )
}

function Verified({ data }: { data: Result }) {
  const s = data.school
  const kindLabel = data.type === 'certificate' ? tr('Certificate') : data.type === 'staff' ? tr('Staff ID card') : tr('Student ID card')
  return (
    <div className="overflow-hidden rounded-2xl border bg-background shadow-sm">
      {/* School */}
      <div className="flex items-center gap-3 border-b bg-muted/30 p-4">
        {s.logo ? (
          <img src={s.logo} alt="" className="size-12 rounded-lg bg-white object-contain p-0.5" />
        ) : (
          <div className="flex size-12 items-center justify-center rounded-lg bg-primary/10">
            <Building2 className="size-6 text-primary" />
          </div>
        )}
        <div className="min-w-0">
          <div className="font-bold leading-tight">{s.name}</div>
          {s.motto && <div className="text-xs italic text-muted-foreground">{s.motto}</div>}
        </div>
      </div>

      {/* Verdict */}
      <div className={cn('flex items-center gap-3 px-4 py-3', data.valid ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300' : 'bg-amber-50 text-amber-900 dark:bg-amber-500/10 dark:text-amber-200')}>
        {data.valid ? <ShieldCheck className="size-6 shrink-0" /> : <ShieldAlert className="size-6 shrink-0" />}
        <div>
          <div className="font-semibold">{data.valid ? tr('Genuine {{kind}}', { kind: kindLabel.toLowerCase() }) : tr('{{kind}} no longer valid', { kind: kindLabel })}</div>
          <div className="text-xs opacity-80">{tr(data.status)}</div>
        </div>
      </div>

      {/* Holder */}
      <div className="space-y-4 p-4">
        {data.type === 'certificate' ? (
          <>
            <Holder name={data.certificate.recipientName} photo={data.certificate.photo} icon={<Award className="size-4" />} sub={data.certificate.title} />
            <Rows
              rows={[
                [tr('Certificate number'), data.certificate.serial],
                [tr('Reg. number'), data.certificate.regNumber],
                [tr('Class'), data.certificate.className],
                [tr('Session'), data.certificate.sessionName],
                [tr('Given on'), fmt(data.certificate.issuedAt)],
              ]}
            />
          </>
        ) : (
          <>
            <Holder
              name={data.person.name}
              photo={data.person.photo}
              icon={data.type === 'staff' ? <BadgeCheck className="size-4" /> : <IdCard className="size-4" />}
              sub={data.type === 'staff' ? data.person.role || tr('Staff') : data.person.className || tr('Student')}
            />
            <Rows
              rows={[
                [data.type === 'staff' ? tr('Staff number') : tr('Reg. number'), data.person.idNumber],
                [tr('Department'), data.person.department],
                [tr('Branch'), data.person.branch],
                [tr('Gender'), data.person.gender],
                [tr('Session'), data.session],
                [tr('Card valid until'), data.validUntil ? fmt(data.validUntil) : null],
              ]}
            />
          </>
        )}
      </div>

      {/* School contacts */}
      {(s.address || s.phone || s.email) && (
        <div className="space-y-1.5 border-t bg-muted/20 p-4 text-sm">
          <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{tr('Contact the school')}</div>
          {s.address && (
            <div className="flex gap-2">
              <MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              {s.address}
            </div>
          )}
          {s.phone && (
            <a href={`tel:${s.phone}`} className="flex gap-2 hover:underline">
              <Phone className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              {s.phone}
            </a>
          )}
          {s.email && (
            <a href={`mailto:${s.email}`} className="flex gap-2 hover:underline">
              <Mail className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              {s.email}
            </a>
          )}
        </div>
      )}
    </div>
  )
}

function Holder({ name, photo, sub, icon }: { name: string; photo: string | null; sub: string; icon: ReactNode }) {
  return (
    <div className="flex items-center gap-4">
      {photo ? (
        <img src={photo} alt="" className="size-20 rounded-xl border object-cover" />
      ) : (
        <div className="flex size-20 items-center justify-center rounded-xl border bg-muted text-2xl font-bold text-muted-foreground">
          {name
            .split(/\s+/)
            .slice(0, 2)
            .map((w) => w.charAt(0))
            .join('')}
        </div>
      )}
      <div className="min-w-0">
        <div className="text-lg font-bold leading-tight">{name}</div>
        <div className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
          {icon}
          {sub}
        </div>
      </div>
    </div>
  )
}

function Rows({ rows }: { rows: Array<[string, string | null]> }) {
  return (
    <dl className="divide-y rounded-lg border text-sm">
      {rows
        .filter((r): r is [string, string] => !!r[1])
        .map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 px-3 py-2">
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="text-end font-medium">{v}</dd>
          </div>
        ))}
    </dl>
  )
}
