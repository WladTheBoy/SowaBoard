import { Crown, UserMinus, UserPlus, X } from 'lucide-react'
import { type FormEvent, useEffect, useRef, useState } from 'react'
import type { Friend } from '../hooks/useChat'
import type {
  ProjectMember,
  ProjectMembersState,
  ProjectRole,
  ProjectWithRole
} from '../hooks/useProjectMembers'

interface ProjectMembersDialogProps {
  project: { id: string; name: string; role: ProjectRole }
  currentUserId: string
  members: ProjectMembersState
  friends: Friend[]
  onClose: () => void
  onOwnershipTransferred: (project: ProjectWithRole) => void
}

type PendingConfirm = { kind: 'remove' | 'transfer'; member: ProjectMember } | null

const roleLabels: Record<ProjectRole, string> = {
  owner: 'Eigentümer',
  member: 'Mitglied'
}

function ProjectMembersDialog({
  project,
  currentUserId,
  members,
  friends,
  onClose,
  onOwnershipTransferred
}: ProjectMembersDialogProps): React.JSX.Element {
  const [selectedFriendId, setSelectedFriendId] = useState('')
  const [isBusy, setIsBusy] = useState(false)
  const [confirm, setConfirm] = useState<PendingConfirm>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const confirmCancelRef = useRef<HTMLButtonElement>(null)
  const { reload, clearError } = members
  const isOwner = project.role === 'owner'
  const memberCount = members.members.length

  // Beim Öffnen frisch laden, weil sich Mitglieder seit der Projektauswahl geändert haben können.
  useEffect(() => {
    clearError()
    void reload()
    closeButtonRef.current?.focus()
  }, [reload, clearError])

  useEffect(() => {
    if (confirm) confirmCancelRef.current?.focus()
  }, [confirm])

  const takenIds = new Set([
    ...members.members.map((member) => member.userId),
    ...members.invitations.map((invitation) => invitation.invitee.id)
  ])
  const invitableFriends = friends.filter((friend) => !takenIds.has(friend.id))

  const run = async (action: () => Promise<unknown>): Promise<void> => {
    if (isBusy) return
    setIsBusy(true)
    await action()
    setIsBusy(false)
  }

  const submitInvite = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    if (!selectedFriendId) return
    void run(async () => {
      if (await members.invite(selectedFriendId)) setSelectedFriendId('')
    })
  }

  const confirmAction = (): void => {
    if (!confirm) return
    const { kind, member } = confirm
    void run(async () => {
      if (kind === 'remove') {
        if (await members.removeMember(member.userId)) closeConfirm()
        return
      }
      const updated = await members.transferOwnership(member.userId)
      if (updated) {
        closeConfirm()
        onOwnershipTransferred(updated)
      }
    })
  }

  // Der auslösende Button kann nach dem Bestätigen verschwunden sein, deshalb zurück zum Schließen-Button.
  function closeConfirm(): void {
    setConfirm(null)
    closeButtonRef.current?.focus()
  }

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: Klick auf den Hintergrund ergänzt den Schließen-Button für die Maus.
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section
        className="ticket-modal members-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="members-modal-title"
      >
        <div className="modal-heading">
          <div>
            <h2 id="members-modal-title">Mitglieder</h2>
            <p className="members-subtitle">
              {project.name}
              {memberCount > 0 && (
                <>
                  , <span className="members-count">{memberCount}</span>{' '}
                  {memberCount === 1 ? 'Mitglied' : 'Mitglieder'}
                </>
              )}
            </p>
          </div>
          <button
            className="icon-button modal-close"
            onClick={onClose}
            aria-label="Dialog schließen"
            ref={closeButtonRef}
            type="button"
          >
            <X aria-hidden="true" size={16} />
          </button>
        </div>

        {members.error && (
          <p className="login-error" role="alert">
            {members.error}
          </p>
        )}

        {isOwner && (
          <div className="members-invite-group">
            <form className="members-invite" onSubmit={submitInvite}>
              <label className="form-field">
                <span>Freund einladen</span>
                <select
                  disabled={invitableFriends.length === 0}
                  onChange={(event) => setSelectedFriendId(event.target.value)}
                  value={selectedFriendId}
                >
                  <option value="">Freund auswählen</option>
                  {invitableFriends.map((friend) => (
                    <option key={friend.id} value={friend.id}>
                      {friend.username}
                    </option>
                  ))}
                </select>
              </label>
              <button
                className="primary-button"
                disabled={isBusy || !selectedFriendId}
                type="submit"
              >
                <UserPlus aria-hidden="true" size={16} /> Einladen
              </button>
            </form>
            {invitableFriends.length === 0 && (
              <p className="members-hint">
                {friends.length === 0
                  ? 'Einladen kannst du nur Freunde. Füge sie unter Chats > Freunde hinzu.'
                  : 'Alle deine Freunde sind schon Mitglied oder eingeladen.'}
              </p>
            )}
          </div>
        )}

        <div className="members-section">
          {members.loading && members.members.length === 0 ? (
            <p className="members-hint">Wird geladen...</p>
          ) : (
            <ul className="members-list">
              {members.members.map((member) => {
                const isSelf = member.userId === currentUserId
                const canManage = isOwner && member.role !== 'owner'
                return (
                  <li className="members-item" key={member.userId}>
                    <span aria-hidden="true" className="members-avatar">
                      {member.username.slice(0, 2).toUpperCase()}
                    </span>
                    <span className="members-name">
                      {member.username}
                      {isSelf && <span className="members-self"> (du)</span>}
                    </span>
                    <span className="members-role">{roleLabels[member.role]}</span>
                    {canManage && (
                      <div className="members-actions">
                        <button
                          className="icon-button"
                          aria-label={`${member.username} zum Eigentümer machen`}
                          disabled={isBusy}
                          onClick={() => setConfirm({ kind: 'transfer', member })}
                          title="Zum Eigentümer machen"
                          type="button"
                        >
                          <Crown aria-hidden="true" size={16} />
                        </button>
                        <button
                          className="icon-button members-remove"
                          aria-label={`${member.username} aus dem Projekt entfernen`}
                          disabled={isBusy}
                          onClick={() => setConfirm({ kind: 'remove', member })}
                          title="Aus dem Projekt entfernen"
                          type="button"
                        >
                          <UserMinus aria-hidden="true" size={16} />
                        </button>
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        {isOwner && members.invitations.length > 0 && (
          <div className="members-section">
            <h3 className="nav-heading">
              Offene Einladungen <span className="members-count">{members.invitations.length}</span>
            </h3>
            <ul className="members-list">
              {members.invitations.map((invitation) => (
                <li className="members-item" key={invitation.id}>
                  <span aria-hidden="true" className="members-avatar">
                    {invitation.invitee.username.slice(0, 2).toUpperCase()}
                  </span>
                  <span className="members-name">{invitation.invitee.username}</span>
                  <span className="members-role">Eingeladen</span>
                  <div className="members-actions">
                    <button
                      className="secondary-button"
                      disabled={isBusy}
                      onClick={() => void run(() => members.withdrawInvitation(invitation.id))}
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

        {confirm && (
          <fieldset className="members-confirm" aria-labelledby="members-confirm-text">
            <p id="members-confirm-text">
              {confirm.kind === 'remove'
                ? `${confirm.member.username} verliert den Zugriff auf Tickets und Seiten dieses Projekts.`
                : `${confirm.member.username} wird Eigentümer. Du wirst Mitglied und kannst danach nicht mehr einladen, entfernen oder löschen.`}
            </p>
            <div className="members-confirm-actions">
              <button
                className="secondary-button"
                onClick={closeConfirm}
                ref={confirmCancelRef}
                type="button"
              >
                Abbrechen
              </button>
              <button
                className="primary-button danger-button"
                disabled={isBusy}
                onClick={confirmAction}
                type="button"
              >
                {confirm.kind === 'remove' ? 'Entfernen' : 'Übertragen'}
              </button>
            </div>
          </fieldset>
        )}

        <div className="modal-actions">
          <button className="secondary-button" onClick={onClose} type="button">
            Schließen
          </button>
        </div>
      </section>
    </div>
  )
}

export default ProjectMembersDialog
