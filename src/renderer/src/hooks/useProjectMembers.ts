import { useCallback, useEffect, useRef, useState } from 'react'
import { api, apiErrorMessage } from '../api/client'
import type { paths } from '../api/generated/schema'

export type ProjectMember =
  paths['/projects/{id}/members']['get']['responses']['200']['content']['application/json'][number]
export type ProjectRole = ProjectMember['role']
export type ProjectInvitation =
  paths['/projects/{id}/invitations']['get']['responses']['200']['content']['application/json'][number]
export type ProjectWithRole =
  paths['/projects/{id}/transfer-ownership']['post']['responses']['200']['content']['application/json']

const missingProjectMessage = 'Dieses Projekt gibt es nicht mehr, oder du bist kein Mitglied mehr.'
const ownerOnlyMessage = 'Das darf nur der Eigentümer des Projekts.'

function requestError(
  status: number,
  messages: Partial<Record<number, string>>,
  fallback: string
): Error {
  return new Error(messages[status] ?? fallback)
}

export interface ProjectMembersState {
  members: ProjectMember[]
  invitations: ProjectInvitation[]
  loading: boolean
  error: string | null
  clearError: () => void
  reload: () => Promise<void>
  invite: (userId: string) => Promise<boolean>
  withdrawInvitation: (invitationId: string) => Promise<boolean>
  removeMember: (userId: string) => Promise<boolean>
  leave: (currentUserId: string) => Promise<boolean>
  transferOwnership: (userId: string) => Promise<ProjectWithRole | null>
}

// Offene Einladungen eines Projekts darf nur der Eigentümer sehen, deshalb werden sie nur dann geladen.
export function useProjectMembers(projectId: string | null, isOwner: boolean): ProjectMembersState {
  const [members, setMembers] = useState<ProjectMember[]>([])
  const [invitations, setInvitations] = useState<ProjectInvitation[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Verhindert, dass eine verspätete Antwort eines vorher gewählten Projekts den State überschreibt.
  const projectIdRef = useRef(projectId)
  projectIdRef.current = projectId

  const clearError = useCallback((): void => setError(null), [])

  const reload = useCallback(async (): Promise<void> => {
    if (!projectId) {
      setMembers([])
      setInvitations([])
      return
    }
    const fallback = 'Mitglieder konnten nicht geladen werden.'
    setLoading(true)
    try {
      const params = { params: { path: { id: projectId } } }
      const [membersResult, invitationsResult] = await Promise.all([
        api.GET('/projects/{id}/members', params),
        isOwner ? api.GET('/projects/{id}/invitations', params) : null
      ])
      if (projectIdRef.current !== projectId) return
      if (!membersResult.response.ok || !membersResult.data) {
        throw requestError(membersResult.response.status, { 404: missingProjectMessage }, fallback)
      }
      setMembers(membersResult.data)
      setInvitations(invitationsResult?.data ?? [])
    } catch (loadError) {
      if (projectIdRef.current === projectId) setError(apiErrorMessage(loadError, fallback))
    } finally {
      if (projectIdRef.current === projectId) setLoading(false)
    }
  }, [projectId, isOwner])

  useEffect(() => {
    setMembers([])
    setInvitations([])
    setError(null)
    void reload()
  }, [reload])

  const perform = useCallback(
    async (action: () => Promise<void>, fallback: string): Promise<boolean> => {
      try {
        await action()
        setError(null)
        return true
      } catch (actionError) {
        setError(apiErrorMessage(actionError, fallback))
        return false
      }
    },
    []
  )

  const invite = useCallback(
    (userId: string): Promise<boolean> => {
      const fallback = 'Die Einladung konnte nicht gesendet werden.'
      return perform(async () => {
        if (!projectId) throw new Error(fallback)
        const { data, response } = await api.POST('/projects/{id}/invitations', {
          params: { path: { id: projectId } },
          body: { userId }
        })
        if (!response.ok || !data) {
          throw requestError(
            response.status,
            {
              400: 'Du kannst dich nicht selbst einladen.',
              403: 'Nur der Eigentümer kann einladen, und nur Freunde können eingeladen werden.',
              404: missingProjectMessage,
              409: 'Diese Person ist schon Mitglied oder bereits eingeladen.'
            },
            fallback
          )
        }
        if (projectIdRef.current === projectId) {
          setInvitations((list) => [...list.filter((item) => item.id !== data.id), data])
        }
      }, fallback)
    },
    [perform, projectId]
  )

  const withdrawInvitation = useCallback(
    (invitationId: string): Promise<boolean> => {
      const fallback = 'Die Einladung konnte nicht zurückgezogen werden.'
      return perform(async () => {
        if (!projectId) throw new Error(fallback)
        const { response } = await api.DELETE('/projects/{id}/invitations/{invitationId}', {
          params: { path: { id: projectId, invitationId } }
        })
        if (!response.ok) {
          throw requestError(
            response.status,
            { 403: ownerOnlyMessage, 404: 'Diese Einladung ist nicht mehr offen.' },
            fallback
          )
        }
        if (projectIdRef.current === projectId) {
          setInvitations((list) => list.filter((item) => item.id !== invitationId))
        }
      }, fallback)
    },
    [perform, projectId]
  )

  const deleteMembership = useCallback(
    async (userId: string, fallback: string): Promise<void> => {
      if (!projectId) throw new Error(fallback)
      const { response } = await api.DELETE('/projects/{id}/members/{userId}', {
        params: { path: { id: projectId, userId } }
      })
      if (!response.ok) {
        throw requestError(
          response.status,
          {
            403: ownerOnlyMessage,
            404: 'Diese Person ist kein Mitglied mehr.',
            409: 'Als Eigentümer kannst du das Projekt nicht verlassen. Übertrage es zuerst.'
          },
          fallback
        )
      }
    },
    [projectId]
  )

  const removeMember = useCallback(
    (userId: string): Promise<boolean> => {
      const fallback = 'Das Mitglied konnte nicht entfernt werden.'
      return perform(async () => {
        await deleteMembership(userId, fallback)
        if (projectIdRef.current === projectId) {
          setMembers((list) => list.filter((member) => member.userId !== userId))
        }
      }, fallback)
    },
    [perform, deleteMembership, projectId]
  )

  const leave = useCallback(
    (currentUserId: string): Promise<boolean> => {
      const fallback = 'Du konntest das Projekt nicht verlassen.'
      return perform(() => deleteMembership(currentUserId, fallback), fallback)
    },
    [perform, deleteMembership]
  )

  const transferOwnership = useCallback(
    async (userId: string): Promise<ProjectWithRole | null> => {
      const fallback = 'Der Eigentümer konnte nicht übertragen werden.'
      let project: ProjectWithRole | null = null
      const done = await perform(async () => {
        if (!projectId) throw new Error(fallback)
        const { data, response } = await api.POST('/projects/{id}/transfer-ownership', {
          params: { path: { id: projectId } },
          body: { userId }
        })
        if (!response.ok || !data) {
          throw requestError(
            response.status,
            {
              400: 'Du bist bereits Eigentümer.',
              403: ownerOnlyMessage,
              404: 'Diese Person ist kein Mitglied des Projekts.'
            },
            fallback
          )
        }
        project = data
      }, fallback)
      // Die Rollen haben sich geändert; die Mitgliederliste wird neu geladen.
      if (done) await reload()
      return project
    },
    [perform, projectId, reload]
  )

  return {
    members,
    invitations,
    loading,
    error,
    clearError,
    reload,
    invite,
    withdrawInvitation,
    removeMember,
    leave,
    transferOwnership
  }
}
