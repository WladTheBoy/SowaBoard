import Placeholder from '@tiptap/extension-placeholder'
import { Markdown } from '@tiptap/markdown'
import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import {
  Bold,
  Code,
  Heading1,
  Heading2,
  Italic,
  List,
  ListOrdered,
  TextQuote,
  X
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { apiErrorMessage } from '../api/client'
import type { paths } from '../api/generated/schema'

export type Page = paths['/pages']['get']['responses']['200']['content']['application/json'][number]

interface PageEditorProps {
  page: Page
  onSave: (pageId: string, title: string, content: string) => Promise<void>
  onDelete: (pageId: string) => Promise<void>
  onCreateChild: (page: Page) => Promise<void>
}

type SaveStatus = 'saved' | 'unsaved' | 'saving' | 'error'

function PageEditor({ page, onSave, onDelete, onCreateChild }: PageEditorProps): React.JSX.Element {
  const [title, setTitle] = useState(page.title)
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved')
  const [saveError, setSaveError] = useState('')
  const [revision, setRevision] = useState(0)
  const [isDeleteOpen, setIsDeleteOpen] = useState(false)
  const titleRef = useRef(title)
  const contentRef = useRef(page.content ?? '')
  const dirtyRef = useRef(false)
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve())
  const onSaveRef = useRef(onSave)
  onSaveRef.current = onSave

  const editor = useEditor(
    {
      extensions: [StarterKit, Markdown, Placeholder.configure({ placeholder: 'Text eingeben' })],
      content: page.content ?? '',
      contentType: 'markdown',
      immediatelyRender: false,
      onUpdate: ({ editor: currentEditor }) => {
        contentRef.current = currentEditor.getMarkdown()
        dirtyRef.current = true
        setSaveStatus('unsaved')
        setRevision((current) => current + 1)
      }
    },
    [page.id]
  )

  const save = useCallback((): Promise<void> => {
    if (!dirtyRef.current) return saveQueueRef.current

    const snapshot = {
      title: titleRef.current.trim() || 'Unbenannte Seite',
      content: contentRef.current
    }
    if (snapshot.title !== titleRef.current) {
      titleRef.current = snapshot.title
      setTitle(snapshot.title)
    }

    const task = saveQueueRef.current
      .catch(() => {})
      .then(async () => {
        setSaveStatus('saving')
        setSaveError('')
        try {
          await onSaveRef.current(page.id, snapshot.title, snapshot.content)
          if (titleRef.current === snapshot.title && contentRef.current === snapshot.content) {
            dirtyRef.current = false
            setSaveStatus('saved')
          }
        } catch (error) {
          if (titleRef.current === snapshot.title && contentRef.current === snapshot.content) {
            setSaveStatus('error')
            setSaveError(apiErrorMessage(error, 'Seite konnte nicht gespeichert werden.'))
          }
        }
      })
    saveQueueRef.current = task
    return task
  }, [page.id])

  useEffect(() => {
    if (revision === 0 || !dirtyRef.current) return
    const timeout = window.setTimeout(() => {
      void save()
    }, 800)
    return () => window.clearTimeout(timeout)
  }, [revision, save])

  const updateTitle = (value: string): void => {
    titleRef.current = value
    setTitle(value)
    dirtyRef.current = true
    setSaveError('')
    setSaveStatus('unsaved')
    setRevision((current) => current + 1)
  }

  const statusLabel = {
    saved: 'Gespeichert',
    unsaved: 'Nicht gespeichert',
    saving: 'Speichert…',
    error: 'Speichern fehlgeschlagen'
  }[saveStatus]

  return (
    <section
      aria-label="Dokumentation bearbeiten"
      className="page-editor"
      onBlurCapture={(event) => {
        const target = event.relatedTarget
        if (!(target instanceof Node && event.currentTarget.contains(target))) {
          void save()
        }
      }}
    >
      <header className="page-editor-header">
        <div className="page-editor-actions">
          <span className={`page-save-status ${saveStatus}`} role="status">
            {statusLabel}
          </span>
          <button
            className="secondary-button"
            disabled={saveStatus === 'saved' || saveStatus === 'saving'}
            onClick={() => void save()}
            type="button"
          >
            Speichern
          </button>
          <button
            className="secondary-button"
            onClick={() => void onCreateChild(page)}
            type="button"
          >
            Neue Unterseite
          </button>
          <button
            className="page-delete-button"
            onClick={() => setIsDeleteOpen(true)}
            type="button"
          >
            Löschen
          </button>
        </div>
      </header>

      <section className="page-editor-content">
        <input
          aria-label="Seitentitel"
          className="page-title-input"
          maxLength={200}
          onChange={(event) => updateTitle(event.target.value)}
          placeholder="Seitentitel"
          value={title}
        />
        <div className="tiptap-toolbar" role="toolbar" aria-label="Textformatierung">
          <button
            aria-label="Überschrift 1"
            title="Überschrift 1"
            aria-pressed={editor?.isActive('heading', { level: 1 }) ?? false}
            className={editor?.isActive('heading', { level: 1 }) ? 'active' : ''}
            disabled={!editor}
            onClick={() => editor?.chain().focus().toggleHeading({ level: 1 }).run()}
            type="button"
          >
            <Heading1 aria-hidden="true" size={16} />
          </button>
          <button
            aria-label="Überschrift 2"
            title="Überschrift 2"
            aria-pressed={editor?.isActive('heading', { level: 2 }) ?? false}
            className={editor?.isActive('heading', { level: 2 }) ? 'active' : ''}
            disabled={!editor}
            onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
            type="button"
          >
            <Heading2 aria-hidden="true" size={16} />
          </button>
          <span className="toolbar-divider" />
          <button
            aria-label="Fett"
            title="Fett"
            aria-pressed={editor?.isActive('bold') ?? false}
            className={editor?.isActive('bold') ? 'active' : ''}
            disabled={!editor}
            onClick={() => editor?.chain().focus().toggleBold().run()}
            type="button"
          >
            <Bold aria-hidden="true" size={16} />
          </button>
          <button
            aria-label="Kursiv"
            title="Kursiv"
            aria-pressed={editor?.isActive('italic') ?? false}
            className={editor?.isActive('italic') ? 'active' : ''}
            disabled={!editor}
            onClick={() => editor?.chain().focus().toggleItalic().run()}
            type="button"
          >
            <Italic aria-hidden="true" size={16} />
          </button>
          <span className="toolbar-divider" />
          <button
            aria-label="Aufzählung"
            title="Aufzählung"
            aria-pressed={editor?.isActive('bulletList') ?? false}
            className={editor?.isActive('bulletList') ? 'active' : ''}
            disabled={!editor}
            onClick={() => editor?.chain().focus().toggleBulletList().run()}
            type="button"
          >
            <List aria-hidden="true" size={16} />
          </button>
          <button
            aria-label="Nummerierte Liste"
            title="Nummerierte Liste"
            aria-pressed={editor?.isActive('orderedList') ?? false}
            className={editor?.isActive('orderedList') ? 'active' : ''}
            disabled={!editor}
            onClick={() => editor?.chain().focus().toggleOrderedList().run()}
            type="button"
          >
            <ListOrdered aria-hidden="true" size={16} />
          </button>
          <button
            aria-label="Zitat"
            title="Zitat"
            aria-pressed={editor?.isActive('blockquote') ?? false}
            className={editor?.isActive('blockquote') ? 'active' : ''}
            disabled={!editor}
            onClick={() => editor?.chain().focus().toggleBlockquote().run()}
            type="button"
          >
            <TextQuote aria-hidden="true" size={16} />
          </button>
          <button
            aria-label="Codeblock"
            title="Codeblock"
            aria-pressed={editor?.isActive('codeBlock') ?? false}
            className={editor?.isActive('codeBlock') ? 'active' : ''}
            disabled={!editor}
            onClick={() => editor?.chain().focus().toggleCodeBlock().run()}
            type="button"
          >
            <Code aria-hidden="true" size={16} />
          </button>
        </div>
        {saveError && (
          <p className="page-save-error" role="alert">
            {saveError}
          </p>
        )}
        <EditorContent editor={editor} className="tiptap-editor" />
      </section>

      {isDeleteOpen && (
        // biome-ignore lint/a11y/noStaticElementInteractions: Klick auf den Hintergrund ergänzt den Schließen-Button für die Maus.
        <div
          className="modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setIsDeleteOpen(false)
          }}
        >
          <section
            className="ticket-modal project-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="page-delete-title"
          >
            <div className="modal-heading">
              <div>
                <h2 id="page-delete-title">Seite löschen</h2>
              </div>
              <button
                className="icon-button modal-close"
                onClick={() => setIsDeleteOpen(false)}
                aria-label="Dialog schließen"
                type="button"
              >
                <X aria-hidden="true" size={16} />
              </button>
            </div>
            <p className="project-delete-message">
              „{page.title}“ wird dauerhaft gelöscht. Seiten mit Unterseiten können erst gelöscht
              werden, wenn die Unterseiten entfernt sind.
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={() => setIsDeleteOpen(false)}
              >
                Abbrechen
              </button>
              <button
                type="button"
                className="primary-button danger-button"
                onClick={() => {
                  setIsDeleteOpen(false)
                  void onDelete(page.id)
                }}
              >
                Seite löschen
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  )
}

export default PageEditor
