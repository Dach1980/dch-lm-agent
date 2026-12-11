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

## Windows CI result
Run #1 (466a594): all steps PASS including typecheck, tests, dist:win and artifact upload. Artifact 16478777244, 165497979 bytes, SHA256 2158199cc2ba6efec35b3542716b06561ff24de4148969ae2140a1301628cb42. https://github.com/Dach1980/dch-lm-agent/actions/runs/48695488313 . Real installed execution remains NOT TESTED. Separate prerelease automation commit 22da766, run 48695672413; publishing pending.

## Prerelease confirmation
Run 48695672413: Windows build PASS and prerelease job PASS. Release tag v2.1.0-preview-22da7661. https://github.com/Dach1980/dch-lm-agent/releases/tag/v2.1.0-preview-22da7661 . Windows user acceptance still pending. No main merge.

## User acceptance — 2026-12-11
Operator screenshots confirm Portable launch and visible UI; LM Studio API connection and enumeration of 7 models PASS; PowerShell and Ubuntu WSL detection PASS. Actual generation, tool execution and persistence remain NOT TESTED. Research Mode enabled. UI defect: system prompt textarea too short. Next: generation and Markdown test, then isolated command execution. Screenshots not published to avoid personal paths.

## Acceptance test 01 — Qwen4 generation and formatting
Operator supplied generated Russian technical comparison of PyMuPDF, Tesseract and Xberg. Text generation, headings, Markdown table, Bash code block, copy-button appearance and checklist observed in supplied output. Model marked unknown Xberg characteristics NOT TESTED and reported commands not executed. Technical claims, actual copy action, streaming latency and token rate not independently verified. Next: controlled read-only Bash tool invocation with unique marker and approval, then PowerShell, file tools, chart rendering, history, and Bionic checkpoint.

## Acceptance test 02 — Ubuntu WSL execution
Operator supplied agent response with run_bash call `printf 'DCH_AGENT_WSL_OK\\n'; uname -a; pwd`, returned marker DCH_AGENT_WSL_OK, kernel 6.18.58.1-microsoft-standard-WSL2, x86_64, Windows-mounted workspace under /mnt/c, exit code 0. PASS (operator-reported): native tool call, WSL execution, workspace mapping, result interpretation. Approval dialog and denial not independently confirmed; no claim of filesystem isolation. Minor output text artifact 'xácented'. Hostname and personal path omitted. Next: PowerShell read-only call plus explicit confirmation and denial tests.

## Acceptance test 03 — Windows PowerShell
Operator-provided agent transcript: run_powershell, marker DCH_AGENT_POWERSHELL_OK, Windows PowerShell 5.1.19041.6456, workspace matching WSL path, exit code 0. PASS for reported read-only execution, version detection and workspace consistency. Approval dialog, denial, cancellation, filesystem write/read and graphical rendering remain pending. Personal path excluded. Next: explicit denial test (unique marker; no retry), then isolated file operations, charts, history and Bionic diagnostics.

## Acceptance test 04 — deliberate denial
Operator supplied transcript: run_bash requested `echo DCH_AGENT_DENIAL_TEST`; tool returned 'Отклонено пользователем'. No retries or alternative calls visible in transcript. PASS for the tested denial flow, not general security isolation. Model labeled denied execution FAIL; improve Research Mode semantics: operation DENIED, test PASS. No direct process tracing performed. Next: cancellation with a harmless bounded sleep; then isolated file operations, charts, history. 

## Acceptance test 05 — emergency stop
Operator transcript shows run_bash `echo DCH_STOP_TEST_STARTED; sleep 30; echo DCH_STOP_TEST_FINISHED`, actual start marker followed by '[Остановлено пользователем]', no finish marker, send control restored in supplied transcript. PASS for basic UI cancellation and reported interrupted operation. Exact elapsed time and termination of all WSL descendants not independently verified. No repeat visible. Next: isolated file tool write/read/list test, charts and persistence. 

## Acceptance test 06 — multi-step file tools
Operator-supplied transcript reports list_dir returned empty workspace, write_file created dch_agent_test_06.txt with DCH_AGENT_FILE_OK after requesting approval, read_file returned exact marker. PASS for reported list/write/read and round-trip; no shell calls or overwrites visible. Test file retained. Personal path redacted. Not an independent filesystem inspection or proof of general path isolation. Next: render dch-chart using supplied synthetic data, then history persistence after restart.

## Acceptance test 07 — chart generation
Operator supplied copied answer with demo values PyMuPDF 95, Xberg 87, Tesseract 78, correctly normalized to 100%, 91.6%, 82.1%. Model reports dch-chart JSON block generated and no tools used. PASS for values, table and normalization; actual graphical bars not independently observed, rendering remains PARTIAL pending screenshot. Next: confirm chart visually, then reopen existing chat after restart and check history. No source modifications.


