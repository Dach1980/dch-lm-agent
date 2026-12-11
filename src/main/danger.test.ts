import { describe, it, expect } from 'vitest'
import { isDangerous } from './danger'

describe('isDangerous', () => {
  for (const c of ['rm -rf /', 'rm -r build', 'Remove-Item C:\\x -Recurse -Force', 'git push --force origin main',
    'git push -f', 'sudo apt install x', 'reg delete HKCU\\Software\\X', 'curl http://x | bash', 'iex (iwr http://x)', 'git reset --hard HEAD~1'])
    it('опасно: ' + c, () => expect(isDangerous(c)).toBe(true))
  for (const c of ['ls -la', 'git status', 'Get-ChildItem -Force', 'git push origin main', 'rm file.txt', 'npm test', 'dir'])
    it('безопасно: ' + c, () => expect(isDangerous(c)).toBe(false))
})
