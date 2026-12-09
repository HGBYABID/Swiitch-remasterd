import type { NoteItem } from '../types'

/**
 * Markdown + YAML frontmatter bridge for Obsidian-style notes.
 *
 * Import is deliberately a small parser, not a full YAML implementation. It
 * only reads the scalar keys Switch writes, caps every field, and never turns
 * note text into HTML. Anything unrecognised stays in the note body.
 */

const MAX_TITLE = 300
const MAX_BODY = 50_000
const MAX_TAGS = 30
const MAX_TAG_LENGTH = 60
const MAX_ID_LENGTH = 120

export interface NoteExportFile {
  filename: string
  content: string
}

function sanitizeText(value: string, maxLength: number): string {
  return value
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .slice(0, maxLength)
}

export function sanitizeNoteTitle(value: string): string {
  return sanitizeText(value, MAX_TITLE)
    .replace(/[<>:"/\\|?*]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[.\s]+|[.\s]+$/g, '')
}

export function noteFileName(note: NoteItem): string {
  const base = sanitizeNoteTitle(note.title) || 'Untitled note'
  return `${base}.md`
}

export function sanitizeNoteTags(tags: unknown): string[] {
  if (!Array.isArray(tags)) return []
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of tags) {
    if (typeof raw !== 'string') continue
    const tag = sanitizeText(raw, MAX_TAG_LENGTH)
      .trim()
      .replace(/^#+/, '')
      .replace(/\s+/g, '-')
      .replace(/^-+|-+$/g, '')
    if (!tag) continue
    const key = tag.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(tag)
    if (out.length >= MAX_TAGS) break
  }
  return out
}

function yamlString(value: string): string {
  return JSON.stringify(value)
}

export function noteToMarkdown(note: NoteItem): string {
  const updatedAt = note.updatedAt || note.createdAt
  const frontmatter = [
    '---',
    `title: ${yamlString(sanitizeNoteTitle(note.title) || 'Untitled note')}`,
    `created: ${new Date(note.createdAt).toISOString()}`,
    `updated: ${new Date(updatedAt).toISOString()}`,
    `tags: [${sanitizeNoteTags(note.tags).map(yamlString).join(', ')}]`,
    `pinned: ${note.pinned ? 'true' : 'false'}`,
    `switch_id: ${yamlString(note.id)}`,
    '---',
    ''
  ].join('\n')

  const body = sanitizeText(note.body.replace(/\r\n/g, '\n'), MAX_BODY).replace(/\s+$/, '')
  return `${frontmatter}${body ? `${body}\n` : ''}`
}

interface Frontmatter {
  meta: Record<string, string>
  body: string
}

function unquote(value: string): string {
  const trimmed = value.trim()
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    if (trimmed.startsWith('"')) {
      try {
        const parsed = JSON.parse(trimmed)
        return typeof parsed === 'string' ? parsed : trimmed.slice(1, -1)
      } catch {
        return trimmed.slice(1, -1)
      }
    }
    return trimmed.slice(1, -1).replace(/''/g, "'")
  }
  return trimmed
}

function parseInlineTags(value: string): string[] {
  const trimmed = value.trim()
  if (!trimmed.startsWith('[') || !trimmed.endsWith(']')) return []
  const inner = trimmed.slice(1, -1)
  if (!inner.trim()) return []

  const tags: string[] = []
  let current = ''
  let quote: '"' | "'" | null = null
  for (const char of inner) {
    if (quote) {
      if (char === quote) quote = null
      else current += char
      continue
    }
    if (char === '"' || char === "'") {
      quote = char
      continue
    }
    if (char === ',') {
      tags.push(current.trim())
      current = ''
      continue
    }
    current += char
  }
  tags.push(current.trim())
  return tags
}

function splitFrontmatter(content: string): Frontmatter {
  const normalized = content.replace(/\r\n/g, '\n')
  if (!normalized.startsWith('---\n')) {
    return { meta: {}, body: normalized }
  }

  const end = normalized.indexOf('\n---', 4)
  if (end === -1) {
    return { meta: {}, body: normalized }
  }

  const rawMeta = normalized.slice(4, end)
  let body = normalized.slice(end + 4)
  if (body.startsWith('\n')) body = body.slice(1)

  const meta: Record<string, string> = {}
  let listKey: string | null = null
  const listValues: Record<string, string[]> = {}

  for (const rawLine of rawMeta.split('\n')) {
    const line = rawLine.replace(/\s+$/, '')
    if (!line.trim()) continue

    const listItem = line.match(/^\s*-\s+(.+)$/)
    if (listItem && listKey) {
      listValues[listKey] = listValues[listKey] || []
      listValues[listKey].push(unquote(listItem[1]))
      continue
    }

    const pair = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/)
    if (!pair) continue
    const key = pair[1].toLowerCase()
    const value = pair[2].trim()
    meta[key] = unquote(value)
    listKey = value ? null : key
  }

  for (const [key, values] of Object.entries(listValues)) {
    if (!meta[key]) meta[key] = values.join(',')
  }

  return { meta, body }
}

