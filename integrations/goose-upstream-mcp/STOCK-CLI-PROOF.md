# Stock Goose: actual provider → local STDIO integration

Linux x64, unchanged upstream Goose CLI **1.63.0** from the v1.63.0 asset `goose-x86_64-unknown-linux-gnu.tar.gz`, SHA-256 `8d193e48ebb5deb9fe8f1f151b49127d04c7cfa8d174beb9084ab0c7e7f0842e`. Upstream source pin `b36eb94b2627949b741a07834646bb6b41717061`. Node and headless Chromium from the prior STDIO proof. No DCH wrapper of the upstream agent and no patches to the official binary.

The stock CLI uses its built-in **LM Studio provider**, pointed at a test server bound to OS-assigned localhost port. The server sends OpenAI-compatible SSE chunks to the actual provider. It emits **scripted responses**, not LM Studio, Qwen, or evidence of model judgment. The exact pinned Anchors source is only operator-provided input; lesson bytes are not republished here. The only enabled extension in this isolated profile is our narrow local STDIO sidecar. Test mode is auto to run the fixture unattended; this does **not** verify native interactive approval. The stand deliberately supplies a fake local provider key and excludes inherited credentials.

| Process | Observed model requests | Actual runtime calls |
|---|---:|---|
| Fresh Goose, create | 1 auxiliary title + 3 streamed task requests | `read_lesson` → `create_lesson_draft` once, combining edits and SVG |
| Fresh Goose, refine | 1 auxiliary title + 3 streamed task requests | `lesson_draft_status` recovered the saved revision → `refine_lesson_diagram` once |
| Result | No retry, no original mutation, no publication | Text SHA unchanged between drafts, SVG SHA differs; original SHA unchanged |

Names advertised by Goose itself were `node__read_lesson`, `node__create_lesson_draft`, `node__lesson_draft_status`, and `node__refine_lesson_diagram`. The regression test treats title requests separately and rejects unknown paths, provider model names or unexpected task turns. The auxiliary title request is not part of the three task requests and must not be confused with the historical 7-request DCH limit.

```
DCH_TEST_CHROMIUM=/absolute/path/to/chromium node --import tsx integrations/goose-upstream-mcp/smoke-stock-cli.ts /path/to/stock/goose /path/to/pinned/lesson-svg-renderer.js /path/to/pinned/anchors.html
```

Private original logs for the failed live test, Windows stock Desktop and its native approvals, live Qwen, report/document/GitHub regressions and final Windows package are still outstanding. No intermediate release.

## Entrypoint, configuration and distribution checkpoint

Same Linux binary also passed using **no CLI extension override**: initialized a scratch native Goose config using `portable/prepare-profile.cjs`, booted the compiled separate sidecar from the bundled CJS through native configuration, used ordinary session storage, and executed both steps across fresh Goose processes on pinned Anchors and a synthetic lesson. The strict TS and no-shell assertions passed. Temporary fixture selected auto approval only for noninteractiveness; the produced profile settings use native `approve`. Launcher refuses a changed checksum for stock EXEs/app.asar; initialization refuses an existing profile and a mismatched renderer. Runtime vendor notices were gathered for all 13 packages identified by the bundle and Playwright runtime on the test computer.

The branch-only Windows checkpoint creates and reopens a test ZIP inside its runner; runs the stock Windows CLI using the same separate Node sidecar from that ZIP; downloads a copy of the already-public renderer read-only and rejects a digest mismatch. It tests a synthetic lesson only and does not upload a Windows delivery. A workflow file or run start is not a successful Windows or GUI test. The native UI and live local model remain separate gates.
