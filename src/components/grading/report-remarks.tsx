import { useState } from 'react'
import { Loader2, MessageSquareText } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useSaveReportRemarksMutation } from '@/hooks/queries/grading.queries'
import { toast } from '@/lib/toast'

import { tr } from '@/lib/i18n'

/**
 * The principal's and form master's remarks on one student's report card. Schola fills both
 * with a suggestion from the student's average when report sheets are generated; edit them here.
 */
export function ReportRemarks({ sheet }: { sheet: { id?: string; formTeacherRemark?: string | null; principalRemark?: string | null } | null | undefined }) {
  const [teacher, setTeacher] = useState(sheet?.formTeacherRemark ?? '')
  const [principal, setPrincipal] = useState(sheet?.principalRemark ?? '')
  const save = useSaveReportRemarksMutation()

  if (!sheet?.id) {
    return <p className="rounded-md border bg-muted/40 p-3 text-sm text-muted-foreground">{tr('Generate the report sheets for this class first, then you can write the remarks.')}</p>
  }
  const changed = teacher !== (sheet.formTeacherRemark ?? '') || principal !== (sheet.principalRemark ?? '')

  return (
    <div className="space-y-3 rounded-lg border p-4">
      <h3 className="flex items-center gap-2 font-semibold">
        <MessageSquareText className="size-4 text-primary" />
        {tr('Remarks on this report card')}
      </h3>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="space-y-1.5">
          <Label className="text-xs font-semibold">{tr("Form master's remark")}</Label>
          <Textarea rows={4} maxLength={1000} value={teacher} onChange={(e) => setTeacher(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs font-semibold">{tr("Principal's remark")}</Label>
          <Textarea rows={4} maxLength={1000} value={principal} onChange={(e) => setPrincipal(e.target.value)} />
        </div>
      </div>
      <div className="flex items-center justify-between gap-3">
        <p className="text-[11px] text-muted-foreground">{tr('Form masters can also write their remark from the staff portal.')}</p>
        <Button
          size="sm"
          disabled={!changed || save.isPending}
          onClick={() =>
            save.mutate(
              { reportSheetId: sheet.id!, formTeacherRemark: teacher, principalRemark: principal },
              { onSuccess: () => toast.success(tr('Remarks saved')), onError: (e: any) => toast.error(e?.response?.data?.message || tr('Could not save the remarks')) },
            )
          }
        >
          {save.isPending ? <Loader2 className="me-1 size-4 animate-spin" /> : null}
          {tr('Save remarks')}
        </Button>
      </div>
    </div>
  )
}
