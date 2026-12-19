import { useState } from 'react'
import { Send } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ResponsiveDialog } from '@/components/ui/responsive-dialog'
import { StudentPicker } from './student-picker'
import { useDecideRequest, useInviteGuardian } from './guardians-api'
import type { JoinRequest, StudentPick } from './guardians-api'

import { tr } from '@/lib/i18n'

const RELATIONSHIPS = ['Father', 'Mother', 'Guardian', 'Uncle', 'Aunt', 'Grandparent', 'Sibling', 'Other']
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** The school adds a parent; they get an email to set their own password. */
export function InviteGuardianDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const invite = useInviteGuardian()
  const [student, setStudent] = useState<StudentPick | null>(null)
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', phone: '', relationship: 'Father' })
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const valid = !!student && form.firstName.trim() && form.lastName.trim() && EMAIL_RE.test(form.email.trim())

  const close = (o: boolean) => {
    onOpenChange(o)
    if (!o) {
      setStudent(null)
      setForm({ firstName: '', lastName: '', email: '', phone: '', relationship: 'Father' })
    }
  }
  const submit = () => {
    if (!student || !valid) return
    invite.mutate({ ...form, email: form.email.trim(), studentId: student.id }, { onSuccess: () => close(false) })
  }

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={close}
      title={tr('Invite a parent')}
      description={tr('They\'ll get an email with a link to set their own password. Once they accept, they can see this child on the parent portal straight away.')}
      footer={
        <Button className="w-full gap-1.5 sm:w-auto" disabled={!valid || invite.isPending} onClick={submit}>
          <Send className="size-4" /> {invite.isPending ? 'Sending…' : 'Send invite'}
        </Button>
      }
    >
      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label>{tr('Child')}</Label>
          <StudentPicker value={student} onChange={setStudent} />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="g-first">{tr('First name')}</Label>
            <Input id="g-first" value={form.firstName} onChange={set('firstName')} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="g-last">{tr('Last name')}</Label>
            <Input id="g-last" value={form.lastName} onChange={set('lastName')} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="g-email">{tr('Email')}</Label>
            <Input id="g-email" type="email" value={form.email} onChange={set('email')} placeholder={tr('parent@example.com')} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="g-phone">{tr('Phone (optional)')}</Label>
            <Input id="g-phone" value={form.phone} onChange={set('phone')} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="g-rel">{tr('Relationship')}</Label>
            <select id="g-rel" className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={form.relationship} onChange={set('relationship')}>
              {RELATIONSHIPS.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </div>
        </div>
      </div>
    </ResponsiveDialog>
  )
}

/** Confirm which student a join request is for, then approve it. */
export function ApproveRequestDialog({ request, onClose }: { request: JoinRequest | null; onClose: () => void }) {
  const decide = useDecideRequest()
  const [picked, setPicked] = useState<StudentPick | null>(null)
  const student = picked ?? request?.match ?? null

  const close = () => {
    setPicked(null)
    onClose()
  }

  return (
    <ResponsiveDialog
      open={!!request}
      onOpenChange={(o) => !o && close()}
      title={request ? tr('Approve {{name}}?', { name: request.parent.name }) : ''}
      description={tr('Check this really is the child\'s parent (for example, call the number on the student\'s file) before you approve. They will see results, fees and attendance.')}
      footer={
        <Button
          className="w-full sm:w-auto"
          disabled={!student || decide.isPending}
          onClick={() => request && student && decide.mutate({ id: request.id, action: 'APPROVE', studentId: student.id }, { onSuccess: close })}
        >
          {decide.isPending ? 'Approving…' : student ? `Approve for ${student.name}` : 'Choose the student'}
        </Button>
      }
    >
      {request ? (
        <div className="space-y-4 text-sm">
          <div className="rounded-lg border bg-muted/40 p-3">
            <p>
              <span className="font-medium">{request.parent.name}</span> ({request.relationship}) · {request.parent.email}
              {request.parent.phone ? ` · ${request.parent.phone}` : ''}
            </p>
            <p className="text-muted-foreground">
              {tr('Asked for')}{' '}<span className="font-medium text-foreground">{request.childName}</span>
              {request.childClass ? `, ${request.childClass}` : ''}
              {request.childRegNumber ? `, reg ${request.childRegNumber}` : ''}
            </p>
            {request.note ? <p className="mt-1 italic text-muted-foreground">“{request.note}”</p> : null}
          </div>
          <div className="space-y-1.5">
            <Label>{tr('Which student is this?')}</Label>
            {request.match && !picked ? <p className="text-xs text-muted-foreground">{tr('We found a likely match. Search to pick a different student.')}</p> : null}
            <StudentPicker key={request.id} value={student} onChange={setPicked} initialQuery={request.match ? '' : request.childName} />
          </div>
        </div>
      ) : null}
    </ResponsiveDialog>
  )
}
