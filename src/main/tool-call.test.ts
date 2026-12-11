import { describe, expect, it } from 'vitest'
import { parseTextCall } from './tool-call'
describe('textual calls', () => {
  const call = '<tool_call>{"name":"read_file","arguments":{"path":"README.md"}}</tool_call>'
  it('accepts isolated allowed calls', () => expect(parseTextCall(call,['read_file'])).toHaveLength(1))
  it('rejects unknown tools', () => expect(parseTextCall(call,[])).toEqual([]))
  it('rejects quoted examples', () => expect(parseTextCall('Example: '+call,['read_file'])).toEqual([]))
  it('rejects broken JSON', () => expect(parseTextCall('<tool_call>{</tool_call>',['read_file'])).toEqual([]))
  it('rejects array arguments', () => expect(parseTextCall('<tool_call>{"name":"read_file","arguments":[]}</tool_call>',['read_file'])).toEqual([]))
})

describe('bare JSON compatibility', () => {
  const raw = '{"name":"github_read_task","arguments":{"path":"docs/audit/tasks/11_BASH_REGRESSION.md"}}'
  it('accepts the exact Qwen response', () => expect(parseTextCall(raw,['github_read_task'])[0].function.name).toBe('github_read_task'))
  it('rejects disabled tools', () => expect(parseTextCall(raw,[])).toEqual([]))
  it('rejects embedded examples', () => expect(parseTextCall('Example: '+raw,['github_read_task'])).toEqual([]))
  it('rejects fenced examples', () => expect(parseTextCall('```json\n'+raw+'\n```',['github_read_task'])).toEqual([]))
  it('rejects extra fields', () => expect(parseTextCall(raw.slice(0,-1)+',"extra":true}',['github_read_task'])).toEqual([]))
})
