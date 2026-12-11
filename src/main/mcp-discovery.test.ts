import { describe,it,expect } from 'vitest'
import { localMcpUrl } from './mcp-discovery'
describe('MCP allowlist',()=>{
 it.each(['http://127.0.0.1:8080/mcp','http://localhost:1234/mcp','http://[::1]:1234/mcp'])('accepts %s',v=>expect(localMcpUrl(v).href).toBe(v))
 it.each(['https://example.com/mcp','http://localhost.evil.com','file:///tmp/mcp','http://user:pass@localhost/mcp','http://localhost/mcp?token=x','http://localhost/mcp#x'])('rejects %s',v=>expect(()=>localMcpUrl(v)).toThrow())
})