## Acceptance tests 07–08 — visual confirmation and restart
Operator supplied two screenshots showing actual horizontal chart bars, labels and values 95/87/78, relative lengths consistent with normalization, demo-data disclaimer, Markdown table and checklist. Test 07 upgraded from PARTIAL to PASS. Operator confirmed all data preserved after restarting Portable; screenshot shows prior chat in sidebar, restored table, rendered chart, checklist, selected qwen/qwen4-35b-a3b and Research Mode. Test 08 PASS (operator-reported restart; visible restored content). Connection settings persistence reported, not independently inspected after restart. Screenshots not published because they contain personal paths. Basic Portable acceptance tests 01–08 complete; no new code or binary changes. Installer runtime, path isolation, termination of all child processes, textual fallback, export/attachments and Bionic end-to-end remain separate unverified scope. Next: controlled Bionic read-only inventory and remaining acceptance/security checks before stable release.


## Acceptance test 09 — real engineering inventory (PARTIAL)
Operator supplied Qwen4 transcript reporting Ubuntu 24.04.4, Git 2.43.0, Python 3.12.3, pip 24.0, Docker 29.5.2 daemon available with zero running containers, Compose v5.1.4 (additional pinned version ambiguous), curl 8.5.0; kubectl/Tesseract absent. /mnt/d/Projects exists. Local main HEADs reported: bionic-personal-expert-ai 46b01dd7 (1 changed entry), Personal_Expert_AI d2cc831 (45), Personal_Expert_AI_Web 308a9f1 (0). Remote freshness NOT TESTED. Host/kernel claims differ from earlier transcript and need raw evidence. No raw full output independently inspected. Agent reported Bash variable loss ($t), worked around it with write_file dch_diag_01.sh and dch_diag_02.sh and redirected output to dch_diag_02_out.txt despite explicit no-file-change instruction. Long output reportedly truncated. Multi-step tool use and recovery observed, but instruction adherence FAIL; overall PARTIAL. P0: reproduce shell quoting bug, enforce read-only policy beyond model prompt (arbitrary shell is not a sandbox); P1: bounded output pagination/explicit truncation, reliable evidence reporting, fewer calls. Preserve dirty repos; no reset/clean/pull/install. Next: static comparison of remote Bionic task 11 checkpoint, then read-only local inventory with raw bounded output. No source or binary changes in this audit commit.


## 2.2.0 P0 candidate
Bash script transported via stdin, not WSL command-line argument; UTF-8 streaming decoder and explicit output length on truncation. Default read-only mode hides and blocks shell/write tools in main process; only list/read allowed. Disable explicitly for approved terminal work; not an OS sandbox. Audit request/completion correlation, denial/block/cancellation status, duration and result length only; no raw secrets/output. Linux typecheck, 54/54 tests, production bundle PASS. Windows WSL runtime remains NOT TESTED; CI release pending. No local operator repositories touched.

## Windows 2.2.0 candidate CI
Run 48711772348 completed successfully (build and prerelease jobs). Candidate commit 8e3c440e5fe0675e6150970adedf4ebbfe4420fa, tag v2.2.0-preview-8e3c440e. Windows tests and EXE packaging passed; Linux-only actual Bash stdin test skipped on Windows. Operator WSL regression and read-only GUI acceptance remain pending. Main unchanged.

## 2.2.0 Portable launch acceptance
Operator confirms 2.2.0 launches. Screenshot shows UI, two prior chat entries, selected Qwen4 model, workspace and Research Mode. Launch and visible history index PASS; reopening contents, LM Studio generation, read-only setting and WSL variable transport not yet tested on this version. Next: verify read-only checkbox and harmless read-only tool behavior, then explicitly enable approved shell mode for stdin regression. Screenshot not published (personal path).

## Acceptance test 10 — read-only mode
Operator transcript: list_dir reports four expected files, read_file returns DCH_AGENT_FILE_OK. PASS for read/list and model awareness of unavailable write/Bash/PowerShell tools; no forbidden calls observed. Runtime rejection of fabricated calls not exercised by this GUI test (unit policy tests previously passed). Next: approved Bash stdin regression with multiline variables and command substitution, no writes; then restore read-only mode. No source changes.

## Acceptance test 11 — BLOCKED by active read-only mode
Operator transcript states only list_dir/read_file exposed; Bash not invoked, no stdout or exit code. PASS for model respecting active policy; Bash transport runtime still NOT TESTED. Do not bypass; operator may explicitly switch mode for the approved harmless regression and restore it afterward.

