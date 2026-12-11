# Open-source reuse decision — 2026-12-11

Baseline: DCH LM Agent 2.3.3. Existing runtime dependencies: marked, DOMPurify, highlight.js; Electron/TypeScript/Vite/Vitest/electron-builder build stack. None of seven upstream agent applications is evidenced as integrated; no upstream code transfer claimed. Preserve DCH native engine and UI until comparative acceptance.

## Reuse matrix
| Source | Reuse approach | Priority | Status |
|---|---|---|---|
| https://github.com/modelcontextprotocol/typescript-sdk | Official client SDK, pinned version; stdio/HTTP discovery, schemas; policy in main | P0 | Candidate |
| https://github.com/aaif-goose/goose | ACP subprocess adapter, local LM Studio, session lifecycle | P1 | Candidate |
| https://github.com/openai/codex | App Server adapter for coding/repo tasks; LM Studio Responses compatibility gate | P1 | Candidate |
| https://github.com/samhu1/openagent | MIT donor: project/session/file/Git mechanisms, compare React dependencies | P1 | Candidate |
| https://github.com/LM-Client/client-universal | MIT donor: LM Studio model control, multimodal input and API modes | P1 | Candidate |
| https://github.com/github/github-mcp-server | Official read-only MCP subset; preserve existing approved report publishing | P1 | Candidate |
| https://github.com/Mintplex-Labs/anything-llm | Separate RAG service or concepts, verify component licenses | P2 | Candidate |
| https://github.com/CherryHQ/cherry-studio | AGPL; architecture reference, no code adoption before licensing review | P2 | Reference |
| https://github.com/janhq/jan | Model management reference; avoid duplicate LM Studio runtime | P2 | Reference |

## Libraries rather than custom implementations
Zod schema validation, Apache ECharts structured charts, Mermaid strict diagram rendering, xterm.js/node-pty terminal (Windows packaging test), TanStack Table if needed, DuckDB Node API or isolated WSL Python analytics (bounded inputs; forbid arbitrary SQL/file/network privileges), official MCP SDK. Pin versions and verify license notices, dependencies, Windows packaging before inclusion. No need to migrate renderer to React merely to use a donor.

## Implementation order
1. Baseline regression, typed tool results, evidence collection, audit and approval in main.
2. Official MCP client with operator-configured allowlist, discovery only first; mock server tests; no auth bypass. Bionic-specific runtime endpoint/credentials only verified locally.
3. Deterministic analytics and structured data visualization; test synthetic CSV/JSON, limit size, preserve source evidence.
4. Goose and Codex adapters as separate candidates. Run identical local model tasks; measure correctness, tool failures, cancellation, context/latency/RAM, permissions, no cloud fallback. Do not default to autonomous mode.
5. Selectively reuse MIT modules with provenance, exact upstream SHA and notices. Do not replace native engine or merge to main until accepted.
6. RAG comparison on labelled documents; choose mechanism for PEA after evidence.

No code changed, no new runtime tests or binary built by this audit. Current local Bionic inaccessible until operator returns. Source references: prior docs/OPEN_SOURCE_RESEARCH.md; upstream repositories above; LM Studio Codex integration https://github.com/lmstudio-ai/docs/blob/main/4_integrations/codex.mdx; Goose ACP https://github.com/aaif-goose/goose/blob/main/CUSTOM_DISTROS.md.
