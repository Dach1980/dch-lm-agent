import { describe, expect, it } from 'vitest'
import { build, runShell, type RunOpts } from './shells'
import { isReadOnlyTool } from './tool-policy'
const opts: RunOpts = {shell:'bash', command:'t="hello world"\nprintf "%s\\n" "$t"\nprintf "%s\\n" "\$(printf nested)"', cwd:process.cwd(), distro:'', info:{platform:process.platform,powershell:null,distros:[]}, signal:new AbortController().signal,onChunk:()=>{}}
describe('P0 shell transport and policy', () => {
  it('does not pass script through Windows command line', () => {
    const [exe,args] = build({...opts,cwd:'C:\\Users\\test',info:{platform:'win32',powershell:null,distros:['Ubuntu']},distro:'Ubuntu'})
    expect(exe).toBe('wsl.exe')
    expect(args).toContain('--exec')
    expect(args).not.toContain(opts.command)
    expect(args.at(-1)).toBe('-s')
  })
  it.skipIf(process.platform === 'win32')('preserves Bash variables and nested substitutions via stdin', async () => {
    expect(await runShell(opts)).toContain('hello world\nnested')
  })
  it.each(['write_file','run_bash','run_powershell','unknown'])('blocks %s in read-only mode', name=>expect(isReadOnlyTool(name)).toBe(false))
  it.each(['list_dir','read_file'])('allows %s', name=>expect(isReadOnlyTool(name)).toBe(true))
})
it.skipIf(process.platform==='win32')('preserves true first and last chunks of long output',async()=>{
 const value=await runShell({...opts,command:"printf 'FIRST\\n'; printf '%09000d' 0; printf '\\nLAST\\n'"})
 expect(value.startsWith('FIRST')).toBe(true);expect(value).toContain('LAST');expect(value).toContain('исходная длина: 9012')
})
