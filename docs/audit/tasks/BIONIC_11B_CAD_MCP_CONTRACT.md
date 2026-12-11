# BIONIC-11B — CAD Craft / MCP contract discovery
Continuation of Bionic task 11, after BIONIC-11A inventory PASS. Do not repeat inventory, WASM loader, OCR, Office, Xberg /chunk or previous tests. Goal: establish exact CAD MCP transport, authorized application interface and nine tool schemas before any drawing state is created.

Use native tool calling. Ask operator for approval of one bounded read-only Bash command; temporarily disable read-only only for it. No git fetch/reset/clean, no writes, installs, services changes, kubectl exec/port-forward, secrets/config/env dumps, external network, database or inference. Use only tracked source at local HEAD (not dirty working tree). Never publish source contents or personal paths; report names, relative paths, line numbers, method/route, schema summaries and blockers only.

Run exactly:
```bash
p=/mnt/d/Projects/bionic-personal-expert-ai
export GIT_OPTIONAL_LOCKS=0
git -C "$p" rev-parse --short HEAD || exit 2
printf '=== CAD MCP TRACKED SOURCE PATHS ===\n'
git -C "$p" ls-tree -r --name-only HEAD | grep -Ei '(cad[-_]craft|mcp)' | grep -E '\.(rs|py|ts|js|md|json)$' | head -100
printf '=== DECLARED MCP CONTRACT REFERENCES ===\n'
git -C "$p" grep -n -I -E 'tools/list|tools/call|ListToolsRequest|ListToolsResult|CallToolRequest|list_tools|call_tool|StreamableHttp|streamable_http' HEAD -- 'crates/*cad*' 'crates/*mcp*' 'crates/dagger-pipeline/cad-craft-mcp-app/*' | cut -c1-260 | head -100
printf '=== CAD TOOL DECLARATIONS ===\n'
git -C "$p" grep -n -I -E '#\[tool|Tool::new|input_schema|inputSchema|tool_router|tool_handler' HEAD -- 'crates/*cad*' 'crates/*mcp*' | cut -c1-260 | head -100
```

If no matches, report BLOCKED for exact contract discovery, do not guess endpoint. If source paths identify relevant definitions, summarize known facts and exact relative files requiring follow-up inspection. Static source is CODE evidence, not runtime PASS. Do not invoke tools/list in this task: transport and authorized authenticated interface must first be confirmed, and initialization may create session state. Do not call tools/call or create rectangle. Distinguish static schema from deployed schema, note whether auth/tenant/session requirements are proven or unknown. No credentials requested. For next stage identify one concrete missing prerequisite to legitimate application-interface discovery, and any expected isolated synthetic scope for separately approved E1-B.

Publish sanitized Markdown report via github_publish_report task_id BIONIC-11B after separate approval; pinned URL only with status and brief summary. Restore local read-only.
