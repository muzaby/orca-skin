import { useCallback, useEffect, useRef, useState } from 'react'
import type { Backend } from '../../../../../shared/ipc'
import {
  catalogResourceKey,
  NATIVE_RESOURCE_FRESH_MS,
  type NativeResource,
  type NativeResources
} from '../../../../../shared/native-resources'
import { sessionApi } from '../../../shared/api/ipc'
import { reportError } from '../../../shared/errors'

/** Native global navigation. Never owns a composer/server/project lease. */
export function useNativeMcpCatalog(): {
  list: { backend: Backend; resource: NativeResource }[]
  failedWrites: ReadonlyMap<string, boolean>
  failed: boolean
  loading: boolean
  refresh(): Promise<void>
  open(backend: Backend, resource: NativeResource): Promise<void>
  toggle(backend: Backend, resource: NativeResource, desired?: boolean): Promise<void>
} {
  const [list, setList] = useState<{ backend: Backend; resource: NativeResource }[]>([])
  const [failed, setFailed] = useState(false)
  const [loading, setLoading] = useState(true)
  const [failedWrites, setFailedWrites] = useState<ReadonlyMap<string, boolean>>(new Map())
  const loaded = useRef(new Set<Backend>())
  const versions = useRef({ claude: 0, opencode: 0 })
  const failures = useRef(new Set<Backend>())
  const busy = useRef(new Set<Backend>())
  // Each write replies with the harness's complete refreshed inventory.
  // In-flight writes per harness. A list read waits for them so it cannot overwrite a newer
  // write reply; the toggles themselves stay usable (0332 D-026).
  const writes = useRef(new Map<Backend, number>())
  const mounted = useRef(false)
  const pending = useRef(new Set<Backend>())
  const accept = useCallback((backend: Backend, value: NativeResources) => {
    loaded.current.add(backend)
    setLoading(loaded.current.size < 2)
    setList((previous) =>
      [
        ...previous.filter((item) => item.backend !== backend),
        ...value.items
          .filter((resource) => resource.origin !== 'orcinus-orca' || resource.managedSource)
          .map((resource) => ({ backend, resource }))
      ].sort((a, b) => a.backend.localeCompare(b.backend))
    )
    failures.current.delete(backend)
    setFailed(failures.current.size > 0)
  }, [])
  const refreshBackend = useCallback(
    async (backend: Backend) => {
      if (!mounted.current) return
      if (busy.current.has(backend) || writes.current.get(backend)) {
        pending.current.add(backend)
        return
      }
      busy.current.add(backend)
      try {
        do {
          pending.current.delete(backend)
          const version = ++versions.current[backend]
          try {
            const value = await sessionApi.globalExtensions(backend)
            if (mounted.current && version === versions.current[backend]) accept(backend, value)
          } catch (error) {
            if (mounted.current && version === versions.current[backend]) {
              // Toast only when this harness enters the failed state. Focus and change pushes
              // re-read the list, and a failure that persists must not toast on every read.
              if (!failures.current.has(backend))
                reportError({
                  event: 'skills.native.load-failed',
                  scope: 'native-resources',
                  title: 'loadFailed',
                  error
                })
              failures.current.add(backend)
              loaded.current.add(backend)
              setLoading(loaded.current.size < 2)
              setFailed(true)
            }
          }
        } while (mounted.current && pending.current.has(backend) && !writes.current.get(backend))
      } finally {
        busy.current.delete(backend)
      }
    },
    [accept]
  )
  const refresh = useCallback(async () => {
    await Promise.all((['claude', 'opencode'] as const).map(refreshBackend))
  }, [refreshBackend])
  useEffect(() => {
    const pendingRefreshes = pending.current
    const requestVersions = versions.current
    mounted.current = true
    void refresh()
    const unsubscribe = sessionApi.onExtensionsChanged(({ backend }) => {
      void refreshBackend(backend)
    })
    const focus = (): void => {
      void refresh()
    }
    window.addEventListener('focus', focus)
    return () => {
      mounted.current = false
      pendingRefreshes.clear()
      requestVersions.claude++
      requestVersions.opencode++
      unsubscribe?.()
      window.removeEventListener('focus', focus)
    }
  }, [refresh, refreshBackend])
  const hasObservations = list.some(({ resource }) => resource.observations?.length)
  useEffect(() => {
    if (!hasObservations) return
    const timer = setInterval(() => void refresh(), NATIVE_RESOURCE_FRESH_MS)
    return () => clearInterval(timer)
  }, [hasObservations, refresh])
  const track = (backend: Backend, delta: 1 | -1): void => {
    writes.current.set(backend, (writes.current.get(backend) ?? 0) + delta)
  }
  const toggle = async (
    backend: Backend,
    resource: NativeResource,
    desired?: boolean
  ): Promise<void> => {
    if (!resource.canToggle) return
    track(backend, 1)
    const version = ++versions.current[backend]
    const request = {
      backend,
      id: resource.id,
      kind: resource.kind,
      ...(resource.managedSource ? { managedSource: resource.managedSource } : {}),
      enabled: desired ?? !(resource.selected ?? resource.enabled)
    }
    try {
      const value = await sessionApi.setGlobalExtension(request)
      setFailedWrites((previous) => {
        const next = new Map(previous)
        next.delete(catalogResourceKey(backend, resource))
        return next
      })
      if (value.status === 'applied' && mounted.current && version === versions.current[backend])
        accept(backend, value.resources)
    } catch (error) {
      setFailedWrites((previous) =>
        new Map(previous).set(catalogResourceKey(backend, resource), request.enabled)
      )
      reportError({
        event: 'skills.native.toggle-failed',
        scope: 'native-resources',
        title: 'saveFailed',
        error
      })
    } finally {
      track(backend, -1)
      if (!writes.current.get(backend) && pending.current.has(backend)) void refreshBackend(backend)
    }
  }
  return {
    list,
    failedWrites,
    failed,
    loading,
    refresh,
    open: async (backend, resource) => {
      if (resource.canOpen === false) return
      try {
        await sessionApi.openGlobalExtension({ backend, id: resource.id, kind: resource.kind })
      } catch (error) {
        reportError({
          event: 'skills.native.open-failed',
          scope: 'native-resources',
          title: 'openFailed',
          error
        })
      }
    },
    toggle
  }
}
