import { describe,expect,it } from 'vitest'
import { engineLaunch,initializeRequest,parseHandshake } from './agent-engine'
import path from 'node:path'
describe('external engine adapter',()=>{
 it('uses fixed Goose ACP arguments',()=>expect(engineLaunch('goose',path.resolve('goose')).args).toEqual(['acp']))
 it('uses fixed Codex server arguments',()=>expect(engineLaunch('codex',path.resolve('codex')).args).toEqual(['app-server']))
 it('rejects relative executable',()=>expect(()=>engineLaunch('goose','goose')).toThrow())
 it('negotiates ACP v1',()=>expect(initializeRequest('goose')).toMatchObject({jsonrpc:'2.0',method:'initialize',params:{protocolVersion:1,clientCapabilities:{}}}))
 it('negotiates Codex without experimental API',()=>expect(initializeRequest('codex')).toMatchObject({method:'initialize',params:{capabilities:{experimentalApi:false}}}))
 it('accepts response only',()=>expect(parseHandshake('{"id":1,"result":{"protocolVersion":1}}')).toEqual({protocolVersion:1}))
 it('ignores notifications',()=>expect(parseHandshake('{"method":"session/update","params":{}}')).toBeNull())
 it('rejects error',()=>expect(()=>parseHandshake('{"id":1,"error":{"code":-1}}')).toThrow())
 it('rejects malformed result',()=>expect(()=>parseHandshake('{"id":1,"result":[]}')).toThrow())
})
import fs from 'node:fs'
import os from 'node:os'
import { probeEngine } from './agent-engine'
it.skipIf(process.platform==='win32')('exchanges initialize with an actual subprocess fixture',async()=>{
 const cwd=fs.mkdtempSync(path.join(os.tmpdir(),'dch-agent-'))
 const exe=path.join(cwd,'fixture')
 try {
  fs.writeFileSync(exe,'#!/bin/sh\nread line\nprintf "%s\\n" \'{"id":1,"result":{"protocolVersion":1,"agentInfo":{"name":"fixture"}}}\'\n', {mode:0o700})
  expect(JSON.parse(await probeEngine('goose',exe,cwd,new AbortController().signal))).toMatchObject({engine:'goose',protocol:1,server:{name:'fixture'}})
 } finally {fs.rmSync(cwd,{recursive:true,force:true})}
})
