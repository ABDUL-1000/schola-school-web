import type { ReactNode } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Drawer, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from '@/components/ui/drawer'
import { useIsMobile } from '@/hooks/use-mobile'
import { cn } from '@/lib/utils'

/**
 * A dialog on desktop and a bottom drawer on phones/tablets, with one API.
 * Use it anywhere a pop-up should become a drawer on small screens:
 *
 *   <ResponsiveDialog open={open} onOpenChange={setOpen} title="Notifications" footer={<Button>…</Button>}>
 *     …content (scrolls inside)…
 *   </ResponsiveDialog>
 */
export interface ResponsiveDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: ReactNode
  description?: ReactNode
  /** Shown beside the title (e.g. a "Mark all read" button). */
  headerAction?: ReactNode
  footer?: ReactNode
  children: ReactNode
  /** Extra classes for the dialog box on desktop (e.g. width: "sm:max-w-lg"). */
  className?: string
  /** Extra classes for the scrolling body. */
  bodyClassName?: string
}

export function ResponsiveDialog({ open, onOpenChange, title, description, headerAction, footer, children, className, bodyClassName }: ResponsiveDialogProps) {
  const isMobile = useIsMobile()

  if (isMobile) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange} direction="bottom">
        <DrawerContent className="max-h-[88vh]">
          <DrawerHeader className="flex-row items-start justify-between gap-3 pb-2 ps-14 pe-4 text-start group-data-[vaul-drawer-direction=bottom]/drawer-content:text-start">
            <div className="min-w-0">
              <DrawerTitle>{title}</DrawerTitle>
              {description && <DrawerDescription>{description}</DrawerDescription>}
            </div>
            {headerAction}
          </DrawerHeader>
          <div className={cn('min-h-0 flex-1 overflow-y-auto px-4 pb-4', bodyClassName)}>{children}</div>
          {footer && <DrawerFooter className="border-t pt-3">{footer}</DrawerFooter>}
        </DrawerContent>
      </Drawer>
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn('flex max-h-[85vh] flex-col gap-0 p-0 sm:max-w-md', className)}>
        <DialogHeader className="flex-row items-start justify-between gap-3 border-b p-4 pe-12 text-start">
          <div className="min-w-0">
            <DialogTitle>{title}</DialogTitle>
            {description && <DialogDescription>{description}</DialogDescription>}
          </div>
          {headerAction}
        </DialogHeader>
        <div className={cn('min-h-0 flex-1 overflow-y-auto p-4', bodyClassName)}>{children}</div>
        {footer && <DialogFooter className="border-t p-4">{footer}</DialogFooter>}
      </DialogContent>
    </Dialog>
  )
}
