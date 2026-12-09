import { createElement, type ReactNode } from 'react'

/**
 * Small, safe Markdown preview.
 *
 * It renders a useful subset of Markdown as React elements. Raw HTML is never
 * interpreted, and links are limited to http/https, so note text cannot inject
 * markup or script into the workspace.
 */

function renderInline(text: string, keyBase: string): ReactNode[] {
  const nodes: ReactNode[] = []
  const pattern =
    /(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(\*[^*\n]+\*)|(\[[^\]\n]+\]\(https?:\/\/[^)\s]+\))/g
  let lastIndex = 0
  let match: RegExpExecArray | null
  let tokenIndex = 0

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index))
    }

    const token = match[0]
    const key = `${keyBase}-${tokenIndex}`
    tokenIndex += 1

    if (token.startsWith('`')) {
      nodes.push(<code key={key}>{token.slice(1, -1)}</code>)
    } else if (token.startsWith('**')) {
      nodes.push(<strong key={key}>{renderInline(token.slice(2, -2), key)}</strong>)
    } else if (token.startsWith('*')) {
      nodes.push(<em key={key}>{renderInline(token.slice(1, -1), key)}</em>)
    } else {
      const link = token.match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/)
      if (link) {
        nodes.push(
          <a key={key} href={link[2]} target="_blank" rel="noreferrer noopener">
            {link[1]}
          </a>
        )
      } else {
        nodes.push(token)
      }
    }

    lastIndex = match.index + token.length
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex))
  }

  return nodes
}

function isBlockStart(line: string): boolean {
  return (
    /^\s*#{1,6}\s+/.test(line) ||
    /^\s*```/.test(line) ||
    /^\s*>\s?/.test(line) ||
    /^\s*([-*+]|\d+\.)\s+/.test(line) ||
    /^\s*(---|\*\*\*|___)\s*$/.test(line)
  )
}

export function MarkdownPreview({ content }: { content: string }) {
  const lines = content.replace(/\r\n/g, '\n').split('\n')
  const blocks: ReactNode[] = []
  let index = 0

  while (index < lines.length) {
    const line = lines[index]

    if (!line.trim()) {
      index += 1
      continue
    }

    const fence = line.match(/^\s*```/)
    if (fence) {
      const code: string[] = []
      index += 1
      while (index < lines.length && !/^\s*```/.test(lines[index])) {
        code.push(lines[index])
        index += 1
      }
      if (index < lines.length) index += 1
      blocks.push(
        <pre key={`code-${index}`}>
          <code>{code.join('\n')}</code>
        </pre>
      )
      continue
    }

    const heading = line.match(/^(#{1,6})\s+(.*)$/)
    if (heading) {
      const level = Math.min(6, heading[1].length)
      blocks.push(
        createElement(
          `h${level}`,
          { key: `heading-${index}` },
          renderInline(heading[2], `heading-${index}`)
        )
      )
      index += 1
      continue
    }

    if (/^\s*(---|\*\*\*|___)\s*$/.test(line)) {
      blocks.push(<hr key={`rule-${index}`} />)
      index += 1
      continue
    }

    if (/^\s*>\s?/.test(line)) {
      const quote: string[] = []
      while (index < lines.length && /^\s*>\s?/.test(lines[index])) {
        quote.push(lines[index].replace(/^\s*>\s?/, ''))
        index += 1
      }
      blocks.push(
        <blockquote key={`quote-${index}`}>
          {quote.map((entry, entryIndex) => (
            <p key={entryIndex}>{renderInline(entry, `quote-${index}-${entryIndex}`)}</p>
          ))}
        </blockquote>
      )
      continue
    }

    const listMatch = line.match(/^\s*([-*+]|\d+\.)\s+(.*)$/)
    if (listMatch) {
      const ordered = /\d+\./.test(listMatch[1])
      const items: Array<{ text: string; checked: boolean | null }> = []

      while (index < lines.length) {
        const itemMatch = lines[index].match(/^\s*([-*+]|\d+\.)\s+(.*)$/)
        if (!itemMatch) break
        if (/\d+\./.test(itemMatch[1]) !== ordered) break
        const rawText = itemMatch[2]
        const checkbox = rawText.match(/^\[([ xX])\]\s+(.*)$/)
        items.push({
          text: checkbox ? checkbox[2] : rawText,
          checked: checkbox ? checkbox[1].toLowerCase() === 'x' : null
        })
        index += 1
      }

      const children = items.map((item, itemIndex) => (
        <li key={itemIndex}>
          {item.checked !== null && (
            <input type="checkbox" checked={item.checked} readOnly tabIndex={-1} />
          )}
          <span>{renderInline(item.text, `list-${index}-${itemIndex}`)}</span>
        </li>
      ))

      blocks.push(
        ordered ? (
          <ol key={`list-${index}`}>{children}</ol>
        ) : (
          <ul key={`list-${index}`}>{children}</ul>
        )
      )
      continue
    }

    const paragraph: string[] = []
    while (index < lines.length && lines[index].trim() && !isBlockStart(lines[index])) {
      paragraph.push(lines[index])
      index += 1
    }
    if (paragraph.length === 0) {
      // Safety valve for an unrecognised block start.
      paragraph.push(lines[index] || '')
      index += 1
    }
    blocks.push(
      <p key={`paragraph-${index}`}>
        {paragraph.map((entry, entryIndex) => (
          <span key={entryIndex}>
            {entryIndex > 0 && <br />}
            {renderInline(entry, `paragraph-${index}-${entryIndex}`)}
          </span>
        ))}
      </p>
    )
  }

  if (blocks.length === 0) {
    return <div className="markdown-preview markdown-preview-empty">Nothing written yet.</div>
  }

  return <div className="markdown-preview">{blocks}</div>
}
