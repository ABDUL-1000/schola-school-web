import { LogOut } from 'lucide-react'
import { toast } from '@/lib/toast'
import { markSigningOut } from '@/api'
import { useLogoutMutation } from '@/hooks/queries/auth.queries'

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { confirmDialog } from '@/components/ui/confirm-dialog'
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@/components/ui/sidebar'
import { SkeletonPattern } from './patterns/p-skeleton-1'

import { tr } from '@/lib/i18n'

export function NavUser({
  user,
  isLoading,
}: {
  user: {
    name: string
    email: string
    avatar?: string
  }
  isLoading?: boolean
}) {
  const { mutateAsync: logoutAsync } = useLogoutMutation()

  const handleLogout = () => {
    markSigningOut()
    toast.success(tr('Logging out...'))
    // The mutation's onSettled clears the session and redirects, even on error.
    void logoutAsync().catch(() => undefined)
  }

  if (isLoading) {
    return (
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton size="lg" className="cursor-default">
            {/* <Skeleton className="h-8 w-8 rounded-lg" />
            <div className="grid flex-1 gap-1.5">
              <Skeleton className="h-3.5 w-[120px]" />
              <Skeleton className="h-3 w-[160px]" />
            </div> */}
            <SkeletonPattern />
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    )
  }

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        {/* The confirmation is the app-wide dialog (outside the sidebar), so it stays open
            on phones, where tapping a sidebar button closes the sidebar. */}
        <SidebarMenuButton
          size="lg"
          className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
          onClick={() =>
            void confirmDialog({
              title: 'Log out?',
              description: 'You will be signed out of your account and taken to the login page.',
              confirmText: 'Log out',
            }).then((ok) => {
              if (ok) handleLogout()
            })
          }
        >
          <Avatar className="h-8 w-8 rounded-lg">
            <AvatarImage src={user.avatar} alt={user.name} />
            <AvatarFallback className="rounded-lg bg-sidebar-primary text-sidebar-primary-foreground font-bold">
              {user.name.charAt(0).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="grid flex-1 text-start text-sm leading-tight group-data-[collapsible=icon]:hidden">
            <span className="truncate font-medium">{user.name}</span>
            <span className="truncate text-xs">{user.email}</span>
          </div>
          <LogOut className="ms-auto size-4 group-data-[collapsible=icon]:hidden" />
        </SidebarMenuButton>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}
