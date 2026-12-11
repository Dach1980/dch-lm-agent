# 2.4.0 experimental preview — 2026-12-11

Implemented: pinned Zod 3.25.76, csv-parse 6.1.0 and MCP SDK 1.25.3. Read-only analyze_data profiles CSV/JSON/JSONL up to 2 MB, 20k records, 100 columns; SHA256 of input; numeric count/min/max/mean, missing counts. No arbitrary SQL. MCP discovery only: explicit configured loopback HTTP endpoint, operator confirmation, no redirects, timeout, no tool invocation, no credentials in URL. Existing GitHub publishing unchanged.

Linux typecheck, 93 tests, build passed on 2.4.0; includes real local SDK HTTP mock discovery, no tools called. Windows CI and real LM Studio/Bionic not verified. MCP authentication, stdio and tool invocation, DuckDB, richer charts, evidence capture, project lifecycle, Goose/Codex/RAG remain outstanding. This is a partial P0 candidate, not a completed roadmap.
