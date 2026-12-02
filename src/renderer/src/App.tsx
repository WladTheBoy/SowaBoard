import {
  ChevronRight,
  ChevronsDown,
  ChevronsUp,
  Ellipsis,
  Equal,
  FileText,
  LogOut,
  MessageSquare,
  Pencil,
  Plus,
  Search,
  Settings,
  SquareKanban,
  Trash2,
  Users,
  X
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  api,
  apiErrorMessage,
  clearAccessToken,
  requireApiData,
  setUnauthorizedHandler,
  throwOnApiError
} from './api/client'
import type { paths } from './api/generated/schema'
import logo from './assets/logo.svg'
import ChatView from './components/chat/ChatView'
import Login from './components/Login'
import PageEditor, { type Page } from './components/PageEditor'
import ProjectMembersDialog from './components/ProjectMembersDialog'
import SettingsView from './components/SettingsView'
import { useChat } from './hooks/useChat'
import { useProjectInvitations } from './hooks/useProjectInvitations'
import { useProjectMembers } from './hooks/useProjectMembers'
import { applyTheme, resetTheme } from './theme'

type Project = paths['/projects']['get']['responses']['200']['content']['application/json'][number]
type Ticket = paths['/tickets']['get']['responses']['200']['content']['application/json'][number]
type AuthenticatedUser = paths['/auth/me']['get']['responses']['200']['content']['application/json']
type TicketStatus = Ticket['status']
type TicketPriority = Ticket['priority']
type BoardView = 'board' | 'chats' | 'settings'

type ProjectDialog =
  | { mode: 'create' }
  | { mode: 'rename'; projectId: string }
  | { mode: 'delete'; projectId: string }
  | { mode: 'leave'; projectId: string }
  | null

const columns: { id: TicketStatus; title: string; color: string }[] = [
  { id: 'todo', title: 'Zu erledigen', color: 'slate' },
  { id: 'in-progress', title: 'In Arbeit', color: 'blue' },
  { id: 'done', title: 'Erledigt', color: 'green' }
]

const priorities: TicketPriority[] = ['Niedrig', 'Mittel', 'Hoch']

function isTicketStatus(value: string): value is TicketStatus {
  return columns.some((column) => column.id === value)
}

function isTicketPriority(value: string): value is TicketPriority {
  return priorities.some((priority) => priority === value)
}

function isOutside(container: Element, target: EventTarget | null): boolean {
  return !(target instanceof Node && container.contains(target))
}

