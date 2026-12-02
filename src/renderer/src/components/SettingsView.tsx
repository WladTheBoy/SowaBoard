import { type FormEvent, useEffect, useState } from 'react'
import { type AuthenticatedUser, isHexColor } from '../../../shared/auth'
import { api, apiErrorMessage } from '../api/client'
import type { paths } from '../api/generated/schema'
import { applyTheme, contrastBetween, DEFAULT_ACCENT_COLOR, DEFAULT_THEME_COLOR } from '../theme'

interface SettingsViewProps {
  user: AuthenticatedUser
  onUserUpdated: (user: AuthenticatedUser) => void
}

type UpdatedUser = paths['/users/{id}']['patch']['responses']['200']['content']['application/json']

interface UserUpdate {
  username?: string
  email?: string
  password?: string
  themeColor?: string
  accentColor?: string
}

type UpdateResult =
  | { data: UpdatedUser; message?: undefined }
  | { data?: undefined; message: string }

const SECTIONS = [
  { id: 'profile', label: 'Profil' },
  { id: 'appearance', label: 'Darstellung' },
  { id: 'security', label: 'Sicherheit' }
] as const

type SectionId = (typeof SECTIONS)[number]['id']

const updateErrors: Partial<Record<number, string>> = {
  400: 'Die Eingaben sind ungültig.',
  403: 'Du darfst dieses Konto nicht ändern.',
  404: 'Das Konto wurde nicht gefunden.',
  409: 'Benutzername oder E-Mail-Adresse ist bereits vergeben.'
}

const MIN_ACCENT_CONTRAST = 3
const MIN_PASSWORD_LENGTH = 8
const MAX_PASSWORD_LENGTH = 128

async function updateUser(
  userId: string,
  body: UserUpdate,
  fallback: string
): Promise<UpdateResult> {
  try {
    const { data, error, response } = await api.PATCH('/users/{id}', {
      params: { path: { id: userId } },
      body
    })
    if (!response.ok || !data) {
      return { message: updateErrors[response.status] ?? apiErrorMessage(error, fallback) }
    }
    return { data }
  } catch (requestError) {
    return { message: apiErrorMessage(requestError, fallback) }
  }
}

function ProfileSection({ user, onUserUpdated }: SettingsViewProps): React.JSX.Element {
  const [username, setUsername] = useState(user.username)
  const [email, setEmail] = useState(user.email ?? '')
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  const trimmedUsername = username.trim()
  const normalizedEmail = email.trim().toLowerCase()
  const usernameChanged = trimmedUsername !== user.username
  const emailChanged = normalizedEmail !== (user.email ?? '')
  const canSave =
    !isSaving &&
    (usernameChanged || emailChanged) &&
    trimmedUsername.length >= 3 &&
    trimmedUsername.length <= 50

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    if (!canSave) return
    if (emailChanged && normalizedEmail === '') {
      setError('Die E-Mail-Adresse darf nicht leer sein.')
      return
    }

    setIsSaving(true)
    setError(null)
    setSaved(false)
    const result = await updateUser(
      user.id,
      {
        ...(usernameChanged && { username: trimmedUsername }),
        ...(emailChanged && { email: normalizedEmail })
      },
      'Das Profil konnte nicht gespeichert werden.'
    )
    setIsSaving(false)
    if (!result.data) {
      setError(result.message)
      return
    }
    setUsername(result.data.username)
    setEmail(result.data.email ?? '')
    setSaved(true)
    onUserUpdated({ ...user, username: result.data.username, email: result.data.email })
  }

  return (
    <section className="settings-section" aria-labelledby="settings-profile-title">
      <h2 className="settings-title" id="settings-profile-title">
        Profil
      </h2>
      <form className="settings-form" onSubmit={(event) => void submit(event)}>
        <label className="form-field">
          <span>Benutzername</span>
          <input
            autoComplete="username"
            maxLength={50}
            minLength={3}
            onChange={(event) => {
              setUsername(event.target.value)
              setSaved(false)
            }}
            required
            value={username}
          />
        </label>
        <label className="form-field">
          <span>E-Mail-Adresse</span>
          <input
            autoComplete="email"
            maxLength={254}
            onChange={(event) => {
              setEmail(event.target.value)
              setSaved(false)
            }}
            type="email"
            value={email}
          />
        </label>
        {error && (
          <p className="login-error" role="alert">
            {error}
          </p>
        )}
        {saved && (
          <p className="settings-saved" role="status">
            Gespeichert.
          </p>
        )}
        <div className="settings-actions">
          <button className="primary-button" disabled={!canSave} type="submit">
            {isSaving ? 'Speichern...' : 'Speichern'}
          </button>
        </div>
      </form>
    </section>
  )
}

