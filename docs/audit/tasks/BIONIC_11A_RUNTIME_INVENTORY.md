# BIONIC-11A — возобновление задания 11, read-only runtime inventory
Дата 2026-12-11. DCH LM Agent 2.3.3, native Tool Calling.
Основание: Dach1980/bionic-personal-expert-ai, main, docs/audit/tasks/11_RAG_CAD_DATA_MCP_EXECUTION_2026-12-07.md; docs/audit/03_dynamic/16_RAG_CAD_DATA_MCP_EXECUTION_2026-12-07.md.
Подтверждено ранее: CAD client Node VM 1/1 PASS (не повторять); Xberg POST /chunk HTTP404 (не повторять); 138 чистых тестов ConstructDrawingAI (не повторять); Office/OCR диагностика завершена для данного этапа. Runtime CAD 9 MCP tools, RAG T12, Data T13, MCP T14 остаются NT/BLOCKED. T17 gated.

## Цель
Установить фактическую готовность локального WSL/k3d окружения и доступность известного авторизованного интерфейса для дальнейшего исследования. Это не функциональные испытания CAD/RAG.

## Разрешенные действия
Только после согласия оператора временно отключить local read-only, подтвердить один run_bash с приведенным скриптом. Нативный Tool Calling. Никаких иных команд, файлов, установок, запуска/остановки сервисов, git fetch/reset/clean, kubectl exec/port-forward, чтения секретов, env, конфигов с токенами, рабочих документов, БД, инференса, внешней сети. Не использовать рабочий tenant и не обходить аутентификацию. Не менять рабочие деревья, включая ранее обнаруженные изменения PEA. Если WSL или kubectl отсутствуют — BLOCKED, не устанавливать. Скрипт обращается к Kubernetes только через ранее согласованный kubeconfig/context/namespace. Если оператор не подтверждает именно локальный кластер — не выполняй kubectl. Не публикуй имена пользователей, IP, hostname, пути домашнего каталога, секреты или реальные документы.

```bash
printf '=== BIONIC-11A ===\n'
printf 'WSL_OS='; sed -n 's/^PRETTY_NAME=//p' /etc/os-release
for x in git docker kubectl curl python3; do
  if command -v "$x" >/dev/null 2>&1; then printf '%s=PRESENT\n' "$x"; else printf '%s=MISSING\n' "$x"; fi
done
for n in bionic-personal-expert-ai Personal_Expert_AI Personal_Expert_AI_Web; do
  p="/mnt/d/Projects/$n"
  if [ -d "$p/.git" ]; then
    printf 'REPO=%s\n' "$n"
    GIT_OPTIONAL_LOCKS=0 git -C "$p" rev-parse --short HEAD
    GIT_OPTIONAL_LOCKS=0 git -C "$p" status --porcelain | wc -l
  else printf 'REPO=%s MISSING\n' "$n"; fi
done
if command -v kubectl >/dev/null 2>&1 && [ -f "$HOME/.kube/pea-work-k3d.yaml" ]; then
  k=(kubectl --kubeconfig "$HOME/.kube/pea-work-k3d.yaml" --context k3d-k3d-bionic --namespace bionic-gpt --request-timeout=8s)
  printf '=== LOCAL K8S POD STATUS ===\n'
  "${k[@]}" get pods --no-headers -o custom-columns=NAME:.metadata.name,PHASE:.status.phase,READY:.status.containerStatuses[*].ready 2>/dev/null
  printf 'PODS_EXIT=%s\n' "$?"
  printf '=== LOCAL K8S SERVICE PORTS ===\n'
  "${k[@]}" get svc --no-headers -o custom-columns=NAME:.metadata.name,PORT:.spec.ports[*].port 2>/dev/null
  printf 'SERVICES_EXIT=%s\n' "$?"
else printf 'K8S=BLOCKED_MISSING_TOOL_OR_CONFIG\n'; fi
```

Перед вызовом согласовать с оператором, что kubeconfig/context действительно указывают на его локальный кластер и имена исследовательских сервисов допустимы для публикации. Если нет, не запускать этот пакет. Не считать успешный exit самого скрипта доказательством успеха kubectl: проверять отдельные коды. Не считать готовность pods функциональным PASS. Если сервисы отсутствуют, не запускать их.

## Отчет
Сформировать Markdown только по фактическим результатам: версия/наличие инструментов, SHA/число изменений репозиториев, агрегированное состояние CAD/RAG/Data/MCP/Xberg сервисов и порты без внутренних идентификаторов, коды выхода, конкретный следующий разрешенный шаг или блокер. Отдельно отметить, что tools/list, schemas и calls ещё не выполнены. Прежде чем делать stateful E1-B, требуется отдельное согласие на изолированную существующую тестовую область, синтетические объекты, интерфейс, лимиты и cleanup. Ничего не удалять. Публиковать только после просмотра и отдельного подтверждения оператором через github_publish_report task_id BIONIC-11A в настроенный репозиторий DCH LM Agent, branch agent-reports. Не менять GitHub token/target. Вернуть закрепленную ссылку и статус. Восстановить read-only вручную.
