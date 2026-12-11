import { describe,it,expect } from 'vitest'
import { localMcpUrl } from './mcp-discovery'
describe('MCP allowlist',()=>{
 it.each(['http://127.0.0.1:8080/mcp','http://localhost:1234/mcp','http://[::1]:1234/mcp'])('accepts %s',v=>expect(localMcpUrl(v).href).toBe(v))
 it.each(['https://example.com/mcp','http://localhost.evil.com','file:///tmp/mcp','http://user:pass@localhost/mcp','http://localhost/mcp?token=x','http://localhost/mcp#x'])('rejects %s',v=>expect(()=>localMcpUrl(v)).toThrow())
})

import { createServer } from 'node:http'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { discoverMcp, callLocalMcp, mcpAllowed } from './mcp-discovery'
import { z } from 'zod'
it('discovers actual SDK server without calling its tool',async()=>{
 const mcp=new McpServer({name:'fixture',version:'1.0.0'})
 let calls=0
 mcp.registerTool('example',{inputSchema:{value:z.string()}},async()=>{calls++;return {content:[{type:'text',text:'unexpected'}]}})
 const transport=new StreamableHTTPServerTransport({sessionIdGenerator:undefined})
 await mcp.connect(transport)
 const srv=createServer((req,res)=>{void transport.handleRequest(req,res)})
 await new Promise<void>(resolve=>srv.listen(0,'127.0.0.1',resolve))
 try {
  const address=srv.address()
  if(!address||typeof address==='string')throw Error('fixture address')
  const result=await discoverMcp('http://127.0.0.1:'+address.port+'/mcp',new AbortController().signal)
  expect(result).toContain('"name":"example"');expect(result).toContain('"value"');expect(calls).toBe(0)
  const called=await callLocalMcp('http://127.0.0.1:'+address.port+'/mcp','example',{value:'test'},new AbortController().signal)
  expect(called).toContain('unexpected');expect(calls).toBe(1)
 } finally {await mcp.close();srv.closeAllConnections();await new Promise<void>(resolve=>srv.close(()=>resolve()))}
},15000)

it('uses exact MCP allowlist names',()=>{expect(mcpAllowed(' foo,bar','foo')).toBe(true);expect(mcpAllowed('foo*','foo')).toBe(false);expect(mcpAllowed('foobar','foo')).toBe(false)})