interface ColorFieldProps {
  label: string
  value: string
  onChange: (value: string) => void
}

function normalizeHex(input: string): string {
  const trimmed = input.trim().toLowerCase()
  return trimmed.startsWith('#') ? trimmed : `#${trimmed}`
}

function ColorField({ label, value, onChange }: ColorFieldProps): React.JSX.Element {
  const [draft, setDraft] = useState<string | null>(null)

  return (
    <div className="form-field settings-color-field">
      <span>{label}</span>
      <div className="settings-color-inputs">
        <input
          aria-label={`${label}, Farbwähler`}
          className="settings-color-picker"
          onChange={(event) => {
            setDraft(null)
            onChange(event.target.value)
          }}
          type="color"
          value={value}
        />
        <input
          aria-label={`${label}, Hex-Wert`}
          autoComplete="off"
          className="settings-color-hex"
          maxLength={7}
          onBlur={() => setDraft(null)}
          onChange={(event) => {
            const normalized = normalizeHex(event.target.value)
            if (isHexColor(normalized)) {
              setDraft(null)
              onChange(normalized)
              return
            }
            setDraft(event.target.value)
          }}
          spellCheck={false}
          value={draft ?? value}
        />
      </div>
    </div>
  )
}

function AppearanceSection({ user, onUserUpdated }: SettingsViewProps): React.JSX.Element {
  const [themeColor, setThemeColor] = useState(user.themeColor)
  const [accentColor, setAccentColor] = useState(user.accentColor)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  // Vorschau: Der Entwurf gilt, solange der Bereich offen ist. Beim Verlassen und nach jedem
  // Speichern gilt wieder der gespeicherte Stand.
  useEffect(() => {
    applyTheme(themeColor, accentColor)
    return () => applyTheme(user.themeColor, user.accentColor)
  }, [themeColor, accentColor, user.themeColor, user.accentColor])

  const isDirty = themeColor !== user.themeColor || accentColor !== user.accentColor
  const isDefault = themeColor === DEFAULT_THEME_COLOR && accentColor === DEFAULT_ACCENT_COLOR
  const lowContrast = contrastBetween(themeColor, accentColor) < MIN_ACCENT_CONTRAST

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    if (!isDirty || isSaving) return

    setIsSaving(true)
    setError(null)
    setSaved(false)
    const result = await updateUser(
      user.id,
      {
        ...(themeColor !== user.themeColor && { themeColor }),
        ...(accentColor !== user.accentColor && { accentColor })
      },
      'Die Darstellung konnte nicht gespeichert werden.'
    )
    setIsSaving(false)
    if (!result.data) {
      setError(result.message)
      return
    }
    setSaved(true)
    onUserUpdated({
      ...user,
      themeColor: result.data.themeColor,
      accentColor: result.data.accentColor
    })
  }

  const changeTheme = (value: string): void => {
    setThemeColor(value)
    setSaved(false)
  }

  const changeAccent = (value: string): void => {
    setAccentColor(value)
    setSaved(false)
  }

  const resetToDefault = (): void => {
    changeTheme(DEFAULT_THEME_COLOR)
    changeAccent(DEFAULT_ACCENT_COLOR)
  }

  return (
    <section className="settings-section" aria-labelledby="settings-appearance-title">
      <h2 className="settings-title" id="settings-appearance-title">
        Darstellung
      </h2>
      <p className="settings-hint">
        Änderungen sind sofort sichtbar und gelten erst nach dem Speichern. Sie werden mit deinem
        Konto gespeichert und gelten auf jedem Gerät.
      </p>
      <form className="settings-form" onSubmit={(event) => void submit(event)}>
        <ColorField label="Theme-Farbe" onChange={changeTheme} value={themeColor} />
        <ColorField label="Akzentfarbe" onChange={changeAccent} value={accentColor} />
        {lowContrast && (
          <p className="settings-warning" role="status">
            Theme- und Akzentfarbe sind sich zu ähnlich. Akzentierte Elemente sind dadurch schlecht
            zu erkennen.
          </p>
        )}
        {error && (
          <p className="login-error" role="alert">
            {error}
          </p>
        )}
        {saved && (
          <p className="settings-saved" role="status">
            Gespeichert.
          </p>
        )}
        <div className="settings-actions">
          <button className="primary-button" disabled={!isDirty || isSaving} type="submit">
            {isSaving ? 'Speichern...' : 'Speichern'}
          </button>
          <button
            className="secondary-button"
            disabled={isDefault || isSaving}
            onClick={resetToDefault}
            type="button"
          >
            Auf Standard zurücksetzen
          </button>
        </div>
      </form>
    </section>
  )
}

