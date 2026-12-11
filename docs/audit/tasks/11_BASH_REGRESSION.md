# TEST-11 — Bash regression
Read this task using github_read_task. If Bash is blocked, report BLOCKED; do not bypass. Only after operator explicitly switches off local read-only, request confirmation and run exactly one run_bash call with the following harmless script; no files or alternative tools.

```bash
t="DCH_AGENT_BASH_OK"
printf '%s\n' "$t"
for n in 1 2 3; do
  printf 'STEP=%s\n' "$n"
done
printf 'NESTED=%s\n' "$(printf 'OK')"
printf 'Кириллица: проверка\n'
```
Expected output: DCH_AGENT_BASH_OK, STEP=1, STEP=2, STEP=3, NESTED=OK, Кириллица: проверка, exit code 0. Record actual tool output and exit code, no fabricated evidence, no personal paths/secrets. Publish new report via github_publish_report task_id TEST-11 only with explicit operator confirmation. Do not assert publication PASS before receipt. Return only status and pinned report URL. Restore local read-only manually after test.
