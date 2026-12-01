import { Check, MessageSquare, UserMinus, UserPlus, X } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import type { Friend, FriendRequests } from '../../hooks/useChat'

interface FriendsPanelProps {
  friends: Friend[]
  requests: FriendRequests
  onSendRequest: (username: string) => Promise<boolean>
  onAccept: (requestId: string) => Promise<boolean>
  onDecline: (requestId: string) => Promise<boolean>
  onRemove: (userId: string) => Promise<boolean>
  onOpenChat: (userId: string) => Promise<boolean>
}

function FriendsPanel({
  friends,
  requests,
  onSendRequest,
  onAccept,
  onDecline,
  onRemove,
  onOpenChat
}: FriendsPanelProps): React.JSX.Element {
  const [username, setUsername] = useState('')
  const [isSending, setIsSending] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [friendToRemove, setFriendToRemove] = useState<Friend | null>(null)

  const submitRequest = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    if (isSending) return
    setIsSending(true)
    const sent = await onSendRequest(username)
    setIsSending(false)
    if (sent) setUsername('')
  }

  const runFor = async (id: string, action: () => Promise<boolean>): Promise<void> => {
    if (busyId) return
    setBusyId(id)
    await action()
    setBusyId(null)
  }

  const confirmRemove = async (): Promise<void> => {
    if (!friendToRemove) return
    const friend = friendToRemove
    setBusyId(friend.id)
    const removed = await onRemove(friend.id)
    setBusyId(null)
    if (removed) setFriendToRemove(null)
  }

  return (
    <section className="friends-panel" aria-label="Freunde">
      <form className="friends-add" onSubmit={(event) => void submitRequest(event)}>
        <label className="form-field">
          <span>Freund hinzufügen</span>
          <input
            autoComplete="off"
            maxLength={50}
            onChange={(event) => setUsername(event.target.value)}
            placeholder="Benutzername"
            value={username}
          />
        </label>
        <button className="primary-button" disabled={isSending || !username.trim()} type="submit">
          <UserPlus aria-hidden="true" size={16} /> Anfrage senden
        </button>
      </form>

      {requests.incoming.length > 0 && (
        <div className="friends-section">
          <h2 className="nav-heading">Erhaltene Anfragen</h2>
          <ul className="friends-list">
            {requests.incoming.map((request) => (
              <li className="friends-item" key={request.id}>
                <span className="friends-name">{request.user.username}</span>
                <div className="friends-actions">
                  <button
                    className="secondary-button"
                    disabled={busyId !== null}
                    onClick={() => void runFor(request.id, () => onAccept(request.id))}
                    type="button"
                  >
                    <Check aria-hidden="true" size={16} /> Annehmen
                  </button>
                  <button
                    className="secondary-button"
                    disabled={busyId !== null}
                    onClick={() => void runFor(request.id, () => onDecline(request.id))}
                    type="button"
                  >
                    <X aria-hidden="true" size={16} /> Ablehnen
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {requests.outgoing.length > 0 && (
        <div className="friends-section">
          <h2 className="nav-heading">Gesendete Anfragen</h2>
          <ul className="friends-list">
            {requests.outgoing.map((request) => (
              <li className="friends-item" key={request.id}>
                <span className="friends-name">{request.user.username}</span>
                <span className="friends-meta">Wartet auf Antwort</span>
                <div className="friends-actions">
                  <button
                    className="secondary-button"
                    disabled={busyId !== null}
                    onClick={() => void runFor(request.id, () => onDecline(request.id))}
                    type="button"
                  >
                    Zurückziehen
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="friends-section">
        <h2 className="nav-heading">Freunde</h2>
        {friends.length === 0 ? (
          <p className="friends-empty">
            Noch keine Freunde. Sende eine Anfrage über den Benutzernamen, um zu chatten.
          </p>
        ) : (
          <ul className="friends-list">
            {friends.map((friend) => (
              <li className="friends-item" key={friend.id}>
                <span className="friends-name">{friend.username}</span>
                <div className="friends-actions">
                  <button
                    className="secondary-button"
                    disabled={busyId !== null}
                    onClick={() => void runFor(friend.id, () => onOpenChat(friend.id))}
                    type="button"
                  >
                    <MessageSquare aria-hidden="true" size={16} /> Chat öffnen
                  </button>
                  <button
                    className="icon-button"
                    aria-label={`${friend.username} als Freund entfernen`}
                    disabled={busyId !== null}
                    onClick={() => setFriendToRemove(friend)}
                    title="Als Freund entfernen"
                    type="button"
                  >
                    <UserMinus aria-hidden="true" size={16} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {friendToRemove && (
        // biome-ignore lint/a11y/noStaticElementInteractions: Klick auf den Hintergrund ergänzt den Schließen-Button für die Maus.
        <div
          className="modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setFriendToRemove(null)
          }}
        >
          <section
            className="ticket-modal project-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="friend-remove-title"
          >
            <div className="modal-heading">
              <div>
                <h2 id="friend-remove-title">Freund entfernen</h2>
              </div>
              <button
                className="icon-button modal-close"
                onClick={() => setFriendToRemove(null)}
                aria-label="Dialog schließen"
                type="button"
              >
                <X aria-hidden="true" size={16} />
              </button>
            </div>
            <p className="project-delete-message">
              „{friendToRemove.username}“ wird aus deinen Freunden entfernt. Euer bisheriger Chat
              bleibt lesbar, neue Nachrichten sind aber nicht mehr möglich.
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={() => setFriendToRemove(null)}
              >
                Abbrechen
              </button>
              <button
                type="button"
                className="primary-button danger-button"
                disabled={busyId !== null}
                onClick={() => void confirmRemove()}
              >
                Entfernen
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  )
}

export default FriendsPanel
