import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Copy, KeyRound, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { confirmDialog } from '@/components/ui/confirm-dialog'
import { api } from '@/lib/api'
import { toast } from '@/lib/toast'

import { tr } from '@/lib/i18n'

/**
 * The code a parent enters in the Schola parent portal to link this child.
 * Parents whose email is on the child's guardian record are linked automatically.
 */
export function GuardianLinkCode({ studentId, code }: { studentId: string; code: string | null | undefined }) {
  const qc = useQueryClient()
  const regenerate = useMutation({
    mutationFn: async () => (await api.post(`/school/student/${studentId}/regenerate-link-code`)).data,
    onSuccess: () => {
      toast.success(tr('New link code created. The old one no longer works.'))
      void qc.invalidateQueries()
    },
    onError: () => toast.error(tr('Could not create a new code')),
  })
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-muted/30 p-4">
      <KeyRound className="size-5 text-primary" />
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium">{tr('Parent portal link code')}</div>
        <div className="text-xs text-muted-foreground">{tr('Give this to the child’s parent or guardian to see fees, results and report cards in the parent portal. Guardians whose email is listed below are linked automatically.')}</div>
      </div>
      <span className="rounded-md bg-background px-3 py-1.5 font-mono text-lg font-semibold tracking-widest">{code ?? '—'}</span>
      {code && (
        <Button
          variant="outline"
          size="sm"
          className="gap-1.5"
          onClick={() => void navigator.clipboard.writeText(code).then(() => toast.success(tr('Copied')))}
        >
          <Copy className="size-3.5" />{' '}{tr('Copy')}
        </Button>
      )}
      <Button
        variant="ghost"
        size="sm"
        className="gap-1.5"
        disabled={regenerate.isPending}
        onClick={() =>
          void confirmDialog({ title: 'Create a new link code?', description: 'The current code stops working. Parents already linked stay linked.', confirmText: 'Create new code' }).then((ok) => {
            if (ok) regenerate.mutate()
          })
        }
      >
        <RefreshCw className="size-3.5" />{' '}{tr('New code')}
      </Button>
    </div>
  )
}