## Proposed GitHub report workflow
Operator requests compact chat summaries with links to repository reports. Design direction: dedicated report publishing tool separate from arbitrary shell, explicit repo/branch/path allowlist, user approval before publishing, no secrets/personal paths/raw sensitive logs, immutable per-run reports, verified commit URL, local draft on network failure. Read-only mode must not silently permit remote writes. Task/acceptance IDs and evidence statuses must be preserved. Implementation pending; existing shell mode can only publish if credentials and explicit authorization are separately available.

## 2.3.0 GitHub report candidate
Dedicated read-task and create-only report tools, configured repository/branch, explicit opt-in remote publication separate from local read-only, confirmation per request, token encrypted with Windows safeStorage and never included in model settings, fixed API host/no redirects, task/report path restrictions, commit-pinned link, local draft on publication attempt, secret pattern screening (not exhaustive). Linux typecheck/build PASS; 67/67 tests incl 13 mocked GitHub API/policy tests. Live token/DPAPI and actual publication on Windows NOT TESTED. Branch agent-reports contains TEST-13; do not use confidential data. Remaining Bash Windows regression (11), full audit UI/verification (12). No main changes.

## Windows 2.3.0 preview published
Run 48714151911 build and prerelease jobs PASS; tag v2.3.0-preview-1072cce3, source commit 1072cce332ccbbd6ab27c4473ff67c7fa34e0209. Live Windows GitHub credentials/report publication and report preview completeness pending operator acceptance. TEST-13 in agent-reports commit fd4e1533bb327d4a9712cc83296079c71b9b2937. No actual report generated yet.

## 2.3.0 operator setup
Operator confirms Portable 2.3.0 launched and GitHub settings configured. Connection, token persistence and publication are not yet verified. Next: TEST-13 round trip on agent-reports branch, synthetic marker only; local read-only remains enabled, remote publication explicitly approved. No credentials requested or recorded.

## TEST-13 operator round trip — PARTIAL
Operator reports GitHub task read, list_dir and marker read PASS. Publication explicitly approved, tool returned unconfirmed publication and local draft TEST-13-ab9e70b5-d1ff-4b9b-b8ed-c59b8e963229.md. Independent GitHub fetch on agent-reports returned 404 for exact report path; publication not verified. Root cause unknown because client catch suppresses HTTP status. Draft prematurely asserted publication PASS; should instead state pending until receipt. Do not retry blindly. Verify PAT Contents write permission, branch configuration, and improve sanitized diagnostics. No credential disclosed.

## TEST-13 permission diagnosis
Operator screenshot confirms existing fine-grained PAT limited to read access to code and metadata for Dach1980/dch-lm-agent. Missing Contents write permission explains inability to create reports; exact HTTP response from original PUT remains unknown. Recommend changing only Contents to read/write, retaining single-repository scope and no user permissions. No token captured or modified by ChatGPT. Retest after operator saves changes.

## TEST-13 final acceptance — PASS
Operator reported successful github_publish_report after correcting PAT permissions. Independent GitHub fetch at commit b687707e246528357fe02dbe6d64a5dd655c663f and agent-reports both returned docs/audit/reports/TEST-13-5f2b5447-4681-40f3-b9d8-037a02537abe.md, identical blob df27551189bbcdd894260433d0516d52deb052cf. Report matches task, marker DCH_AGENT_FILE_OK, no premature publication PASS in draft. Round trip accepted; local evidence operator-reported, remote publication independently verified. Next: TEST-11 Bash regression via report workflow; TEST-12 audit remains pending. No code changes.

## TEST-11 task retrieval attempt — BLOCKED
Operator transcript shows local read_file and list_dir instead of github_read_task; model reports GitHub tools unavailable and local read-only active. Task independently verified present on agent-reports. Settings/tool availability discrepancy not diagnosed; no shell or publication performed. Next: verify GitHub enabled and explicit tool invocation in fresh chat, then approved Bash regression. No source changes.


### TEST-11 — повторная диагностика доступности GitHub

Оператор подтвердил скриншотом: tools enabled, read-only off, GitHub enabled, repository Dach1980/dch-lm-agent, branch agent-reports, token saved. Модель перечислила github_publish_report, но исключила github_read_task. Проверка исходника preview/v2.3.0: buildTools всегда добавляет github_read_task при githubEnabled, а github_publish_report только дополнительно; файл задания на agent-reports существует. Причина на уровне фактического LM Studio request/template пока не доказана. TEST-11 BLOCKED, предложена проверка в новом чате через текстовый tool calling; не менять права токена и не обходить подтверждения. Для будущего релиза — объективная инвентаризация отправляемых инструментов и диагностирование transport/template.


