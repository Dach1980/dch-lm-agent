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
