// Небольшой безопасный Markdown → HTML для текстов уроков. Весь пользовательский текст экранируется,
// ссылки только http(s), mailto и относительные. Поддержка: заголовки, абзацы, списки, цитаты,
// выноски (> [!tip] / [!warn] / [!note]), код, таблицы, жирный/курсив, ссылки, изображения, разделитель.

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const safeUrl = (u: string) => (/^(https?:\/\/|mailto:|\/(?!\/)|#)/i.test(u.trim()) ? u.trim() : '#')

function inline(src: string): string {
  const codes: string[] = []
  let s = src.replace(/`([^`]+)`/g, (_, c) => `\u0000${codes.push(esc(c)) - 1}\u0000`)
  s = esc(s)
  s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt, url) => `<img src="${esc(safeUrl(url))}" alt="${alt}" loading="lazy">`)
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, url) => {
    const u = safeUrl(url.replace(/&amp;/g, '&'))
    const ext = /^https?:/i.test(u)
    return `<a href="${esc(u)}"${ext ? ' target="_blank" rel="noopener noreferrer"' : ''}>${t}</a>`
  })
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>')
  s = s.replace(/~~([^~]+)~~/g, '<del>$1</del>')
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[Number(i)]}</code>`)
}

const CALLOUT: Record<string, string> = { tip: 'Совет', warn: 'Важно', note: 'Заметка', task: 'Задание' }

export function renderMarkdown(md: string): string {
  const lines = md.replace(/\r\n?/g, '\n').split('\n')
  const out: string[] = []
  let i = 0
  const para: string[] = []
  const flush = () => {
    if (para.length) out.push(`<p>${inline(para.join(' '))}</p>`)
    para.length = 0
  }
  while (i < lines.length) {
    const line = lines[i]!
    if (!line.trim()) {
      flush()
      i++
      continue
    }
    if (line.startsWith('```')) {
      flush()
      const buf: string[] = []
      i++
      while (i < lines.length && !lines[i]!.startsWith('```')) buf.push(lines[i++]!)
      i++
      out.push(`<pre><code>${esc(buf.join('\n'))}</code></pre>`)
      continue
    }
    const h = /^(#{1,4})\s+(.*)$/.exec(line)
    if (h) {
      flush()
      const lvl = Math.min(4, h[1]!.length + 1)
      out.push(`<h${lvl}>${inline(h[2]!)}</h${lvl}>`)
      i++
      continue
    }
    if (/^(-{3,}|\*{3,})$/.test(line.trim())) {
      flush()
      out.push('<hr>')
      i++
      continue
    }
    if (line.startsWith('>')) {
      flush()
      const buf: string[] = []
      while (i < lines.length && lines[i]!.startsWith('>')) buf.push(lines[i++]!.replace(/^>\s?/, ''))
      const m = /^\[!(\w+)\]\s*(.*)$/.exec(buf[0] ?? '')
      if (m && CALLOUT[m[1]!.toLowerCase()]) {
        const kind = m[1]!.toLowerCase()
        const title = m[2] || CALLOUT[kind]
        out.push(`<div class="callout callout-${kind}"><b>${inline(title!)}</b>${renderMarkdown(buf.slice(1).join('\n'))}</div>`)
      } else out.push(`<blockquote>${renderMarkdown(buf.join('\n'))}</blockquote>`)
      continue
    }
    if (/^\|.*\|\s*$/.test(line) && /^\|?\s*:?-{2,}/.test(lines[i + 1] ?? '')) {
      flush()
      const row = (l: string) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim())
      const head = row(line)
      i += 2
      const body: string[][] = []
      while (i < lines.length && /^\|.*\|\s*$/.test(lines[i]!)) body.push(row(lines[i++]!))
      out.push(
        `<div class="md-table"><table><thead><tr>${head.map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${body
          .map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`)
          .join('')}</tbody></table></div>`,
      )
      continue
    }
    const li = /^(\s*)([-*]|\d+[.)])\s+(.*)$/.exec(line)
    if (li) {
      flush()
      const ordered = /\d/.test(li[2]!)
      const items: string[] = []
      while (i < lines.length) {
        const m = /^(\s*)([-*]|\d+[.)])\s+(.*)$/.exec(lines[i]!)
        if (m) {
          const task = /^\[( |x)\]\s+(.*)$/i.exec(m[3]!)
          items.push(task ? `<li class="task${task[1]!.trim() ? ' done' : ''}">${inline(task[2]!)}</li>` : `<li>${inline(m[3]!)}</li>`)
          i++
        } else if (lines[i]!.trim() && /^\s{2,}/.test(lines[i]!) && items.length) {
          items[items.length - 1] = items[items.length - 1]!.replace(/<\/li>$/, ` ${inline(lines[i]!.trim())}</li>`)
          i++
        } else break
      }
      out.push(ordered ? `<ol>${items.join('')}</ol>` : `<ul>${items.join('')}</ul>`)
      continue
    }
    para.push(line.trim())
    i++
  }
  flush()
  return out.join('\n')
}

/** Короткий текст без разметки: для превью и уведомлений. */
export function plain(md: string, max = 160): string {
  const s = md
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^>\s?\[![^\]]+\]\s*/gm, '')
    .replace(/[#>*_`|~-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return s.length > max ? s.slice(0, max - 1).trimEnd() + '…' : s
}
