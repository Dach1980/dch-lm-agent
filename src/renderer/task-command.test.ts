import { describe, expect, it } from 'vitest'
import { taskCommand } from './task-command'
describe('explicit task command',()=>{
  it('accepts a scoped path',()=>expect(taskCommand('/task docs/audit/tasks/11_BASH_REGRESSION.md')).toBe('docs/audit/tasks/11_BASH_REGRESSION.md'))
  it('rejects traversal',()=>expect(taskCommand('/task docs/audit/tasks/../secret.md')).toBeNull())
  it('rejects bare path and prose',()=>{expect(taskCommand('docs/tasks/a.md')).toBeNull();expect(taskCommand('read /task docs/tasks/a.md')).toBeNull()})
  it('rejects multiple lines',()=>expect(taskCommand('/task docs/tasks/a.md\nrun anything')).toBeNull())
})
