import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'
import type { NoteItem } from '../types'
import {
  markdownToNote,
  noteFileName,
  noteToMarkdown,
  sanitizeNoteTags
} from '../utils/markdownNotes'
import { MarkdownPreview } from './MarkdownPreview'
import {
  CheckIcon,
  DownloadIcon,
  NoteIcon,
  PlusIcon,
  SearchIcon,
  TrashIcon,
  UploadIcon
} from './Icons'

interface NotesStudioProps {
  notes: NoteItem[]
  onCreateNote: () => NoteItem
  onUpdateNote: (note: NoteItem) => void
  onDeleteNote: (id: string) => void
  onImportNotes: (imported: NoteItem[]) => {
    added: number
    updated: number
    skipped: number
  }
  onShowNotice: (text: string, tone?: 'info' | 'success' | 'warn') => void
}

interface NoteDraft {
  title: string
  body: string
  tagsText: string
  pinned: boolean
}

function formatNoteDate(timestamp: number): string {
  if (!Number.isFinite(timestamp) || timestamp <= 0) return ''
  return new Date(timestamp).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  })
}

function parseTagsText(value: string): string[] {
  return sanitizeNoteTags(value.split(','))
}

function sameTags(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((tag, index) => tag === b[index])
}

export function NotesStudio({
  notes,
  onCreateNote,
  onUpdateNote,
  onDeleteNote,
  onImportNotes,
  onShowNotice
}: NotesStudioProps) {
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState(() => notes[0]?.id || '')
  const [draft, setDraft] = useState<NoteDraft | null>(null)
  const [isPreview, setIsPreview] = useState(false)
  const [saveState, setSaveState] = useState<'saved' | 'saving'>('saved')
  const [deleteArmed, setDeleteArmed] = useState(false)
  const [isImporting, setIsImporting] = useState(false)
  const [isExporting, setIsExporting] = useState(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const notesRef = useRef(notes)
  const selectedIdRef = useRef(selectedId)
  const draftRef = useRef(draft)
  const commitRef = useRef<() => void>(() => {})

  notesRef.current = notes
  selectedIdRef.current = selectedId
  draftRef.current = draft

  const sortedNotes = useMemo(() => {
    return [...notes].sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1
      return (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt)
    })
  }, [notes])

  const filteredNotes = useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!query) return sortedNotes
    return sortedNotes.filter((note) => {
      return (
        note.title.toLowerCase().includes(query) ||
        note.body.toLowerCase().includes(query) ||
        note.tags.some((tag) => tag.toLowerCase().includes(query))
      )
    })
  }, [search, sortedNotes])

  const selectedNote = notes.find((note) => note.id === selectedId) || null

  // Keep a valid selection when notes are imported, synced, or deleted.
  useEffect(() => {
    if (notes.length === 0) {
      if (selectedId) setSelectedId('')
      return
    }
    if (!notes.some((note) => note.id === selectedId)) {
      setSelectedId(sortedNotes[0]?.id || notes[0].id)
    }
  }, [notes, selectedId, sortedNotes])

  // Load the editor draft only when the selected note changes, so remote
  // updates and autosave stamps cannot overwrite what is being typed.
  useEffect(() => {
    const note = notesRef.current.find((entry) => entry.id === selectedId)
    if (!note) {
      setDraft(null)
      return
    }
    setDraft({
      title: note.title,
      body: note.body,
      tagsText: note.tags.join(', '),
      pinned: Boolean(note.pinned)
    })
    setDeleteArmed(false)
    setSaveState('saved')
  }, [selectedId])

  const commitDraft = useCallback(() => {
    const note = notesRef.current.find((entry) => entry.id === selectedIdRef.current)
    const currentDraft = draftRef.current
    if (!note || !currentDraft) return

    const title = currentDraft.title.trim() || 'Untitled note'
    const tags = parseTagsText(currentDraft.tagsText)
    const unchanged =
      note.title === title &&
      note.body === currentDraft.body &&
      sameTags(note.tags, tags) &&
      Boolean(note.pinned) === currentDraft.pinned

    if (unchanged) {
      setSaveState('saved')
      return
    }

    onUpdateNote({
      ...note,
      title,
      body: currentDraft.body,
      tags,
      pinned: currentDraft.pinned,
      updatedAt: Date.now()
    })
    setSaveState('saved')
  }, [onUpdateNote])

  // Debounced autosave. Identical drafts resolve to a no-op in commitDraft.
  // commitRef keeps timer resets from parent re-renders (timers tick often).
  commitRef.current = commitDraft
  useEffect(() => {
    if (!draft || !selectedId) return
    setSaveState('saving')
    const timer = window.setTimeout(() => commitRef.current(), 900)
    return () => window.clearTimeout(timer)
  }, [draft, selectedId])

  const updateDraft = (patch: Partial<NoteDraft>) => {
    setDraft((previous) => (previous ? { ...previous, ...patch } : previous))
  }

  const selectNote = (id: string) => {
    if (id === selectedId) return
    commitDraft()
    setSelectedId(id)
  }

  const handleCreate = () => {
    commitDraft()
    const note = onCreateNote()
    setSelectedId(note.id)
    setDraft({
      title: note.title,
      body: note.body,
      tagsText: note.tags.join(', '),
      pinned: Boolean(note.pinned)
    })
    setIsPreview(false)
    setDeleteArmed(false)
  }

  const handleDelete = () => {
    if (!selectedNote) return
    if (!deleteArmed) {
      setDeleteArmed(true)
      return
    }
    onDeleteNote(selectedNote.id)
    setDeleteArmed(false)
  }

  const handleExportNote = async () => {
    if (!selectedNote) return
    commitDraft()
    const exportNote: NoteItem =
      draft && selectedNote.id === selectedId
        ? {
            ...selectedNote,
            title: draft.title.trim() || 'Untitled note',
            body: draft.body,
            tags: parseTagsText(draft.tagsText),
            pinned: draft.pinned,
            updatedAt: Date.now()
          }
        : selectedNote
    const content = noteToMarkdown(exportNote)
    if (window.api?.saveTextFile) {
      const saved = await window.api.saveTextFile(noteFileName(exportNote), content)
      if (saved) onShowNotice(`Saved ${saved}`, 'success')
      return
    }
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = noteFileName(exportNote)
    anchor.click()
    URL.revokeObjectURL(url)
    onShowNotice('Markdown file downloaded.', 'success')
  }

  const handleExportAll = async () => {
    if (notes.length === 0) return
    commitDraft()
    setIsExporting(true)
    try {
      const files = notes.map((note) => {
        const exportNote: NoteItem =
          draft && note.id === selectedId
            ? {
                ...note,
                title: draft.title.trim() || 'Untitled note',
                body: draft.body,
                tags: parseTagsText(draft.tagsText),
                pinned: draft.pinned,
                updatedAt: Date.now()
              }
            : note
        return {
          filename: noteFileName(exportNote),
          content: noteToMarkdown(exportNote)
        }
      })
      if (window.api?.exportNotesFolder) {
        const target = await window.api.exportNotesFolder(files)
        if (target) {
          onShowNotice(`Exported ${files.length} notes to ${target}`, 'success')
        }
        return
      }
      onShowNotice(
        'Folder export needs the desktop build. Exporting the open note instead.',
        'info'
      )
      await handleExportNote()
    } finally {
      setIsExporting(false)
    }
  }

  const importFiles = (files: Array<{ name: string; content: string; modified?: number }>) => {
    if (files.length === 0) return
    const imported = files.map((file) =>
      markdownToNote(file.name, file.content, file.modified || Date.now())
    )
    const result = onImportNotes(imported)
    onShowNotice(
      `Imported ${result.added} new and ${result.updated} updated notes` +
        (result.skipped > 0 ? ` (${result.skipped} unchanged).` : '.'),
      'success'
    )
  }

  const handleImport = async () => {
    setIsImporting(true)
    try {
      if (window.api?.importNotesFolder) {
        const files = await window.api.importNotesFolder()
        if (files && files.length > 0) {
          importFiles(files)
        }
        return
      }
      fileInputRef.current?.click()
    } finally {
      setIsImporting(false)
    }
  }

  const handleFileInput = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || [])
    event.target.value = ''
    if (files.length === 0) return

    const loaded: Array<{ name: string; content: string; modified: number }> = []
    for (const file of files.slice(0, 200)) {
      if (file.size > 1_000_000) continue
      loaded.push({
        name: file.name,
        content: await file.text(),
        modified: file.lastModified || Date.now()
      })
    }
    importFiles(loaded)
  }

  const wordCount = draft
    ? draft.body.trim().split(/\s+/).filter(Boolean).length
    : 0

  return (
    <div className="notes-studio">
      <input
        ref={fileInputRef}
        type="file"
        accept=".md,.markdown,.txt,text/markdown,text/plain"
        multiple
        hidden
        onChange={(event) => void handleFileInput(event)}
      />

      <aside className="notes-list-panel">
        <header className="notes-list-head">
          <div>
            <h1 className="notes-title">Notes</h1>
            <p className="notes-subtitle">Markdown, stored locally and synced to your devices.</p>
          </div>
          <button type="button" className="notes-new-btn" onClick={handleCreate}>
            <PlusIcon size={14} />
            <span>New</span>
          </button>
        </header>

        <div className="notes-search-box">
          <SearchIcon size={14} color="var(--text-muted)" />
          <input
            type="search"
            value={search}
            placeholder="Search notes and tags"
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>

        <div className="notes-io-row">
          <button
            type="button"
            className="notes-io-btn"
            onClick={() => void handleImport()}
            disabled={isImporting}
            title="Import Markdown files from a folder"
          >
            <UploadIcon size={13} />
            <span>{isImporting ? 'Importing...' : 'Import'}</span>
          </button>
          <button
            type="button"
            className="notes-io-btn"
            onClick={() => void handleExportAll()}
            disabled={isExporting || notes.length === 0}
            title="Export every note as Markdown"
          >
            <DownloadIcon size={13} />
            <span>{isExporting ? 'Exporting...' : 'Export all'}</span>
          </button>
        </div>

        <div className="notes-list-scroll">
          {filteredNotes.length === 0 ? (
            <div className="notes-list-empty">
              <NoteIcon size={22} color="var(--text-muted)" />
              <p>{notes.length === 0 ? 'No notes yet.' : 'No notes match that search.'}</p>
            </div>
          ) : (
            filteredNotes.map((note) => (
              <button
                key={note.id}
                type="button"
                className={`notes-list-row ${note.id === selectedId ? 'active' : ''}`}
                onClick={() => selectNote(note.id)}
              >
                <span className="notes-row-top">
                  <span className="notes-row-title">
                    {note.pinned && <span className="notes-pin-mark">Pinned</span>}
                    {note.title || 'Untitled note'}
                  </span>
                  <span className="notes-row-date">
                    {formatNoteDate(note.updatedAt || note.createdAt)}
                  </span>
                </span>
                <span className="notes-row-excerpt">
                  {note.body.replace(/\s+/g, ' ').trim().slice(0, 110) || 'Empty note'}
                </span>
                {note.tags.length > 0 && (
                  <span className="notes-row-tags">
                    {note.tags.slice(0, 4).map((tag) => (
                      <span key={tag} className="notes-tag">
                        {tag}
                      </span>
                    ))}
                  </span>
                )}
              </button>
            ))
          )}
        </div>
      </aside>

      <section className="notes-editor-panel">
        {!selectedNote || !draft ? (
          <div className="notes-editor-empty">
            <NoteIcon size={30} color="var(--text-muted)" />
            <h2>Select a note</h2>
            <p>Write in Markdown, tag it, and export it to an Obsidian vault whenever you want.</p>
            <button type="button" className="notes-new-btn" onClick={handleCreate}>
              <PlusIcon size={14} />
              <span>New note</span>
            </button>
          </div>
        ) : (
          <>
            <div className="notes-editor-toolbar">
              <input
                className="notes-title-input"
                value={draft.title}
                maxLength={300}
                placeholder="Untitled note"
                onChange={(event) => updateDraft({ title: event.target.value })}
                onBlur={commitDraft}
              />

              <div className="notes-toolbar-actions">
                <button
                  type="button"
                  className={`notes-tool-btn ${isPreview ? 'active' : ''}`}
                  onClick={() => {
                    commitDraft()
                    setIsPreview((value) => !value)
                  }}
                >
                  {isPreview ? 'Write' : 'Preview'}
                </button>
                <button
                  type="button"
                  className={`notes-tool-btn ${draft.pinned ? 'active' : ''}`}
                  onClick={() => updateDraft({ pinned: !draft.pinned })}
                  title={draft.pinned ? 'Unpin note' : 'Pin note'}
                >
                  {draft.pinned ? 'Pinned' : 'Pin'}
                </button>
                <button
                  type="button"
                  className="notes-tool-btn"
                  onClick={() => void handleExportNote()}
                  title="Export this note as Markdown"
                >
                  <DownloadIcon size={13} />
                </button>
                <button
                  type="button"
                  className={`notes-tool-btn danger ${deleteArmed ? 'armed' : ''}`}
                  onClick={handleDelete}
                  title={deleteArmed ? 'Click again to delete' : 'Delete note'}
                >
                  {deleteArmed ? <CheckIcon size={13} /> : <TrashIcon size={13} />}
                  {deleteArmed ? <span>Confirm</span> : null}
                </button>
              </div>
            </div>

            <div className="notes-meta-row">
              <label className="notes-tags-field">
                <span>Tags</span>
                <input
                  value={draft.tagsText}
                  maxLength={400}
                  placeholder="study, ideas, reading"
                  onChange={(event) => updateDraft({ tagsText: event.target.value })}
                  onBlur={commitDraft}
                />
              </label>
              <span className="notes-save-state">
                {saveState === 'saving' ? 'Saving...' : 'Saved'}
              </span>
            </div>

            {isPreview ? (
              <div className="notes-preview-scroll">
                <MarkdownPreview content={draft.body} />
              </div>
            ) : (
              <textarea
                className="notes-body-input"
                value={draft.body}
                maxLength={50_000}
                placeholder="Start writing. Markdown headings, lists, quotes, links, and code fences are supported."
                spellCheck
                onChange={(event) => updateDraft({ body: event.target.value })}
                onBlur={commitDraft}
              />
            )}

            <footer className="notes-editor-foot">
              <span>{wordCount} words</span>
              <span>
                Created {formatNoteDate(selectedNote.createdAt)}
                {selectedNote.updatedAt
                  ? ` · Updated ${formatNoteDate(selectedNote.updatedAt)}`
                  : ''}
              </span>
            </footer>
          </>
        )}
      </section>
    </div>
  )
}
