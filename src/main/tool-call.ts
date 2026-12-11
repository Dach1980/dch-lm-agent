import type { ToolCall } from '../shared/types'
/** Only accept an isolated, complete textual tool call, never arbitrary embedded examples. */
export function parseTextCall(text: string, allowed: readonly string[]): ToolCall[] {
  const match = /^\s*<tool_call>\s*([\s\S]{1,20000})\s*<\/tool_call>\s*$/.exec(text)
  if (!match) return []
  try {
    const obj = JSON.parse(match[1])
    if (!obj || !allowed.includes(obj.name) || !obj.arguments || typeof obj.arguments !== 'object' || Array.isArray(obj.arguments)) return []
    return [{ id: 'text_' + Date.now(), type: 'function', function: { name: obj.name, arguments: JSON.stringify(obj.arguments) } }]
  } catch { return [] }
}
