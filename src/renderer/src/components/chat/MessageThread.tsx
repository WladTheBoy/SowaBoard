import { RotateCw, Send } from 'lucide-react'
import {
  type FormEvent,
  type KeyboardEvent,
  useEffect,
  useLayoutEffect,
  useRef,
  useState
} from 'react'
import { type ChatMessage, type Conversation, MAX_MESSAGE_LENGTH } from '../../hooks/useChat'

interface MessageThreadProps {
  conversation: Conversation
  messages: ChatMessage[]
  currentUserId: string
  hasOlderMessages: boolean
  loadingThread: boolean
  loadingOlder: boolean
  canSend: boolean
  onLoadOlder: () => Promise<void>
  onSend: (text: string) => boolean
  onRetry: (message: ChatMessage) => void
}

const COUNTER_THRESHOLD = 3500
const STICK_TO_BOTTOM_PX = 48

const timeFormat = new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit' })
const dayFormat = new Intl.DateTimeFormat('de-DE', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric'
})

function dayLabel(date: Date): string {
  const today = new Date()
  const yesterday = new Date(today)
  yesterday.setDate(today.getDate() - 1)
  if (date.toDateString() === today.toDateString()) return 'Heute'
  if (date.toDateString() === yesterday.toDateString()) return 'Gestern'
  return dayFormat.format(date)
}

function MessageThread({
  conversation,
  messages,
  currentUserId,
  hasOlderMessages,
  loadingThread,
  loadingOlder,
  canSend,
  onLoadOlder,
  onSend,
  onRetry
}: MessageThreadProps): React.JSX.Element {
  const [draft, setDraft] = useState('')
  const listRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const stickToBottomRef = useRef(true)
  // Scrollhöhe vor dem Nachladen älterer Nachrichten, damit die Position danach erhalten bleibt.
  const heightBeforeOlderRef = useRef<number | null>(null)

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  // biome-ignore lint/correctness/useExhaustiveDependencies: Soll bei jeder Änderung der Nachrichtenliste die Scrollposition anpassen.
  useLayoutEffect(() => {
    const list = listRef.current
    if (!list) return
    if (heightBeforeOlderRef.current !== null) {
      list.scrollTop += list.scrollHeight - heightBeforeOlderRef.current
      heightBeforeOlderRef.current = null
      return
    }
    if (stickToBottomRef.current) list.scrollTop = list.scrollHeight
  }, [messages])

  const handleScroll = (): void => {
    const list = listRef.current
    if (!list) return
    stickToBottomRef.current =
      list.scrollHeight - list.scrollTop - list.clientHeight < STICK_TO_BOTTOM_PX
  }

  const loadOlder = (): void => {
    heightBeforeOlderRef.current = listRef.current?.scrollHeight ?? null
    void onLoadOlder()
  }

  const submit = (): void => {
    if (!onSend(draft)) return
    setDraft('')
    stickToBottomRef.current = true
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    submit()
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
    event.preventDefault()
    submit()
  }

  const partnerName = conversation.partner.username
  const tooLong = draft.trim().length > MAX_MESSAGE_LENGTH

  return (
    <section className="chat-thread" aria-labelledby="chat-thread-title">
      <header className="chat-thread-header">
        <span aria-hidden="true" className="chat-avatar">
          {partnerName.slice(0, 2).toUpperCase()}
        </span>
        <h2 className="chat-thread-title" id="chat-thread-title">
          {partnerName}
        </h2>
      </header>

      <div className="chat-messages" ref={listRef} onScroll={handleScroll} role="log">
        {hasOlderMessages && (
          <button
            className="secondary-button chat-load-older"
            disabled={loadingOlder}
            onClick={loadOlder}
            type="button"
          >
            {loadingOlder ? 'Wird geladen...' : 'Ältere Nachrichten laden'}
          </button>
        )}
        {loadingThread ? (
          <p className="chat-thread-empty">Nachrichten werden geladen...</p>
        ) : messages.length === 0 ? (
          <p className="chat-thread-empty">
            Noch keine Nachrichten. Schreib {partnerName} die erste.
          </p>
        ) : (
          messages.map((message, index) => {
            const date = new Date(message.createdAt)
            const previous = messages[index - 1]
            const startsNewDay =
              !previous || new Date(previous.createdAt).toDateString() !== date.toDateString()
            const isOwn = message.senderId === currentUserId
            const startsGroup = startsNewDay || previous.senderId !== message.senderId
            return (
              <div
                className={`chat-message-row${startsGroup ? ' starts-group' : ''}`}
                key={`${message.senderId}:${message.clientMessageId}`}
              >
                {startsNewDay && <p className="chat-day-divider">{dayLabel(date)}</p>}
                <div
                  className={`chat-message${isOwn ? ' is-own' : ''}${message.state === 'failed' ? ' is-failed' : ''}`}
                >
                  <p className="chat-message-body">{message.body}</p>
                  <span className="chat-message-meta">
                    {message.state === 'sending' ? (
                      'Wird gesendet'
                    ) : message.state === 'failed' ? (
                      <>
                        Nicht gesendet
                        <button
                          className="chat-retry"
                          onClick={() => onRetry(message)}
                          type="button"
                        >
                          <RotateCw aria-hidden="true" size={12} /> Erneut senden
                        </button>
                      </>
                    ) : (
                      <time className="chat-message-time" dateTime={message.createdAt}>
                        {timeFormat.format(date)}
                      </time>
                    )}
                  </span>
                </div>
              </div>
            )
          })
        )}
      </div>

      {canSend ? (
        <form className="chat-composer" onSubmit={handleSubmit}>
          <textarea
            aria-label={`Nachricht an ${partnerName}`}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={`Nachricht an ${partnerName}`}
            ref={inputRef}
            rows={1}
            value={draft}
          />
          {draft.length >= COUNTER_THRESHOLD && (
            <span className={`chat-counter${tooLong ? ' is-over' : ''}`}>
              {draft.trim().length} / {MAX_MESSAGE_LENGTH}
            </span>
          )}
          <button
            className="primary-button chat-send"
            aria-label="Nachricht senden"
            disabled={!draft.trim() || tooLong}
            title="Senden (Enter)"
            type="submit"
          >
            <Send aria-hidden="true" size={16} />
          </button>
        </form>
      ) : (
        <p className="chat-locked">
          Ihr seid nicht mehr befreundet. Der Verlauf bleibt lesbar, neue Nachrichten sind nicht
          möglich.
        </p>
      )}
    </section>
  )
}

export default MessageThread
