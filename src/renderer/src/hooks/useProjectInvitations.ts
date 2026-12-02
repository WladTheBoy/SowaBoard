import { useCallback, useEffect, useRef, useState } from 'react'
import { api, apiErrorMessage } from '../api/client'
import type { paths } from '../api/generated/schema'
import type { ProjectWithRole } from './useProjectMembers'

export type ReceivedInvitation =
  paths['/project-invitations']['get']['responses']['200']['content']['application/json'][number]

const POLL_MS = 15000
const notPendingMessage = 'Diese Einladung ist nicht mehr offen.'

export interface ProjectInvitationsState {
  invitations: ReceivedInvitation[]
  error: string | null
  clearError: () => void
  accept: (invitationId: string) => Promise<boolean>
  decline: (invitationId: string) => Promise<boolean>
}

export function useProjectInvitations(
  onAccepted: (project: ProjectWithRole) => void
): ProjectInvitationsState {
  const [invitations, setInvitations] = useState<ReceivedInvitation[]>([])
  const [error, setError] = useState<string | null>(null)

  // Ref, damit ein neuer Callback bei jedem Render das Polling nicht neu startet.
  const onAcceptedRef = useRef(onAccepted)
  onAcceptedRef.current = onAccepted

  const clearError = useCallback((): void => setError(null), [])

  const load = useCallback(async (): Promise<void> => {
    const { data, response } = await api.GET('/project-invitations')
    if (!response.ok || !data) throw new Error('Projekteinladungen konnten nicht geladen werden.')
    setInvitations(data)
  }, [])

  const removeLocally = useCallback((invitationId: string): void => {
    setInvitations((list) => list.filter((invitation) => invitation.id !== invitationId))
  }, [])

  const accept = useCallback(
    async (invitationId: string): Promise<boolean> => {
      const fallback = 'Die Einladung konnte nicht angenommen werden.'
      try {
        const { data, response } = await api.POST('/project-invitations/{id}/accept', {
          params: { path: { id: invitationId } }
        })
        if (!response.ok || !data) {
          if (response.status === 404) removeLocally(invitationId)
          throw new Error(response.status === 404 ? notPendingMessage : fallback)
        }
        removeLocally(invitationId)
        setError(null)
        onAcceptedRef.current(data)
        return true
      } catch (acceptError) {
        setError(apiErrorMessage(acceptError, fallback))
        return false
      }
    },
    [removeLocally]
  )

  const decline = useCallback(
    async (invitationId: string): Promise<boolean> => {
      const fallback = 'Die Einladung konnte nicht abgelehnt werden.'
      try {
        const { response } = await api.POST('/project-invitations/{id}/decline', {
          params: { path: { id: invitationId } }
        })
        // Bei 404 ist die Einladung schon weg (zurückgezogen oder beantwortet); lokal entfernen reicht.
        if (!response.ok && response.status !== 404) throw new Error(fallback)
        removeLocally(invitationId)
        setError(null)
        return true
      } catch (declineError) {
        setError(apiErrorMessage(declineError, fallback))
        return false
      }
    },
    [removeLocally]
  )

  useEffect(() => {
    const poll = async (): Promise<void> => {
      if (document.visibilityState !== 'visible') return
      try {
        await load()
      } catch (pollError) {
        setError(apiErrorMessage(pollError, 'Projekteinladungen konnten nicht geladen werden.'))
      }
    }
    const handleVisibility = (): void => {
      void poll()
    }
    void poll()
    const timer = window.setInterval(handleVisibility, POLL_MS)
    document.addEventListener('visibilitychange', handleVisibility)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [load])

  return { invitations, error, clearError, accept, decline }
}
