import { Contact, MessageSquare, X } from 'lucide-react'
import { useState } from 'react'
import type { ChatState, Conversation } from '../../hooks/useChat'
import FriendsPanel from './FriendsPanel'
import MessageThread from './MessageThread'

interface ChatViewProps {
  chat: ChatState
  currentUserId: string
}

const timeFormat = new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit' })
const dateFormat = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit' })

function previewTime(isoDate: string): string {
  const date = new Date(isoDate)
  return date.toDateString() === new Date().toDateString()
    ? timeFormat.format(date)
    : dateFormat.format(date)
}

function previewText(conversation: Conversation, currentUserId: string): string {
  const message = conversation.lastMessage
  if (!message) return 'Noch keine Nachrichten'
  return message.senderId === currentUserId ? `Du: ${message.body}` : message.body
}

function ChatView({ chat, currentUserId }: ChatViewProps): React.JSX.Element {
  const [showFriends, setShowFriends] = useState(false)
  const incomingCount = chat.requests.incoming.length

  const openChatWithFriend = async (userId: string): Promise<boolean> => {
    const opened = await chat.openConversation(userId)
    if (opened) setShowFriends(false)
    return opened
  }

  const selectConversation = (conversationId: string): void => {
    setShowFriends(false)
    void chat.selectConversation(conversationId)
  }

  return (
    <div className="chat-view">
      <aside className="chat-sidebar" aria-label="Chats">
        <div className="chat-sidebar-header">
          <button
            className={`nav-link chat-friends-toggle${showFriends ? ' active' : ''}`}
            aria-pressed={showFriends}
            onClick={() => setShowFriends((current) => !current)}
            type="button"
          >
            <span aria-hidden="true" className="nav-icon">
              <Contact size={16} />
            </span>
            Freunde
            {incomingCount > 0 && (
              <span className="nav-count is-unread">
                {incomingCount}
                <span className="sr-only"> offene Anfragen</span>
              </span>
            )}
          </button>
        </div>

        {chat.conversations.length === 0 ? (
          <p className="chat-list-empty">Noch keine Chats</p>
        ) : (
          <ul className="chat-list">
            {chat.conversations.map((conversation) => {
              const isActive = !showFriends && chat.activeConversation?.id === conversation.id
              return (
                <li key={conversation.id}>
                  <button
                    className={`chat-list-item${isActive ? ' is-active' : ''}${conversation.unreadCount > 0 ? ' is-unread' : ''}`}
                    aria-current={isActive ? 'true' : undefined}
                    onClick={() => selectConversation(conversation.id)}
                    type="button"
                  >
                    <span aria-hidden="true" className="chat-avatar">
                      {conversation.partner.username.slice(0, 2).toUpperCase()}
                    </span>
                    <span className="chat-list-text">
                      <span className="chat-list-top">
                        <span className="chat-list-name">{conversation.partner.username}</span>
                        {conversation.lastMessage && (
                          <time
                            className="chat-list-time"
                            dateTime={conversation.lastMessage.createdAt}
                          >
                            {previewTime(conversation.lastMessage.createdAt)}
                          </time>
                        )}
                      </span>
                      <span className="chat-list-bottom">
                        <span className="chat-list-preview">
                          {previewText(conversation, currentUserId)}
                        </span>
                        {conversation.unreadCount > 0 && (
                          <span className="chat-unread">
                            {conversation.unreadCount}
                            <span className="sr-only"> ungelesen</span>
                          </span>
                        )}
                      </span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </aside>

      <div className="chat-main">
        {chat.error && (
          <p className="login-error chat-error" role="alert">
            {chat.error}
            <button
              className="icon-button"
              aria-label="Meldung schließen"
              onClick={chat.clearError}
              type="button"
            >
              <X aria-hidden="true" size={16} />
            </button>
          </p>
        )}

        {showFriends ? (
          <FriendsPanel
            friends={chat.friends}
            requests={chat.requests}
            onSendRequest={chat.sendFriendRequest}
            onAccept={chat.acceptRequest}
            onDecline={chat.declineRequest}
            onRemove={chat.removeFriend}
            onOpenChat={openChatWithFriend}
          />
        ) : chat.activeConversation ? (
          <MessageThread
            key={chat.activeConversation.id}
            conversation={chat.activeConversation}
            messages={chat.messages}
            currentUserId={currentUserId}
            hasOlderMessages={chat.hasOlderMessages}
            loadingThread={chat.loadingThread}
            loadingOlder={chat.loadingOlder}
            canSend={chat.canSend}
            onLoadOlder={chat.loadOlderMessages}
            onSend={chat.sendMessage}
            onRetry={chat.retryMessage}
          />
        ) : (
          <div className="chat-empty">
            <MessageSquare aria-hidden="true" size={16} />
            <h2 className="chat-empty-title">Kein Chat ausgewählt</h2>
            <p className="chat-empty-text">
              {chat.conversations.length > 0
                ? 'Wähle links einen Chat aus'
                : 'Füge Freunde über ihren Benutzernamen hinzu, um zu chatten'}
            </p>
            <button className="primary-button" onClick={() => setShowFriends(true)} type="button">
              <Contact aria-hidden="true" size={16} /> Freunde verwalten
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

export default ChatView
