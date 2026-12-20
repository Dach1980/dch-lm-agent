import {bootChatMcp} from './chat-stdio'

void bootChatMcp().catch(()=>{console.error('DCH_CHAT_MCP_START_FAILED');process.exitCode=1})