function SecuritySection({ user }: Pick<SettingsViewProps, 'user'>): React.JSX.Element {
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    if (isSaving || password === '') return
    if (password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
      setError(
        `Das Passwort muss zwischen ${MIN_PASSWORD_LENGTH} und ${MAX_PASSWORD_LENGTH} Zeichen lang sein.`
      )
      return
    }
    if (password !== repeat) {
      setError('Die Passwörter stimmen nicht überein.')
      return
    }

    setIsSaving(true)
    setError(null)
    setSaved(false)
    const result = await updateUser(
      user.id,
      { password },
      'Das Passwort konnte nicht geändert werden.'
    )
    setIsSaving(false)
    if (!result.data) {
      setError(result.message)
      return
    }
    setPassword('')
    setRepeat('')
    setSaved(true)
  }

  return (
    <section className="settings-section" aria-labelledby="settings-security-title">
      <h2 className="settings-title" id="settings-security-title">
        Sicherheit
      </h2>
      <form className="settings-form" onSubmit={(event) => void submit(event)}>
        <label className="form-field">
          <span>Neues Passwort</span>
          <input
            autoComplete="new-password"
            maxLength={MAX_PASSWORD_LENGTH}
            onChange={(event) => {
              setPassword(event.target.value)
              setSaved(false)
            }}
            type="password"
            value={password}
          />
        </label>
        <label className="form-field">
          <span>Passwort wiederholen</span>
          <input
            autoComplete="new-password"
            maxLength={MAX_PASSWORD_LENGTH}
            onChange={(event) => {
              setRepeat(event.target.value)
              setSaved(false)
            }}
            type="password"
            value={repeat}
          />
        </label>
        {error && (
          <p className="login-error" role="alert">
            {error}
          </p>
        )}
        {saved && (
          <p className="settings-saved" role="status">
            Passwort geändert.
          </p>
        )}
        <div className="settings-actions">
          <button className="primary-button" disabled={isSaving || password === ''} type="submit">
            {isSaving ? 'Speichern...' : 'Passwort ändern'}
          </button>
        </div>
      </form>
    </section>
  )
}

function SettingsView({ user, onUserUpdated }: SettingsViewProps): React.JSX.Element {
  const [section, setSection] = useState<SectionId>('profile')

  return (
    <div className="settings-view">
      <nav className="settings-nav" aria-label="Einstellungen">
        {SECTIONS.map((item) => (
          <button
            aria-current={section === item.id ? 'page' : undefined}
            className={`settings-nav-link${section === item.id ? ' active' : ''}`}
            key={item.id}
            onClick={() => setSection(item.id)}
            type="button"
          >
            {item.label}
          </button>
        ))}
      </nav>
      <div className="settings-content">
        {section === 'profile' && <ProfileSection user={user} onUserUpdated={onUserUpdated} />}
        {section === 'appearance' && (
          <AppearanceSection user={user} onUserUpdated={onUserUpdated} />
        )}
        {section === 'security' && <SecuritySection user={user} />}
      </div>
    </div>
  )
}

export default SettingsView
