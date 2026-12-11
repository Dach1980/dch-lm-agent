# MVP Windows 2.1.0 — 2026-12-11
Baseline f5e7c92; preview/windows-mvp; PR #1.
## Implemented
Native engine retained provisionally; Research Mode prompt; explicit textual tool calling with isolated allowlisted JSON; original DCH workspace header and palette; validated bar chart blocks; bounded file reads; request-only audit metadata (no arguments); duplicate active request protection. NSIS and portable x64 workflow.
## Evidence
Linux: npm run typecheck PASS; npm test 46/46 PASS (6 files); npm run build PASS. Existing local dependencies, no new dependencies. Windows artifact/GUI, real LM Studio/Qwen4, WSL and Bionic E2E NOT TESTED. GitHub workflow commit 466a594. CI runs not yet returned.
## Remaining
Main-side agent orchestration, strict IPC, safeStorage, full audit results, context management, projects, MCP, GitHub/VS Code integration, terminal sessions, diagram/checklist rendering, installer runtime/cleanup and dependency audit. Shell is not sandboxed.
## Acceptance
Download both x64 artifacts after CI, verify install/portable, connection to LM Studio, model selection, native and textual calls, file approval/deny, stop, charts, history. Then continue Bionic task 11 from current checkpoint. No production release until verification.