function Board({
  user,
  onLogout,
  onUserUpdated
}: {
  user: AuthenticatedUser
  onLogout: () => void
  onUserUpdated: (user: AuthenticatedUser) => void
}): React.JSX.Element {
  const [projects, setProjects] = useState<Project[]>([])
  const [tickets, setTickets] = useState<Ticket[]>([])
  const [pages, setPages] = useState<Page[]>([])
  const [activeProjectId, setActiveProjectId] = useState('')
  const [selectedPageId, setSelectedPageId] = useState('')
  const [expandedProjectIds, setExpandedProjectIds] = useState<Set<string>>(new Set())
  const [isLoading, setIsLoading] = useState(true)
  const [isMutating, setIsMutating] = useState(false)
  const [apiError, setApiError] = useState('')
  const [pageError, setPageError] = useState('')
  const [pagesLoadError, setPagesLoadError] = useState('')
  const [projectDialog, setProjectDialog] = useState<ProjectDialog>(null)
  const [projectName, setProjectName] = useState('')
  const [openProjectMenuId, setOpenProjectMenuId] = useState<string | null>(null)
  const [openTicketMenuId, setOpenTicketMenuId] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [editingTicketId, setEditingTicketId] = useState<string | null>(null)
  const [ticketTitle, setTicketTitle] = useState('')
  const [ticketDescription, setTicketDescription] = useState('')
  const [ticketAssignee, setTicketAssignee] = useState('')
  const [ticketPriority, setTicketPriority] = useState<TicketPriority>('Mittel')
  const [ticketStatus, setTicketStatus] = useState<TicketStatus>('todo')
  const [ticketLabel, setTicketLabel] = useState('Allgemein')
  const [draggedTicketId, setDraggedTicketId] = useState<string | null>(null)
  const [dropTargetStatus, setDropTargetStatus] = useState<TicketStatus | null>(null)
  const [view, setView] = useState<BoardView>('board')
  const [invitationBusyId, setInvitationBusyId] = useState<string | null>(null)
  const [isMembersOpen, setIsMembersOpen] = useState(false)
  const projectNameInputRef = useRef<HTMLInputElement>(null)
  const ticketTitleInputRef = useRef<HTMLInputElement>(null)
  const chat = useChat(user.id)
  const isBoardView = view === 'board'
  const isChatsView = view === 'chats'
  const isSettingsView = view === 'settings'
  const chatBadgeCount = chat.unreadTotal + chat.requests.incoming.length

  const showBoard = (): void => {
    setView('board')
    chat.closeConversation()
  }

  const activeProject = projects.find((project) => project.id === activeProjectId) ?? null
  const isActiveOwner = activeProject?.role === 'owner'
  const projectMembers = useProjectMembers(activeProject?.id ?? null, isActiveOwner)
  const memberCount = projectMembers.members.length
  const selectedPage = pages.find((page) => page.id === selectedPageId) ?? null
  const projectTickets = activeProject
    ? tickets.filter((ticket) => ticket.projectId === activeProject.id)
    : []

  const loadBoard = useCallback(async (): Promise<void> => {
    setIsLoading(true)
    setApiError('')
    try {
      const pagesPromise = api.GET('/pages').then(
        (result) => ({ status: 'fulfilled' as const, result }),
        (error: unknown) => ({ status: 'rejected' as const, error })
      )
      const [projectsResult, ticketsResult, pagesOutcome] = await Promise.all([
        api.GET('/projects'),
        api.GET('/tickets'),
        pagesPromise
      ])
      const loadedProjects = requireApiData(
        projectsResult.data,
        projectsResult.error,
        'Projekte konnten nicht geladen werden.'
      )
      const loadedTickets = requireApiData(
        ticketsResult.data,
        ticketsResult.error,
        'Tickets konnten nicht geladen werden.'
      )
      setProjects(loadedProjects)
      setTickets(loadedTickets)
      if (pagesOutcome.status === 'fulfilled') {
        try {
          setPages(
            requireApiData(
              pagesOutcome.result.data,
              pagesOutcome.result.error,
              'Dokumentationsseiten konnten nicht geladen werden.'
            )
          )
          setPagesLoadError('')
        } catch (error) {
          setPagesLoadError(
            apiErrorMessage(error, 'Dokumentationsseiten konnten nicht geladen werden.')
          )
        }
      } else {
        setPagesLoadError(
          apiErrorMessage(pagesOutcome.error, 'Dokumentationsseiten konnten nicht geladen werden.')
        )
      }
      setActiveProjectId((current) =>
        loadedProjects.some((project) => project.id === current)
          ? current
          : (loadedProjects[0]?.id ?? '')
      )
      setTicketAssignee((current) => current || user.username)
    } catch (error) {
      setApiError(apiErrorMessage(error, 'Daten konnten nicht vom Backend geladen werden.'))
    } finally {
      setIsLoading(false)
    }
  }, [user.username])

  useEffect(() => {
    void loadBoard()
  }, [loadBoard])

  // Nach dem Annehmen gehören Tickets und Seiten eines weiteren Projekts dazu, deshalb komplett neu laden.
  const projectInvitations = useProjectInvitations(async (project) => {
    await loadBoard()
    setActiveProjectId(project.id)
    setSelectedPageId('')
    showBoard()
  })

  const answerInvitation = async (
    invitationId: string,
    answer: 'accept' | 'decline'
  ): Promise<void> => {
    if (invitationBusyId) return
    setInvitationBusyId(invitationId)
    if (answer === 'accept') await projectInvitations.accept(invitationId)
    else await projectInvitations.decline(invitationId)
    setInvitationBusyId(null)
  }

  useEffect(() => {
    if (projectDialog) projectNameInputRef.current?.focus()
  }, [projectDialog])

  useEffect(() => {
    if (isCreateOpen) ticketTitleInputRef.current?.focus()
  }, [isCreateOpen])

  const filteredTickets = projectTickets.filter((ticket) => {
    const query = search.trim().toLocaleLowerCase('de')
    return (
      !query ||
      ticket.title.toLocaleLowerCase('de').includes(query) ||
      ticket.description.toLocaleLowerCase('de').includes(query) ||
      ticket.id.toLocaleLowerCase('de').includes(query) ||
      ticket.assignee.toLocaleLowerCase('de').includes(query)
    )
  })

  const createTicket = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    const title = ticketTitle.trim()
    if (!title || !activeProject) return

    setApiError('')
    setIsMutating(true)
    try {
      const body = {
        projectId: activeProject.id,
        title,
        description: ticketDescription.trim(),
        priority: ticketPriority,
        assignee: ticketAssignee.trim(),
        status: ticketStatus,
        label: ticketLabel.trim() || 'Allgemein'
      }
      if (editingTicketId) {
        const { data, error } = await api.PATCH('/tickets/{id}', {
          params: { path: { id: editingTicketId } },
          body
        })
        const ticket = requireApiData(data, error, 'Ticket konnte nicht gespeichert werden.')
        setTickets((current) =>
          current.map((currentTicket) => (currentTicket.id === ticket.id ? ticket : currentTicket))
        )
      } else {
        const { data, error } = await api.POST('/tickets', { body })
        const ticket = requireApiData(data, error, 'Ticket konnte nicht erstellt werden.')
        setTickets((current) => [ticket, ...current])
      }
      setTicketTitle('')
      setTicketDescription('')
      setTicketAssignee(user.username)
      setTicketPriority('Mittel')
      setTicketStatus('todo')
      setTicketLabel('Allgemein')
      setEditingTicketId(null)
      setIsCreateOpen(false)
    } catch (error) {
      setApiError(
        apiErrorMessage(
          error,
          editingTicketId
            ? 'Ticket konnte nicht gespeichert werden.'
            : 'Ticket konnte nicht erstellt werden.'
        )
      )
    } finally {
      setIsMutating(false)
    }
  }

  const moveTicket = async (ticketId: string, status: TicketStatus): Promise<void> => {
    const ticket = tickets.find((item) => item.id === ticketId)
    if (!ticket || ticket.status === status) return
    setApiError('')
    try {
      const { data, error } = await api.PATCH('/tickets/{id}', {
        params: { path: { id: ticketId } },
        body: { status }
      })
      const updatedTicket = requireApiData(
        data,
        error,
        'Ticketstatus konnte nicht geändert werden.'
      )
      setTickets((current) => current.map((item) => (item.id === ticketId ? updatedTicket : item)))
    } catch (error) {
      setApiError(apiErrorMessage(error, 'Ticketstatus konnte nicht geändert werden.'))
    }
  }

  const handleTicketDrop = (event: React.DragEvent<HTMLElement>, status: TicketStatus): void => {
    event.preventDefault()
    const ticketId = event.dataTransfer.getData('text/plain') || draggedTicketId
    if (ticketId) void moveTicket(ticketId, status)
    setDraggedTicketId(null)
    setDropTargetStatus(null)
  }

  const deleteTicket = async (ticketId: string): Promise<void> => {
    setOpenTicketMenuId(null)
    setApiError('')
    try {
      const { error } = await api.DELETE('/tickets/{id}', {
        params: { path: { id: ticketId } }
      })
      throwOnApiError(error, 'Ticket konnte nicht gelöscht werden.')
      setTickets((current) => current.filter((ticket) => ticket.id !== ticketId))
    } catch (error) {
      setApiError(apiErrorMessage(error, 'Ticket konnte nicht gelöscht werden.'))
    }
  }

  const openTicketEditor = (ticket: Ticket): void => {
    setOpenTicketMenuId(null)
    setEditingTicketId(ticket.id)
    setTicketTitle(ticket.title)
    setTicketDescription(ticket.description)
    setTicketAssignee(ticket.assignee)
    setTicketPriority(ticket.priority)
    setTicketStatus(ticket.status)
    setTicketLabel(ticket.label)
    setIsCreateOpen(true)
  }

  const openTicketCreator = (): void => {
    setEditingTicketId(null)
    setTicketTitle('')
    setTicketDescription('')
    setTicketAssignee(user.username)
    setTicketPriority('Mittel')
    setTicketStatus('todo')
    setTicketLabel('Allgemein')
    setIsCreateOpen(true)
  }

  const closeTicketDialog = (): void => {
    setIsCreateOpen(false)
    setEditingTicketId(null)
  }

  const countForStatus = (status: TicketStatus): number =>
    projectTickets.filter((ticket) => ticket.status === status).length

  const memberUsernames = projectMembers.members.map((member) => member.username)
  // Zuweisungen an ehemalige Mitglieder oder unbekannte Namen bleiben als Option erhalten.
  const assigneeOptions =
    ticketAssignee && !memberUsernames.includes(ticketAssignee)
      ? [...memberUsernames, ticketAssignee]
      : memberUsernames

  const openProjectDialog = (dialog: Exclude<ProjectDialog, null>): void => {
    if (dialog.mode === 'rename') {
      setProjectName(projects.find((project) => project.id === dialog.projectId)?.name ?? '')
    } else {
      setProjectName('')
    }
    // Verlassen gilt immer für das aktive Projekt (useProjectMembers), deshalb wird es ausgewählt.
    if (dialog.mode === 'leave') {
      projectMembers.clearError()
      setActiveProjectId(dialog.projectId)
      setSelectedPageId('')
      showBoard()
    }
    setOpenProjectMenuId(null)
    setProjectDialog(dialog)
  }

  const openMembersDialog = (projectId: string): void => {
    setActiveProjectId(projectId)
    setOpenProjectMenuId(null)
    setIsMembersOpen(true)
  }

  // Fehlermeldungen setzt useProjectMembers; der Dialog zeigt projectMembers.error an.
  const leaveProject = async (projectId: string): Promise<void> => {
    setIsMutating(true)
    const left = await projectMembers.leave(user.id)
    setIsMutating(false)
    if (!left) return
    const remainingProjects = projects.filter((project) => project.id !== projectId)
    setProjects(remainingProjects)
    setTickets((current) => current.filter((ticket) => ticket.projectId !== projectId))
    setPages((current) => current.filter((page) => page.projectId !== projectId))
    setActiveProjectId(remainingProjects[0]?.id ?? '')
    setProjectDialog(null)
  }

  const saveProject = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    const name = projectName.trim()
    if (!name || !projectDialog) return

    setApiError('')
    setIsMutating(true)
    try {
      if (projectDialog.mode === 'create') {
        const colors: Project['color'][] = ['violet', 'orange', 'cyan']
        const { data, error } = await api.POST('/projects', {
          body: { name, color: colors[projects.length % colors.length] }
        })
        const project = requireApiData(data, error, 'Projekt konnte nicht erstellt werden.')
        setProjects((current) => [...current, project])
        setActiveProjectId(project.id)
      } else if (projectDialog.mode === 'rename') {
        const { data, error } = await api.PATCH('/projects/{id}', {
          params: { path: { id: projectDialog.projectId } },
          body: { name }
        })
        const project = requireApiData(data, error, 'Projekt konnte nicht umbenannt werden.')
        setProjects((current) => current.map((item) => (item.id === project.id ? project : item)))
      }
      setProjectDialog(null)
      setProjectName('')
    } catch (error) {
      setApiError(apiErrorMessage(error, 'Projekt konnte nicht gespeichert werden.'))
    } finally {
      setIsMutating(false)
    }
  }

  const deleteProject = async (projectId: string): Promise<void> => {
    setApiError('')
    setIsMutating(true)
    try {
      if (pagesLoadError) {
        throw new Error(
          'Dokumentationsseiten konnten nicht geprüft werden. Lade die Daten erneut, bevor du das Projekt löschst.'
        )
      }
      if (pages.some((page) => page.projectId === projectId)) {
        throw new Error('Lösche zuerst die Dokumentationsseiten dieses Projekts.')
      }
      const relatedTickets = tickets.filter((ticket) => ticket.projectId === projectId)
      for (const ticket of relatedTickets) {
        const { error } = await api.DELETE('/tickets/{id}', {
          params: { path: { id: ticket.id } }
        })
        throwOnApiError(error, `Ticket „${ticket.title}“ konnte nicht gelöscht werden.`)
        setTickets((current) => current.filter((item) => item.id !== ticket.id))
      }
      const { error } = await api.DELETE('/projects/{id}', {
        params: { path: { id: projectId } }
      })
      throwOnApiError(error, 'Projekt konnte nicht gelöscht werden.')
      const remainingProjects = projects.filter((project) => project.id !== projectId)
      setProjects(remainingProjects)
      setActiveProjectId((current) =>
        current === projectId ? (remainingProjects[0]?.id ?? '') : current
      )
      setProjectDialog(null)
    } catch (error) {
      setApiError(apiErrorMessage(error, 'Projekt konnte nicht gelöscht werden.'))
    } finally {
      setIsMutating(false)
    }
  }

  const toggleProjectPages = (projectId: string): void => {
    setExpandedProjectIds((current) => {
      const next = new Set(current)
      if (next.has(projectId)) next.delete(projectId)
      else next.add(projectId)
      return next
    })
  }

  const createPage = async (projectId: string, parentId: string | null = null): Promise<void> => {
    setPageError('')
    try {
      const siblingCount = pages.filter(
        (page) => page.projectId === projectId && page.parentId === parentId
      ).length
      const { data, error } = await api.POST('/pages', {
        body: {
          projectId,
          title: 'Neue Seite',
          content: '',
          parentId,
          order: siblingCount
        }
      })
      const page = requireApiData(data, error, 'Seite konnte nicht erstellt werden.')
      setPages((current) => [...current, page])
      setSelectedPageId(page.id)
      showBoard()
      setActiveProjectId(projectId)
      setExpandedProjectIds((current) => new Set(current).add(projectId))
    } catch (error) {
      setPageError(apiErrorMessage(error, 'Seite konnte nicht erstellt werden.'))
    }
  }

  const savePage = useCallback(
    async (pageId: string, title: string, content: string): Promise<void> => {
      const { data, error } = await api.PATCH('/pages/{id}', {
        params: { path: { id: pageId } },
        body: { title, content }
      })
      const page = requireApiData(data, error, 'Seite konnte nicht gespeichert werden.')
      setPages((current) => current.map((item) => (item.id === page.id ? page : item)))
    },
    []
  )

  const deletePage = async (pageId: string): Promise<void> => {
    setPageError('')
    try {
      const { error } = await api.DELETE('/pages/{id}', {
        params: { path: { id: pageId } }
      })
      throwOnApiError(error, 'Seite konnte nicht gelöscht werden.')
      setPages((current) => current.filter((page) => page.id !== pageId))
      setSelectedPageId('')
    } catch (error) {
      setPageError(apiErrorMessage(error, 'Seite konnte nicht gelöscht werden.'))
    }
  }

  const renderPageTree = (
    projectId: string,
    parentId: string | null,
    depth = 0,
    ancestors = new Set<string>()
  ): React.JSX.Element[] => {
    const children = pages
      .filter((page) => page.projectId === projectId && page.parentId === parentId)
      .sort((left, right) => left.order - right.order)

    return children.flatMap((page) => {
      if (ancestors.has(page.id)) return []
      const nextAncestors = new Set(ancestors).add(page.id)
      return [
        <button
          aria-current={isBoardView && selectedPageId === page.id ? 'page' : undefined}
          className={`page-nav-link${isBoardView && selectedPageId === page.id ? ' selected' : ''}`}
          key={page.id}
          onClick={() => {
            setActiveProjectId(projectId)
            setSelectedPageId(page.id)
            setPageError('')
            showBoard()
          }}
          style={{ paddingLeft: `${10 + depth * 14}px` }}
          type="button"
        >
          <span aria-hidden="true" className="page-nav-icon">
            {page.icon || <FileText size={16} />}
          </span>
          <span className="page-nav-title">{page.title || 'Unbenannte Seite'}</span>
        </button>,
        ...renderPageTree(projectId, page.id, depth + 1, nextAncestors)
      ]
    })
  }

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <a className="app-brand" href="#board" aria-label="SowaBoard Startseite">
          <img alt="" className="brand-logo" src={logo} />
          <span>SowaBoard</span>
        </a>

        <nav className="main-nav" aria-label="Hauptnavigation">
          <span className="nav-heading">Arbeitsbereich</span>
          <button
            className={`nav-link${isBoardView && !selectedPage ? ' active' : ''}`}
            aria-current={isBoardView && !selectedPage ? 'page' : undefined}
            onClick={() => {
              setSelectedPageId('')
              showBoard()
            }}
            type="button"
          >
            <span aria-hidden="true" className="nav-icon">
              <SquareKanban size={16} />
            </span>
            Board
            <span className="nav-count">{projectTickets.length}</span>
          </button>
          <button
            className={`nav-link${isChatsView ? ' active' : ''}`}
            aria-current={isChatsView ? 'page' : undefined}
            onClick={() => setView('chats')}
            type="button"
          >
            <span aria-hidden="true" className="nav-icon">
              <MessageSquare size={16} />
            </span>
            Chats
            {chatBadgeCount > 0 && (
              <span className="nav-count is-unread">
                {chatBadgeCount}
                <span className="sr-only"> ungelesen oder offen</span>
              </span>
            )}
          </button>
        </nav>

        {projectInvitations.invitations.length > 0 && (
          <section className="sidebar-invitations" aria-labelledby="sidebar-invitations-title">
            <span className="nav-heading" id="sidebar-invitations-title">
              Einladungen
            </span>
            {projectInvitations.error && (
              <p className="login-error" role="alert">
                {projectInvitations.error}
              </p>
            )}
            <ul className="invitation-list">
              {projectInvitations.invitations.map((invitation) => (
                <li className="invitation-item" key={invitation.id}>
                  <span className={`project-dot ${invitation.project.color}`} />
                  <span className="invitation-text">
                    <span className="invitation-project">{invitation.project.name}</span>
                    <span className="invitation-meta">von {invitation.inviter.username}</span>
                  </span>
                  <button
                    className="invitation-accept"
                    aria-label={`Einladung zu ${invitation.project.name} annehmen`}
                    disabled={invitationBusyId !== null}
                    onClick={() => void answerInvitation(invitation.id, 'accept')}
                    type="button"
                  >
                    Annehmen
                  </button>
                  <button
                    className="icon-button small-icon"
                    aria-label={`Einladung zu ${invitation.project.name} ablehnen`}
                    disabled={invitationBusyId !== null}
                    onClick={() => void answerInvitation(invitation.id, 'decline')}
                    title="Ablehnen"
                    type="button"
                  >
                    <X aria-hidden="true" size={16} />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className="sidebar-projects">
          <div className="project-heading">
            <span className="nav-heading">Projekte</span>
            <button
              className="icon-button small-icon"
              aria-label="Projekt hinzufügen"
              onClick={() => openProjectDialog({ mode: 'create' })}
              title="Projekt hinzufügen"
              type="button"
            >
              <Plus aria-hidden="true" size={16} />
            </button>
          </div>
          <div className="project-list">
            {projects.map((project) => (
              <div className="project-group" key={project.id}>
                {/* biome-ignore lint/a11y/noStaticElementInteractions: Schließt das Menü, sobald der Fokus den Bereich verlässt. Bedient wird über die enthaltenen Buttons. */}
                <div
                  className={`project-item${activeProjectId === project.id ? ' is-active' : ''}${expandedProjectIds.has(project.id) ? ' is-expanded' : ''}`}
                  onBlur={(event) => {
                    if (isOutside(event.currentTarget, event.relatedTarget)) {
                      setOpenProjectMenuId(null)
                    }
                  }}
                >
                  <button
                    className={`project-link${isBoardView && activeProjectId === project.id && !selectedPage ? ' selected' : ''}`}
                    onClick={() => {
                      setActiveProjectId(project.id)
                      setSelectedPageId('')
                      setOpenProjectMenuId(null)
                      showBoard()
                    }}
                    aria-current={
                      isBoardView && activeProjectId === project.id && !selectedPage
                        ? 'page'
                        : undefined
                    }
                    type="button"
                  >
                    <span className={`project-dot ${project.color}`} />
                    <span className="project-link-name">{project.name}</span>
                  </button>
                  <button
                    aria-label={`${expandedProjectIds.has(project.id) ? 'Dokumentationen einklappen für' : 'Dokumentationen aufklappen für'} ${project.name}`}
                    aria-expanded={expandedProjectIds.has(project.id)}
                    className="icon-button project-expand"
                    onClick={() => toggleProjectPages(project.id)}
                    title="Dokumentationen ein- oder ausklappen"
                    type="button"
                  >
                    <ChevronRight aria-hidden="true" className="project-expand-chevron" size={16} />
                  </button>
                  <button
                    className="icon-button project-menu-trigger"
                    aria-label={`Menü für ${project.name}`}
                    aria-haspopup="menu"
                    aria-expanded={openProjectMenuId === project.id}
                    onClick={() =>
                      setOpenProjectMenuId((current) =>
                        current === project.id ? null : project.id
                      )
                    }
                    type="button"
                  >
                    <Ellipsis aria-hidden="true" size={16} />
                  </button>
                  {openProjectMenuId === project.id && (
                    <div className="project-context-menu" role="menu">
                      <button
                        role="menuitem"
                        onClick={() => openProjectDialog({ mode: 'rename', projectId: project.id })}
                        type="button"
                      >
                        <Pencil aria-hidden="true" size={16} /> Umbenennen
                      </button>
                      <button
                        role="menuitem"
                        onClick={() => openMembersDialog(project.id)}
                        type="button"
                      >
                        <Users aria-hidden="true" size={16} /> Mitglieder
                      </button>
                      {project.role === 'owner' ? (
                        <button
                          className="delete-project-action"
                          role="menuitem"
                          onClick={() =>
                            openProjectDialog({ mode: 'delete', projectId: project.id })
                          }
                          type="button"
                        >
                          <Trash2 aria-hidden="true" size={16} /> Löschen
                        </button>
                      ) : (
                        <button
                          className="delete-project-action"
                          role="menuitem"
                          onClick={() =>
                            openProjectDialog({ mode: 'leave', projectId: project.id })
                          }
                          type="button"
                        >
                          <LogOut aria-hidden="true" size={16} /> Projekt verlassen
                        </button>
                      )}
                    </div>
                  )}
                </div>
                {expandedProjectIds.has(project.id) && (
                  <div className="project-pages">
                    {renderPageTree(project.id, null)}
                    <button
                      className="page-create-link"
                      onClick={() => void createPage(project.id)}
                      type="button"
                    >
                      <Plus aria-hidden="true" size={16} /> Neue Seite
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="sidebar-bottom">
          <div className="user-avatar">{user.username.slice(0, 2).toUpperCase()}</div>
          <div className="user-details">
            <strong>{user.username}</strong>
            <span>Angemeldet</span>
          </div>
          <button
            className={`icon-button user-menu user-settings${isSettingsView ? ' is-active' : ''}`}
            aria-current={isSettingsView ? 'page' : undefined}
            aria-label="Einstellungen"
            onClick={() => setView('settings')}
            title="Einstellungen"
            type="button"
          >
            <Settings aria-hidden="true" size={16} />
          </button>
          <button
            className="icon-button user-menu"
            aria-label="Abmelden"
            onClick={onLogout}
            title="Abmelden"
            type="button"
          >
            <LogOut aria-hidden="true" size={16} />
          </button>
        </div>
      </aside>

      <section className="main-area" id="board">
        <header className="topbar">
          <div className="breadcrumbs">
            {isBoardView ? (
              <>
                <span>Board</span>
                <span className="breadcrumb-divider">/</span>
                <strong>
                  {selectedPage?.title ?? activeProject?.name ?? 'Kein Projekt ausgewählt'}
                </strong>
              </>
            ) : (
              <strong>{isChatsView ? 'Chats' : 'Einstellungen'}</strong>
            )}
          </div>
        </header>

        <div className="board-content">
          {isBoardView && pageError && (
            <p className="login-error" role="alert">
              {pageError}
            </p>
          )}
          {isBoardView && pagesLoadError && (
            <p className="login-error" role="alert">
              {pagesLoadError}{' '}
              <button type="button" onClick={() => void loadBoard()}>
                Erneut laden
              </button>
            </p>
          )}
          {isBoardView && apiError && (
            <p className="login-error" role="alert">
              {apiError}{' '}
              <button type="button" onClick={() => void loadBoard()}>
                Erneut laden
              </button>
            </p>
          )}
          {isChatsView ? (
            <ChatView chat={chat} currentUserId={user.id} />
          ) : isSettingsView ? (
            <SettingsView user={user} onUserUpdated={onUserUpdated} />
          ) : isLoading ? (
            <div className="empty-column">Daten werden vom Backend geladen...</div>
          ) : !activeProject && apiError ? (
            <div className="empty-column">Backend-Daten konnten nicht geladen werden.</div>
          ) : !activeProject ? (
            <section className="project-header">
              <div className="project-title-area">
                <h1>Noch keine Projekte</h1>
                <p>Erstelle ein Projekt, um Tickets im Backend zu verwalten.</p>
              </div>
              <div className="project-header-actions">
                <button
                  className="primary-button"
                  onClick={() => openProjectDialog({ mode: 'create' })}
                  type="button"
                >
                  <Plus aria-hidden="true" size={16} /> Projekt erstellen
                </button>
              </div>
            </section>
          ) : selectedPage ? (
            <PageEditor
              key={selectedPage.id}
              onCreateChild={(page) => createPage(page.projectId, page.id)}
              onDelete={deletePage}
              onSave={savePage}
              page={selectedPage}
            />
          ) : (
            <>
              <section className="project-header">
                <div className="project-title-area">
                  <div className="project-title-row">
                    <span className="project-title-mark">
                      {activeProject.name.charAt(0).toUpperCase()}
                    </span>
                    <h1>{activeProject.name}</h1>
                    <span className="private-badge">
                      {isActiveOwner ? 'Eigentümer' : 'Mitglied'}
                      {memberCount > 0 &&
                        `, ${memberCount} ${memberCount === 1 ? 'Mitglied' : 'Mitglieder'}`}
                    </span>
                  </div>
                  <p>
                    {projectTickets.length === 1 ? '1 Ticket' : `${projectTickets.length} Tickets`},{' '}
                    {countForStatus('in-progress')} in Arbeit
                  </p>
                </div>
                <div className="project-header-actions">
                  <label className="search-box">
                    <Search aria-hidden="true" size={16} />
                    <input
                      type="search"
                      placeholder="Suchen"
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      aria-label="Tickets suchen"
                    />
                  </label>
                  <button
                    className="secondary-button members-button"
                    aria-expanded={isMembersOpen}
                    aria-haspopup="dialog"
                    onClick={() => openMembersDialog(activeProject.id)}
                    type="button"
                  >
                    <Users aria-hidden="true" size={16} /> Mitglieder
                  </button>
                  <button className="primary-button" onClick={openTicketCreator} type="button">
                    <Plus aria-hidden="true" size={16} /> Ticket erstellen
                  </button>
                </div>
              </section>

              <section className="kanban-board" aria-label="Kanban Board">
                {columns.map((column) => {
                  const columnTickets = filteredTickets.filter(
                    (ticket) => ticket.status === column.id
                  )
                  return (
                    // biome-ignore lint/a11y/noStaticElementInteractions: Drag-and-drop ergänzt die Maus. Per Tastatur wird der Status über das Select auf der Karte geändert.
                    <section
                      className={`kanban-column${dropTargetStatus === column.id ? ' drag-over' : ''}`}
                      key={column.id}
                      onDragOver={(event) => {
                        event.preventDefault()
                        event.dataTransfer.dropEffect = 'move'
                        setDropTargetStatus(column.id)
                      }}
                      onDragLeave={(event) => {
                        if (isOutside(event.currentTarget, event.relatedTarget)) {
                          setDropTargetStatus(null)
                        }
                      }}
                      onDrop={(event) => handleTicketDrop(event, column.id)}
                    >
                      <div className="column-heading">
                        <div className="column-title">
                          <span className={`column-indicator ${column.color}`} />
                          <h2>{column.title}</h2>
                          <span className="column-count">{countForStatus(column.id)}</span>
                        </div>
                      </div>

                      <div className="ticket-list">
                        {columnTickets.map((ticket) => (
                          <article
                            className={`ticket-card${draggedTicketId === ticket.id ? ' dragging' : ''}`}
                            key={ticket.id}
                            draggable
                            onDragStart={(event) => {
                              event.dataTransfer.effectAllowed = 'move'
                              event.dataTransfer.setData('text/plain', ticket.id)
                              setDraggedTicketId(ticket.id)
                            }}
                            onDragEnd={() => {
                              setDraggedTicketId(null)
                              setDropTargetStatus(null)
                            }}
                          >
                            {/* biome-ignore lint/a11y/noStaticElementInteractions: Schließt das Menü, sobald der Fokus den Bereich verlässt. Bedient wird über die enthaltenen Buttons. */}
                            <div
                              className="ticket-topline"
                              onBlur={(event) => {
                                if (isOutside(event.currentTarget, event.relatedTarget)) {
                                  setOpenTicketMenuId(null)
                                }
                              }}
                            >
                              <span className="ticket-id" title={ticket.id}>
                                {ticket.id.slice(0, 8)}
                              </span>
                              <button
                                className="icon-button ticket-menu"
                                onClick={() =>
                                  setOpenTicketMenuId((current) =>
                                    current === ticket.id ? null : ticket.id
                                  )
                                }
                                aria-label={`Aktionen für Ticket ${ticket.title}`}
                                aria-haspopup="menu"
                                aria-expanded={openTicketMenuId === ticket.id}
                                title="Ticketaktionen"
                                type="button"
                              >
                                <Ellipsis aria-hidden="true" size={16} />
                              </button>
                              {openTicketMenuId === ticket.id && (
                                <div className="ticket-context-menu" role="menu">
                                  <button
                                    role="menuitem"
                                    onClick={() => openTicketEditor(ticket)}
                                    type="button"
                                  >
                                    <Pencil aria-hidden="true" size={16} /> Bearbeiten
                                  </button>
                                  <button
                                    className="delete-ticket-action"
                                    role="menuitem"
                                    onClick={() => void deleteTicket(ticket.id)}
                                    type="button"
                                  >
                                    <Trash2 aria-hidden="true" size={16} /> Löschen
                                  </button>
                                </div>
                              )}
                            </div>
                            <h3>{ticket.title}</h3>
                            {ticket.description && (
                              <p className="ticket-description">{ticket.description}</p>
                            )}
                            <div className="ticket-label-row">
                              <span
                                className={`ticket-label label-${ticket.label.toLowerCase().replace(/[^a-z0-9]/g, '-')}`}
                              >
                                <span /> {ticket.label}
                              </span>
                              <span
                                className={`priority priority-${ticket.priority.toLowerCase()}`}
                              >
                                {ticket.priority === 'Hoch' ? (
                                  <ChevronsUp aria-hidden="true" size={12} />
                                ) : ticket.priority === 'Niedrig' ? (
                                  <ChevronsDown aria-hidden="true" size={12} />
                                ) : (
                                  <Equal aria-hidden="true" size={12} />
                                )}
                                {ticket.priority}
                              </span>
                            </div>
                            <div className="ticket-footer">
                              <div className="assignee">
                                <span className="assignee-avatar">
                                  {ticket.assignee.slice(0, 2).toUpperCase()}
                                </span>
                                <span>{ticket.assignee}</span>
                              </div>
                              <label className="status-select-label">
                                <span className="sr-only">Status ändern</span>
                                <select
                                  value={ticket.status}
                                  onChange={(event) => {
                                    const status = event.target.value
                                    if (isTicketStatus(status)) void moveTicket(ticket.id, status)
                                  }}
                                  aria-label={`Status von ${ticket.title} ändern`}
                                >
                                  {columns.map((status) => (
                                    <option key={status.id} value={status.id}>
                                      {status.title}
                                    </option>
                                  ))}
                                </select>
                              </label>
                            </div>
                          </article>
                        ))}
                        {columnTickets.length === 0 && (
                          <div className="empty-column">
                            {search ? 'Keine passenden Tickets.' : 'Noch keine Tickets'}
                          </div>
                        )}
                        <button
                          className="add-ticket-inline"
                          onClick={openTicketCreator}
                          type="button"
                        >
                          <Plus aria-hidden="true" size={16} /> Ticket hinzufügen
                        </button>
                      </div>
                    </section>
                  )
                })}
              </section>
            </>
          )}
        </div>
      </section>

      {projectDialog && (
        // biome-ignore lint/a11y/noStaticElementInteractions: Klick auf den Hintergrund ergänzt den Schließen-Button für die Maus.
        <div
          className="modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setProjectDialog(null)
          }}
        >
          <section
            className="ticket-modal project-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="project-modal-title"
          >
            {projectDialog.mode === 'leave' ? (
              <>
                <div className="modal-heading">
                  <div>
                    <h2 id="project-modal-title">Projekt verlassen</h2>
                  </div>
                  <button
                    className="icon-button modal-close"
                    onClick={() => setProjectDialog(null)}
                    aria-label="Dialog schließen"
                    type="button"
                  >
                    <X aria-hidden="true" size={16} />
                  </button>
                </div>
                <p className="project-delete-message">
                  Du verlässt „
                  {projects.find((project) => project.id === projectDialog.projectId)?.name}“ und
                  verlierst den Zugriff auf Tickets und Seiten dieses Projekts. Zurück kommst du nur
                  über eine neue Einladung.
                </p>
                {projectMembers.error && (
                  <p className="login-error" role="alert">
                    {projectMembers.error}
                  </p>
                )}
                <div className="modal-actions">
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => setProjectDialog(null)}
                  >
                    Abbrechen
                  </button>
                  <button
                    type="button"
                    className="primary-button danger-button"
                    disabled={isMutating}
                    onClick={() => void leaveProject(projectDialog.projectId)}
                  >
                    Projekt verlassen
                  </button>
                </div>
              </>
            ) : projectDialog.mode === 'delete' ? (
              <>
                <div className="modal-heading">
                  <div>
                    <h2 id="project-modal-title">Projekt löschen</h2>
                  </div>
                  <button
                    className="icon-button modal-close"
                    onClick={() => setProjectDialog(null)}
                    aria-label="Dialog schließen"
                    type="button"
                  >
                    <X aria-hidden="true" size={16} />
                  </button>
                </div>
                <p className="project-delete-message">
                  „{projects.find((project) => project.id === projectDialog.projectId)?.name}“ und
                  alle zugehörigen Tickets werden dauerhaft gelöscht.
                  {pages.some((page) => page.projectId === projectDialog.projectId) &&
                    ' Lösche zuerst die Dokumentationsseiten dieses Projekts.'}
                </p>
                <div className="modal-actions">
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => setProjectDialog(null)}
                  >
                    Abbrechen
                  </button>
                  <button
                    type="button"
                    className="primary-button danger-button"
                    disabled={
                      isMutating || pages.some((page) => page.projectId === projectDialog.projectId)
                    }
                    onClick={() => void deleteProject(projectDialog.projectId)}
                  >
                    Projekt löschen
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="modal-heading">
                  <div>
                    <h2 id="project-modal-title">
                      {projectDialog.mode === 'create' ? 'Neues Projekt' : 'Projekt umbenennen'}
                    </h2>
                  </div>
                  <button
                    className="icon-button modal-close"
                    onClick={() => setProjectDialog(null)}
                    aria-label="Dialog schließen"
                    type="button"
                  >
                    <X aria-hidden="true" size={16} />
                  </button>
                </div>
                <form onSubmit={saveProject}>
                  <label className="form-field">
                    <span>
                      Projektname <b>*</b>
                    </span>
                    <input
                      ref={projectNameInputRef}
                      required
                      maxLength={60}
                      value={projectName}
                      onChange={(event) => setProjectName(event.target.value)}
                    />
                  </label>
                  <div className="modal-actions">
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => setProjectDialog(null)}
                    >
                      Abbrechen
                    </button>
                    <button type="submit" className="primary-button" disabled={isMutating}>
                      {projectDialog.mode === 'create' ? 'Projekt erstellen' : 'Speichern'}
                    </button>
                  </div>
                </form>
              </>
            )}
          </section>
        </div>
      )}

      {isMembersOpen && activeProject && (
        <ProjectMembersDialog
          project={activeProject}
          currentUserId={user.id}
          members={projectMembers}
          friends={chat.friends}
          onClose={() => setIsMembersOpen(false)}
          onOwnershipTransferred={(project) =>
            setProjects((current) =>
              current.map((item) => (item.id === project.id ? project : item))
            )
          }
        />
      )}

      {isCreateOpen && (
        // biome-ignore lint/a11y/noStaticElementInteractions: Klick auf den Hintergrund ergänzt den Schließen-Button für die Maus.
        <div
          className="modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeTicketDialog()
          }}
        >
          <section
            className="ticket-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-title"
          >
            <div className="modal-heading">
              <div>
                <span className="modal-eyebrow">
                  {activeProject?.name}
                  {editingTicketId && (
                    <span className="ticket-id" title={editingTicketId}>
                      {editingTicketId.slice(0, 8)}
                    </span>
                  )}
                </span>
                <h2 id="modal-title">{editingTicketId ? 'Ticket bearbeiten' : 'Neues Ticket'}</h2>
              </div>
              <button
                className="icon-button modal-close"
                onClick={closeTicketDialog}
                aria-label="Dialog schließen"
                type="button"
              >
                <X aria-hidden="true" size={16} />
              </button>
            </div>
            <form onSubmit={createTicket}>
              <label className="form-field">
                <span>
                  Titel <b>*</b>
                </span>
                <input
                  ref={ticketTitleInputRef}
                  required
                  maxLength={100}
                  value={ticketTitle}
                  onChange={(event) => setTicketTitle(event.target.value)}
                />
              </label>
              <label className="form-field">
                <span>Beschreibung</span>
                <textarea
                  rows={3}
                  maxLength={500}
                  value={ticketDescription}
                  onChange={(event) => setTicketDescription(event.target.value)}
                />
              </label>
              <div className="form-row">
                <label className="form-field">
                  <span>Zugewiesen an</span>
                  <select
                    required
                    value={ticketAssignee}
                    onChange={(event) => setTicketAssignee(event.target.value)}
                  >
                    {assigneeOptions.map((username) => (
                      <option key={username} value={username}>
                        {username}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="form-field">
                  <span>Priorität</span>
                  <select
                    value={ticketPriority}
                    onChange={(event) => {
                      const priority = event.target.value
                      if (isTicketPriority(priority)) setTicketPriority(priority)
                    }}
                  >
                    <option>Niedrig</option>
                    <option>Mittel</option>
                    <option>Hoch</option>
                  </select>
                </label>
              </div>
              <div className="form-row">
                <label className="form-field">
                  <span>Status</span>
                  <select
                    value={ticketStatus}
                    onChange={(event) => {
                      const status = event.target.value
                      if (isTicketStatus(status)) setTicketStatus(status)
                    }}
                  >
                    {columns.map((column) => (
                      <option key={column.id} value={column.id}>
                        {column.title}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="form-field">
                  <span>Label</span>
                  <input
                    maxLength={24}
                    value={ticketLabel}
                    onChange={(event) => setTicketLabel(event.target.value)}
                  />
                </label>
              </div>
              <div className="modal-actions">
                <button type="button" className="secondary-button" onClick={closeTicketDialog}>
                  Abbrechen
                </button>
                <button type="submit" className="primary-button" disabled={isMutating}>
                  {editingTicketId ? 'Änderungen speichern' : 'Ticket erstellen'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </main>
  )
}

function App(): React.JSX.Element {
  const [user, setUser] = useState<AuthenticatedUser | null>(null)

  const handleUnauthorized = useCallback(() => {
    setUser(null)
  }, [])

  useEffect(() => {
    setUnauthorizedHandler(handleUnauthorized)
    return () => setUnauthorizedHandler(() => {})
  }, [handleUnauthorized])

  const themeColor = user?.themeColor
  const accentColor = user?.accentColor
  useEffect(() => {
    if (themeColor && accentColor) {
      applyTheme(themeColor, accentColor)
      return
    }
    resetTheme()
  }, [themeColor, accentColor])

  const logout = (): void => {
    clearAccessToken()
    setUser(null)
  }

  if (!user) return <Login onAuthenticated={setUser} />
  return <Board key={user.id} user={user} onLogout={logout} onUserUpdated={setUser} />
}

export default App
