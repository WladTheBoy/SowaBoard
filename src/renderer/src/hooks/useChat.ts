import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api, apiErrorMessage } from '../api/client'
import type { paths } from '../api/generated/schema'

export type Friend =
  paths['/friends']['get']['responses']['200']['content']['application/json'][number]
export type FriendRequests =
  paths['/friends/requests']['get']['responses']['200']['content']['application/json']
export type FriendRequest = FriendRequests['incoming'][number]
export type Conversation =
  paths['/conversations']['get']['responses']['200']['content']['application/json'][number]
type MessagePage =
  paths['/conversations/{id}/messages']['get']['responses']['200']['content']['application/json']
export type Message = MessagePage['items'][number]
export type MessageState = 'sent' | 'sending' | 'failed'
export type ChatMessage = Message & { state: MessageState }

export const MAX_MESSAGE_LENGTH = 4000
const MESSAGE_PAGE_SIZE = 50
const THREAD_POLL_MS = 4000
const OVERVIEW_POLL_MS = 15000

const notFriendsMessage = 'Ihr seid nicht mehr befreundet. Neue Nachrichten sind nicht möglich.'
const missingChatMessage = 'Dieser Chat existiert nicht mehr.'

function requestError(
  status: number,
  messages: Partial<Record<number, string>>,
  fallback: string
): Error {
  return new Error(messages[status] ?? fallback)
}

function toChatMessage(message: Message): ChatMessage {
  return { ...message, state: 'sent' }
}

// clientMessageId ist nur pro Absender eindeutig, deshalb gehört der Absender zum Schlüssel.
function messageKey(message: Message): string {
  return `${message.senderId}:${message.clientMessageId}`
}

function compareMessages(a: ChatMessage, b: ChatMessage): number {
  const aPending = a.state === 'sent' ? 0 : 1
  const bPending = b.state === 'sent' ? 0 : 1
  if (aPending !== bPending) return aPending - bPending
  if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? -1 : 1
  return a.id < b.id ? -1 : 1
}

// Ergebnis ist aufsteigend sortiert (älteste zuerst). Eine Serverkopie ersetzt die optimistische
// Nachricht mit derselben clientMessageId.
function mergeMessages(current: ChatMessage[], incoming: ChatMessage[]): ChatMessage[] {
  const byKey = new Map(current.map((message) => [messageKey(message), message]))
  for (const message of incoming) byKey.set(messageKey(message), message)
  return [...byKey.values()].sort(compareMessages)
}

function sortConversations(list: Conversation[]): Conversation[] {
  return [...list].sort((a, b) => {
    const aTime = a.lastMessage?.createdAt
    const bTime = b.lastMessage?.createdAt
    if (aTime === bTime) return 0
    if (!aTime) return 1
    if (!bTime) return -1
    return aTime < bTime ? 1 : -1
  })
}

export interface ChatState {
  friends: Friend[]
  requests: FriendRequests
  conversations: Conversation[]
  activeConversation: Conversation | null
  messages: ChatMessage[]
  hasOlderMessages: boolean
  loadingThread: boolean
  loadingOlder: boolean
  canSend: boolean
  unreadTotal: number
  error: string | null
  clearError: () => void
  sendFriendRequest: (username: string) => Promise<boolean>
  acceptRequest: (requestId: string) => Promise<boolean>
  declineRequest: (requestId: string) => Promise<boolean>
  removeFriend: (userId: string) => Promise<boolean>
  openConversation: (userId: string) => Promise<boolean>
  selectConversation: (conversationId: string) => Promise<void>
  closeConversation: () => void
  loadOlderMessages: () => Promise<void>
  sendMessage: (text: string) => boolean
  retryMessage: (message: ChatMessage) => void
}

