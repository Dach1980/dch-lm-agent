# Research Agent — checkpoint and upgrade roadmap (2026-12-11)

## Baseline
2.3.3 preview: Electron/TypeScript, LM Studio OpenAI-compatible streaming, native tools, Bash/PowerShell, local files, Markdown/charts, GitHub /task and approved reports, JSONL audit. 78 automated tests reported for existing build. TEST-11 and TEST-13 PASS; TEST-12 historical PARTIAL; TEST-12B fresh audit PASS. Native tool calling preferred. BIONIC-11A/11B completed with limitations; runtime CAD tools, RAG, database, dataset tests not yet verified. PEA working tree has 45 reported changes: never reset or overwrite.

## P0 — evidence and reproducibility
- [ ] Structured shell result (exit code, status, stdout/stderr, truncation, duration); maintain backwards-compatible renderer.
- [ ] Bounded evidence artifacts and paged reading, explicit truncation; local-only default, no secrets in reports.
- [ ] Deterministic audit summary and task lifecycle; distinguish observed PASS from model interpretation.
- [ ] Task workspace/commit pinning, checkpoints and resumable task plan. No automatically repeated denied actions.
- [ ] Regression tests for long output, UTF-8, cancellation, missing data, publication receipts; no claim of Windows acceptance without operator run.

## P1 — research capabilities
- [ ] Read-only MCP discovery (initialize, tools/list, schemas), explicit allowlist and transport/auth verification. tools/call separate approved operation; never bypass Bionic authorization.
- [ ] Deterministic local analytics: CSV/JSON/JSONL profiling, missing values, counts, ranges, grouping, comparison, evidence identifiers; bounded inputs, no arbitrary executable expressions.
- [ ] Repository-aware search (Git tracked files, references, diffs, checkpoint); no destructive Git operations.
- [ ] Project profiles for Bionic and PEA, independent workspace and model settings; report export with pinned evidence.
- [ ] Research task queue with operator approvals, cancellation, resume and cost/time limits.

## P2 — engineering intelligence
- [ ] Local document/PDF extraction and OCR evaluation harness; digital text vs scans, tables, coordinates, Cyrillic, CER/WER with labelled ground truth.
- [ ] MCP CAD, RAG, database and dataset comparison using synthetic isolated fixtures; verify cleanup, record versions and actual timings.
- [ ] Optional local embedding/RAG, external search and model routing only after explicit configuration and evaluation; no silent cloud fallback.

## Acceptance sequence
Before Monday 2026-12-14: source-only changes, automated tests and Windows CI candidate where available; no claims of actual local LM Studio/Bionic execution. Monday: verify native calls, output/cancellation, audit and report round trip; open Bionic in user's local browser and verify auth/workspace; discover runtime transport and nine CAD schemas; approve bounded synthetic calls separately; continue RAG/database/dataset. Preserve PEA dirty worktree. Do not install or change local services remotely. Main remains untouched until candidate accepted.

## Reports
- BIONIC-11A: 7150daae398dae12ccf56b7183a04ef8e0148edf
- BIONIC-11B: 08dd700bffc03792f7fb68b40957a2d4494d0fb7
- TEST-12B: 8f0bc70ae77c5a0fc790ec418feee2ff21bdbe13
