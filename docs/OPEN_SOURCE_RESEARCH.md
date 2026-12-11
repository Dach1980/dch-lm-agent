# Open-source alternatives — preliminary research (2026-12-11)

Do not replace the existing DCH LM Agent code or choose an upstream without a technical acceptance test.

| Candidate | License reported upstream | Main relevance |
|---|---|---|
| https://github.com/aaif-goose/goose | Apache-2.0 | Desktop, CLI, LM Studio provider, ACP, MCP |
| https://github.com/openai/codex | Apache-2.0 | App Server, local LM Studio via Responses API |
| https://github.com/samhu1/openagent | MIT | Electron/React, terminal, Git, MCP; LM Studio needs verification |
| https://github.com/LM-Client/client-universal | MIT | Electron and LM Studio, attachments, MCP |
| https://github.com/CherryHQ/cherry-studio | AGPL-3.0 | Desktop UI, agents, workspace, MCP |
| https://github.com/janhq/jan | Apache-2.0 | Local chat, MCP |
| https://github.com/Mintplex-Labs/anything-llm | Verify component licenses | RAG, workspaces, local models |

Sources:
- https://github.com/lmstudio-ai/docs/blob/main/4_integrations/codex.mdx
- https://github.com/openai/codex/discussions/16538
- https://github.com/aaif-goose/goose/blob/main/documentation/docs/getting-started/providers.md
- https://goose-docs.ai/docs/guides/managing-tools/goose-permissions/
- https://github.com/github/github-mcp-server

## Proposed evaluation gate
1. Pin versions/commits; audit licenses and dependencies.
2. Compare native DCH, Codex App Server and Goose ACP against the same local LM Studio model, including Qwen 3.5 9B.
3. Test streaming, tool calling, invalid JSON, context pressure, cancellation, denied tool calls, injection, disabled network/cloud fallback, and Windows process lifecycle.
4. Verify permission enforcement: Goose autonomous mode is unsuitable by default; no blanket approvals for destructive operations.
5. Compare latency, context usage, RAM and successful task completion. Verify official GitHub MCP read-only first.
6. Select adapter vs upstream fork only after results. Preserve DCH UI, Windows integration and user-owned data.
7. No runtime acceptance has been done in this research; no application code modified.
