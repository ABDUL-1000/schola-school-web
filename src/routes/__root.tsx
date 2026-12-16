import {
  Outlet,
  createRootRouteWithContext,
  redirect,
} from '@tanstack/react-router'
import { Toaster } from '@/components/ui/sonner'

import type { QueryClient } from '@tanstack/react-query'
import type { AuthState } from '@/types'

import { NotFound } from '@/components/not-found'
import { GlobalErrorComponent } from '@/components/ui/error-component'
import { authApi } from '@/hooks/api/auth.api'
import { useSchoolStore } from '@/api/school-store'
import { getSubdomain, sameSiteOnSlug } from '@/lib/subdomain'
import { DialogHost } from '@/components/ui/confirm-dialog'

// Checked once per page load, so a school whose address changed is forwarded
// even when this browser still remembers the old one.
let checkedThisLoad = false

interface MyRouterContext {
  queryClient: QueryClient
  auth: AuthState
}

export const Route = createRootRouteWithContext<MyRouterContext>()({
  beforeLoad: async ({ location }) => {
    // 1. Extract the school slug from the subdomain (e.g. [slug].edumatrix.xyz,
    //    [slug].schola.com.ng). Reserved/portal subdomains return null.
    const subdomain = getSubdomain()
    if (!subdomain) {
      return // Proceed normally to generic dashboard login or landing
    }

    // 3. Skip check if we are already on the unauthorized route
    if (location.pathname === '/unauthorized') {
      return
    }

    // 4. Validate the slug
    try {
      const store = useSchoolStore.getState()
      // If we already have the school loaded for this slug, skip the network request
      if (checkedThisLoad && store.school?.slug === subdomain) {
        return
      }

      const schoolData = await authApi.resolveSlug(subdomain)
      checkedThisLoad = true

      // An old address: the school has moved. Go to the same page on the new one.
      if (schoolData.slug && schoolData.slug !== subdomain) {
        window.location.replace(sameSiteOnSlug(schoolData.slug))
        await new Promise(() => {}) // stop here while the browser leaves
      }

      // Save to store
      store.setSchool({
        id: schoolData.id,
        schoolName: schoolData.schoolName,
        slug: schoolData.slug,
        logo: schoolData.logo,
      })
    } catch (error) {
      console.error('[Root beforeLoad] Slug resolution error:', error)
      // 404 or other error means invalid slug
      throw redirect({
        to: '/unauthorized',
      })
    }
  },
  component: () => (
    <>
      <Outlet />
      <DialogHost />
      <Toaster richColors closeButton />
    </>
  ),
  notFoundComponent: () => <NotFound />,
  errorComponent: ({ error, reset }) => (
    <GlobalErrorComponent error={error} reset={reset} />
  ),
})
