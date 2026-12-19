import { useState } from 'react'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { Bell, BellOff, CheckCheck, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ResponsiveDialog } from '@/components/ui/responsive-dialog'
import { api } from '@/lib/api'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'
import { useRealtime } from '@/lib/realtime'

import { tr } from '@/lib/i18n'

/**
 * The bell in the top bar: unread count, a dialog (drawer on phones) with the
 * notifications, and live delivery over the socket. Shared by every portal
 * (copied identically); `base` is the portal's API prefix, e.g. "/school".
 */

interface Item {
  id: string
  kind: string
  title: string
  body: string
  link: string | null
  readAt: string | null
  createdAt: string
}
interface Page {
  unread: number
  items: Array<Item>
  more: boolean
}

const ago = (iso: string) => {
  const s = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000))
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)} min ago`
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`
  if (s < 7 * 86400) return `${Math.floor(s / 86400)} d ago`
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

export function NotificationBell({ base }: { base: '/school' | '/staff' | '/student' | '/guardian' }) {
  const [open, setOpen] = useState(false)
  const qc = useQueryClient()
  const router = useRouter()
  const key = ['notifications', base]

  const count = useQuery({
    queryKey: [...key, 'unread'],
    queryFn: async () => ((await api.get(`${base}/notifications/unread`)).data.data as { unread: number }).unread,
    // The socket pushes new ones; this is a fallback if it's unavailable.
    refetchInterval: 120_000,
  })
  const list = useInfiniteQuery({
    queryKey: [...key, 'list'],
    queryFn: async ({ pageParam }) => (await api.get(`${base}/notifications`, { params: { before: pageParam || undefined } })).data.data as Page,
    initialPageParam: '',
    getNextPageParam: (last) => (last.more ? last.items.at(-1)?.createdAt : undefined),
    enabled: open,
  })
  const refresh = () => void qc.invalidateQueries({ queryKey: key })

  useRealtime('notification', (n: { title: string; body: string }) => {
    refresh()
    toast.info(n.title, n.body.length > 140 ? `${n.body.slice(0, 140)}…` : n.body)
  })

  const readOne = useMutation({ mutationFn: (id: string) => api.post(`${base}/notifications/${id}/read`), onSuccess: refresh })
  const readAll = useMutation({ mutationFn: () => api.post(`${base}/notifications/read-all`), onSuccess: refresh })

  const items = list.data?.pages.flatMap((p) => p.items) ?? []
  const unread = count.data ?? 0

  const openItem = (n: Item) => {
    if (!n.readAt) readOne.mutate(n.id)
    if (n.link) {
      setOpen(false)
      router.history.push(n.link)
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="relative inline-flex size-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        aria-label={unread ? tr('Notifications, {{unread}} unread', { unread: unread }) : tr('Notifications')}
      >
        <Bell className="size-5" />
        {unread > 0 && (
          <span className="absolute -end-0.5 -top-0.5 flex min-w-[18px] items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold leading-[18px] text-white">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>
      <ResponsiveDialog
        open={open}
        onOpenChange={setOpen}
        title={tr('Notifications')}
        description={unread ? tr('{{unread}} unread', { unread: unread }) : tr('You’re all caught up')}
        headerAction={
          unread > 0 ? (
            <Button variant="ghost" size="sm" className="shrink-0 gap-1.5" disabled={readAll.isPending} onClick={() => readAll.mutate()}>
              <CheckCheck className="size-4" />{' '}{tr('Mark all read')}
            </Button>
          ) : undefined
        }
        bodyClassName="p-0 sm:p-0"
        className="sm:max-w-md"
      >
        {list.isLoading ? (
          <div className="flex justify-center p-10">
            <Loader2 className="size-6 animate-spin text-primary" />
          </div>
        ) : !items.length ? (
          <div className="flex flex-col items-center gap-2 p-10 text-center text-sm text-muted-foreground">
            <BellOff className="size-8" />{' '}{tr('No notifications yet.')}
          </div>
        ) : (
          <ul className="divide-y">
            {items.map((n) => (
              <li key={n.id}>
                <button type="button" onClick={() => openItem(n)} className={cn('flex w-full gap-3 px-4 py-3 text-start transition-colors hover:bg-muted/50', !n.readAt && 'bg-primary/[0.04]')}>
                  <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', n.readAt ? 'bg-transparent' : 'bg-primary')} />
                  <span className="min-w-0 flex-1">
                    <span className={cn('block text-sm', !n.readAt && 'font-semibold')}>{n.title}</span>
                    <span className="mt-0.5 line-clamp-3 block whitespace-pre-line text-xs text-muted-foreground">{n.body}</span>
                    <span className="mt-1 block text-[11px] text-muted-foreground">{ago(n.createdAt)}</span>
                  </span>
                </button>
              </li>
            ))}
            {list.hasNextPage && (
              <li className="p-3 text-center">
                <Button variant="ghost" size="sm" disabled={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>
                  {list.isFetchingNextPage ? <Loader2 className="size-4 animate-spin" /> : tr('Show older')}
                </Button>
              </li>
            )}
          </ul>
        )}
      </ResponsiveDialog>
    </>
  )
}
