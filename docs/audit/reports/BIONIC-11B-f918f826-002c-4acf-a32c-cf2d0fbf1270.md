# BIONIC-11B — CAD Craft / MCP contract discovery

## Статус: PARTIAL — статический contract discovery выполнен; точный транспорт BLOCKED (не угадывался)

**База:** tracked source на локальном HEAD `46b01dd7` (не dirty tree). Рантайм-вызовы `tools/list` / `tools/call` не выполнялись; drawing state не создавался. Инвентаризация BIONIC-11A не повторена.

## Команда этапа

Одна bounded read-only Bash-команда по предписанию задания (`git rev-parse`, `git ls-tree`, два `git grep` по HEAD; без fetch/reset/clean, записей, сети, секрето-дампов). Код выхода: 0.

## Факты (code evidence, не runtime PASS)

| Факт | Доказательство (file:line) | Статус |
|---|---|---|
| CAD MCP app: `crates/dagger-pipeline/cad-craft-mcp-app/` (`src/main.rs`, `src/backend.rs`, `src/loader.js`, `tests/smoke.py`) | ls-tree HEAD | PARTIAL |
| JSON-RPC `tools/list` и `tools/call` маршрутизируются в приложении | `src/main.rs:130–131` | PARTIAL |
| Приложение — прокси-адаптер: каталог инструментов запрашивается у upstream CAD Craft сервера | `src/main.rs:153` (`catalog.request("tools/list")`) | PARTIAL |
| Статически объявлен 1 собственный инструмент (`open_cadcraft`) + тестовые заглушки (`command_line`, `open`, `inspect_drawing`) | `src/main.rs:43, 263–265` | PARTIAL |
| Генерический MCP-клиент с пагинацией `tools/list` и `call_tool_with_meta` | `crates/tool-runtime/mcp_client.rs:239–284` | PARTIAL |
| `_meta` конвенция `bionic/conversation` при `tools/call` | `tests/smoke.py:42` | PARTIAL |
| Параллельные не-CAD MCP-серверы (`web-server/handlers/mcp/*`) — вне scope, не дублировать | grep HEAD | NOT TESTED |

## BLOCKED

- **Точный транспорт** (streamable HTTP / SSE / stdio) статически не подтверждён; endpoint не угадывался.
- **9 схем инструментов** не выводимы из static source: авторитетный каталог приходит от upstream CAD Craft в рантайме; в коде видны только `open_cadcraft` и тестовые фикстуры.
- **Auth/tenant/session требования** — unknown (не доказано ни как, ни против).
- Static schema ≠ deployed schema.

## Файлы для follow-up инспекции (relative paths)

- `crates/dagger-pipeline/cad-craft-mcp-app/src/main.rs` (43–54, 130–153, 263–273)
- `crates/dagger-pipeline/cad-craft-mcp-app/src/backend.rs` (133, 296–301)
- `crates/dagger-pipeline/cad-craft-mcp-app/tests/smoke.py` (42–61)
- `crates/dagger-pipeline/cad-craft-mcp-app/README.md`, `src/loader.js`
- `crates/tool-runtime/mcp_client.rs` (239–284)

## Следующий шаг

Недостающий пререквизит: подтверждение фактического transport и адреса авторизованного интерфейса upstream CAD Craft MCP из статического source (README / backend.rs на HEAD). Без этого E1-B легитимен только как изолированный синтетический scope: одноразовый тестовый инстанс, synthetic drawing, read-only `tools/list`, отдельное подтверждение.