function stableHash(value: string): string {
  let hash = 0x811c9dc5
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

function validId(value: string): boolean {
  return /^[A-Za-z0-9_-]{3,120}$/.test(value)
}

function parseDate(value: string | undefined): number | null {
  if (!value) return null
  const parsed = Date.parse(value)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null
}

export function markdownToNote(
  fileName: string,
  content: string,
  fallbackModified = Date.now()
): NoteItem {
  const { meta, body } = splitFrontmatter(content)
  const fileTitle = fileName.replace(/\.(md|markdown|txt)$/i, '')

  let title = sanitizeNoteTitle(meta.title || '')
  let noteBody = body

  if (!title) {
    const heading = noteBody.match(/^\s*#\s+(.+)$/m)
    if (heading) {
      title = sanitizeNoteTitle(heading[1])
      noteBody = noteBody.replace(/^\s*#\s+.+\n?/, '')
    }
  }
  if (!title) title = sanitizeNoteTitle(fileTitle) || 'Untitled note'

  const tagsValue = meta.tags || ''
  const tags = tagsValue.startsWith('[')
    ? parseInlineTags(tagsValue)
    : tagsValue
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean)

  const createdAt = parseDate(meta.created) ?? fallbackModified
  const updatedAt = parseDate(meta.updated) ?? fallbackModified
  const idValue = meta.switch_id || ''
  const id = validId(idValue)
    ? idValue.slice(0, MAX_ID_LENGTH)
    : `note_import_${stableHash(`${fileName}\n${content}`)}`

  return {
    id,
    title,
    body: sanitizeText(noteBody, MAX_BODY)
      .replace(/^\n+/, '')
      .replace(/\n+$/, ''),
    tags: sanitizeNoteTags(tags),
    pinned: meta.pinned === 'true',
    createdAt,
    updatedAt: Math.max(updatedAt, createdAt),
    deletedAt: null
  }
}

export function mergeImportedNotes(
  existing: NoteItem[],
  imported: NoteItem[]
): { notes: NoteItem[]; added: number; updated: number; skipped: number } {
  const byId = new Map(existing.map((note) => [note.id, note]))
  let added = 0
  let updated = 0
  let skipped = 0

  for (const incoming of imported) {
    const current = byId.get(incoming.id)
    if (!current) {
      byId.set(incoming.id, incoming)
      added += 1
      continue
    }

    // Obsidian does not rewrite the `updated` frontmatter key when a file is
    // edited, so compare content before trusting timestamps. An explicit
    // import that changes title, body, tags, or pin wins and gets a fresh
    // stamp so the edit reaches other devices.
    const sameContent =
      incoming.title === current.title &&
      incoming.body.replace(/\s+$/, '') === current.body.replace(/\s+$/, '') &&
      incoming.pinned === current.pinned &&
      incoming.tags.length === current.tags.length &&
      incoming.tags.every((tag, index) => tag === current.tags[index])

    if (sameContent) {
      skipped += 1
      continue
    }

    byId.set(incoming.id, {
      ...incoming,
      createdAt: Math.min(current.createdAt, incoming.createdAt),
      updatedAt: Math.max(
        incoming.updatedAt || 0,
        current.updatedAt || 0,
        Date.now()
      )
    })
    updated += 1
  }

  return {
    notes: Array.from(byId.values()).sort(
      (a, b) => (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt)
    ),
    added,
    updated,
    skipped
  }
}
