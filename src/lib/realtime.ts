import { useEffect, useRef } from 'react'
import { useAuthStore } from '@/api'
import { api } from '@/lib/api'

/**
 * Live updates over the API's socket.io server. The socket.io client is loaded
 * from the API itself (/socket.io/socket.io.min.js), so it always matches the
 * server's version and the apps need no extra package.
 *
 * Each signed-in user is put in their own private room by the server, so they
 * only ever receive their own events.
 */

interface Socket {
  on: (event: string, cb: (data: any) => void) => void
  off: (event: string, cb?: (data: any) => void) => void
  disconnect: () => void
}
type IoFn = (url: string, opts: Record<string, unknown>) => Socket

const apiOrigin = () => {
  try {
    return new URL(String(api.defaults.baseURL)).origin
  } catch {
    return window.location.origin
  }
}

let loading: Promise<IoFn | null> | null = null
function loadIo(): Promise<IoFn | null> {
  const w = window as unknown as { io?: IoFn }
  if (w.io) return Promise.resolve(w.io)
  if (loading) return loading
  loading = new Promise((resolve) => {
    const s = document.createElement('script')
    s.src = `${apiOrigin()}/socket.io/socket.io.min.js`
    s.async = true
    s.onload = () => resolve(w.io ?? null)
    s.onerror = () => {
      loading = null // try again next time
      resolve(null)
    }
    document.head.appendChild(s)
  })
  return loading
}

/** Listen to live events for the signed-in user (reconnects when the session token changes). */
export function useRealtime(event: string, onEvent: (data: any) => void) {
  const token = useAuthStore((s) => s.token)
  const handler = useRef(onEvent)
  handler.current = onEvent

  useEffect(() => {
    if (!token) return
    let socket: Socket | null = null
    let cancelled = false
    void loadIo().then((io) => {
      if (!io || cancelled) return
      socket = io(apiOrigin(), { auth: { accessToken: token }, transports: ['websocket', 'polling'], withCredentials: true })
      socket.on(event, (data) => handler.current(data))
    })
    return () => {
      cancelled = true
      socket?.disconnect()
    }
  }, [token, event])
}