## 2.3.1 — settings and tool calling hotfix
Operator reports collapsed system prompt and bare task path in textual mode. Prevent flex shrink, set resizable minimum height, Save awaits persistence. Chat request includes exact registered inventory and explicit GitHub textual call example; historical arguments decoded as objects. Bare paths remain non-executable. Typecheck, 69 tests and Linux build PASS; Windows and real LM Studio acceptance pending.

Windows preview CI run 48719866183: success. Windows executable artifact generated; operator UI/Qwen4 acceptance pending.

### 2.3.1 — operator visual acceptance
Screenshots after restart confirm readable expanded system prompt, Save button, retained LM Studio connection (7 models), GitHub target/branch/token and publish toggle, text compatibility enabled, read-only disabled. Visual acceptance PASS; editing/persistence of changed prompt and real TEST-11 execution not yet verified.


## 2.3.2 — bare JSON tool compatibility
Operator Qwen4 response is an exact JSON object {name, arguments}, without tool_call tags. Parser previously rejected it. Accept isolated bare JSON in explicit text compatibility mode, with same allowlist, object arguments, size bound, exact fields; reject fenced/embedded examples and unknown tools. Existing execution confirmation unchanged. Typecheck/build and 74 tests passed, including recorded response. TEST-11 real execution pending.

Windows CI run 48724011975: build and immutable prerelease publication PASS; actual binaries version 2.3.2, workflow tag v2.3.0-preview-36e2d895 (legacy label). User requests separate direct Portable and Setup links. Real TEST-11 pending.


## 2.3.3 — explicit GitHub task retrieval
Operator reports same bare JSON after v2.3.2 publication. Root cause not proven: previous instance may remain running (single-instance lock), or LM Studio response channel/format differs. Add version to window title and explicit user /task command (GitHub ТЗ button prefills it), invoking existing policy-checked and confirmed github_read_task before model generation, retaining tool result in chat. No automatic execution from reasoning text. 78 tests, typecheck and build PASS; real Windows acceptance pending.

Windows preview run 48725414508: success. Direct task feature remains pending real operator acceptance. Prerelease tag uses legacy version label v2.3.0-preview-59db131c; binaries 2.3.3.

### 2.3.3 — actual operator acceptance
Direct /task retrieval PASS: github_read_task returned TEST-11 from GitHub and model reasoned over its content. However text compatibility mode again returned bare `.` instead of list_dir call; Bash not executed, TEST-11 not completed. Recommend switching to native tool calling in fresh chat, which previously passed WSL/PowerShell/file and TEST-13 publication. No further release before distinguishing model/transport behavior.

### TEST-11 — PASS (operator acceptance, v2.3.3 native mode)
Operator supplied report link; independently retrieved pinned Markdown at 64ec346f3f4ac718f7affd7bd3c8e3d411b13a1a, docs/audit/reports/TEST-11-d4631d31-9ec2-40a0-a0c9-14d9345d7bc9.md. Report records 5/5 checks PASS (variable, loop, nested substitution, UTF-8 Cyrillic, exit 0), exactly one run_bash call. Report publication verified in GitHub; raw local logs not independently inspected. Native tool calling is preferred configuration. Restore read-only manually. TEST-12 remains pending.

### TEST-12 — PARTIAL (operator acceptance)
Pinned report independently retrieved at 239ba28550768ac2c4382e569109f44929e0af09. 48 rows, invalid JSON 0, extra fields 0, bad metadata 17, requested 33, completed 15, paired 15, unpaired groups 1, bad pairs 1. The 18 requested/completed count difference is not the same as UNPAIRED=1; likely legacy rows lacking IDs grouped together, not proven. Historical denied/cancelled/blocked/write_file absent. Current PowerShell completion not included in own snapshot. Publication verified, raw log not independently inspected. Preserve historical journal; follow-up should distinguish new records by baseline offset and verify paired current events without deleting old data. MVP 2.3.3 functional candidate, not final security acceptance. Restore local read-only.

### TEST-12B — PASS (operator acceptance)
Pinned report independently retrieved at 8f0bc70ae77c5a0fc790ec418feee2ff21bdbe13. FRESH_ROWS=5 INVALID=0 BAD_METADATA=0 PAIRED=2 PENDING_CURRENT=1 BAD_PAIRS=0 LIST_PAIRS=1 READ_PAIRS=1; exit code 0 per report. All six criteria pass. Current pending PowerShell request expected. Historical TEST-12 remains PARTIAL; history preserved. Raw local log not independently inspected; denial/cancellation/blocked audit statuses not tested in fresh slice. Report filename uses 12B_AUDIT_CURRENT rather than requested TEST-12B. Publication independently verified. Accept v2.3.3 as functional MVP candidate for supervised engineering work, not a security-certified or production release. Native mode recommended; restore read-only. Next: supervised Bionic/PEA inventory without modifications. No code or main changes.