export function useChat(currentUserId: string): ChatState {
  const [friends, setFriends] = useState<Friend[]>([])
  const [friendsLoaded, setFriendsLoaded] = useState(false)
  const [requests, setRequests] = useState<FriendRequests>({ incoming: [], outgoing: [] })
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [loadingThread, setLoadingThread] = useState(false)
  const [loadingOlder, setLoadingOlder] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Refs, damit verspätete Antworten nicht in einen inzwischen gewechselten Chat geschrieben werden.
  const activeIdRef = useRef<string | null>(null)
  const newestSeenIdRef = useRef<string | null>(null)

  const clearError = useCallback((): void => setError(null), [])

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

  const loadOverview = useCallback(async (): Promise<void> => {
    const [friendsResult, requestsResult, conversationsResult] = await Promise.all([
      api.GET('/friends'),
      api.GET('/friends/requests'),
      api.GET('/conversations')
    ])
    if (friendsResult.data) {
      setFriends(friendsResult.data)
      setFriendsLoaded(true)
    }
    if (requestsResult.data) setRequests(requestsResult.data)
    if (conversationsResult.data) {
      const activeId = activeIdRef.current
      setConversations(
        conversationsResult.data.map((conversation) =>
          conversation.id === activeId ? { ...conversation, unreadCount: 0 } : conversation
        )
      )
    }
    if (!friendsResult.data || !requestsResult.data || !conversationsResult.data) {
      throw new Error('Freunde und Chats konnten nicht vollständig geladen werden.')
    }
  }, [])

  const markRead = useCallback(async (conversationId: string): Promise<void> => {
    setConversations((list) =>
      list.map((conversation) =>
        conversation.id === conversationId ? { ...conversation, unreadCount: 0 } : conversation
      )
    )
    try {
      await api.POST('/conversations/{id}/read', { params: { path: { id: conversationId } } })
    } catch {
      // Nicht kritisch: Der Lesemarker wird beim nächsten Öffnen oder Polling erneut gesetzt.
    }
  }, [])

  const fetchLatestMessages = useCallback(async (conversationId: string): Promise<MessagePage> => {
    const { data, response } = await api.GET('/conversations/{id}/messages', {
      params: { path: { id: conversationId }, query: { limit: MESSAGE_PAGE_SIZE } }
    })
    if (!response.ok || !data) {
      throw requestError(
        response.status,
        { 404: missingChatMessage },
        'Nachrichten konnten nicht geladen werden.'
      )
    }
    return data
  }, [])

  const applyLatestMessages = useCallback(
    (conversationId: string, page: MessagePage): void => {
      setMessages((list) => mergeMessages(list, page.items.map(toChatMessage)))
      const newest = page.items[0]
      if (!newest || newest.id === newestSeenIdRef.current) return
      newestSeenIdRef.current = newest.id
      setConversations((list) =>
        sortConversations(
          list.map((conversation) =>
            conversation.id === conversationId
              ? { ...conversation, lastMessage: newest }
              : conversation
          )
        )
      )
      if (newest.senderId !== currentUserId) void markRead(conversationId)
    },
    [currentUserId, markRead]
  )

  const selectConversation = useCallback(
    async (conversationId: string): Promise<void> => {
      activeIdRef.current = conversationId
      newestSeenIdRef.current = null
      setActiveConversationId(conversationId)
      setMessages([])
      setNextCursor(null)
      setLoadingThread(true)
      try {
        const page = await fetchLatestMessages(conversationId)
        if (activeIdRef.current !== conversationId) return
        setNextCursor(page.nextCursor)
        newestSeenIdRef.current = page.items[0]?.id ?? null
        setMessages(page.items.map(toChatMessage).sort(compareMessages))
        void markRead(conversationId)
      } catch (loadError) {
        if (activeIdRef.current === conversationId) {
          setError(apiErrorMessage(loadError, 'Nachrichten konnten nicht geladen werden.'))
        }
      } finally {
        if (activeIdRef.current === conversationId) setLoadingThread(false)
      }
    },
    [fetchLatestMessages, markRead]
  )

  const closeConversation = useCallback((): void => {
    activeIdRef.current = null
    newestSeenIdRef.current = null
    setActiveConversationId(null)
    setMessages([])
    setNextCursor(null)
    setLoadingThread(false)
    setLoadingOlder(false)
  }, [])

  const loadOlderMessages = useCallback(async (): Promise<void> => {
    const conversationId = activeIdRef.current
    if (!conversationId || !nextCursor || loadingOlder) return
    setLoadingOlder(true)
    try {
      const { data, response } = await api.GET('/conversations/{id}/messages', {
        params: {
          path: { id: conversationId },
          query: { before: nextCursor, limit: MESSAGE_PAGE_SIZE }
        }
      })
      if (!response.ok || !data) {
        throw requestError(
          response.status,
          { 404: missingChatMessage },
          'Ältere Nachrichten konnten nicht geladen werden.'
        )
      }
      if (activeIdRef.current !== conversationId) return
      setNextCursor(data.nextCursor)
      setMessages((list) => mergeMessages(list, data.items.map(toChatMessage)))
    } catch (loadError) {
      setError(apiErrorMessage(loadError, 'Ältere Nachrichten konnten nicht geladen werden.'))
    } finally {
      if (activeIdRef.current === conversationId) setLoadingOlder(false)
    }
  }, [nextCursor, loadingOlder])

  const deliver = useCallback(
    async (conversationId: string, message: ChatMessage): Promise<void> => {
      const fallback = 'Die Nachricht konnte nicht gesendet werden.'
      const isActive = (): boolean => activeIdRef.current === conversationId
      if (isActive()) setMessages((list) => mergeMessages(list, [{ ...message, state: 'sending' }]))
      try {
        const { data, response } = await api.POST('/conversations/{id}/messages', {
          params: { path: { id: conversationId } },
          body: { body: message.body, clientMessageId: message.clientMessageId }
        })
        if (!response.ok || !data) {
          // Bei 403 wurde die Freundschaft beendet. Die Freundesliste neu laden, damit canSend kippt.
          if (response.status === 403) void loadOverview().catch(() => undefined)
          throw requestError(
            response.status,
            { 403: notFriendsMessage, 404: missingChatMessage },
            fallback
          )
        }
        if (isActive()) setMessages((list) => mergeMessages(list, [toChatMessage(data)]))
        setConversations((list) =>
          sortConversations(
            list.map((conversation) =>
              conversation.id === conversationId
                ? { ...conversation, lastMessage: data }
                : conversation
            )
          )
        )
      } catch (sendError) {
        if (isActive()) {
          setMessages((list) => mergeMessages(list, [{ ...message, state: 'failed' }]))
        }
        setError(apiErrorMessage(sendError, fallback))
      }
    },
    [loadOverview]
  )

  const activeConversation = useMemo(
    () => conversations.find((conversation) => conversation.id === activeConversationId) ?? null,
    [conversations, activeConversationId]
  )

  // Solange die Freundesliste noch nicht geladen ist, wird das Senden nicht gesperrt.
  // Ein 403 beim Senden lädt sie neu und sperrt dann.
  const canSend =
    activeConversation !== null &&
    (!friendsLoaded || friends.some((friend) => friend.id === activeConversation.partner.id))

  const sendMessage = useCallback(
    (text: string): boolean => {
      const conversationId = activeIdRef.current
      const body = text.trim()
      if (!conversationId || !body || !canSend) return false
      if (body.length > MAX_MESSAGE_LENGTH) {
        setError(`Eine Nachricht darf höchstens ${MAX_MESSAGE_LENGTH} Zeichen lang sein.`)
        return false
      }
      const clientMessageId = crypto.randomUUID()
      const message: ChatMessage = {
        id: clientMessageId,
        conversationId,
        senderId: currentUserId,
        body,
        clientMessageId,
        createdAt: new Date().toISOString(),
        state: 'sending'
      }
      void deliver(conversationId, message)
      return true
    },
    [canSend, currentUserId, deliver]
  )

  const retryMessage = useCallback(
    (message: ChatMessage): void => {
      if (message.state !== 'failed') return
      void deliver(message.conversationId, message)
    },
    [deliver]
  )

  const sendFriendRequest = useCallback(
    (username: string): Promise<boolean> => {
      const fallback = 'Die Freundschaftsanfrage konnte nicht gesendet werden.'
      return perform(async () => {
        const trimmed = username.trim()
        if (!trimmed) throw new Error('Bitte gib einen Benutzernamen ein.')
        if (trimmed.length > 50) throw new Error('Benutzernamen haben höchstens 50 Zeichen.')
        const { response } = await api.POST('/friends/requests', { body: { username: trimmed } })
        if (!response.ok) {
          throw requestError(
            response.status,
            {
              400: 'Du kannst dir nicht selbst eine Anfrage senden.',
              404: 'Einen Benutzer mit diesem Namen gibt es nicht.',
              409: 'Ihr seid schon befreundet, oder eine Anfrage ist noch offen.'
            },
            fallback
          )
        }
        await loadOverview()
      }, fallback)
    },
    [perform, loadOverview]
  )

  const answerRequest = useCallback(
    (requestId: string, answer: 'accept' | 'decline'): Promise<boolean> => {
      const fallback =
        answer === 'accept'
          ? 'Die Anfrage konnte nicht angenommen werden.'
          : 'Die Anfrage konnte nicht abgelehnt werden.'
      return perform(async () => {
        const options = { params: { path: { id: requestId } } }
        const { response } =
          answer === 'accept'
            ? await api.POST('/friends/requests/{id}/accept', options)
            : await api.POST('/friends/requests/{id}/decline', options)
        if (!response.ok) {
          throw requestError(
            response.status,
            {
              403: 'Eigene Anfragen kann nur der Empfänger annehmen.',
              404: 'Diese Anfrage gibt es nicht mehr.',
              409: 'Diese Anfrage wurde bereits beantwortet.'
            },
            fallback
          )
        }
        await loadOverview()
      }, fallback)
    },
    [perform, loadOverview]
  )

  const acceptRequest = useCallback(
    (requestId: string): Promise<boolean> => answerRequest(requestId, 'accept'),
    [answerRequest]
  )

  const declineRequest = useCallback(
    (requestId: string): Promise<boolean> => answerRequest(requestId, 'decline'),
    [answerRequest]
  )

  const removeFriend = useCallback(
    (userId: string): Promise<boolean> => {
      const fallback = 'Der Freund konnte nicht entfernt werden.'
      return perform(async () => {
        const { response } = await api.DELETE('/friends/{userId}', {
          params: { path: { userId } }
        })
        if (!response.ok) {
          throw requestError(response.status, { 404: 'Ihr seid nicht befreundet.' }, fallback)
        }
        await loadOverview()
      }, fallback)
    },
    [perform, loadOverview]
  )

  const openConversation = useCallback(
    (userId: string): Promise<boolean> => {
      const fallback = 'Der Chat konnte nicht geöffnet werden.'
      return perform(async () => {
        const { data, response } = await api.POST('/conversations', { body: { userId } })
        if (!response.ok || !data) {
          throw requestError(
            response.status,
            {
              400: 'Du kannst keinen Chat mit dir selbst öffnen.',
              403: 'Chats sind nur mit Freunden möglich.'
            },
            fallback
          )
        }
        setConversations((list) =>
          sortConversations([...list.filter((conversation) => conversation.id !== data.id), data])
        )
        await selectConversation(data.id)
      }, fallback)
    },
    [perform, selectConversation]
  )

  useEffect(() => {
    const poll = async (): Promise<void> => {
      if (document.visibilityState !== 'visible') return
      try {
        await loadOverview()
      } catch (pollError) {
        setError(apiErrorMessage(pollError, 'Freunde und Chats konnten nicht geladen werden.'))
      }
    }
    const handleVisibility = (): void => {
      void poll()
    }
    void poll()
    const timer = window.setInterval(handleVisibility, OVERVIEW_POLL_MS)
    document.addEventListener('visibilitychange', handleVisibility)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [loadOverview])

  useEffect(() => {
    if (!activeConversationId) return
    const conversationId = activeConversationId
    const poll = async (): Promise<void> => {
      if (document.visibilityState !== 'visible') return
      try {
        const page = await fetchLatestMessages(conversationId)
        if (activeIdRef.current === conversationId) applyLatestMessages(conversationId, page)
      } catch {
        // Fehler beim Hintergrund-Polling werden nicht angezeigt. Verbindungsprobleme meldet
        // bereits das Polling der Übersicht.
      }
    }
    const handleVisibility = (): void => {
      void poll()
    }
    const timer = window.setInterval(handleVisibility, THREAD_POLL_MS)
    document.addEventListener('visibilitychange', handleVisibility)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [activeConversationId, fetchLatestMessages, applyLatestMessages])

  const unreadTotal = conversations.reduce((sum, conversation) => sum + conversation.unreadCount, 0)

  return {
    friends,
    requests,
    conversations,
    activeConversation,
    messages,
    hasOlderMessages: nextCursor !== null,
    loadingThread,
    loadingOlder,
    canSend,
    unreadTotal,
    error,
    clearError,
    sendFriendRequest,
    acceptRequest,
    declineRequest,
    removeFriend,
    openConversation,
    selectConversation,
    closeConversation,
    loadOlderMessages,
    sendMessage,
    retryMessage
  }
}
