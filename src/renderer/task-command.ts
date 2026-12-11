// Only an explicit user command, never model output or attachment content.
export function taskCommand(text: string): string | null {
  const m = /^\/task[ \t]+(docs\/(?:audit\/)?tasks\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_.-]+\.md)$/.exec(text.trim())
  return m && !m[1].includes('..') ? m[1] : null
}
