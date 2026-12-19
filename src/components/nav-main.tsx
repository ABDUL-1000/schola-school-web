import { Link, useLocation } from '@tanstack/react-router'
import { ChevronRight, Lock, type LucideIcon } from 'lucide-react'
import { moduleForPath, useLockedModules } from '@/components/plan/module-routes'
import * as React from 'react'

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import { useTranslation } from 'react-i18next'
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar,
} from '@/components/ui/sidebar'

import { tr } from '@/lib/i18n'

/** A sub-item url may carry a query string (e.g. /dashboard/tertiary?tab=rules). */
const splitUrl = (url: string) => {
  const [path, query = ''] = url.split('?')
  return { path, search: Object.fromEntries(new URLSearchParams(query)) }
}

export function NavMain({
  items,
}: {
  items: Array<{
    title: string
    url: string
    icon?: LucideIcon
    isActive?: boolean
    items?: Array<{
      title: string
      url: string
    }>
  }>
}) {
  const { t } = useTranslation()
  const { pathname, search } = useLocation()
  const matches = (url: string) => {
    const u = splitUrl(url)
    const current = search as Record<string, unknown>
    if (pathname !== u.path) return false
    // With no query in the address bar, the first sub-item for this path is the default.
    const firstForPath = items.flatMap((i) => i.items ?? []).find((x) => splitUrl(x.url).path === u.path)?.url
    return Object.entries(u.search).every(([k, v]) => (current[k] === undefined ? url === firstForPath : String(current[k]) === v))
  }
  const { state, setOpen } = useSidebar()
  // Pages outside the school's plan get a lock (they open an upgrade screen).
  const locked = useLockedModules()
  const isLocked = (url: string) => {
    const m = moduleForPath(url)
    return !!m && locked.has(m)
  }
  const [openSection, setOpenSection] = React.useState<string | null>(null)

  // Update open section based on current route
  React.useEffect(() => {
    const activeSection = items.find((item) =>
      item.items?.some((sub) => matches(sub.url)),
    )
    if (activeSection) {
      setOpenSection(activeSection.title)
    } else {
      setOpenSection(null)
    }
  }, [pathname, search, items])

  return (
    <SidebarGroup>
      <SidebarGroupLabel className="text-sidebar-foreground/70 tracking-wider">{t('Platform')}</SidebarGroupLabel>
      <SidebarMenu>
        {items.map((item) => {
          const hasItems = item.items && item.items.length > 0
          const isActive = pathname === item.url

          if (!hasItems) {
            return (
              <SidebarMenuItem key={item.title}>
                <SidebarMenuButton
                  asChild
                  tooltip={t(item.title)}
                  isActive={isActive}
                  className="ps-4"
                >
                  <Link to={item.url}>
                    {item.icon && <item.icon />}
                    <span className="group-data-[collapsible=icon]:hidden">{t(item.title)}</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            )
          }

          const isSectionOpen = openSection === item.title
          const isSectionActive = item.items?.some((subItem) => matches(subItem.url))

          return (
            <Collapsible
              key={item.title}
              asChild
              open={isSectionOpen}
              onOpenChange={(open) => setOpenSection(open ? item.title : null)}
              className="group/collapsible"
            >
              <SidebarMenuItem>
                <CollapsibleTrigger asChild>
                  <SidebarMenuButton
                    tooltip={t(item.title)}
                    closeOnMobileClick={false}
                    className="ps-4"
                    isActive={isSectionActive && state === 'collapsed'}
                    onClick={() => {
                      if (state === 'collapsed') {
                        setOpen(true)
                      }
                    }}
                  >
                    {item.icon && <item.icon />}
                    <span className="group-data-[collapsible=icon]:hidden">{t(item.title)}</span>
                    <ChevronRight className="ms-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90 group-data-[collapsible=icon]:hidden" />
                  </SidebarMenuButton>
                </CollapsibleTrigger>
                <CollapsibleContent>
                  <SidebarMenuSub>
                    {item.items?.map((subItem) => (
                      <SidebarMenuSubItem key={subItem.title}>
                        <SidebarMenuSubButton
                          asChild
                          isActive={matches(subItem.url)}
                        >
                          <Link to={splitUrl(subItem.url).path} search={splitUrl(subItem.url).search}>
                            <span>{t(subItem.title)}</span>
                            {isLocked(subItem.url) && <Lock className="ms-auto size-3 opacity-60" aria-label={tr('Not in your plan')} />}
                          </Link>
                        </SidebarMenuSubButton>
                      </SidebarMenuSubItem>
                    ))}
                  </SidebarMenuSub>
                </CollapsibleContent>
              </SidebarMenuItem>
            </Collapsible>
          )
        })}
      </SidebarMenu>
    </SidebarGroup>
  )
}
