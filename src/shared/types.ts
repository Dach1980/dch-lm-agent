export interface Settings {
  role?: string; baseUrl: string; apiKey: string; model: string; temperature: number
  mcpUrl: string; mcpAllowedTools: string; researchMode: boolean; textToolFallback: boolean; theme: string; wslDistro: string; toolsEnabled: boolean; readOnly: boolean; githubEnabled: boolean; githubPublish: boolean; githubRepo: string; githubBranch: string; autoApproveWrites: boolean; workDir: string; systemPrompt: string
}
export interface ToolCall { id: string; type: 'function'; function: { name: string; arguments: string } }
export type ReportRef={id:string,scope:string}
export type PlanCard={content:string,reportRef:ReportRef}
export interface Message { reportRef?:ReportRef; metric?: string; role: 'user' | 'assistant' | 'tool'; content: string; tool_calls?: ToolCall[]; tool_call_id?: string }
export interface Chat { sourceProject?:string; id: string; title: string; updated: number; messages: Message[] }
export type ChatMeta = Pick<Chat, 'id' | 'title' | 'updated'>
export type StreamResult = { ok: true; truncated?: boolean; metric?: string; content: string; tool_calls: ToolCall[] } | { ok: false; error: string }
export interface ShellInfo { platform: string; powershell: string | null; distros: string[] }
export interface ToolChunk { id: string; text: string }
export interface Attachment { path: string; name: string; kind: 'file' | 'dir' | 'binary' | 'missing'; text: string }
export interface Delta { id: string; type: 'content' | 'think'; text: string }
